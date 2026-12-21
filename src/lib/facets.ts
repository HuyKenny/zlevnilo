import { BRANDS, CATEGORIES, SHOPS } from '@/data/catalog';
import { ADULT_CATEGORY, ADULT_DEALS, BUILD_NOW, DEALS, USING_SAMPLE, isAdultShop, isNetworkCoupon } from './deals';
import { isLive, sortDeals } from './ranking';
import type { Deal } from './types';

export type FacetType = 'kategorie' | 'obchod' | 'znacka' | 'kupony' | 'zdarma';

/** A facet page is indexable only with enough live deals to be useful (thin pages stay noindex and out of the sitemap). */
export const MIN_LIVE_FOR_INDEX = 2;

const inCat = (d: Deal, slug: string) => d.category === slug || CATEGORIES.find((c) => c.slug === d.category)?.parent === slug;

/** The 18+ category and erotic shops' pages: their own deal list, age check, never indexed. */
export const facetAdult = (type: FacetType, slug = '') => (type === 'kategorie' && slug === ADULT_CATEGORY) || (type === 'obchod' && isAdultShop(slug));

export function facetDeals(type: FacetType, slug = ''): Deal[] {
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
  return facetDeals(type, slug).filter((d) => isLive(d, BUILD_NOW)).length >= MIN_LIVE_FOR_INDEX;
}

export interface FacetMeta { name: string; title: string; h1: string; lead: string; description: string; crumbs: { name: string; href?: string }[] }

export function facetMeta(type: FacetType, slug = ''): FacetMeta | null {
  if (type === 'kategorie') {
    const c = CATEGORIES.find((x) => x.slug === slug);
    if (!c) return null;
    const parent = c.parent ? CATEGORIES.find((x) => x.slug === c.parent) : undefined;
    return {
      name: c.name,
      title: `${c.name}: akce a slevy`,
      h1: `${c.name} v akci`,
      lead: `Slevy v kategorii ${c.name.toLowerCase()}, od komunity a ze sledovaných obchodů. Ceny porovnáváme se stejným zbožím v dalších obchodech.`,
      description: `Aktuální akce a slevy v kategorii ${c.name}. Ceny ověřené proti dalším obchodům, hlasování komunity.`,
      crumbs: [{ name: 'Zlevnilo', href: '/' }, ...(parent ? [{ name: parent.name, href: `/kategorie/${parent.slug}/` }] : []), { name: c.name }],
    };
  }
  if (type === 'obchod') {
    const s = SHOPS.find((x) => x.slug === slug);
    if (!s) return null;
    return {
      name: s.name,
      title: `${s.name}: akce a slevové kódy`,
      h1: `Akce a kupóny ${s.name}`,
      lead: `Slevy a slevové kódy z ${s.domain}. U každé akce uvádíme, s čím ji srovnáváme a kdy jsme cenu naposledy ověřili.`,
      description: `Aktuální akce a slevové kódy ${s.name}. Ceny porovnané s dalšími obchody, hlasování komunity.`,
      crumbs: [{ name: 'Zlevnilo', href: '/' }, { name: 'Obchody' }, { name: s.name }],
    };
  }
  if (type === 'znacka') {
    const b = BRANDS.find((x) => x.slug === slug);
    if (!b) return null;
    return {
      name: b.name,
      title: `${b.name} v akci: slevy a nejnižší ceny`,
      h1: `${b.name} v akci`,
      lead: `Akce na zboží značky ${b.name} napříč sledovanými obchody, seřazené od nejnovějších.`,
      description: `Slevy na ${b.name}: aktuální akce z českých e-shopů s porovnáním cen.`,
      crumbs: [{ name: 'Zlevnilo', href: '/' }, { name: 'Značky' }, { name: b.name }],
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
    title: 'Věci zdarma a vzorky',
    h1: 'Zdarma',
    lead: 'Hry, vzorky a služby, které teď nestojí nic. Jen nabídky bez skrytého předplatného.',
    description: 'Hry zdarma, vzorky a služby bez poplatku. Ověřené komunitou.',
    crumbs: [{ name: 'Zlevnilo', href: '/' }, { name: 'Zdarma' }],
  };
}

export const facetSlugs: Record<'kategorie' | 'obchod' | 'znacka', string[]> = {
  kategorie: CATEGORIES.map((c) => c.slug),
  obchod: SHOPS.map((s) => s.slug),
  znacka: BRANDS.map((b) => b.slug),
};
