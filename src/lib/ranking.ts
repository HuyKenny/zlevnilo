import type { Deal } from './types';

/**
 * Listing order. Every sort has a stable secondary key (newer first, then higher id) so the same data
 * always gives the same order and pagination never shows a deal twice.
 *
 * - oblibene    (Oblíbené / popular): temperature with time decay, Hacker-News style:
 *               score = max(temp, 0) / (ageHours + 2)^1.5; expired deals drop out.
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
  { key: 'oblibene', label: 'Oblíbené', path: '/', title: 'Oblíbené akce', lead: 'Kombinace hlasů komunity a stáří nabídky.' },
  { key: 'nejzhavejsi', label: 'Nejžhavější', path: '/nejzhavejsi/', title: 'Nejžhavější akce', lead: 'Nejvyšší teplota za posledních 7 dní.' },
  { key: 'trendy', label: 'Trendy', path: '/trendy/', title: 'Akce v trendu', lead: 'Nejvíc nových hlasů za posledních 24 hodin.' },
  { key: 'vse', label: 'Vše', path: '/vse/', title: 'Všechny akce', lead: 'Od nejnovějších.' },
];

export const MIN_VOTES = 10;

const tieBreak = (a: Deal, b: Deal) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id;

export function popularScore(d: Deal, now: Date): number {
  const ageH = Math.max(0, (now.getTime() - new Date(d.createdAt).getTime()) / 3_600_000);
  const votes = d.votesUp + d.votesDown;
  const base = votes < MIN_VOTES ? (d.editorsPick ? 50 : 0) + Math.max(d.temperature, 0) : Math.max(d.temperature, 0);
  return base / Math.pow(ageH + 2, 1.5);
}

export function isLive(d: Deal, now: Date): boolean {
  if (d.status !== 'active') return false;
  return !d.expiresAt || new Date(d.expiresAt).getTime() > now.getTime();
}

export function sortDeals(deals: Deal[], key: SortKey, now: Date = new Date(), periodDays = 7): Deal[] {
  const list = [...deals];
  switch (key) {
    case 'oblibene':
      return list
        .filter((d) => isLive(d, now))
        .map((d) => ({ d, s: popularScore(d, now) }))
        .sort((a, b) => b.s - a.s || tieBreak(a.d, b.d))
        .map((x) => x.d);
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
