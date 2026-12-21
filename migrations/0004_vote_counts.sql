-- Counters are recomputed from the vote rows inside the same transaction as the vote change, so
-- concurrent requests can never double count. base_* holds votes that exist without rows (imports, seeds).
ALTER TABLE deals ADD COLUMN base_up INTEGER NOT NULL DEFAULT 0;
ALTER TABLE deals ADD COLUMN base_down INTEGER NOT NULL DEFAULT 0;
CREATE INDEX votes_deal ON votes(deal_id, dir);
UPDATE deals SET
  base_up = votes_up - (SELECT COUNT(*) FROM votes v WHERE v.deal_id = deals.id AND v.dir = 1),
  base_down = votes_down - (SELECT COUNT(*) FROM votes v WHERE v.deal_id = deals.id AND v.dir = -1);
