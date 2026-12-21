import type { Offer } from './parse.ts';

/**
 * Network coupon (eHub voucher / CJ coupon link) turned into a rule that says which products of the shop it applies to
 * and what it takes off. Deliberately conservative: when the text leaves any doubt (selected models only, "up to",
 * first order only, a cap we cannot read, another currency, a free gift), there is no rule and no product gets the code.
 */
export interface CouponRule {
  code: string;
  shop: string;
  percent: number | null;
  amount: number | null; // haléře
  minOrder: number | null; // haléře; the product alone must reach it
  maxOrder: number | null;
  /** Stem groups: the product must contain every stem of at least one group; no groups = the whole range. */
  groups: string[][];
  /** "not on discounted items": only products without a struck shop price. */
  excludeSale: boolean;
  /** The text says the code also works on discounted items. Without it a product with a struck price gets no code. */
  onSale: boolean;
  /**
   * For a code on one named model: the product page the network links the code to (host + path). When set, only the offer
   * with this URL gets the code; words alone would also match the model's other versions (another handle, size, steel).
   */
  productUrl: string | null;
  /** Text the deal shows, e.g. "Sleva 25 % na celý sortiment". */
  text: string;
  until: string | null;
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const money = (s: string) => Math.round(Number(s.replace(/[ .\u00a0]/g, '').replace(',', '.')) * 100);

/** Phrases meaning "the whole range". */
const WHOLE = /\b(na )?(vse|vsechno|vsechny produkty|veskery sortiment|vesker[ey] zbozi|cely sortiment|kompletni sortiment|cely nakup|celou objednavku|celou nabidku|bez omezeni|vsechen (nezlevneny )?sortiment)\b/;
/** Any of these and the rule is not trusted. */
const DOUBT = /\b(vybran\w*|az\s*-?\s*\d|prvni (nakup|objednavk)|prvy nakup|max(imaln\w*)?\.?\s|zdarma|darek|vzorek|eur\b|€|kazdy druhy|2\s*\+\s*1|1\s*\+\s*1|registrac|newsletter|aplikac|app\b|vernost|clen)/;
const EXCLUDE_SALE = /nezlevnen|krome (zlevnen|akcni|akce|vyprodej)|neplati (na|pro) (polozky|zbozi|produkty) v (akci|sleve)|mimo (akcni|zlevnen)/;
/** Words that carry no product meaning in coupon texts. */
const STOP = new Set(
  'sleva slevu slevy slevovy kod kodem kupon kuponem plati platne na pro z ze do od nad pri nakup nakupu objednavky objednavce objednavku kategorie kategorii produkty produktu produkt zbozi vse vsechny vsechen veskery sortiment cely celou kompletni nabidku znacky znacka vyrobce vyrobku v ve s se a i nebo k ke o po bez omezeni kc vyhodneji levneji ceny cenu cena e-shopu eshopu obchode online skladem provedeni rozmezi vyuzitim akce akci'.split(' '),
);

export const pageKey = (url: string | null | undefined): string | null => {
  try {
    const u = new URL(url ?? '');
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}`.toLowerCase();
  } catch {
    return null;
  }
};

export function parseCouponRule(
  c: { code: string | null; text: string; shop: string; validFrom?: string | null; validTill?: string | null; url?: string | null },
  today: string,
  /** Landing pages shared by several codes of the shop (a campaign page, not a product). */
  sharedLanding: ReadonlySet<string> = new Set(),
): CouponRule | null {
  if (!c.code) return null; // no code = the shop applies it itself; the feed price may already contain it
  if (c.validFrom && c.validFrom > today) return null;
  if (c.validTill && c.validTill < today) return null;
  const raw = c.text.replace(/\s+/g, ' ').trim();
  const t = fold(raw);
  if (DOUBT.test(t)) return null;

  const pcts = [...t.matchAll(/(\d{1,2})\s?%/g)].map((m) => Number(m[1]));
  const kcs = [...t.matchAll(/(\d{1,3}(?:[ .\u00a0]\d{3})*|\d+)\s?(?:kc|czk|,-)/g)].map((m) => ({ v: money(m[1]!), at: m.index! }));
  // order limits: "nad 2 000 Kč", "od 500 Kč", "v rozmezí 2 000 Kč - 4 999 Kč"
  let minOrder: number | null = null;
  let maxOrder: number | null = null;
  const range = t.match(/rozmezi (\d[\d .]*)\s?kc\s?-\s?(\d[\d .]*)\s?kc/);
  if (range) { minOrder = money(range[1]!); maxOrder = money(range[2]!); }
  const min = t.match(/(?:nad|od|pri nakupu nad|objednavk\w* nad|nakupu od)\s(\d{1,3}(?:[ .]\d{3})*|\d+)\s?(?:kc|czk)/);
  if (min && minOrder == null) minOrder = money(min[1]!);
  // the discount itself: a percentage, or an amount that is not one of the order limits
  const offKc = kcs.filter((k) => k.v !== minOrder && k.v !== maxOrder);
  let percent: number | null = null;
  let amount: number | null = null;
  if (pcts.length === 1 && !offKc.length) percent = pcts[0]!;
  else if (!pcts.length && offKc.length === 1) amount = offKc[0]!.v;
  else return null; // several numbers: tiers or a combination we cannot read reliably
  if (percent != null && (percent < 3 || percent > 60)) return null;
  if (amount != null && amount < 5000) return null;

  // exclusions other than "not on sale items" (a category, product types…) cannot be checked against a product
  if (/neplati|krome|mimo|vyjma|nevztahuje/.test(t.replace(EXCLUDE_SALE, ''))) return null;
  // scope: a brand ("výrobce Rottner"), the whole range, or what follows "na"/"pro" after the discount
  const excludeSale = EXCLUDE_SALE.test(t);
  const body = raw.replace(/^[^:]{2,40}:\s/, ''); // network texts sometimes start with "Shop.cz: "
  const scope = scopeText(body);
  let groups: string[][] = [];
  let productUrl: string | null = null;
  const brand = body.match(/(?:výrobce|značky|značku|značka)\s+([\p{Lu}0-9][\p{L}0-9&'-]+)/u);
  if (brand) {
    // brand, plus the product type when there is one ("granule pro psy značky Lunaro"): every word must fit
    const rest = scope && !WHOLE.test(fold(scope)) ? words(scope.replace(brand[0], ' ')) : [];
    groups = [[fold(brand[1]!), ...rest.filter((w) => !fold(brand[1]!).startsWith(w))]];
  } else if (scope && !WHOLE.test(fold(scope))) {
    // a model in capitals ("nůž HABLOCK", "VR4130") or a quoted product name: one group, every word must fit;
    // otherwise a list ("stromku nebo stojánku", "lednice i vestavné") gives one group per item
    const named = /\b(?=[\p{Lu}0-9]*\p{Lu})[\p{Lu}0-9]{3,}\b/u.test(scope.replace(/\b(?:Kč|CZK|DPH)\b/g, '')) || /["„“”]/.test(scope);
    groups = (named ? [scope] : scope.split(/,|\s(?:i|a|nebo|či)\s/u)).map(words).filter((g) => g.length);
    const landing = pageKey(c.url);
    if (named && landing && landing.includes('/') && !sharedLanding.has(landing)) productUrl = landing;
    if (!groups.length && !excludeSale) return null; // only adjectives left ("na malé"): we cannot tell what it covers
  } else if (!scope) {
    // no "na …": acceptable only when the text is just the discount, maybe with an order limit ("Sleva 4 % při nákupu nad 5 000 Kč")
    const bare = t.replace(/(?:pri|v) (?:nakupu|objednavce|objednavky)[^.]*|nad \d[\d .]*\s?kc|s kodem|slevovy kod|plati/g, ' ');
    if (!/^\W*(sleva|slevu)?\s*(-?\d{1,2}\s?%|\d[\d .]*\s?kc)\s*(sleva)?\W*$/.test(bare)) return null;
  }
  const until = c.validTill ?? null;
  const onSale = !excludeSale && /(?:i|take|rovnez) na (?:zlevnen|akcni|zbozi v (?:akci|sleve))|vcetne (?:zlevnen|akcni|zbozi v akci)/.test(t);
  return { code: c.code, shop: c.shop, percent, amount, minOrder, maxOrder, groups, excludeSale, onSale, productUrl, text: raw, until };
}

/** The part of the text after the first "na"/"pro" that follows the discount itself, cut at the first exclusion or bracket. */
function scopeText(body: string): string {
  const num = body.search(/\d\s?%|\d\s?Kč/u);
  const after = num >= 0 ? body.slice(num) : body;
  const m = after.match(/(?:^|\s)(?:na|pro)\s(.+)$/iu);
  return (m?.[1] ?? '').split(/[,(]|\sneplatí|\skromě|\smimo|\spři\s|\sv rozmezí/iu)[0]!.trim();
}

/**
 * Product words of a scope ("lednice" → "ledni"): no adjectives (Czech adjectives end in á/é/í/ý: "vestavné" would
 * otherwise match every built-in appliance), no stop words or numbers; each word cut to a 4–5 letter stem so
 * inflection still matches ("myčky" ~ "myčka").
 */
function words(scope: string): string[] {
  return [
    ...new Set(
      scope
        .toLowerCase()
        .split(/[^\p{L}0-9]+/u)
        .filter((w) => w.length >= 3 && !/[áéíý]$/.test(w))
        .map(fold)
        .filter((w) => !STOP.has(w) && !/^\d+$/.test(w))
        .map((w) => w.slice(0, Math.max(4, Math.min(w.length, 5)))),
    ),
  ];
}

/** Does the rule apply to this offer? `extra` = text describing the product's category (our category name). */
export function ruleApplies(r: CouponRule, o: Offer, extra = ''): boolean {
  if (o.shop !== r.shop || o.coupon) return false; // a feed coupon wins; never stack two codes
  // stacking a code on the shop's own sale is often refused at checkout: only when the text allows it
  if (o.listPrice != null && o.listPrice > o.price && !r.onSale) return false;
  if (r.minOrder != null && o.price < r.minOrder) return false;
  if (r.maxOrder != null && o.price > r.maxOrder) return false;
  if (r.amount != null && r.amount * 2 > o.price) return false; // an amount off must stay a minor part of the item price
  if (r.productUrl) return pageKey(o.url) === r.productUrl;
  if (!r.groups.length) return true;
  const hay = fold(`${o.title} ${o.category ?? ''} ${o.brand ?? ''} ${extra}`);
  return r.groups.some((g) => g.every((k) => hay.includes(k)));
}

/** Best applicable network code for an offer (biggest saving), as the Offer.coupon the rest of the pipeline understands. */
export function bestCode(rules: readonly CouponRule[], o: Offer, extra = ''): Offer['coupon'] {
  let best: { coupon: NonNullable<Offer['coupon']>; save: number } | null = null;
  for (const r of rules) {
    if (!ruleApplies(r, o, extra)) continue;
    const save = r.amount ?? Math.round((o.price * r.percent!) / 100);
    if (!best || save > best.save) best = { coupon: { code: r.code, amount: r.amount, percent: r.percent, included: false }, save };
  }
  return best?.coupon ?? null;
}
