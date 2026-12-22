// Exports approved deals (+ visible comments) from D1 into src/data/generated/deals.json for the static build.
//   node scripts/export-deals.mjs --local      local D1 (marks the file as local data → noindex build)
//   node scripts/export-deals.mjs --remote     production D1 (only in CI with Kenny's go-ahead)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const where = process.argv.includes('--remote') ? '--remote' : '--local';
const run = (sql) =>
  JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', where === '--remote' ? 'zlevnilo-prod' : 'zlevnilo', where, ...(where === '--remote' ? ['--env', 'production'] : []), '--json', '--command', sql], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 }).toString())[0].results;

const deals = run(`SELECT d.*, u.name AS author FROM deals d LEFT JOIN users u ON u.id = d.author_id WHERE d.moderation = 'approved' ORDER BY d.id`);
const comments = run(`SELECT c.id, c.deal_id, c.parent_id, c.body, c.created_at, u.name AS author FROM comments c JOIN users u ON u.id = c.user_id WHERE c.status = 'visible' ORDER BY c.id`);
const day = Date.now() - 86_400_000;
const votes24 = Object.fromEntries(run(`SELECT deal_id, SUM(dir) AS n FROM (SELECT deal_id, dir, created_at FROM votes UNION ALL SELECT deal_id, dir, created_at FROM guest_votes) WHERE created_at >= '${new Date(day).toISOString()}' GROUP BY deal_id`).map((r) => [r.deal_id, r.n]));

const out = {
  _local: where === '--local',
  deals: deals.map((d) => ({
    id: d.id,
    slug: d.slug,
    ean: d.ean ?? undefined,
    kind: d.kind,
    status: d.status,
    origin: d.origin,
    title: d.title,
    price: d.price,
    comparison: d.comp_kind
      ? { kind: d.comp_kind, price: d.comp_price, shopsCompared: d.comp_shops ?? undefined, nextShop: d.comp_next_shop ?? undefined, checkedAt: d.checked_at ?? d.created_at, sameDelivery: !!d.comp_same_delivery, days: d.comp_days ?? undefined }
      : null,
    shipping: d.shipping,
    shop: d.shop,
    brand: d.brand ?? undefined,
    category: d.category,
    author: d.author ?? (d.origin === 'import' ? 'import' : 'redakce'),
    createdAt: d.created_at,
    expiresAt: d.expires_at,
    checkedAt: d.checked_at,
    image: d.image,
    imageMore: d.image_more ? JSON.parse(d.image_more) : [], // fallbacks for scripts/images.mjs, removed there
    imageAlt: d.title,
    summary: d.summary,
    body: d.body ? d.body.split(/\n{2,}/) : [],
    code: d.code,
    notice: d.notice ?? undefined,
    lowDays: d.low_days ?? undefined,
    quality: d.quality ?? undefined,
    url: d.url,
    affiliate: !!d.affiliate,
    votesUp: d.votes_up,
    votesDown: d.votes_down,
    votes24h: votes24[d.id] ?? 0,
    comments: d.comments,
    editorsPick: !!d.editors_pick,
  })),
  comments: comments.map((c) => ({ id: c.id, dealId: c.deal_id, parentId: c.parent_id, author: c.author, text: c.body, createdAt: c.created_at })),
  discussions: [],
};
const file = path.join(ROOT, 'src/data/generated/deals.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify(out, null, 1));
console.log(`exported ${out.deals.length} deals, ${out.comments.length} comments from ${where} D1 → ${path.relative(ROOT, file)}`);

// Sidebar ad slot: clicks and sampled views per banner over the last 90 days (missing table = no data yet).
let ads = {};
try {
  const since = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);
  ads = Object.fromEntries(run(`SELECT ad, SUM(clicks) AS c, SUM(views) AS v FROM ad_stats WHERE day >= '${since}' GROUP BY ad`).map((r) => [r.ad, [r.c, r.v]]));
} catch {
  console.log('ad_stats not readable, banners start without history');
}
fs.writeFileSync(path.join(ROOT, 'src/data/generated/ad-stats.json'), JSON.stringify(ads));
console.log(`ad stats for ${Object.keys(ads).length} banners`);
