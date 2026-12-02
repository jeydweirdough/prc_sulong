-- Question tags: free-form lower-case labels, filterable via GIN.
ALTER TABLE questions
    ADD COLUMN tags text[] NOT NULL DEFAULT '{}'::text[],
    ADD CONSTRAINT questions_tags_max CHECK (cardinality(tags) <= 20);
CREATE INDEX questions_tags_gin ON questions USING gin (tags);
