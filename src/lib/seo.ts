import { BUILD_NOW, DEALS, USING_SAMPLE, dealPath, isNetworkCoupon } from './deals';
import { facetDeals, facetIndexable, facetSlugs } from './facets';
import { couponShopIndexable, couponShops, liveCoupons } from './coupons';
import { hasDiscussion } from './navigation';
import { isLive } from './ranking';
import type { Deal } from './types';
import { clipWords } from './format';
import { priceView } from './price-view';
import { saleDeals, saleIndexable } from './sale';
import { SALE_TYPES, saleTypeDeals, saleTypeIndexable } from './sale-types';
import { priceMode } from './listing';
import { RADY } from '@/data/rady';

const clippedCount = new Map<string, number>();
const dealTitleParts = (d: Deal) => {
  const pv = priceView(d, BUILD_NOW);
  const tail = isLive(d, BUILD_NOW) && pv.price ? ` za ${pv.price}${pv.badge ? ` (${pv.badge})` : ''}` : '';
  return { tail, clipped: `${clipWords(d.title, 60 - tail.length)}${tail}` };
};
let counted = false;
/** <title> of a deal page: product name, price and discount, cut at a word so the price shows in results. */
export function dealTitle(d: Deal): string {
  if (!counted) {
    for (const x of DEALS) { const k = dealTitleParts(x).clipped; clippedCount.set(k, (clippedCount.get(k) ?? 0) + 1); }
    counted = true;
  }
  const { tail, clipped } = dealTitleParts(d);
  return (clippedCount.get(clipped) ?? 0) > 1 ? `${d.title}${tail}` : clipped;
}

/** Expired deals keep their page indexable only with lasting value (enough votes and comments). */
export function dealIndexable(d: Deal): boolean {
  if (USING_SAMPLE) return false;
  if (isNetworkCoupon(d)) return false; // a code and one sentence: listed on /kupony/ and the shop page, not indexed alone
  const lasting = d.votesUp + d.votesDown >= 30 && d.comments >= 5;
  return isLive(d, BUILD_NOW) || lasting;
}

/**
 * Sitemap entries with lastmod = when the page's content last really changed (a new deal or code appeared), not the
 * time of the last price check: a lastmod that moves on every run teaches search engines to ignore it.
 */
export function sitemapEntries(): { path: string; lastmod?: string }[] {
  const newest = (ds: Deal[]) => ds.filter((d) => isLive(d, BUILD_NOW)).map((d) => d.createdAt).sort().at(-1);
  const byPath = new Map<string, string | undefined>();
  const feedNewest = newest(DEALS.filter((d) => !isNetworkCoupon(d)));
  for (const p of ['/', '/nejzhavejsi/', '/trendy/', '/vse/']) byPath.set(p, feedNewest);
  for (const t of ['kategorie', 'obchod', 'znacka'] as const) for (const s of facetSlugs[t]) byPath.set(`/${t}/${s}/`, newest(facetDeals(t, s)));
  byPath.set('/kupony/', newest(liveCoupons()));
  for (const s of couponShops) byPath.set(`/kupony/${s.shop.slug}/`, newest(liveCoupons(s.shop.slug)));
  byPath.set('/zdarma/', newest(facetDeals('zdarma')));
  byPath.set('/vyprodej/', newest(saleDeals));
  for (const t of SALE_TYPES) byPath.set(`/vyprodej/${t.slug}/`, newest(saleTypeDeals(t.slug)));
  for (const r of RADY) byPath.set(`/rady/${r.slug}/`, r.updated ?? r.published);
  for (const d of DEALS) byPath.set(dealPath(d), d.createdAt);
  return sitemapPaths().map((path) => {
    const t = byPath.get(path);
    return t ? { path, lastmod: new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z') } : { path };
  });
}

/** Every URL that is indexable (canonical, no noindex). The sitemap lists exactly these. */
export function sitemapPaths(): string[] {
  if (USING_SAMPLE) return []; // local sample data is never offered to search engines
  const out = ['/', '/nejzhavejsi/', ...(priceMode ? [] : ['/trendy/']), '/vse/', '/jak-to-funguje/', '/komunita/', '/hlidani/'];
  if (hasDiscussion) out.push('/diskuze/');
  out.push('/kategorie/');
  out.push('/rady/', ...RADY.map((r) => `/rady/${r.slug}/`));
  if (facetSlugs.znacka.filter((s) => facetIndexable('znacka', s)).length >= 5) out.push('/znacky/');
  for (const t of ['kategorie', 'obchod', 'znacka'] as const) for (const s of facetSlugs[t]) if (facetIndexable(t, s)) out.push(`/${t}/${s}/`);
  if (liveCoupons().length >= 2) out.push('/kupony/');
  for (const s of couponShops) if (couponShopIndexable(s.shop.slug)) out.push(`/kupony/${s.shop.slug}/`);
  if (facetIndexable('zdarma')) out.push('/zdarma/');
  if (saleIndexable) out.push('/vyprodej/');
  for (const t of SALE_TYPES) if (saleTypeIndexable(t.slug)) out.push(`/vyprodej/${t.slug}/`);
  for (const d of DEALS) if (dealIndexable(d)) out.push(dealPath(d));
  return out;
}
