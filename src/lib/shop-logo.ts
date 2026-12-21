import LOGOS from '@/data/shop-logos.json';
import type { Shop } from './types';

/**
 * Shop logos: public/img/shops/<slug>.webp (max 240×80), sizes in src/data/shop-logos.json.
 * Source: the kuponmat.cz store library (scripts/zlevnilo/shop-logos.py in the workspace), checked by eye.
 * Shops without a logo get a coloured initial instead.
 */
const SIZES = LOGOS as unknown as Record<string, [number, number]>;

export interface LogoBox { src: string; w: number; h: number }

/** The logo scaled to fit a box of maxW × maxH CSS pixels (the file itself is 2× for sharp screens). */
export function shopLogo(slug: string, maxW: number, maxH: number): LogoBox | null {
  const s = SIZES[slug];
  if (!s) return null;
  const [w, h] = s;
  const k = Math.min(maxW / w, maxH / h);
  return { src: `/img/shops/${slug}.webp`, w: Math.round(w * k), h: Math.round(h * k) };
}

const HUES = [152, 205, 262, 18, 330, 42, 188, 290];
/** A stable muted colour per shop for the initial. */
export function monoHue(shop: Pick<Shop, 'slug'>): number {
  let x = 0;
  for (const ch of shop.slug) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return HUES[x % HUES.length]!;
}
