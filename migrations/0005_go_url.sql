-- Tracked affiliate link from the network (CJ clickUrl). /go/ uses it only when it points to a known click host
-- and the deal's own URL is on the shop's allow-listed hosts.
ALTER TABLE deals ADD COLUMN go_url TEXT;
