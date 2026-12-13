import { z } from "zod";

const Env = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(8787),
    BACKEND_SECRET: z.string().min(32, "BACKEND_SECRET must be at least 32 characters").optional(),

    // "mock": canned answers, no external calls. "rag": Gemini + Supabase.
    // Unset: "rag" when GEMINI_API_KEY is set, otherwise "mock".
    RESPONDER: z.enum(["mock", "rag"]).optional(),
    // Optional. When set, /cron/keepalive only accepts "Authorization: Bearer <CRON_SECRET>" (what Vercel Cron sends).
    CRON_SECRET: z.string().min(16, "CRON_SECRET must be at least 16 characters").optional(),

    GEMINI_API_KEY: z.string().optional(),
    // Comma-separated, tried in order: the next one is used when a model is busy or rate-limited.
    GEMINI_MODELS: z
      .string()
      .default("gemini-3.5-flash-lite,gemini-3.5-flash,gemini-3.8-flash")
      .transform((s) => s.split(",").map((m) => m.trim()).filter(Boolean))
      .pipe(z.array(z.string()).min(1)),
    // Retrieval needs ONE of these two ways to reach Supabase:
    //  a) Supabase API (best on Vercel): SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
    //  b) direct Postgres connection (handy locally): DB_HOST + DB_USER + DB_PASSWORD
    SUPABASE_URL: z.url().optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
    DB_HOST: z.string().optional(),
    DB_PORT: z.coerce.number().int().positive().default(5432),
    DB_NAME: z.string().default("postgres"),
    DB_USER: z.string().optional(),
    DB_PASSWORD: z.string().optional(),
    DB_CA_CERT: z.string().optional(),
    RAG_MATCH_COUNT: z.coerce.number().int().min(1).max(20).default(6),
    RAG_MIN_SIMILARITY: z.coerce.number().min(0).max(1).default(0.55),

    RATE_LIMIT_PER_VISITOR: z.coerce.number().int().positive().default(20),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(10 * 60 * 1000),
    RATE_LIMIT_GLOBAL_DAILY: z.coerce.number().int().positive().default(600),
  })
  .transform((e) => ({ ...e, RESPONDER: e.RESPONDER ?? (e.GEMINI_API_KEY ? "rag" : "mock") }) as const)
  .refine((e) => e.NODE_ENV !== "production" || e.BACKEND_SECRET, {
    message: "BACKEND_SECRET is required in production",
    path: ["BACKEND_SECRET"],
  })
  .superRefine((e, ctx) => {
    if (e.RESPONDER !== "rag") return;
    if (!e.GEMINI_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["GEMINI_API_KEY"], message: "GEMINI_API_KEY is required when RESPONDER=rag" });
    }
    const viaApi = e.SUPABASE_URL && e.SUPABASE_SERVICE_ROLE_KEY;
    const viaDb = e.DB_HOST && e.DB_USER && e.DB_PASSWORD;
    if (!viaApi && !viaDb) {
      ctx.addIssue({
        code: "custom",
        path: ["SUPABASE_URL"],
        message: "RESPONDER=rag needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY, or DB_HOST + DB_USER + DB_PASSWORD",
      });
    }
  });

export type Config = z.output<typeof Env>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // Treat empty strings (e.g. `BACKEND_SECRET=` in .env) as unset.
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== ""));
  const parsed = Env.safeParse(cleaned);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
