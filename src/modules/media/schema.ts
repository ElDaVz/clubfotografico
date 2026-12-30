import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const mediaFiles = pgTable(
  "media_files",
  {
    id: uuid("id").primaryKey(),
    state: text("state").notNull(),
    judgingReady: boolean("judging_ready").notNull().default(false),
    // Null keeps a judging copy available; a date means it is no longer needed.
    judgingExpiresAt: timestamp("judging_expires_at", { withTimezone: true }),
    // Null keeps the original; publishing results sets its removal date.
    originalExpiresAt: timestamp("original_expires_at", { withTimezone: true }),
    originalRemoved: boolean("original_removed").notNull().default(false),
    title: text("title").notNull(),
    technical: jsonb("technical").$type<Record<string, string>>().notNull(),
    hash: text("hash"),
    bytes: integer("bytes"),
    width: integer("width"),
    height: integer("height"),
    receivedAt: timestamp("received_at", { withTimezone: true }),
    availableAt: timestamp("available_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    attempts: integer("attempts").notNull().default(0),
  },
  (t) => [
    index("media_work_idx").on(t.state, t.availableAt),
    check(
      "media_files_state_check",
      sql`${t.state} IN ('reserved','uploading','queued','processing','accepted','deleting','deleted')`,
    ),
    check("media_files_title_check", sql`length(${t.title}) BETWEEN 1 AND 120`),
    check("media_files_bytes_check", sql`${t.bytes} BETWEEN 1 AND 35000000`),
  ],
);
