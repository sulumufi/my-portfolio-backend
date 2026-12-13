// The wire contract with the site. Must stay identical to the site's src/lib/chatTypes.ts
// and the validation its old /api/chat route did.
import { z } from "zod";
import { LINE_IDS, STATION_IDS, type LineId } from "./catalog.js";

export const ChatRequestSchema = z.object({
  question: z.string().trim().min(1).max(500),
  history: z
    .array(z.object({ q: z.string().max(500), a: z.string().max(2000) }))
    .max(6)
    .default([]),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

/** One line of the NDJSON stream returned by POST /chat. */
export type ChatEvent =
  | { t: "text"; v: string }
  | { t: "action"; name: "show_line"; input: { line: LineId | "all" } }
  | { t: "action"; name: "show_station"; input: { station: string } }
  | { t: "error"; v: string }
  | { t: "done" };

// Validators for model tool calls, before they become map actions.
export const ShowLineInput = z.object({ line: z.enum([...LINE_IDS, "all"]) });
export const ShowStationInput = z.object({ station: z.enum(STATION_IDS) });
