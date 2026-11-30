import {
  acceptBanner,
  rejectBanner,
} from "../src/modules/competitions/banners";
import { setTimeout } from "node:timers/promises";
import { closeDatabase } from "../src/shared/db";
import { checkMediaDependencies } from "../src/modules/media/health";
import { expireTransfers } from "../src/modules/media/service";
import { processMediaJob } from "../src/modules/media/processing";
import {
  acceptSubmission,
  rejectSubmission,
} from "../src/modules/competitions/submissions";

async function acceptFile(
  id: string,
  dimensions: { width: number; height: number },
) {
  if (!(await acceptBanner(id, dimensions)))
    await acceptSubmission(id, dimensions);
}
async function rejectFile(id: string, message: string) {
  if (!(await rejectBanner(id, message))) await rejectSubmission(id, message);
}
let running = true;
process.on("SIGINT", () => {
  running = false;
});
process.on("SIGTERM", () => {
  running = false;
});
try {
  // This check produces only safe messages; never print arbitrary caught errors.
  try {
    await checkMediaDependencies();
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Dependencias no disponibles.",
    );
    process.exitCode = 1;
    running = false;
  }
  while (running) {
    for (const file of await expireTransfers())
      await rejectFile(
        file.id,
        "La transferencia expiró. Selecciona el archivo otra vez.",
      );
    const worked = await processMediaJob({
      accept: acceptFile,
      reject: rejectFile,
    });
    if (process.argv.includes("--once")) break;
    if (!worked) await setTimeout(1000);
  }
} catch {
  console.error(
    "No fue posible iniciar el trabajador de fotografías. Revisa PostgreSQL y almacenamiento.",
  );
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
