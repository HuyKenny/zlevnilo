import { CATEGORIES } from '../data/catalog.ts';
import { fold } from './format.ts';

export interface AlertCond { query: string; category: string | null; max_price: number | null; min_discount: number | null }
export interface DealForAlert { id: number; title: string; category: string; price: number | null; comp_price: number | null; slug: string }

const inCategory = (dealCat: string, want: string) => dealCat === want || CATEGORIES.find((c) => c.slug === dealCat)?.parent === want;

/** Every word of the query must appear in the folded title; optional category, price cap and minimum discount. */
export function alertMatches(a: AlertCond, d: DealForAlert): boolean {
  const title = fold(d.title);
  const words = fold(a.query).split(' ').filter(Boolean);
  if (!words.length || !words.every((w) => title.includes(w))) return false;
  if (a.category && !inCategory(d.category, a.category)) return false;
  if (a.max_price != null && (d.price == null || d.price > a.max_price)) return false;
  if (a.min_discount != null) {
    if (d.price == null || !d.comp_price || d.comp_price <= d.price) return false;
    if (Math.floor(((d.comp_price - d.price) / d.comp_price) * 100) < a.min_discount) return false;
  }
  return true;
}
