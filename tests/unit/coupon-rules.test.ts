import { describe, expect, it } from 'vitest';
import { bestCode, parseCouponRule, ruleApplies } from '../../src/import/coupon-rules.ts';
import type { Offer } from '../../src/import/parse.ts';

const today = '2026-12-21';
const rule = (text: string, shop = 'x', code: string | null = 'KOD') => parseCouponRule({ code, text, shop, validTill: '2026-12-31' }, today);
const offer = (o: Partial<Offer>): Offer =>
  ({ shop: 'x', offerId: '1', title: 'Produkt', price: 100000, listPrice: null, shipping: null, coupon: null, category: null, brand: null, inStock: true, isNew: true, ean: null, url: 'https://x.cz/p', image: null, ...o }) as Offer;

describe('parseCouponRule', () => {
  it('reads whole-range percentages', () => {
    expect(rule('Sleva 25% platí na kompletní sortiment')).toMatchObject({ percent: 25, groups: [] });
    expect(rule('sleva 12% na vše')).toMatchObject({ percent: 12, groups: [] });
    expect(rule('Sleva 5 %')).toMatchObject({ percent: 5, groups: [] });
  });
  it('reads a minimum order and an amount off', () => {
    expect(rule('Sleva 400Kč na celý nákup při nákupu nad 2000 Kč')).toMatchObject({ amount: 40000, minOrder: 200000 });
    expect(rule('Sleva 4 % při nákupu nad 5 000 Kč')).toMatchObject({ percent: 4, minOrder: 500000 });
  });
  it('keeps a product scope, models as one group, lists as alternatives', () => {
    expect(rule('Sleva 21 % na nůž HABLOCK')!.groups).toEqual([['nuz', 'hablo']]);
    expect(rule('Sleva 100 Kč na nákup stromku nebo stojánku online')!.groups).toEqual([['strom'], ['stoja']]);
    expect(rule('Sleva 20 % na lednice i vestavné')!.groups).toEqual([['ledni']]);
    expect(rule('5% sleva na granule pro psy značky Lunaro')!.groups[0]).toContain('lunaro');
  });
  it('skips anything doubtful', () => {
    for (const t of [
      'Sleva 20 % na vybrané myčky',
      'sleva 100 Kč na prvý nákup nad 900 CZK',
      'Sleva 4 € při objednávce nad 20 €',
      'Při nákupu v rozmezí 2 000 Kč - 4 999 Kč a využitím kupónu sleva 200 Kč',
      'Sleva 5% na vše (neplatí pro Mini PC a 3D tiskárny)',
      'Na vše, kromě akční nabídky',
      'S kupónem zdarma vzorek rumu k objednávce',
      'Moravská vína z vinařství Víno Drábek o 20 % výhodněji',
    ]) expect(rule(t), t).toBeNull();
    expect(rule('Sleva 25 % na vše', 'x', null)).toBeNull(); // no code
    expect(parseCouponRule({ code: 'A', text: 'Sleva 10 % na vše', shop: 'x', validTill: '2026-12-01' }, today)).toBeNull(); // expired
  });
});

describe('ruleApplies / bestCode', () => {
  it('matches scope words in the title or category', () => {
    const r = rule('Sleva 21 % na nůž HABLOCK')!;
    expect(ruleApplies(r, offer({ title: 'Lovecký zavírací nůž HABLOCK - střenka' }))).toBe(true);
    expect(ruleApplies(r, offer({ title: 'Nůž RUBY na pečivo' }))).toBe(false);
  });
  it('never stacks on a struck price unless the text allows it', () => {
    const r = rule('Sleva 25 % na vše')!;
    expect(ruleApplies(r, offer({ listPrice: 150000 }))).toBe(false);
    expect(ruleApplies(rule('Sleva 10 % na vše, platí i na zlevněné zboží')!, offer({ listPrice: 150000 }))).toBe(true);
  });
  it('respects the minimum order, other shops and feed coupons', () => {
    const r = rule('Sleva 400Kč na celý nákup při nákupu nad 2000 Kč')!;
    expect(ruleApplies(r, offer({ price: 150000 }))).toBe(false);
    expect(ruleApplies(r, offer({ price: 250000 }))).toBe(true);
    expect(ruleApplies(r, offer({ price: 250000, shop: 'y' }))).toBe(false);
    expect(ruleApplies(r, offer({ price: 250000, coupon: { code: 'F', amount: null, percent: 5, included: false } }))).toBe(false);
  });
  it('picks the biggest saving', () => {
    const rules = [rule('Sleva 5 % na vše', 'x', 'A')!, rule('Sleva 400Kč při nákupu nad 2000 Kč', 'x', 'B')!];
    expect(bestCode(rules, offer({ price: 300000 }))?.code).toBe('B'); // 400 Kč > 150 Kč
    expect(bestCode(rules, offer({ price: 1000000 }))?.code).toBe('A'); // 500 Kč > 400 Kč
    expect(bestCode(rules, offer({ price: 100000 }))?.code).toBe('A');
  });
});

describe('codes for one named model', () => {
  it('apply only to the product page the code links to', () => {
    const c = { code: 'N', text: 'Sleva 21 % na nůž HABLOCK', shop: 'x', url: 'https://www.mikov.cz/nuz-hablock-nerez_z167/' };
    const r = parseCouponRule(c, today)!;
    expect(ruleApplies(r, offer({ title: 'Nůž HABLOCK nerez', url: 'https://mikov.cz/nuz-hablock-nerez_z167' }))).toBe(true);
    expect(ruleApplies(r, offer({ title: 'Nůž HABLOCK střenka přírodní', url: 'https://www.mikov.cz/nuz-hablock-drevo_z168/' }))).toBe(false);
  });
  it('fall back to the model words on a campaign page shared by several codes', () => {
    const c = { code: 'V', text: '40 % na robotický vysavač VR4130', shop: 'x', url: 'https://www.concept.cz/slevova-nadilka.htm' };
    const r = parseCouponRule(c, today, new Set(['concept.cz/slevova-nadilka.htm']))!;
    expect(r.productUrl).toBeNull();
    expect(ruleApplies(r, offer({ title: 'Robotický vysavač VR4130', url: 'https://www.concept.cz/vr4130.htm' }))).toBe(true);
  });
});

import { classifyPage } from '../../src/import/page-check.ts';
describe('classifyPage', () => {
  const u = 'https://www.4kids.cz/lego-technic-42110-land-rover-defender/';
  it('404 and redirects to a listing or the homepage mean the product is gone', () => {
    expect(classifyPage(u, 404, u)).toBe('gone');
    expect(classifyPage(u, 200, 'https://www.4kids.cz/lego-technic/')).toBe('moved');
    expect(classifyPage(u, 200, 'https://www.4kids.cz/')).toBe('moved');
  });
  it('same page, slug or id is fine; blocked is unknown', () => {
    expect(classifyPage(u, 200, u)).toBe('ok');
    expect(classifyPage('http://shop.cz/p/abc', 200, 'https://www.shop.cz/p/abc/')).toBe('ok');
    expect(classifyPage('https://shop.cz/p/123456-old-name', 200, 'https://shop.cz/p/123456-new-name')).toBe('ok');
    expect(classifyPage(u, 403, u)).toBe('unknown');
    expect(classifyPage(u, 503, u)).toBe('unknown');
  });
});

import { cleanProductUrl, directLink, trackedLink } from '../../src/lib/url.ts';
import { shopBySlug } from '../../src/data/catalog.ts';
describe('Alza own affiliate link', () => {
  const alza = shopBySlug('alza')!;
  const feed = 'https://www.alza.cz//brit-premium-d5619140.htm?idp=2729&banner_id=22435';
  it('cleans the feed URL and adds our parameters', () => {
    expect(cleanProductUrl(alza, feed)).toBe('https://www.alza.cz/brit-premium-d5619140.htm');
    expect(directLink(alza, feed)).toBe('https://www.alza.cz/brit-premium-d5619140.htm?idp=9648&banner_id=145760');
  });
  it('/go/ accepts only our parameters on the shop host', () => {
    const page = 'https://www.alza.cz/brit-premium-d5619140.htm';
    expect(trackedLink(directLink(alza, feed), page)).not.toBeNull();
    expect(trackedLink(feed.replace('//brit', '/brit'), page)).toBeNull(); // someone else's idp
    expect(trackedLink('https://evil.example/?idp=9648&banner_id=145760', page)).toBeNull();
  });
});
