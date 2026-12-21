import { XMLParser } from 'fast-xml-parser';
import { describe, expect, it } from 'vitest';
import { ehubLink, unwrapTracked } from '../../scripts/fetch-feeds';
import { EHUB_AID, SHOPS } from '../../src/data/catalog';
import { googleItem, heurekaItem, type Item } from '../../src/import/parse';
import { trackedLink } from '../../src/lib/url';

// the stream parser strips namespace prefixes (g:price → price) and parses one item at a time
const p = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', removeNSPrefix: true, processEntities: false, htmlEntities: false, parseTagValue: false, trimValues: true, isArray: (n) => ['shipping', 'DELIVERY'].includes(n) });
const item = (xml: string, tag: string) => (p.parse(xml) as Record<string, Item>)[tag]!;

describe('stream items', () => {
  it('Google item without the g: prefix, RSS link next to g:link, numeric character references', () => {
    const it = item(
      `<item><g:id>A1</g:id><title>Čaj &#268;ern&#xFD; &amp; zelený</title><link>https://www.shop.cz/a</link><g:link>https://www.shop.cz/a</g:link>
       <g:price>499.00 CZK</g:price><g:sale_price>349.00 CZK</g:sale_price><g:gtin>8594001234565</g:gtin><g:availability>in stock</g:availability>
       <g:shipping><g:country>CZ</g:country><g:price>79 CZK</g:price></g:shipping><g:image_link>https://www.shop.cz/a.jpg</g:image_link></item>`,
      'item',
    );
    expect(googleItem(it, 'shop')).toMatchObject({ offerId: 'A1', title: 'Čaj Černý & zelený', url: 'https://www.shop.cz/a', price: 34900, listPrice: 49900, shipping: 7900, inStock: true });
  });
  it('double-escaped names are decoded once more', () => {
    const it = item('<item><g:id>D</g:id><g:title>Brit Light &amp;amp; Sterilised</g:title><g:link>https://www.shop.cz/d</g:link><g:price>360 CZK</g:price></item>', 'item');
    expect(googleItem(it, 's')!.title).toBe('Brit Light & Sterilised');
  });
  it('Google item in EUR is dropped', () => {
    expect(googleItem(item('<item><g:id>B</g:id><g:title>X</g:title><g:link>https://www.shop.sk/b</g:link><g:price>19.90 EUR</g:price></item>', 'item'), 's')).toBeNull();
  });
  it('Atom entry with <link href>', () => {
    const it = item('<entry><g:id>C</g:id><title>Y</title><link href="https://www.shop.cz/c"/><g:price>1 299,00 CZK</g:price></entry>', 'entry');
    expect(googleItem(it, 's')).toMatchObject({ url: 'https://www.shop.cz/c', price: 129900 });
  });
  it('Heureka item: one DELIVERY element, CDATA title, no list price below the price', () => {
    const it = item(
      '<SHOPITEM><ITEM_ID>7</ITEM_ID><PRODUCTNAME><![CDATA[Káva Brazil 1 kg]]></PRODUCTNAME><URL>https://www.kava.cz/b</URL><PRICE_VAT>389</PRICE_VAT><PRICE_VAT_ORIGINAL>300</PRICE_VAT_ORIGINAL><DELIVERY><DELIVERY_ID>PPL</DELIVERY_ID><DELIVERY_PRICE>89</DELIVERY_PRICE></DELIVERY><DELIVERY_DATE>0</DELIVERY_DATE></SHOPITEM>',
      'SHOPITEM',
    );
    expect(heurekaItem(it, 'kava')).toMatchObject({ offerId: '7', title: 'Káva Brazil 1 kg', price: 38900, listPrice: null, shipping: 8900, inStock: true });
  });
});

describe('eHub links', () => {
  const shop = SHOPS.find((s) => s.ehub && !s.cj);
  it.skipIf(!shop)('builds a deep link and /go/ accepts only our id, the shop campaign and the shop as destination', () => {
    const url = `https://${shop!.hosts[0]}/produkt/`;
    const go = ehubLink(shop!, url)!;
    expect(go).toBe(`https://ehub.cz/system/scripts/click.php?a_aid=${EHUB_AID}&a_bid=${shop!.ehub}&desturl=${encodeURIComponent(url)}`);
    expect(trackedLink(go, url)).toBe(go);
    expect(trackedLink(go.replace(`a_aid=${EHUB_AID}`, 'a_aid=deadbeef'), url)).toBeNull();
    expect(trackedLink(go.replace(`a_bid=${shop!.ehub}`, 'a_bid=00000000'), url)).toBeNull();
    expect(trackedLink(go.replace(encodeURIComponent(url), encodeURIComponent('https://evil.example/')), url)).toBeNull();
    expect(trackedLink(go.replace('https://ehub.cz', 'https://ehub.cz.evil.example'), url)).toBeNull();
  });
});

describe('pre-tracked exports', () => {
  it('unwraps an eHub click link to the shop page, leaves other URLs alone', () => {
    expect(unwrapTracked('https://ehub.cz/system/scripts/click.php?a_aid=052443b7&a_bid=abc&desturl=https%3A%2F%2Fwww.shop.cz%2Fp%2F')).toBe('https://www.shop.cz/p/');
    expect(unwrapTracked('https://www.shop.cz/p/')).toBe('https://www.shop.cz/p/');
  });
});
