-- Preserve all historical identifiers, dates, results and point movements.
-- For league events year/month identify the season/jornada, independently of starts_at.
ALTER TABLE events DROP CONSTRAINT events_month_check;
--> statement-breakpoint
ALTER TABLE events ADD CONSTRAINT events_month_check
  CHECK (month BETWEEN 1 AND 12 AND (NOT official OR month <= 11));
--> statement-breakpoint
COMMENT ON COLUMN events.year IS 'League season year; legacy calendar context for independent encounters';
--> statement-breakpoint
COMMENT ON COLUMN events.month IS 'League jornada 1..11; legacy calendar context for independent encounters';
--> statement-breakpoint
COMMENT ON COLUMN events.official IS 'Membership in the league; independent encounters never occupy a league jornada';
