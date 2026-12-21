#!/usr/bin/env bash
# Production refresh of zlevnilo.cz (Cloudflare Pages project "zlevnilo", D1 "zlevnilo-prod").
#   scripts/deploy-prod.sh            import CJ feeds already in data/feeds/cj/ → D1 → export → build → deploy
#   scripts/deploy-prod.sh --fetch    download the CJ feeds first (~45 min, sequential; needs CJ_API_KEY + CJ_CID)
#   scripts/deploy-prod.sh --quick    no import: rebuild from the current production data (CSS/JS/text fixes)
# Needs CLOUDFLARE_API_TOKEN (or CLOUDFLARE_EMAIL + CLOUDFLARE_API_KEY) and CLOUDFLARE_ACCOUNT_ID in the environment.
# Runs nightly in GitHub Actions (.github/workflows/refresh.yml); manual runs: Actions → refresh → mode.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${1:-}" == "--fetch" ]]; then node scripts/fetch-cj.ts; fi
if [[ "${1:-}" != "--quick" ]]; then node scripts/import.ts --cj --apply-remote; fi
node scripts/export-deals.mjs --remote
node scripts/images.mjs
ZL_ENV=production npx astro build
node scripts/pages-bundle.mjs
npx wrangler pages deploy dist --project-name zlevnilo --branch main --commit-dirty=true
