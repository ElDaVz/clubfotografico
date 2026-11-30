CREATE TABLE league_postings (
 event_id uuid PRIMARY KEY REFERENCES events(id), source_revision integer NOT NULL,
 rule_version text NOT NULL, actor_id uuid NOT NULL REFERENCES accounts(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE league_photos (
 id uuid PRIMARY KEY REFERENCES entries(id), event_id uuid NOT NULL REFERENCES league_postings(event_id),
 member_id uuid NOT NULL REFERENCES members(id), title text NOT NULL,
 division division NOT NULL, category photographic_category NOT NULL,
 year integer NOT NULL, month integer NOT NULL,
 place integer CHECK(place BETWEEN 1 AND 5), revision integer NOT NULL DEFAULT 1 CHECK(revision > 0)
);
--> statement-breakpoint
CREATE INDEX league_photos_period_idx ON league_photos(year,month,division,category);
--> statement-breakpoint
CREATE TABLE point_movements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), photo_id uuid NOT NULL REFERENCES league_photos(id),
 operation_id uuid NOT NULL UNIQUE, kind text NOT NULL, delta integer NOT NULL,
 reason text NOT NULL DEFAULT '', actor_id uuid NOT NULL REFERENCES accounts(id),
 reviewed_revision integer, reverses_id uuid UNIQUE REFERENCES point_movements(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT point_movements_kind_check CHECK(kind IN ('participation','placement','adjustment','reversal')),
 CONSTRAINT point_movements_value_check CHECK(delta <> 0 AND (kind <> 'participation' OR delta = 1) AND (kind <> 'placement' OR delta IN (20,15,10,5,3))),
 CONSTRAINT point_movements_reason_check CHECK(length(reason) <= 500 AND (kind IN ('participation','placement') OR (length(trim(reason)) > 0 AND reviewed_revision IS NOT NULL AND reviewed_revision > 0))),
 CONSTRAINT point_movements_reversal_check CHECK((kind = 'reversal') = (reverses_id IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX point_movements_photo_idx ON point_movements(photo_id);
--> statement-breakpoint
CREATE UNIQUE INDEX point_movements_automatic_unique ON point_movements(photo_id,kind) WHERE kind IN ('participation','placement');
--> statement-breakpoint
CREATE FUNCTION protect_point_movement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Point movements are append only' USING ERRCODE = '55000';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER point_movements_immutable BEFORE UPDATE OR DELETE ON point_movements FOR EACH ROW EXECUTE FUNCTION protect_point_movement();
