CREATE TABLE "season_closures" (
	"season_year" integer PRIMARY KEY NOT NULL,
	"snapshot" jsonb NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"closed_by" uuid NOT NULL,
	"closed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "season_closures_year_check" CHECK ("season_closures"."season_year" BETWEEN 2000 AND 9999)
);
--> statement-breakpoint
ALTER TABLE "season_closures" ADD CONSTRAINT "season_closures_closed_by_accounts_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;
