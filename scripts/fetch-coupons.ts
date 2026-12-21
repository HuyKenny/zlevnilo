// Coupons and shop-wide promotions from the affiliate networks, only for shops in our catalog.
//   node scripts/fetch-coupons.ts   → data/snapshot/coupons.json (read by scripts/import.ts)
// eHub: GET /v3/publishers/{id}/vouchers (EHUB_API_KEY, EHUB_PUBLISHER_ID); CJ: link-search promotion-type=coupon
// for our website id (CJ_API_KEY). Campaigns that forbid coupon sites are not in our catalog at all.
// Keys come from the environment only and are never printed; a network that fails keeps its previous entries.
import fs from 'node:fs';
import path from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import { CJ_PID, SHOPS } from '../src/data/catalog.ts';
import type { Shop } from '../src/lib/types.ts';
import { ehubLink } from './fetch-feeds.ts';

export interface Coupon {
  key: string; // stable source key: ehub-v:<id> | cj-l:<link id>
  network: 'ehub' | 'cj';
  shop: string;
  code: string | null;
  text: string; // conditions as the shop states them
  validFrom: string | null; // YYYY-MM-DD
  validTill: string | null;
  url: string; // landing page on the shop's own host
  go: string; // tracked link
}

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'data/snapshot/coupons.json');
const UA = 'ZlevniloBot/1.0 (+https://zlevnilo.cz)';
const today = new Date().toISOString().slice(0, 10);

const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.toLowerCase();
  } catch {
    return '';
  }
};
const byHost = new Map<string, Shop>();
for (const s of SHOPS) for (const h of s.hosts) { byHost.set(h, s); byHost.set(h.replace(/^www\./, ''), s); }
const shopOf = (u: string) => byHost.get(hostOf(u)) ?? byHost.get(hostOf(u).replace(/^www\./, '')) ?? null;

/** Landing page without tracking parameters, forced onto the shop's own host (https). */
function landing(shop: Shop, u: string | null | undefined): string {
  try {
    const x = new URL(u ?? '');
    if (!shop.hosts.includes(x.hostname)) x.hostname = shop.hosts[0]!;
    x.protocol = 'https:';
    for (const k of [...x.searchParams.keys()]) if (/^(utm_|a_aid|a_bid|gclid|fbclid)/i.test(k)) x.searchParams.delete(k);
    return x.href;
  } catch {
    return `https://${shop.hosts[0]}/`;
  }
}
const clean = (s: unknown) => String(s ?? '').replace(/https?:\/\/\S+|www\.\S+/gi, ' ').replace(/<[^>]{0,200}>/g, ' ').replace(/\s+/g, ' ').replace(/\s+([.,;:!?])/g, '$1').trim().slice(0, 300);
const day = (s: unknown) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);
const codeOk = (c: unknown) => (typeof c === 'string' && /^[\p{L}\p{N}_-]{2,40}$/u.test(c.trim()) && !/^(bez|none|n\/a|-)$/i.test(c.trim()) ? c.trim() : null);

async function getJson(url: string) {
  const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(40_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<Record<string, unknown>>;
}

async function ehub(): Promise<Coupon[]> {
  const key = process.env.EHUB_API_KEY, pid = process.env.EHUB_PUBLISHER_ID;
  if (!key || !pid) throw new Error('EHUB_API_KEY / EHUB_PUBLISHER_ID not set');
  const out: Coupon[] = [];
  for (let page = 1; page <= 100; page++) {
    const d = await getJson(`https://api.ehub.cz/v3/publishers/${encodeURIComponent(pid)}/vouchers?apiKey=${encodeURIComponent(key)}&perPage=100&page=${page}`);
    const batch = (d.vouchers ?? []) as Record<string, unknown>[];
    if (!batch.length) break;
    for (const v of batch) {
      if (!v.isValid) continue;
      const till = day(v.validTill);
      if (till && till < today) continue;
      const shop = shopOf(String(v.destinationUrl ?? ''));
      if (!shop?.ehub) continue;
      const text = clean(v.rules);
      if (text.length < 6) continue;
      const url = landing(shop, String(v.destinationUrl ?? ''));
      out.push({ key: `ehub-v:${v.id}`, network: 'ehub', shop: shop.slug, code: codeOk(v.code), text, validFrom: day(v.validFrom), validTill: till, url, go: ehubLink(shop, url)! });
    }
  }
  return out;
}

async function cj(): Promise<Coupon[]> {
  const key = process.env.CJ_API_KEY;
  if (!key) throw new Error('CJ_API_KEY not set');
  const ours = new Map(SHOPS.filter((s) => s.cj).map((s) => [s.cj!, s]));
  const parser = new XMLParser({ processEntities: false, parseTagValue: false, isArray: (n) => n === 'link' });
  const out: Coupon[] = [];
  for (let page = 1; page <= 30; page++) {
    const res = await fetch(
      `https://link-search.api.cj.com/v2/link-search?website-id=${CJ_PID}&advertiser-ids=${[...ours.keys()].join(',')}&promotion-type=coupon&records-per-page=100&page-number=${page}`,
      { headers: { authorization: `Bearer ${key}`, 'user-agent': UA }, signal: AbortSignal.timeout(60_000) },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('unexpected XML');
    const links = (parser.parse(xml)?.['cj-api']?.links?.link ?? []) as Record<string, unknown>[];
    for (const l of links) {
      const shop = ours.get(String(l['advertiser-id']));
      if (!shop || l['relationship-status'] !== 'joined') continue;
      const till = day(l['promotion-end-date']);
      if (till && till < today) continue;
      const go = String(l.clickUrl ?? '');
      if (!go.includes(`/click-${CJ_PID}-`)) continue;
      const text = clean(l.description || l['link-name']);
      if (text.length < 6) continue;
      out.push({ key: `cj-l:${l['link-id']}`, network: 'cj', shop: shop.slug, code: codeOk(l['coupon-code']), text, validFrom: day(l['promotion-start-date']), validTill: till, url: landing(shop, String(l.destination ?? '')), go });
    }
    if (links.length < 100) break;
  }
  return out;
}

async function main() {
  const prev: Coupon[] = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')).coupons : [];
  const status: Record<string, string> = {};
  const all: Coupon[] = [];
  for (const [net, fn] of [['ehub', ehub], ['cj', cj]] as const) {
    try {
      const got = await fn();
      all.push(...got);
      status[net] = `ok ${got.length}`;
    } catch (e) {
      all.push(...prev.filter((c) => c.network === net && (!c.validTill || c.validTill >= today)));
      status[net] = `failed (${(e as Error).message}), previous kept`;
    }
  }
  const seen = new Set<string>();
  const coupons = all.filter((c) => !seen.has(c.key) && seen.add(c.key));
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), status, coupons }, null, 1));
  console.log(`coupons: ${coupons.length} (${coupons.filter((c) => c.code).length} with a code) — ${Object.entries(status).map(([k, v]) => `${k} ${v}`).join(', ')}`);
}

if (import.meta.main) await main();
