import type { Deal } from './types';

/**
 * Listing order. Every sort has a stable secondary key (newer first, then higher id) so the same data
 * always gives the same order and pagination never shows a deal twice.
 *
 * - oblibene    (Oblíbené / popular): temperature plus the size of the saving, with time decay:
 *               score = (max(temp, 0) + dealScore) / (ageDays + 1)^1.5; expired deals drop out.
 * - nejzhavejsi (Nejžhavější / hottest): highest temperature among deals posted in the chosen period
 *               (default 7 days).
 * - trendy      (Trendy): net votes in the last 24 hours; ties by temperature.
 * - vse         (Vše / all): newest first.
 *
 * While the community is small (fewer than MIN_VOTES votes on a deal), "oblibene" falls back to the
 * editorial pick, which is labelled on the card ("Redakční výběr"), so nobody mistakes it for votes.
 */
export type SortKey = 'oblibene' | 'nejzhavejsi' | 'trendy' | 'vse';

export const SORTS: { key: SortKey; label: string; path: string; title: string; lead: string }[] = [
  { key: 'oblibene', label: 'Oblíbené', path: '/', title: 'Oblíbené akce', lead: 'Kombinace hlasů komunity, velikosti slevy a stáří nabídky.' },
  { key: 'nejzhavejsi', label: 'Nejžhavější', path: '/nejzhavejsi/', title: 'Nejžhavější akce', lead: 'Nejvyšší teplota za posledních 7 dní.' },
  { key: 'trendy', label: 'Trendy', path: '/trendy/', title: 'Akce v trendu', lead: 'Nejvíc nových hlasů za posledních 24 hodin.' },
  { key: 'vse', label: 'Vše', path: '/vse/', title: 'Všechny akce', lead: 'Od nejnovějších.' },
];

export const MIN_VOTES = 10;

const tieBreak = (a: Deal, b: Deal) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id;

/** How the deal's price was compared: a gap to other shops is the strongest evidence, a shop's own struck price the weakest. */
const KIND_WEIGHT = { next_offer: 1, last_check: 0.7, shop_list: 0.5 } as const;
/** Kč saved count up to this much (same as the import score): a 150 000 Kč screen must not bury what people buy. */
const SAVED_CAP_KC = 8000;

/**
 * Size of the saving in "degrees", so a big real discount can lead the page before anyone votes: percent × √(Kč saved) / 50.
 * LEGO at 3 999 instead of 8 495 Kč (−53 %, 4 496 Kč) ≈ 71°; a −15 % code on a 2 300 Kč item ≈ 5°. One hot vote = 4°.
 */
export function dealScore(d: Deal): number {
  const s = saving(d);
  if (!s || !d.comparison) return 0;
  // imported deals carry the import's score: the same saving, weighted by evidence, price history and demand
  if (d.quality != null) return d.quality / 50;
  return (KIND_WEIGHT[d.comparison.kind] ?? 0.5) * ((Math.min(s.ratio * 100, 70) * Math.sqrt(Math.min(s.difference / 100, SAVED_CAP_KC))) / 50);
}

export function popularScore(d: Deal, now: Date): number {
  let ageH = Math.max(0, (now.getTime() - new Date(d.createdAt).getTime()) / 3_600_000);
  // an imported deal the latest run confirmed again (price still this low) ages three times slower: this morning's
  // −50 % must not sink below every smaller deal found in the afternoon
  if (d.origin === 'import' && d.checkedAt && now.getTime() - new Date(d.checkedAt).getTime() < 30 * 3_600_000) ageH /= 3;
  const votes = d.votesUp + d.votesDown;
  const pick = votes < MIN_VOTES && d.editorsPick ? 50 : 0;
  // decay per day, not per hour: imports land in batches hours apart, and an hour-scale decay let whatever came last
  // (however small) bury the day's best discounts
  return (pick + Math.max(d.temperature, 0) + dealScore(d)) / Math.pow(ageH / 24 + 1, 1.5);
}

export function isLive(d: Deal, now: Date): boolean {
  if (d.status !== 'active') return false;
  return !d.expiresAt || new Date(d.expiresAt).getTime() > now.getTime();
}

export function sortDeals(deals: Deal[], key: SortKey, now: Date = new Date(), periodDays = 7): Deal[] {
  const list = [...deals];
  switch (key) {
    case 'oblibene':
      return diversify(
        list
          .filter((d) => isLive(d, now))
          .map((d) => ({ d, s: popularScore(d, now) }))
          .sort((a, b) => b.s - a.s || tieBreak(a.d, b.d)),
      );
    case 'nejzhavejsi': {
      const from = now.getTime() - periodDays * 86_400_000;
      return list
        .filter((d) => new Date(d.createdAt).getTime() >= from)
        .sort((a, b) => b.temperature - a.temperature || tieBreak(a, b));
    }
    case 'trendy':
      return list.filter((d) => isLive(d, now)).sort((a, b) => b.votes24h - a.votes24h || b.temperature - a.temperature || tieBreak(a, b));
    case 'vse':
    default:
      return list.sort(tieBreak);
  }
}

/**
 * Front-page mix: each further deal from a shop already placed counts ×SHOP_REPEAT, from a category ×CAT_REPEAT, so one
 * shop's or one category's batch (23. 12. 2026: 6 tyres from one shop, 10 of 20 tyres) cannot fill the page; the best
 * deal still leads. Greedy over the top DIVERSE_TOP positions, the rest keeps the score order.
 */
const SHOP_REPEAT = 0.5;
const CAT_REPEAT = 0.75;
const DIVERSE_TOP = 120;
export function diversify(ranked: { d: Deal; s: number }[]): Deal[] {
  const pool = ranked.slice(0, DIVERSE_TOP * 2);
  const out: Deal[] = [];
  const byShop = new Map<string, number>();
  const byCat = new Map<string, number>();
  while (pool.length && out.length < DIVERSE_TOP) {
    let best = 0, bestS = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const { d, s } = pool[i]!;
      const adj = s * SHOP_REPEAT ** (byShop.get(d.shop) ?? 0) * CAT_REPEAT ** (byCat.get(d.category) ?? 0);
      if (adj > bestS) { bestS = adj; best = i; }
    }
    const { d } = pool.splice(best, 1)[0]!;
    out.push(d);
    byShop.set(d.shop, (byShop.get(d.shop) ?? 0) + 1);
    byCat.set(d.category, (byCat.get(d.category) ?? 0) + 1);
  }
  const placed = new Set(out);
  for (const x of ranked) if (!placed.has(x.d)) out.push(x.d);
  return out;
}

/** Temperature from votes: each hot vote +1 °, cold −1 °, scaled like the reference (votes are weighted ×4 initially). */
export function temperatureOf(up: number, down: number): number {
  return (up - down) * 4;
}

export const PAGE_SIZE = 20;

export function paginate<T>(items: T[], page: number, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const p = Math.min(Math.max(1, page), pages);
  return { items: items.slice((p - 1) * size, p * size), page: p, pages };
}

/** Only compare like-for-like amounts. A missing delivery quote is never zero. */
export function saving(d: Deal) {
  const c = d.comparison;
  if (!c || d.price === null || (c.sameDelivery && d.shipping == null)) return null;
  const amount = d.price + (c.sameDelivery ? d.shipping! : 0);
  if (amount < 0 || amount >= c.price) return null;
  return { amount, difference: c.price - amount, ratio: (c.price - amount) / c.price };
}

export function priceOrder(deals: Deal[], by: 'difference' | 'ratio', now: Date) {
  const priority = { next_offer: 0, last_check: 1, shop_list: 2 };
  return deals.filter((d) => isLive(d, now)).map((d) => {
    const value = saving(d);
    return { d, group: value ? priority[d.comparison!.kind] : 3, score: value?.[by] ?? 0 };
  }).sort((a,b) => a.group - b.group || b.score - a.score || tieBreak(a.d,b.d)).map(({d}) => d);
}
