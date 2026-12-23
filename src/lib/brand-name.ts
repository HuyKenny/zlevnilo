// Brand names from the shops' feeds (`brand` / MANUFACTURER), shared by the import (scripts/import.ts stores the display name
// in deals.brand) and the build (src/lib/deals.ts turns it into the /znacka/<slug>/ key). Until 23. 12. 2026 the import kept a
// brand only when it was one of the 8 hand-picked BRANDS, so 1 259 of 1 277 live deals had none and only 3 brand pages existed.
import { slugify } from './format.ts';

/** Values feeds use for "no brand", generic or placeholder makers. Compared on the slug. */
const JUNK = new Set([
  'neuvedeno', 'neuveden', 'nezname', 'neznamy', 'ostatni', 'ostatni-vyrobci', 'nezarazeno', 'jine', 'jiny', 'bez-znacky', 'no-name',
  'noname', 'none', 'null', 'n-a', 'na', 'oem', 'generic', 'unbranded', 'unknown', 'other', 'others', 'various', 'vyrobce', 'dodavatel',
  'ano', 'ne', 'x', 'test',
]);

/** Display form of a feed brand, or null when it is no usable brand (empty, placeholder, the shop's own name, too long). */
export function cleanBrand(raw: string | null | undefined, shop?: { slug: string; name: string }): string | null {
  if (!raw) return null;
  let s = raw.replace(/[®™©]/g, '').replace(/\s+/g, ' ').trim().replace(/^[-–.,\s]+|[-–.,\s]+$/g, '');
  if (s.length < 2 || s.length > 32 || /^\d+$/.test(s) || /https?:|www\.|@/.test(s)) return null;
  const slug = slugify(s);
  if (!slug || slug.length < 2 || JUNK.has(slug)) return null;
  // the shop's own name as brand (own label or a lazy feed) would only duplicate the /obchod/ page
  if (shop && (slug === shop.slug || slug === slugify(shop.name) || slug === slugify(shop.name.replace(/\.(cz|sk|com|eu)$/i, '')))) return null;
  // "EMPORIO ARMANI" → "Emporio Armani"; short all-caps names (JBL, LG, MSI) stay as they are
  if (s === s.toUpperCase() && /[A-ZÁ-Ž]{5,}/.test(s.replace(/\s/g, ''))) s = s.toLowerCase().replace(/(^|[\s\-&])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  return s;
}

/** URL key of a brand name (also accepts the old stored slugs like "jbl"). */
export const brandSlug = (name: string) => slugify(name, 40);
