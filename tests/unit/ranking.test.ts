import { describe, expect, it } from 'vitest';
import { priceOrder, isLive, paginate, popularScore, sortDeals, temperatureOf } from '../../src/lib/ranking';
import type { Deal } from '../../src/lib/types';

const NOW = new Date('2026-12-20T12:00:00Z');
let n = 0;
const deal = (p: Partial<Deal>): Deal => ({
  id: ++n, slug: 's', kind: 'deal', status: 'active', origin: 'community', title: 't', price: 100, shop: 'alza', category: 'lego', author: 'a',
  createdAt: '2026-12-20T10:00:00Z', summary: '', url: 'https://www.alza.cz/', affiliate: false, temperature: 0, votesUp: 0, votesDown: 0, votes24h: 0, comments: 0, ...p,
});

describe('ranking', () => {
  it('temperature = (up − down) × 4', () => expect(temperatureOf(92, 7)).toBe(340));
  it('oblibene decays with age and drops dead deals', () => {
    const fresh = deal({ temperature: 100, votesUp: 30, createdAt: '2026-12-20T11:00:00Z' });
    const old = deal({ temperature: 300, votesUp: 80, createdAt: '2026-12-17T11:00:00Z' });
    const dead = deal({ temperature: 900, votesUp: 300, status: 'expired' });
    expect(sortDeals([old, dead, fresh], 'oblibene', NOW).map((d) => d.id)).toEqual([fresh.id, old.id]);
  });
  it('editorial pick only helps while votes are few', () => {
    const pick = deal({ editorsPick: true, votesUp: 2 });
    const same = deal({ editorsPick: false, votesUp: 2 });
    expect(popularScore(pick, NOW)).toBeGreaterThan(popularScore(same, NOW));
    expect(popularScore({ ...pick, votesUp: 20 }, NOW)).toBe(popularScore({ ...same, votesUp: 20 }, NOW));
  });
  it('a big real saving outranks a small newer one while votes are few', () => {
    const cmp = (price: number, kind: 'next_offer' | 'shop_list' = 'next_offer') => ({ kind, price, sameDelivery: false });
    const lego = deal({ origin: 'import', price: 399900, comparison: cmp(849500), createdAt: '2026-12-20T03:00:00Z' } as Partial<Deal>);
    const small = deal({ origin: 'import', price: 172400, comparison: cmp(204300), createdAt: '2026-12-20T11:50:00Z' } as Partial<Deal>);
    expect(sortDeals([small, lego], 'oblibene', NOW).map((d) => d.id)).toEqual([lego.id, small.id]);
    // community votes still win once they come
    expect(sortDeals([lego, { ...small, temperature: 200, votesUp: 50 }], 'oblibene', NOW)[0]!.id).toBe(small.id);
  });
  it('front page mixes shops and categories, the best deal still leads', () => {
    const tyre = (t: number) => deal({ temperature: t, votesUp: 20, shop: 'pneu', category: 'auto' });
    const tyres = [tyre(100), tyre(96), tyre(92), tyre(88)];
    const other = deal({ temperature: 60, votesUp: 20, shop: 'alza', category: 'lego' });
    const order = sortDeals([...tyres, other], 'oblibene', NOW).map((d) => d.id);
    expect(order[0]).toBe(tyres[0]!.id);
    expect(order[1]).toBe(other.id); // 60 beats the second tyre's 96 × 0.5 × 0.75
    expect(order.slice(2)).toEqual(tyres.slice(1).map((d) => d.id));
  });
  it('affiliate status never changes order', () => {
    const a = deal({ temperature: 50, votesUp: 20, affiliate: true });
    const b = deal({ ...a, id: a.id + 1000, affiliate: false });
    expect(popularScore(a, NOW)).toBe(popularScore(b, NOW));
  });
  it('ties are broken by date then id (stable pagination)', () => {
    const x = deal({ temperature: 10 }), y = deal({ temperature: 10 }), z = deal({ temperature: 10 });
    const order = sortDeals([x, z, y], 'nejzhavejsi', NOW).map((d) => d.id);
    expect(order).toEqual([z.id, y.id, x.id]);
    expect(sortDeals([y, x, z], 'nejzhavejsi', NOW).map((d) => d.id)).toEqual(order);
  });
  it('expired by date is not live', () => expect(isLive(deal({ expiresAt: '2026-12-20T11:59:00Z' }), NOW)).toBe(false));
  it('paginate clamps pages', () => expect(paginate([1, 2, 3], 9, 2)).toEqual({ items: [3], page: 2, pages: 2 }));
});

describe('price order before the first votes', () => {
  it('orders by actual savings, with shop claims separated and expired products omitted', () => {
    const c = { kind: 'next_offer' as const, price: 60000, checkedAt: NOW.toISOString(), sameDelivery: true };
    const x = deal({ price: 40000, shipping: 10000, comparison: c });
    const y = deal({ price: 10000, shipping: 0, comparison: { ...c, price: 16000 } });
    const claim = deal({ price: 10000, comparison: { ...c, sameDelivery: false, kind: 'shop_list' } });
    const closed = deal({ status: 'expired', comparison: c, shipping: 0 });
    const input = [claim,closed,y,x];
    expect(priceOrder(input,'difference',NOW)).toEqual([x,y,claim]);
    expect(priceOrder(input,'ratio',NOW)).toEqual([y,x,claim]);
  });
});
