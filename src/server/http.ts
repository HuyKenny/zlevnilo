export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_URL: string;
  MAIL_MODE?: string; // 'log' (default, local outbox) | 'off' | 'resend' | 'emailit'
  MAIL_FROM?: string;
  RESEND_API_KEY?: string;
  EMAILIT_API_KEY?: string;
  CRON_SECRET?: string; // bearer token for /api/cron/* (called by the nightly GitHub Actions run)
  ADMIN_EMAILS?: string;
  SESSION_SECRET?: string; // HMAC key for unsubscribe links; set as a secret in production
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const SECURITY_HEADERS: Record<string, string> = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-robots-tag': 'noindex',
};

export function json(data: unknown, status = 200, extra: HeadersInit = {}): Response {
  const h = new Headers({ 'content-type': 'application/json; charset=utf-8', ...SECURITY_HEADERS });
  new Headers(extra).forEach((v, k) => h.append(k, v));
  return new Response(JSON.stringify(data), { status, headers: h });
}

export function redirect(location: string, status = 302, extra: HeadersInit = {}): Response {
  const h = new Headers({ location, ...SECURITY_HEADERS });
  new Headers(extra).forEach((v, k) => h.append(k, v));
  return new Response(null, { status, headers: h });
}

export function cookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (req.headers.get('cookie') ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function setCookie(name: string, value: string, maxAge: number, secure: boolean): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

/**
 * CSRF guard for every state-changing request: JSON body only (forms from other sites cannot send it
 * without a CORS preflight we never answer) and, when the browser sends Origin, it must be ours.
 */
export function assertSameOrigin(req: Request, env: Env) {
  const origin = req.headers.get('origin');
  const self = new URL(req.url).origin;
  const app = new URL(env.APP_URL).origin;
  if (origin && origin !== self && origin !== app) throw new HttpError(403, 'Požadavek z jiného webu byl odmítnut.');
  const ct = req.headers.get('content-type') ?? '';
  if (!ct.toLowerCase().startsWith('application/json')) throw new HttpError(415, 'Očekáván JSON.');
}

export async function body<T = unknown>(req: Request, limit = 16_384): Promise<T> {
  const text = await req.text();
  if (text.length > limit) throw new HttpError(413, 'Požadavek je příliš velký.');
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(400, 'Neplatný JSON.');
  }
}

export const now = () => new Date().toISOString();

export async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomToken(bytes = 32): string {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function hmac(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Hash of the client IP for rate limits; the raw address is never stored. */
export async function ipKey(req: Request): Promise<string> {
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  return (await sha256(`zl-ip:${ip}`)).slice(0, 24);
}
