ALTER TABLE events ADD COLUMN title text;
ALTER TABLE events ADD CONSTRAINT events_title_check CHECK (title IS NULL OR length(trim(title)) BETWEEN 1 AND 120);
