import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { database } from "../src/shared/db";

export function configureTestDatabase() {
  const connection = process.env.TEST_DATABASE_URL;
  if (!connection || !new URL(connection).pathname.endsWith("_test")) {
    throw new Error(
      "TEST_DATABASE_URL must point to an isolated database ending in _test",
    );
  }
  process.env.DATABASE_URL = connection;
  process.env.NEXTAUTH_SECRET ??= "synthetic-test-secret-not-for-real-use-2026";
  process.env.NEXTAUTH_URL ??= "http://127.0.0.1:3000";
}

export async function prepareTestDatabase() {
  configureTestDatabase();
  await migrate(database(), { migrationsFolder: "./drizzle" });
}

export async function resetTestDatabase() {
  configureTestDatabase();
  await database().execute(
    sql`TRUNCATE point_movements, league_photos, league_postings, judges, entries, media_files, event_divisions, events, invitations, accounts, members, audit, rate_limits CASCADE`,
  );
}
