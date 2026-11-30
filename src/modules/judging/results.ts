import { eq } from "drizzle-orm";
import type { Connection } from "../../shared/db";
import { judgingEvents } from "./schema";

export async function judgingResult(connection: Connection, eventId: string) {
  const [source] = await connection
    .select()
    .from(judgingEvents)
    .where(eq(judgingEvents.eventId, eventId));
  return source ?? null;
}
export async function finishedJudging(connection: Connection) {
  return connection
    .select({
      eventId: judgingEvents.eventId,
      revision: judgingEvents.revision,
    })
    .from(judgingEvents)
    .where(eq(judgingEvents.state, "finished"));
}
