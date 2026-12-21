-- Idempotent imports: one row per shop offer; re-running an import updates it instead of adding a copy.
ALTER TABLE deals ADD COLUMN source_key TEXT;
CREATE UNIQUE INDEX deals_source_key ON deals(source_key) WHERE source_key IS NOT NULL;
