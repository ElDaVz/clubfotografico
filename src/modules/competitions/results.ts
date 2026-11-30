import { eq } from "drizzle-orm";
import type { Connection } from "../../shared/db";
import { events, eventDivisions } from "./schema";
import { entries } from "./entries-schema";

export async function leagueEventFacts(
  connection: Connection,
  eventId: string,
) {
  const [event] = await connection
    .select()
    .from(events)
    .where(eq(events.id, eventId));
  if (!event) return null;
  const photos = await connection
    .select()
    .from(entries)
    .where(eq(entries.eventId, eventId));
  const divisions = await connection
    .select()
    .from(eventDivisions)
    .where(eq(eventDivisions.eventId, eventId));
  return { event, photos, divisions };
}
