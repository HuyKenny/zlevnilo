// Seeds the LOCAL D1 with the sample deals, users and comments (ids match the static pages,
// so votes and comments line up). Refuses anything but --local.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { slugify } from '../src/lib/format.ts';
import { normalizeUrl } from '../src/lib/url.ts';
import { USERS } from '../src/data/catalog.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
// --empty: only the two system accounts (redakce = admin, import = moderator), no sample deals, users or comments
const EMPTY = process.argv.includes('--empty');
const data = EMPTY ? { deals: [], comments: [] } : JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/sample/deals.json'), 'utf8'));
const NOW = Date.now();
const ago = (m) => new Date(NOW - (m ?? 0) * 60_000).toISOString();
const ahead = (m) => new Date(NOW + m * 60_000).toISOString();
const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

const lines = ['DELETE FROM notifications; DELETE FROM alerts; DELETE FROM saves; DELETE FROM votes; DELETE FROM comments; DELETE FROM reports; DELETE FROM deals; DELETE FROM sessions; DELETE FROM login_tokens; DELETE FROM users; DELETE FROM rate; DELETE FROM outbox;'];
USERS.forEach((u, i) => {
  if (EMPTY && u.username !== 'redakce' && u.username !== 'import') return;
  // local-only addresses (.invalid never resolves), so no real person is ever e-mailed from a seed
  lines.push(`INSERT INTO users (id, email, name, role, created_at) VALUES (${i + 1}, ${q(`${u.username}@zlevnilo.invalid`)}, ${q(u.username)}, ${q(u.role ?? 'user')}, ${q(`${u.joined}T08:00:00.000Z`)});`);
});
const uid = (name) => USERS.findIndex((u) => u.username === name) + 1 || null;

for (const d of data.deals) {
  const c = d.comparison ?? null;
  lines.push(
    `INSERT INTO deals (id, slug, kind, status, origin, moderation, title, price, comp_kind, comp_price, comp_shops, comp_next_shop, shipping, shop, brand, category, author_id, url, url_norm, affiliate, code, summary, body, image, editors_pick, votes_up, votes_down, base_up, base_down, comments, created_at, expires_at, checked_at) VALUES (` +
      [d.id, slugify(d.title), d.kind, d.status, d.origin, 'approved', d.title, d.price, c?.kind, c?.price, c?.shopsCompared, c?.nextShop, d.shipping, d.shop, d.brand, d.category, uid(d.author), d.url, normalizeUrl(d.url) ?? d.url, d.affiliate ? 1 : 0, d.code, d.summary, (d.body ?? []).join('\n\n'), d.image, d.editorsPick ? 1 : 0, d.votesUp, d.votesDown, d.votesUp, d.votesDown, 0, ago(d.ageMin), d.expiresAt ?? (d.expiresInMin ? ahead(d.expiresInMin) : null), c ? ago(c.ageMin) : null]
        .map(q)
        .join(', ') +
      ');',
  );
}
for (const c of data.comments ?? []) {
  lines.push(`INSERT INTO comments (id, deal_id, user_id, parent_id, body, created_at) VALUES (${c.id}, ${c.dealId}, ${uid(c.author)}, ${q(c.parentId ?? null)}, ${q(c.text)}, ${q(ago(c.ageMin))});`);
}
lines.push('UPDATE deals SET comments = (SELECT COUNT(*) FROM comments WHERE comments.deal_id = deals.id);');

const out = path.join(ROOT, '.wrangler/seed.sql');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, lines.join('\n') + '\n');
execFileSync('npx', ['wrangler', 'd1', 'execute', 'zlevnilo', '--local', '--file', out], { stdio: 'inherit', cwd: ROOT });
console.log(`seeded ${EMPTY ? 2 : USERS.length} users, ${data.deals.length} deals, ${(data.comments ?? []).length} comments (local D1)`);
