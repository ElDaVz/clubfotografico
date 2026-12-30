ALTER TABLE "media_files" ADD COLUMN "judging_expires_at" timestamp with time zone;
--> statement-breakpoint
UPDATE "media_files" SET "judging_expires_at" = now() WHERE "id" IN (SELECT "banner_id" FROM "events" WHERE "banner_id" IS NOT NULL UNION SELECT "pending_banner_id" FROM "events" WHERE "pending_banner_id" IS NOT NULL);
--> statement-breakpoint
UPDATE "media_files" SET "judging_expires_at" = now() + interval '1 day' WHERE "id" IN (SELECT "entries"."media_id" FROM "entries" INNER JOIN "judging_events" ON "judging_events"."event_id" = "entries"."event_id" INNER JOIN "events" ON "events"."id" = "entries"."event_id" WHERE "judging_events"."state" = 'finished' AND "entries"."media_id" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "events" "gala" INNER JOIN "judging_events" "gala_judging" ON "gala_judging"."event_id" = "gala"."id" WHERE "gala"."kind" = 'annual' AND "gala"."year" = "events"."year" AND "gala_judging"."state" <> 'finished'));
