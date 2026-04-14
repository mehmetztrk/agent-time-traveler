import { createParser } from "eventsource-parser";
import type { ParseEvent } from "eventsource-parser";
import type { SSEEvent } from "@/types/api";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

type SSEHandler = (event: SSEEvent) => void;
type DoneHandler = () => void;
type ErrorHandler = (err: Error) => void;

export interface SSESubscription {
  close: () => void;
}

/**
 * Subscribe to the SSE stream for a run.
 * Returns a subscription with a close() method.
 */
export function subscribeToRun(
  runId: string,
  onEvent: SSEHandler,
  onDone: DoneHandler,
  onError: ErrorHandler
): SSESubscription {
  const controller = new AbortController();

  (async () => {
    try {
      const res = await fetch(`${BASE}/api/runs/${runId}/stream`, {
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        onError(new Error(`SSE connect failed: ${res.status}`));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      const parser = createParser((parsed: ParseEvent) => {
        if (parsed.type !== "event") return;
        try {
          const payload = JSON.parse(parsed.data);
          const event = { type: parsed.event ?? "message", ...payload } as SSEEvent;
          onEvent(event);

          if (
            event.type === "run_completed" ||
            event.type === "run_failed"
          ) {
            onDone();
            controller.abort();
          }
        } catch {
          // ignore malformed events
        }
      });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        parser.feed(decoder.decode(value, { stream: true }));
      }

      onDone();
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      onError(err instanceof Error ? err : new Error(String(err)));
    }
  })();

  return { close: () => controller.abort() };
}
