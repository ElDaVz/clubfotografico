CREATE TYPE photographic_category AS ENUM ('bw', 'color');
--> statement-breakpoint
CREATE TABLE events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  year integer NOT NULL CHECK (year BETWEEN 2000 AND 9999),
  month integer NOT NULL CHECK (month BETWEEN 1 AND 11),
  starts_at timestamptz NOT NULL,
  announced_at timestamptz,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  schedule_changed boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL REFERENCES accounts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT events_period_unique UNIQUE (year, month),
  CONSTRAINT events_announcement_check CHECK (announced_at IS NULL OR announced_at < starts_at)
);
--> statement-breakpoint
CREATE TABLE event_divisions (
  event_id uuid NOT NULL REFERENCES events(id),
  division division NOT NULL,
  theme text NOT NULL DEFAULT '' CHECK (length(theme) <= 200),
  category photographic_category,
  PRIMARY KEY (event_id, division)
);
