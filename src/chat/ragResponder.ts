import type { Content, FunctionDeclaration, GoogleGenAI, Part } from "@google/genai";
import { CONTACT_EMAIL, LINE_IDS, STATION_IDS } from "../catalog.js";
import { ShowLineInput, ShowStationInput } from "../contract.js";
import type { Send } from "../lib/ndjson.js";
import type { EmbedQuery } from "../rag/embed.js";
import type { Chunk, SearchChunks } from "../rag/retrieve.js";
import { SYSTEM_PROMPT, buildUserMessage, retrievalQuery } from "./prompt.js";
import type { Responder } from "./responder.js";

const MAX_TURNS = 3;
const BLOCKED = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"]);

export const TOOLS: FunctionDeclaration[] = [
  {
    name: "show_line",
    description:
      'Highlight one line of the career map and fly the camera to it, or show the whole network with "all". Lines: instinct (Instinct Digital), syscloud (SysCloud, both roles), ai (AI Express: AI agents and MCP work), campus (education).',
    parametersJsonSchema: {
      type: "object",
      properties: { line: { type: "string", enum: [...LINE_IDS, "all"] } },
      required: ["line"],
    },
  },
  {
    name: "show_station",
    description: "Fly the camera to one project station and open its ticket card with the key number and stack.",
    parametersJsonSchema: {
      type: "object",
      properties: { station: { type: "string", enum: STATION_IDS } },
      required: ["station"],
    },
  },
];

/** The slice of a Gemini stream chunk we use. Lets tests pass plain objects. */
export interface ModelChunk {
  candidates?: { content?: { parts?: Part[] }; finishReason?: string }[];
}
export type StreamModel = (contents: Content[], signal: AbortSignal) => Promise<AsyncIterable<ModelChunk>>;

// Busy or rate-limited: worth trying the next model. Anything else (bad key, bad request) is not.
const RETRYABLE = new Set([429, 500, 503]);

/**
 * Streams from the first model that accepts the request. On the free tier each model has its own
 * small per-minute quota and can be overloaded, so a list of models keeps the chat answering.
 * Fallback only happens before any output; an error mid-stream is thrown.
 */
export function createGeminiStream(ai: GoogleGenAI, models: string[]): StreamModel {
  return async (contents, signal) => {
    let lastErr: unknown;
    for (const model of models) {
      try {
        return await ai.models.generateContentStream({
          model,
          contents,
          config: {
            systemInstruction: SYSTEM_PROMPT,
            tools: [{ functionDeclarations: TOOLS }],
            temperature: 0.3, // low: this is a resume, not creative writing
            maxOutputTokens: 1024,
            abortSignal: signal,
          },
        });
      } catch (err) {
        const status = (err as { status?: number }).status;
        if (signal.aborted || !status || !RETRYABLE.has(status)) throw err;
        console.warn(`[gemini] ${model} returned ${status}, trying the next model`);
        lastErr = err;
      }
    }
    throw lastErr;
  };
}

export interface RagDeps {
  embed: EmbedQuery;
  search: SearchChunks;
  stream: StreamModel;
  /** Called once per answer with what was retrieved (for logging / evaluation). */
  onRetrieved?: (chunks: Chunk[]) => void;
}

export function createRagResponder({ embed, search, stream, onRetrieved }: RagDeps): Responder {
  return {
    async answer(req, send, signal) {
      const chunks = await search(await embed(retrievalQuery(req)), req.question);
      onRetrieved?.(chunks);

      const contents: Content[] = [{ role: "user", parts: [{ text: buildUserMessage(req, chunks) }] }];
      const shown = new Set<string>(); // each map action at most once per answer
      let wroteText = false;

      for (let turn = 0; turn < MAX_TURNS; turn++) {
        const parts: Part[] = [];
        const replies: Part[] = [];
        let textThisTurn = false;
        let blocked = false;

        for await (const chunk of await stream(contents, signal)) {
          const cand = chunk.candidates?.[0];
          if (cand?.finishReason && BLOCKED.has(cand.finishReason)) blocked = true;
          for (const part of cand?.content?.parts ?? []) {
            parts.push(part); // keep every part as-is (incl. thought signatures) for the next turn
            if (part.text && !part.thought) {
              send({ t: "text", v: part.text });
              textThisTurn = wroteText = true;
            }
            if (part.functionCall) replies.push(runTool(part.functionCall, send, shown));
          }
        }

        if (blocked && !wroteText) {
          send({ t: "text", v: "I can't help with that one, but I'm happy to answer questions about Sulaiman's work." });
          return;
        }
        // Done unless the model only moved the map and still owes the answer.
        if (!replies.length || textThisTurn) break;
        contents.push({ role: "model", parts }, { role: "user", parts: replies });
      }

      if (!wroteText) {
        send({
          t: "text",
          v: `I couldn't put an answer together for that one. You can explore the map, or email Sulaiman at ${CONTACT_EMAIL}.`,
        });
      }
    },
  };
}

function runTool(call: NonNullable<Part["functionCall"]>, send: Send, shown: Set<string>): Part {
  const { id, name } = call;
  const reply = (response: Record<string, unknown>): Part => ({ functionResponse: { id, name, response } });

  if (name === "show_line") {
    const r = ShowLineInput.safeParse(call.args);
    if (r.success) {
      const key = `line:${r.data.line}`;
      if (!shown.has(key)) send({ t: "action", name: "show_line", input: r.data });
      shown.add(key);
      return reply({ result: "Done. The map is showing it." });
    }
  } else if (name === "show_station") {
    const r = ShowStationInput.safeParse(call.args);
    if (r.success) {
      const key = `station:${r.data.station}`;
      if (!shown.has(key)) send({ t: "action", name: "show_station", input: r.data });
      shown.add(key);
      return reply({ result: "Done. The station's ticket is open." });
    }
  }
  return reply({ error: "Invalid input: use one of the listed ids." });
}
