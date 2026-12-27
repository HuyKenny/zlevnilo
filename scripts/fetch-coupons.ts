// Coupons and shop-wide promotions from the affiliate networks, only for shops in our catalog.
//   node scripts/fetch-coupons.ts   → data/snapshot/coupons.json (read by scripts/import.ts)
// eHub: GET /v3/publishers/{id}/vouchers (EHUB_API_KEY, EHUB_PUBLISHER_ID); CJ: link-search promotion-type=coupon;
// AffiliatePort: the public AffiliateClub coupon board (no key); Dognet: POST /coupons/filter after a login (DOGNET_EMAIL,
// DOGNET_PASSWORD; the coupons of our channel's joined campaigns, links already carry our channel)
// for our website id (CJ_API_KEY). Campaigns that forbid coupon sites are not in our catalog at all.
// kuponmat.cz (our sister coupon site, public repo HuyKenny/kuponmat-cz): the codes its editors hunt down outside the
// networks (shop newsletters, social posts, manual finds), only for shops in our catalog, always with OUR affiliate link.
// Keys come from the environment only and are never printed; a network that fails keeps its previous entries.
import fs from 'node:fs';
import path from 'node:path';
import { mask } from './mask.ts';
import { XMLParser } from 'fast-xml-parser';
import { CJ_PID, DG_CHANNEL_ID, SHOPS } from '../src/data/catalog.ts';
import type { Shop } from '../src/lib/types.ts';
import { ehubLink } from './fetch-feeds.ts';
import { apLink, dgLink, ourLink, trackedLink, unwrapTracked } from '../src/lib/url.ts';

export interface Coupon {
  key: string; // stable source key: ehub-v:<id> | cj-l:<link id> | ap-c:<coupon id> | dg-c:<coupon id> | km-c:<kuponmat post id>
  network: 'ehub' | 'cj' | 'ap' | 'dg' | 'km';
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

/** CJ shops: one bare text link of our website id per advertiser (CJ coupon links carry no deep link either). */
async function cjTextLinks(ids: string[]): Promise<Map<string, string>> {
  const key = process.env.CJ_API_KEY;
  const out = new Map<string, string>();
  if (!key || !ids.length) return out;
  const parser = new XMLParser({ processEntities: false, parseTagValue: false, isArray: (n) => n === 'link' });
  for (let i = 0; i < ids.length; i += 50) {
    const res = await fetch(
      `https://link-search.api.cj.com/v2/link-search?website-id=${CJ_PID}&advertiser-ids=${ids.slice(i, i + 50).join(',')}&link-type=Text%20Link&records-per-page=100`,
      { headers: { authorization: `Bearer ${key}`, 'user-agent': UA }, signal: AbortSignal.timeout(60_000) },
    );
    if (!res.ok) throw new Error(`CJ text links HTTP ${res.status}`);
    const xml = await res.text();
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('unexpected XML');
    for (const l of (parser.parse(xml)?.['cj-api']?.links?.link ?? []) as Record<string, unknown>[]) {
      const id = String(l['advertiser-id']), go = String(l.clickUrl ?? '');
      if (l['relationship-status'] === 'joined' && go.includes(`/click-${CJ_PID}-`) && !out.has(id)) out.set(id, go);
    }
  }
  return out;
}

const KM_RAW = 'https://raw.githubusercontent.com/HuyKenny/kuponmat-cz/main/data/';
async function kmFile(name: string): Promise<string> {
  const dir = process.env.KM_DATA_DIR; // local checkout of kuponmat-cz/data (development)
  if (dir && fs.existsSync(path.join(dir, name))) return fs.readFileSync(path.join(dir, name), 'utf8');
  const res = await fetch(KM_RAW + name, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${name}`);
  return res.text();
}
interface KmPost { id: number; status: string; date?: string; title?: string; content?: string; ext_id?: string | null; tt?: number[]; cdata?: Record<string, string>; meta?: Record<string, string> }
interface KmTerm { tt: number; tax: string; slug: string }
const jsonl = <T,>(t: string) => t.split('\n').filter(Boolean).map((l) => JSON.parse(l) as T);
const stripTags = (h: unknown) => String(h ?? '').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]{0,300}>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

/**
 * kuponmat.cz codes found outside the networks (ext_id muj_* or none, plus networks we are not in, e.g. Affial).
 * Codes kuponmat got from eHub, CJ, AffiliatePort or Dognet are skipped: we fetch those ourselves with our own ids.
 */
async function km(): Promise<Coupon[]> {
  const terms = jsonl<KmTerm>(await kmFile('terms.jsonl'));
  const posts = jsonl<KmPost>(await kmFile('posts-coupon.jsonl'));
  if (posts.length < 1000) throw new Error(`only ${posts.length} kuponmat coupons`);
  const byDomain = new Map<string, Shop>();
  for (const s of SHOPS) for (const h of s.hosts) byDomain.set(h.replace(/^www\./, ''), s);
  // kuponmat store slugs are the domain with dots as dashes (agatinsvet-cz)
  const storeDomain = new Map<number, string>();
  for (const t of terms) if (t.tax === 'coupon-store') storeDomain.set(t.tt, String(t.slug).replace(/-(cz|com|eu|sk|de|hu|pl|net|org|shop|cc|games|ai|store)$/, '.$1'));
  const now = Date.now() / 1000;
  const picked: { c: KmPost; shop: Shop; code: string }[] = [];
  for (const c of posts) {
    if (c.status !== 'publish') continue;
    const exp = Number(c.cdata?.expire || 0);
    if (exp && exp < now) continue;
    const code = codeOk(c.meta?.coupon_code);
    if (!code) continue;
    if (/^(ehub|cj|ap|dognet)_/.test(String(c.ext_id ?? ''))) continue;
    const target = String(c.meta?.coupon_url ?? '');
    const dom = (c.tt ?? []).map((t) => storeDomain.get(t)).find(Boolean);
    const shop = (dom && byDomain.get(dom)) || shopOf(unwrapTracked(target)) || shopOf(target);
    if (!shop || shop.noCoupons || shop.adult) continue;
    // codes the shop gave kuponmat exclusively stay there; codes its visitors voted down are skipped
    if (c.cdata?.exclusive === '1' || /kuponmat/i.test(`${code} ${c.title} ${stripTags(c.content)}`)) continue;
    if (Number(c.cdata?.negative || 0) > Number(c.cdata?.positive || 0)) continue;
    // without an end date a code is trusted for 120 days from when it was found, a seasonal one (Vánoce, jaro…) for 45
    if (!exp || exp > 4102444800) {
      const age = (now - Date.parse(`${String(c.date ?? '').replace(' ', 'T')}Z`) / 1000) / 86400;
      const seasonal = /vanoc|xmas|christmas|black|bf\d|jaro|leto|léto|mundial|halloween|valent|easter|velikono/i.test(`${code} ${c.title}`);
      if (!(age >= 0) || age > (seasonal ? 45 : 120)) continue;
    }
    picked.push({ c, shop, code });
  }
  const needCj = [...new Set(picked.filter((p) => p.shop.cj && !ourLink(p.shop, `https://${p.shop.hosts[0]}/`)).map((p) => p.shop.cj!))];
  const cjLinks = await cjTextLinks(needCj);
  const out: Coupon[] = [];
  for (const { c, shop, code } of picked) {
    const raw = unwrapTracked(String(c.meta?.coupon_url ?? ''));
    const url = shopOf(raw)?.slug === shop.slug ? landing(shop, raw) : `https://${shop.hosts[0]}/`;
    const go = ourLink(shop, url) ?? (shop.cj ? cjLinks.get(shop.cj) ?? null : null);
    if (!go || !trackedLink(go, url)) continue;
    // "Sleva 10 % s kódem X na první nákup na Bonprix.cz" → without the trailing shop name (our title starts with it)
    const base = shop.domain.replace(/^www\./, '').split('.')[0]!.toLowerCase();
    const name = clean(String(c.title ?? '')).replace(/\s+(?:na|v|ve|u)\s+(\S+(?:\s\S+){0,3})$/u, (m, tail: string) =>
      tail.toLowerCase().replace(/[\s-]/g, '').includes(base.replace(/-/g, '')) || /\.(cz|com|eu|sk)$/i.test(tail) ? '' : m);
    // the conditions only when they add something: not a copy of the title, no scraped widget text ("Copy Code", "OFF")
    const cond = clean(stripTags(c.content));
    const addCond = cond.length > 10 && cond.length < 220 && !cond.toLowerCase().includes(code.toLowerCase()) && !/copy code|\boff\b/i.test(cond)
      && !name.toLowerCase().includes(cond.toLowerCase().slice(0, 25));
    const text = addCond ? `${name}. ${cond}` : name;
    if (text.length < 6) continue;
    const exp = Number(c.cdata?.expire || 0);
    const till = exp && exp < 4102444800 ? new Date((exp - 3 * 3600) * 1000).toISOString().slice(0, 10) : null; // 99999999999 = no end date
    out.push({ key: `km-c:${c.id}`, network: 'km', shop: shop.slug, code, text: text.replace(/\.{2,}/g, '.').slice(0, 300), validFrom: null, validTill: till, url, go });
  }
  return out;
}

async function main() {
  const prev: Coupon[] = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')).coupons : [];
  const status: Record<string, string> = {};
  const all: Coupon[] = [];
  for (const [net, fn] of [['ehub', ehub], ['cj', cj], ['ap', ap], ['dg', dg], ['km', km]] as const) {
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
  // a code the networks give us too stays only once, as the network's entry (kuponmat comes last)
  const codes = new Set<string>();
  const coupons = all.filter((c) => {
    if (seen.has(c.key)) return false;
    seen.add(c.key);
    const ck = c.code ? `${c.shop}:${c.code.toLowerCase()}` : null;
    if (ck && codes.has(ck)) return false;
    if (ck) codes.add(ck);
    return true;
  });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), status, coupons }, null, 1));
  console.log(`coupons: ${coupons.length} (${coupons.filter((c) => c.code).length} with a code) — ${Object.entries(status).map(([k, v]) => `${k} ${v}`).join(', ')}`);
}

if (import.meta.main) await main();
