import { XMLParser } from 'fast-xml-parser';
import { normalizeGtin, parseMoney } from './money.ts';

export interface Offer {
  shop: string; // shop slug from the feed config
  offerId: string;
  ean: string | null;
  title: string;
  url: string;
  /** Price the customer pays for the item, haléře, after any discount the shop already applied. */
  price: number;
  /** The shop's own regular price when the feed states one (Google g:price next to g:sale_price). */
  listPrice: number | null;
  /** Cheapest stated delivery in haléře; 0 = free; null = unknown. */
  shipping: number | null;
  inStock: boolean;
  isNew: boolean;
  brand: string | null;
  image: string | null;
  category: string | null;
  /** Coupon attached in the feed. `included` = the price above already contains it (never subtract twice). */
  coupon: { code: string; amount: number | null; percent: number | null; included: boolean } | null;
  /** Tracked affiliate link from the network (CJ clickUrl), when the source provides one. */
  go?: string | null;
  /** Plain-text product description from the feed (no HTML, ≤ 1 200 characters, paragraphs separated by a blank line). */
  description?: string | null;
}

/** XXE / entity-expansion guard: feeds never need a DOCTYPE, so any document with one is rejected outright. */
export function assertNoDoctype(xml: string) {
  const head = xml.slice(0, 4096);
  if (/<!DOCTYPE/i.test(head) || /<!ENTITY/i.test(xml)) throw new Error('XML with DOCTYPE/ENTITY is not accepted');
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  processEntities: false, // no entity expansion at all (only the five XML escapes are decoded below)
  htmlEntities: false,
  parseTagValue: false, // keep "0123" EANs and prices as strings
  trimValues: true,
  isArray: (name) => ['item', 'entry', 'SHOPITEM', 'DELIVERY', 'g:shipping', 'PARAM'].includes(name),
});

// Only the five XML escapes and numeric character references are decoded (no entity expansion of any kind).
const decodeRefs = (s: string) =>
  s
    .replace(/&#x([0-9a-f]{1,6});/gi, (m, h) => { const n = parseInt(h, 16); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m; })
    .replace(/&#(\d{1,7});/g, (m, d) => { const n = Number(d); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m; })
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const first = (v: unknown): unknown => (Array.isArray(v) ? v.find((x) => x != null && x !== '') : v);
const unescape = (v: unknown): string => {
  const s = first(v);
  if (typeof s === 'string') return decodeRefs(s);
  if (s == null) return '';
  if (typeof s === 'object') { const t = (s as { '#text'?: unknown })['#text']; return t == null ? '' : decodeRefs(String(t)); }
  return String(s);
};
const str = (v: unknown) => unescape(v).trim();
/** Product names: some feeds escape twice ("Light &amp;amp; Sterilised"); one more pass is safe because pages escape on output. */
const name = (v: unknown) => { const s = str(v); return decodeNamed(/&(amp|quot|apos|lt|gt|#\d+|#x[0-9a-f]+);/i.test(s) ? decodeRefs(s) : s); };
const https = (u: string) => (/^https:\/\//i.test(u) ? u : null);

const NAMED: Record<string, string> = {
  nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ', shy: '', zwnj: '', zwj: '', ndash: '–', mdash: '—', minus: '−', hellip: '…',
  bdquo: '„', ldquo: '“', rdquo: '”', sbquo: '‚', lsquo: '‘', rsquo: '’', laquo: '«', raquo: '»', deg: '°', times: '×',
  divide: '÷', plusmn: '±', micro: 'µ', bull: '•', middot: '·', reg: '®', trade: '™', copy: '©', euro: '€', cent: '¢',
  pound: '£', yen: '¥', sect: '§', para: '¶', ordm: 'º', ordf: 'ª', sup1: '¹', sup2: '²', sup3: '³', frac12: '½',
  frac14: '¼', frac34: '¾', permil: '‰', prime: '′', Prime: '″', larr: '←', rarr: '→', uarr: '↑', darr: '↓', harr: '↔',
  iexcl: '¡', iquest: '¿', szlig: 'ß', aelig: 'æ', AElig: 'Æ', oslash: 'ø', Oslash: 'Ø', eth: 'ð', ETH: 'Ð', thorn: 'þ',
  THORN: 'Þ', oelig: 'œ', OElig: 'Œ', lstrok: 'ł', Lstrok: 'Ł', dstrok: 'đ', Dstrok: 'Đ', check: '✓', hearts: '♥',
  amp: '&', quot: '"', apos: "'", lt: '<', gt: '>',
};
// accented letters by rule: "&aacute;" á, "&scaron;" š, "&uring;" ů, "&Ecaron;" Ě, "&lcaron;" ľ, "&odblac;" ő (HTML4 + HTML5
// names). Feeds write them as named entities (4kids, bambule, Dr.Max…): dropping them left "Zlat edice" (22. 12. 2026).
const MARKS: Record<string, string> = { acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', uml: '\u0308', ring: '\u030a', cedil: '\u0327', caron: '\u030c', dblac: '\u030b', ogon: '\u0328', dot: '\u0307' };
const namedEntity = (n: string): string | undefined => {
  const hit = NAMED[n] ?? NAMED[n.toLowerCase()];
  if (hit !== undefined) return hit;
  const m = n.match(/^([a-z])(acute|grave|circ|tilde|uml|ring|cedil|caron|dblac|ogon|dot)$/i);
  if (!m) return undefined;
  const c = `${m[1]}${MARKS[m[2]!.toLowerCase()]}`.normalize('NFC');
  return c.length === 1 ? c : undefined; // only letters that really exist precomposed
};
/** Named HTML entities → characters; unknown names stay as they are (`unknown`) or become a space. */
export const decodeNamed = (s: string, unknown: 'keep' | 'space' = 'keep') =>
  s.replace(/&([a-z][a-z0-9]{1,9});/gi, (m, n: string) => namedEntity(n) ?? (unknown === 'keep' ? m : ' '));
/**
 * Feed description → plain text that is safe to show: tags dropped (block tags become paragraph breaks), entities
 * decoded once more (many feeds escape HTML inside the XML), links/e-mails/phone numbers removed, cut at a sentence
 * end before `max` characters. Returns null when too little text is left to be useful.
 */
export function cleanDescription(raw: unknown, max = 1200): string | null {
  let t = typeof raw === 'string' ? raw : unescape(raw);
  if (!t) return null;
  if (/&lt;|&amp;|&#\d/.test(t)) t = decodeRefs(t);
  t = t
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\s*(br|\/p|\/div|\/li|\/h[1-6]|\/tr|li)\b[^>]*>/gi, '\n')
    .replace(/<[^>]{0,500}>/g, ' ')
    .replace(/&([a-z][a-z0-9]{1,9});/gi, (m, n: string) => namedEntity(n) ?? ' ')
    .replace(/https?:\/\/\S+|www\.\S+/gi, ' ')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, ' ')
    .replace(/(\+?420)?\s?\d{3}\s?\d{3}\s?\d{3}\b/g, ' ')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ');
  const paras = t
    .split(/\n+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 1);
  let out = '';
  for (const p of paras) {
    const next = out ? `${out}\n\n${p}` : p;
    if (next.length <= max) { out = next; continue; }
    const room = max - (out ? out.length + 2 : 0);
    const cut = p.slice(0, room);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    if (end > 80) out = out ? `${out}\n\n${cut.slice(0, end + 1)}` : cut.slice(0, end + 1);
    break;
  }
  return out.length >= 80 ? out : null;
}

/** Shops whose feeds write prices with up to four decimals, trailing zeros cut: their "899.072" is 899,07 Kč. */
const LONG_DECIMALS = new Set(['originalnipneu', 'kvalitex']);

export type Item = Record<string, unknown>;
/** Value of a Google field with or without the g: prefix (stream parsing strips prefixes). */
const gv = (it: Item, k: string) => str(it[`g:${k}`] ?? it[k]);

/** One Google Merchant item (RSS item or Atom entry) → Offer, or null when it lacks a usable CZK price or https link. */
export function googleItem(it: Item, shop: string, now = new Date()): Offer | null {
  const dec = LONG_DECIMALS.has(shop);
  const regular = parseMoney(gv(it, 'price'), dec);
  const sale = parseMoney(gv(it, 'sale_price'), dec);
  let saleActive = sale != null;
  const eff = gv(it, 'sale_price_effective_date');
  if (sale != null && eff.includes('/')) {
    const [from, to] = eff.split('/').map((x) => new Date(x));
    saleActive = !(from && now < from) && !(to && now > to);
  }
  const price = saleActive && sale != null && regular != null && sale < regular ? sale : regular;
  if (price == null || price <= 0) return null;
  const linkAttr = (first(it.link) as { '@href'?: string } | undefined)?.['@href'];
  const url = https(gv(it, 'link') || str(linkAttr));
  if (!url) return null;
  const ships = [it['g:shipping'] ?? it.shipping].flat().filter(Boolean) as Item[];
  const shipPrices = ships.map((s) => parseMoney(str(s['g:price'] ?? s.price), dec)).filter((x): x is number => x != null);
  return {
    shop,
    offerId: gv(it, 'id') || url,
    ean: normalizeGtin(gv(it, 'gtin')),
    title: name(it['g:title'] ?? it.title),
    url,
    price,
    listPrice: saleActive && regular != null && price < regular ? regular : null,
    shipping: shipPrices.length ? Math.min(...shipPrices) : null,
    inStock: /^in[ _]stock$/i.test(gv(it, 'availability')),
    isNew: !gv(it, 'condition') || gv(it, 'condition').toLowerCase() === 'new', // Alza writes "New"
    brand: gv(it, 'brand') || null,
    image: https(gv(it, 'image_link')),
    description: cleanDescription(it['g:description'] ?? it.description),
    category: gv(it, 'product_type') || gv(it, 'google_product_category') || null,
    coupon: null,
  };
}

/** One Heureka SHOPITEM → Offer. PRICE_VAT is the final price; DELIVERY gives per-carrier prices. */
export function heurekaItem(it: Item, shop: string): Offer | null {
  // AffiliatePort re-exports (LEGO from Rakuten) carry the retail price in PRICE with CURRENCY CZK and no PRICE_VAT
  const dec = LONG_DECIMALS.has(shop);
  const price = parseMoney(str(it.PRICE_VAT), dec) ?? (/^CZK$/i.test(str(it.CURRENCY).trim()) ? parseMoney(str(it.PRICE), dec) : null);
  if (price == null || price <= 0) return null;
  const url = https(str(it.URL));
  if (!url) return null;
  const deliveries = ([it.DELIVERY].flat().filter(Boolean) as Item[]).map((d) => parseMoney(str(d.DELIVERY_PRICE), dec)).filter((x): x is number => x != null);
  const dd = str(it.DELIVERY_DATE);
  // Optional extension used by some affiliate feeds: VOUCHER code with the price AFTER the voucher in PRICE_VAT.
  const vCode = str(it.VOUCHER_CODE);
  const list = parseMoney(str(it.PRICE_VAT_ORIGINAL), dec); // non-standard; null in plain Heureka feeds
  // Heureka's own voucher elements (Smarty): <SALES_VOUCHER><CODE> + <VOUCHER_PRICE> = price after the code, PRICE_VAT
  // stays the price without it, so the code is NOT in the price and counts as the difference
  const svCode = str((it.SALES_VOUCHER as Item | undefined)?.CODE);
  const svPrice = parseMoney(str(it.VOUCHER_PRICE));
  const salesVoucher = svCode && svPrice != null && svPrice > 0 && svPrice < price ? { code: svCode, amount: price - svPrice, percent: null, included: false } : null;
  return {
    shop,
    offerId: str(it.ITEM_ID) || url,
    ean: normalizeGtin(str(it.EAN)),
    title: name(it.PRODUCTNAME) || name(it.PRODUCT),
    url,
    price,
    listPrice: list != null && list > price ? list : null,
    shipping: deliveries.length ? Math.min(...deliveries) : null,
    inStock: dd === '0' || dd === '',
    isNew: !/bazar|rozbalen|použit|repas/i.test(str(it.PRODUCTNAME) + ' ' + str(it.ITEM_TYPE)),
    brand: str(it.MANUFACTURER) || null,
    image: https(str(it.IMGURL)),
    description: cleanDescription(it.DESCRIPTION),
    category: str(it.CATEGORYTEXT) || null,
    coupon: vCode ? { code: vCode, amount: parseMoney(str(it.VOUCHER_AMOUNT)), percent: null, included: str(it.VOUCHER_INCLUDED) !== '0' } : salesVoucher,
  };
}

/** Google Merchant (RSS 2.0 or Atom) feed held in memory (fixtures, small feeds). */
export function parseGoogle(xml: string, shop: string, now = new Date()): Offer[] {
  assertNoDoctype(xml);
  const doc = parser.parse(xml);
  const items: Item[] = doc?.rss?.channel?.item ?? doc?.feed?.entry ?? [];
  return items.map((it) => googleItem(it, shop, now)).filter((o): o is Offer => o !== null);
}

/** Heureka XML feed (SHOP/SHOPITEM) held in memory. */
export function parseHeureka(xml: string, shop: string): Offer[] {
  assertNoDoctype(xml);
  const doc = parser.parse(xml);
  const items: Item[] = doc?.SHOP?.SHOPITEM ?? [];
  return items.map((it) => heurekaItem(it, shop)).filter((o): o is Offer => o !== null);
}

/** Price after a coupon, subtracting it only when the feed price does NOT already include it. */
export function effectivePrice(o: Pick<Offer, 'price' | 'coupon'>): number {
  const c = o.coupon;
  if (!c || c.included) return o.price;
  if (c.amount != null) return Math.max(0, o.price - c.amount);
  if (c.percent != null) return Math.round((o.price * (100 - c.percent)) / 100);
  return o.price;
}

/**
 * Medicinal products (OTC drugs of the pharmacies: BENU, Lékárna AVE) are never shown as deals: advertising a medicine
 * needs the mandatory notices of zákon 40/1995 Sb. § 5, which a deal card does not carry. Food supplements, cosmetics
 * and medical devices stay. Matched on the shop's own category path (prepared files keep it entity-escaped: "&gt;").
 */
const MEDICINE = /(^|[>;|/,]\s*)(volně prodejné )?léky\b|léčiv[éá] přípravk|\bléčiva\b|medicine (&|&amp;) drugs|arzneimittel/iu;
export const isMedicine = (category: string | null | undefined) => MEDICINE.test(category ?? '');
// Prescription medicines must not be advertised to the public at all (§ 5a); Czech shops sell them online only rarely.
const PRESCRIPTION = /(vázan[éáý] )?na (lékařský )?předpis|\bna recept\b|\brx\b léky|prescription (drugs|medicine)/iu;
export const isPrescription = (category: string | null | undefined) => PRESCRIPTION.test(category ?? '');
