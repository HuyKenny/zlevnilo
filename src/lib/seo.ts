import { BUILD_NOW, DEALS, USING_SAMPLE, dealPath, isNetworkCoupon } from './deals';
import { facetIndexable, facetSlugs } from './facets';
import { couponShopIndexable, couponShops, liveCoupons } from './coupons';
import { hasDiscussion } from './navigation';
import { isLive } from './ranking';
import type { Deal } from './types';

/** Expired deals keep their page indexable only with lasting value (enough votes and comments). */
export function dealIndexable(d: Deal): boolean {
  if (USING_SAMPLE) return false;
  if (isNetworkCoupon(d)) return false; // a code and one sentence: listed on /kupony/ and the shop page, not indexed alone
  const lasting = d.votesUp + d.votesDown >= 30 && d.comments >= 5;
  return isLive(d, BUILD_NOW) || lasting;
}

/** Every URL that is indexable (canonical, no noindex). The sitemap lists exactly these. */
export function sitemapPaths(): string[] {
  if (USING_SAMPLE) return []; // local sample data is never offered to search engines
  const out = ['/', '/nejzhavejsi/', '/trendy/', '/vse/', '/jak-to-funguje/', '/komunita/', '/hlidani/'];
  if (hasDiscussion) out.push('/diskuze/');
  for (const t of ['kategorie', 'obchod', 'znacka'] as const) for (const s of facetSlugs[t]) if (facetIndexable(t, s)) out.push(`/${t}/${s}/`);
  if (liveCoupons().length >= 2) out.push('/kupony/');
  for (const s of couponShops) if (couponShopIndexable(s.shop.slug)) out.push(`/kupony/${s.shop.slug}/`);
  if (facetIndexable('zdarma')) out.push('/zdarma/');
  for (const d of DEALS) if (dealIndexable(d)) out.push(dealPath(d));
  return out;
}
