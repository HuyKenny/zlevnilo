import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { capCandidates, evaluate, nextSnapshot, type Snapshot } from '../../src/import/evaluate';
import { dayOf, foldHist, lowWindow, type SnapEntry } from '../../src/import/history';
import type { Offer } from '../../src/import/parse';
import { readSnapshot, writeSnapshot } from '../../src/import/snapshot';

const offer = (shop: string, id: string, price: number, extra: Partial<Offer> = {}): Offer => ({
  shop, offerId: id, title: `Produkt ${id}`, url: `https://${shop}.cz/${id}`, image: null, ean: null, price, listPrice: null,
  shipping: null, inStock: true, isNew: true, brand: null, category: null, description: null, coupon: null, saleEnds: null, ...extra,
} as Offer);
const at = (day: number) => new Date(Date.UTC(2026, 11, 1 + day, 21, 30)).toISOString();

/** Runs the snapshot through `prices` (one per day) the way the nightly import does. */
function history(prices: number[], key = offer('a', '1', 0)): Snapshot {
  let snap: Snapshot = {};
  prices.forEach((p, d) => { snap = nextSnapshot([{ ...key, price: p }], at(d), snap); });
  return snap;
}

describe('price history', () => {
  it('a past out of scale with the price of today is an error of the feed, not a discount', () => {
    const h = { typ: 643143984, days: 7, lo1: 321407200, lo2: 0, blk: 1 };
    expect(foldHist({ price: 321407200, shipping: null, seenAt: at(1), h }, at(2), 321407)).toBeUndefined();
    const ok = { typ: 330000, days: 7, lo1: 321407, lo2: 0, blk: 1 };
    expect(foldHist({ price: 321407200, shipping: null, seenAt: at(1), h: ok }, at(2), 321407)).toBe(ok);
    expect(foldHist({ price: 330000, shipping: null, seenAt: at(1), h: ok }, at(2), 321407)!.days).toBe(8);
  });
  it('folds each day once: a second run on the same day changes nothing', () => {
    const e: SnapEntry = { price: 1000, shipping: null, seenAt: at(0) };
    const h1 = foldHist(e, at(1))!;
    expect(h1).toMatchObject({ typ: 1000, days: 1, lo1: 1000 });
    expect(foldHist({ ...e, seenAt: at(1), h: h1 }, at(1))).toBe(h1);
  });
  it('an average lifted by one wrong day is no discount, a fresh drop is', () => {
    const run = (prices: number[], now: number, extra: Offer[] = []) => evaluate([offer('a', '1', now, { ean: '4548515036627' }), ...extra], history(prices), undefined, undefined, undefined, undefined, { now: at(prices.length) });
    const spiked = [700000, 690000, 2900000, ...Array(6).fill(690000)];
    expect(run(spiked, 400000).length).toBe(1); // really cheaper than ever
    expect(run([...Array(6).fill(1800000), 660000, 660000, 660000], 660000).filter((c) => c.pct >= 50)).toHaveLength(0);
    expect(run(Array(9).fill(1300000), 660000, [offer('b', '9', 700000, { ean: '4548515036627' })])).toHaveLength(0);
    expect(run(Array(9).fill(1300000), 660000)).toHaveLength(1);
  });
  it('typical price follows the daily prices, lowest of the window survives a block change', () => {
    const s = history([1000, 1000, 800, 1000, ...Array(70).fill(1000)]);
    const h = foldHist(s['a:1'], at(75))!;
    expect(h.days).toBe(74);
    expect(h.typ).toBeGreaterThan(985); // the old dip fades out of the typical price
    const w = lowWindow(h, at(75))!;
    expect(w.days).toBeGreaterThanOrEqual(30);
    expect(w.low).toBe(1000); // the 800 is older than both 30-day blocks
    const w2 = lowWindow(foldHist(history([1000, 800, ...Array(20).fill(1000)])['a:1'], at(22)), at(22))!;
    expect(w2.low).toBe(800);
  });
  it('survives the snapshot file', async () => {
    const s = history([1000, 900, 950]);
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zl-')), 's.gz');
    await writeSnapshot(f, s);
    expect(readSnapshot(f)).toEqual(s);
  });
  it('dayOf counts Prague days', () => expect(dayOf('2026-12-01T23:30:00Z')).toBe(dayOf('2026-12-02T10:00:00Z')));
});

describe('evaluate with history', () => {
  const steady = (p: number, days = 20) => history(Array(days).fill(p));
  it('a drop below the typical price counts once a week of history exists, compared with the typical price', () => {
    const prev = steady(100000);
    const [c] = evaluate([offer('a', '1', 75000)], prev, undefined, new Set(), undefined, undefined, { now: at(20) });
    expect(c).toMatchObject({ reason: 'last_check', compPrice: 100000, compDays: 20, pct: 25, lowDays: 20 });
  });
  it('yesterday’s bump is no drop once history exists', () => {
    const prev = history([...Array(19).fill(70000), 100000]); // price raised yesterday, back today
    expect(evaluate([offer('a', '1', 70000)], prev, undefined, new Set(), undefined, undefined, { now: at(20) })).toHaveLength(0);
  });
  it('a struck price that has been the real price for weeks is dropped', () => {
    const prev = steady(60000);
    const o = offer('a', '1', 60000, { listPrice: 100000 });
    expect(evaluate([o], prev, undefined, new Set(), new Map([['a', 0.1]]), undefined, { now: at(20) })).toHaveLength(0);
    // without history it still counts, with lower trust
    const [c] = evaluate([o], {}, undefined, new Set(), new Map([['a', 0.1]]), undefined, { now: at(20) });
    expect(c).toMatchObject({ reason: 'shop_list', why: { trust: 0.5 } });
  });
  it('ranks evidence, lowest price and demand above a bare percentage', () => {
    const ean = (e: string, shop: string, id: string, p: number) => offer(shop, id, p, { ean: e, brand: 'Bosch' });
    const market = [ean('1', 'a', 'm', 300000), ean('1', 'b', 'm', 400000), ean('1', 'c', 'm', 410000)];
    const claim = offer('d', 'x', 30000, { listPrice: 60000 });
    const c = evaluate([...market, claim], {}, undefined, new Set(), new Map([['d', 0.1], ['a', 0], ['b', 0], ['c', 0]]), undefined, { now: at(1), eanShops: () => 12, brandShops: () => 40 });
    expect(c.map((x) => x.reason)).toEqual(['next_offer', 'shop_list']);
    expect(c[0]!.why).toMatchObject({ trust: 1, brand: 1.2 });
  });
  it('caps one category to keep the page varied', () => {
    const c = evaluate(Array.from({ length: 6 }, (_, i) => offer(`s${i}`, `${i}`, 30000, { listPrice: 60000, title: `TV ${i}` })), {}, undefined, new Set(), new Map(Array.from({ length: 6 }, (_, i) => [`s${i}`, 0.1])), undefined, { now: at(1) });
    expect(capCandidates(c, 8, 10, new Set(), () => 'tv', 2)).toHaveLength(2);
  });
});
