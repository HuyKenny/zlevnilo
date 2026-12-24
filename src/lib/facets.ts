import { CATEGORIES, SHOPS } from '@/data/catalog';
import { ALL_BRANDS, brandInfo } from './brands';
import { ADULT_CATEGORY, ADULT_DEALS, BUILD_NOW, DEALS, USING_SAMPLE, isAdultShop, isNetworkCoupon } from './deals';
import { isLive, saving, sortDeals } from './ranking';
import { monthYear } from './coupons';
import { formatCzk, percentOff, plural } from './format';
import type { Deal } from './types';

export type FacetType = 'kategorie' | 'obchod' | 'znacka' | 'kupony' | 'zdarma';

/** A facet page is indexable only with enough live deals to be useful (thin pages stay noindex and out of the sitemap). */
export const MIN_LIVE_FOR_INDEX = 2;
export const MIN_LIVE_FOR_BRAND = 3;

const inCat = (d: Deal, slug: string) => d.category === slug || CATEGORIES.find((c) => c.slug === d.category)?.parent === slug;

/** The 18+ category and erotic shops' pages: their own deal list, age check, never indexed. */
export const facetAdult = (type: FacetType, slug = '') => (type === 'kategorie' && slug === ADULT_CATEGORY) || (type === 'obchod' && isAdultShop(slug));

// every page asks for the same few facets (menu, sidebar, links), and the deal data never changes during a build
const facetCache = new Map<string, Deal[]>();
export function facetDeals(type: FacetType, slug = ''): Deal[] {
  const key = `${type}/${slug}`;
  const hit = facetCache.get(key);
  if (hit) return hit;
  const out = computeFacetDeals(type, slug);
  facetCache.set(key, out);
  return out;
}

function computeFacetDeals(type: FacetType, slug: string): Deal[] {
  const match: Record<FacetType, (d: Deal) => boolean> = {
    kategorie: (d) => inCat(d, slug) && !isNetworkCoupon(d),
    obchod: (d) => d.shop === slug && !isNetworkCoupon(d), // network codes have their own page /kupony/<shop>/
    znacka: (d) => d.brand === slug && !isNetworkCoupon(d),
    kupony: (d) => d.kind === 'coupon',
    zdarma: (d) => d.kind === 'freebie' || d.price === 0,
  };
  const all = sortDeals((facetAdult(type, slug) ? ADULT_DEALS : DEALS).filter(match[type]), 'vse', BUILD_NOW);
  // live deals first (newest), ended ones after them so the page still answers "was there a deal?"
  return [...all.filter((d) => isLive(d, BUILD_NOW)), ...all.filter((d) => !isLive(d, BUILD_NOW))];
}

export function facetIndexable(type: FacetType, slug = ''): boolean {
  if (USING_SAMPLE || facetAdult(type, slug)) return false;
  // a brand that is also one of our shops (own label: Sparkys toys at sparkys.cz) would only duplicate /obchod/<slug>/
  if (type === 'znacka' && SHOPS.some((s) => s.slug === slug)) return false;
  // brand pages from feed brands: one or two products of a brand make a thin page, three is the bar
  return facetDeals(type, slug).filter((d) => isLive(d, BUILD_NOW)).length >= (type === 'znacka' ? MIN_LIVE_FOR_BRAND : MIN_LIVE_FOR_INDEX);
}

export interface FacetMeta { name: string; title: string; h1: string; lead: string; description: string; crumbs: { name: string; href?: string }[] }

type Count = { slug: string; name: string; n: number };
export interface FacetStats {
  live: number;
  /** Biggest and median discount among live deals with a comparison (same rounding as the card badge). */
  maxPct: number | null;
  medianPct: number | null;
  minPrice: number | null;
  freeShipping: number;
  shops: Count[];
  brands: Count[];
  cats: Count[];
  /** Live deal with the biggest percentage discount. */
  top: Deal | null;
}

const topCounts = (items: (Count | undefined)[]) => {
  const m = new Map<string, Count>();
  for (const it of items) if (it) m.set(it.slug, { ...it, n: (m.get(it.slug)?.n ?? 0) + 1 });
  return [...m.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'cs'));
};

/** Facts about a facet's live deals: they feed the title, the description and the text under the list. */
export function facetStats(type: FacetType, slug = ''): FacetStats {
  const live = facetDeals(type, slug).filter((d) => isLive(d, BUILD_NOW));
  const pcts: { d: Deal; pct: number }[] = [];
  for (const d of live) {
    const v = saving(d);
    const pct = v && d.comparison ? percentOff(v.amount, d.comparison.price) : null;
    if (pct !== null && pct >= 1 && pct <= 95) pcts.push({ d, pct });
  }
  pcts.sort((a, b) => b.pct - a.pct);
  const prices = live.map((d) => d.price).filter((p): p is number => p !== null && p > 0);
  return {
    live: live.length,
    maxPct: pcts[0]?.pct ?? null,
    medianPct: pcts.length ? pcts[Math.floor(pcts.length / 2)]!.pct : null,
    minPrice: prices.length ? Math.min(...prices) : null,
    freeShipping: live.filter((d) => d.shipping === 0).length,
    shops: topCounts(live.map((d) => { const s = SHOPS.find((x) => x.slug === d.shop); return s && { slug: s.slug, name: s.name, n: 1 }; })),
    brands: topCounts(live.map((d) => { const b = brandInfo(d.brand); return b && { slug: b.slug, name: b.name, n: 1 }; })),
    cats: topCounts(live.map((d) => { const c = CATEGORIES.find((x) => x.slug === d.category); return c && { slug: c.slug, name: c.name, n: 1 }; })),
    top: pcts[0]?.d ?? null,
  };
}

const AKCE: [string, string, string] = ['akce', 'akce', 'akcí'];
const upTo = (st: FacetStats) => (st.maxPct !== null && st.maxPct >= 5 ? `slevy až −${st.maxPct} %` : 'aktuální slevy');

// Shoppers search "<goods> výprodej" (LEGO výprodej 1 000/month, komody 1 400) far more than "<goods> v akci"
// (Marketing Miner, 24. 12. 2026): the title leads with that phrase and keeps "akce" and the discount when they fit.
const fitTitle = (name: string, st: FacetStats, month: string) => {
  const up = upTo(st);
  return [`${name} výprodej a akce – ${up} (${month})`, `${name} výprodej a akce – ${up}`, `${name} výprodej – ${up}`, `${name} výprodej a akce`].find((t) => t.length <= 60) ?? `${name} výprodej`;
};

export function facetMeta(type: FacetType, slug = ''): FacetMeta | null {
  const month = monthYear();
  if (type === 'kategorie') {
    const c = CATEGORIES.find((x) => x.slug === slug);
    if (!c) return null;
    const parent = c.parent ? CATEGORIES.find((x) => x.slug === c.parent) : undefined;
    const st = facetStats(type, slug);
    return {
      name: c.name,
      title: fitTitle(c.name, st, month),
      h1: `${c.name}: výprodej a akce`,
      lead: `Slevy v kategorii ${c.name.toLowerCase()}, od komunity a ze sledovaných obchodů. Ceny porovnáváme se stejným zbožím v dalších obchodech.`,
      description: st.live
        ? `${st.live} ${plural(st.live, AKCE)} v kategorii ${c.name} z ${st.shops.length} obchodů${st.maxPct && st.maxPct >= 5 ? `, slevy až −${st.maxPct} %` : ''}. Ceny ověřené proti dalším obchodům, nové akce několikrát denně.`
        : `Akce a slevy v kategorii ${c.name}. Ceny ověřené proti dalším obchodům, hlasování komunity.`,
      crumbs: [{ name: 'Zlevnilo', href: '/' }, { name: 'Kategorie', href: '/kategorie/' }, ...(parent ? [{ name: parent.name, href: `/kategorie/${parent.slug}/` }] : []), { name: c.name }],
    };
  }
  if (type === 'obchod') {
    const s = SHOPS.find((x) => x.slug === slug);
    if (!s) return null;
    const st = facetStats(type, slug);
    // "slevový kód" belongs to /kupony/<shop>/: this page targets the shop's sales, so the two never compete
    return {
      name: s.name,
      title: `${s.name} akce a výprodej – ${upTo(st)}`,
      h1: `Akce ${s.name}`,
      lead: `Zlevněné zboží z ${s.domain}. U každé akce uvádíme, s čím ji srovnáváme a kdy jsme cenu naposledy ověřili.`,
      description: st.live
        ? `${st.live} ${plural(st.live, AKCE)} v ${s.name}${st.maxPct && st.maxPct >= 5 ? ` se slevou až −${st.maxPct} %` : ''}${st.minPrice ? `, od ${formatCzk(st.minPrice)}` : ''}. Ceny porovnané s dalšími obchody, kontrolujeme několikrát denně.`
        : `Akce a výprodeje ${s.name}. Ceny porovnané s dalšími obchody, hlasování komunity.`,
      crumbs: [{ name: 'Zlevnilo', href: '/' }, { name: 'Obchody' }, { name: s.name }],
    };
  }
  if (type === 'znacka') {
    const b = brandInfo(slug);
    if (!b) return null;
    const st = facetStats(type, slug);
    return {
      name: b.name,
      title: fitTitle(b.name, st, month),
      h1: `${b.name}: výprodej a akce`,
      lead: `Akce na zboží značky ${b.name} napříč sledovanými obchody, seřazené od nejnovějších.`,
      description: st.live
        ? `${st.live} ${plural(st.live, AKCE)} na ${b.name} z ${st.shops.length} českých e-shopů${st.maxPct && st.maxPct >= 5 ? `, slevy až −${st.maxPct} %` : ''}. Ceny porovnané s dalšími obchody.`
        : `Slevy na ${b.name}: akce z českých e-shopů s porovnáním cen.`,
      crumbs: [{ name: 'Zlevnilo', href: '/' }, { name: 'Značky', href: '/znacky/' }, { name: b.name }],
    };
  }
  if (type === 'kupony') {
    return {
      name: 'Kupóny',
      title: 'Slevové kódy a kupóny',
      h1: 'Slevové kódy a kupóny',
      lead: 'Funkční kódy z českých e-shopů. U kódu uvádíme podmínky a platnost, nefunkční kódy komunita nahlásí.',
      description: 'Aktuální slevové kódy a kupóny do českých e-shopů s podmínkami a platností.',
      crumbs: [{ name: 'Zlevnilo', href: '/' }, { name: 'Kupóny' }],
    };
  }
  return {
    name: 'Zdarma',
    title: `Věci zdarma, hry a vzorky (${month})`,
    h1: 'Zdarma',
    lead: 'Hry, vzorky a služby, které teď nestojí nic. Jen nabídky bez skrytého předplatného.',
    description: 'Hry zdarma, vzorky a služby bez poplatku. Ověřené komunitou.',
    crumbs: [{ name: 'Zlevnilo', href: '/' }, { name: 'Zdarma' }],
  };
}

export const facetSlugs: Record<'kategorie' | 'obchod' | 'znacka', string[]> = {
  kategorie: CATEGORIES.map((c) => c.slug),
  obchod: SHOPS.map((s) => s.slug),
  znacka: ALL_BRANDS.map((b) => b.slug),
};
