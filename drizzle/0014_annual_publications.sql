CREATE TABLE "annual_publications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"season_year" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"published_by" uuid NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "annual_publications_event_id_unique" UNIQUE("event_id"),
	CONSTRAINT "annual_publications_season_year_unique" UNIQUE("season_year"),
	CONSTRAINT "annual_publications_season_check" CHECK ("season_year" BETWEEN 2000 AND 9999)
);
--> statement-breakpoint
ALTER TABLE "annual_publications" ADD CONSTRAINT "annual_publications_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "annual_publications" ADD CONSTRAINT "annual_publications_published_by_accounts_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;
