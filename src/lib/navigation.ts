import { CATEGORIES, SHOPS } from '@/data/catalog';
import { ALL_BRANDS } from './brands';
import { BUILD_NOW, DEALS, DISCUSSIONS } from './deals';
import { isLive } from './ranking';
import { MIN_COUPONS_FOR_INDEX } from './coupons';

const active = DEALS.filter(d => isLive(d, BUILD_NOW));
const categories = new Set(active.map(d => d.category));
const shops = new Set(active.map(d => d.shop));
const brands = new Set(active.map(d => d.brand));
const couponCount = new Map<string, number>();
for (const d of active) if (d.kind === 'coupon') couponCount.set(d.shop, (couponCount.get(d.shop) ?? 0) + 1);
const coupons = new Set(couponCount.keys());
for (const c of CATEGORIES) if (c.parent && categories.has(c.slug)) categories.add(c.parent);
export const availableCategories = CATEGORIES.filter(c => categories.has(c.slug));
export const availableShops = SHOPS.filter(s => shops.has(s.slug));
export const availableBrands = ALL_BRANDS.filter(b => brands.has(b.slug));
/** Menu: the six shops with the most live coupons. */
export const couponShops = SHOPS.filter(s => (couponCount.get(s.slug) ?? 0) >= MIN_COUPONS_FOR_INDEX).sort((a, b) => couponCount.get(b.slug)! - couponCount.get(a.slug)!).slice(0, 6);
export const hasCoupons = coupons.size > 0;
export const hasFree = active.some(d => d.kind === 'freebie' || d.price === 0);
export const hasDiscussion = DISCUSSIONS.length > 0;
