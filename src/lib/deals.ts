import fs from 'node:fs';
import path from 'node:path';
import type { Comment, Deal, Discussion } from './types';
import { slugify } from './format';
import { temperatureOf } from './ranking';
import { BRANDS, SHOPS } from '@/data/catalog';
import { brandSlug } from './brand-name';

/**
 * Build-time data source.
 * - Production: src/data/generated/deals.json, exported from D1 by scripts/export-deals.mjs (approved deals only).
 * - Local: the sample set in src/data/sample/deals.json (prices and votes invented, flagged `sample`).
 * A production build (ZL_ENV=production) refuses sample data, so test deals can never go live.
 */
const ROOT = process.cwd();
const GENERATED = path.join(ROOT, 'src/data/generated/deals.json');
const SAMPLE = path.join(ROOT, 'src/data/sample/deals.json');

interface RawDeal extends Omit<Deal, 'slug' | 'createdAt' | 'temperature' | 'image' | 'comparison' | 'expiresAt'> {
  slug?: string;
  ageMin?: number;
  createdAt?: string;
  expiresInMin?: number;
  expiresAt?: string | null;
  image?: string | null;
  comparison?: (Omit<NonNullable<Deal['comparison']>, 'checkedAt'> & { ageMin?: number; checkedAt?: string }) | null;
}
interface RawFile {
  /** Exported from a LOCAL D1 (dev data): treated like sample data, never indexable. */
  _local?: boolean;
  deals: RawDeal[];
  comments?: (Omit<Comment, 'createdAt'> & { ageMin?: number; createdAt?: string })[];
  discussions?: (Omit<Discussion, 'createdAt' | 'slug'> & { ageMin?: number; createdAt?: string })[];
}

export const BUILD_NOW = new Date(process.env.ZL_NOW ?? Date.now());
const ago = (min: number) => new Date(BUILD_NOW.getTime() - min * 60_000).toISOString();
const ahead = (min: number) => new Date(BUILD_NOW.getTime() + min * 60_000).toISOString();

function load(): { file: RawFile; sample: boolean } {
  const prod = process.env.ZL_ENV === 'production';
  if (fs.existsSync(GENERATED) && process.env.ZL_DATA !== 'sample') {
    const f = JSON.parse(fs.readFileSync(GENERATED, 'utf8')) as RawFile;
    if (prod && f._local) throw new Error('src/data/generated/deals.json comes from a local D1; export from production first.');
    return { file: f, sample: !!f._local };
  }
  if (prod) throw new Error('Production build needs src/data/generated/deals.json; sample data is local-only.');
  return { file: JSON.parse(fs.readFileSync(SAMPLE, 'utf8')), sample: true };
}

const { file, sample: IS_SAMPLE } = load();
export const USING_SAMPLE = IS_SAMPLE;

export function imageSrc(key: string | null | undefined, size: 200 | 400): string | null {
  if (!key) return null;
  if (key.startsWith('/img/p/')) return `${key}-${size}.webp`; // product photos copied by scripts/images.mjs
  if (key.startsWith('/')) return key;
  if (key.startsWith('https://')) return null; // never hotlink a shop's full-size photo
  return `/img/${IS_SAMPLE ? 'sample' : 'p'}/${key}-${size}.webp`;
}

export const ALL_DEALS: Deal[] = file.deals.map((r) => {
  const createdAt = r.createdAt ?? ago(r.ageMin ?? 0);
  const comparison = r.comparison
    ? { ...r.comparison, checkedAt: r.comparison.checkedAt ?? ago(r.comparison.ageMin ?? 0) }
    : null;
  if (comparison) delete (comparison as { ageMin?: number }).ageMin;
  // deals.brand holds the feed's brand name (older rows: a slug such as "jbl"); pages use the slug, cards and texts the name
  const bslug = r.brand ? brandSlug(r.brand) : '';
  return {
    ...r,
    brand: bslug || undefined,
    brandName: bslug ? (BRANDS.find((b) => b.slug === bslug)?.name ?? r.brand) : undefined,
    slug: r.slug && /^[a-z0-9-]+$/.test(r.slug) ? r.slug : slugify(r.title),
    createdAt,
    expiresAt: r.expiresAt ?? (r.expiresInMin ? ahead(r.expiresInMin) : null),
    comparison,
    temperature: temperatureOf(r.votesUp, r.votesDown),
    image: r.image ?? null,
    checkedAt: r.checkedAt ?? comparison?.checkedAt ?? null,
    sample: IS_SAMPLE || undefined,
  } as Deal;
});

/**
 * Erotic goods (Kenny 21. 12. 2026): only in the hidden 18+ category /kategorie/erotika/ and on their own deal and shop pages,
 * behind an age check and noindex. DEALS (everything else on the site reads it) never contains them.
 */
export const ADULT_CATEGORY = 'erotika';
const ADULT_SHOPS = new Set(SHOPS.filter((s) => s.adult).map((s) => s.slug));
export const isAdultShop = (slug: string) => ADULT_SHOPS.has(slug);
export const isAdult = (d: Pick<Deal, 'category' | 'shop'>) => d.category === ADULT_CATEGORY || ADULT_SHOPS.has(d.shop);
export const DEALS: Deal[] = ALL_DEALS.filter((d) => !isAdult(d));
export const ADULT_DEALS: Deal[] = ALL_DEALS.filter(isAdult);

export const COMMENTS: Comment[] = (file.comments ?? []).map((c) => ({ ...c, createdAt: c.createdAt ?? ago(c.ageMin ?? 0) }) as Comment);
export const DISCUSSIONS: Discussion[] = (file.discussions ?? []).map(
  (d) => ({ ...d, slug: slugify(d.title), createdAt: d.createdAt ?? ago(d.ageMin ?? 0) }) as Discussion,
);

export const dealPath = (d: Pick<Deal, 'slug' | 'id'>) => `/akce/${d.slug}-${d.id}/`;
/** Coupons and shop promotions from the affiliate networks: listed under /kupony/ and on shop pages, not in the deal feed. */
export const isNetworkCoupon = (d: Pick<Deal, 'kind' | 'origin'>) => d.kind === 'coupon' && d.origin === 'import';
/** Everything that belongs to the main feeds (home, sorts, categories, brands, sidebar, related deals). */
export const FEED = DEALS.filter((d) => !isNetworkCoupon(d));
export const dealById = (id: number) => ALL_DEALS.find((d) => d.id === id);
