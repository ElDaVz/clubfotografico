ALTER TABLE judging_events ADD COLUMN projection_page integer NOT NULL DEFAULT 0 CHECK (projection_page >= 0);
--> statement-breakpoint
-- Preserve snapshot order and all sporting history; enrich only administrative identity.
UPDATE judging_events AS j
SET snapshot = COALESCE((
  SELECT jsonb_agg(
    item.value || jsonb_build_object(
      'title', COALESCE(item.value->>'title', e.title, 'Sin título registrado'),
      'code', COALESCE(item.value->>'code', (item.value->>'division') || '-' || (
        SELECT upper(left(replace(item.value->>'id', '-', ''), candidate.n))
        FROM generate_series(8, 32, 4) AS candidate(n)
        WHERE NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(j.snapshot) AS other(value)
          WHERE other.value->>'id' <> item.value->>'id'
            AND other.value->>'division' = item.value->>'division'
            AND left(replace(other.value->>'id', '-', ''), candidate.n) = left(replace(item.value->>'id', '-', ''), candidate.n)
        ) ORDER BY candidate.n LIMIT 1
      ))
    ) ORDER BY item.ordinality
  ) FROM jsonb_array_elements(j.snapshot) WITH ORDINALITY AS item(value, ordinality)
  LEFT JOIN entries e ON e.id = (item.value->>'id')::uuid
), '[]'::jsonb);
