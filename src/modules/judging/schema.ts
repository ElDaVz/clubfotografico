import {
  boolean,
  check,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { events } from "../competitions/schema";
import type { Plan, Scored, Decision } from "./rules";

export const judges = pgTable("judges", {
  id: uuid("id").primaryKey().defaultRandom(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  archived: boolean("archived").notNull().default(false),
});
export const judgingEvents = pgTable(
  "judging_events",
  {
    eventId: uuid("event_id")
      .primaryKey()
      .references(() => events.id),
    state: text("state", { enum: ["preparing", "active", "finished"] })
      .notNull()
      .default("preparing"),
    revision: integer("revision").notNull().default(1),
    projectionHash: text("projection_hash"),
    projectionPage: integer("projection_page").notNull().default(0),
    activeDivision: text("active_division"),
    snapshot: jsonb("snapshot")
      .$type<
        {
          id: string;
          mediaId: string;
          division: string;
          label: string;
          title: string;
          code: string;
        }[]
      >()
      .notNull()
      .default([]),
    completed: jsonb("completed").$type<string[]>().notNull().default([]),
    placements: jsonb("placements")
      .$type<{ id: string; division: string; place: number }[]>()
      .notNull()
      .default([]),
  },
  (t) => [
    check(
      "judging_events_active_division_check",
      sql`${t.activeDivision} IS NULL OR ${t.activeDivision} IN ('Master', 'A', 'B', 'C', 'master_shot', 'annual_color', 'annual_bw')`,
    ),
  ],
);
export const judgeAssignments = pgTable(
  "judge_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => judgingEvents.eventId),
    judgeId: uuid("judge_id")
      .notNull()
      .references(() => judges.id),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    codeHash: text("code_hash").notNull().unique(),
    version: integer("version").notNull().default(1),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
  },
  (t) => [unique("judge_assignment_unique").on(t.eventId, t.judgeId)],
);
export const judgingRounds = pgTable(
  "judging_rounds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => judgingEvents.eventId),
    division: text("division").notNull(),
    number: integer("number").notNull(),
    ruleVersion: text("rule_version").notNull(),
    plan: jsonb("plan").$type<Plan>().notNull(),
    state: text("state", { enum: ["open", "revealed", "closed", "decided"] })
      .notNull()
      .default("open"),
    cursor: integer("cursor").notNull().default(0),
    totals: jsonb("totals").$type<Scored[]>().notNull().default([]),
    decision: jsonb("decision").$type<Decision>(),
  },
  (t) => [
    unique("round_number_unique").on(t.eventId, t.division, t.number),
    check(
      "judging_rounds_division_check",
      sql`${t.division} IN ('Master', 'A', 'B', 'C', 'master_shot', 'annual_color', 'annual_bw')`,
    ),
  ],
);
export const judgeVotes = pgTable(
  "judge_votes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roundId: uuid("round_id")
      .notNull()
      .references(() => judgingRounds.id),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => judgeAssignments.id),
    entryId: uuid("entry_id").notNull(),
    score: integer("score").notNull(),
    comment: text("comment").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("judge_photo_round_unique").on(t.roundId, t.assignmentId, t.entryId),
    check("vote_score_check", sql`${t.score} BETWEEN 1 AND 5`),
    check("vote_comment_check", sql`length(${t.comment}) <= 2000`),
  ],
);
