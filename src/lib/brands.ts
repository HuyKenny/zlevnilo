// Every brand the site knows at build time: the hand-picked BRANDS (src/data/catalog.ts) plus the brands of the deals
// (feed brand names, src/lib/brand-name.ts). Erotic deals do not add brands (their pages would leave the 18+ section).
import { BRANDS } from '@/data/catalog';
import { DEALS } from './deals';
import type { Brand } from './types';

const names = new Map<string, Map<string, number>>();
for (const d of DEALS) {
  if (!d.brand || !d.brandName) continue;
  const m = names.get(d.brand) ?? new Map<string, number>();
  m.set(d.brandName, (m.get(d.brandName) ?? 0) + 1);
  names.set(d.brand, m);
}
const derived: Brand[] = [...names].map(([slug, m]) => ({ slug, name: [...m].sort((a, b) => b[1] - a[1])[0]![0] }));

/** Hand-picked brands keep their spelling; the rest takes the most common spelling in the feeds. */
export const ALL_BRANDS: Brand[] = [...BRANDS, ...derived.filter((b) => !BRANDS.some((x) => x.slug === b.slug))]
  .sort((a, b) => a.name.localeCompare(b.name, 'cs'));
const bySlug = new Map(ALL_BRANDS.map((b) => [b.slug, b]));
export const brandInfo = (slug: string | undefined | null) => (slug ? bySlug.get(slug) : undefined);
