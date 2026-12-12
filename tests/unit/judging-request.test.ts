import { afterEach, expect, it, vi } from "vitest";
import { judgingRequest } from "../../src/components/judging-shared";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function stalledBody() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      const signal = init.signal!;
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('{"unfinished":'));
            signal.addEventListener(
              "abort",
              () => controller.error(signal.reason),
              { once: true },
            );
          },
        }),
      );
    }),
  );
}

it("bounds the response body as well as waiting for write headers", async () => {
  vi.useFakeTimers();
  stalledBody();
  const pending = judgingRequest("/synthetic", {}, {}, { timeoutMs: 15_000 });
  const failed = expect(pending).rejects.toThrow(
    "No se recibió confirmación. Revisa el estado antes de repetir la acción.",
  );
  await vi.advanceTimersByTimeAsync(15_000);
  await failed;
  expect(vi.getTimerCount()).toBe(0);
});

it("cancels an abandoned write without treating it as a recoverable timeout", async () => {
  vi.useFakeTimers();
  stalledBody();
  const controller = new AbortController();
  const pending = judgingRequest(
    "/synthetic",
    {},
    {},
    { timeoutMs: 15_000, signal: controller.signal },
  );
  const failed = expect(pending).rejects.toMatchObject({ name: "AbortError" });
  await vi.advanceTimersByTimeAsync(0);
  controller.abort();
  await failed;
  expect(vi.getTimerCount()).toBe(0);
});
