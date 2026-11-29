import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { events } from "./schema";
import { members, divisionEnum } from "../membership/schema";
import { mediaFiles } from "../media/schema";

export const entries = pgTable(
  "entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
    division: divisionEnum("division").notNull(),
    slot: integer("slot").notNull(),
    revision: integer("revision").notNull().default(1),
    mediaId: uuid("media_id").references(() => mediaFiles.id),
    pendingId: uuid("pending_id").references(() => mediaFiles.id),
    title: text("title").notNull().default(""),
    technical: jsonb("technical")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    error: text("error").notNull().default(""),
  },
  (t) => [
    index("entries_pending_idx").on(t.pendingId),
    index("entries_media_idx").on(t.mediaId),
    unique("entries_slot_unique").on(t.eventId, t.memberId, t.slot),
    check("entries_slot_check", sql`${t.slot} BETWEEN 1 AND 4`),
    check("entries_revision_check", sql`${t.revision}>0`),
  ],
);
