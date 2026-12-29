ALTER TABLE "events" ADD COLUMN "kind" text DEFAULT 'league' NOT NULL;
--> statement-breakpoint
UPDATE "events" SET "kind" = CASE WHEN "official" THEN 'league' ELSE 'independent' END;
--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_kind_check" CHECK ("events"."kind" IN ('league', 'independent', 'annual'));
--> statement-breakpoint
ALTER TABLE "events" DROP CONSTRAINT "events_month_check";
--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_month_check" CHECK ("events"."month" BETWEEN 1 AND 12 AND (NOT "events"."official" OR "events"."month" <= 11) AND ("events"."kind" <> 'annual' OR ("events"."month" = 12 AND NOT "events"."official")) AND ("events"."kind" <> 'league' OR "events"."official"));
--> statement-breakpoint
CREATE UNIQUE INDEX "events_annual_season_unique" ON "events" USING btree ("year") WHERE "events"."kind" = 'annual';
--> statement-breakpoint
ALTER TABLE "judging_events" ALTER COLUMN "active_division" TYPE text USING "active_division"::text;
--> statement-breakpoint
ALTER TABLE "judging_events" ADD CONSTRAINT "judging_events_active_division_check" CHECK ("judging_events"."active_division" IS NULL OR "judging_events"."active_division" IN ('Master', 'A', 'B', 'C', 'master_shot', 'annual_color', 'annual_bw'));
--> statement-breakpoint
ALTER TABLE "judging_rounds" ALTER COLUMN "division" TYPE text USING "division"::text;
--> statement-breakpoint
ALTER TABLE "judging_rounds" ADD CONSTRAINT "judging_rounds_division_check" CHECK ("judging_rounds"."division" IN ('Master', 'A', 'B', 'C', 'master_shot', 'annual_color', 'annual_bw'));
