import { AppError } from "../src/shared/errors";
import { DemoError, loadDemo, saveDemo } from "./demo-environment";
import { seedDemo } from "./demo-fixtures";

// Internal child of the demo launcher, which owns the operation lock and cleanup.
try {
  const value = await loadDemo();
  if (value.ready) throw new DemoError("La demo ya contiene datos iniciales.");
  value.info = await seedDemo(value);
  value.ready = true;
  await saveDemo(value);
} catch (error) {
  console.error(
    error instanceof DemoError || error instanceof AppError
      ? error.message
      : "No fue posible preparar los datos de la demo.",
  );
  process.exitCode = 1;
}
