import type { ChatRequest } from "../contract.js";
import type { Send } from "../lib/ndjson.js";

/**
 * Produces one answer as a stream of events: text deltas and map actions.
 * The HTTP layer adds the final {"t":"done"} and turns thrown errors into {"t":"error"}.
 * Implementations must only send actions whose ids passed ShowLineInput / ShowStationInput.
 */
export interface Responder {
  answer(req: ChatRequest, send: Send, signal: AbortSignal): Promise<void>;
}
