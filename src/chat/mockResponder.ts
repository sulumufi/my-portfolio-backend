import { STATIONS, type StationId } from "../catalog.js";
import type { Responder } from "./responder.js";

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(t), reject(signal.reason)), { once: true });
  });

/** Picks a station whose id or name appears in the question, e.g. "ransomware" → ransom. */
export function guessStation(question: string): StationId | null {
  const q = question.toLowerCase();
  for (const [id, name] of Object.entries(STATIONS) as [StationId, string][]) {
    const words = name.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    if (new RegExp(`\\b${id}\\b`).test(q) || words.some((w) => q.includes(w))) return id;
  }
  return null;
}

/**
 * No external calls: lets the site be wired up end to end before Gemini and Supabase exist.
 * Streams a canned answer word by word and moves the map like the real responder will.
 */
export function createMockResponder({ delayMs = 30 }: { delayMs?: number } = {}): Responder {
  return {
    async answer({ question }, send, signal) {
      const station = guessStation(question);
      if (station) send({ t: "action", name: "show_station", input: { station } });
      else send({ t: "action", name: "show_line", input: { line: "all" } });

      const about = station ? `the ${STATIONS[station]} station` : "the whole network";
      const text = `This is a test answer from the backend's mock mode. The map is showing ${about}. Real answers will come from the resume once retrieval and Gemini are connected.`;
      for (const word of text.split(/(?<= )/)) {
        await sleep(delayMs, signal);
        send({ t: "text", v: word });
      }
    },
  };
}
