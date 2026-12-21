-- The outbox becomes the queue for alert e-mails written by the nightly import: /api/cron/outbox sends unsent rows
-- (one digest per recipient) once a mail provider is configured, then stamps sent_at.
ALTER TABLE outbox ADD COLUMN sent_at TEXT;
ALTER TABLE outbox ADD COLUMN alert_id INTEGER;
ALTER TABLE outbox ADD COLUMN deal_id INTEGER;
-- rows queued while mail was off are never sent retroactively
UPDATE outbox SET sent_at = created_at;
CREATE INDEX outbox_unsent ON outbox (id) WHERE sent_at IS NULL;
