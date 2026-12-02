import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { events, photographicCategory } from "../competitions/schema";
import { entries } from "../competitions/entries-schema";
import { members, divisionEnum } from "../membership/schema";
import { accounts } from "../authentication/schema";

export const leaguePostings = pgTable("league_postings", {
  eventId: uuid("event_id")
    .primaryKey()
    .references(() => events.id),
  sourceRevision: integer("source_revision").notNull(),
  ruleVersion: text("rule_version").notNull(),
  actorId: uuid("actor_id")
    .notNull()
    .references(() => accounts.id),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
export const leaguePhotos = pgTable(
  "league_photos",
  {
    id: uuid("id")
      .primaryKey()
      .references(() => entries.id),
    eventId: uuid("event_id")
      .notNull()
      .references(() => leaguePostings.eventId),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
    title: text("title").notNull(),
    division: divisionEnum("division").notNull(),
    category: photographicCategory("category").notNull(),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    place: integer("place"),
    revision: integer("revision").notNull().default(1),
  },
  (t) => [
    index("league_photos_period_idx").on(
      t.year,
      t.month,
      t.division,
      t.category,
    ),
    check("league_photos_place_check", sql`${t.place} BETWEEN 1 AND 5`),
    check("league_photos_revision_check", sql`${t.revision} > 0`),
  ],
);
export const pointMovements = pgTable(
  "point_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    photoId: uuid("photo_id")
      .notNull()
      .references(() => leaguePhotos.id),
    operationId: uuid("operation_id").notNull().unique(),
    kind: text("kind", {
      enum: ["participation", "placement", "monthly", "adjustment", "reversal"],
    }).notNull(),
    delta: integer("delta").notNull(),
    reason: text("reason").notNull().default(""),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => accounts.id),
    reviewedRevision: integer("reviewed_revision"),
    reversesId: uuid("reverses_id")
      .references((): AnyPgColumn => pointMovements.id)
      .unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("point_movements_photo_idx").on(t.photoId),
    uniqueIndex("point_movements_monthly_unique")
      .on(t.photoId)
      .where(sql`${t.kind} = 'monthly'`),
    uniqueIndex("point_movements_automatic_unique")
      .on(t.photoId, t.kind)
      .where(sql`${t.kind} IN ('participation','placement')`),
    check(
      "point_movements_kind_check",
      sql`${t.kind} IN ('participation','placement','monthly','adjustment','reversal')`,
    ),
    check(
      "point_movements_value_check",
      sql`${t.delta} <> 0 AND (${t.kind} <> 'participation' OR ${t.delta} = 1) AND (${t.kind} <> 'placement' OR ${t.delta} IN (20,15,10,5,3)) AND (${t.kind} <> 'monthly' OR ${t.delta} = 5)`,
    ),
    check(
      "point_movements_reason_check",
      sql`length(${t.reason}) <= 500 AND (${t.kind} IN ('participation','placement','monthly') OR (length(trim(${t.reason})) > 0 AND ${t.reviewedRevision} IS NOT NULL AND ${t.reviewedRevision} > 0))`,
    ),
    check(
      "point_movements_reversal_check",
      sql`(${t.kind} = 'reversal') = (${t.reversesId} IS NOT NULL)`,
    ),
  ],
);
