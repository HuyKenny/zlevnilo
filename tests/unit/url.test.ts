import { describe, expect, it } from 'vitest';
import { isPublicHost, normalizeUrl, safeNext, shopForUrl } from '../../src/lib/url';

describe('normalizeUrl (duplicate check)', () => {
  it('drops tracking, www, fragment and trailing slash; sorts params', () => {
    expect(normalizeUrl('https://www.legenio.cz/lego-42172/?utm_source=fb&b=2&a=1#x')).toBe('https://legenio.cz/lego-42172?a=1&b=2');
    expect(normalizeUrl('http://legenio.cz/lego-42172')).toBe('https://legenio.cz/lego-42172');
  });
  it('rejects non-http(s), credentials and internal hosts', () => {
    for (const u of ['javascript:alert(1)', 'ftp://a.cz/x', 'https://user:pw@alza.cz/', 'http://127.0.0.1/', 'http://localhost:8787/', 'http://[::1]/', 'http://2130706433/', 'http://intranet/']) expect(normalizeUrl(u)).toBeNull();
  });
});

describe('SSRF guard', () => {
  it.each(['alza.cz', 'www.alza.cz', 'feeds.example.com'])('public %s', (h) => expect(isPublicHost(h)).toBe(true));
  it.each(['localhost', '10.0.0.1', '169.254.169.254', 'metadata.google.internal', 'printer.local', '::1', 'x'])('blocked %s', (h) => expect(isPublicHost(h)).toBe(false));
});

describe('/go/ allow-list and login redirect', () => {
  it('maps only tracked shop hosts', () => {
    expect(shopForUrl('https://www.alza.cz/x')?.slug).toBe('alza');
    expect(shopForUrl('https://alza.cz.evil.com/x')).toBeUndefined();
  });
  it('next= stays on the site', () => {
    expect(safeNext('/akce/x-1/')).toBe('/akce/x-1/');
    for (const n of ['//evil.com', 'https://evil.com', '/\\evil.com', 42]) expect(safeNext(n)).toBe('/');
  });
});
