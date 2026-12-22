import { describe, expect, it } from 'vitest';
import { boost, bump, emptyProfile, fatigue, interest, noteClick, noteSeen, topKeys } from '../../src/client/ad-profile';

describe('ad interest profile', () => {
  it('adds up and halves in two weeks', () => {
    const p = emptyProfile();
    bump(p, 's', 'alza', 1, 100);
    bump(p, 's', 'alza', 3, 100);
    expect(interest(p, 's', 'alza', 100)).toBe(4);
    expect(interest(p, 's', 'alza', 114)).toBeCloseTo(2);
    bump(p, 's', 'alza', 1, 114);
    expect(interest(p, 's', 'alza', 114)).toBeCloseTo(3);
  });

  it('boosts banners of shops and categories the visitor cares about, capped', () => {
    const p = emptyProfile();
    expect(boost(p, 'alza', 'elektronika', 10)).toBe(1);
    bump(p, 's', 'alza', 30, 10);
    bump(p, 'c', 'elektronika', 30, 10);
    expect(boost(p, 'alza', 'elektronika', 10)).toBe(3.25);
    expect(boost(p, 'notino', 'elektronika', 10)).toBe(1.75);
  });

  it('keeps the strongest 40 entries and lists the top ones', () => {
    const p = emptyProfile();
    for (let i = 0; i < 50; i++) bump(p, 's', `s${i}`, i, 1);
    expect(Object.keys(p.s)).toHaveLength(40);
    expect(p.s.s0).toBeUndefined();
    expect(topKeys(p, 's', 1, 1, 3)).toEqual(['s49', 's48', 's47']);
    expect(topKeys(p, 's', 1, 100, 3)).toEqual([]);
  });

  it('caps how often one banner is shown and rests a clicked one', () => {
    const p = emptyProfile();
    expect(fatigue(p, 'eh-1', 5)).toBe(1);
    noteSeen(p, 'eh-1', 5);
    noteSeen(p, 'eh-1', 5);
    expect(fatigue(p, 'eh-1', 5)).toBeCloseTo(0.7);
    noteSeen(p, 'eh-1', 5);
    expect(fatigue(p, 'eh-1', 5)).toBeCloseTo(0.49);
    expect(fatigue(p, 'eh-1', 6)).toBe(1); // a new day
    noteSeen(p, 'eh-2', 6);
    expect(p.seen['eh-1']).toBeUndefined(); // yesterday's counts are dropped
    noteClick(p, 'eh-2', 6);
    expect(fatigue(p, 'eh-2', 7)).toBe(0.5);
    expect(fatigue(p, 'eh-2', 9)).toBe(1);
  });
});
