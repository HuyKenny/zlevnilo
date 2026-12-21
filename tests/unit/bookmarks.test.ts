import { afterEach, expect, it, vi } from 'vitest';
import { readBookmarks, toggleBookmark } from '../../src/client/bookmarks';

afterEach(() => vi.unstubAllGlobals());
it('keeps only local deal links, deduplicates and removes them', () => {
  let value = JSON.stringify([{ path: 'https://example.org/', title: 'X' }]);
  vi.stubGlobal('localStorage', { getItem: () => value, setItem: (_: string, v: string) => { value = v; } });
  expect(readBookmarks()).toEqual([]);
  expect(toggleBookmark('/akce/lego-1/', 'LEGO')).toBe(true);
  expect(readBookmarks()).toHaveLength(1);
  expect(toggleBookmark('/akce/lego-1/', 'LEGO')).toBe(false);
  expect(readBookmarks()).toHaveLength(0);
  expect(() => toggleBookmark('//invalid/', 'X')).toThrow();
});
it('propagates a storage failure instead of confirming the save', () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw Error('quota'); } });
  expect(() => toggleBookmark('/akce/lego-1/', 'LEGO')).toThrow('quota');
});
