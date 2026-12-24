// Coupons and shop-wide promotions from the affiliate networks, only for shops in our catalog.
//   node scripts/fetch-coupons.ts   → data/snapshot/coupons.json (read by scripts/import.ts)
// eHub: GET /v3/publishers/{id}/vouchers (EHUB_API_KEY, EHUB_PUBLISHER_ID); CJ: link-search promotion-type=coupon;
// AffiliatePort: the public AffiliateClub coupon board (no key); Dognet: POST /coupons/filter after a login (DOGNET_EMAIL,
// DOGNET_PASSWORD; the coupons of our channel's joined campaigns, links already carry our channel)
// for our website id (CJ_API_KEY). Campaigns that forbid coupon sites are not in our catalog at all.
// Keys come from the environment only and are never printed; a network that fails keeps its previous entries.
import fs from 'node:fs';
import path from 'node:path';
import { mask } from './mask.ts';
import { XMLParser } from 'fast-xml-parser';
import { CJ_PID, DG_CHANNEL_ID, SHOPS } from '../src/data/catalog.ts';
import type { Shop } from '../src/lib/types.ts';
import { ehubLink } from './fetch-feeds.ts';
import { apLink, dgLink, trackedLink } from '../src/lib/url.ts';

export interface Coupon {
  key: string; // stable source key: ehub-v:<id> | cj-l:<link id> | ap-c:<coupon id> | dg-c:<coupon id>
  network: 'ehub' | 'cj' | 'ap' | 'dg';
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
      if (!shop?.ehub || shop.noCoupons) continue;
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
  const ours = new Map(SHOPS.filter((s) => s.cj && !s.noCoupons).map((s) => [s.cj!, s]));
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

/** AffiliatePort: the public coupon board of AffiliateClub (no key), only offers that are shops in our catalog. */
async function ap(): Promise<Coupon[]> {
  const ours = new Map(SHOPS.filter((s) => s.ap && !s.noCoupons).map((s) => [s.ap!.o, s]));
  const res = await fetch('https://board.affiliateclub.cz/api/public/coupons', { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const list = (await res.json()) as Record<string, unknown>[];
  if (!Array.isArray(list)) throw new Error('unexpected JSON');
  const out: Coupon[] = [];
  for (const c of list) {
    const shop = ours.get(String(c.offerId));
    if (!shop || c.locale !== 'cs') continue;
    const till = day(c.validTill);
    if (till && till < today) continue;
    const name = clean(c.name), cond = clean(c.conditions);
    const text = cond.length > name.length && !cond.toLowerCase().startsWith(name.toLowerCase().slice(0, 20)) ? `${name}. ${cond}` : cond.length > name.length ? cond : name;
    if (text.length < 6) continue;
    // a tracking redirect (e.g. awstrack.me) as the target → the shop's homepage
    const url = shopOf(String(c.url ?? ''))?.slug === shop.slug ? landing(shop, String(c.url)) : `https://${shop.hosts[0]}/`;
    const go = apLink(shop, url);
    if (!go) continue;
    out.push({ key: `ap-c:${c.id}`, network: 'ap', shop: shop.slug, code: codeOk(c.code), text: text.slice(0, 300), validFrom: day(c.validFrom), validTill: till, url, go });
  }
  return out;
}

interface DgCoupon { id: number; campaign_id: number; code?: string | null; url?: string | null; valid_from?: string | null; valid_to?: string | null; description?: string | null; detailed_description?: string | null; countries?: Record<string, string> | null }
interface DgJson { token?: string; access_token?: string; data?: DgCoupon[] & { token?: string }; meta?: { last_page?: number } }

/** Dognet: coupons of the joined campaigns of our ad channel (DG_CHID), only campaigns that are shops in our catalog. */
async function dg(): Promise<Coupon[]> {
  const email = process.env.DOGNET_EMAIL, password = process.env.DOGNET_PASSWORD;
  if (!email || !password) throw new Error('DOGNET_EMAIL / DOGNET_PASSWORD not set');
  const api = 'https://api.app.dognet.com/api/v1';
  const post = async (p: string, body: unknown, token?: string) => {
    const res = await fetch(api + p, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': UA, ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${p.split('?')[0]}`);
    return res.json() as Promise<DgJson>;
  };
  const login = await post('/auth/login', { email, password });
  const token = login.token ?? login.access_token ?? login.data?.token;
  if (!token) throw new Error('login without token');
  mask(token);
  const ours = new Map(SHOPS.filter((s) => s.dg && !s.noCoupons).map((s) => [s.dg!.c, s]));
  const out: Coupon[] = [];
  for (let page = 1; page <= 30; page++) {
    const d = await post(`/coupons/filter?page=${page}&per-page=100`, { ad_channel_id: DG_CHANNEL_ID, from_joined_campaigns: true, filter: [{ validity: { eq: 'present' } }] }, token);
    for (const c of d.data ?? []) {
      const shop = ours.get(String(c.campaign_id));
      if (!shop) continue;
      if (c.countries && typeof c.countries === 'object' && Object.keys(c.countries).length && !Object.values(c.countries).includes('CZ')) continue;
      const till = day(c.valid_to);
      if (till && till < today) continue;
      const text = clean(c.description || c.detailed_description);
      if (text.length < 6) continue;
      let target: string | null = null;
      try {
        target = new URL(String(c.url ?? '')).searchParams.get('url');
      } catch { /* no link: homepage */ }
      const url = target && shopOf(target)?.slug === shop.slug ? landing(shop, target) : `https://${shop.hosts[0]}/`;
      const go = dgLink(shop, url);
      if (!go || !trackedLink(go, url)) continue;
      out.push({ key: `dg-c:${c.id}`, network: 'dg', shop: shop.slug, code: codeOk(c.code), text, validFrom: day(c.valid_from), validTill: till, url, go });
    }
    if (page >= Number(d.meta?.last_page ?? 1)) break;
  }
  return out;
}

async function main() {
  const prev: Coupon[] = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')).coupons : [];
  const status: Record<string, string> = {};
  const all: Coupon[] = [];
  for (const [net, fn] of [['ehub', ehub], ['cj', cj], ['ap', ap], ['dg', dg]] as const) {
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
