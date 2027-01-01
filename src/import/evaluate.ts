import { effectivePrice, type Offer } from './parse.ts';
import { SHOPS } from '../data/catalog.ts';
import { foldHist, lowWindow, type Hist, type SnapEntry } from './history.ts';

// Storefront check, 2026-12-21. Ignore only unchanged legacy listings that
// were missing, unavailable or priced differently. Fresh data remains eligible.
const stale4kids = new Map<string, number>([
  ['8591945100068', 103900],
  ['8595582246103', 119900],
  ['8412497039418', 29900],
  ['5710409101103', 261900],
  ['4005556226726', 69900],
  ['8591945100099', 49900],
  ['4005556236459', 42900],
  ['5050293863184', 29900],
]);

export function isStaleListing(o: Offer): boolean {
  return o.shop === '4kids' && o.ean !== null && stale4kids.get(o.ean) === effectivePrice(o)
    && !!o.image?.startsWith('https://img.4kids.cz/Images/');
}

/** Short-dated, second-quality, opened or used goods ("iPhone 15 (Kategorie C)" was compared with new ones): their price says nothing about the regular product. */
export const NOT_COMPARABLE = /po expiraci|datum spot[řr]eby|minimáln[íi] trvanlivost|\bII\.?\s*jakost|druhá jakost|rozbalen|poškozen|bazarov|vystaven[éý] kus|vystaven[áéý] na prodejn|\((?:kategorie|stav|t[řr][íi]da|grade)\s+[a-d][+-]?\)|repasovan|renovovan|refurbish|použit(?:ý|á|é)(?!\p{L})|zánovn|second[\s-]?hand/iu;
/** Adult products stay off a general deals site, whichever shop sells them. */
export const ADULT = /vibrátor|dildo|erotick|lubrika[čc]n|análn|penisov|masturbát|sexuáln[íi] pomůc/iu;
/** Erotic shops (catalog `adult`): their goods go only to the hidden 18+ category, so the adult filter does not apply. */
export const ADULT_SHOPS = new Set(SHOPS.filter((s) => s.adult).map((s) => s.slug));
export const comparable = (o: Offer) => !NOT_COMPARABLE.test(o.title) && (ADULT_SHOPS.has(o.shop) || !ADULT.test(o.title));

export const THRESHOLDS = {
  nextOfferPct: 15, // cheapest offer at least 15 % below the next cheapest comparable offer
  lastCheckPct: 20, // or at least 20 % below the same shop's price at our previous check
  minShops: 3, // next-offer comparison only when at least 3 tracked shops carry the same EAN
  maxPlausiblePct: 70, // bigger gaps are usually a different pack/variant or a feed error → skip
  shopListPct: 30, // the shop's own struck price counts only from 30 % off…
  minPrice: 20000, // every imported deal: item from 200 Kč (cheap trinkets are not worth a front-page slot)
  maxListShare: 0.4, // …and only in shops where at most 40 % of the range is "on sale" (otherwise the struck price means nothing)
  histDays: 7, // from a week of our own daily prices, "drop" means below the typical price, not below yesterday's
  listVerifyDays: 14, // from two weeks of history, a struck price counts only when the price really was higher lately…
  listVerifyPct: 10, // …at least 10 % below the typical price
  lowestDays: 14, // "lowest price in N days" from two weeks of history
};

export type Snapshot = Record<string, SnapEntry>;
export const snapKey = (o: Pick<Offer, 'shop' | 'offerId'>) => `${o.shop}:${o.offerId}`;

export interface Candidate {
  offer: Offer;
  /** Total the customer pays (item after coupon + cheapest known delivery). */
  total: number;
  reason: 'next_offer' | 'last_check' | 'shop_list';
  compPrice: number; // haléře, compared the same way as `total`
  pct: number; // whole percent below compPrice
  shopsCompared?: number;
  nextShop?: string;
  sameDelivery: boolean;
  shopList: number | null; // the shop's own struck price, shown only as extra info
  /** last_check against the typical price: over how many days of our own prices. */
  compDays?: number;
  /** Today's price is the lowest of the last `lowDays` days (our daily checks of this shop), when ≥ lowestDays. */
  lowDays?: number;
  /** Ranking score (see scoreOf); also stored with the deal and used on the front page. */
  score: number;
  /** The parts of the score, for the run report. */
  why: { trust: number; low: number; demand: number; brand: number };
}

/** Popularity hints from the whole range (scripts/import.ts counts them over all feeds before filtering). */
export interface Demand {
  /** In how many shops the EAN is sold. */
  eanShops?: (ean: string) => number;
  /** In how many shops the brand is sold (known brands people look for). */
  brandShops?: (brand: string) => number;
}

/** Brand as a key: no case, diacritics or legal form. */
export const brandKey = (b: string | null | undefined) =>
  (b ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\b(s\.?r\.?o|a\.?s|gmbh|inc|ltd)\.?$/u, '').replace(/[^a-z0-9]+/g, ' ').trim();
const NO_BRAND = new Set(['', 'ostatni', 'neuvedeno', 'nezname', 'no brand', 'noname', 'generic', 'ostatni znacky', 'ruzne', 'other']);

/**
 * How good a deal is, for ranking (never for qualifying: the rules above decide that).
 *   saving    percent × √(Kč saved, counted up to 8 000 Kč): a 15 % drop on a 9 000 Kč TV beats 60 % off a 250 Kč
 *             trinket, but a 150 000 Kč professional screen does not bury everything people actually buy
 *   trust     how strong the evidence is: other shops' prices 1, our own price history 0.95, a one-day drop 0.7,
 *             a struck price our history confirms 0.8, a struck price we cannot check 0.5
 *   low       lowest price in 30+ days ×1.25 (14+ days ×1.1); it was cheaper within the last weeks ×0.75
 *   demand    sold by many shops = a product people want: 1 + 0.12·log2(1 + shops)
 *   brand     a brand sold in 5+ shops ×1.1, in 15+ shops ×1.2 (many feeds leave the brand out, so the counts run low) (no brand in the feed: the title's first word, if it is one)
 * Commission plays no part.
 */
export function scoreOf(c: Omit<Candidate, 'score' | 'why'>, wasCheaper: boolean, d: Demand): Pick<Candidate, 'score' | 'why'> {
  const saved = Math.min(8000, Math.max(0, (c.compPrice - c.total) / 100));
  const trust =
    c.reason === 'next_offer' ? 1 : c.reason === 'last_check' ? (c.compDays ? 0.95 : 0.7) : c.compDays ? 0.8 : 0.5;
  const low = c.lowDays && c.lowDays >= 30 ? 1.25 : c.lowDays ? 1.1 : wasCheaper ? 0.75 : 1;
  const n = c.offer.ean ? (d.eanShops?.(c.offer.ean) ?? c.shopsCompared ?? 1) : 0;
  const demand = 1 + 0.12 * Math.log2(1 + n);
  let bk = brandKey(c.offer.brand);
  if (NO_BRAND.has(bk)) bk = brandKey(c.offer.title.split(/\s+/)[0]);
  const b = !NO_BRAND.has(bk) && bk.length > 1 && d.brandShops ? d.brandShops(bk) : 0;
  const brand = b >= 15 ? 1.2 : b >= 5 ? 1.1 : 1;
  const why = { trust, low, demand: Math.round(demand * 100) / 100, brand };
  return { score: Math.round(Math.min(c.pct, 70) * Math.sqrt(saved) * trust * low * demand * brand), why };
}

const total = (o: Offer) => effectivePrice(o) + (o.shipping ?? 0);
const pctBelow = (now: number, ref: number) => Math.floor(((ref - now) / ref) * 100);

/**
 * Finds import candidates. Commission is not an input here on purpose: affiliate status never affects
 * which deals are found or how they rank.
 */
export function evaluate(
  offers: Offer[],
  prev: Snapshot,
  t = THRESHOLDS,
  ignoreListPrice: ReadonlySet<string> = new Set(),
  /** Share of struck prices per shop when `offers` is only a pre-filtered part of the range (see scripts/import.ts). */
  shareOverride?: ReadonlyMap<string, number>,
  /**
   * Network coupon codes (src/import/coupon-rules.ts). They count fully in the comparison between shops (everyone's price
   * after their code). A drop since the last check or the shop's own struck price must qualify without the code; the code
   * then only lowers the price shown, so one "everything −25 %" code never turns a whole shop into deals.
   */
  codeFor: (o: Offer) => Offer['coupon'] = () => null,
  /** Run time (history is folded up to this day) and popularity hints for the ranking. */
  ctx: { now?: string } & Demand = {},
): Candidate[] {
  const nowIso = ctx.now ?? new Date().toISOString();
  type Draft = Omit<Candidate, 'score' | 'why'>;
  const usable = offers.filter((o) => o.inStock && o.isNew && o.price > 0 && comparable(o));
  const worth = (o: Offer) => effectivePrice(o) >= t.minPrice;
  const out = new Map<string, Draft>();
  const histOf = (o: Offer): Hist | undefined => foldHist(prev[snapKey(o)], nowIso, effectivePrice(o));
  const withCode = (o: Offer): Offer => {
    if (o.coupon) return o;
    const c = codeFor(o);
    return c ? { ...o, coupon: c } : o;
  };

  // 1) next offer: same EAN, cheapest offer per shop, ≥ minShops shops
  const byEan = new Map<string, Offer[]>();
  for (const raw of usable) if (raw.ean) byEan.set(raw.ean, [...(byEan.get(raw.ean) ?? []), withCode(raw)]);
  for (const group of byEan.values()) {
    // Rank every shop on the same basis. Never silently add delivery to just one side.
    const includeShipping = group.every(o => o.shipping != null);
    const comparable = includeShipping ? total : effectivePrice;
    const perShop = new Map<string, Offer>();
    for (const o of group) {
      const cur = perShop.get(o.shop);
      if (!cur || comparable(o) < comparable(cur)) perShop.set(o.shop, o);
    }
    if (perShop.size < t.minShops) continue;
    const ranked = [...perShop.values()].sort((a, b) => comparable(a) - comparable(b) || a.shop.localeCompare(b.shop));
    const [best, next] = ranked as [Offer, Offer];
    const pct = pctBelow(comparable(best), comparable(next));
    if (pct >= t.nextOfferPct && pct <= t.maxPlausiblePct && worth(best)) {
      out.set(snapKey(best), {
        offer: best,
        total: comparable(best),
        reason: 'next_offer',
        compPrice: comparable(next),
        pct,
        shopsCompared: perShop.size,
        nextShop: next.shop,
        sameDelivery: includeShipping,
        shopList: best.listPrice,
      });
    }
  }

  // 2) a drop at the same shop: below the typical price of our own daily history once we have a week of it, before that
  //    below the price at the last check (item price, + delivery when known both times)
  //    One wrong day in a feed lifts the average for weeks (1. 1. 2027: a tyre for 6 693 Kč, "usually 20 567 Kč"), so a big
  //    drop needs a witness: no other shop sells the same EAN for about this price, and either we never saw it this cheap
  //    before or the shop itself states a regular price near our average.
  const spike = (o: Offer, h: Hist, pct: number) => {
    const price = effectivePrice(o);
    if (pct >= 40 && o.ean && (byEan.get(o.ean) ?? []).some((x) => x.shop !== o.shop && effectivePrice(x) <= price * 1.25)) return true;
    const low = h.lo2 ? Math.min(h.lo1, h.lo2) : h.lo1;
    return pct >= 50 && low <= price * 1.05 && !(o.listPrice !== null && o.listPrice >= h.typ * 0.8);
  };
  for (const o of usable) {
    const p = prev[snapKey(o)];
    if (!p || out.has(snapKey(o)) || !worth(o)) continue;
    const h = histOf(o);
    if (h && h.days >= t.histDays) {
      const pct = pctBelow(effectivePrice(o), h.typ);
      if (pct >= t.lastCheckPct && pct <= t.maxPlausiblePct && !spike(o, h, pct)) {
        const c = withCode(o);
        out.set(snapKey(o), { offer: c, total: effectivePrice(c), reason: 'last_check', compPrice: h.typ, pct: pctBelow(effectivePrice(c), h.typ), sameDelivery: false, shopList: o.listPrice, compDays: h.days });
      }
      continue;
    }
    const both = o.shipping != null && p.shipping != null;
    const nowT = effectivePrice(o) + (both ? o.shipping! : 0);
    const refT = p.price + (both ? p.shipping! : 0);
    const pct = pctBelow(nowT, refT);
    if (pct >= t.lastCheckPct && pct <= t.maxPlausiblePct) {
      const c = withCode(o);
      const cT = effectivePrice(c) + (both ? o.shipping! : 0);
      out.set(snapKey(o), { offer: c, total: cT, reason: 'last_check', compPrice: refT, pct: pctBelow(cT, refT), sameDelivery: both, shopList: o.listPrice });
    }
  }

  // 3) the shop's own discount, only where the shop's "regular" prices are meaningful (see listShare)
  const share = shareOverride ?? listShare(usable);
  for (const o of usable) {
    if (out.has(snapKey(o)) || o.listPrice === null || ignoreListPrice.has(o.shop) || (share.get(o.shop) ?? 1) > t.maxListShare) continue;
    if (!worth(o)) continue;
    const pct = pctBelow(effectivePrice(o), o.listPrice);
    if (pct >= t.shopListPct && pct <= t.maxPlausiblePct) {
      // a struck price is a claim; with two weeks of our own prices it must hold: the product really was dearer lately
      // (a "−40 %" that has been the price for weeks is no deal)
      const h = histOf(o);
      const verified = !!h && h.days >= t.listVerifyDays;
      if (verified && pctBelow(effectivePrice(o), h.typ) < t.listVerifyPct) continue;
      const c = withCode(o);
      out.set(snapKey(o), { offer: c, total: effectivePrice(c), reason: 'shop_list', compPrice: o.listPrice, pct: pctBelow(effectivePrice(c), o.listPrice), sameDelivery: false, shopList: o.listPrice, ...(verified ? { compDays: h.days } : {}) });
    }
  }
  // lowest price of the history (item price, the history keeps no delivery) and a unified score for the ranking
  const ranked: Candidate[] = [];
  for (const c of out.values()) {
    const w = lowWindow(histOf(c.offer), nowIso);
    const price = effectivePrice(c.offer);
    const lowest = !!w && w.days >= t.lowestDays && price <= w.low;
    const wasCheaper = !!w && w.days >= t.lowestDays && price > w.low * 1.03;
    const d: Draft = lowest ? { ...c, lowDays: w.days } : c;
    ranked.push({ ...d, ...scoreOf(d, wasCheaper, ctx) });
  }
  return ranked.sort((a, b) => b.score - a.score || a.offer.shop.localeCompare(b.offer.shop) || a.offer.offerId.localeCompare(b.offer.offerId));
}

/** Share of each shop's offers that carry a struck "regular" price. */
export function listShare(offers: Offer[]): Map<string, number> {
  const n = new Map<string, [number, number]>();
  for (const o of offers) {
    const c = n.get(o.shop) ?? [0, 0];
    c[0] += o.listPrice !== null ? 1 : 0;
    c[1] += 1;
    n.set(o.shop, c);
  }
  return new Map([...n].map(([k, [a, b]]) => [k, a / b]));
}

/**
 * Caps how many candidates one run imports: the most trustworthy kinds first (next offer, last check, shop list),
 * then the biggest discount; at most `perShop` per shop and `total` overall, so one clearance sale cannot flood the site.
 */
export function capCandidates(
  c: Candidate[],
  perShop: number,
  totalMax: number,
  prefer: ReadonlySet<string> = new Set(),
  /** Optional variety cap: at most `perGroup` deals per group (category), so the page is not twenty TVs. */
  groupOf?: (o: Offer) => string,
  perGroup = Infinity,
): Candidate[] {
  const used = new Map<string, number>();
  const usedG = new Map<string, number>();
  const out: Candidate[] = [];
  for (const x of representatives(c, prefer)) {
    if (out.length >= totalMax) break;
    const n = used.get(x.offer.shop) ?? 0;
    if (n >= perShop) continue;
    const g = groupOf?.(x.offer);
    if (g !== undefined && (usedG.get(g) ?? 0) >= perGroup) continue;
    used.set(x.offer.shop, n + 1);
    if (g !== undefined) usedG.set(g, (usedG.get(g) ?? 0) + 1);
    out.push(x);
  }
  return out;
}

const groupKey = (o: Offer) => `${o.shop}|${variantKey(o.title)}`;

/**
 * One candidate per shop and product model: colour/size variants (each with its own EAN) become one deal. The variant
 * already live on the site wins (`prefer` = its shop:offerId), so deal URLs stay stable; otherwise the best-ranked one.
 * Order follows the input ranking.
 */
export function representatives(c: Candidate[], prefer: ReadonlySet<string> = new Set()): Candidate[] {
  const pick = new Map<string, Candidate>();
  for (const x of c) {
    const g = groupKey(x.offer);
    const cur = pick.get(g);
    if (!cur || (!prefer.has(snapKey(cur.offer)) && prefer.has(snapKey(x.offer)))) pick.set(g, x);
  }
  const chosen = new Set(pick.values());
  return c.filter((x) => chosen.has(x));
}

/** Today's prices with each offer's history carried on (see history.ts). */
export function nextSnapshot(offers: Offer[], seenAt: string, prev: Snapshot = {}): Snapshot {
  const s: Snapshot = {};
  for (const o of offers) s[snapKey(o)] = snapEntry(o, seenAt, prev);
  return s;
}

export function snapEntry(o: Offer, seenAt: string, prev: Snapshot): SnapEntry {
  const h = foldHist(prev[snapKey(o)], seenAt, effectivePrice(o));
  return h ? { price: effectivePrice(o), shipping: o.shipping, seenAt, h } : { price: effectivePrice(o), shipping: o.shipping, seenAt };
}

/** Title without diacritics, case and a trailing variant code ("HX9813/91" → "hx9813", "… – 42, černá" stays distinct by size). */
export function variantKey(title: string): string {
  return title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[,\s]*\b(barva|velikost|varianta|veľkosť|size|color)\s*:.*$/u, '') // "… Barva: Modrá, Velikost: S"
    .replace(/[,\s]+(velikost|vel\.|veľkosť|size)\s+[0-9a-z.,/ ]{1,14}$/u, '') // "…, bílá, velikost 43 1/3"
    .replace(/\s+barva\s+\p{L}+\s+[a-z0-9]{6,}$/u, '') // "JBL Tune 680NC barva Blue JBLT680NCBLU"
    .replace(/(\s+(xxs|xs|s|m|l|xl|xxl|xxxl|[2-5]xl|us [a-z0-9]+|eu \d+|(?:3[4-9]|4[0-9])(?:[.,]5| [12]\/3)?))+\s*$/u, '') // trailing size
    .replace(/([a-z]*\d+[a-z0-9]*)[/-]\d{2,3}\s*$/u, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
