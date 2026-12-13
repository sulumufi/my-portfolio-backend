import type { ChatEvent } from "../contract.js";

export type Send = (e: ChatEvent) => void;

/**
 * Runs `produce` and streams every event it sends as one NDJSON line.
 * Always ends with {"t":"done"}; a thrown error becomes {"t":"error"} first.
 */
export function ndjsonResponse(
  produce: (send: Send) => Promise<void>,
  onError: (err: unknown) => string,
): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send: Send = (e) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          /* client went away */
        }
      };
      try {
        await produce(send);
      } catch (err) {
        send({ t: "error", v: onError(err) });
      } finally {
        send({ t: "done" });
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
