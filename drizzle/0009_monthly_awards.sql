CREATE TABLE monthly_awards (
 event_id uuid PRIMARY KEY REFERENCES events(id),
 candidates jsonb NOT NULL, focused_id uuid NOT NULL,
 inspecting boolean NOT NULL DEFAULT false,
 rule_version text NOT NULL DEFAULT 'deliberation-v1',
 winner_id uuid, selected_by uuid REFERENCES accounts(id), selected_at timestamptz,
 CONSTRAINT monthly_candidates_check CHECK(jsonb_array_length(candidates) = 4 AND candidates ? focused_id::text),
 CONSTRAINT monthly_winner_check CHECK(
  (winner_id IS NULL AND selected_by IS NULL AND selected_at IS NULL) OR
  (winner_id IS NOT NULL AND candidates ? winner_id::text AND selected_by IS NOT NULL AND selected_at IS NOT NULL)
 )
);
--> statement-breakpoint
ALTER TABLE point_movements DROP CONSTRAINT point_movements_kind_check;
--> statement-breakpoint
ALTER TABLE point_movements ADD CONSTRAINT point_movements_kind_check CHECK(kind IN ('participation','placement','monthly','adjustment','reversal'));
--> statement-breakpoint
ALTER TABLE point_movements DROP CONSTRAINT point_movements_value_check;
--> statement-breakpoint
ALTER TABLE point_movements ADD CONSTRAINT point_movements_value_check CHECK(delta <> 0 AND (kind <> 'participation' OR delta = 1) AND (kind <> 'placement' OR delta IN (20,15,10,5,3)) AND (kind <> 'monthly' OR delta = 5));
--> statement-breakpoint
ALTER TABLE point_movements DROP CONSTRAINT point_movements_reason_check;
--> statement-breakpoint
ALTER TABLE point_movements ADD CONSTRAINT point_movements_reason_check CHECK(length(reason) <= 500 AND (kind IN ('participation','placement','monthly') OR (length(trim(reason)) > 0 AND reviewed_revision IS NOT NULL AND reviewed_revision > 0)));
--> statement-breakpoint
CREATE UNIQUE INDEX point_movements_monthly_unique ON point_movements(photo_id) WHERE kind = 'monthly';
