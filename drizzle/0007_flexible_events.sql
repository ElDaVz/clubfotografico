ALTER TABLE events DROP CONSTRAINT events_period_unique;
--> statement-breakpoint
ALTER TABLE events ADD COLUMN official boolean NOT NULL DEFAULT true,
  ADD COLUMN description text NOT NULL DEFAULT '',
  ADD COLUMN location text NOT NULL DEFAULT '',
  ADD COLUMN banner_id uuid REFERENCES media_files(id),
  ADD COLUMN pending_banner_id uuid REFERENCES media_files(id),
  ADD COLUMN banner_error text NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE UNIQUE INDEX events_official_period_unique ON events(year, month) WHERE official;
--> statement-breakpoint
ALTER TABLE events ADD CONSTRAINT events_presentation_check CHECK (length(description) <= 2000 AND length(location) <= 300);
