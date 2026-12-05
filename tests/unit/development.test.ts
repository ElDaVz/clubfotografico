import { EventEmitter } from "node:events";
import { spawn, type ChildProcess } from "node:child_process";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { runDevelopment } from "../../scripts/dev";

const port = vi.hoisted(() => ({ busy: false }));
vi.mock("node:child_process", () => ({ spawn: vi.fn() }));
vi.mock("node:net", async () => {
  const { EventEmitter } = await import("node:events");
  return {
    createServer: () => {
      const server = Object.assign(new EventEmitter(), {
        listen: (_port: number, ready: () => void) =>
          queueMicrotask(() =>
            port.busy ? server.emit("error", new Error("busy")) : ready(),
          ),
        close: (closed: () => void) => closed(),
      });
      return server;
    },
  };
});

let children: ChildProcess[];
let previousTerm: Set<(signal: "SIGTERM") => void>;
beforeEach(() => {
  port.busy = false;
  children = [];
  previousTerm = new Set(process.listeners("SIGTERM"));
  vi.mocked(spawn).mockImplementation(() => {
    const child = Object.assign(new EventEmitter(), {
      pid: 900_000 + children.length,
      exitCode: null,
      kill: vi.fn(),
    }) as unknown as ChildProcess;
    children.push(child);
    return child;
  });
  vi.spyOn(process, "kill").mockImplementation((pid) => {
    const child = children.find((c) => c.pid === -pid);
    if (!child) throw new Error("Attempted to signal an unrelated process");
    queueMicrotask(() => child.emit("close", 0, null));
    return true;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it("refuses a busy port without starting services or choosing another port", async () => {
  port.busy = true;
  await expect(runDevelopment({ NODE_ENV: "test" })).rejects.toThrow(
    /puerto 3000/,
  );
  expect(spawn).not.toHaveBeenCalled();
});

it("runs one live development application and stops only its own process", async () => {
  const running = runDevelopment({
    NODE_ENV: "test",
    S3_BUCKET: "synthetic-dev",
  });
  await vi.waitFor(() => expect(children).toHaveLength(1));
  expect(vi.mocked(spawn).mock.calls[0][1]).toEqual([
    expect.stringContaining("next/dist/bin/next"),
    "dev",
    "--webpack",
    "--hostname",
    "localhost",
    "--port",
    "3000",
  ]);
  for (const call of vi.mocked(spawn).mock.calls)
    expect(call[2]).toMatchObject({
      env: { NODE_ENV: "development", S3_BUCKET: "synthetic-dev" },
    });
  const stop = process.listeners("SIGTERM").find((fn) => !previousTerm.has(fn));
  expect(stop).toBeDefined();
  stop!("SIGTERM");
  await running;
  expect(process.kill).toHaveBeenCalledWith(-children[0].pid!, "SIGTERM");
  expect(new Set(process.listeners("SIGTERM"))).toEqual(previousTerm);
});

it("normal development starts only Next.js and reports an unexpected service exit", async () => {
  const running = runDevelopment({ NODE_ENV: "test" });
  const failed = expect(running).rejects.toThrow(/terminó inesperadamente/);
  await vi.waitFor(() => expect(children).toHaveLength(1));
  children[0].emit("close", 0, null);
  await failed;
  expect(children).toHaveLength(1);
});
