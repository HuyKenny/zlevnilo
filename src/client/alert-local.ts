// Alerts kept in this browser (no account needed) and the matcher shared by the alert page and the header badge.
// Same rule as the server (src/lib/alert-match.ts): every word in the folded title, optional category, price cap, discount.
export const LOCAL_KEY = 'zlevnilo:alerts:v1';
export const PENDING_KEY = 'zlevnilo:alerts-pending:v1';
export const SEEN_KEY = 'zlevnilo:alerts-seen';
const CHECK_KEY = 'zlevnilo:alerts-check';

export interface LocalAlert { id: number; query: string; category: string | null; maxPrice: number | null; minDiscount: number | null; createdAt: string }
/** /hlidani/data.json row: i id, t title, c [category, parent], p price in haléře, o discount %, h path, s shop, a created, k kind */
export interface DataDeal { i: number; t: string; c: string[]; p: number | null; o: number | null; h: string; s: string; a: string; k: string }

export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export function matches(a: Pick<LocalAlert, 'query' | 'category' | 'maxPrice' | 'minDiscount'>, d: DataDeal): boolean {
  const title = fold(d.t);
  const words = fold(a.query).split(' ').filter(Boolean);
  if (!words.length || !words.every((w) => title.includes(w))) return false;
  if (a.category && !d.c.includes(a.category)) return false;
  if (a.maxPrice != null && (d.p == null || d.p > a.maxPrice * 100)) return false;
  if (a.minDiscount != null && (d.o == null || d.o < a.minDiscount)) return false;
  return true;
}

export function readLocal(): LocalAlert[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((a) => typeof a?.query === 'string' && a.query.length <= 60).slice(0, 30) : [];
  } catch {
    return [];
  }
}

export function markSeen() {
  try { localStorage.setItem(SEEN_KEY, new Date().toISOString().slice(0, 19)); } catch { /* storage off */ }
}
export function lastSeen(): string {
  try { return localStorage.getItem(SEEN_KEY) ?? ''; } catch { return ''; }
}

/**
 * Header badge: deals newer than the last visit of /hlidani/ that match a browser alert.
 * Fetches the small static deal list at most once an hour (it changes once a night).
 */
export async function newMatchCount(): Promise<number> {
  const alerts = readLocal();
  if (!alerts.length) return 0;
  let cached: { at: number; n: number; seen: string } | null = null;
  try { cached = JSON.parse(sessionStorage.getItem(CHECK_KEY) ?? 'null'); } catch { /* no cache */ }
  const seen = lastSeen();
  if (cached && cached.seen === seen && Date.now() - cached.at < 3_600_000) return cached.n;
  const r = await fetch('/hlidani/data.json');
  if (!r.ok) return 0;
  const { deals } = (await r.json()) as { deals: DataDeal[] };
  const since = (a: LocalAlert) => (seen > a.createdAt ? seen : a.createdAt);
  const n = deals.filter((d) => alerts.some((a) => d.a > since(a) && matches(a, d))).length;
  try { sessionStorage.setItem(CHECK_KEY, JSON.stringify({ at: Date.now(), n, seen })); } catch { /* no cache */ }
  return n;
}
