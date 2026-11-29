import { setTimeout } from "node:timers/promises";
import { closeDatabase } from "../src/shared/db";
import { storageConfigured } from "../src/modules/media/storage";
import { expireTransfers } from "../src/modules/media/service";
import { processMediaJob } from "../src/modules/media/processing";
import {
  acceptSubmission,
  rejectSubmission,
} from "../src/modules/competitions/submissions";

let running = true;
process.on("SIGINT", () => {
  running = false;
});
process.on("SIGTERM", () => {
  running = false;
});
try {
  if (!storageConfigured()) throw new Error("Missing storage configuration");
  while (running) {
    for (const file of await expireTransfers())
      await rejectSubmission(
        file.id,
        "La transferencia expiró. Selecciona el archivo otra vez.",
      );
    const worked = await processMediaJob({
      accept: acceptSubmission,
      reject: rejectSubmission,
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
