// Downloads the products of every CJ shop in the catalog into data/feeds/cj/<shop>.jsonl.gz (one Offer per line).
//   node scripts/fetch-cj.ts                 all CJ shops, the longest-unrefreshed first, within FETCH_CJ_BUDGET_MIN
//   node scripts/fetch-cj.ts notino albi     only these shops
//   FETCH_LIMIT=300 node scripts/fetch-cj.ts albi   small sample for local work
// Needs CJ_API_KEY and CJ_CID in the environment (shared CJ account; values live in local/CI secrets, never in the repo).
// Links are tracked with the public website id CJ_PID from the catalog. Nothing here prints a key or a raw API error body.
// Safety: a failed shop keeps its previous file; so does a shop whose product count shrank below 50 % of the last run.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { CJ_CLICK_HOSTS, CJ_PID, SHOPS } from '../src/data/catalog.ts';
import { normalizeGtin, parseMoney } from '../src/import/money.ts';
import { cleanDescription, type Offer } from '../src/import/parse.ts';
import type { Shop } from '../src/lib/types.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'data/feeds/cj');
const LIMIT = Number(process.env.FETCH_LIMIT ?? 0);
const SHOP_BUDGET_MS = Number(process.env.FETCH_SHOP_BUDGET_S ?? 1800) * 1000;
// Whole run: the nightly job has 240 min for CJ, the shops' feeds, the import and the build. With every joined CJ shop in
// the catalog (24. 12. 2026) one night is not enough for all of them, so the run takes the shops in order of their last
// good fetch (never fetched first) and stops starting new ones after this budget; the rest keep yesterday's file and
// come first next night.
const RUN_BUDGET_MS = Number(process.env.FETCH_CJ_BUDGET_MIN ?? 150) * 60_000;
const { CJ_API_KEY, CJ_CID } = process.env;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (m: string) => process.stderr.write(m + '\n');

interface CjProduct {
  id: string;
  title: string | null;
  description?: string | null;
  brand: string | null;
  gtin: string | null;
  link: string | null;
  imageLink: string | null;
  productType: string[] | null;
  availability: string | null;
  condition: string | null;
  price: { amount: string; currency: string } | null;
  salePrice: { amount: string } | null;
  salePriceEffectiveDateStart: string | null;
  salePriceEffectiveDateEnd: string | null;
  shipping: { price: { amount: string; currency: string } | null; service: string | null } | null;
  linkCode: { clickUrl: string } | null;
}

const FIELDS = `id title description brand gtin link imageLink productType availability condition price{ amount currency } salePrice{ amount }
  salePriceEffectiveDateStart salePriceEffectiveDateEnd shipping{ price{ amount currency } service } linkCode(pid:"${CJ_PID}"){ clickUrl }`;

async function request<T>(query: string): Promise<T> {
  const ctrl = new AbortController();
  // hard watchdog over connect + headers + body: a stalled CJ connection once hung a run for 10+ minutes
  const timer = setTimeout(() => ctrl.abort(new Error('timeout')), 120_000);
  try {
    const res = await fetch('https://ads.api.cj.com/query', {
      method: 'POST',
      headers: { authorization: `Bearer ${CJ_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ query }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = (await res.json()) as { data?: { shoppingProducts: T }; errors?: unknown };
    if (j.errors || !j.data) throw new Error('CJ GraphQL error');
    return j.data.shoppingProducts;
  } finally {
    clearTimeout(timer);
  }
}

// Set when a shop failed on 403 after all retries: CJ keeps refusing us (24. 12. 2026 it refused every request for 4 h,
// at ~10 min of back-off per shop the run hit the job timeout and never deployed). While set, a request gets no retries,
// so the remaining shops fail in a second each and keep their previous files; the first answer that works clears it.
let refusing = false;

async function gql<T>(query: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await request<T>(query);
      refusing = false;
      return r;
    } catch (e) {
      if (attempt === 6 || (refusing && String(e).includes('403'))) throw e;
      // CJ answers 403 for a while after bursts (and to parallel requests): back off hard, stay sequential
      const wait = (String(e).includes('403') ? 30_000 : 6_000) * (attempt + 1);
      log(`  CJ retry ${attempt + 1} in ${wait / 1000}s: ${(e as Error).message}`);
      await sleep(wait);
    }
  }
}

const hostOf = (u: string) => {
  try {
    return new URL(u).hostname;
  } catch {
    return '';
  }
};

/** CJ product → our Offer (haléře, delivery, sale window, tracked link). Exported for tests. */
export function toOffer(shop: Shop, p: CjProduct, now = new Date()): (Offer & { go: string | null }) | null {
  if (!p.title || !p.link || !p.price || p.price.currency !== 'CZK') return null;
  if (!shop.hosts.includes(hostOf(p.link))) return null; // product links must stay on the shop's own hosts
  const regular = parseMoney(p.price.amount, true);
  if (!regular) return null;
  const sale = p.salePrice ? parseMoney(p.salePrice.amount, true) : null;
  const t = now.getTime();
  const inWindow =
    (!p.salePriceEffectiveDateStart || Date.parse(p.salePriceEffectiveDateStart) <= t) &&
    (!p.salePriceEffectiveDateEnd || Date.parse(p.salePriceEffectiveDateEnd) >= t);
  const onSale = sale !== null && sale > 0 && sale < regular && inWindow;
  const price = onSale ? sale : regular;
  let shipping = p.shipping?.price && p.shipping.price.currency === 'CZK' ? parseMoney(p.shipping.price.amount) : null;
  // "PPL, doprava zdarma od 1500 CZK": the stated fee does not apply above the threshold
  const free = /zdarma od\s*([\d\s.,]+)\s*(?:CZK|Kč)/i.exec(p.shipping?.service ?? '');
  if (free && shipping) {
    const from = parseMoney(free[1]!);
    if (from !== null && price >= from) shipping = 0;
  }
  const click = p.linkCode?.clickUrl ?? null;
  const go = click && CJ_CLICK_HOSTS.includes(hostOf(click)) && click.includes(`click-${CJ_PID}-`) ? click : null;
  const avail = (p.availability ?? '').toLowerCase().replace(/[\s-]+/g, '_');
  return {
    shop: shop.slug,
    offerId: p.id,
    ean: normalizeGtin(p.gtin),
    title: p.title.trim(),
    url: p.link,
    price,
    listPrice: onSale ? regular : null,
    shipping,
    inStock: avail === 'in_stock' || avail === 'instock',
    isNew: !p.condition || p.condition.toLowerCase() === 'new',
    brand: p.brand?.trim() || null,
    image: p.imageLink?.startsWith('https://') ? p.imageLink : null,
    description: cleanDescription(p.description),
    category: (p.productType ?? []).join(' | ') || null,
    coupon: null,
    go,
  };
}

async function fetchShop(shop: Shop) {
  const base = `companyId:"${CJ_CID}", partnerIds:["${shop.cj}"], currency:"CZK"`;
  const got = new Map<string, CjProduct>();
  const started = Date.now();
  const count = async (lo: number, hi: number) =>
    (await gql<{ totalCount: number }>(`{ shoppingProducts(${base}, lowPrice:${lo}, highPrice:${hi}, limit:1){ totalCount } }`)).totalCount;

  // CJ fails for offset >= 10 000 and its paging order is unstable, so only price bands of <= 1 000 rows are safe.
  async function grab(lo: number, hi: number): Promise<void> {
    if (Date.now() - started > SHOP_BUDGET_MS) throw new Error('over the time budget');
    if (LIMIT && got.size >= LIMIT) return;
    const n = await count(lo, hi);
    if (process.env.FETCH_DEBUG) log(`  band ${lo}–${hi}: ${n}`);
    await sleep(300);
    if (n === 0) return;
    if (n <= 1000 || hi - lo < 0.02 || LIMIT) {
      for (const offset of n > 1000 && hi - lo < 0.02 ? [0, 1000] : [0]) {
        const x = await gql<{ resultList: CjProduct[] }>(`{ shoppingProducts(${base}, lowPrice:${lo}, highPrice:${hi}, limit:1000, offset:${offset}){ resultList{ ${FIELDS} } } }`);
        for (const p of x.resultList) got.set(p.id, p);
        await sleep(500);
      }
      return;
    }
    const mid = hi - lo >= 50 ? Math.floor((lo + hi) / 2) : Math.round(((lo + hi) / 2) * 100) / 100;
    await grab(lo, mid);
    await grab(Math.round((mid + 0.01) * 100) / 100, hi);
  }

  const edges = [0, 100, 200, 300, 500, 800, 1200, 1800, 2500, 3500, 5000, 7000, 10000, 15000, 25000, 40000, 2000000];
  for (let i = 0; i < edges.length - 1; i++) await grab(i === 0 ? 0 : edges[i]! + 0.01, edges[i + 1]!);
  return [...got.values()];
}

function countLines(file: string) {
  try {
    return zlib.gunzipSync(fs.readFileSync(file)).toString('utf8').split('\n').filter(Boolean).length;
  } catch {
    return 0;
  }
}

async function main() {
  if (!CJ_API_KEY || !CJ_CID) throw new Error('CJ_API_KEY and CJ_CID must be set');
  const only = process.argv.slice(2);
  // in the order given on the command line (small shops first gives early results)
  fs.mkdirSync(OUT, { recursive: true });
  const rp = path.join(OUT, 'fetch-report.json');
  type Row = { shop: string; ok: boolean; offers: number; error?: string; seconds?: number; at?: string };
  const old = fs.existsSync(rp) ? (JSON.parse(fs.readFileSync(rp, 'utf8')).shops as Row[]) : [];
  // last good fetch per shop: the report's own time, else the file's age (reports before 24. 12. had no per-shop time)
  const lastOk = (slug: string) => {
    const r = old.find((x) => x.shop === slug);
    if (r?.ok && r.at) return Date.parse(r.at);
    const f = path.join(OUT, `${slug}.jsonl.gz`);
    return fs.existsSync(f) ? fs.statSync(f).mtimeMs : 0;
  };
  const shops = only.length
    ? only.map((x) => SHOPS.find((s) => s.slug === x && s.cj)).filter((s) => s !== undefined)
    : SHOPS.filter((s) => s.cj).sort((a, b) => lastOk(a.slug) - lastOk(b.slug));
  const report: Row[] = [];
  const runStart = Date.now();
  for (const [i, shop] of shops.entries()) {
    if (!only.length && Date.now() - runStart > RUN_BUDGET_MS) {
      log(`run budget used: ${shops.length - i} shops keep their previous file and go first next time`);
      break;
    }
    const dest = path.join(OUT, `${shop.slug}.jsonl.gz`);
    const prev = fs.existsSync(dest) ? countLines(dest) : 0;
    const t0 = Date.now();
    try {
      const now = new Date();
      const offers = (await fetchShop(shop)).map((p) => toOffer(shop, p, now)).filter((o) => o !== null);
      if (!offers.length || (prev && offers.length < prev * 0.5 && !LIMIT)) {
        log(`${shop.slug}: only ${offers.length} offers (previous ${prev}) — keeping previous file`);
        report.push({ shop: shop.slug, ok: false, offers: prev, error: `shrank to ${offers.length}` });
        continue;
      }
      const tmp = dest + '.tmp';
      fs.writeFileSync(tmp, zlib.gzipSync(offers.map((o) => JSON.stringify(o)).join('\n') + '\n'));
      fs.renameSync(tmp, dest);
      const seconds = Math.round((Date.now() - t0) / 1000);
      log(`${shop.slug}: ${offers.length} offers in ${seconds}s (struck price on ${offers.filter((o) => o.listPrice !== null).length}, EAN on ${offers.filter((o) => o.ean).length})`);
      report.push({ shop: shop.slug, ok: true, offers: offers.length, seconds, at: new Date().toISOString() });
    } catch (e) {
      if (String(e).includes('403')) refusing = true;
      log(`${shop.slug}: FAILED (${(e as Error).message}) — keeping previous file (${prev} offers)`);
      report.push({ shop: shop.slug, ok: false, offers: prev, error: (e as Error).message });
    }
  }
  const merged = new Map(old.map((r) => [r.shop, r]));
  for (const r of report) merged.set(r.shop, r);
  fs.writeFileSync(rp, JSON.stringify({ at: new Date().toISOString(), shops: [...merged.values()] }, null, 1));
}

if (import.meta.main) await main();
