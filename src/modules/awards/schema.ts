import {
  boolean,
  check,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { events } from "../competitions/schema";
import { accounts } from "../authentication/schema";
import { MONTHLY_RULE_VERSION } from "./rules";

export const monthlyAwards = pgTable(
  "monthly_awards",
  {
    eventId: uuid("event_id")
      .primaryKey()
      .references(() => events.id),
    candidates: jsonb("candidates").$type<string[]>().notNull(),
    focusedId: uuid("focused_id").notNull(),
    inspecting: boolean("inspecting").notNull().default(false),
    ruleVersion: text("rule_version").notNull().default(MONTHLY_RULE_VERSION),
    winnerId: uuid("winner_id"),
    selectedBy: uuid("selected_by").references(() => accounts.id),
    selectedAt: timestamp("selected_at", { withTimezone: true }),
  },
  (t) => [
    check(
      "monthly_candidates_check",
      sql`jsonb_array_length(${t.candidates}) BETWEEN 1 AND 4 AND ${t.candidates} ? ${t.focusedId}::text`,
    ),
    check(
      "monthly_winner_check",
      sql`(${t.winnerId} IS NULL AND ${t.selectedBy} IS NULL AND ${t.selectedAt} IS NULL) OR (${t.winnerId} IS NOT NULL AND ${t.candidates} ? ${t.winnerId}::text AND ${t.selectedBy} IS NOT NULL AND ${t.selectedAt} IS NOT NULL)`,
    ),
  ],
);
