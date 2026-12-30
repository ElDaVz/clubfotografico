import { sql } from "drizzle-orm";
import { database } from "../../../shared/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reports only whether this process can serve requests that need its data. */
export async function GET() {
  try {
    await database().execute(sql`SELECT 1`);
    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
