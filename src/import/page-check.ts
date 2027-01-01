/**
 * Is the product page still there? Shop feeds keep products the shop no longer sells (4kids, 21. 12. 2026: retired LEGO
 * sets at old prices whose pages answer 404 or redirect to the category). A deal must lead to a page where it can be bought.
 * Only a clear answer counts: blocked (403/429), failing (5xx) or slow shops stay "unknown" and their deals are kept.
 */
export type PageState = 'ok' | 'gone' | 'moved' | 'price' | 'unknown';

const norm = (p: string) => decodeURIComponent(p).replace(/\/+$/, '').toLowerCase();

/** `moved` = redirected away from the product to some other page (a listing, the homepage). */
export function classifyPage(orig: string, status: number, finalUrl: string): PageState {
  if (status === 404 || status === 410) return 'gone';
  if (!status || status >= 400) return 'unknown';
  let a: URL, b: URL;
  try {
    a = new URL(orig);
    b = new URL(finalUrl);
  } catch {
    return 'unknown';
  }
  const from = norm(a.pathname);
  const to = norm(b.pathname);
  if (from === to || !from) return 'ok';
  if (!to) return 'moved'; // the homepage
  const last = from.split('/').pop() ?? '';
  if (last && to.includes(last)) return 'ok'; // same slug, other folder or a suffix
  const ids = last.match(/\d{4,}/g) ?? [];
  if (ids.some((id) => to.includes(id))) return 'ok'; // renamed product keeping its id
  return 'moved';
}

const amount = (s: string) => Number(s.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));

/**
 * Does the page contradict the feed price (haléře, before a coupon)? Some feeds send prices without VAT or lower than the
 * shop charges (leifheit-online and deeplove, 1. 1. 2027), and then every product looks like a deal. Only clear evidence
 * counts: the page states a machine-readable price above ours and ours is nowhere on it, or ours is the price without VAT.
 */
export function contradictsPrice(html: string, price: number): boolean {
  const own = price / 100;
  const near = (x: number) => Math.abs(x - own) <= Math.max(1.01, own * 0.015);
  const text = html.replace(/&nbsp;|&#160;|&#xa0;/gi, ' ');
  const stated = [...text.matchAll(/(?:"(?:price|lowPrice|highPrice)"\s*:\s*"?|itemprop="price"[^>]{0,80}?content="|product:price:amount"\s+content=")(\d+(?:[.,]\d+)?)/g)].map((m) => amount(m[1]!)).filter((x) => x > 1);
  const plain = text.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');
  const shown = [...plain.matchAll(/(?<![\d.,])(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:,(\d{1,2}))?\s*(?:Kč|CZK|,-)/g)].map((m) => amount(`${m[1]}.${m[2] ?? 0}`));
  if (!stated.length) return shown.some((x) => near(x) && [1.21, 1.12].some((vat) => shown.some((y) => Math.abs(y - x * vat) <= Math.max(0.9, x * 0.001)))) && !shown.some((x) => near(x) && Number.isInteger(x) && x === own);
  if (stated.some(near) || shown.some(near) || !stated.some((x) => x > own * 1.03)) return false;
  // prices written in a way we do not read ("1 099" without a currency, data attributes) still count as found
  const digits = String(Math.round(own));
  return !new RegExp(`(?<!\\d)(?:${digits}|${digits.replace(/\B(?=(\d{3})+$)/g, '[ .\u00a0\u202f]')})(?!\\d)`).test(text);
}

/** `price` in haléře: the page must not contradict it (see contradictsPrice). */
export async function checkPage(url: string, price?: number, timeoutMs = 15_000): Promise<{ state: PageState; status: number }> {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': 'ZlevniloBot/1.0 (+https://zlevnilo.cz)', accept: 'text/html' },
    });
    const state = classifyPage(url, res.status, res.url || url);
    if (state !== 'ok' || !price) {
      await res.body?.cancel().catch(() => {});
      return { state, status: res.status };
    }
    // the page answered, so a body that breaks off or is not HTML changes nothing
    const html = await res.text().catch(() => '');
    return { state: html.length < 4_000_000 && contradictsPrice(html, price) ? 'price' : 'ok', status: res.status };
  } catch {
    return { state: 'unknown', status: 0 }; // timeout or connection refused
  }
}

/** Runs `fn` over `items` with at most `limit` at a time. */
export async function mapPool<T>(items: readonly T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]!);
  }));
}
