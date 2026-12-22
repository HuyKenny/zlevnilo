import type { Shop } from '../lib/types';
import { cleanProductUrl, isPublicHost, normalizeUrl, ourLink, shopForUrl, siteKey, stripTracking, trackedLink, unwrapTracked } from '../lib/url';
import type { Env } from './http';

/**
 * Hosts that only pass the visitor on (link shorteners, affiliate click servers, deal and price-comparison sites). A
 * submitted link on one of them is followed to the shop; a deal itself never points at one.
 */
const REDIRECTOR =
  /(^|\.)(bit\.ly|tinyurl\.com|cutt\.ly|rebrand\.ly|t\.ly|is\.gd|ow\.ly|buff\.ly|shorturl\.at|s\.id|amzn\.to|lnk\.to|ehub\.cz|dognet\.com|affiliateport\.eu|scaletrk\.com|awin1\.com|linksynergy\.com|tradedoubler\.com|webgains\.com|prf\.hn|anrdoezrs\.net|dpbolvw\.net|jdoqocy\.com|kqzyfj\.com|tkqlhce\.com|emjcd\.com|kuponmat\.cz|kuponmat\.sk|zlevnilo\.cz|heureka\.cz|heureka\.sk|zbozi\.cz|glami\.cz|srovnanicen\.cz|pricemania\.cz|favi\.cz|biano\.cz|mydealz\.de|pepper\.com)$/i;

export const isRedirector = (url: string) => REDIRECTOR.test(siteKey(url));

/**
 * The page a pasted link really leads to: click links of networks and other deal sites unwrapped, shorteners followed
 * (at most six hops, public hosts only, only the Location header is read). Our own site is never fetched.
 */
export async function resolveLink(input: string): Promise<string> {
  let url = input.trim();
  for (let hop = 0; hop < 6; hop++) {
    const inner = unwrapTracked(url);
    if (inner !== url) {
      url = inner;
      continue;
    }
    if (!isRedirector(url) || siteKey(url) === 'zlevnilo.cz') break;
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      break;
    }
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || !isPublicHost(u.hostname)) break;
    let location: string | null = null;
    try {
      const res = await fetch(u.href, { redirect: 'manual', signal: AbortSignal.timeout(4000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; ZlevniloLinkCheck/1.0; +https://zlevnilo.cz/)' } });
      if (res.status >= 300 && res.status < 400) location = res.headers.get('location');
      await res.body?.cancel();
    } catch {
      break;
    }
    if (!location) break;
    try {
      url = new URL(location, u).href;
    } catch {
      break;
    }
  }
  return url;
}

export interface DealTarget {
  /** Clean product page: no tracking and no other publisher's parameters. */
  url: string;
  norm: string | null;
  /** The catalog shop, or null for a shop we have no affiliate program with. */
  shop: Shop | null;
  /** Deal shop column: the catalog slug, or the bare host for other shops. */
  shopKey: string;
  /** Still a shortener, click server or another deal site after resolving: not accepted. */
  redirector: boolean;
}

export async function dealTarget(input: string): Promise<DealTarget> {
  const resolved = stripTracking(await resolveLink(input));
  const shop = shopForUrl(resolved) ?? null;
  const url = shop ? cleanProductUrl(shop, resolved) : resolved;
  return { url, norm: normalizeUrl(url), shop, shopKey: shop?.slug ?? siteKey(url), redirector: isRedirector(url) };
}

/** CJ deep link: reuse one of the shop's validated CJ product links with a new destination (CJ needs a link id). */
export async function cjLink(env: Env, shop: Shop, url: string): Promise<string | null> {
  if (!shop.cj) return null;
  const rows = await env.DB.prepare(`SELECT go_url FROM deals WHERE shop = ?1 AND go_url LIKE '%url=%' AND moderation = 'approved' ORDER BY id DESC LIMIT 20`)
    .bind(shop.slug)
    .all<{ go_url: string }>();
  for (const r of rows.results) {
    try {
      const u = new URL(r.go_url);
      u.search = ''; // drop the product's own parameters (cjsku…), keep only the destination
      u.searchParams.set('url', url);
      if (trackedLink(u.href, url)) return u.href;
    } catch {
      /* next one */
    }
  }
  return null;
}

/** Our affiliate deep link for a product page of a catalog shop, or null when no program of ours covers it. */
export async function dealLink(env: Env, shop: Shop, url: string): Promise<string | null> {
  return ourLink(shop, url) ?? (await cjLink(env, shop, url));
}
