/**
 * Price history of one offer, kept in the snapshot file (CI cache, never D1): a few numbers per offer instead of a
 * list of daily prices, so ~3 M offers still fit in memory.
 *
 * - typ:  typical price, a running average of the daily prices (plain average for the first 15 days, then an
 *         exponential one with a window of about two weeks). A drop below it is a real drop, not yesterday's bump.
 * - days: on how many days we saw the offer.
 * - lo1/lo2/blk: lowest price in the current 30-day block (lo1) and in the previous one (lo2, 0 = none);
 *         min(lo1, lo2) is the lowest price of at least the last 30 days once lo2 exists (EU Omnibus style).
 *
 * History covers the days before today: today's prices are folded in on the first run of the next day, so repeated
 * runs on one day never count twice.
 */
export interface Hist {
  typ: number;
  days: number;
  lo1: number;
  lo2: number;
  blk: number;
}

export interface SnapEntry {
  price: number;
  shipping: number | null;
  seenAt: string;
  h?: Hist;
}

const DAY = 86_400_000;
const BLOCK = 30;
/** Day number in Prague (CET; an hour off in summer does not matter for nightly runs). */
export const dayOf = (iso: string) => Math.floor((Date.parse(iso) + 3_600_000) / DAY);

/** More than five times up or down is a unit error of a feed, not a price move (1. 1. 2027: tyres were read a thousand times dearer). */
const sameScale = (a: number, b: number) => a < b * 5 && b < a * 5;

/**
 * History as of `nowIso`: the previous entry's last price folded in when it is from an earlier day.
 * With today's `price`, a past that is out of scale with it is dropped: it would pretend discounts for weeks.
 */
export function foldHist(prev: SnapEntry | undefined, nowIso: string, price?: number): Hist | undefined {
  if (prev && price !== undefined && price > 0) {
    if (prev.h && !sameScale(prev.h.typ, price)) return undefined;
    if (!sameScale(prev.price, price)) return prev.h;
  }
  if (!prev || !prev.seenAt) return prev?.h;
  const pd = dayOf(prev.seenAt);
  if (!(pd < dayOf(nowIso))) return prev.h;
  const p = prev.price;
  const b = Math.floor(pd / BLOCK);
  const h = prev.h;
  if (!h) return { typ: p, days: 1, lo1: p, lo2: 0, blk: b };
  const days = Math.min(h.days + 1, 9999);
  const alpha = Math.max(1 / days, 1 / 15);
  const typ = Math.round(h.typ + alpha * (p - h.typ));
  if (b === h.blk) return { typ, days, lo1: Math.min(h.lo1, p), lo2: h.lo2, blk: b };
  if (b === h.blk + 1) return { typ, days, lo1: p, lo2: h.lo1, blk: b };
  return { typ, days, lo1: p, lo2: 0, blk: b }; // a gap of more than a block: older lows say nothing any more
}

/** Lowest price of the history and how many days back that claim reaches (never more than we observed). */
export function lowWindow(h: Hist | undefined, nowIso: string): { low: number; days: number } | null {
  if (!h) return null;
  const today = dayOf(nowIso);
  const start = (h.lo2 ? h.blk - 1 : h.blk) * BLOCK;
  return { low: h.lo2 ? Math.min(h.lo1, h.lo2) : h.lo1, days: Math.min(h.days, Math.max(0, today - start)) };
}
