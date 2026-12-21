import { describe, expect, it } from 'vitest';
import { alertMatches } from '../../src/lib/alert-match';

const d = { id: 1, slug: 's', title: 'LEGO Technic 42172 McLaren P1, 3 893 dílků', category: 'lego', price: 799000, comp_price: 949000 };
const a = (p: Partial<Parameters<typeof alertMatches>[0]>) => ({ query: 'lego', category: null, max_price: null, min_discount: null, ...p });

describe('alertMatches', () => {
  it('all words, any order, without diacritics', () => {
    expect(alertMatches(a({ query: 'mclaren lego' }), d)).toBe(true);
    expect(alertMatches(a({ query: 'dilku' }), d)).toBe(true);
    expect(alertMatches(a({ query: 'lego ferrari' }), d)).toBe(false);
  });
  it('category includes children', () => expect(alertMatches(a({ category: 'hracky' }), d)).toBe(true));
  it('price cap and minimum discount', () => {
    expect(alertMatches(a({ max_price: 800000 }), d)).toBe(true);
    expect(alertMatches(a({ max_price: 700000 }), d)).toBe(false);
    expect(alertMatches(a({ min_discount: 15 }), d)).toBe(true);
    expect(alertMatches(a({ min_discount: 16 }), d)).toBe(false);
  });
});
