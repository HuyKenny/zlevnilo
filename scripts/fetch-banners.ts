// Partner banners for the sidebar ad slot ("Reklama"), from the networks' own creative lists, only for shops in our catalog.
//   node scripts/fetch-banners.ts            → candidates + a contact sheet in tmp/banners/ (nothing in the site changes)
//   node scripts/fetch-banners.ts --apply    → also writes public/img/ads/<id>.webp and src/data/banners.json
// CJ: link-search link-type=Banner for our website id (CJ_API_KEY). eHub: GET /v3/publishers/{id}/creatives
// (EHUB_API_KEY, EHUB_PUBLISHER_ID). Keys come from the environment only and are never printed.
// Curation: src/data/banner-block.json lists ids rejected by eye (stale offers, other countries, poor quality)
// and whole shops ("shop:<slug>") whose creatives do not suit the site.
// Banners change rarely, so this runs by hand (not nightly); the slot learns which ones people click (ad_stats in D1).
import fs from 'node:fs';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { XMLParser } from 'fast-xml-parser';
import { CJ_CLICK_HOSTS, CJ_PID, EHUB_AID, SHOPS } from '../src/data/catalog.ts';
import type { Shop } from '../src/lib/types.ts';

export interface Banner {
  id: string; // cj-<link id> | eh-<creative id>
  shop: string;
  w: number;
  h: number;
  src: string; // /img/ads/<id>.webp
  go: string; // tracked click URL (network host, our website / affiliate id)
}

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_IMG = path.join(ROOT, 'public/img/ads');
const OUT_JSON = path.join(ROOT, 'src/data/banners.json');
const BLOCK = path.join(ROOT, 'src/data/banner-block.json');
const TMP = path.join(ROOT, 'tmp/banners');
const APPLY = process.argv.includes('--apply');
const PER_SHOP = 2;
const MAX_BYTES = 120_000;
const UA = 'ZlevniloBot/1.0 (+https://zlevnilo.cz)';

/** Sizes that fit the 250–300 px sidebar without scaling up. */
const FITS = new Set(['300x250', '250x250', '300x300', '336x280', '300x600']);
const PREF = ['300x250', '300x600', '336x280', '300x300', '250x250'];
/** Seasonal or dated campaigns and other countries' variants: they go stale, so they never enter the pool. */
const STALE = /valent|v[áa]noc|xmas|christmas|black.?friday|cyber|velikono|easter|halloween|den matek|den otc|mikul[áa]|back.?to.?school|v[ýy]prodej|summer|l[ée]to|\b20(1\d|2[0-5])\b|silvestr|nov[ýy] rok/i;
const FOREIGN = /(^|[^a-z])(sk|hu|pl|de|at|ro)([^a-z]|$)|\.sk\b|\.hu\b|\.pl\b|slovensk|magyar/i;

const block = new Set<string>(fs.existsSync(BLOCK) ? (JSON.parse(fs.readFileSync(BLOCK, 'utf8')) as string[]) : []);
const shops = SHOPS.filter((s) => !s.adult);

interface Cand { id: string; shop: Shop; w: number; h: number; img: string; go: string; name: string; rank: number }

async function getText(url: string, headers: Record<string, string> = {}) {
  const res = await fetch(url, { headers: { 'user-agent': UA, ...headers }, signal: AbortSignal.timeout(40_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function cjCands(): Promise<Cand[]> {
  const key = process.env.CJ_API_KEY;
  if (!key) throw new Error('CJ_API_KEY not set');
  const byAdv = new Map(shops.filter((s) => s.cj).map((s) => [String(s.cj), s]));
  const ids = [...byAdv.keys()];
  const xml = new XMLParser({ ignoreAttributes: true, parseTagValue: false });
  const out: Cand[] = [];
  for (let i = 0; i < ids.length; i += 40) {
    for (let page = 1; page < 50; page++) {
      const q = new URLSearchParams({ 'website-id': CJ_PID, 'advertiser-ids': ids.slice(i, i + 40).join(','), 'link-type': 'Banner', 'records-per-page': '100', 'page-number': String(page) });
      const doc = xml.parse(await getText(`https://link-search.api.cj.com/v2/link-search?${q}`, { authorization: `Bearer ${key}` }));
      const raw = doc?.['cj-api']?.links?.link;
      const links: Record<string, string>[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
      for (const l of links) {
        const shop = byAdv.get(String(l['advertiser-id']));
        const size = `${l['creative-width']}x${l['creative-height']}`;
        const end = String(l['promotion-end-date'] ?? '').slice(0, 10);
        if (!shop || !FITS.has(size) || l['language'] !== 'Czech' || l['relationship-status'] !== 'joined') continue;
        if (/^\d{4}-\d{2}-\d{2}$/.test(end) && end < new Date().toISOString().slice(0, 10)) continue;
        const html = String(l['link-code-html'] ?? '');
        const img = /<img[^>]+src="([^"]+)"/.exec(html)?.[1];
        const go = /<a[^>]+href="([^"]+)"/.exec(html)?.[1];
        if (!img || !go) continue;
        let host = '';
        try { host = new URL(go).hostname; } catch { continue; }
        if (!CJ_CLICK_HOSTS.includes(host) || !go.includes(`/click-${CJ_PID}-`)) continue;
        out.push({ id: `cj-${l['link-id']}`, shop, w: Number(l['creative-width']), h: Number(l['creative-height']), img, go, name: String(l['link-name'] ?? ''), rank: Date.parse(String(l['last-updated'] ?? '')) || 0 });
      }
      if (links.length < 100) break;
      await new Promise((r) => setTimeout(r, 2600)); // link-search allows 25 calls a minute
    }
  }
  return out;
}

async function ehubCands(): Promise<Cand[]> {
  const key = process.env.EHUB_API_KEY, pid = process.env.EHUB_PUBLISHER_ID;
  if (!key || !pid) throw new Error('EHUB_API_KEY / EHUB_PUBLISHER_ID not set');
  const all: Record<string, string>[] = [];
  for (let page = 1; page < 200; page++) {
    const d = JSON.parse(await getText(`https://api.ehub.cz/v3/publishers/${encodeURIComponent(pid)}/creatives?apiKey=${encodeURIComponent(key)}&perPage=100&page=${page}`)) as { creatives?: Record<string, string>[] };
    const c = d.creatives ?? [];
    all.push(...c);
    if (c.length < 100) break;
  }
  // our shops carry the id of the campaign's default link creative; the campaign id ties the banners to the shop
  const byCreative = new Map(all.map((c) => [c.id, c]));
  const byCampaign = new Map<string, Shop>();
  for (const s of shops) { const c = s.ehub && byCreative.get(s.ehub); if (c) byCampaign.set(c.campaignId!, s); }
  const out: Cand[] = [];
  for (const c of all) {
    const shop = byCampaign.get(c.campaignId!);
    const m = /(\d{2,4})\s*[x×X]\s*(\d{2,4})/.exec(c.name ?? '');
    if (!shop || c.type !== 'image' || !m || !c.imageUrl || !/^[\w/.-]+$/.test(c.imageUrl)) continue;
    const size = `${m[1]}x${m[2]}`;
    if (!FITS.has(size)) continue;
    const go = `https://ehub.cz/system/scripts/click.php?a_aid=${EHUB_AID}&a_bid=${encodeURIComponent(c.id!)}`;
    // newer creatives have random hex ids, the old ones a zero-padded counter ("0003059B")
    out.push({ id: `eh-${c.id}`, shop, w: Number(m[1]), h: Number(m[2]), img: `https://doc.ehub.cz/b/${c.imageUrl}`, go, name: c.name ?? '', rank: /^[0-9a-f]{8}$/.test(c.id!) ? 1 : 0 });
  }
  return out;
}

function pick(cands: Cand[]): Cand[] {
  const ok = cands.filter((c) => !block.has(c.id) && !block.has(`shop:${c.shop.slug}`) && !STALE.test(c.name) && !FOREIGN.test(c.name));
  const byShop = new Map<string, Cand[]>();
  for (const c of ok) byShop.set(c.shop.slug, [...(byShop.get(c.shop.slug) ?? []), c]);
  const out: Cand[] = [];
  for (const list of byShop.values()) {
    list.sort((a, b) => b.rank - a.rank || PREF.indexOf(`${a.w}x${a.h}`) - PREF.indexOf(`${b.w}x${b.h}`));
    // one per size first (a square and a skyscraper read differently), then the newest
    const seen = new Set<string>();
    const first = list.filter((c) => !seen.has(`${c.w}x${c.h}`) && seen.add(`${c.w}x${c.h}`));
    out.push(...[...first, ...list.filter((c) => !first.includes(c))].slice(0, PER_SHOP));
  }
  return out;
}

async function main() {
  const [cj, eh] = await Promise.allSettled([cjCands(), ehubCands()]);
  const cands = [...(cj.status === 'fulfilled' ? cj.value : []), ...(eh.status === 'fulfilled' ? eh.value : [])];
  if (cj.status === 'rejected') console.log('cj failed:', (cj.reason as Error).message);
  if (eh.status === 'rejected') console.log('ehub failed:', (eh.reason as Error).message);
  const chosen = pick(cands);
  console.log(`candidates ${cands.length}, chosen ${chosen.length} from ${new Set(chosen.map((c) => c.shop.slug)).size} shops`);
  fs.mkdirSync(TMP, { recursive: true });
  const done: { c: Cand; file: string }[] = [];
  for (const c of chosen) {
    const file = path.join(TMP, `${c.id}.webp`);
    try {
      if (!fs.existsSync(file)) {
        const buf = Buffer.from(await (await fetch(c.img, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30_000) })).arrayBuffer());
        const meta = await sharp(buf).metadata();
        const rw = meta.width ?? 0, rh = meta.pageHeight ?? meta.height ?? 0;
        // the image must have the stated shape (a few px off or a 2× export is fine; some creatives are another format)
        if (rw < c.w - 2 || Math.abs(rw / rh - c.w / c.h) > 0.03 * (c.w / c.h)) { console.log(`skip ${c.id} ${c.shop.slug}: real size ${rw}x${rh}`); continue; }
        const exact = rw === c.w && rh === c.h;
        let out = exact
          ? await sharp(buf, { animated: true }).webp({ quality: 80, effort: 5 }).toBuffer()
          : await sharp(buf).resize(c.w, c.h, { fit: 'cover' }).webp({ quality: 80 }).toBuffer();
        if (out.length > MAX_BYTES) out = await sharp(buf).resize(c.w, c.h, { fit: 'cover' }).webp({ quality: 76 }).toBuffer(); // first frame only
        if (out.length > MAX_BYTES) { console.log(`skip ${c.id} ${c.shop.slug}: ${out.length} B`); continue; }
        fs.writeFileSync(file, out);
      }
      done.push({ c, file });
    } catch (e) {
      console.log(`skip ${c.id} ${c.shop.slug}: ${(e as Error).message}`);
    }
  }
  await sheet(done);
  if (!APPLY) return console.log(`review ${path.relative(ROOT, TMP)}/sheet-*.png, block bad ids in src/data/banner-block.json, then --apply`);
  fs.rmSync(OUT_IMG, { recursive: true, force: true });
  fs.mkdirSync(OUT_IMG, { recursive: true });
  const list: Banner[] = done
    .sort((a, b) => a.c.shop.slug.localeCompare(b.c.shop.slug) || a.c.id.localeCompare(b.c.id))
    .map(({ c, file }) => {
      fs.copyFileSync(file, path.join(OUT_IMG, `${c.id}.webp`));
      return { id: c.id, shop: c.shop.slug, w: c.w, h: c.h, src: `/img/ads/${c.id}.webp`, go: c.go };
    });
  fs.writeFileSync(OUT_JSON, JSON.stringify(list, null, 1) + '\n');
  console.log(`wrote ${list.length} banners`);
}

/** Contact sheets of 30 banners with id + shop, for curation by eye. */
async function sheet(done: { c: Cand; file: string }[]) {
  const W = 1500, cell = { w: 300, h: 330 }, cols = 5, per = 30;
  for (let p = 0; p * per < done.length; p++) {
    const part = done.slice(p * per, (p + 1) * per);
    const rows = Math.ceil(part.length / cols);
    const layers: OverlayOptions[] = [];
    for (const [i, { c, file }] of part.entries()) {
      const x = (i % cols) * cell.w, y = Math.floor(i / cols) * cell.h;
      const img = await sharp(file).resize(280, 280, { fit: 'inside' }).png().toBuffer();
      layers.push({ input: img, left: x + 10, top: y + 26 });
      const label = `${c.id} ${c.shop.slug} ${c.w}x${c.h}`.replace(/[<>&]/g, '');
      layers.push({ input: Buffer.from(`<svg width="300" height="24"><text x="10" y="17" font-size="13" font-family="sans-serif" fill="#000">${label}</text></svg>`), left: x, top: y });
    }
    await sharp({ create: { width: W, height: rows * cell.h, channels: 3, background: '#e8e8e8' } }).composite(layers).png().toFile(path.join(TMP, `sheet-${p + 1}.png`));
  }
}

await main();
