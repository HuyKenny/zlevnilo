import fs from 'node:fs';
import { isPublicHost } from '../lib/url.ts';

export interface FetchLimits { maxBytes: number; timeoutMs: number; maxRedirects: number }
export const DEFAULT_LIMITS: FetchLimits = { maxBytes: 200 * 1024 * 1024, timeoutMs: 120_000, maxRedirects: 3 };

/**
 * Downloads a feed with SSRF and size/time guards: https only (http allowed for explicit local fixtures),
 * public hostnames only, every redirect re-checked, body streamed with a hard byte cap.
 * `file:` sources (fixtures) are read from disk with the same size cap.
 */
export async function fetchFeed(source: string, limits: FetchLimits = DEFAULT_LIMITS): Promise<string> {
  if (!/^[a-z]+:/i.test(source) || source.startsWith('file:')) {
    const p = source.replace(/^file:(\/\/)?/, '');
    const st = fs.statSync(p);
    if (st.size > limits.maxBytes) throw new Error(`feed too large (${st.size} B)`);
    return fs.readFileSync(p, 'utf8');
  }
  let url = new URL(source);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), limits.timeoutMs);
  try {
    for (let hop = 0; ; hop++) {
      if (url.protocol !== 'https:') throw new Error(`only https feeds are allowed: ${url.protocol}`);
      if (!isPublicHost(url.hostname)) throw new Error(`blocked host: ${url.hostname}`);
      if (url.username || url.password) throw new Error('credentials in URL are not allowed');
      const res = await fetch(url, { redirect: 'manual', signal: ctrl.signal, headers: { 'user-agent': 'ZlevniloFeedBot/1.0', accept: 'application/xml,text/xml;q=0.9,*/*;q=0.1' } });
      if (res.status >= 300 && res.status < 400) {
        if (hop >= limits.maxRedirects) throw new Error('too many redirects');
        const loc = res.headers.get('location');
        if (!loc) throw new Error('redirect without location');
        url = new URL(loc, url);
        continue;
      }
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const len = Number(res.headers.get('content-length') ?? 0);
      if (len > limits.maxBytes) throw new Error(`feed too large (${len} B)`);
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > limits.maxBytes) {
          await reader.cancel();
          throw new Error(`feed exceeded ${limits.maxBytes} B`);
        }
        chunks.push(value);
      }
      return new TextDecoder('utf-8').decode(Buffer.concat(chunks));
    }
  } finally {
    clearTimeout(timer);
  }
}
