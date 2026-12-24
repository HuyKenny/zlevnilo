#!/usr/bin/env bash
# Production refresh of zlevnilo.cz (Cloudflare Pages project "zlevnilo", D1 "zlevnilo-prod").
#   scripts/deploy-prod.sh            import CJ feeds already in data/feeds/cj/ → D1 → export → build → deploy
#   scripts/deploy-prod.sh --fetch    download CJ (~35 min, sequential; CJ_API_KEY + CJ_CID) and, at the same time,
#                                     the eHub XML feeds (FEEDS_JSON = inline JSON or a file; the URLs carry tokens)
#   scripts/deploy-prod.sh --feeds    daytime: the shops' feeds without CJ (~20 min) + coupons + import + deploy
#   scripts/deploy-prod.sh --quick    no import: rebuild from the current production data (CSS/JS/text fixes)
# Needs CLOUDFLARE_API_TOKEN (or CLOUDFLARE_EMAIL + CLOUDFLARE_API_KEY) and CLOUDFLARE_ACCOUNT_ID in the environment.
# Runs nightly in GitHub Actions (.github/workflows/refresh.yml); manual runs: Actions → refresh → mode.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${1:-}" == "--fetch" ]]; then
  # different servers: CJ (one API, strictly sequential) and the eHub shops' feeds run side by side.
  # A failed fetch keeps the previous files, so the import still runs on what is there.
  node scripts/fetch-feeds.ts & feeds=$!
  node scripts/fetch-cj.ts || echo "fetch-cj failed, previous CJ files kept"
  wait $feeds || echo "fetch-feeds failed, previous feed files kept"
fi
# daytime refresh: the shops' own feeds (eHub, AffiliatePort, Dognet, Alza; ~20 min) without CJ, which other projects
# use during the day and which refuses parallel requests; CJ prices come from the nightly --fetch run
if [[ "${1:-}" == "--feeds" ]]; then node scripts/fetch-feeds.ts || echo "fetch-feeds failed, previous feed files kept"; fi
# coupons and promotions change daily and take seconds: fetched on every non-quick run (EHUB_* + CJ_API_KEY)
if [[ "${1:-}" != "--quick" ]]; then node scripts/fetch-coupons.ts || echo "fetch-coupons failed, previous coupons kept"; fi
# what a click on each partner banner is worth (CJ EPC, eHub commission, our own banner sales): ~20 s; quick runs reuse
# the cached copy
if [[ "${1:-}" != "--quick" ]]; then node scripts/ad-value.ts || echo "ad-value failed, previous values kept"; fi
if [[ -f data/snapshot/ad-value.json && ! -f src/data/generated/ad-value.json ]]; then mkdir -p src/data/generated && cp data/snapshot/ad-value.json src/data/generated/; fi
# the import holds ~5 M feed offers plus their price history: heap = machine RAM minus 2.5 GB for gunzip buffers and
# the rest of the system (GitHub runner 16 GB → ~13.5 GB; it ran out at a fixed 4 GB on 23. 12. 2026), never below 4 GB
heap_mb=$(awk '/MemTotal/ {m = int($2 / 1024) - 2560; print (m < 4096 ? 4096 : m)}' /proc/meminfo 2>/dev/null || echo 4096)
# --max: best deals taken per run (live ones that still qualify stay on top of it). 400 since 24. 12. 2026: 45 k offers pass
# the thresholds and every live deal is a page people search for ("<goods> výprodej"); 160 kept the site at ~500 deals
if [[ "${1:-}" != "--quick" ]]; then echo "import heap: ${heap_mb} MB"; node --max-old-space-size="$heap_mb" scripts/import.ts --cj --ehub --max "${ZL_MAX_DEALS:-400}" --show-codes --apply-remote; fi
# alert e-mails queued by the import: sent by the site itself (provider key lives only in Pages secrets)
if [[ "${1:-}" != "--quick" && -n "${CRON_SECRET:-}" ]]; then
  curl -fsS -m 120 -X POST -H "authorization: Bearer ${CRON_SECRET}" https://zlevnilo.cz/api/cron/outbox || echo "outbox send failed, rows stay queued"
  echo
fi
node scripts/export-deals.mjs --remote
# what this build shows from D1: the hourly check compares it with the live copy (scripts/d1-fingerprint.mjs)
node scripts/d1-fingerprint.mjs > public/build-state.txt || rm -f public/build-state.txt
node scripts/images.mjs
ZL_ENV=production npx astro build
node scripts/pages-bundle.mjs
# the sitemap that is live now: after the deploy, IndexNow gets only what is new or changed
prev_sitemap=$(mktemp); curl -fsS -m 30 https://zlevnilo.cz/sitemap.xml -o "$prev_sitemap" || : > "$prev_sitemap"
npx wrangler pages deploy dist --project-name zlevnilo --branch main --commit-dirty=true
node scripts/indexnow.mjs "$prev_sitemap" || echo "indexnow failed (not needed for the deploy)"
rm -f "$prev_sitemap"
