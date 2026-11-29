CREATE TABLE media_files (
 id uuid PRIMARY KEY, state text NOT NULL CHECK (state IN ('reserved','uploading','queued','processing','accepted','deleting','deleted')),
 title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120), technical jsonb NOT NULL,
 hash text, bytes integer CHECK (bytes BETWEEN 1 AND 35000000), width integer, height integer,
 received_at timestamptz, available_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(), attempts integer NOT NULL DEFAULT 0
);
CREATE INDEX media_work_idx ON media_files(state,available_at);
--> statement-breakpoint
CREATE TABLE entries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL REFERENCES events(id), member_id uuid NOT NULL REFERENCES members(id),
 division division NOT NULL, slot integer NOT NULL, revision integer NOT NULL DEFAULT 1,
 media_id uuid REFERENCES media_files(id), pending_id uuid REFERENCES media_files(id),
 title text NOT NULL DEFAULT '', technical jsonb NOT NULL DEFAULT '{}', error text NOT NULL DEFAULT '',
 CONSTRAINT entries_slot_unique UNIQUE(event_id,member_id,slot),
 CONSTRAINT entries_slot_check CHECK (slot BETWEEN 1 AND 4), CONSTRAINT entries_revision_check CHECK(revision>0)
);
CREATE INDEX entries_pending_idx ON entries(pending_id);
CREATE INDEX entries_media_idx ON entries(media_id);
