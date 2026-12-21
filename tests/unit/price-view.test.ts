import { describe, expect, it } from 'vitest';
import { priceView } from '../../src/lib/price-view';
import type { Deal } from '../../src/lib/types';

const NOW = new Date('2026-12-20T12:00:00Z');
const NB = '\u00a0';
const base: Deal = {
  id: 1, slug: 's', kind: 'deal', status: 'active', origin: 'community', title: 'LEGO', price: 799000, shop: 'legenio', category: 'lego', author: 'a',
  createdAt: '2026-12-20T11:36:00Z', summary: '', url: 'https://www.legenio.cz/', affiliate: true, temperature: 340, votesUp: 92, votesDown: 7, votes24h: 0, comments: 0,
};

describe('priceView', () => {
  it('next offer: "jinde" + note with the number of shops, never struck through', () => {
    const v = priceView({ ...base, shipping: 0, comparison: { kind: 'next_offer', price: 949000, shopsCompared: 4, nextShop: 'pompo', checkedAt: '2026-12-20T11:40:00Z', sameDelivery: true } }, NOW);
    expect(v).toMatchObject({ price: `7${NB}990${NB}Kč`, struck: null, refText: `jinde 9${NB}490${NB}Kč`, badge: `−15${NB}%`, shipping: 'Zdarma' });
    expect(v.note).toContain(`ze${NB}4${NB}sledovaných obchodů včetně dopravy`);
  });
  it('shop list price is struck through and labelled as the shop claim', () => {
    const v = priceView({ ...base, comparison: { kind: 'shop_list', price: 949000, checkedAt: NOW.toISOString() } }, NOW);
    expect(v.struck).toBe(`9${NB}490${NB}Kč`);
    expect(v.note).toContain('Sleva uvedená obchodem');
  });
  it('sameDelivery compares totals', () => {
    const v = priceView({ ...base, price: 99900, shipping: 7900, comparison: { kind: 'last_check', price: 137800, checkedAt: NOW.toISOString(), sameDelivery: true } }, NOW);
    expect(v.badge).toBe(`−21${NB}%`);
    expect(v.note).toContain(`300${NB}Kč včetně dopravy`);
  });
  it('unknown shipping is omitted, zero price is "Zdarma", coupon without price has no price', () => {
    expect(priceView({ ...base, shipping: null }, NOW).shipping).toBeNull();
    expect(priceView({ ...base, price: 0 }, NOW).price).toBe('Zdarma');
    expect(priceView({ ...base, price: null, kind: 'coupon' }, NOW).price).toBeNull();
  });
  it('a reference that is not higher never produces a badge', () => {
    expect(priceView({ ...base, comparison: { kind: 'shop_list', price: 799000, checkedAt: NOW.toISOString() } }, NOW).badge).toBeNull();
  });
});

it('shows delivered amount separately and refuses an incomplete total comparison', () => {
  const row: Deal = { ...base, price: 42900, shipping: 4900, comparison: { kind: 'next_offer', price: 59800, checkedAt: NOW.toISOString(), sameDelivery: true } };
  expect(priceView(row, NOW)).toMatchObject({ delivered: `478${NB}Kč`, badge: `−20${NB}%` });
  expect(priceView({ ...row, shipping: null }, NOW)).toMatchObject({ delivered: null, badge: null, note: null });
});
