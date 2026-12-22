import { AP_HOST, AP_PARTNER, CJ_CLICK_HOSTS, CJ_PID, DG_CHID, DG_HOST, EHUB_AID, SHOPS } from '../data/catalog.ts';
import type { Shop } from './types.ts';

/** Query parameters that only track the visitor and never change the product. */
const TRACKING = /^(utm_|gclid$|fbclid$|msclkid$|dclid$|yclid$|mc_[a-z]+$|_ga$|ref$|ref_src$|srsltid$|affiliate|a_aid$|a_bid$|aff_|sub_?id|cjevent$|irclickid$|ehub$|ap_)/i;

/**
 * Canonical form of a product URL for duplicate checks: https, lowercase host without "www.",
 * no fragment, no tracking parameters, remaining parameters sorted, no trailing slash.
 * Returns null for anything that is not a plain public http(s) URL.
 */
export function normalizeUrl(input: string): string | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password) return null;
  if (!isPublicHost(u.hostname)) return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const params = [...u.searchParams.entries()].filter(([k]) => !TRACKING.test(k)).sort(([a], [b]) => a.localeCompare(b));
  const qs = params.length ? '?' + params.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&') : '';
  const path = u.pathname.replace(/\/+$/, '') || '';
  return `https://${host}${path}${qs}`;
}

/** Rejects IP literals, localhost and internal names: the SSRF guard for every fetch we make from user or feed input. */
export function isPublicHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h.length > 253) return false;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.lan')) return false;
  if (/^[\d.]+$/.test(h)) return false; // IPv4 literal (incl. decimal/octal forms)
  if (h.includes(':')) return false; // IPv6 literal
  if (!h.includes('.')) return false;
  return /^[a-z0-9.-]+$/.test(h);
}

/** The tracked shop that owns this URL, or undefined. Only these hosts can appear on /go/ redirects. */
export function shopForUrl(input: string): Shop | undefined {
  try {
    const host = new URL(input).hostname.toLowerCase();
    return SHOPS.find((s) => s.hosts.includes(host));
  } catch {
    return undefined;
  }
}

/** Safe internal redirect target after login: same-site path only. */
export function safeNext(next: unknown): string {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/';
  return next.slice(0, 300);
}

/**
 * A network-tracked link (CJ clickUrl) is used for /go/ only when it starts at a CJ click host with our website id
 * and its destination is the same tracked shop as the deal itself. Otherwise null (the plain shop URL is used).
 */
/** Product URL without the shop program's own link parameters (and the doubled slash Alza feeds put after the host). */
export function cleanProductUrl(shop: Pick<Shop, 'linkParams'>, url: string): string {
  if (!shop.linkParams) return url;
  try {
    const u = new URL(url);
    for (const k of Object.keys(shop.linkParams)) u.searchParams.delete(k);
    u.pathname = u.pathname.replace(/\/{2,}/g, '/');
    return u.href;
  } catch {
    return url;
  }
}

/** Direct affiliate link of a shop with its own program: the clean product URL plus our public parameters. */
export function directLink(shop: Pick<Shop, 'linkParams'>, url: string): string | null {
  if (!shop.linkParams) return null;
  try {
    const u = new URL(cleanProductUrl(shop, url));
    for (const [k, v] of Object.entries(shop.linkParams)) u.searchParams.set(k, v);
    return u.href;
  } catch {
    return null;
  }
}

/**
 * AffiliatePort click link of a shop: the product page in the offer's deep-link parameter (last, AffiliatePort reads
 * everything after it as the target), or the offer's own landing page when the offer takes no deep link.
 */
export function apLink(shop: Pick<Shop, 'ap'>, url?: string | null): string | null {
  if (!shop.ap) return null;
  const u = new URL(`https://${AP_HOST}/click`);
  u.searchParams.set('o', shop.ap.o);
  u.searchParams.set('a', AP_PARTNER);
  if (url && shop.ap.deep) u.searchParams.set(shop.ap.deep, url);
  return u.href;
}

/** Dognet click link of a shop: our channel plus the target page (the shop's homepage when none is given). */
export function dgLink(shop: Pick<Shop, 'dg' | 'domain'>, url?: string | null): string | null {
  if (!shop.dg) return null;
  const u = new URL(`https://${DG_HOST}/`);
  u.searchParams.set('chid', DG_CHID);
  u.searchParams.set('url', url || `https://${shop.domain}/`);
  return u.href;
}

export function trackedLink(goUrl: string | null | undefined, dealUrl: string): string | null {
  if (!goUrl) return null;
  let u: URL;
  try {
    u = new URL(goUrl);
  } catch {
    return null;
  }
  const shop = shopForUrl(dealUrl);
  if (!shop || u.protocol !== 'https:') return null;
  let dest: string | null = null;
  if (CJ_CLICK_HOSTS.includes(u.hostname) && u.pathname.startsWith(`/click-${CJ_PID}-`)) {
    dest = u.searchParams.get('url');
    // CJ coupon text links carry no destination: allowed only as a bare link of our website id for a CJ shop
    if (!dest && !u.search && shop.cj && new RegExp(`^/click-${CJ_PID}-\\d+(-\\d+)?$`).test(u.pathname)) return goUrl;
  }
  // eHub: our publisher id and exactly the campaign of the deal's shop
  else if (u.hostname === 'ehub.cz' && u.pathname === '/system/scripts/click.php' && u.searchParams.get('a_aid') === EHUB_AID && !!shop.ehub && u.searchParams.get('a_bid') === shop.ehub)
    dest = u.searchParams.get('desturl');
  // AffiliatePort: our partner id and exactly the offer of the deal's shop; without a deep link only the bare offer link
  else if (u.hostname === AP_HOST && u.pathname === '/click' && !!shop.ap && u.searchParams.get('o') === shop.ap.o && u.searchParams.get('a') === AP_PARTNER) {
    dest = shop.ap.deep ? u.searchParams.get(shop.ap.deep) : null;
    if (!dest) return [...u.searchParams.keys()].every((k) => k === 'o' || k === 'a') ? goUrl : null;
  }
  // Dognet: our channel, a Dognet shop, nothing else in the link; the target must be a page of the same shop (below)
  else if (u.hostname === DG_HOST && u.pathname === '/' && !!shop.dg && u.searchParams.get('chid') === DG_CHID && [...u.searchParams.keys()].every((k) => k === 'chid' || k === 'url'))
    dest = u.searchParams.get('url');
  // the shop's own program: a page of the shop itself carrying exactly our parameters
  else if (shop.linkParams && shop.hosts.includes(u.hostname) && Object.entries(shop.linkParams).every(([k, v]) => u.searchParams.get(k) === v))
    dest = goUrl;
  return dest && shop && shopForUrl(dest)?.slug === shop.slug ? goUrl : null;
}
