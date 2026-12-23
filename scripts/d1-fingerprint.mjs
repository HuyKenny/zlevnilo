// Fingerprint of everything the static build shows from production D1 (approved deals, their status, votes,
// comments, the latest import check). The build publishes it as /build-state.txt; the hourly "changes" run of
// refresh.yml compares it with the live one and rebuilds only when it differs. Banner stats are left out on purpose:
// they change all the time and the page does not need them fresh.
//   node scripts/d1-fingerprint.mjs            prints the fingerprint (needs Cloudflare credentials like export-deals)
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const sql = `SELECT
  (SELECT COUNT(*) || '.' || IFNULL(MAX(id), 0) || '.' || TOTAL(votes_up) || '.' || TOTAL(votes_down) || '.' || TOTAL(comments)
     || '.' || TOTAL(status = 'active') || '.' || TOTAL(id * (status = 'active')) || '.' || IFNULL(MAX(checked_at), '') FROM deals WHERE moderation = 'approved') AS d,
  (SELECT COUNT(*) || '.' || IFNULL(MAX(id), 0) FROM comments WHERE status = 'visible') AS c,
  (SELECT COUNT(*) || '.' || IFNULL(MAX(created_at), '') FROM votes) AS v,
  (SELECT COUNT(*) || '.' || IFNULL(MAX(created_at), '') FROM guest_votes) AS g`;
const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'zlevnilo-prod', '--remote', '--env', 'production', '--json', '--command', sql], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
const row = JSON.parse(out)[0].results[0];
console.log(createHash('sha256').update(JSON.stringify(row)).digest('hex').slice(0, 20));
