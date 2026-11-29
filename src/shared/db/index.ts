import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { sql } from "drizzle-orm";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Connection = Database | Transaction;
const state = globalThis as typeof globalThis & {
  clubPool?: Pool;
  clubDb?: Database;
};

export function database(): Database {
  if (!state.clubDb) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is required");
    state.clubPool = new Pool({ connectionString, max: 5 });
    state.clubDb = drizzle(state.clubPool, { schema });
  }
  return state.clubDb;
}

export async function closeDatabase() {
  await state.clubPool?.end();
  delete state.clubDb;
  delete state.clubPool;
}

// Serialize identity/roster mutations so capacity checks, deactivation and token
// redemption commit against a consistent roster. No network or hashing inside.
export async function identityTransaction<T>(
  operation: (tx: Transaction) => Promise<T>,
) {
  return database().transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(1946, 1)`);
    return operation(tx);
  });
}
