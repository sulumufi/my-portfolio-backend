import { timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import { CONTACT_EMAIL } from "./catalog.js";
import type { Responder } from "./chat/responder.js";
import { ChatRequestSchema } from "./contract.js";
import { ndjsonResponse } from "./lib/ndjson.js";
import type { RateLimiter } from "./lib/rateLimit.js";

export interface AppDeps {
  responder: Responder;
  rateLimiter: RateLimiter;
  /** When set, every /chat request must send it as X-Backend-Secret. */
  backendSecret?: string;
  /** Run by the daily cron so the free Supabase project is never paused for inactivity. */
  keepAlive?: () => Promise<void>;
  /** When set, /cron/keepalive requires "Authorization: Bearer <cronSecret>" (sent by Vercel Cron). */
  cronSecret?: string;
  log?: Pick<Console, "info" | "error">;
}

function secretMatches(given: string | undefined, expected: string): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function friendly(err: unknown): string {
  const status = (err as { status?: unknown } | null)?.status;
  if (status === 429) return "The Station Master is busy right now. Please try again in a minute.";
  return `The Station Master is offline right now. You can still explore the map, or email Sulaiman at ${CONTACT_EMAIL}.`;
}

export function createApp({ responder, rateLimiter, backendSecret, keepAlive, cronSecret, log = console }: AppDeps) {
  const app = new Hono();

  app.get("/health", (c) => c.json({ ok: true }));

  app.get("/cron/keepalive", async (c) => {
    if (cronSecret && !secretMatches(c.req.header("authorization"), `Bearer ${cronSecret}`)) {
      return c.json({ error: "Unauthorized" }, 401);
    }
    if (!keepAlive) return c.json({ ok: true, db: "not configured" });
    try {
      await keepAlive();
      log.info("[cron] keep-alive ok");
      return c.json({ ok: true, db: "ok" });
    } catch (err) {
      log.error("[cron] keep-alive failed", err);
      return c.json({ ok: false, db: "error" }, 503);
    }
  });

  app.post("/chat", async (c) => {
    // Only the site's proxy may call /chat. It also forwards the visitor IP, which we
    // trust only because the secret proves the request came through the proxy.
    if (backendSecret && !secretMatches(c.req.header("x-backend-secret"), backendSecret)) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const parsed = ChatRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "Please ask a question of up to 500 characters." }, 400);
    }

    const ip =
      c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || c.req.header("x-real-ip") || "local";
    const limit = rateLimiter.check(ip);
    if (!limit.ok) return c.json({ error: limit.reason }, 429);

    const started = Date.now();
    const signal = c.req.raw.signal;
    return ndjsonResponse(
      async (send) => {
        await responder.answer(parsed.data, send, signal);
        log.info(`[chat] answered in ${Date.now() - started} ms`);
      },
      (err) => {
        if (signal.aborted) return "Stopped."; // visitor closed the chat or navigated away
        log.error("[chat]", err);
        return friendly(err);
      },
    );
  });

  return app;
}
