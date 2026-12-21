-- Votes of visitors without an account: one per deal and browser (random id in an HttpOnly cookie).
-- Rate limited per IP and browser; moved to the account when the visitor logs in.
CREATE TABLE guest_votes (
  guest TEXT NOT NULL,
  deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  dir INTEGER NOT NULL CHECK (dir IN (1, -1)),
  created_at TEXT NOT NULL,
  PRIMARY KEY (guest, deal_id)
) WITHOUT ROWID;
CREATE INDEX guest_votes_deal ON guest_votes(deal_id, dir);
