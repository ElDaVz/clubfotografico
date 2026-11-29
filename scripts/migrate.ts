import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { closeDatabase, database } from "../src/shared/db";

try {
  await migrate(database(), {
    migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)),
  });
  console.log("Migraciones aplicadas.");
} catch {
  console.error(
    "No fue posible aplicar las migraciones. Revisa la configuración y la conexión de PostgreSQL.",
  );
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
