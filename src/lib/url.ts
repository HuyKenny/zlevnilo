import { AP_HOST, AP_PARTNER, CJ_CLICK_HOSTS, CJ_PID, DG_CHID, DG_HOST, EHUB_AID, SHOPS } from '../data/catalog.ts';
import type { Shop } from './types.ts';

/**
 * Query parameters that only track the visitor or credit some publisher, never change the product. Stripped from every
 * submitted link (another site's commission must not ride on our deals) and ignored by the duplicate check. A shop's own
 * program parameters (Alza idp/banner_id) are here too: directLink puts ours back.
 */
const TRACKING = /^(utm_|gclid$|gbraid$|wbraid$|fbclid$|msclkid$|dclid$|yclid$|ttclid$|twclid$|mc_[a-z]+$|_ga$|_gl$|_hs[a-z]+$|mkt_tok$|s_kwcid$|ef_id$|ref$|ref_src$|srsltid$|affiliate|affil|aff$|affid$|aff_|a_aid$|a_bid$|a_box$|sub_?id|cjevent$|cjdata$|irclickid$|irgwc$|clickid$|click_id$|ehub$|dognet|ap_|awc$|tduid$|ranmid$|raneaid$|ransiteid$|wgu$|wgexpiry$|zanpid$|partner_?id$|idp$|banner_id$)/i;

/** The link without tracking and other publishers' parameters (see TRACKING); anything unparsable comes back unchanged. */
export function stripTracking(input: string): string {
  try {
    const u = new URL(input);
    for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
    u.hash = '';
    return u.href;
  } catch {
    return input;
  }
}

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

/** Host → catalog shop, built once: feeds run every offer through shopForUrl/unwrapTracked. */
let byHost: Map<string, Shop> | undefined;
const shopByHost = (host: string) => {
  if (!byHost) {
    byHost = new Map();
    for (const s of SHOPS) for (const h of s.hosts) if (!byHost.has(h)) byHost.set(h, s);
  }
  return byHost.get(host);
};

const hostOf = (input: string) => {
  try {
    return new URL(input).hostname.toLowerCase();
  } catch {
    return '';
  }
};

/** Host of a link without "www.": the shop key of a community deal from a shop we have no program with. */
export const siteKey = (input: string) => hostOf(input).replace(/^www\./, '');

/** Parameters that carry the target page in click links of networks and redirectors we do not know by name. */
const TARGET_PARAMS = ['desturl', 'deep_link', 'deeplink', 'url', 'murl', 'ued', 'wgtarget', 'dest', 'destination', 'target', 'redirect', 'redirect_url', 'u', 'to', 'goto', 'link'];

const asHttp = (v: string | null) => (v && /^https?:\/\//i.test(v) ? v : null);

/**
 * One step of unwrapping a click link (feeds re-exporting other networks, people pasting a link from another deal site):
 * the page inside, or the input itself when it is not a click link. A shop's own page is never unwrapped.
 */
export function unwrapTracked(url: string): string {
  try {
    const u = new URL(url);
    const h = u.hostname.toLowerCase();
    if (shopByHost(h)) return url;
    if (h === 'ehub.cz' && u.pathname === '/system/scripts/click.php') return u.searchParams.get('desturl') ?? url;
    if (h.endsWith('affiliateport.eu') || h === 'affiliateport.scaletrk.com')
      return u.searchParams.get('deep_link') ?? u.searchParams.get('sub_id5') ?? u.searchParams.get('url') ?? url;
    // AffiliatePort re-exports feeds of other networks with their click links: Rakuten (murl), Awin (ued)
    if (h === 'click.linksynergy.com') return u.searchParams.get('murl') ?? url;
    if (/(^|\.)awin1\.com$/.test(h)) return u.searchParams.get('ued') ?? url;
    if (h === 'go.dognet.com') return u.searchParams.get('url') ?? url;
    // Partnerize keeps the target in the path: /…/destination:<encoded url>
    const prf = /\/destination:(.+)$/.exec(u.pathname);
    if (prf) return asHttp(decodeURIComponent(prf[1]!)) ?? url;
    for (const k of TARGET_PARAMS) {
      const v = asHttp(u.searchParams.get(k));
      if (v) return v;
    }
  } catch {
    /* not a URL: the host check drops it */
  }
  return url;
}

/** eHub deep link for a product page of an allow-listed shop (public ids only). */
export function ehubLink(shop: Pick<Shop, 'ehub'>, url: string): string | null {
  if (!shop.ehub) return null;
  return `https://ehub.cz/system/scripts/click.php?a_aid=${EHUB_AID}&a_bid=${shop.ehub}&desturl=${encodeURIComponent(url)}`;
}

/** The tracked shop that owns this URL, or undefined. Only these hosts can appear on /go/ redirects. */
export function shopForUrl(input: string): Shop | undefined {
  const host = hostOf(input);
  return host ? shopByHost(host) : undefined;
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

/**
 * Our affiliate link straight to this product page, from the shop's programs in the order the feeds use: the shop's own
 * program, eHub, AffiliatePort (only offers that take a deep link), Dognet. Null when none fits (CJ needs a link id
 * from the database, see dealLink on the server).
 */
export function ourLink(shop: Shop, url: string): string | null {
  const ap = shop.ap?.deep ? apLink(shop, url) : null;
  for (const l of [directLink(shop, url), ehubLink(shop, url), ap, dgLink(shop, url)]) if (l && trackedLink(l, url)) return l;
  return null;
}
