-- Fallback product photos (JSON array of https URLs from other partners selling the same EAN). The importer fills it,
-- scripts/images.mjs tries them in order when the first photo is missing or cannot be downloaded.
ALTER TABLE deals ADD COLUMN image_more TEXT;
