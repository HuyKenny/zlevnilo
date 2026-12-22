import { describe, expect, it } from 'vitest';
import { ALL_BANNERS, bannerClickUrl, type Banner } from '../../src/lib/ads.ts';
import { SHOPS } from '../../src/data/catalog.ts';

const b = (go: string): Banner => ({ id: 'cj-1', shop: 'x', w: 300, h: 250, src: '/img/ads/cj-1.webp', go });

describe('sidebar banners', () => {
  it('adds a sub-id naming the banner to our tracked links', () => {
    expect(bannerClickUrl(b('https://www.kqzyfj.com/click-101965333-17067701-1747070441000'))).toBe('https://www.kqzyfj.com/click-101965333-17067701-1747070441000?sid=zl-cj-1');
    expect(bannerClickUrl({ ...b('https://ehub.cz/system/scripts/click.php?a_aid=052443b7&a_bid=7c29fb83'), id: 'eh-7c29fb83' })).toBe('https://ehub.cz/system/scripts/click.php?a_aid=052443b7&a_bid=7c29fb83&data1=zl-eh-7c29fb83');
  });
  it('refuses links that are not ours', () => {
    expect(bannerClickUrl(b('https://www.kqzyfj.com/click-999-17067701-1'))).toBeNull();
    expect(bannerClickUrl(b('https://ehub.cz/system/scripts/click.php?a_aid=other&a_bid=1'))).toBeNull();
    expect(bannerClickUrl(b('https://evil.example/click-101965333-1'))).toBeNull();
    expect(bannerClickUrl(b('not a url'))).toBeNull();
  });
  it('every curated banner is a tracked link of a non-adult catalog shop with its image', async () => {
    const fs = await import('node:fs');
    const shops = new Map(SHOPS.map((s) => [s.slug, s]));
    expect(ALL_BANNERS.length).toBeGreaterThan(50);
    for (const x of ALL_BANNERS) {
      expect(bannerClickUrl(x), x.id).not.toBeNull();
      expect(shops.get(x.shop)?.adult, x.id).toBeFalsy();
      expect(fs.existsSync(`public${x.src}`), x.src).toBe(true);
    }
  });
});
