import { eq, inArray } from "drizzle-orm";
import type { Connection } from "../../shared/db";
import { events, eventDivisions } from "./schema";
import { entries } from "./entries-schema";

// Callers authorize the result detail; the media route independently checks access.
export async function entryPreviewFiles(connection: Connection, ids: string[]) {
  if (!ids.length) return new Map<string, string | null>();
  const rows = await connection
    .select({ id: entries.id, mediaId: entries.mediaId })
    .from(entries)
    .where(inArray(entries.id, ids));
  return new Map(rows.map((row) => [row.id, row.mediaId]));
}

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
