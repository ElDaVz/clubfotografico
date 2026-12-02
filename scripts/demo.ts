import { resolve } from "node:path";
import { AppError } from "../src/shared/errors";
import { DevelopmentError, developmentOrigin, runDevelopment } from "./dev";
import {
  acquireDemoLock,
  demoDirectory,
  DemoError,
  loadDemo,
  provisionDemo,
  removeDemo,
  saveDemo,
  verifyDemoOwnership,
  demoProcessEnvironment,
  type DemoEnvironment,
} from "./demo-environment";

function showInfo(value: DemoEnvironment) {
  if (!value.ready || !value.info)
    throw new DemoError(
      "Demo setup is incomplete. Reset it explicitly before retrying.",
    );
  console.log(`Demo: ${developmentOrigin}`);
  console.log(
    `Administrator: ${value.info.admin}\nMember: ${value.info.member}\nPassword: ${value.info.password}`,
  );
  console.log(`Samples: ${resolve(demoDirectory, "samples")}`);
  console.log(
    `League: ${developmentOrigin}/admin/tablas?year=${value.info.year}`,
  );
  for (const event of value.info.events)
    console.log(`${event.title}: ${developmentOrigin}${event.path}`);
  for (const judge of value.info.judges)
    console.log(`Monthly judge ${judge.name}: ${judge.code}`);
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
async function runDemo() {
  const value = await loadDemo();
  if (!value.ready)
    throw new DemoError(
      "Demo setup is incomplete. Run npm run demo:reset -- --confirm, then demo:setup.",
    );
  await verifyDemoOwnership(value);
  await runDevelopment(demoProcessEnvironment(value), true);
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
    else if (command === "dev") await runDemo();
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
