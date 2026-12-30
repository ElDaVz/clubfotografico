ALTER TABLE "media_files" ADD COLUMN "original_expires_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "media_files" ADD COLUMN "original_removed" boolean DEFAULT false NOT NULL;
