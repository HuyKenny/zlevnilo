// Feed importer. Local only unless run in CI with real secrets:
//   node scripts/import.ts --sample [--apply-local]      sample feeds from samples/feeds
//   node scripts/import.ts --feeds <file.json> [--apply-local]
//   node scripts/import.ts --cj --ehub [--apply-local]   shops prepared by scripts/fetch-cj.ts (data/feeds/cj/) and
//                                                        scripts/fetch-feeds.ts (eHub XML feeds → data/feeds/ehub/)
// Caps per run: --per-shop N (default 8), --max N (default 80).
// Prints a report, writes SQL (idempotent upserts) and the new price snapshot (gzip, outside D1).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { BRANDS, SHOPS, shopBySlug } from '../src/data/catalog.ts';
import { cleanBrand } from '../src/lib/brand-name.ts';
import { alertMatches, type AlertCond } from '../src/lib/alert-match.ts';
import { slugify } from '../src/lib/format.ts';
import { normalizeUrl, shopForUrl } from '../src/lib/url.ts';
import { ADULT_SHOPS, brandKey, capCandidates, evaluate, isStaleListing, listShare, nextSnapshot, representatives, snapEntry, snapKey, THRESHOLDS, variantKey, type Candidate, type Snapshot } from '../src/import/evaluate.ts';
import { dayOf } from '../src/import/history.ts';
import { bestDescription } from '../src/import/describe.ts';
import type { Coupon } from './fetch-coupons.ts';
import { bestCode, pageKey, parseCouponRule, type CouponRule } from '../src/import/coupon-rules.ts';
import { checkPage, mapPool, type PageState } from '../src/import/page-check.ts';
import { DEFAULT_LIMITS, fetchFeed } from '../src/import/fetch.ts';
import { effectivePrice, isMedicine, isPrescription, parseGoogle, parseHeureka, type Offer } from '../src/import/parse.ts';
import { readSnapshot, writeSnapshot } from '../src/import/snapshot.ts';

interface FeedConf { shop: string; type: 'google' | 'heureka' | 'prepared'; url: string; defaultCategory?: string; affiliate?: boolean; maxBytes?: number }

const ROOT = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const SAMPLE = flag('--sample');
const CJ = flag('--cj');
const EHUB = flag('--ehub');
const PREPARED = CJ || EHUB;
const PER_SHOP = Number(opt('--per-shop') ?? 8);
const MAX = Number(opt('--max') ?? 80);
// FEEDS_JSON (CI secret) may hold the JSON itself (the gzipped "gz:" form is read only by fetch-feeds.ts); --feeds takes a file. Feed URLs carry tokens: never print them.
const inline = !SAMPLE && !PREPARED && !opt('--feeds') && process.env.FEEDS_JSON?.trim().startsWith('[') ? process.env.FEEDS_JSON : null;
const feedsFile = SAMPLE ? path.join(ROOT, 'samples/feeds/feeds.json') : opt('--feeds') ?? (PREPARED ? undefined : process.env.FEEDS_JSON);
if (!feedsFile && !inline && !PREPARED) throw new Error('usage: --sample | --feeds <file.json> (or FEEDS_JSON) | --cj | --ehub');
const feeds: FeedConf[] = feedsFile || inline ? (JSON.parse(inline ?? fs.readFileSync(feedsFile!, 'utf8')) as FeedConf[]) : [];
if (CJ)
  for (const s of SHOPS.filter((x) => x.cj))
    feeds.push({ shop: s.slug, type: 'prepared', url: `data/feeds/cj/${s.slug}.jsonl.gz`, defaultCategory: s.defaultCategory, affiliate: true });
if (EHUB)
  for (const s of SHOPS.filter((x) => x.ehub || x.linkParams || x.ap || x.dg))
    feeds.push({ shop: s.slug, type: 'prepared', url: `data/feeds/ehub/${s.slug}.jsonl.gz`, defaultCategory: s.defaultCategory, affiliate: true });
const snapFile = path.join(ROOT, 'data/snapshot', SAMPLE ? 'sample.json.gz' : PREPARED && !feedsFile && !inline ? 'prepared.json.gz' : 'feeds.json.gz');
// the CJ-only runs before 21. 12. 2026 kept their snapshot in cj.json.gz
const legacySnap = path.join(ROOT, 'data/snapshot/cj.json.gz');
if (PREPARED && !fs.existsSync(snapFile) && fs.existsSync(legacySnap)) fs.copyFileSync(legacySnap, snapFile);
const now = new Date(process.env.ZL_NOW ?? Date.now());
const nowIso = now.toISOString();

// 1) fetch + parse, one feed at a time; a broken feed never stops the others
const offers: Offer[] = [];
const report: { shop: string; offers: number; error?: string }[] = [];
const prev: Snapshot = SAMPLE ? JSON.parse(fs.readFileSync(path.join(ROOT, 'samples/feeds/snapshot-prev.json'), 'utf8')) : readSnapshot(snapFile);

/** Calls fn for every usable line (in stock, new, from the minimum price) of a prepared .jsonl.gz file. */
function eachPrepared(file: string, fn: (o: Offer) => void) {
  // lines are decoded one by one from the buffer: a 400 k-line file with descriptions would exceed V8's string limit
  const buf = zlib.gunzipSync(fs.readFileSync(file));
  for (let a = 0, b = buf.indexOf(10); a < buf.length; a = b + 1, b = buf.indexOf(10, a)) {
    if (b < 0) b = buf.length;
    if (b === a) continue;
    const o = JSON.parse(buf.toString('utf8', a, b)) as Offer;
    if (o.inStock && o.isNew && effectivePrice(o) >= THRESHOLDS.minPrice && !isPrescription(o.category)) fn(o);
  }
}

// Prepared feeds carry ~3 M usable offers; holding all of them would need ~8 GB. Pass 1 counts in how many shops each
// EAN is sold, so pass 2 keeps full offers only where a rule can fire (EAN in ≥ minShops shops, a struck price deep
// enough, a price below the last check). Every usable offer still lands in the snapshot and in the list-price share.
const preparedFiles = feeds.filter((f) => f.type === 'prepared').map((f) => ({ shop: f.shop, file: path.resolve(ROOT, f.url) }));
const eanShops = new Map<string, number>(); // ean → (number of shops) * 4096 + index of the last shop seen
const brandShops = new Map<string, number>(); // brand key → the same; demand hint for the ranking
const countShop = (m: Map<string, number>, k: string, i: number) => {
  const v = m.get(k);
  if (v === undefined) m.set(k, 4096 + i);
  else if (v % 4096 !== i) m.set(k, (Math.floor(v / 4096) + 1) * 4096 + i);
};
preparedFiles.forEach(({ file }, i) => {
  if (!fs.existsSync(file)) return;
  eachPrepared(file, (o) => {
    if (o.ean) countShop(eanShops, o.ean, i);
    if (o.brand) countShop(brandShops, brandKey(o.brand), i);
  });
});
const preparedSnap: Snapshot = {};
const preparedShare = new Map<string, number>();
const mayQualify = (o: Offer) => {
  const eff = effectivePrice(o);
  if (o.ean && Math.floor((eanShops.get(o.ean) ?? 0) / 4096) >= THRESHOLDS.minShops) return true;
  if (o.listPrice !== null && eff <= o.listPrice * (1 - THRESHOLDS.shopListPct / 100)) return true;
  const p = prev[snapKey(o)];
  return !!p && (eff < p.price || (o.shipping ?? 0) < (p.shipping ?? 0));
};
for (const f of feeds) {
  if (!SHOPS.some((s) => s.slug === f.shop)) { report.push({ shop: f.shop, offers: 0, error: 'unknown shop (not in catalog allow-list)' }); continue; }
  try {
    let parsed: Offer[];
    if (f.type === 'prepared') {
      // already normalised by scripts/fetch-cj.ts / fetch-feeds.ts (haléře, sale window, tracked link)
      const file = path.resolve(ROOT, f.url);
      if (!fs.existsSync(file)) throw new Error('not downloaded yet');
      // ~2 M prepared offers: keep only those that can ever become a deal (in stock, new, from the minimum price);
      // the rest would only cost memory. Lines are parsed one by one, never as one giant array of strings.
      parsed = [];
      let usable = 0, withList = 0;
      eachPrepared(file, (o) => {
        if (shopForUrl(o.url)?.slug !== f.shop || isStaleListing(o)) return;
        usable++;
        if (o.listPrice !== null) withList++;
        preparedSnap[snapKey(o)] = snapEntry(o, nowIso, prev);
        if (mayQualify(o)) parsed.push(o);
      });
      preparedShare.set(f.shop, usable ? withList / usable : 0);
      for (const o of parsed) offers.push(o);
      report.push({ shop: f.shop, offers: usable });
      continue;
    } else {
      const src = /^https?:/.test(f.url) ? f.url : path.resolve(ROOT, f.url);
      const xml = await fetchFeed(src, { ...DEFAULT_LIMITS, maxBytes: f.maxBytes ?? DEFAULT_LIMITS.maxBytes });
      parsed = f.type === 'google' ? parseGoogle(xml, f.shop, now) : parseHeureka(xml, f.shop);
    }
    // product URLs must belong to the shop's allow-listed hosts (no open redirects via feed content)
    const ok = parsed.filter((o) => shopForUrl(o.url)?.slug === f.shop && !isStaleListing(o));
    for (const o of ok) offers.push(o); // no spread: a 240k-item feed overflows the call stack
    report.push({ shop: f.shop, offers: ok.length });
  } catch (e) {
    report.push({ shop: f.shop, offers: 0, error: (e as Error).message });
  }
}

const mem = (label: string) => console.log(`memory ${label}: heap ${Math.round(process.memoryUsage().heapUsed / 2 ** 20)} MB, rss ${Math.round(process.memoryUsage().rss / 2 ** 20)} MB`);
mem(`after parsing (${offers.length} offers kept, ${Object.keys(preparedSnap).length} in the snapshot)`);

// 2) evaluate against the previous snapshot
const ignoreList = new Set(SHOPS.filter((x) => x.ignoreListPrice).map((x) => x.slug));
const share = new Map([...listShare(offers), ...preparedShare]); // prepared shops: share over all their usable offers
// network coupon codes (scripts/fetch-coupons.ts, prepared/production run only) → rules for the products they apply to
const couponFile = path.join(ROOT, 'data/snapshot/coupons.json');
const coupons: Coupon[] = PREPARED && fs.existsSync(couponFile) ? JSON.parse(fs.readFileSync(couponFile, 'utf8')).coupons : [];
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' });
const codeRules = new Map<string, CouponRule[]>();
const landingUse = new Map<string, number>();
for (const c of coupons) if (c.code) { const k = pageKey(c.url); if (k) landingUse.set(k, (landingUse.get(k) ?? 0) + 1); }
const sharedLanding = new Set([...landingUse].filter(([, n]) => n > 1).map(([k]) => k));
for (const c of coupons) {
  const r = parseCouponRule(c, today, sharedLanding);
  if (r) codeRules.set(r.shop, [...(codeRules.get(r.shop) ?? []), r]);
}
const ruleOf = (shop: string, code: string) => codeRules.get(shop)?.find((r) => r.code === code);
// demand hints: shops per EAN and per brand over the whole range (prepared feeds), else over the parsed offers
if (!preparedFiles.length) offers.forEach((o) => { if (o.ean) countShop(eanShops, o.ean, SHOPS.findIndex((x) => x.slug === o.shop)); if (o.brand) countShop(brandShops, brandKey(o.brand), SHOPS.findIndex((x) => x.slug === o.shop)); });
const shopsOf = (m: Map<string, number>) => (k: string) => Math.floor((m.get(k) ?? 0) / 4096);
const allCands = evaluate(offers, prev, undefined, ignoreList, share, (o) => bestCode(codeRules.get(o.shop) ?? [], o), { now: nowIso, eanShops: shopsOf(eanShops), brandShops: shopsOf(brandShops) });
console.log(`coupon codes usable on products: ${[...codeRules.values()].flat().length} in ${codeRules.size} shops; candidates with a network code: ${allCands.filter((c) => c.offer.coupon && ruleOf(c.offer.shop, c.offer.coupon.code)).length}`);
// deals already live: within a group of size/colour variants the live one stays (stable URL), the others expire
const APPLY = flag('--apply-local') || flag('--apply-remote');
const d1Target = flag('--apply-remote') ? ['--remote', '--env', 'production'] : ['--local'];
const d1Name = d1Target[0] === '--remote' ? 'zlevnilo-prod' : 'zlevnilo';
const d1json = (cmd: string) =>
  JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', d1Name, ...d1Target, '--json', '--command', cmd], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }).toString())[0].results;
const liveRows = APPLY
  ? (d1json(`SELECT source_key, image, image_more, category, brand, (body IS NOT NULL AND body <> '') AS has_body FROM deals WHERE origin = 'import' AND status = 'active' AND source_key IS NOT NULL`) as { source_key: string; image: string | null; image_more: string | null; category: string | null; brand: string | null; has_body: number }[])
  : [];
const live = new Set(liveRows.map((d) => d.source_key));
const goodAll = representatives(allCands, live);
const CODE_LANE = Number(opt('--code-lane') ?? 12);
// colour variants named only by a trailing word ("JBL Charge 6 Red" / "… White") count once in the code lane
const model = (o: Offer) => `${o.shop}|${variantKey(o.title).split(' ').slice(0, -1).join(' ')}`;
const ADULT_LANE = Number(opt('--adult-lane') ?? 24);
// Specific rules first; otherwise the shop's default category. (?<!\p{L}) = word start that also works with Czech letters.
const CAT_RULES: [RegExp, string][] = [
  [/smartwatch|chytré hodinky|niceboy watch|video baby monitor|videochůvičk|gps hodink|multisport|outdoorové hodinky/iu, 'elektronika'],
  [/(?<!\p{L})hodinky(?!\p{L})|chronograf|automatic\b|powermatic/iu, 'hodinky'],
  [/parfém|toaletní voda|kolínsk[áé]|eau de (parfum|toilette|cologne)/iu, 'parfemy'],
  [/tělové mléko|sprchový gel|pleťov[ýá] krém/iu, 'krasa-zdravi'],
  [/odsávačka (mateřského )?mléka|breast pump|zmile cosmetics/iu, 'krasa-zdravi'],
  [/sonicare|zubní kartáč|ústní sprcha|oral-b|náhradní hlavic|zubní pasta|mezizubní/iu, 'zubni-pece'],
  [/dětské boby|boby (twister|flash)/iu, 'sport'],
  [/sluneční brýle|fotochromatick[éá] brýle/iu, 'slunecni-bryle'],
  [/(?<!\p{L})(pneu|pneumatik[ay]?)(?!\p{L})|(?<!\d)\d{3}\/\d{2} ?Z?R ?\d{2}(?!\d)/iu, 'pneumatiky'],
  [/(?<!\p{L})(kryt|pouzdro|obal)(?!\p{L}).{0,40}(iphone|galaxy|xiaomi|redmi|pixel|telefon|mobil)|ochrann[éá] sklo|tvrzen[éé] sklo|powerbank|(?<!\p{L})magsafe/iu, 'prislusenstvi-k-telefonum'],
  [/pro okrasné ryby|tetra pond|krmivo pro ryby/iu, 'zvirata'],
  [/aromalampa/iu, 'dum-zahrada'],
  [/termo ?láhev|s miskou, talířem/iu, 'kuchyne'],
  [/elektrický hrnec/iu, 'domaci-spotrebice'],
  // multi-range shops whose default is another category (Shopcom, Sportisimo): printers, hair tools, power tools
  [/(?<!\p{L})(toner|cartridge|inkoust|tiskárn)/iu, 'elektronika'],
  [/kulmofén|(?<!\p{L})kulm[ay]?(?!\p{L})|žehlička na vlasy/iu, 'domaci-spotrebice'],
  [/(?<!\p{L})(pila|vrtačk[ay]|aku ?šroubovák|úhlová bruska)(?!\p{L})/iu, 'dum-zahrada'],
  [/školní aktovk|aktovka|penál/iu, 'hracky'],
  [/geomag|stavebnicový model/iu, 'hracky'],
  [/(?<!\p{L})lego(?!\p{L})/iu, 'lego'],
  [/grafick[áé] kart|(?<!\p{L})(rtx|radeon|geforce)(?!\p{L})/iu, 'graficke-karty'],
  [/(?<!\p{L})(ssd|nvme)(?!\p{L})/iu, 'disky-ssd'],
  [/sluchátk/iu, 'sluchatka'],
  [/společensk[áé] hr|deskov[áé] hr|(?<!\p{L})puzzle(?!\p{L})/iu, 'spolecenske-hry'],
  [/vysavač|pračk|lednic|myčk[ay] nádobí|mikrovlnn|kávovar|varn[áé] konvic|(?<!\p{L})fén|žehličk|holicí strojek|zastřihovač|epilátor|tlakov[áý] čistič|vysokotlak/iu, 'domaci-spotrebice'],
  [/kuchyň|kuchyn|nádobí|(?<!\p{L})hrn(ec|ce|ek)(?!\p{L})|pánev|pánve|příbor/iu, 'kuchyne'],
  [/krmivo|granule|pro ps[ay]|pro kočk|chovatel/iu, 'zvirata'],
  [/hračk/iu, 'hracky'],
  // footwear last: "boty" also appears in sports and toy titles that earlier rules already placed
  [/(?<!\p{L})(boty|obuv|obuvi|tenisky|sandál[ey]?|pantofle|kotníkov[éá]|lodičky|kozačky|sněhule|žabky)(?!\p{L})/iu, 'obuv'],
];
const categoryFor = (o: Offer, f?: FeedConf) => ADULT_SHOPS.has(o.shop) ? 'erotika' : CAT_RULES.find(([re]) => re.test(`${o.category ?? ''} ${o.title}`))?.[1] ?? f?.defaultCategory ?? 'elektronika';
function selectCands(all: Candidate[]): Candidate[] {
  // erotic shops (hidden 18+ category) never take front-page slots: own lane, same thresholds and per-shop limit
  const adult = capCandidates(all.filter((c) => ADULT_SHOPS.has(c.offer.shop)), PER_SHOP, ADULT_LANE, live);
  const good = all.filter((c) => !ADULT_SHOPS.has(c.offer.shop));
  // variety: one category never takes more than a quarter of the run
  const capped = capCandidates(good, PER_SHOP, MAX, live, (o) => categoryFor(o, feeds.find((x) => x.shop === o.shop)), Math.ceil(MAX / 4));
  // Products that qualify only thanks to a shop's coupon code rank low (small items, the code's own percent), so they get
  // a small lane of their own on top of the cap: same thresholds, same per-shop limit.
  const perShopUsed = new Map<string, number>();
  for (const c of capped) perShopUsed.set(c.offer.shop, (perShopUsed.get(c.offer.shop) ?? 0) + 1);
  const codeLane: Candidate[] = [];
  const laneModels = new Set<string>();
  for (const c of good) {
    if (codeLane.length >= CODE_LANE) break;
    if (capped.includes(c) || !c.offer.coupon || !ruleOf(c.offer.shop, c.offer.coupon.code) || laneModels.has(model(c.offer))) continue;
    laneModels.add(model(c.offer));
    const n = perShopUsed.get(c.offer.shop) ?? 0;
    if (n >= PER_SHOP) continue;
    perShopUsed.set(c.offer.shop, n + 1);
    codeLane.push(c);
  }
  return [...capped, ...codeLane, ...adult];
}

// Product pages: feeds keep products the shop no longer sells. Check what would be imported plus the live deals, drop the
// gone ones (they expire below) and refill from the next candidates, a few rounds at most.
const dead = new Set<string>();
const staleFeed = new Set(SHOPS.filter((x) => x.staleFeed).map((x) => x.slug));
if (PREPARED && !flag('--no-page-check')) {
  const checked = new Map<string, PageState>();
  const unknownBy = new Map<string, number>(); // "shop status" → count, to see who blocks the runner
  for (let round = 0; round < 4; round++) {
    const good = goodAll.filter((c) => !dead.has(snapKey(c.offer)));
    const want = [...new Set([...selectCands(good), ...good.filter((c) => live.has(snapKey(c.offer)))])].filter((c) => !checked.has(snapKey(c.offer)));
    if (!want.length) break;
    await mapPool(want, 8, async (c) => {
      const { state, status } = await checkPage(c.offer.url);
      checked.set(snapKey(c.offer), state);
      if (state === 'unknown') unknownBy.set(`${c.offer.shop} ${status}`, (unknownBy.get(`${c.offer.shop} ${status}`) ?? 0) + 1);
      if (state === 'gone' || state === 'moved' || (state === 'unknown' && staleFeed.has(c.offer.shop))) dead.add(snapKey(c.offer));
    });
    // a shop that redirects most feed URLs (tracking or old URL scheme) is not trusted on "moved"
    const byShop = new Map<string, { n: number; moved: number }>();
    for (const [k, st] of checked) {
      const shop = k.slice(0, k.indexOf(':'));
      const v = byShop.get(shop) ?? { n: 0, moved: 0 };
      v.n++;
      if (st === 'moved') v.moved++;
      byShop.set(shop, v);
    }
    for (const [k, st] of checked) {
      const v = byShop.get(k.slice(0, k.indexOf(':')))!;
      if (st === 'moved' && v.n >= 4 && v.moved / v.n > 0.6) dead.delete(k);
    }
  }
  const count = (st: PageState) => [...checked.values()].filter((x) => x === st).length;
  console.log(`product pages: ${checked.size} checked — ${count('gone')} gone (404), ${count('moved')} redirected away, ${count('unknown')} unknown (blocked/slow); ${dead.size} skipped or expired`);
  console.log(`  unknown by shop/status: ${[...unknownBy].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}×${n}`).join(', ') || '-'}`);
  for (const k of dead) console.log(`  page ${checked.get(k)}: ${k} ${goodAll.find((c) => snapKey(c.offer) === k)?.offer.url ?? ''}`);
}
const goodCands = goodAll.filter((c) => !dead.has(snapKey(c.offer)));
const cands = selectCands(goodCands);
if (flag('--show-codes')) {
  // review aid: which products got a network code and what it did to the price
  for (const c of goodCands.filter((x) => x.offer.coupon && ruleOf(x.offer.shop, x.offer.coupon.code)))
    console.log(`  code ${cands.includes(c) ? '*' : ' '} ${c.reason.padEnd(10)} −${String(c.pct).padStart(2)} %  ${(c.offer.price / 100).toFixed(0).padStart(6)} → ${(effectivePrice(c.offer) / 100).toFixed(0).padStart(6)} Kč  ${c.offer.coupon!.code.padEnd(12)} ${c.offer.shop.padEnd(14)} ${c.offer.title.slice(0, 70)}`);
}
const okShops = new Set(report.filter((r) => !r.error).map((r) => r.shop));

// Photos: the shop's own first, then those of other partners selling the same EAN (a deal from ≥ 3 shops always has some).
const httpsImg = (u: string | null | undefined): u is string => typeof u === 'string' && /^https:\/\/[^\s"'<>]{8,600}$/.test(u);
const wantEans = new Set(goodCands.map((c) => c.offer.ean).filter((e): e is string => !!e));
const eanImages = new Map<string, string[]>();
for (const o of offers) {
  if (!o.ean || !wantEans.has(o.ean) || !httpsImg(o.image)) continue;
  const l = eanImages.get(o.ean) ?? [];
  if (l.length < 6 && !l.includes(o.image)) l.push(o.image);
  eanImages.set(o.ean, l);
}
// Description: the most informative text among the partners selling the same EAN (shop advertising stripped)
const eanDescs = new Map<string, { shop: string; text: string | null | undefined }[]>();
for (const o of offers) if (o.ean && wantEans.has(o.ean) && o.description) eanDescs.set(o.ean, [...(eanDescs.get(o.ean) ?? []), { shop: o.shop, text: o.description }]);
const bodyFor = (o: Offer) => {
  const best = bestDescription([{ shop: o.shop, text: o.description }, ...(o.ean ? eanDescs.get(o.ean) ?? [] : [])]);
  if (!best) return null;
  const from = shopBySlug(best.shop)?.name ?? best.shop;
  return `${best.text}\n\nPopis produktu podle obchodu ${from}.`;
};
const photosFor = (o: Offer) => [...new Set([...(httpsImg(o.image) ? [o.image] : []), ...(o.ean ? eanImages.get(o.ean) ?? [] : [])])].slice(0, 4);

// 3) map to deal rows
// the feed's brand name for every deal (23. 12. 2026; before only the 8 hand-picked BRANDS were kept, so 3 brand pages existed);
// a hand-picked brand keeps its spelling and is also recognised at the start of the title when the feed has no brand
const brandFor = (o: Offer) => {
  const known = BRANDS.find((b) => b.slug === slugify(o.brand ?? '') || new RegExp(`^${b.name}\\b`, 'i').test(o.title));
  if (known) return known.name;
  const shop = SHOPS.find((x) => x.slug === o.shop);
  return cleanBrand(o.brand, shop ? { slug: shop.slug, name: shop.name } : undefined);
};
// feed titles sometimes end with an empty attribute ("…, velikost", "…, barva")
const cleanTitle = (t: string) =>
  t
    .replace(/&(amp|quot|apos|lt|gt);/g, (_, e: string) => ({ amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' })[e]!) // double-escaped feeds
    .replace(/,\s*(velikost|barva|varianta)\s*$/i, '')
    .replace(/\s*Barva \(Varianta\):.*$/i, '') // "… (zi546a) Barva (Varianta): tay-55748-uniw"
    .replace(/\s+/g, ' ')
    .trim();
const kc = (h: number) => `${(h / 100).toLocaleString('cs-CZ').replace(/\s/g, '\u00a0')}\u00a0Kč`;

function summary(c: Candidate): string {
  // facts about the offer only; the comparison itself is explained by the price note on the card
  const o = c.offer;
  let out = o.inStock ? 'Obchod při kontrole uváděl zboží skladem.' : 'Dostupnost ověřte v obchodě.';
  const rule = o.coupon ? ruleOf(o.shop, o.coupon.code) : undefined;
  if (rule) {
    const off = rule.percent != null ? `${rule.percent} %` : kc(rule.amount!);
    const until = rule.until ? ` Kód platí do ${Number(rule.until.slice(8, 10))}. ${Number(rule.until.slice(5, 7))}. ${rule.until.slice(0, 4)}.` : '';
    out += ` Cena je po zadání kódu ${o.coupon!.code} v košíku (sleva ${off}, bez kódu ${kc(o.price)}).${until}`;
  } else if (o.coupon) out += ` Cena zahrnuje slevu s kódem ${o.coupon.code}.`;
  return out;
}

const q = (v: unknown) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const rows = cands.map((c) => {
  const o = c.offer;
  const f = feeds.find((x) => x.shop === o.shop);
  return {
    source_key: `${o.shop}:${o.offerId}`,
    slug: slugify(cleanTitle(o.title)),
    title: cleanTitle(o.title),
    price: effectivePrice(o),
    comp_kind: c.reason,
    comp_price: c.compPrice,
    comp_shops: c.shopsCompared ?? null,
    comp_next_shop: c.nextShop ?? null,
    same_delivery: c.sameDelivery,
    shipping: o.shipping,
    shop: o.shop,
    brand: brandFor(o),
    category: categoryFor(o, f),
    ean: o.ean,
    url: o.url,
    url_norm: normalizeUrl(o.url) ?? o.url,
    affiliate: f?.affiliate ? 1 : 0,
    code: o.coupon?.code ?? null,
    summary: summary(c),
    body: bodyFor(o) ?? '', // deals.body is NOT NULL DEFAULT ''
    image: photosFor(o)[0] ?? null,
    image_more: photosFor(o).length > 1 ? JSON.stringify(photosFor(o).slice(1)) : null,
    go_url: o.go ?? null,
    // a deal priced with a network code ends with the code (end of its last day, Prague time ≈ 21:59 UTC)
    expires_at: (() => { const r = o.coupon ? ruleOf(o.shop, o.coupon.code) : undefined; return r?.until ? `${r.until}T21:59:59.000Z` : null; })(),
    notice: isMedicine(o.category) ? 'medicine' : null,
    quality: c.score,
    low_days: c.lowDays ?? null,
    comp_days: c.compDays ?? null,
    pct: c.pct,
    why: c.why,
  };
});

// 4) SQL: idempotent upsert by source_key; a community deal with the same URL is left alone
// created_at steps back one minute per rank, so the most trustworthy/biggest deal of a run is the newest at the top
const sql = rows.map(
  (r, i) => `INSERT INTO deals (slug, kind, origin, moderation, title, price, comp_kind, comp_price, comp_shops, comp_next_shop, comp_same_delivery, shipping, shop, brand, category, ean, url, url_norm, go_url, affiliate, code, summary, body, image, image_more, notice, quality, low_days, comp_days, created_at, checked_at, source_key, expires_at)
SELECT ${[r.slug, r.code && !r.price ? 'coupon' : 'deal', 'import', 'approved', r.title, r.price, r.comp_kind, r.comp_price, r.comp_shops, r.comp_next_shop, r.same_delivery ? 1 : 0, r.shipping, r.shop, r.brand, r.category, r.ean, r.url, r.url_norm, r.go_url, r.affiliate, r.code, r.summary, r.body, r.image, r.image_more, r.notice, r.quality, r.low_days, r.comp_days, new Date(now.getTime() - i * 60_000).toISOString(), nowIso, r.source_key, r.expires_at].map(q).join(', ')}
WHERE NOT EXISTS (SELECT 1 FROM deals WHERE url_norm = ${q(r.url_norm)} AND origin = 'community' AND status = 'active')
ON CONFLICT(source_key) WHERE source_key IS NOT NULL DO UPDATE SET price = excluded.price, category = excluded.category, brand = COALESCE(excluded.brand, deals.brand), comp_kind = excluded.comp_kind, comp_price = excluded.comp_price, comp_shops = excluded.comp_shops, comp_next_shop = excluded.comp_next_shop, comp_same_delivery = excluded.comp_same_delivery, shipping = excluded.shipping, go_url = excluded.go_url, body = COALESCE(NULLIF(deals.body, ''), excluded.body), image = COALESCE(excluded.image, deals.image), image_more = COALESCE(excluded.image_more, deals.image_more), code = excluded.code, notice = excluded.notice, quality = excluded.quality, low_days = excluded.low_days, comp_days = excluded.comp_days,
summary = CASE WHEN deals.ean IS excluded.ean AND deals.summary <> ''
  AND deals.summary NOT LIKE 'Nové zboží%' AND deals.summary NOT LIKE 'Obchod při kontrole%'
  AND deals.summary NOT LIKE 'Dostupnost ověřte%' AND deals.code IS NULL AND excluded.code IS NULL
  THEN deals.summary ELSE excluded.summary END,
editors_pick = CASE WHEN deals.price = excluded.price AND deals.ean IS excluded.ean
  AND deals.shipping IS excluded.shipping AND deals.comp_price IS excluded.comp_price THEN deals.editors_pick ELSE 0 END,
checked_at = excluded.checked_at, status = 'active', expires_at = excluded.expires_at
WHERE deals.origin = 'import' AND deals.ean IS excluded.ean;`,
);
// Coupons and shop-wide promotions from the networks (loaded before the evaluation, see step 2)
const couponKeys = new Set<string>();
for (const c of coupons) {
  const shop = shopBySlug(c.shop);
  if (!shop || (c.validTill && c.validTill < today) || (c.validFrom && c.validFrom > today)) continue;
  couponKeys.add(c.key);
  const head = `${shop.name}: ${c.text.replace(/[.\s]+$/, '')}`;
  const title = head.length > 110 ? `${head.slice(0, head.lastIndexOf(' ', 107))}…` : head;
  const till = c.validTill ? ` Platí do ${new Date(`${c.validTill}T12:00:00Z`).toLocaleDateString('cs-CZ')}.` : '';
  const summary = `${c.text.replace(/[.\s]+$/, '')}.${till}${c.code ? '' : ' Bez slevového kódu, sleva se uplatní přímo v obchodě.'}`;
  const expires = c.validTill ? `${c.validTill}T22:59:59.000Z` : null;
  sql.push(`INSERT INTO deals (slug, kind, origin, moderation, title, price, shop, category, url, url_norm, go_url, affiliate, code, summary, expires_at, created_at, checked_at, source_key)
SELECT ${[slugify(title), 'coupon', 'import', 'approved', title, null, shop.slug, shop.defaultCategory ?? 'dum-zahrada', c.url, normalizeUrl(c.url) ?? c.url, c.go, 1, c.code, summary, expires, nowIso, nowIso, c.key].map(q).join(', ')}
ON CONFLICT(source_key) WHERE source_key IS NOT NULL DO UPDATE SET title = excluded.title, code = excluded.code, go_url = excluded.go_url, url = excluded.url,
summary = excluded.summary, expires_at = excluded.expires_at, checked_at = excluded.checked_at, status = 'active'
WHERE deals.origin = 'import' AND deals.kind = 'coupon';`);
}
const couponsFetched = coupons.length > 0;

// live deals outside today's top list that still lack photos: fill them from the same-EAN offers
const inRows = new Set(rows.map((r) => r.source_key));
const liveBySource = new Map(liveRows.map((d) => [d.source_key, d]));
for (const c of goodCands) {
  const key = snapKey(c.offer);
  const d = liveBySource.get(key);
  if (!d || inRows.has(key)) continue;
  // a category rule fixed later (perfume at a spirits shop filed under food, 22. 12. 2026) also moves live deals
  const cat = categoryFor(c.offer, feeds.find((x) => x.shop === c.offer.shop));
  if (d.category && d.category !== cat) sql.push(`UPDATE deals SET category = ${q(cat)} WHERE source_key = ${q(key)} AND origin = 'import';`);
  // live deals from before 23. 12. get their brand from the feed too (brand pages, "značky" in listings)
  const br = brandFor(c.offer);
  if (br && br !== d.brand) sql.push(`UPDATE deals SET brand = ${q(br)} WHERE source_key = ${q(key)} AND origin = 'import';`);
  const ph = photosFor(c.offer);
  if (ph.length && !(d.image && d.image_more) && !(d.image && ph.length < 2))
    sql.push(`UPDATE deals SET image = COALESCE(image, ${q(ph[0])}), image_more = ${q(ph.length > 1 ? JSON.stringify(ph.slice(1)) : null)} WHERE source_key = ${q(key)} AND origin = 'import';`);
  const body = d.has_body ? null : bodyFor(c.offer);
  if (body) sql.push(`UPDATE deals SET body = ${q(body)} WHERE source_key = ${q(key)} AND origin = 'import' AND (body IS NULL OR body = '');`);
}
const outDir = path.join(ROOT, 'data/import');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'last-run.sql'), sql.join('\n') + '\n');
fs.writeFileSync(
  path.join(outDir, 'last-run.json'),
  JSON.stringify({ at: nowIso, feeds: report, offers: offers.length, candidatesBeforeCap: allCands.length, listShare: Object.fromEntries(share), candidates: rows }, null, 2),
);
// keep the last known prices of shops that failed in this run, so their "since the last check" basis survives
// (merged in place: copying millions of entries with object spread would need gigabytes)
if (!SAMPLE) {
  const next = preparedSnap;
  for (const [k, v] of Object.entries(nextSnapshot(offers.filter((o) => !preparedShare.has(o.shop)), nowIso, prev))) next[k] = v;
  // offers missing today (out of stock for a few days, a shop that failed) keep their history for two weeks
  const keepFrom = dayOf(nowIso) - 14;
  for (const k in prev) if (!(k in next) && (!okShops.has(k.slice(0, k.indexOf(':'))) || dayOf(prev[k]!.seenAt) >= keepFrom)) next[k] = prev[k]!;
  await writeSnapshot(snapFile, next);
} else await writeSnapshot(snapFile, nextSnapshot(offers, nowIso, prev));

console.log(`feeds: ${report.map((r) => `${r.shop}=${r.error ? `ERROR ${r.error}` : r.offers}`).join(', ')}`);
console.log(`offers: ${offers.length}, candidates: ${allCands.length} → imported ${rows.length} (max ${PER_SHOP}/shop, ${MAX} total)`);
console.log(`coupons: ${couponKeys.size} from the networks (${coupons.filter((c) => couponKeys.has(c.key) && c.code).length} with a code)`);
const byKind = allCands.reduce<Record<string, number>>((a, c) => ((a[c.reason] = (a[c.reason] ?? 0) + 1), a), {});
console.log(`by kind: ${Object.entries(byKind).map(([k, v]) => `${k}=${v}`).join(', ')}`);
console.log(`shops whose struck prices are ignored (>40 % "on sale" or set in catalog): ${[...share].filter(([k, v]) => v > 0.4 || ignoreList.has(k)).map(([k, v]) => `${k} ${Math.round(v * 100)} %`).join(', ') || '-'}`);
let prevN = 0, withHist = 0, hist7 = 0, hist14 = 0;
for (const k in prev) {
  prevN++;
  const d = prev[k]!.h?.days;
  if (d === undefined) continue;
  withHist++;
  if (d >= 7) hist7++;
  if (d >= 14) hist14++;
}
console.log(`price history: ${withHist} of ${prevN} offers; by days ≥7: ${hist7}, ≥14: ${hist14}`);
mem('at the end');
// score = percent × √(Kč saved) × trust × lowest-price × demand × brand (see scoreOf)
for (const r of rows)
  console.log(`  ${String(r.quality).padStart(5)} ${r.comp_kind.padEnd(10)} −${String(r.pct).padStart(2)} %  ${kc(r.price).padStart(12)}  t${r.why.trust} l${r.why.low} d${r.why.demand} b${r.why.brand}${r.low_days ? ` low${r.low_days}d` : ''}  ${r.shop.padEnd(8)} ${r.category.padEnd(16)} ${r.title.slice(0, 70)}`);

// 5) apply to D1 (local, or production with --apply-remote) and evaluate price alerts
if (APPLY) {
  const d1 = (file: string) => execFileSync('npx', ['wrangler', 'd1', 'execute', d1Name, ...d1Target, '--yes', '--file', file], { cwd: ROOT, stdio: 'pipe' });
  if (sql.length) d1(path.join(outDir, 'last-run.sql'));
  // expire imported deals that no longer qualify (price back up, sold out, gone) — only for shops fetched OK in this run
  const stillGood = new Set(goodCands.map((c) => `${c.offer.shop}:${c.offer.offerId}`)); // one variant per model
  const active = d1json(`SELECT id, shop, source_key FROM deals WHERE origin = 'import' AND status = 'active' AND source_key IS NOT NULL`) as { id: number; shop: string; source_key: string }[];
  // network coupons expire when they leave the network's list; product deals when they stop qualifying
  const isCoupon = (k: string) => /^(ehub-v|cj-l|ap-c|dg-c):/.test(k);
  const expire = active.filter((d) => (isCoupon(d.source_key) ? couponsFetched && !couponKeys.has(d.source_key) : okShops.has(d.shop) && !stillGood.has(d.source_key)));
  if (expire.length) {
    fs.writeFileSync(path.join(outDir, 'last-expire.sql'), expire.map((d) => `UPDATE deals SET status = 'expired', expires_at = ${q(nowIso)} WHERE id = ${d.id};`).join('\n') + '\n');
    d1(path.join(outDir, 'last-expire.sql'));
  }
  console.log(`expired ${expire.length} imported deals that no longer qualify`);
  const keys = rows.map((r) => q(r.source_key)).join(',') || "''";
  const deals = d1json(`SELECT id, slug, title, category, price, comp_price, shipping, comp_same_delivery FROM deals WHERE source_key IN (${keys})`) as { id: number; slug: string; title: string; category: string; price: number | null; comp_price: number | null }[];
  const alerts = d1json('SELECT a.id, a.user_id, a.query, a.category, a.max_price, a.min_discount, a.email, u.email AS addr FROM alerts a JOIN users u ON u.id = a.user_id WHERE a.active = 1 AND u.banned = 0') as (AlertCond & { id: number; user_id: number; email: number; addr: string })[];
  const notif: string[] = [];
  // alerts never announce erotic goods (hidden 18+ category)
  for (const d of deals) for (const a of alerts) if (d.category !== 'erotika' && alertMatches(a, d)) {
    notif.push(`INSERT OR IGNORE INTO notifications (user_id, alert_id, deal_id, created_at) VALUES (${a.user_id}, ${a.id}, ${d.id}, ${q(nowIso)});`);
    // e-mail only for a NEW notification (changes() = 1)
    // queued for /api/cron/outbox, which sends one digest per recipient once a mail provider is configured
    if (a.email) notif.push(`INSERT INTO outbox (to_email, subject, body, created_at, alert_id, deal_id) SELECT ${q(a.addr)}, ${q(`Hlídání „${a.query}“: nová akce`)}, ${q(`${d.title}\n/akce/${d.slug}-${d.id}/`)}, ${q(nowIso)}, ${a.id}, ${d.id} WHERE changes() = 1;`);
  }
  if (notif.length) {
    fs.writeFileSync(path.join(outDir, 'last-notify.sql'), notif.join('\n') + '\n');
    d1(path.join(outDir, 'last-notify.sql'));
  }
  console.log(`applied to ${d1Target[0] === '--remote' ? 'PRODUCTION' : 'local'} D1: ${deals.length} deals, alert checks: ${notif.length ? notif.filter((s) => s.startsWith('INSERT OR IGNORE')).length : 0} matches`);
}
