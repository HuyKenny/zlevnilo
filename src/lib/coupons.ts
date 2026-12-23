import { SHOPS, shopBySlug } from '@/data/catalog';
import { BUILD_NOW, DEALS } from './deals';
import { isLive } from './ranking';
import type { Deal, Shop } from './types';

/** Coupon pages: one page per shop with its live codes and shop-wide promotions (network and community coupons). */
export const MIN_COUPONS_FOR_INDEX = 2;

const byExpiry = (a: Deal, b: Deal) => {
  // codes first, then the ones ending soonest (the most urgent), then newest
  if (!!a.code !== !!b.code) return a.code ? -1 : 1;
  const ea = a.expiresAt ? Date.parse(a.expiresAt) : Infinity;
  const eb = b.expiresAt ? Date.parse(b.expiresAt) : Infinity;
  return ea - eb || Date.parse(b.createdAt) - Date.parse(a.createdAt);
};

const coupons = DEALS.filter((d) => d.kind === 'coupon');
export const liveCoupons = (slug?: string) => coupons.filter((d) => (!slug || d.shop === slug) && isLive(d, BUILD_NOW)).sort(byExpiry);
/** Ended coupons of the last 60 days (newest first): the page still answers "was there a code?". */
export const endedCoupons = (slug: string) =>
  coupons
    .filter((d) => d.shop === slug && !isLive(d, BUILD_NOW) && BUILD_NOW.getTime() - Date.parse(d.expiresAt ?? d.createdAt) < 60 * 86_400_000)
    .sort((a, b) => Date.parse(b.expiresAt ?? b.createdAt) - Date.parse(a.expiresAt ?? a.createdAt))
    .slice(0, 10);

export interface CouponShop { shop: Shop; live: number; codes: number; best: string | null }
export const couponShops: CouponShop[] = SHOPS.map((shop) => {
  const live = liveCoupons(shop.slug);
  return { shop, live: live.length, codes: live.filter((d) => d.code).length, best: bestBadge(live) };
})
  .filter((s) => s.live > 0 || endedCoupons(s.shop.slug).length > 0)
  .sort((a, b) => a.shop.name.localeCompare(b.shop.name, 'cs'));

export const couponShopIndexable = (slug: string) => liveCoupons(slug).length >= MIN_COUPONS_FOR_INDEX;

/** The coupon text without the "Shop.cz: " prefix the importer adds. */
export function couponText(d: Deal): string {
  const shop = shopBySlug(d.shop);
  let t = d.title;
  for (const p of [shop?.name, shop?.domain].filter(Boolean) as string[]) {
    if (t.toLowerCase().startsWith(`${p.toLowerCase()}: `)) { t = t.slice(p.length + 2); break; }
  }
  return t.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '').trim() || d.title;
}

/** Conditions beyond the headline: the summary minus the repeated text and the validity sentence. */
export function couponTerms(d: Deal): string | null {
  const norm = (x: string) => x.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '').replace(/[.…\s]+$/, '').trim().toLowerCase();
  const text = norm(couponText(d));
  const s = (d.codeTerms ?? d.summary)
    .replace(/\s*Platí do \d{1,2}\. ?\d{1,2}\. ?\d{4}\./g, '')
    .replace(/\s*Bez slevového kódu, sleva se uplatní přímo v obchodě\./, '')
    .replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '')
    .trim();
  const n = norm(s);
  // the summary usually repeats the headline (sometimes the headline is the cut-off one)
  if (!n || n === text || text.startsWith(n) || n.startsWith(text.replace(/…$/, '')) && n.length - text.length < 12) return null;
  return s;
}

/** Short headline for the coupon tile: "−20 %", "−300 Kč", "Doprava zdarma", "3+1 zdarma", "Dárek". */
export function couponBadge(d: Deal): string {
  const t = `${d.title} ${d.summary}`.replace(/\u00a0/g, ' ');
  const pct = t.match(/(?:až\s*)?[-–−]?\s?(\d{1,2})\s?%/i);
  if (pct) return `${/až\s*[-–−]?\s?\d/i.test(pct[0]) ? 'až ' : ''}−${pct[1]} %`;
  // money off only when it reads as a discount ("sleva 300 Kč", "o 300 Kč", "-300 Kč"); "za 99 Kč" is a price
  const off = t.match(/(?:[-–−]\s?|sleva\s(?:až\s)?|slevu\s(?:až\s)?|o\s)(\d{1,3}(?:[ .]\d{3})*|\d+)\s?Kč/i);
  if (off) return `−${off[1]!.replace(/[ .]/g, ' ')} Kč`;
  const za = t.match(/\bza\s(\d{1,3}(?:[ .]\d{3})*|\d+)\s?Kč/i);
  if (za) return `za ${za[1]!.replace(/[ .]/g, ' ')} Kč`;
  if (/doprav\w*[^!?\n]{0,60}zdarma|zdarma\s+doprav|poštovné zdarma|doručení zdarma/i.test(t)) return 'Doprava zdarma';
  const plus = t.match(/\b(\d)\s?\+\s?(\d)\b/);
  if (plus) return `${plus[1]}+${plus[2]} zdarma`;
  if (/dárek|zdarma/i.test(t)) return 'Dárek';
  return 'Akce';
}

function bestBadge(list: Deal[]): string | null {
  let best = 0;
  let label: string | null = null;
  for (const d of list) {
    const m = couponBadge(d).match(/−(\d+) %/);
    if (m && Number(m[1]) > best) { best = Number(m[1]); label = `až −${best} %`; }
  }
  return label ?? (list.some((d) => couponBadge(d) === 'Doprava zdarma') ? 'Doprava zdarma' : null);
}

/** Whole days left (0 = ends today), null without an end date. */
export function daysLeft(d: Deal): number | null {
  if (!d.expiresAt) return null;
  return Math.max(0, Math.floor((Date.parse(d.expiresAt) - BUILD_NOW.getTime()) / 86_400_000));
}

/**
 * The calendar day a coupon ends on. Network end times are "the day, 23:59" written as 22:59:59Z, which in summer
 * time is already the next day in Prague; shifting by three hours keeps the day the network meant.
 */
export const endDay = (d: Deal) => (d.expiresAt ? new Date(Date.parse(d.expiresAt) - 3 * 3_600_000).toISOString() : null);

const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
export const monthYear = () => `${MONTHS[BUILD_NOW.getMonth()]} ${BUILD_NOW.getFullYear()}`;

/** Shops whose coupons people also browse: same default category first, then the ones with most codes. */
export function relatedCouponShops(slug: string, n = 8): CouponShop[] {
  const me = shopBySlug(slug);
  return couponShops
    .filter((s) => s.shop.slug !== slug && s.live >= MIN_COUPONS_FOR_INDEX) // only pages search engines may index
    .sort((a, b) => Number(b.shop.defaultCategory === me?.defaultCategory) - Number(a.shop.defaultCategory === me?.defaultCategory) || b.codes - a.codes || b.live - a.live)
    .slice(0, n);
}
