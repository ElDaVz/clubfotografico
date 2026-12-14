import {
  boolean,
  jsonb,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { accounts } from "../authentication/schema";
import { events } from "../competitions/schema";
import type { PublicationSnapshot } from "./types";

export const publications = pgTable(
  "publications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id),
    active: boolean("active").notNull().default(true),
    snapshot: jsonb("snapshot").$type<PublicationSnapshot>().notNull(),
    publishedBy: uuid("published_by")
      .notNull()
      .references(() => accounts.id),
    publishedAt: timestamp("published_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("publications_one_active")
      .on(t.active)
      .where(sql`${t.active}`),
  ],
);
