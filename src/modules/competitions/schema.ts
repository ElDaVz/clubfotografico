import {
  check,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  boolean,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { mediaFiles } from "../media/schema";
import { accounts } from "../authentication/schema";
import { divisionEnum } from "../membership/schema";

export const photographicCategory = pgEnum("photographic_category", [
  "bw",
  "color",
]);
export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    title: text("title"),
    official: boolean("official").notNull().default(true),
    kind: text("kind", { enum: ["league", "independent", "annual"] })
      .notNull()
      .default("league"),
    description: text("description").notNull().default(""),
    location: text("location").notNull().default(""),
    bannerId: uuid("banner_id").references(() => mediaFiles.id),
    pendingBannerId: uuid("pending_banner_id").references(() => mediaFiles.id),
    bannerError: text("banner_error").notNull().default(""),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    announcedAt: timestamp("announced_at", { withTimezone: true }),
    revision: integer("revision").notNull().default(1),
    scheduleChanged: boolean("schedule_changed").notNull().default(false),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => accounts.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("events_official_period_unique")
      .on(table.year, table.month)
      .where(sql`${table.official}`),
    uniqueIndex("events_annual_season_unique")
      .on(table.year)
      .where(sql`${table.kind} = 'annual'`),
    check(
      "events_kind_check",
      sql`${table.kind} IN ('league', 'independent', 'annual')`,
    ),
    check(
      "events_presentation_check",
      sql`length(${table.description}) <= 2000 AND length(${table.location}) <= 300`,
    ),
    check(
      "events_title_check",
      sql`${table.title} IS NULL OR length(trim(${table.title})) BETWEEN 1 AND 120`,
    ),
    check("events_year_check", sql`${table.year} BETWEEN 2000 AND 9999`),
    check(
      "events_month_check",
      sql`${table.month} BETWEEN 1 AND 12 AND (NOT ${table.official} OR ${table.month} <= 11) AND (${table.kind} <> 'annual' OR (${table.month} = 12 AND NOT ${table.official})) AND (${table.kind} <> 'league' OR ${table.official})`,
    ),
    check("events_revision_check", sql`${table.revision} > 0`),
    check(
      "events_announcement_check",
      sql`${table.announcedAt} IS NULL OR ${table.announcedAt} < ${table.startsAt}`,
    ),
  ],
);
export const eventDivisions = pgTable(
  "event_divisions",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id),
    division: divisionEnum("division").notNull(),
    theme: text("theme").notNull().default(""),
    category: photographicCategory("category"),
  },
  (table) => [
    primaryKey({ columns: [table.eventId, table.division] }),
    check("event_divisions_theme_check", sql`length(${table.theme}) <= 200`),
  ],
);
