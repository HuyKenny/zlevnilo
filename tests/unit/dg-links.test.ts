import { describe, expect, it } from 'vitest';
import { dgLink, trackedLink } from '../../src/lib/url.ts';
import { SHOPS } from '../../src/data/catalog.ts';
import { unwrapTracked } from '../../scripts/fetch-feeds.ts';

describe('Dognet links', () => {
  it('wraps the page into our channel link, homepage when none', () => {
    expect(dgLink({ dg: { c: '1' }, domain: 'x.cz' }, 'https://www.x.cz/p?a=1')).toBe('https://go.dognet.com/?chid=pcou97un&url=https%3A%2F%2Fwww.x.cz%2Fp%3Fa%3D1');
    expect(dgLink({ dg: { c: '1' }, domain: 'x.cz' })).toBe('https://go.dognet.com/?chid=pcou97un&url=https%3A%2F%2Fx.cz%2F');
    expect(dgLink({ domain: 'x.cz' }, 'https://www.x.cz/')).toBeNull();
  });
  it('accepts only our channel and a page of the same Dognet shop', () => {
    const s = SHOPS.find((x) => x.dg);
    if (!s) return; // no Dognet shop in the catalog yet
    const page = `https://${s.hosts[0]}/produkt`;
    const go = dgLink(s, page)!;
    expect(trackedLink(go, page)).toBe(go);
    expect(trackedLink(go.replace('chid=pcou97un', 'chid=other'), page)).toBeNull();
    expect(trackedLink(dgLink(s, 'https://evil.example/')!, page)).toBeNull();
    expect(trackedLink(`${go}&x=1`, page)).toBeNull();
    const other = SHOPS.find((x) => !x.dg && x.slug !== s.slug)!;
    expect(trackedLink(go, `https://${other.hosts[0]}/p`)).toBeNull();
  });
  it('feeds that already carry Dognet links give back the shop page', () => {
    expect(unwrapTracked('https://go.dognet.com/?chid=abc&url=https%3A%2F%2Fwww.x.cz%2Fp')).toBe('https://www.x.cz/p');
  });
});
