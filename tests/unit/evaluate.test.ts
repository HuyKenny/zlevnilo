import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { evaluate, isStaleListing, nextSnapshot, THRESHOLDS, type Snapshot } from '../../src/import/evaluate';
import { parseGoogle, parseHeureka, type Offer } from '../../src/import/parse';

const NOW = new Date('2026-12-20T12:00:00Z');
const read = (f: string) => fs.readFileSync(`samples/feeds/${f}`, 'utf8');
const offers = [
  ...parseGoogle(read('google-alza.xml'), 'alza', NOW),
  ...parseGoogle(read('google-bscom.xml'), 'bscom', NOW),
  ...parseHeureka(read('heureka-legenio.xml'), 'legenio'),
  ...parseHeureka(read('heureka-pompo.xml'), 'pompo'),
];
const prev = JSON.parse(read('snapshot-prev.json')) as Snapshot;

const offer = (shop: string, price: number, extra: Partial<Offer> = {}): Offer => ({
  shop, offerId: `${shop}-1`, ean: '5702017595672', title: 'X', url: `https://${shop}.cz/x`, price, listPrice: null, shipping: 0,
  inStock: true, isNew: true, brand: null, image: null, category: null, coupon: null, ...extra,
});

describe('evaluate() on the sample feeds', () => {
  const c = evaluate(offers, prev);
  it('finds exactly the three expected deals', () => {
    expect(c.map((x) => [x.reason, x.offer.shop, x.offer.offerId, x.pct])).toEqual([
      // most trustworthy kind first (comparison across shops), then drops since the last check;
      // within a kind % × √(Kč saved): 15 % off 9 490 Kč beats 17 % off a cheaper set
      ['next_offer', 'legenio', 'L75290', 15],
      ['next_offer', 'legenio', 'L42171', 17],
      ['last_check', 'alza', 'JBL520', 21],
    ]);
  });
  it('LEGO 42172: 7 990 Kč vs next offer 9 490 Kč from 4 shops, opened box excluded', () => {
    const lego = c.find((x) => x.offer.offerId === 'L75290')!;
    expect(lego).toMatchObject({ total: 799000, compPrice: 949000, shopsCompared: 4, nextShop: 'pompo', sameDelivery: true });
  });
  it('skips implausible gaps (likely a different pack)', () => {
    expect(c.find((x) => x.offer.ean === '4006381442770')).toBeUndefined();
  });
  it('needs at least 3 shops for a next-offer claim', () => {
    expect(c.find((x) => x.offer.ean === '8806094215038')).toBeUndefined();
  });
  it('is deterministic (idempotent re-runs)', () => {
    expect(evaluate(offers, prev)).toEqual(c);
  });
});

describe('thresholds', () => {
  it('15 % passes, 14 % does not', () => {
    expect(evaluate([offer('a', 85000), offer('b', 100000), offer('c', 110000)], {})).toHaveLength(1);
    expect(evaluate([offer('a', 86000), offer('b', 100000), offer('c', 110000)], {})).toHaveLength(0);
  });
  it('last check needs 20 %', () => {
    const o = offer('a', 80000, { ean: null });
    expect(evaluate([o], { 'a:a-1': { price: 100000, shipping: 0, seenAt: '' } })).toHaveLength(1);
    expect(evaluate([{ ...o, price: 80100 }], { 'a:a-1': { price: 100000, shipping: 0, seenAt: '' } })).toHaveLength(0);
  });
  it('out of stock cheapest offer never wins', () => {
    expect(evaluate([offer('a', 50000, { inStock: false }), offer('b', 100000), offer('c', 100000)], {})).toHaveLength(0);
  });
  it('delivery counts: cheap item with expensive delivery is not a deal', () => {
    expect(evaluate([offer('a', 84000, { shipping: 20000 }), offer('b', 100000), offer('c', 100000)], {})).toHaveLength(0);
  });
  it('defaults match the brief', () => expect([THRESHOLDS.nextOfferPct, THRESHOLDS.lastCheckPct]).toEqual([15, 20]));
});

describe('snapshot', () => {
  it('stores the price after coupon and the delivery', () => {
    const s = nextSnapshot([offer('a', 10000, { coupon: { code: 'X', amount: 1000, percent: null, included: false } })], 'T');
    expect(s['a:a-1']).toEqual({ price: 9000, shipping: 0, seenAt: 'T' });
  });
});

it('compares item prices for the entire group when a delivery quote is unknown', () => {
  const best = offer('a', 80000, { shipping: 9000 });
  const result = evaluate([best, offer('b', 100000, { shipping: null }), offer('c', 110000)], {});
  expect(result[0]).toMatchObject({ total: 80000, compPrice: 100000, pct: 20, sameDelivery: false });
  expect(evaluate([offer('a', 90000, { shipping: null }), offer('b', 100000, { shipping: 20000 }), offer('c', 125000)], {})).toHaveLength(0);
});

it('quarantines only unchanged verified legacy listings before ranking and snapshots', () => {
  const item = offer('4kids', 119900, { ean: '8595582246103', image: 'https://img.4kids.cz/Images/4kids/x.jpg' });
  expect(isStaleListing(item)).toBe(true);
  expect(isStaleListing({ ...item, price: 170900 })).toBe(false);
  expect(isStaleListing({ ...item, image: 'https://www.4kids.cz/user/shop/big/x.jpg' })).toBe(false);
  expect(isStaleListing({ ...item, shop: 'bambule' })).toBe(false);
  expect(isStaleListing({ ...item, ean: '8595582244901' })).toBe(false);
});
