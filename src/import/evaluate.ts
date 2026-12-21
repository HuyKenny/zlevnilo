import { effectivePrice, type Offer } from './parse.ts';
import { SHOPS } from '../data/catalog.ts';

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

/** Short-dated, second-quality or opened goods: their price says nothing about the regular product. */
export const NOT_COMPARABLE = /po expiraci|datum spot[řr]eby|minimáln[íi] trvanlivost|\bII\.?\s*jakost|druhá jakost|rozbalen|poškozen|bazarov|vystaven[éý] kus/iu;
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
};

export type Snapshot = Record<string, { price: number; shipping: number | null; seenAt: string }>;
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
): Candidate[] {
  const usable = offers.filter((o) => o.inStock && o.isNew && o.price > 0 && comparable(o));
  const worth = (o: Offer) => effectivePrice(o) >= t.minPrice;
  const out = new Map<string, Candidate>();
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

  // 2) drop since the last check, same shop and offer, compared item price (+ delivery when known both times)
  for (const o of usable) {
    const p = prev[snapKey(o)];
    if (!p || out.has(snapKey(o)) || !worth(o)) continue;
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
      const c = withCode(o);
      out.set(snapKey(o), { offer: c, total: effectivePrice(c), reason: 'shop_list', compPrice: o.listPrice, pct: pctBelow(effectivePrice(c), o.listPrice), sameDelivery: false, shopList: o.listPrice });
    }
  }
  const rank = { next_offer: 0, last_check: 1, shop_list: 2 } as const;
  // within a kind: big percentage AND real money saved (a 15 % drop on a 9 000 Kč item beats 60 % off a 250 Kč one)
  const score = (c: Candidate) => c.pct * Math.sqrt((c.compPrice - c.total) / 100);
  return [...out.values()].sort(
    (a, b) =>
      rank[a.reason] - rank[b.reason] || score(b) - score(a) || a.offer.shop.localeCompare(b.offer.shop) || a.offer.offerId.localeCompare(b.offer.offerId),
  );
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
export function capCandidates(c: Candidate[], perShop: number, totalMax: number, prefer: ReadonlySet<string> = new Set()): Candidate[] {
  const used = new Map<string, number>();
  const out: Candidate[] = [];
  for (const x of representatives(c, prefer)) {
    if (out.length >= totalMax) break;
    const n = used.get(x.offer.shop) ?? 0;
    if (n >= perShop) continue;
    used.set(x.offer.shop, n + 1);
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

export function nextSnapshot(offers: Offer[], seenAt: string): Snapshot {
  const s: Snapshot = {};
  for (const o of offers) s[snapKey(o)] = { price: effectivePrice(o), shipping: o.shipping, seenAt };
  return s;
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
