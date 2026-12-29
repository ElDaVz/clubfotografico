import { spawn, type ChildProcess } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { checkPort, DevelopmentError } from "./dev";
import {
  DemoError,
  demoExists,
  demoOrigin,
  demoProcessEnvironment,
  loadDemo,
  provisionDemo,
  removeDemo,
  type DemoEnvironment,
} from "./demo-environment";

/** Owns this disposable demonstration's children and resources, never development's. */
export async function runDemoSession(
  showInfo: (value: DemoEnvironment) => void,
) {
  demoOrigin(undefined, "3000");
  await checkPort();
  let stopping = false;
  let stoppedAt = 0;
  let cleanupNewDemo = false;
  let forceStop: ReturnType<typeof setTimeout> | undefined;
  let signalFailed = false;
  const children: {
    child: ChildProcess;
    persistent: boolean;
    closed: boolean;
  }[] = [];
  const pending = new Set<Promise<void>>();
  function signalChildren(signal: NodeJS.Signals) {
    for (const record of children) {
      if (record.closed) continue;
      try {
        if (
          !record.persistent &&
          process.platform !== "win32" &&
          record.child.pid
        )
          process.kill(-record.child.pid, signal);
        else if (!record.closed) record.child.kill(signal);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ESRCH")
          signalFailed = true;
      }
    }
  }
  function stop() {
    if (stopping) return;
    stopping = true;
    stoppedAt = Date.now();
    console.log("Cerrando la demo y sus procesos…");
    signalChildren("SIGTERM");
    forceStop = setTimeout(() => signalChildren("SIGKILL"), 5000);
    forceStop.unref();
  }
  // One Ctrl+C can arrive twice (terminal and npm), so only a later one forces
  // the exit. The manifest stays, and the next start removes the leftovers.
  function interrupt() {
    if (!stopping) return stop();
    if (Date.now() - stoppedAt < 10_000) return;
    signalChildren("SIGKILL");
    console.error(
      "Cierre forzado. El siguiente npm run demo eliminará los datos temporales pendientes.",
    );
    process.exit(130);
  }
  function run(args: string[], env: NodeJS.ProcessEnv, persistent = false) {
    if (stopping) return Promise.resolve();
    const task = new Promise<void>((done, reject) => {
      const child = spawn(process.execPath, args, {
        env,
        // Never share the keyboard: Next.js may open an interactive upgrade menu
        // in raw mode, which swallows Ctrl+C and holds the build open.
        stdio: ["ignore", "inherit", "inherit"],
        // Runtime services must receive terminal Ctrl+C even if npm/supervisor exits.
        // Short preparation commands retain their own groups for bounded cancellation.
        detached: !persistent && process.platform !== "win32",
      });
      const record = { child, persistent, closed: false };
      children.push(record);
      child.once("error", () =>
        reject(new DemoError("No fue posible iniciar un proceso de la demo.")),
      );
      child.once("close", (code) => {
        record.closed = true;
        if (stopping || (code === 0 && !persistent)) done();
        else
          reject(
            new DemoError(
              persistent
                ? "Un servicio de la demo terminó inesperadamente."
                : "La preparación de la demo falló. Revisa los mensajes anteriores.",
            ),
          );
      });
    });
    pending.add(task);
    void task.then(
      () => pending.delete(task),
      () => pending.delete(task),
    );
    return task;
  }
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", stop);
  async function operate() {
    console.log(
      "Demo temporal: al cerrar se eliminarán sus fotos, participantes y resultados. Desarrollo conserva sus datos.",
    );
    // Recover only the sandbox in this manifest, including leftovers from an abrupt exit.
    if (await demoExists()) await removeDemo(await loadDemo());
    if (stopping) return;
    cleanupNewDemo = true;
    await provisionDemo();
    if (stopping) return;
    // Seeding replaces process.env and opens application pools: isolate it from the operator connection.
    await run(["--import", "tsx", "scripts/demo-seed.ts"], {
      ...process.env,
      NODE_ENV: "development",
    });
    if (stopping) return;
    const value = await loadDemo();
    if (!value.ready)
      throw new DemoError("La preparación de la demo quedó incompleta.");
    const environment: NodeJS.ProcessEnv = {
      ...demoProcessEnvironment(value),
      NODE_ENV: "production",
      NEXT_DIST_DIR: ".next-demo",
      CLUB_DEMO_FIXTURES: "true",
    };
    const next = resolve("node_modules/next/dist/bin/next");
    const originalTypes = await readFile("next-env.d.ts", "utf8");
    try {
      await run([next, "build", "--webpack"], environment);
    } finally {
      const generated = await readFile("next-env.d.ts", "utf8");
      if (generated !== originalTypes && generated.includes(".next-demo/types"))
        await writeFile("next-env.d.ts", originalTypes);
    }
    if (stopping) return;
    showInfo(value);
    console.log(
      "Build estable: no se aplican cambios de código ni Fast Refresh durante la demostración.",
    );
    await Promise.all([
      run(
        [next, "start", "--hostname", "localhost", "--port", "3000"],
        environment,
        true,
      ),
      run(["--import", "tsx", "scripts/media-worker.ts"], environment, true),
    ]);
  }
  async function cleanup() {
    stop();
    await Promise.allSettled([...pending]);
    if (forceStop) clearTimeout(forceStop);
    signalChildren("SIGKILL");
    // Do not remove data while a process might still own a database/media operation.
    if (signalFailed)
      throw new DevelopmentError(
        "No se pudieron detener todos los procesos; se conserva la demo para recuperarla al siguiente arranque.",
      );
    if (cleanupNewDemo && (await demoExists())) {
      await removeDemo(await loadDemo());
      console.log(
        "Datos temporales eliminados. El siguiente npm run demo restaurará el escenario inicial.",
      );
    }
  }
  let failure: unknown;
  try {
    await operate();
  } catch (error) {
    failure = error;
  }
  try {
    await cleanup();
  } catch (error) {
    // A cleanup/ownership failure takes precedence: never report a successful reset.
    failure = error;
  } finally {
    // Keep handling repeated Ctrl+C until resource cleanup has actually finished.
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", stop);
  }
  if (failure) throw failure;
}
