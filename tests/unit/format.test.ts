import { describe, expect, it } from 'vitest';
import { fold, formatCzk, formatDateTime, percentOff, relativeTime, slugify, typo } from '../../src/lib/format';

const NB = '\u00a0';
describe('cs-CZ formatting', () => {
  it('formats haléře with NBSP groups and currency', () => {
    expect(formatCzk(799000)).toBe(`7${NB}990${NB}Kč`);
    expect(formatCzk(129950)).toBe(`1${NB}299,50${NB}Kč`);
    expect(formatCzk(0, { zeroAsFree: true })).toBe('Zdarma');
  });
  it('percentOff floors and never shows a fake discount', () => {
    expect(percentOff(799000, 949000)).toBe(15);
    expect(percentOff(100, 100)).toBeNull();
  });
  it('relative time is Czech', () => {
    expect(relativeTime('2026-12-20T11:36:00Z', new Date('2026-12-20T12:00:00Z'))).toBe(`Před${NB}24${NB}min`);
  });
  it('dates use Europe/Prague', () => {
    expect(formatDateTime('2026-12-20T23:30:00Z')).toContain('21.');
  });
  it('typo glues one-letter prepositions and numbers', () => {
    expect(typo('3 893 dílků v sadě s kostkami')).toBe(`3${NB}893${NB}dílků v${NB}sadě s${NB}kostkami`);
  });
  it('fold/slugify strip diacritics', () => {
    expect(fold('Žluťoučký KŮŇ')).toBe('zlutoucky kun');
    expect(slugify('LEGO Technic McLaren P1 42172, 3 893 dílků')).toBe('lego-technic-mclaren-p1-42172-3-893-dilku');
  });
});

describe('clipWords', () => {
  it('keeps short text and cuts long text at a word boundary', async () => {
    const { clipWords } = await import('@/lib/format');
    expect(clipWords('Krátký název', 60)).toBe('Krátký název');
    const out = clipWords('PALSAR7 Photon LED Mask Pink Cloud ošetřující LED maska na obličej a krk', 40);
    expect(out.length).toBeLessThanOrEqual(40);
    expect(out).toBe('PALSAR7 Photon LED Mask Pink Cloud');
    expect(clipWords('Slevy, akce, výprodeje, kódy', 13)).toBe('Slevy, akce');
  });
});
