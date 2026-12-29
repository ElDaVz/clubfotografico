import { jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export * from "../../modules/authentication/schema";
export * from "../../modules/membership/schema";
export * from "../../modules/competitions/schema";

export const audit = pgTable("audit", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorId: uuid("actor_id"),
  action: text("action").notNull(),
  targetId: uuid("target_id").notNull(),
  metadata: jsonb("metadata")
    .$type<Record<string, string | boolean | number>>()
    .notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export * from "../../modules/media/schema";
export * from "../../modules/competitions/entries-schema";

export * from "../../modules/judging/schema";

export * from "../../modules/standings/schema";
export * from "../../modules/awards/schema";

export * from "../../modules/publishing/schema";

export * from "../../modules/seasons/schema";
