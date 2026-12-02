import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const developmentOrigin = "http://localhost:3000";
export class DevelopmentError extends Error {}

async function checkPort() {
  const server = createServer();
  await new Promise<void>((done, reject) => {
    server.once("error", () =>
      reject(
        new DevelopmentError(
          "No se puede usar el puerto 3000. Detén la app que ya lo utiliza antes de cambiar de entorno.",
        ),
      ),
    );
    server.listen(3000, () => server.close(() => done()));
  });
}

// Both local modes run the same Next.js development server. Only data settings differ.
export async function runDevelopment(
  environment: NodeJS.ProcessEnv = process.env,
  worker = false,
) {
  await checkPort();
  const children: ReturnType<typeof spawn>[] = [];
  let stopping = false;
  let cleanupFailed = false;
  let forcedStop: ReturnType<typeof setTimeout> | undefined;
  const signalChildren = (signal: NodeJS.Signals) => {
    for (const child of children) {
      try {
        if (process.platform !== "win32" && child.pid)
          process.kill(-child.pid, signal);
        else if (child.exitCode === null) child.kill(signal);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ESRCH")
          cleanupFailed = true;
      }
    }
  };
  const stop = () => {
    if (stopping) return;
    stopping = true;
    signalChildren("SIGTERM");
    forcedStop = setTimeout(() => signalChildren("SIGKILL"), 5000);
    forcedStop.unref();
  };
  function launch(args: string[]) {
    const child = spawn(process.execPath, args, {
      env: { ...environment, NODE_ENV: "development" },
      stdio: "inherit",
      detached: process.platform !== "win32",
    });
    children.push(child);
    return new Promise<boolean>((done) => {
      let settled = false;
      const ended = () => {
        if (settled) return;
        settled = true;
        const expected = stopping;
        stop();
        done(expected);
      };
      child.once("error", ended);
      child.once("close", ended);
    });
  }
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  try {
    console.log(
      `${developmentOrigin} · ${worker ? "datos demo" : "desarrollo"}`,
    );
    const services = [
      launch([
        resolve("node_modules/next/dist/bin/next"),
        "dev",
        "--webpack",
        "--hostname",
        "localhost",
        "--port",
        "3000",
      ]),
    ];
    if (worker)
      services.push(launch(["--import", "tsx", "scripts/media-worker.ts"]));
    if ((await Promise.all(services)).some((expected) => !expected))
      throw new DevelopmentError(
        "Un servicio de desarrollo terminó inesperadamente. Revisa los mensajes anteriores.",
      );
  } finally {
    stop();
    if (forcedStop) clearTimeout(forcedStop);
    // The Next.js CLI may exit before its server child; only our own groups are signalled.
    signalChildren("SIGKILL");
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
  if (cleanupFailed)
    throw new DevelopmentError(
      "No fue posible detener todos los procesos iniciados por este comando.",
    );
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await runDevelopment().catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
