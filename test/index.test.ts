import { describe, expect, it, vi } from "vitest";

// The Vercel entry builds the app from process.env at import time.
describe("src/index.ts (Vercel entry)", () => {
  it("serves every route through the wrapper app", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("RESPONDER", "mock");
    vi.stubEnv("BACKEND_SECRET", "");
    vi.stubEnv("CRON_SECRET", "");
    const { default: app } = await import("../src/index.js");

    expect(await (await app.request("/health")).json()).toEqual({ ok: true });
    expect((await app.request("/cron/keepalive")).status).toBe(200);
    const chat = await app.request("/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question: "ransomware?" }),
    });
    expect(chat.status).toBe(200);
    expect((await chat.text()).trim().split("\n").at(-1)).toBe('{"t":"done"}');
    expect((await app.request("/nope")).status).toBe(404);
    vi.unstubAllEnvs();
  });
});
