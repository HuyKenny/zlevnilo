// Downloads the XML product feeds of the eHub shops (Google Merchant or Heureka format) and writes one normalised file per
// shop: data/feeds/ehub/<slug>.jsonl.gz (one Offer + tracked eHub link per line), the same shape scripts/fetch-cj.ts writes.
//
//   node scripts/fetch-feeds.ts [slug …]          feeds from FEEDS_JSON (inline JSON or a file path): [{ "shop": "slug", "url": "…" }]
//   node scripts/fetch-feeds.ts --probe <file>    survey mode for new feeds [{ "url": "…" }]: format, size, item count, CZK share,
//                                                 dominant product host — writes data/feeds/probe.json (or PROBE_OUT), no shop needed
//
// Feeds are streamed and split into items, so a 1 GB feed never sits in memory. Guards: https only (http is upgraded),
// public hosts only, every redirect re-checked, no credentials in URLs, hard byte and time caps, no DOCTYPE/ENTITY.
// Feed URLs carry tokens and passwords: they are never printed or written anywhere outside the secret itself.
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import zlib from 'node:zlib';
import { XMLParser } from 'fast-xml-parser';
import { EHUB_AID, SHOPS } from '../src/data/catalog.ts';
import { THRESHOLDS } from '../src/import/evaluate.ts';
import { effectivePrice, googleItem, heurekaItem, type Item, type Offer } from '../src/import/parse.ts';
import { apLink, cleanProductUrl, dgLink, directLink, isPublicHost } from '../src/lib/url.ts';
import type { Shop } from '../src/lib/types.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'data/feeds/ehub');
const MAX_BYTES = Number(process.env.FEED_MAX_BYTES ?? 1536 * 1024 * 1024); // 1.5 GiB of feed text (fionshop ≈ 1 GB)
const TOTAL_MS = Number(process.env.FEED_TIMEOUT_S ?? 900) * 1000;
const IDLE_MS = 90_000;
const MAX_ITEM_CHARS = 2_000_000;
const WORKERS = Number(process.env.FEED_WORKERS ?? 4);
const log = (s: string) => console.log(s);

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  removeNSPrefix: true, // g:price → price; parse.ts reads both spellings
  processEntities: false,
  htmlEntities: false,
  parseTagValue: false,
  trimValues: true,
  isArray: (name) => ['shipping', 'DELIVERY', 'PARAM'].includes(name),
});

type Format = 'google' | 'heureka';
interface Stats { bytes: number; items: number; offers: number; skipped: number; czkMiss: number; hostMiss: number; hosts: Map<string, number>; format: Format | null; title: string }

/** Streams one feed and calls onItem for every parsed item. Throws on any guard violation. */
async function streamFeed(source: string, onItem: (it: Item, format: Format) => void, st: Stats): Promise<void> {
  let url = new URL(source.replace(/^http:\/\//i, 'https://'));
  const ctrl = new AbortController();
  const total = setTimeout(() => ctrl.abort(new Error('timeout')), TOTAL_MS);
  let idle = setTimeout(() => ctrl.abort(new Error('stalled')), IDLE_MS);
  try {
    let res: Response;
    for (let hop = 0; ; hop++) {
      if (url.protocol === 'http:') url.protocol = 'https:'; // a redirect to http (some AffiliatePort feeds) is tried over https
      if (url.protocol !== 'https:') throw new Error('non-https redirect');
      if (!isPublicHost(url.hostname)) throw new Error('blocked host');
      if (url.username || url.password) throw new Error('credentials in URL');
      res = await fetch(url, { redirect: 'manual', signal: ctrl.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; ZlevniloFeedBot/1.0; +https://zlevnilo.cz)', accept: 'application/xml,text/xml;q=0.9,*/*;q=0.5' } });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc || hop >= 4) throw new Error('bad redirect');
        url = new URL(loc, url);
        continue;
      }
      break;
    }
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) throw new Error('too large');

    let decoder: TextDecoder | null = null;
    let buf = '';
    let tag: string | null = null;
    let format: Format | null = null;

    const feedText = (text: string) => {
      buf += text;
      if (/<!DOCTYPE|<!ENTITY/i.test(buf.slice(0, 8192)) || text.includes('<!ENTITY')) throw new Error('DOCTYPE/ENTITY not accepted');
      if (!tag) {
        const m = buf.match(/<(item|entry|SHOPITEM)[\s>]/);
        if (!m) {
          if (buf.length > 1_000_000) throw new Error('unknown feed format');
          return;
        }
        tag = m[1]!;
        format = tag === 'SHOPITEM' ? 'heureka' : 'google';
        st.format = format;
        st.title = (buf.slice(0, m.index).match(/<title>(?:<!\[CDATA\[)?([^<\]]{1,120})/)?.[1] ?? '').trim();
      }
      const close = `</${tag}>`;
      for (;;) {
        const start = buf.search(new RegExp(`<${tag}[\\s>]`));
        if (start < 0) { buf = buf.slice(-64); return; }
        const end = buf.indexOf(close, start);
        if (end < 0) {
          if (buf.length - start > MAX_ITEM_CHARS) throw new Error('item too large');
          buf = buf.slice(start);
          return;
        }
        const chunk = buf.slice(start, end + close.length);
        buf = buf.slice(end + close.length);
        st.items++;
        let it: Item | undefined;
        try {
          it = (parser.parse(chunk) as Record<string, Item>)[tag];
        } catch {
          continue; // one malformed item never stops the feed
        }
        if (it && typeof it === 'object') onItem(it, format!);
      }
    };

    for await (const bytes of decompressed(res.body as unknown as AsyncIterable<Uint8Array>)) {
      clearTimeout(idle);
      idle = setTimeout(() => ctrl.abort(new Error('stalled')), IDLE_MS);
      st.bytes += bytes.byteLength;
      if (st.bytes > MAX_BYTES) throw new Error('too large');
      if (!decoder) {
        const head = new TextDecoder('latin1').decode(bytes.slice(0, 200));
        const enc = head.match(/encoding=["']([\w-]+)["']/i)?.[1]?.toLowerCase() ?? 'utf-8';
        decoder = new TextDecoder(/1250/.test(enc) ? 'windows-1250' : /8859-2/.test(enc) ? 'iso-8859-2' : 'utf-8');
      }
      feedText(decoder.decode(bytes, { stream: true }));
    }
    if (decoder) feedText(decoder.decode());
    if (!tag) throw new Error('no items (unknown format)');
  } finally {
    clearTimeout(total);
    clearTimeout(idle);
  }
}

/** The body as bytes; a gzip body served without Content-Encoding (some feed hosts do that) is inflated here. */
async function* decompressed(body: AsyncIterable<Uint8Array>): AsyncGenerator<Uint8Array> {
  const it = body[Symbol.asyncIterator]();
  const head = await it.next();
  if (head.done) return;
  async function* all() {
    yield head.value;
    for (let r = await it.next(); !r.done; r = await it.next()) yield r.value;
  }
  if (head.value[0] === 0x1f && head.value[1] === 0x8b) yield* Readable.from(all()).pipe(zlib.createGunzip()) as AsyncIterable<Uint8Array>;
  else yield* all();
}

const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.toLowerCase();
  } catch {
    return '';
  }
};

/** Some exports (datadepo, AffiliatePort feeds) already carry click links: use the shop page inside, we add our own link later. */
export function unwrapTracked(url: string): string {
  try {
    const u = new URL(url);
    if (u.hostname === 'ehub.cz' && u.pathname === '/system/scripts/click.php') return u.searchParams.get('desturl') ?? url;
    if (u.hostname.endsWith('affiliateport.eu') || u.hostname === 'affiliateport.scaletrk.com')
      return u.searchParams.get('deep_link') ?? u.searchParams.get('sub_id5') ?? u.searchParams.get('url') ?? url;
    // AffiliatePort re-exports feeds of other networks with their click links: Rakuten (murl), Awin (ued)
    if (u.hostname === 'click.linksynergy.com') return u.searchParams.get('murl') ?? url;
    if (/(^|\.)awin1\.com$/.test(u.hostname)) return u.searchParams.get('ued') ?? url;
    if (u.hostname === 'go.dognet.com') return u.searchParams.get('url') ?? url;
  } catch {
    /* not a URL: the host check drops it */
  }
  return url;
}

/** eHub deep link for a product page of an allow-listed shop (public ids only). */
export function ehubLink(shop: Shop, url: string): string | null {
  if (!shop.ehub) return null;
  return `https://ehub.cz/system/scripts/click.php?a_aid=${EHUB_AID}&a_bid=${shop.ehub}&desturl=${encodeURIComponent(url)}`;
}

function newStats(): Stats {
  return { bytes: 0, items: 0, offers: 0, skipped: 0, czkMiss: 0, hostMiss: 0, hosts: new Map(), format: null, title: '' };
}

async function pool<T>(items: T[], n: number, fn: (x: T, i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) { const i = next++; await fn(items[i]!, i); } }));
}

async function probe(file: string) {
  const list = JSON.parse(fs.readFileSync(file, 'utf8')) as { url: string }[];
  const out: Record<string, unknown>[] = new Array(list.length);
  await pool(list, WORKERS, async (f, i) => {
    const st = newStats();
    let sale = 0, ean = 0, stock = 0;
    const t0 = Date.now();
    let error: string | undefined;
    try {
      await streamFeed(f.url, (it, fmt) => {
        const o = fmt === 'google' ? googleItem(it, '?') : heurekaItem(it, '?');
        if (!o) { st.czkMiss++; return; }
        o.url = unwrapTracked(o.url);
        st.offers++;
        const h = hostOf(o.url);
        st.hosts.set(h, (st.hosts.get(h) ?? 0) + 1);
        if (o.listPrice) sale++;
        if (o.ean) ean++;
        if (o.inStock) stock++;
      }, st);
    } catch (e) {
      error = (e as Error).message;
    }
    const hosts = [...st.hosts].sort((a, b) => b[1] - a[1]).slice(0, 3);
    out[i] = { i, feedHost: hostOf(f.url), format: st.format, title: st.title, mb: +(st.bytes / 1048576).toFixed(1), items: st.items, offers: st.offers, noCzk: st.czkMiss, sale, ean, stock, hosts, s: Math.round((Date.now() - t0) / 1000), error };
    log(`[${i}] ${hostOf(f.url)} ${st.format ?? '-'} ${st.offers}/${st.items} ${error ?? ''}`);
  });
  const dest = process.env.PROBE_OUT ?? path.join(ROOT, 'data/feeds/probe.json'); // AffiliatePort probes write elsewhere
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, JSON.stringify(out, null, 1));
}

async function main() {
  const pi = process.argv.indexOf('--probe');
  if (pi > 0) return probe(process.argv[pi + 1]!);
  let raw = process.env.FEEDS_JSON?.trim();
  if (!raw) throw new Error('FEEDS_JSON is not set (inline JSON, "gz:" + base64 of gzipped JSON, or a file path)');
  // the secret is stored gzipped (GitHub caps a secret at 48 KB; 22. 12. 2026 the plain list passed 40 KB)
  if (raw.startsWith('gz:')) raw = zlib.gunzipSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8');
  const feeds = JSON.parse(raw.startsWith('[') ? raw : fs.readFileSync(raw, 'utf8')) as { shop?: string; url: string }[];
  const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const jobs = feeds
    .filter((f) => f.shop && (!only.length || only.includes(f.shop)))
    .map((f) => ({ url: f.url, shop: SHOPS.find((s) => s.slug === f.shop && (s.ehub || s.linkParams || s.ap || s.dg)) }))
    .filter((j): j is { url: string; shop: Shop } => !!j.shop);
  fs.mkdirSync(OUT, { recursive: true });
  const reportFile = path.join(OUT, 'fetch-report.json');
  const report: Record<string, unknown> = fs.existsSync(reportFile) ? JSON.parse(fs.readFileSync(reportFile, 'utf8')) : {};
  // shops with two feeds (e.g. split catalogues) write one file
  const byShop = new Map<string, { shop: Shop; urls: string[] }>();
  for (const j of jobs) byShop.set(j.shop.slug, { shop: j.shop, urls: [...(byShop.get(j.shop.slug)?.urls ?? []), j.url] });
  const now = new Date();
  await pool([...byShop.values()], WORKERS, async ({ shop, urls }) => {
    const t0 = Date.now();
    const file = path.join(OUT, `${shop.slug}.jsonl.gz`);
    const tmp = `${file}.tmp`;
    const gz = zlib.createGzip();
    const ws = fs.createWriteStream(tmp);
    gz.pipe(ws);
    const st = newStats();
    const seen = new Set<string>();
    let error: string | undefined;
    let partial: string | undefined;
    for (const u of urls) {
      const before = st.offers;
      try {
        await streamFeed(u, (it, fmt) => {
          const o: Offer | null = fmt === 'google' ? googleItem(it, shop.slug, now) : heurekaItem(it, shop.slug);
          if (!o) { st.czkMiss++; return; }
          o.url = cleanProductUrl(shop, unwrapTracked(o.url));
          // product pages must be on the shop's own allow-listed hosts (no redirects through feed content)
          if (!shop.hosts.includes(hostOf(o.url))) { st.hostMiss++; return; }
          if (seen.has(o.offerId)) return;
          seen.add(o.offerId);
          // only what can ever become a deal is stored (the importer drops the rest anyway): ~6 M → ~3 M lines
          if (!o.inStock || !o.isNew || effectivePrice(o) < THRESHOLDS.minPrice) { st.skipped++; return; }
          st.offers++;
          gz.write(JSON.stringify({ ...o, go: ehubLink(shop, o.url) ?? (shop.ap?.deep ? apLink(shop, o.url) : null) ?? dgLink(shop, o.url) ?? directLink(shop, o.url) }) + '\n');
        }, st);
      } catch (e) {
        // a cut stream (size cap, dropped connection) still leaves complete items behind: keep them, report the cut
        const why = (e as Error).message;
        if (st.offers > before) partial = why;
        else error = why;
      }
    }
    gz.end();
    await new Promise((r) => ws.once('close', r));
    const prev = (report[shop.slug] as { kept?: number } | undefined)?.kept ?? 0;
    const seconds = Math.round((Date.now() - t0) / 1000);
    // keep the previous file when this run failed or shrank suspiciously (half-broken feed export)
    if ((error && st.offers === 0) || st.offers === 0 || (prev > 50 && st.offers < prev * 0.5)) {
      fs.rmSync(tmp, { force: true });
      const why = error ?? (st.offers === 0 ? 'no usable offers' : `shrank ${prev} → ${st.offers}`);
      report[shop.slug] = { ...(report[shop.slug] as object), lastError: why, lastErrorAt: now.toISOString() };
      log(`${shop.slug}: FAILED (${why}), previous file kept`);
      return;
    }
    fs.renameSync(tmp, file);
    report[shop.slug] = { kept: st.offers, skipped: st.skipped, ...(partial || error ? { partial: partial ?? error } : {}), items: st.items, noCzk: st.czkMiss, otherHost: st.hostMiss, mb: +(st.bytes / 1048576).toFixed(1), seconds, at: now.toISOString() };
    log(`${shop.slug}: ${st.offers} offers of ${st.items} items in ${seconds}s${partial || error ? ` (cut: ${partial ?? error})` : ''}`);
  });
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 1));
}

if (import.meta.main) await main();
