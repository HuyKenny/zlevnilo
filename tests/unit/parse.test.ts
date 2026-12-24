import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assertNoDoctype, effectivePrice, parseGoogle, parseHeureka } from '../../src/import/parse';

const read = (f: string) => fs.readFileSync(`samples/feeds/${f}`, 'utf8');
const NOW = new Date('2026-12-20T12:00:00Z');

describe('Google feed', () => {
  const offers = parseGoogle(read('google-alza.xml'), 'alza', NOW);
  const by = (id: string) => offers.find((o) => o.offerId === id)!;
  it('reads price, sale price and shipping in haléře', () => {
    expect(by('JBL520')).toMatchObject({ price: 99900, listPrice: 129900, shipping: 7900, inStock: true, ean: '6050837301997' });
  });
  it('ignores a sale price outside its effective window', () => {
    expect(by('SAM990')).toMatchObject({ price: 449000, listPrice: null });
  });
  it('keeps unknown shipping as null (never free)', () => {
    expect(by('SAM990').shipping).toBeNull();
  });
  it('marks out of stock', () => expect(by('OUT1').inStock).toBe(false));
  it('decodes XML escapes in text', () => expect(by('LEGO42172').category).toBe('Hračky > LEGO > Technic'));
});

describe('Heureka feed', () => {
  const offers = parseHeureka(read('heureka-pompo.xml'), 'pompo');
  it('takes the cheapest delivery', () => expect(offers.find((o) => o.offerId === 'P-42171')!.shipping).toBe(6900));
  it('a voucher NOT in the price is subtracted exactly once', () => {
    const o = offers.find((x) => x.offerId === 'P-42171')!;
    expect(o.price).toBe(459000);
    expect(effectivePrice(o)).toBe(449000);
    expect(effectivePrice({ ...o, price: effectivePrice(o), coupon: { ...o.coupon!, included: true } })).toBe(449000);
  });
  it('a voucher already in the price is never subtracted', () => {
    const l = parseHeureka(read('heureka-legenio.xml'), 'legenio').find((x) => x.offerId === 'L42171')!;
    expect(l.coupon?.included).toBe(true);
    expect(effectivePrice(l)).toBe(l.price);
  });
  it('reads the Heureka SALES_VOUCHER code with VOUCHER_PRICE as a code not in the price', () => {
    const x = '<SHOP><SHOPITEM><ITEM_ID>314027</ITEM_ID><PRODUCTNAME><![CDATA[Funko POP! Kaiju]]></PRODUCTNAME><URL>https://www.smarty.cz/a-4p271861</URL>'
      + '<PRICE_VAT><![CDATA[599]]></PRICE_VAT><SALES_VOUCHER><CODE><![CDATA[EXTRA30]]></CODE></SALES_VOUCHER><VOUCHER_PRICE><![CDATA[419]]></VOUCHER_PRICE></SHOPITEM>'
      + '<SHOPITEM><ITEM_ID>2</ITEM_ID><PRODUCTNAME>B</PRODUCTNAME><URL>https://www.smarty.cz/b</URL><PRICE_VAT>500</PRICE_VAT><SALES_VOUCHER><CODE>X</CODE></SALES_VOUCHER><VOUCHER_PRICE>500</VOUCHER_PRICE></SHOPITEM></SHOP>';
    const [a, b] = parseHeureka(x, 'smarty');
    expect(a!.price).toBe(59900);
    expect(a!.coupon).toEqual({ code: 'EXTRA30', amount: 18000, percent: null, included: false });
    expect(effectivePrice(a!)).toBe(41900);
    expect(b!.coupon).toBeNull(); // a "voucher price" that saves nothing is no code
  });
  it('flags opened/used items as not new', () => {
    const l = parseHeureka(read('heureka-legenio.xml'), 'legenio').find((x) => x.offerId === 'L75290-R')!;
    expect(l.isNew).toBe(false);
  });
});

describe('XML safety', () => {
  it('rejects DOCTYPE / external entities (XXE, billion laughs)', () => {
    const xxe = '<?xml version="1.0"?><!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><SHOP><SHOPITEM><PRODUCTNAME>&x;</PRODUCTNAME></SHOPITEM></SHOP>';
    expect(() => parseHeureka(xxe, 'pompo')).toThrow(/DOCTYPE/);
    expect(() => assertNoDoctype('<SHOP><!ENTITY a "b"></SHOP>')).toThrow();
  });
  it('drops non-https product links', () => {
    const x = '<SHOP><SHOPITEM><ITEM_ID>1</ITEM_ID><PRODUCTNAME>A</PRODUCTNAME><URL>javascript:alert(1)</URL><PRICE_VAT>10</PRICE_VAT></SHOPITEM></SHOP>';
    expect(parseHeureka(x, 'pompo')).toHaveLength(0);
  });
});
