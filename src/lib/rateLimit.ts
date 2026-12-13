// Small in-memory limiter so nobody can run up the API bill through the chat.
// Per instance: with several instances, swap it for a shared store using the same check() shape.

export type RateLimitResult = { ok: true } | { ok: false; reason: string };

export interface RateLimiter {
  check(key: string): RateLimitResult;
}

export interface RateLimitOptions {
  perVisitor: number;
  windowMs: number;
  globalDaily: number;
  now?: () => number;
}

export function createRateLimiter({ perVisitor, windowMs, globalDaily, now = Date.now }: RateLimitOptions): RateLimiter {
  const hits = new Map<string, number[]>();
  let day = new Date(now()).toDateString();
  let dayCount = 0;

  return {
    check(key) {
      const t = now();
      const today = new Date(t).toDateString();
      if (today !== day) {
        day = today;
        dayCount = 0;
        hits.clear();
      }
      if (dayCount >= globalDaily) {
        return {
          ok: false,
          reason: "The Station Master has answered a lot of questions today. Please try again tomorrow, or email Sulaiman directly.",
        };
      }
      const list = (hits.get(key) ?? []).filter((x) => t - x < windowMs);
      if (list.length >= perVisitor) {
        hits.set(key, list);
        return { ok: false, reason: "That's a lot of questions in a short time. Please wait a few minutes and try again." };
      }
      list.push(t);
      hits.set(key, list);
      dayCount++;
      return { ok: true };
    },
  };
}
