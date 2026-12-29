import { EventEmitter } from "node:events";
import { spawn, type ChildProcess } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { checkPort } from "../../scripts/dev";
import {
  demoExists,
  demoOrigin,
  loadDemo,
  provisionDemo,
  removeDemo,
} from "../../scripts/demo-environment";
import { runDemoSession } from "../../scripts/demo-runtime";

vi.mock("node:child_process", () => ({ spawn: vi.fn() }));
vi.mock("node:fs/promises", () => ({
  readFile: vi.fn(async () => "// original local types\n"),
  writeFile: vi.fn(),
}));
vi.mock("../../scripts/dev", () => ({
  checkPort: vi.fn(),
  DevelopmentError: class extends Error {},
}));
vi.mock("../../scripts/demo-environment", () => ({
  DemoError: class extends Error {},
  demoOrigin: vi.fn(() => "https://demo.example.com"),
  demoExists: vi.fn(),
  loadDemo: vi.fn(),
  provisionDemo: vi.fn(),
  removeDemo: vi.fn(),
  demoProcessEnvironment: vi.fn(() => ({
    DATABASE_URL: "postgresql://synthetic-demo",
    S3_BUCKET: "synthetic-demo",
    NEXTAUTH_URL: "https://demo.example.com",
  })),
}));

let children: ChildProcess[];
let exists: boolean;
let previousTerm: Set<(signal: "SIGTERM") => void>;
beforeEach(() => {
  children = [];
  exists = false;
  previousTerm = new Set(process.listeners("SIGTERM"));
  vi.mocked(checkPort).mockResolvedValue(undefined);
  vi.mocked(demoExists).mockImplementation(async () => exists);
  vi.mocked(loadDemo).mockResolvedValue({ ready: true } as Awaited<
    ReturnType<typeof loadDemo>
  >);
  vi.mocked(provisionDemo).mockImplementation(async () => {
    exists = true;
    return await loadDemo();
  });
  vi.mocked(removeDemo).mockImplementation(async () => {
    exists = false;
  });
  vi.mocked(spawn).mockImplementation(() => {
    const child = Object.assign(new EventEmitter(), {
      pid: 910_000 + children.length,
      exitCode: null,
      kill: vi.fn((signal) => {
        queueMicrotask(() => child.emit("close", 0, signal));
        return true;
      }),
    }) as unknown as ChildProcess;
    children.push(child);
    return child;
  });
  vi.spyOn(process, "kill").mockImplementation((pid) => {
    const child = children.find((item) => item.pid === -pid);
    if (!child) throw new Error("Attempted to stop a foreign process");
    queueMicrotask(() => child.emit("close", 0, null));
    return true;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
function stop() {
  process.listeners("SIGTERM").find((listener) => !previousTerm.has(listener))!(
    "SIGTERM",
  );
}
async function prepare() {
  await vi.waitFor(() => expect(children).toHaveLength(1));
  children[0].emit("close", 0);
  await vi.waitFor(() => expect(children).toHaveLength(2));
}

it("refuses a busy port before resetting any data", async () => {
  vi.mocked(checkPort).mockRejectedValue(new Error("busy port"));
  await expect(runDemoSession(vi.fn())).rejects.toThrow("busy port");
  expect(demoOrigin).toHaveBeenCalledWith(undefined, "3000");
  expect(removeDemo).not.toHaveBeenCalled();
  expect(provisionDemo).not.toHaveBeenCalled();
  expect(spawn).not.toHaveBeenCalled();
});

it("recovers an old demo, builds once, starts the app without HMR and cleans up after its children stop", async () => {
  exists = true;
  vi.mocked(readFile)
    .mockResolvedValueOnce("// existing development type imports\n")
    .mockResolvedValueOnce('import "./.next-demo/types/routes.d.ts";\n');
  const showInfo = vi.fn();
  const running = runDemoSession(showInfo);
  await prepare();
  expect(removeDemo).toHaveBeenCalledTimes(1);
  expect(vi.mocked(spawn).mock.calls[0][1]).toContain("scripts/demo-seed.ts");
  expect(vi.mocked(spawn).mock.calls[1][1]).toEqual([
    expect.stringContaining("next/dist/bin/next"),
    "build",
    "--webpack",
  ]);
  children[1].emit("close", 0);
  await vi.waitFor(() => expect(children).toHaveLength(4));
  expect(showInfo).toHaveBeenCalledOnce();
  // A child reading the terminal could capture Ctrl+C.
  for (const call of vi.mocked(spawn).mock.calls)
    expect(call[2]?.stdio).toEqual(["ignore", "inherit", "inherit"]);
  expect(writeFile).toHaveBeenCalledWith(
    "next-env.d.ts",
    "// existing development type imports\n",
  );
  expect(vi.mocked(spawn).mock.calls[2][1]).toEqual([
    expect.stringContaining("next/dist/bin/next"),
    "start",
    "--hostname",
    "localhost",
    "--port",
    "3000",
  ]);
  for (const call of vi.mocked(spawn).mock.calls.slice(1))
    expect(call[2]?.env).toMatchObject({
      NODE_ENV: "production",
      NEXT_DIST_DIR: ".next-demo",
      CLUB_DEMO_FIXTURES: "true",
      NEXTAUTH_URL: "https://demo.example.com",
    });
  vi.mocked(removeDemo).mockImplementation(async () => {
    expect(children[2].kill).toHaveBeenCalledWith("SIGTERM");
    expect(children[3].kill).toHaveBeenCalledWith("SIGTERM");
    exists = false;
  });
  stop();
  await running;
  expect(removeDemo).toHaveBeenCalledTimes(2);
  expect(exists).toBe(false);
  expect(new Set(process.listeners("SIGTERM"))).toEqual(previousTerm);
});

it("cleans up a failed build without starting the app or worker", async () => {
  const showInfo = vi.fn();
  const running = runDemoSession(showInfo);
  const failed = expect(running).rejects.toThrow(/preparación/);
  await prepare();
  children[1].emit("close", 1);
  await failed;
  expect(children).toHaveLength(2);
  expect(showInfo).not.toHaveBeenCalled();
  expect(removeDemo).toHaveBeenCalledOnce();
});

it("handles shutdown during preparation and cleans up its sandbox", async () => {
  const running = runDemoSession(vi.fn());
  await vi.waitFor(() => expect(children).toHaveLength(1));
  stop();
  await running;
  expect(children).toHaveLength(1);
  expect(exists).toBe(false);
  expect(removeDemo).toHaveBeenCalledOnce();
});

it("stops the server and cleans up if its worker exits unexpectedly", async () => {
  const running = runDemoSession(vi.fn());
  const failed = expect(running).rejects.toThrow(/inesperadamente/);
  await prepare();
  children[1].emit("close", 0);
  await vi.waitFor(() => expect(children).toHaveLength(4));
  children[3].emit("close", 1);
  await failed;
  expect(children[2].kill).toHaveBeenCalledWith("SIGTERM");
  expect(exists).toBe(false);
  expect(removeDemo).toHaveBeenCalledOnce();
});

it("preserves a sandbox whose ownership validation rejects cleanup", async () => {
  exists = true;
  vi.mocked(removeDemo).mockRejectedValue(new Error("ownership mismatch"));
  await expect(runDemoSession(vi.fn())).rejects.toThrow("ownership mismatch");
  expect(removeDemo).toHaveBeenCalledOnce();
  expect(provisionDemo).not.toHaveBeenCalled();
  expect(spawn).not.toHaveBeenCalled();
  expect(exists).toBe(true);
});

it("retains the owned sandbox when process shutdown cannot be verified", async () => {
  const running = runDemoSession(vi.fn());
  const failed = expect(running).rejects.toThrow(/conserva la demo/);
  await prepare();
  children[1].emit("close", 0);
  await vi.waitFor(() => expect(children).toHaveLength(4));
  vi.mocked(children[2].kill).mockImplementation(() => {
    throw Object.assign(new Error("cannot signal"), { code: "EPERM" });
  });
  stop();
  children[2].emit("close", 0);
  children[3].emit("close", 0);
  await failed;
  expect(removeDemo).not.toHaveBeenCalled();
  expect(exists).toBe(true);
});

it("keeps runtime services in the terminal group and handles repeated Ctrl+C through cleanup", async () => {
  const previousInt = new Set(process.listeners("SIGINT"));
  const running = runDemoSession(vi.fn());
  await prepare();
  expect(vi.mocked(spawn).mock.calls[0][2]?.detached).toBe(
    process.platform !== "win32",
  );
  children[1].emit("close", 0);
  await vi.waitFor(() => expect(children).toHaveLength(4));
  expect(vi.mocked(spawn).mock.calls[2][2]?.detached).toBe(false);
  expect(vi.mocked(spawn).mock.calls[3][2]?.detached).toBe(false);
  const interrupt = process
    .listeners("SIGINT")
    .find((listener) => !previousInt.has(listener))!;
  let releaseCleanup!: () => void;
  vi.mocked(removeDemo).mockImplementation(async () => {
    expect(process.listeners("SIGINT")).toContain(interrupt);
    interrupt("SIGINT");
    await new Promise<void>((resolve) => {
      releaseCleanup = resolve;
    });
    exists = false;
  });
  interrupt("SIGINT");
  await vi.waitFor(() => expect(releaseCleanup).toBeDefined());
  expect(children[2].kill).toHaveBeenCalledWith("SIGTERM");
  expect(children[3].kill).toHaveBeenCalledWith("SIGTERM");
  releaseCleanup();
  await running;
  expect(new Set(process.listeners("SIGINT"))).toEqual(previousInt);
});

it("forces a stuck runtime service to stop before deleting the sandbox", async () => {
  const running = runDemoSession(vi.fn());
  await prepare();
  children[1].emit("close", 0);
  await vi.waitFor(() => expect(children).toHaveLength(4));
  vi.mocked(children[2].kill).mockImplementation((signal) => {
    if (signal === "SIGKILL")
      queueMicrotask(() => children[2].emit("close", null, signal));
    return true;
  });
  vi.useFakeTimers();
  try {
    stop();
    expect(removeDemo).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    await running;
    expect(children[2].kill).toHaveBeenCalledWith("SIGKILL");
    expect(removeDemo).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

it("lets a later Ctrl+C force the exit when cleanup hangs, keeping the sandbox for recovery", async () => {
  const previousInt = new Set(process.listeners("SIGINT"));
  const running = runDemoSession(vi.fn());
  await vi.waitFor(() => expect(children).toHaveLength(1));
  const interrupt = process
    .listeners("SIGINT")
    .find((listener) => !previousInt.has(listener))!;
  let releaseCleanup!: () => void;
  vi.mocked(removeDemo).mockImplementation(
    () => new Promise<void>((resolve) => (releaseCleanup = resolve)),
  );
  const exit = vi
    .spyOn(process, "exit")
    .mockImplementation((() => undefined) as never);
  const now = Date.now();
  const clock = vi.spyOn(Date, "now").mockReturnValue(now);
  interrupt("SIGINT");
  interrupt("SIGINT");
  expect(exit).not.toHaveBeenCalled();
  clock.mockReturnValue(now + 10_000);
  interrupt("SIGINT");
  expect(exit).toHaveBeenCalledWith(130);
  expect(exists).toBe(true);
  clock.mockRestore();
  await vi.waitFor(() => expect(releaseCleanup).toBeDefined());
  releaseCleanup();
  await running;
});
