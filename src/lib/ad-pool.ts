// Build-time data of the partner banner slot (AdSlot.astro, /ads.json): which banners may run and what each is worth.
import fs from 'node:fs';
import path from 'node:path';
import { shopBySlug } from '@/data/catalog';
import { ALL_BANNERS, AD_VIEW_SAMPLE, type Banner } from '@/lib/ads';
import { AD_VALUE_K } from '@/lib/ads-config';

const read = <T>(file: string, empty: T): T => {
  const f = path.join(process.cwd(), 'src/data/generated', file);
  try { return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, 'utf8')) as T) : empty; } catch { return empty; }
};
/** [clicks, sampled views] per banner over 90 days (scripts/export-deals.mjs). */
const stats = read<Record<string, [number, number]>>('ad-stats.json', {});
/** [network Kč per click, our commissions in Kč, our sales] per banner (scripts/ad-value.ts). */
const values = read<Record<string, [number, number, number]>>('ad-value.json', {});
const hasValues = Object.keys(values).length > 0;

/**
 * Expected Kč per click: the network's figure for the shop, moved toward what the banner really earned us as its clicks
 * add up (AD_VALUE_K clicks weigh as much as the network figure). Null = the program has ended: the banner does not run.
 * Without the value file (local builds) every banner is worth the same.
 */
function valueOf(b: Banner, clicks: number): number | null {
  if (!hasValues) return 1;
  const v = values[b.id];
  if (!v || v[0] <= 0) return null;
  return Math.round(((v[0] * AD_VALUE_K + v[1]) / (AD_VALUE_K + clicks)) * 100) / 100;
}

/** One banner for the page script: [id, w, h, clicks, views, shop name, Kč per click, shop slug, shop category]. */
export type AdRow = [string, number, number, number, number, string, number, string, string];

const rows = new Map<string, AdRow>();
for (const b of ALL_BANNERS) {
  const [c, v] = stats[b.id] ?? [0, 0];
  const value = valueOf(b, c);
  const shop = shopBySlug(b.shop);
  if (value === null || !shop) continue;
  rows.set(b.id, [b.id, b.w, b.h, c, v * AD_VIEW_SAMPLE, shop.name, value, b.shop, shop.defaultCategory ?? '']);
}
export const RUNNING = ALL_BANNERS.filter((b) => rows.has(b.id));
export const adRow = (b: Banner) => rows.get(b.id)!;
