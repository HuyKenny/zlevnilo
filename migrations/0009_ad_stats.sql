-- Sidebar ad slot ("Reklama"): viewable impressions and clicks per partner banner and day. The page picks a banner by
-- Thompson sampling over these counts, so banners people click get shown more. Views are sampled (1 in AD_VIEW_SAMPLE,
-- src/lib/ads.ts) to keep D1 writes low; clicks are all counted.
CREATE TABLE ad_stats (
  ad TEXT NOT NULL,
  day TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ad, day)
) WITHOUT ROWID;
