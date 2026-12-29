import {
  check,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { accounts } from "../authentication/schema";
import type { Division } from "../membership/capacity";
import type { SeasonRow } from "./rules";

export type ClosedSeasonRow = SeasonRow & { to: Division };
export const seasonClosures = pgTable(
  "season_closures",
  {
    seasonYear: integer("season_year").primaryKey(),
    snapshot: jsonb("snapshot").$type<ClosedSeasonRow[]>().notNull(),
    reason: text("reason").notNull().default(""),
    closedBy: uuid("closed_by")
      .notNull()
      .references(() => accounts.id),
    closedAt: timestamp("closed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "season_closures_year_check",
      sql`${t.seasonYear} BETWEEN 2000 AND 9999`,
    ),
  ],
);
