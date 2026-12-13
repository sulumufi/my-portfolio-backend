import type { Content, Part } from "@google/genai";
import { describe, expect, it } from "vitest";
import { buildUserMessage, retrievalQuery } from "../src/chat/prompt.js";
import { createGeminiStream, createRagResponder, type ModelChunk } from "../src/chat/ragResponder.js";
import type { ChatEvent } from "../src/contract.js";
import type { Chunk } from "../src/rag/retrieve.js";

const CHUNK: Chunk = {
  id: "1", kind: "project", line_id: "syscloud", station_id: "ransom", similarity: 0.72,
  content: "Job: SysCloud …\nProject: Ransomware Recovery",
};

const turn = (parts: Part[], finishReason = "STOP"): ModelChunk[] =>
  parts.map((p, i) => ({ candidates: [{ content: { parts: [p] }, finishReason: i === parts.length - 1 ? finishReason : undefined }] }));

/** Fake model: returns the scripted turns in order and records what it was sent. */
function fakeModel(turns: ModelChunk[][]) {
  const calls: Content[][] = [];
  const stream = async (contents: Content[]) => {
    calls.push(structuredClone(contents));
    const t = turns.shift() ?? [];
    return (async function* () { yield* t; })();
  };
  return { stream, calls };
}

async function run(turns: ModelChunk[][], req = { question: "ransomware?", history: [] as { q: string; a: string }[] }) {
  const model = fakeModel(turns);
  const searched: string[] = [];
  const events: ChatEvent[] = [];
  const responder = createRagResponder({
    embed: async (text) => (searched.push(text), [1, 0]),
    search: async () => [CHUNK],
    stream: model.stream,
  });
  await responder.answer(req, (e) => events.push(e), new AbortController().signal);
  return { events, calls: model.calls, searched };
}

describe("rag responder", () => {
  it("sends the map action, returns the tool result, then streams the answer", async () => {
    const { events, calls } = await run([
      turn([{ functionCall: { id: "c1", name: "show_station", args: { station: "ransom" } } }]),
      turn([{ text: "He built " }, { text: "a ransomware recovery system." }]),
    ]);
    expect(events).toEqual([
      { t: "action", name: "show_station", input: { station: "ransom" } },
      { t: "text", v: "He built " },
      { t: "text", v: "a ransomware recovery system." },
    ]);
    expect(calls).toHaveLength(2);
    expect(calls[1]!.at(-1)).toEqual({
      role: "user",
      parts: [{ functionResponse: { id: "c1", name: "show_station", response: { result: "Done. The station's ticket is open." } } }],
    });
  });

  it("stops after one turn when the model calls a tool and answers together", async () => {
    const { events, calls } = await run([
      turn([{ functionCall: { name: "show_line", args: { line: "all" } } }, { text: "He is a backend engineer." }]),
    ]);
    expect(calls).toHaveLength(1);
    expect(events.map((e) => e.t)).toEqual(["action", "text"]);
  });

  it("drops invalid ids and tells the model", async () => {
    const { events, calls } = await run([
      turn([{ functionCall: { name: "show_station", args: { station: "ransomware" } } }]),
      turn([{ text: "Answer." }]),
    ]);
    expect(events).toEqual([{ t: "text", v: "Answer." }]);
    expect(JSON.stringify(calls[1])).toContain("Invalid input");
  });

  it("sends each map action only once", async () => {
    const call = { functionCall: { name: "show_station", args: { station: "ransom" } } };
    const { events } = await run([turn([call]), turn([call]), turn([{ text: "Done." }])]);
    expect(events.filter((e) => e.t === "action")).toHaveLength(1);
  });

  it("never streams thought parts", async () => {
    const { events } = await run([turn([{ text: "secret reasoning", thought: true }, { text: "Answer." }])]);
    expect(events).toEqual([{ t: "text", v: "Answer." }]);
  });

  it("answers politely when the model blocks", async () => {
    const { events } = await run([turn([{ text: "" }], "SAFETY")]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ t: "text", v: expect.stringContaining("can't help") });
  });

  it("falls back to a message if the model never writes text", async () => {
    const { events } = await run([turn([])]);
    expect(events).toEqual([{ t: "text", v: expect.stringContaining("couldn't put an answer together") }]);
  });

  it("includes the previous question when embedding a follow-up", async () => {
    const { searched } = await run([turn([{ text: "x" }])], {
      question: "tell me more",
      history: [{ q: "what is the MCP framework?", a: "…" }],
    });
    expect(searched[0]).toBe("what is the MCP framework?\ntell me more");
  });
});

describe("prompt", () => {
  it("tags each context chunk with its station and line", () => {
    const msg = buildUserMessage({ question: "Q?", history: [] }, [CHUNK]);
    expect(msg).toContain("[station: ransom | line: syscloud | kind: project]");
    expect(msg).toMatch(/<\/context>\n\nVisitor's question: Q\?$/);
  });

  it("uses only the question when there is no history", () => {
    expect(retrievalQuery({ question: "Q", history: [] })).toBe("Q");
  });
});

describe("createGeminiStream", () => {
  const fakeAi = (fail: Record<string, number>) => {
    const tried: string[] = [];
    const ai = {
      models: {
        generateContentStream: async ({ model }: { model: string }) => {
          tried.push(model);
          if (fail[model]) throw Object.assign(new Error("x"), { status: fail[model] });
          return (async function* () {})();
        },
      },
    };
    return { ai: ai as unknown as import("@google/genai").GoogleGenAI, tried };
  };
  const signal = new AbortController().signal;

  it("falls back to the next model when one is busy or rate-limited", async () => {
    const { ai, tried } = fakeAi({ a: 503, b: 429 });
    await createGeminiStream(ai, ["a", "b", "c"])([], signal);
    expect(tried).toEqual(["a", "b", "c"]);
  });

  it("does not fall back on other errors", async () => {
    const { ai, tried } = fakeAi({ a: 400 });
    await expect(createGeminiStream(ai, ["a", "b"])([], signal)).rejects.toMatchObject({ status: 400 });
    expect(tried).toEqual(["a"]);
  });

  it("throws the last error when every model fails", async () => {
    const { ai } = fakeAi({ a: 503, b: 429 });
    await expect(createGeminiStream(ai, ["a", "b"])([], signal)).rejects.toMatchObject({ status: 429 });
  });
});
