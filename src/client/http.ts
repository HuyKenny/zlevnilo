export class ApiError extends Error {
  constructor(public status: number, message: string, public data: Record<string, unknown> = {}) {
    super(message);
  }
}

/** JSON API call; a 401 sends the visitor to the login page and back. */
export async function api<T = Record<string, unknown>>(path: string, body?: unknown, opts: { redirect401?: boolean } = {}): Promise<T> {
  const res = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  });
  if (res.status === 401 && opts.redirect401 !== false) {
    location.href = `/prihlaseni/?next=${encodeURIComponent(location.pathname + location.search)}`;
    throw new ApiError(401, 'Nejdřív se přihlaste.');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new ApiError(res.status, String(data.error ?? `Chyba ${res.status}`), data);
  return data as T;
}

export const kc = (h: number | null | undefined) =>
  h == null ? '' : h === 0 ? 'Zdarma' : `${(h / 100).toLocaleString('cs-CZ', { maximumFractionDigits: 2 }).replace(/\s/g, '\u00a0')}\u00a0Kč`;
export const dt = (iso: string) => new Date(iso).toLocaleString('cs-CZ', { timeZone: 'Europe/Prague', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const dealHref = (d: { slug: string; id?: number; dealId?: number }) => `/akce/${d.slug}-${d.dealId ?? d.id}/`;
