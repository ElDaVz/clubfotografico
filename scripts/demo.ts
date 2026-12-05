import { resolve } from "node:path";
import { AppError } from "../src/shared/errors";
import { DevelopmentError } from "./dev";
import { runDemoSession } from "./demo-runtime";
import {
  acquireDemoLock,
  demoDirectory,
  DemoError,
  loadDemo,
  provisionDemo,
  removeDemo,
  saveDemo,
  demoOrigin,
  type DemoEnvironment,
} from "./demo-environment";

function showInfo(value: DemoEnvironment) {
  if (!value.ready || !value.info)
    throw new DemoError(
      "Demo setup is incomplete. Reset it explicitly before retrying.",
    );
  const origin = demoOrigin();
  console.log(`Demo: ${origin}`);
  console.log(
    `Administrador: ${value.info.admin}\nContraseña de administrador: ${value.info.password}\nSocio: ${value.info.member}\nContraseña de socios: ${value.info.memberPassword ?? value.info.password}`,
  );
  for (const member of value.info.members ?? [])
    console.log(
      `Socio ${member.name} (${member.division}): ${member.username}`,
    );
  console.log(`Samples: ${resolve(demoDirectory, "samples")}`);
  console.log(`League: ${origin}/admin/tablas?seasonYear=${value.info.year}`);
  for (const event of value.info.events)
    console.log(`${event.title}: ${origin}${event.path}`);
  if (value.info.deliberation) {
    console.log(
      `Foto del mes · Proyección: ${origin}${value.info.deliberation.projectionPath}`,
    );
    console.log(`Acceso de jueces: ${origin}/ingresar`);
    for (const judge of value.info.deliberation.judges)
      console.log(`Juez de Foto del mes ${judge.name}: ${judge.code}`);
  }
  for (const judge of value.info.judges)
    console.log(`Juez de convocatoria abierta ${judge.name}: ${judge.code}`);
}
async function setup() {
  console.log("Creating an isolated local demo...");
  const value = await provisionDemo();
  console.log(
    "Generating synthetic images, processing uploads and judging demo events...",
  );
  const { seedDemo } = await import("./demo-fixtures");
  value.info = await seedDemo(value);
  value.ready = true;
  await saveDemo(value);
  showInfo(value);
}

async function refreshImages(value: DemoEnvironment) {
  const { ensureDemoEventBanners } = await import("./demo-fixtures");
  await ensureDemoEventBanners(value);
  console.log(
    "Banners faltantes preparados. Los banners existentes se conservan.",
  );
}

let release: (() => Promise<void>) | undefined;
try {
  if (process.env.NODE_ENV === "production")
    throw new DemoError("Demo commands refuse NODE_ENV=production.");
  const command = process.argv[2];
  if (!["setup", "dev", "info", "images", "reset"].includes(command))
    throw new DemoError(
      "Use demo:setup, demo, demo:info, demo:images or demo:reset -- --confirm.",
    );
  if (command === "info") showInfo(await loadDemo());
  else {
    release = await acquireDemoLock("operation");
    if (command === "setup") await setup();
    else if (command === "dev") await runDemoSession(showInfo);
    else if (command === "images") await refreshImages(await loadDemo());
    else {
      if (!process.argv.includes("--confirm"))
        throw new DemoError(
          "Reset deletes only this sandbox. Repeat with npm run demo:reset -- --confirm.",
        );
      await removeDemo(await loadDemo());
      console.log(
        "Demo database, role and bucket removed. Run npm run demo:setup to recreate them.",
      );
    }
  }
} catch (error) {
  // Never print raw database/SDK errors or environment connection strings.
  console.error(
    error instanceof DemoError ||
      error instanceof AppError ||
      error instanceof DevelopmentError
      ? error.message
      : "Demo command failed. Check local PostgreSQL/storage and permissions. An incomplete setup can be removed with demo:reset -- --confirm.",
  );
  process.exitCode = 1;
} finally {
  await release?.();
}
