import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHOPS } from '../../src/data/catalog.ts';
import { ourLink, stripTracking, trackedLink, unwrapTracked } from '../../src/lib/url.ts';
import { dealTarget } from '../../src/server/links.ts';

const ehubShop = SHOPS.find((s) => s.ehub && !s.linkParams)!;
const dgShop = SHOPS.find((s) => s.dg && !s.ehub && !s.linkParams && !s.ap?.deep)!;
const alza = SHOPS.find((s) => s.linkParams)!;

describe('links pasted into a new deal', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('drops tracking and other publishers’ parameters, keeps the product ones', () => {
    expect(stripTracking('https://www.x.cz/p?id=5&utm_source=kuponmat&a_aid=abc&a_bid=1&dognet=1&gclid=z&awc=1_2&color=red#top')).toBe('https://www.x.cz/p?id=5&color=red');
  });

  it('unwraps click links of networks and other sites, one step at a time', () => {
    const page = 'https://www.x.cz/p?id=1';
    expect(unwrapTracked(`https://ehub.cz/system/scripts/click.php?a_aid=other&a_bid=1&desturl=${encodeURIComponent(page)}`)).toBe(page);
    expect(unwrapTracked(`https://www.awin1.com/cread.php?awinmid=1&awinaffid=2&ued=${encodeURIComponent(page)}`)).toBe(page);
    expect(unwrapTracked(`https://prf.hn/click/camref:1/destination:${encodeURIComponent(page)}`)).toBe(page);
    expect(unwrapTracked(`https://some-tracker.example/c?url=${encodeURIComponent(page)}`)).toBe(page);
    // a shop's own page is never unwrapped, even with a URL in its parameters
    const own = `https://${ehubShop.hosts[0]}/search?url=${encodeURIComponent(page)}`;
    expect(unwrapTracked(own)).toBe(own);
  });

  it('turns another publisher’s eHub link into our deep link to the same product', async () => {
    const page = `https://${ehubShop.hosts[0]}/produkt-123`;
    const t = await dealTarget(`https://ehub.cz/system/scripts/click.php?a_aid=someoneelse&a_bid=${ehubShop.ehub}&desturl=${encodeURIComponent(page + '?utm_source=kuponmat')}`);
    expect(t).toMatchObject({ url: page, shop: { slug: ehubShop.slug }, shopKey: ehubShop.slug, redirector: false });
    const go = ourLink(t.shop!, t.url)!;
    expect(go).toContain('a_aid=052443b7');
    expect(trackedLink(go, t.url)).toBe(go);
  });

  it('gives Dognet shops our channel and Alza our own program parameters', async () => {
    const page = `https://${dgShop.hosts[0]}/p`;
    const t = await dealTarget(`https://go.dognet.com/?chid=foreign1&url=${encodeURIComponent(page)}`);
    expect(ourLink(t.shop!, t.url)).toBe(`https://go.dognet.com/?chid=pcou97un&url=${encodeURIComponent(page)}`);
    const a = await dealTarget(`https://${alza.hosts[0]}/produkt-d1.htm?idp=1111&banner_id=2&utm_medium=x`);
    expect(a.url).toBe(`https://${alza.hosts[0]}/produkt-d1.htm`);
    const go = new URL(ourLink(a.shop!, a.url)!);
    for (const [k, v] of Object.entries(alza.linkParams!)) expect(go.searchParams.get(k)).toBe(v);
  });

  it('keeps a shop outside our programs, clean and without a link of ours', async () => {
    const t = await dealTarget('https://www.nejaky-obchod.cz/zbozi/1?a_aid=cizi&a_bid=9&utm_campaign=x&variant=2');
    expect(t).toMatchObject({ url: 'https://www.nejaky-obchod.cz/zbozi/1?variant=2', shop: null, shopKey: 'nejaky-obchod.cz', redirector: false });
  });

  it('follows a shortener to the shop, and refuses links that still go through another site', async () => {
    const page = `https://${ehubShop.hosts[0]}/produkt-9`;
    const fetchMock = vi.fn(async () => new Response(null, { status: 301, headers: { location: `https://ehub.cz/system/scripts/click.php?a_aid=x&a_bid=1&desturl=${encodeURIComponent(page)}` } }));
    vi.stubGlobal('fetch', fetchMock);
    const t = await dealTarget('https://bit.ly/abc');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(t.url).toBe(page);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('page', { status: 200 })));
    expect((await dealTarget('https://www.heureka.cz/produkt/')).redirector).toBe(true);
    expect((await dealTarget('https://zlevnilo.cz/go/123')).redirector).toBe(true);
  });
});
