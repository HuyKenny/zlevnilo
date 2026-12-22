-- Import ranking (src/import/evaluate.ts scoreOf) and price-history facts shown on the card.
ALTER TABLE deals ADD COLUMN quality REAL;
-- today's price is the lowest of the last N days of our daily checks of this shop
ALTER TABLE deals ADD COLUMN low_days INTEGER;
-- last_check compared with the typical price over N days (instead of the previous check)
ALTER TABLE deals ADD COLUMN comp_days INTEGER;
