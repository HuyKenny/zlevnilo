import { describe, expect, it } from 'vitest';
import { toOffer } from '../../scripts/fetch-cj';
import { shopBySlug } from '../../src/data/catalog';
import { ADULT, capCandidates, evaluate, listShare, NOT_COMPARABLE, representatives, variantKey } from '../../src/import/evaluate';
import type { Offer } from '../../src/import/parse';
import { trackedLink } from '../../src/lib/url';

const NOW = new Date('2026-12-20T12:00:00Z');
const bambule = shopBySlug('bambule')!;
const base = {
  id: 'X1', title: 'Odstrkovadlo traktor', brand: 'Rolly Toys', gtin: '3016200020028', link: 'https://www.bambule.cz/odstrkovadlo/',
  imageLink: 'https://www.bambule.cz/img.jpg', productType: ['Hračky', 'Odrážedla'], availability: 'in_stock', condition: 'New',
  price: { amount: '1999.00', currency: 'CZK' }, salePrice: null, salePriceEffectiveDateStart: null, salePriceEffectiveDateEnd: null,
  shipping: { price: { amount: '99.00', currency: 'CZK' }, service: 'PPL, doprava zdarma od 1500 CZK' },
  linkCode: { clickUrl: 'https://www.kqzyfj.com/click-101965333-13734995?url=https%3A%2F%2Fwww.bambule.cz%2Fodstrkovadlo%2F&cjsku=X1' },
};

describe('CJ product → offer', () => {
  it('converts to haléře, keeps the tracked link and applies "free delivery from"', () => {
    expect(toOffer(bambule, base, NOW)).toMatchObject({ shop: 'bambule', price: 199900, listPrice: null, shipping: 0, ean: '3016200020028', inStock: true });
    expect(toOffer(bambule, base, NOW)!.go).toContain('click-101965333-');
    expect(toOffer(bambule, { ...base, price: { amount: '499.00', currency: 'CZK' } }, NOW)!.shipping).toBe(9900);
  });
  it('uses the sale price only inside its window', () => {
    const sale = { ...base, salePrice: { amount: '1299.00' } };
    expect(toOffer(bambule, sale, NOW)).toMatchObject({ price: 129900, listPrice: 199900 });
    expect(toOffer(bambule, { ...sale, salePriceEffectiveDateEnd: '2026-12-01T00:00:00Z' }, NOW)).toMatchObject({ price: 199900, listPrice: null });
  });
  it('drops foreign hosts, other currencies and click links with another website id', () => {
    expect(toOffer(bambule, { ...base, link: 'https://evil.example/x' }, NOW)).toBeNull();
    expect(toOffer(bambule, { ...base, price: { amount: '80', currency: 'EUR' } }, NOW)).toBeNull();
    expect(toOffer(bambule, { ...base, linkCode: { clickUrl: 'https://www.kqzyfj.com/click-100000000-1?url=x' } }, NOW)!.go).toBeNull();
  });
});

describe('trackedLink (/go/)', () => {
  const go = base.linkCode.clickUrl;
  it('accepts our CJ link to the same shop', () => expect(trackedLink(go, base.link)).toBe(go));
  it('rejects other hosts, other website ids and other destinations', () => {
    expect(trackedLink(go.replace('www.kqzyfj.com', 'evil.example'), base.link)).toBeNull();
    expect(trackedLink(go.replace('101965333', '100000001'), base.link)).toBeNull();
    expect(trackedLink(go.replace('bambule.cz', 'evil.example'), base.link)).toBeNull();
    expect(trackedLink(go, 'https://www.notino.cz/x/')).toBeNull();
    expect(trackedLink(null, base.link)).toBeNull();
  });
});

const offer = (shop: string, id: string, price: number, listPrice: number | null): Offer => ({
  shop, offerId: id, ean: null, title: id, url: `https://${shop}.cz/${id}`, price, listPrice, shipping: null,
  inStock: true, isNew: true, brand: null, image: null, category: null, coupon: null,
});

describe("the shop's own discount", () => {
  const shopA = [offer('a', '1', 60000, 100000), ...Array.from({ length: 9 }, (_, i) => offer('a', `n${i}`, 50000, null))];
  it('counts from 30 % in a shop where few items are "on sale"', () => {
    const c = evaluate(shopA, {});
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ reason: 'shop_list', pct: 40, compPrice: 100000 });
    expect(evaluate([offer('a', '1', 71000, 100000), ...shopA.slice(1)], {})).toHaveLength(0);
  });
  it('is ignored where most of the range is permanently "on sale" or the catalog says so', () => {
    const sale = Array.from({ length: 10 }, (_, i) => offer('b', `${i}`, 50000, 100000));
    expect(listShare(sale).get('b')).toBe(1);
    expect(evaluate(sale, {})).toHaveLength(0);
    expect(evaluate(shopA, {}, undefined, new Set(['a']))).toHaveLength(0);
  });
  it('ignores cheap items', () => expect(evaluate([offer('a', '1', 9900, 30000), ...shopA.slice(1)], {})).toHaveLength(0));
});

describe('capCandidates', () => {
  it('limits per shop and overall, keeping the order', () => {
    const list = Array.from({ length: 30 }, (_, i) => offer(i % 2 ? 'a' : 'b', `${i}`, 60000, 100000));
    const c = evaluate([...list, ...Array.from({ length: 200 }, (_, i) => offer(i % 2 ? 'a' : 'b', `n${i}`, 1000, null))], {});
    const capped = capCandidates(c, 3, 5);
    expect(capped).toHaveLength(5);
    expect(capped.filter((x) => x.offer.shop === 'a').length).toBeLessThanOrEqual(3);
  });
});

describe('representatives', () => {
  it('keeps one size per model and prefers the one already live', () => {
    const c = ['42', '43 1/3', '44 2/3'].map((v, i) => ({
      offer: { shop: 'a', offerId: `s${i}`, title: `adidas BARREDA DECODE, bílá, velikost ${v}` } as Offer,
      total: 100000, reason: 'next_offer' as const, compPrice: 150000, pct: 33, sameDelivery: true, shopList: null, score: 1, why: { trust: 1, low: 1, demand: 1, brand: 1 },
    }));
    const live = new Set(['a:s2']);
    const r = representatives(c, live).filter((x) => x.offer.title.includes('BARREDA'));
    expect(r).toHaveLength(1);
    expect(r[0]!.offer.offerId).toBe('s2');
    expect(representatives(c).filter((x) => x.offer.title.includes('BARREDA'))).toHaveLength(1);
  });
});

describe('variants', () => {
  it('colour codes of one model collapse, different models stay', () => {
    expect(variantKey('Sonicare DiamondClean 9900 - HX9813/91')).toBe(variantKey('Sonicare DiamondClean 9900 - HX9813/98'));
    expect(variantKey('Gorenje Sušička potravin - FDK24DW')).not.toBe(variantKey('Gorenje Sušička potravin - FDK500GCW'));
    expect(variantKey('Numoco dámské šaty ELENA 405-6 - výprodej Barva: Béžová, Velikost: L')).toBe(variantKey('Numoco dámské šaty ELENA 405-6 - výprodej Barva: Béžová, Velikost: XL'));
    expect(variantKey('Dámské šaty Isabelle 313-10 Světle modrá - Numoco světle modrá M')).toBe(variantKey('Dámské šaty Isabelle 313-10 Světle modrá - Numoco světle modrá XL'));
    expect(variantKey('JBL Tune 680NC barva Blue JBLT680NCBLU')).toBe(variantKey('JBL Tune 680NC barva Beige JBLT680NCBEG'));
    expect(variantKey('Dámské boty Cassia Sl W 385279 02 - Puma 40')).toBe(variantKey('Dámské boty Cassia Sl W 385279 02 - Puma 38,5'));
    expect(variantKey('Schwarzkopf barva na vlasy 5.0')).not.toBe(variantKey('Schwarzkopf barva na vlasy 6.0'));
    expect(variantKey('adidas BARREDA DECODE Pánská volnočasová obuv, bílá, velikost 43 1/3')).toBe(variantKey('adidas BARREDA DECODE Pánská volnočasová obuv, bílá, velikost 44 2/3'));
    expect(variantKey('adidas BARREDA DECODE Pánská volnočasová obuv, bílá, velikost 42')).toBe(variantKey('adidas BARREDA DECODE Pánská volnočasová obuv, bílá, velikost 43 1/3'));
    expect(variantKey('adidas BARREDA DECODE Pánská volnočasová obuv, bílá')).not.toBe(variantKey('adidas BARREDA DECODE Pánská volnočasová obuv, černá'));
  });
});

describe('offers that are not comparable', () => {
  it('short-dated, second quality and adult items are recognised', () => {
    for (const t of ['Canagan Cat Dry Scottish Salmon 1,5 kg PO EXPIRACI 8/26', 'VICHY krém 50 ml Datum spotřeby: 12/26', 'BBURAGO FERRARI 1:18 - II.jakost',
      'Apple iPhone 15 128GB modrý (Kategorie C)', 'Dell Latitude 7420 repasovaný notebook', 'Použitý objektiv Canon', 'Samsung Galaxy S23 - zánovní'])
      expect(NOT_COMPARABLE.test(t)).toBe(true);
    expect(ADULT.test('Willi Vibrátor tělové barvy')).toBe(true);
    expect(NOT_COMPARABLE.test('Pilník k opakovanému použití') || NOT_COMPARABLE.test('Nádoba 1 l, třída A+')).toBe(false);
    expect(NOT_COMPARABLE.test('Numoco dámské šaty - výprodej') || ADULT.test('Sencor kulmofén')).toBe(false);
  });
});

describe('CJ coupon text links', () => {
  const link = 'https://www.kqzyfj.com/click-101965333-17400331-1795990692000';
  it('are accepted bare, only for a CJ shop and only with our website id', () => {
    expect(trackedLink(link, 'https://cz.gorenje.com/')).toBe(link);
    expect(trackedLink(link, 'https://www.alza.cz/')).toBeNull();
    expect(trackedLink(link.replace('101965333', '100000000'), 'https://cz.gorenje.com/')).toBeNull();
    expect(trackedLink(`${link}?sid=x`, 'https://cz.gorenje.com/')).toBeNull();
  });
});
