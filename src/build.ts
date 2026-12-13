import { GoogleGenAI } from "@google/genai";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { createMockResponder } from "./chat/mockResponder.js";
import { createGeminiStream, createRagResponder } from "./chat/ragResponder.js";
import type { Responder } from "./chat/responder.js";
import type { Config } from "./config.js";
import { createApp } from "./http.js";
import { createRateLimiter } from "./lib/rateLimit.js";
import { createQueryEmbedder } from "./rag/embed.js";
import {
  createChunkSearch,
  createPgChunkSearch,
  createPgPing,
  createSupabasePing,
  type PingDatabase,
  type SearchChunks,
} from "./rag/retrieve.js";

function createStore(config: Config): { search: SearchChunks; ping: PingDatabase } {
  const opts = { matchCount: config.RAG_MATCH_COUNT, minSimilarity: config.RAG_MIN_SIMILARITY };
  if (config.SUPABASE_URL && config.SUPABASE_SERVICE_ROLE_KEY) {
    console.info("[rag] retrieval via Supabase API");
    const supabase = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return { search: createChunkSearch(supabase, opts), ping: createSupabasePing(supabase) };
  }
  console.info(`[rag] retrieval via Postgres at ${config.DB_HOST}`);
  const pool = new pg.Pool({
    host: config.DB_HOST,
    port: config.DB_PORT,
    database: config.DB_NAME,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    max: 3,
    // With Supabase's CA certificate the server is verified; without it the link is encrypted but not verified.
    ssl: config.DB_CA_CERT ? { ca: readFileSync(config.DB_CA_CERT, "utf8") } : { rejectUnauthorized: false },
  });
  pool.on("error", (err) => console.error("[db]", err.message)); // idle-client errors must not crash the server
  return { search: createPgChunkSearch(pool, opts), ping: createPgPing(pool) };
}

function createResponder(config: Config): { responder: Responder; ping?: PingDatabase } {
  if (config.RESPONDER === "mock") return { responder: createMockResponder() };

  // loadConfig() guarantees the key and one way to reach Supabase when RESPONDER=rag.
  const ai = new GoogleGenAI({ apiKey: config.GEMINI_API_KEY! });
  const { search, ping } = createStore(config);
  const responder = createRagResponder({
    embed: createQueryEmbedder(ai),
    search,
    stream: createGeminiStream(ai, config.GEMINI_MODELS),
    onRetrieved: (chunks) =>
      console.info(`[rag] retrieved ${chunks.map((c) => c.station_id ?? c.kind).join(", ") || "nothing"}`),
  });
  return { responder, ping };
}

/** Builds the HTTP app from config. Used by both entry points (local.ts and index.ts). */
export function buildApp(config: Config) {
  if (!config.BACKEND_SECRET) {
    console.warn("[config] BACKEND_SECRET is not set: /chat accepts requests from anyone (dev only).");
  }
  const { responder, ping } = createResponder(config);
  return createApp({
    responder,
    keepAlive: ping,
    cronSecret: config.CRON_SECRET,
    rateLimiter: createRateLimiter({
      perVisitor: config.RATE_LIMIT_PER_VISITOR,
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      globalDaily: config.RATE_LIMIT_GLOBAL_DAILY,
    }),
    backendSecret: config.BACKEND_SECRET,
  });
}
