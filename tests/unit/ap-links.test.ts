import { describe, expect, it } from 'vitest';
import { apLink, trackedLink } from '../../src/lib/url.ts';
import { SHOPS } from '../../src/data/catalog.ts';
import type { Shop } from '../../src/lib/types.ts';

const shop = (deep: 'sub_id5' | 'deep_link' | null): Shop => ({ slug: 'x', name: 'X', domain: 'x.cz', hosts: ['www.x.cz'], ap: { o: '123', deep } });

describe('AffiliatePort links', () => {
  it('puts the product page into the deep-link parameter, last', () => {
    expect(apLink(shop('sub_id5'), 'https://www.x.cz/p?a=1')).toBe('https://tracking.affiliateport.eu/click?o=123&a=5453&sub_id5=https%3A%2F%2Fwww.x.cz%2Fp%3Fa%3D1');
    expect(apLink(shop('deep_link'), 'https://www.x.cz/p')).toBe('https://tracking.affiliateport.eu/click?o=123&a=5453&deep_link=https%3A%2F%2Fwww.x.cz%2Fp');
  });
  it('offers without deep links get the bare offer link', () => {
    expect(apLink(shop(null), 'https://www.x.cz/p')).toBe('https://tracking.affiliateport.eu/click?o=123&a=5453');
    expect(apLink({}, 'https://www.x.cz/p')).toBeNull();
  });
  it('accepts only our partner id and the shop’s own offer', () => {
    const s = SHOPS.find((x) => x.ap?.deep);
    if (!s) return; // no AffiliatePort shop with deep links in the catalog
    const page = `https://${s.hosts[0]}/produkt`;
    const go = apLink(s, page)!;
    expect(trackedLink(go, page)).toBe(go);
    expect(trackedLink(go.replace('a=5453', 'a=1'), page)).toBeNull();
    expect(trackedLink(go.replace(`o=${s.ap!.o}`, 'o=1'), page)).toBeNull();
    expect(trackedLink(apLink(s, 'https://evil.example/')!, page)).toBeNull();
    expect(trackedLink(`${apLink({ ap: { ...s.ap!, deep: null } })}&x=1`, page)).toBeNull();
  });
});
