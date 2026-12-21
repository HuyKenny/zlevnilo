import { CATEGORIES, SHOPS, BRANDS } from '@/data/catalog';
import { BUILD_NOW, DEALS, DISCUSSIONS } from './deals';
import { isLive } from './ranking';

const active = DEALS.filter(d => isLive(d, BUILD_NOW));
const categories = new Set(active.map(d => d.category));
const shops = new Set(active.map(d => d.shop));
const brands = new Set(active.map(d => d.brand));
const coupons = new Set(active.filter(d => d.kind === 'coupon').map(d => d.shop));
for (const c of CATEGORIES) if (c.parent && categories.has(c.slug)) categories.add(c.parent);
export const availableCategories = CATEGORIES.filter(c => categories.has(c.slug));
export const availableShops = SHOPS.filter(s => shops.has(s.slug));
export const availableBrands = BRANDS.filter(b => brands.has(b.slug));
export const couponShops = SHOPS.filter(s => coupons.has(s.slug)).slice(0,6);
export const hasCoupons = coupons.size > 0;
export const hasFree = active.some(d => d.kind === 'freebie' || d.price === 0);
export const hasDiscussion = DISCUSSIONS.length > 0;
