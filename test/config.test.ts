import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("defaults to the mock responder with no env", () => {
    expect(loadConfig({}).RESPONDER).toBe("mock");
  });

  it("switches to rag on its own when a Gemini key is set", () => {
    const c = loadConfig({ GEMINI_API_KEY: "k", SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "s" });
    expect(c.RESPONDER).toBe("rag");
  });

  it("respects an explicit RESPONDER=mock even with a key", () => {
    expect(loadConfig({ RESPONDER: "mock", GEMINI_API_KEY: "k" }).RESPONDER).toBe("mock");
  });

  it("accepts rag with a direct Postgres connection", () => {
    const c = loadConfig({ RESPONDER: "rag", GEMINI_API_KEY: "k", DB_HOST: "h", DB_USER: "u", DB_PASSWORD: "p" });
    expect(c.DB_PORT).toBe(5432);
    expect(c.GEMINI_MODELS.length).toBeGreaterThan(0);
  });

  it("accepts rag with the Supabase API", () => {
    expect(() =>
      loadConfig({ RESPONDER: "rag", GEMINI_API_KEY: "k", SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "s" }),
    ).not.toThrow();
  });

  it("rejects rag without a way to reach Supabase", () => {
    expect(() => loadConfig({ RESPONDER: "rag", GEMINI_API_KEY: "k", DB_HOST: "h" })).toThrow(/DB_HOST \+ DB_USER/);
  });

  it("requires BACKEND_SECRET in production", () => {
    expect(() => loadConfig({ NODE_ENV: "production" })).toThrow(/BACKEND_SECRET/);
  });
});
