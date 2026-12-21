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

const unescape = (s: unknown) =>
  typeof s === 'string' ? s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&') : s == null ? '' : String((s as { '#text'?: string })['#text'] ?? s);
const str = (v: unknown) => unescape(v).trim();
const https = (u: string) => (/^https:\/\//i.test(u) ? u : null);

/** Google Merchant (RSS 2.0 or Atom) feed. */
export function parseGoogle(xml: string, shop: string, now = new Date()): Offer[] {
  assertNoDoctype(xml);
  const doc = parser.parse(xml);
  const items: Record<string, unknown>[] = doc?.rss?.channel?.item ?? doc?.feed?.entry ?? [];
  const out: Offer[] = [];
  for (const it of items) {
    const g = (k: string) => str(it[`g:${k}`]);
    const regular = parseMoney(g('price'));
    const sale = parseMoney(g('sale_price'));
    let saleActive = sale != null;
    const eff = g('sale_price_effective_date');
    if (sale != null && eff.includes('/')) {
      const [from, to] = eff.split('/').map((x) => new Date(x));
      saleActive = !(from && now < from) && !(to && now > to);
    }
    const price = saleActive && sale != null && regular != null && sale < regular ? sale : regular;
    if (price == null || price <= 0) continue;
    const url = https(g('link') || str(it.link));
    if (!url) continue;
    const ships = (it['g:shipping'] as Record<string, unknown>[] | undefined) ?? [];
    const shipPrices = ships.map((s) => parseMoney(str(s['g:price']))).filter((x): x is number => x != null);
    out.push({
      shop,
      offerId: g('id'),
      ean: normalizeGtin(g('gtin')),
      title: g('title') || str(it.title),
      url,
      price,
      listPrice: saleActive && regular != null && price < regular ? regular : null,
      shipping: shipPrices.length ? Math.min(...shipPrices) : null,
      inStock: /^in[ _]stock$/i.test(g('availability')),
      isNew: !g('condition') || g('condition') === 'new',
      brand: g('brand') || null,
      image: https(g('image_link')),
      category: g('product_type') || g('google_product_category') || null,
      coupon: null,
    });
  }
  return out;
}

/** Heureka XML feed (SHOP/SHOPITEM). PRICE_VAT is the final price; DELIVERY gives per-carrier prices. */
export function parseHeureka(xml: string, shop: string): Offer[] {
  assertNoDoctype(xml);
  const doc = parser.parse(xml);
  const items: Record<string, unknown>[] = doc?.SHOP?.SHOPITEM ?? [];
  const out: Offer[] = [];
  for (const it of items) {
    const price = parseMoney(str(it.PRICE_VAT));
    if (price == null || price <= 0) continue;
    const url = https(str(it.URL));
    if (!url) continue;
    const deliveries = ((it.DELIVERY as Record<string, unknown>[] | undefined) ?? []).map((d) => parseMoney(str(d.DELIVERY_PRICE))).filter((x): x is number => x != null);
    const dd = str(it.DELIVERY_DATE);
    // Optional extension used by some affiliate feeds: VOUCHER code with the price AFTER the voucher in PRICE_VAT.
    const vCode = str(it.VOUCHER_CODE);
    out.push({
      shop,
      offerId: str(it.ITEM_ID) || url,
      ean: normalizeGtin(str(it.EAN)),
      title: str(it.PRODUCTNAME) || str(it.PRODUCT),
      url,
      price,
      listPrice: parseMoney(str(it.PRICE_VAT_ORIGINAL)), // non-standard; null in plain Heureka feeds
      shipping: deliveries.length ? Math.min(...deliveries) : null,
      inStock: dd === '0' || dd === '',
      isNew: !/bazar|rozbalen|použit|repas/i.test(str(it.PRODUCTNAME) + ' ' + str(it.ITEM_TYPE)),
      brand: str(it.MANUFACTURER) || null,
      image: https(str(it.IMGURL)),
      category: str(it.CATEGORYTEXT) || null,
      coupon: vCode ? { code: vCode, amount: parseMoney(str(it.VOUCHER_AMOUNT)), percent: null, included: str(it.VOUCHER_INCLUDED) !== '0' } : null,
    });
  }
  return out;
}

/** Price after a coupon, subtracting it only when the feed price does NOT already include it. */
export function effectivePrice(o: Pick<Offer, 'price' | 'coupon'>): number {
  const c = o.coupon;
  if (!c || c.included) return o.price;
  if (c.amount != null) return Math.max(0, o.price - c.amount);
  if (c.percent != null) return Math.round((o.price * (100 - c.percent)) / 100);
  return o.price;
}
