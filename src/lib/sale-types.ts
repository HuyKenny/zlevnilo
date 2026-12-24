// /vyprodej/<druh>/: live deals of one kind of goods ("výprodej povlečení", "elektrokola výprodej"). Czech shoppers
// search "<goods> výprodej" far more than "<goods> akce" outside groceries (Marketing Miner, 24. 12. 2026: povlečení
// 8 500/month, zahradní nábytek 2 500, komody 1 400, elektrokola 1 100), and a category page is too broad for that.
// Kinds that already have their own category (TV, LEGO, matrace) are not repeated here: the category page targets them.
import { CATEGORIES } from '@/data/catalog';
import { BUILD_NOW, FEED, USING_SAMPLE } from './deals';
import { isLive, saving } from './ranking';
import { percentOff } from './format';
import { monthYear } from './coupons';
import type { Deal } from './types';

export interface SaleType {
  slug: string;
  /** Plural nominative for lists and headings: "Povlečení", "Zimní bundy". */
  name: string;
  /** After "Výprodej …": "povlečení", "zimních bund". */
  gen: string;
  /** Matched against the deal title. */
  re: RegExp;
  /** Top-level categories the deal must be in (stops "šaty pro panenky" landing among dresses). */
  in: string[];
  /** Category the page belongs to (crumbs, links from that category). */
  cat: string;
  /** Monthly searches of the main phrases (Marketing Miner, cs), for ordering. */
  sv: number;
}

const W = '(?<!\\p{L})';
const E = '(?!\\p{L})';
const r = (s: string) => new RegExp(s.replaceAll('«', W).replaceAll('»', E), 'iu');

export const SALE_TYPES: SaleType[] = [
  { slug: 'povleceni', name: 'Povlečení', gen: 'povlečení', re: r('povlečení|povleceni'), in: ['dum-zahrada', 'nabytek', 'detske-zbozi'], cat: 'bytovy-textil', sv: 12000 },
  { slug: 'zahradni-nabytek', name: 'Zahradní nábytek', gen: 'zahradního nábytku', re: r('zahradní (nábyt|set|sedací|lehátk|židl|křesl|lavic|stůl|stolek|houpač|pohovk)|«lehátko|ratanový set'), in: ['dum-zahrada', 'nabytek'], cat: 'zahrada', sv: 6500 },
  { slug: 'elektrokola', name: 'Elektrokola', gen: 'elektrokol', re: r('elektrokol|«e-?bike|elektrické kolo'), in: ['sport'], cat: 'cyklistika', sv: 4200 },
  { slug: 'zimni-bundy', name: 'Zimní bundy', gen: 'zimních bund', re: r('zimní bund|péřov[áé] bund|«parka»|zateplen[áé] bund|lyžařsk[áé] bund|«péřovk'), in: ['moda', 'sport'], cat: 'moda', sv: 4100 },
  { slug: 'komody', name: 'Komody', gen: 'komod', re: r('«komod'), in: ['nabytek', 'dum-zahrada', 'detske-zbozi'], cat: 'nabytek', sv: 2300 },
  { slug: 'zahradni-domky', name: 'Zahradní domky', gen: 'zahradních domků', re: r('zahradní (domek|domky|domků)|domek na nářadí|kůlna'), in: ['dum-zahrada'], cat: 'zahrada', sv: 2200 },
  { slug: 'zimni-boty', name: 'Zimní boty', gen: 'zimních bot', re: r('zimní (boty|obuv|kotníkov|kozač)|«sněhul|«kozačk|«válenk'), in: ['moda', 'sport'], cat: 'obuv', sv: 1800 },
  { slug: 'sedacky-pohovky', name: 'Sedačky a pohovky', gen: 'sedaček a pohovek', re: r('sedací soupr|«sedačk|«pohovk|«gauč|rohová sedačka'), in: ['nabytek', 'dum-zahrada'], cat: 'nabytek', sv: 1700 },
  { slug: 'kabelky', name: 'Kabelky', gen: 'kabelek', re: r('«kabelk|crossbody|«shopper'), in: ['moda'], cat: 'tasky-batohy', sv: 2200 },
  { slug: 'satni-skrine', name: 'Šatní skříně', gen: 'šatních skříní', re: r('šatní skří|«šatník|vestavěná skří|«skříň»'), in: ['nabytek', 'dum-zahrada'], cat: 'nabytek', sv: 1500 },
  { slug: 'kresla', name: 'Křesla', gen: 'křesel', re: r('«křesl|«ušák'), in: ['nabytek', 'dum-zahrada'], cat: 'nabytek', sv: 1200 },
  { slug: 'jidelni-zidle', name: 'Jídelní židle', gen: 'jídelních židlí', re: r('jídelní židl|jídelní (set|souprava)|kuchyňská židle'), in: ['nabytek', 'dum-zahrada'], cat: 'nabytek', sv: 1200 },
  { slug: 'lednice', name: 'Lednice', gen: 'lednic', re: r('«lednic|chladničk|kombinovaná chladnička|«mraznička|«mrazák'), in: ['elektronika', 'dum-zahrada'], cat: 'domaci-spotrebice', sv: 1000 },
  { slug: 'tenisky', name: 'Tenisky', gen: 'tenisek', re: r('«tenisk|«sneakers?»'), in: ['moda', 'sport'], cat: 'obuv', sv: 1000 },
  { slug: 'kufry', name: 'Kufry', gen: 'kufrů', re: r('«kufr|cestovní tašk|skořepinov'), in: ['moda', 'sport'], cat: 'tasky-batohy', sv: 860 },
  { slug: 'jizdni-kola', name: 'Jízdní kola', gen: 'jízdních kol', re: r('(horské|silniční|krosové|trekingové|trekkingové|městské|dětské|gravel) kolo|«gravel|«mtb»|kolo \\d{2}"'), in: ['sport', 'hracky', 'detske-zbozi'], cat: 'cyklistika', sv: 1050 },
  { slug: 'bazeny', name: 'Bazény', gen: 'bazénů', re: r('«bazén|vířivk|nadzemní bazén'), in: ['dum-zahrada', 'sport'], cat: 'zahrada', sv: 1100 },
  { slug: 'pracky-susicky', name: 'Pračky a sušičky', gen: 'praček a sušiček', re: r('«pračk|sušičk[ay] (prádla|na prádlo)|kondenzační sušičk|sušička s tepelným'), in: ['elektronika', 'dum-zahrada'], cat: 'domaci-spotrebice', sv: 1100 },
  { slug: 'koberce', name: 'Koberce', gen: 'koberců', re: r('«koberc|«koberec'), in: ['dum-zahrada', 'nabytek'], cat: 'bytovy-textil', sv: 750 },
  { slug: 'mikiny', name: 'Mikiny', gen: 'mikin', re: r('«mikin'), in: ['moda', 'sport'], cat: 'moda', sv: 430 },
  { slug: 'svetry', name: 'Svetry', gen: 'svetrů', re: r('«svetr|«rolák|«kardigan'), in: ['moda'], cat: 'moda', sv: 310 },
  { slug: 'saty', name: 'Šaty', gen: 'šatů', re: r('«šaty»|«šatů»'), in: ['moda'], cat: 'moda', sv: 1100 },
  { slug: 'bezecke-boty', name: 'Běžecké boty', gen: 'běžeckých bot', re: r('běžeck[éá] (boty|obuv)|«running»|trailov[éá] (boty|obuv)'), in: ['moda', 'sport'], cat: 'obuv', sv: 280 },
  { slug: 'darkove-sady', name: 'Dárkové sady', gen: 'dárkových sad', re: r('dárkov[áé] (sad|balení|kazet)|dárkový set|«set dárk'), in: ['krasa-zdravi', 'potraviny'], cat: 'krasa-zdravi', sv: 400 },
  { slug: 'zaclony-zavesy', name: 'Záclony a závěsy', gen: 'záclon a závěsů', re: r('«záclon|«závěs(y|ů|em)?»|«rolet'), in: ['dum-zahrada'], cat: 'bytovy-textil', sv: 300 },
  { slug: 'zimni-pneumatiky', name: 'Zimní pneumatiky', gen: 'zimních pneumatik', re: r('zimní (pneu|pneumatik)|«winter|\\b3PMSF\\b|«alpin|«snow'), in: ['auto-moto'], cat: 'pneumatiky', sv: 320 },
];

/** Below this many live deals the page is thin: noindex, out of the sitemap and of every link. */
export const SALE_TYPE_MIN_DEALS = 3;

const topOf = (slug: string) => CATEGORIES.find((c) => c.slug === slug)?.parent ?? slug;

export const pctOf = (d: Deal) => {
  const v = saving(d);
  const pct = v && d.comparison ? percentOff(v.amount, d.comparison.price) : null;
  return pct !== null && pct >= 1 && pct <= 95 ? pct : null;
};

/** The kinds a deal belongs to (a deal can be both "zimní boty" and "tenisky"). */
export const saleTypesOf = (d: Deal) => (d.kind === 'coupon' ? [] : SALE_TYPES.filter((t) => t.in.includes(topOf(d.category)) && t.re.test(d.title)));

const cache = new Map<string, Deal[]>();
/** Live deals of a kind, biggest discount first. */
export function saleTypeDeals(slug: string): Deal[] {
  const hit = cache.get(slug);
  if (hit) return hit;
  const t = SALE_TYPES.find((x) => x.slug === slug);
  const out = !t ? [] : FEED
    .filter((d) => isLive(d, BUILD_NOW) && saleTypesOf(d).includes(t))
    .map((d) => ({ d, pct: pctOf(d) ?? 0 }))
    .sort((a, b) => b.pct - a.pct || b.d.temperature - a.d.temperature || b.d.createdAt.localeCompare(a.d.createdAt))
    .map((x) => x.d);
  cache.set(slug, out);
  return out;
}

export const saleTypeIndexable = (slug: string) => !USING_SAMPLE && saleTypeDeals(slug).length >= SALE_TYPE_MIN_DEALS;

/** Indexable kinds with their live count, most searched first. */
export const liveSaleTypes = () => SALE_TYPES.filter((t) => saleTypeIndexable(t.slug)).map((t) => ({ ...t, n: saleTypeDeals(t.slug).length }));

const fit = (...options: string[]) => options.find((s) => s.length <= 60) ?? options.at(-1)!;

export function saleTypeMeta(t: SaleType) {
  const deals = saleTypeDeals(t.slug);
  const pcts = deals.map(pctOf).filter((p): p is number => p !== null).sort((a, b) => b - a);
  const prices = deals.map((d) => d.price).filter((p): p is number => p !== null && p > 0);
  const shops = new Set(deals.map((d) => d.shop));
  const max = pcts[0] ?? null;
  const upTo = max !== null && max >= 5 ? `slevy až −${max} %` : null;
  const h1 = `Výprodej ${t.gen}`;
  return {
    h1,
    title: upTo ? fit(`${h1}: ${upTo} (${monthYear()})`, `${h1}: ${upTo}`, h1) : fit(`${h1} (${monthYear()})`, h1),
    description: deals.length
      ? `${t.name} ve výprodeji: ${deals.length} zlevněných nabídek z ${shops.size} českých e-shopů${upTo ? `, ${upTo}` : ''}${prices.length ? `, nejlevněji od ${Math.min(...prices).toLocaleString('cs-CZ')} Kč` : ''}. Ceny ověřujeme proti dalším obchodům.`
      : `${t.name} ve výprodeji z českých e-shopů. Ceny ověřujeme proti dalším obchodům a historii cen.`,
    max,
    median: pcts.length ? pcts[Math.floor(pcts.length / 2)]! : null,
    minPrice: prices.length ? Math.min(...prices) : null,
    shops: shops.size,
  };
}
