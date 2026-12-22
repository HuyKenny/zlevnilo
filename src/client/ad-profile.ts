// In-browser interest profile for the partner banner slot (retargeting without any third party): which shops and
// categories the visitor looked at or went to, how often each banner was shown to them and whether they clicked it.
// Kept only in this browser's localStorage, never sent anywhere, and only after the visitor said yes
// to "Reklama" in the cookie bar (components/Consent.astro); saying no deletes it.
import { AD_PROFILE_KEY } from '../lib/ads-config';
import { readConsent } from './consent-state';

type Score = [weight: number, day: number];
export interface Profile {
  s: Record<string, Score>; // shops
  c: Record<string, Score>; // categories
  seen: Record<string, [count: number, day: number]>; // banner impressions today
  clk: Record<string, number>; // banner → day of the last click
}

/** An interest halves in two weeks: last month's browsing barely counts, this week's does. */
const HALF_LIFE = 14;
const KEEP = 40;
export const today = (now = Date.now()) => Math.floor(now / 86_400_000);
const decayed = ([w, d]: Score, t: number) => w * 0.5 ** ((t - d) / HALF_LIFE);
export const emptyProfile = (): Profile => ({ s: {}, c: {}, seen: {}, clk: {} });

export function hasConsent(): boolean {
  const c = readConsent();
  return !!c && c !== 'blocked' && c.ads === 1;
}

/** The profile when the visitor allowed it, else null (then nothing is read or written). */
export function loadProfile(): Profile | null {
  if (!hasConsent()) return null;
  try {
    const p = JSON.parse(localStorage.getItem(AD_PROFILE_KEY) ?? 'null') as Profile | null;
    return p && typeof p === 'object' && p.s && p.c ? { s: p.s, c: p.c, seen: p.seen ?? {}, clk: p.clk ?? {} } : emptyProfile();
  } catch { return emptyProfile(); }
}

export function saveProfile(p: Profile) {
  try { localStorage.setItem(AD_PROFILE_KEY, JSON.stringify(p)); } catch { /* storage full or off */ }
}

export function interest(p: Profile, kind: 's' | 'c', key: string | undefined, t: number): number {
  const v = key ? p[kind][key] : undefined;
  return v ? decayed(v, t) : 0;
}

/** Adds weight to a shop or category (a page view 1, going to the shop through a deal 3); keeps the strongest 40. */
export function bump(p: Profile, kind: 's' | 'c', key: string | undefined, w: number, t: number) {
  if (!key) return;
  p[kind][key] = [interest(p, kind, key, t) + w, t];
  const all = Object.entries(p[kind]);
  if (all.length > KEEP) {
    all.sort((a, b) => decayed(b[1], t) - decayed(a[1], t));
    p[kind] = Object.fromEntries(all.slice(0, KEEP));
  }
}

/** The visitor's strongest interests, for adding their banners to a page that has another context. */
export function topKeys(p: Profile, kind: 's' | 'c', t: number, min: number, n: number): string[] {
  return Object.keys(p[kind])
    .map((k) => [k, interest(p, kind, k, t)] as const)
    .filter(([, w]) => w >= min)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}

/**
 * How much more a banner is worth to this visitor: up to 2.5× for a shop they keep coming back to,
 * up to 1.75× for a category, both at most 3.25×.
 */
export function boost(p: Profile, shop: string, cat: string, t: number): number {
  return 1 + 1.5 * Math.min(1, interest(p, 's', shop, t) / 3) + 0.75 * Math.min(1, interest(p, 'c', cat, t) / 3);
}

/**
 * Frequency cap: the same banner again and again only annoys. The third showing in a day counts at 0.7, the fourth
 * at 0.49, …; a banner clicked in the last two days at half (they have been there; one reminder is enough).
 */
export function fatigue(p: Profile, id: string, t: number): number {
  const s = p.seen[id];
  const n = s && s[1] === t ? s[0] : 0;
  const clicked = p.clk[id] !== undefined && t - p.clk[id] <= 2;
  return (n < 2 ? 1 : 0.7 ** (n - 1)) * (clicked ? 0.5 : 1);
}

export function noteSeen(p: Profile, id: string, t: number) {
  const s = p.seen[id];
  p.seen[id] = [s && s[1] === t ? s[0] + 1 : 1, t];
  for (const [k, v] of Object.entries(p.seen)) if (v[1] !== t) delete p.seen[k];
}

export function noteClick(p: Profile, id: string, t: number) {
  p.clk[id] = t;
  for (const [k, d] of Object.entries(p.clk)) if (t - d > 7) delete p.clk[k];
}
