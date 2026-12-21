/**
 * Is the product page still there? Shop feeds keep products the shop no longer sells (4kids, 21. 12. 2026: retired LEGO
 * sets at old prices whose pages answer 404 or redirect to the category). A deal must lead to a page where it can be bought.
 * Only a clear answer counts: blocked (403/429), failing (5xx) or slow shops stay "unknown" and their deals are kept.
 */
export type PageState = 'ok' | 'gone' | 'moved' | 'unknown';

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

export async function checkPage(url: string, timeoutMs = 15_000): Promise<{ state: PageState; status: number }> {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': 'ZlevniloBot/1.0 (+https://zlevnilo.cz)', accept: 'text/html' },
    });
    await res.body?.cancel().catch(() => {});
    return { state: classifyPage(url, res.status, res.url || url), status: res.status };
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
