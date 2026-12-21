import { describe, expect, it } from 'vitest';
import { couponBadge, couponTerms, couponText } from '../../src/lib/coupons';
import { matches, type DataDeal } from '../../src/client/alert-local';
import type { Deal } from '../../src/lib/types';

const c = (title: string, summary: string, code: string | null = null): Deal =>
  ({ id: 1, slug: 's', kind: 'coupon', status: 'active', origin: 'import', title, summary, code, price: null, shop: 'alza', category: 'elektronika', author: 'import', createdAt: '2026-12-01T00:00:00Z', url: 'https://www.alza.cz/', affiliate: true, temperature: 0, votesUp: 0, votesDown: 0, votes24h: 0, comments: 0 }) as Deal;

describe('coupon headline badge', () => {
  it('reads percentages, "až" ranges, money off and free shipping', () => {
    expect(couponBadge(c('Alza.cz: Sleva 15 % na hračky', 'x'))).toBe('−15 %');
    expect(couponBadge(c('Alza.cz: Výprodej se slevou až -60 %', 'x'))).toBe('až −60 %');
    expect(couponBadge(c('Alza.cz: Sleva 300 Kč na nákup nad 3 000 Kč', 'x'))).toBe('−300 Kč');
    expect(couponBadge(c('Alza.cz: DOPRAVA se Zásilkovnou při objednávce nad 2.990 Kč ZDARMA', 'x'))).toBe('Doprava zdarma');
    expect(couponBadge(c('Alza.cz: 3+1 pivo zdarma', 'x'))).toBe('3+1 zdarma');
  });
  it('a price is not a discount ("za 99 Kč")', () => {
    expect(couponBadge(c('Alza.cz: Řemeslná vína od Tesaříka za 99 Kč', 'x'))).toBe('za 99 Kč');
  });
});

describe('coupon text and terms', () => {
  it('drops the shop prefix and leading emoji', () => {
    expect(couponText(c('Alza.cz: 🍾 Šampaňské o 5 % výhodněji', 'x'))).toBe('Šampaňské o 5 % výhodněji');
  });
  it('terms that only repeat the headline and validity are hidden', () => {
    expect(couponTerms(c('Alza.cz: Sleva 5 % na vzorky', 'Sleva 5 % na vzorky. Platí do 31. 12. 2026. Bez slevového kódu, sleva se uplatní přímo v obchodě.'))).toBeNull();
    expect(couponTerms(c('Alza.cz: Sleva 5 % na vzorky', 'Sleva 5 % na vzorky. Platí do 31. 12. 2026.'))).toBeNull();
  });
  it('real conditions stay', () => {
    expect(couponTerms(c('Alza.cz: Sleva 10 %', 'Platí na hračky kromě LEGO, od nákupu 500 Kč.'))).toBe('Platí na hračky kromě LEGO, od nákupu 500 Kč.');
  });
});

describe('browser alert matcher', () => {
  const d: DataDeal = { i: 1, t: 'Robotický vysavač Dreame L10s', c: ['elektronika'], p: 499000, o: 25, h: '/akce/x-1/', s: 'Alza.cz', a: '2026-12-21T00:00:00', k: 'deal' };
  it('all words, no diacritics, price cap in Kč, minimum discount', () => {
    expect(matches({ query: 'roboticky vysavac', category: null, maxPrice: null, minDiscount: null }, d)).toBe(true);
    expect(matches({ query: 'vysavač dyson', category: null, maxPrice: null, minDiscount: null }, d)).toBe(false);
    expect(matches({ query: 'vysavač', category: null, maxPrice: 4000, minDiscount: null }, d)).toBe(false);
    expect(matches({ query: 'vysavač', category: 'elektronika', maxPrice: 5000, minDiscount: 20 }, d)).toBe(true);
    expect(matches({ query: 'vysavač', category: null, maxPrice: null, minDiscount: 30 }, d)).toBe(false);
  });
});
