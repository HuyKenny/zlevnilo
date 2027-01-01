import { describe, expect, it } from 'vitest';
import { normalizeGtin, parseMoney } from '../../src/import/money';

describe('parseMoney → haléře, no floats', () => {
  it.each([
    ['7 990,00 CZK', 799000],
    ['7990.00 CZK', 799000],
    ['9249.00 CZK', 924900],
    ['1.299,50 Kč', 129950],
    ['1,299.5', 129950],
    ['7990', 799000],
    ['0 CZK', 0],
    ['0.1', 10],
    ['  149,9 ', 14990],
    // four decimals (originalnipneu, kvalitex feeds): a decimal point, not 18 million Kč
    ['1867,1533', 186715],
    ['2919.8525 CZK', 291985],
    ['10242,7570', 1024276],
    ['1.299', 129900],
    // 1. 1. 2027: a tyre for 3 214 072 Kč was the first deal of the homepage
    ['3214.072', 321407],
    ['12864,145', 1286415],
  ])('%s', (raw, want) => expect(parseMoney(raw)).toBe(want));
  it.each([['899.072', 89907], ['209.500', 20950], ['1299.00', 129900], ['1299', 129900]])('decimal source: %s', (raw, want) => expect(parseMoney(raw, true)).toBe(want));
  it.each([['12.99 EUR'], ['abc'], [''], [null], ['-5'], ['1e9']])('rejects %s', (raw) => expect(parseMoney(raw)).toBeNull());
  it('0.1 + 0.2 style sums stay exact', () => expect(parseMoney('0,10')! + parseMoney('0,20')!).toBe(30));
});

describe('normalizeGtin', () => {
  it('accepts valid EAN-13 and pads/strips to 13', () => {
    expect(normalizeGtin('5702017595672')).toBe('5702017595672');
    expect(normalizeGtin('05702017595672')).toBe('5702017595672');
    expect(normalizeGtin(' 5702017595672 ')).toBe('5702017595672');
  });
  it('rejects wrong checksum, wrong length and zeros', () => {
    expect(normalizeGtin('5702017595671')).toBeNull();
    expect(normalizeGtin('12345')).toBeNull();
    expect(normalizeGtin('0000000000000')).toBeNull();
  });
});
