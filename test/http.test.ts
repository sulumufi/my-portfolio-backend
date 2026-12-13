import { describe, expect, it } from "vitest";
import { createApp } from "../src/http.js";
import { createMockResponder, guessStation } from "../src/chat/mockResponder.js";
import type { Responder } from "../src/chat/responder.js";
import type { ChatEvent } from "../src/contract.js";
import { createRateLimiter } from "../src/lib/rateLimit.js";

const SECRET = "x".repeat(32);
const silent = { info() {}, error() {} };

function makeApp(over: { responder?: Responder; perVisitor?: number; backendSecret?: string } = {}) {
  return createApp({
    responder: over.responder ?? createMockResponder({ delayMs: 0 }),
    rateLimiter: createRateLimiter({ perVisitor: over.perVisitor ?? 20, windowMs: 60_000, globalDaily: 600 }),
    backendSecret: over.backendSecret,
    log: silent,
  });
}

const post = (app: ReturnType<typeof makeApp>, body: unknown, headers: Record<string, string> = {}) =>
  app.request("/chat", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

async function events(res: Response): Promise<ChatEvent[]> {
  return (await res.text()).trim().split("\n").map((l) => JSON.parse(l) as ChatEvent);
}

describe("GET /health", () => {
  it("returns ok", async () => {
    const res = await makeApp().request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
});

describe("POST /chat", () => {
  it("streams NDJSON ending in done", async () => {
    const res = await post(makeApp(), { question: "Tell me about the ransomware work", history: [] });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/x-ndjson");
    const ev = await events(res);
    expect(ev[0]).toEqual({ t: "action", name: "show_station", input: { station: "ransom" } });
    expect(ev.some((e) => e.t === "text")).toBe(true);
    expect(ev.at(-1)).toEqual({ t: "done" });
  });

  it("defaults history when omitted", async () => {
    const res = await post(makeApp(), { question: "Why hire him?" });
    expect(res.status).toBe(200);
    expect((await events(res))[0]).toEqual({ t: "action", name: "show_line", input: { line: "all" } });
  });

  it.each([
    ["empty question", { question: "   " }],
    ["too long", { question: "a".repeat(501) }],
    ["too much history", { question: "hi", history: Array(7).fill({ q: "a", a: "b" }) }],
    ["not JSON", "{oops"],
  ])("rejects %s with 400", async (_, body) => {
    const res = await post(makeApp(), body);
    expect(res.status).toBe(400);
    expect(await res.json()).toHaveProperty("error");
  });

  it("requires the shared secret when configured", async () => {
    const app = makeApp({ backendSecret: SECRET });
    expect((await post(app, { question: "hi" })).status).toBe(401);
    expect((await post(app, { question: "hi" }, { "x-backend-secret": "wrong" })).status).toBe(401);
    expect((await post(app, { question: "hi" }, { "x-backend-secret": SECRET })).status).toBe(200);
  });

  it("rate-limits per forwarded IP with 429", async () => {
    const app = makeApp({ perVisitor: 2 });
    const ip = { "x-forwarded-for": "1.2.3.4, 10.0.0.1" };
    expect((await post(app, { question: "a" }, ip)).status).toBe(200);
    expect((await post(app, { question: "b" }, ip)).status).toBe(200);
    const res = await post(app, { question: "c" }, ip);
    expect(res.status).toBe(429);
    expect(await res.json()).toHaveProperty("error");
    expect((await post(app, { question: "d" }, { "x-forwarded-for": "5.6.7.8" })).status).toBe(200);
  });

  it("turns a responder failure into an error event, then done", async () => {
    const failing: Responder = {
      async answer(_req, send) {
        send({ t: "text", v: "partial" });
        throw new Error("boom");
      },
    };
    const ev = await events(await post(makeApp({ responder: failing }), { question: "hi" }));
    expect(ev.map((e) => e.t)).toEqual(["text", "error", "done"]);
  });
});

describe("guessStation", () => {
  it.each([
    ["What is MCP?", "mcp"],
    ["How did he cut S3 storage cost?", "s3"],
    ["Tell me about credential rotation", "cred"],
    ["What's his salary?", null],
  ])("%s → %s", (q, id) => expect(guessStation(q)).toBe(id));
});

describe("GET /cron/keepalive", () => {
  const build = (over: { keepAlive?: () => Promise<void>; cronSecret?: string }) =>
    createApp({
      responder: createMockResponder({ delayMs: 0 }),
      rateLimiter: createRateLimiter({ perVisitor: 20, windowMs: 60_000, globalDaily: 600 }),
      log: silent,
      ...over,
    });

  it("pings the database", async () => {
    let pinged = 0;
    const res = await build({ keepAlive: async () => void pinged++ }).request("/cron/keepalive");
    expect(await res.json()).toEqual({ ok: true, db: "ok" });
    expect(pinged).toBe(1);
  });

  it("requires the cron secret when set", async () => {
    const app = build({ keepAlive: async () => {}, cronSecret: "c".repeat(16) });
    expect((await app.request("/cron/keepalive")).status).toBe(401);
    const ok = await app.request("/cron/keepalive", { headers: { authorization: `Bearer ${"c".repeat(16)}` } });
    expect(ok.status).toBe(200);
  });

  it("reports a failed ping with 503", async () => {
    const res = await build({ keepAlive: async () => { throw new Error("down"); } }).request("/cron/keepalive");
    expect(res.status).toBe(503);
  });
});
