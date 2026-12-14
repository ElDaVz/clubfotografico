CREATE TABLE publications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 event_id uuid NOT NULL REFERENCES events(id),
 active boolean NOT NULL DEFAULT true,
 snapshot jsonb NOT NULL,
 published_by uuid NOT NULL REFERENCES accounts(id),
 published_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX publications_one_active ON publications(active) WHERE active;
