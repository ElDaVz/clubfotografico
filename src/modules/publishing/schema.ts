import {
  boolean,
  check,
  integer,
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
import type { AnnualPublicationSnapshot } from "./annual";

export const publications = pgTable(
  "publications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Null when the month was judged outside the system and imported.
    eventId: uuid("event_id").references(() => events.id),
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

export const annualPublications = pgTable(
  "annual_publications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .unique()
      .references(() => events.id),
    seasonYear: integer("season_year").notNull().unique(),
    snapshot: jsonb("snapshot").$type<AnnualPublicationSnapshot>().notNull(),
    publishedBy: uuid("published_by")
      .notNull()
      .references(() => accounts.id),
    publishedAt: timestamp("published_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "annual_publications_season_check",
      sql`${t.seasonYear} BETWEEN 2000 AND 9999`,
    ),
  ],
);
