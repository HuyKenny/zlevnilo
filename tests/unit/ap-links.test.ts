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

describe('AffiliatePort feeds', () => {
  it('unwraps click links of AffiliatePort and of the networks its feeds come from', async () => {
    const { unwrapTracked } = await import('../../scripts/fetch-feeds.ts');
    const page = 'https://www.lego.com/cs-cz/product/x-2000409';
    expect(unwrapTracked(`https://tracking.affiliateport.eu/click?o=1&a=2&deep_link=${encodeURIComponent(page)}`)).toBe(page);
    expect(unwrapTracked(`https://click.linksynergy.com/link?id=X&offerid=1&type=15&murl=${encodeURIComponent(page)}`)).toBe(page);
    expect(unwrapTracked(`https://www.awin1.com/cread.php?awinmid=1&ued=${encodeURIComponent(page)}`)).toBe(page);
    expect(unwrapTracked('https://www.awin1.com/pclick.php?p=1&a=2&m=3')).toBe('https://www.awin1.com/pclick.php?p=1&a=2&m=3');
  });
  it('takes PRICE when a Heureka item has no PRICE_VAT but says CZK', async () => {
    const { heurekaItem } = await import('../../src/import/parse.ts');
    const base = { ITEM_ID: '1', PRODUCTNAME: 'LEGO sada', URL: 'https://www.lego.com/cs-cz/product/a-1', IMGURL: 'https://www.lego.com/a.jpg' };
    expect(heurekaItem({ ...base, PRICE: '8999', CURRENCY: 'CZK' }, 'lego')?.price).toBe(899900);
    expect(heurekaItem({ ...base, PRICE: '8999', CURRENCY: 'EUR' }, 'lego')).toBeNull();
    expect(heurekaItem({ ...base, PRICE: '8999' }, 'lego')).toBeNull();
  });
});

describe('medicines are never deals', () => {
  it('matches the pharmacies’ medicine categories, not supplements or medical devices', async () => {
    const { isMedicine } = await import('../../src/import/parse.ts');
    expect(isMedicine('E-shop &gt; Volně prodejné léky &gt; Léky na bolest')).toBe(true);
    expect(isMedicine('Léčiva > Na bolest svalů a kloubů')).toBe(true);
    expect(isMedicine('Health > Medicine &amp; Drugs')).toBe(true);
    expect(isMedicine('E-shop &gt; Doplňky stravy a výživa &gt; Vitamíny')).toBe(false);
    expect(isMedicine('E-shop &gt; Zdravotnické potřeby &gt; Zdravotnické prostředky')).toBe(false);
    expect(isMedicine(null)).toBe(false);
  });

  it('recognises prescription categories, which are never imported', async () => {
    const { isPrescription } = await import('../../src/import/parse.ts');
    expect(isPrescription('Léky > Léky vázané na lékařský předpis')).toBe(true);
    expect(isPrescription('Léky na recept')).toBe(true);
    expect(isPrescription('E-shop &gt; Volně prodejné léky &gt; Léky na bolest')).toBe(false);
    expect(isPrescription('Knihy > Kuchařky > Knihy na recepty')).toBe(false);
  });
});
