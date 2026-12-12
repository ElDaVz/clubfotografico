ALTER TABLE monthly_awards DROP CONSTRAINT monthly_candidates_check;
--> statement-breakpoint
ALTER TABLE monthly_awards ADD CONSTRAINT monthly_candidates_check CHECK(jsonb_array_length(candidates) BETWEEN 1 AND 4 AND candidates ? focused_id::text);
--> statement-breakpoint
ALTER TABLE monthly_awards ALTER COLUMN rule_version SET DEFAULT 'deliberation-v2';
