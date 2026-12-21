// Copies the product photos of exported deals into public/img/p/<key>-200.webp and -400.webp, so pages never hotlink
// multi-megabyte shop images. Runs after scripts/export-deals.mjs; idempotent (existing files are reused).
// Safety: https only, public hosts only, 8 MB / 20 s per image, images only (sharp decodes or the photo is dropped).
import { setTimeout as delay } from 'node:timers/promises';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { isPublicHost } from '../src/lib/url.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const FILE = path.join(ROOT, 'src/data/generated/deals.json');
const OUT = path.join(ROOT, 'public/img/p');
const MAX = 8 * 1024 * 1024;

async function download(url) {
  try {
    return await fetchPhoto(url);
  } catch (error) {
    if (!['fetch failed', 'HTTP 502', 'HTTP 503', 'HTTP 504'].includes(error.message)) throw error;
    await delay(400);
    return fetchPhoto(url);
  }
}

async function fetchPhoto(url, hops = 0) {
  const u = new URL(url);
  if (hops > 3 || u.protocol !== 'https:' || u.username || u.password || u.port || !isPublicHost(u.hostname)) throw new Error('host not allowed');
  const res = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'ZlevniloBot/1.0 (+https://zlevnilo.cz)' } });
  if ([301,302,303,307,308].includes(res.status) && res.headers.get('location')) {
    await res.body?.cancel();
    return fetchPhoto(new URL(res.headers.get('location'), u).href, hops + 1);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!isPublicHost(new URL(res.url).hostname)) throw new Error('redirect to a non-public host');
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > MAX) throw new Error('too big');
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > MAX) throw new Error('too big');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
fs.mkdirSync(OUT, { recursive: true });
let made = 0, reused = 0, failed = 0;
const keyOf = (u) => crypto.createHash('sha1').update(u).digest('hex').slice(0, 16);
const ready = (u) => [200, 400].every((n) => fs.existsSync(path.join(OUT, `${keyOf(u)}-${n}.webp`)) && fs.statSync(path.join(OUT, `${keyOf(u)}-${n}.webp`)).size > 0);
for (const d of data.deals) {
  // the shop's photo first, then the same product's photos from other partners (filled in by the importer)
  const tries = [d.image, ...(Array.isArray(d.imageMore) ? d.imageMore : [])].filter((u) => typeof u === 'string' && u.startsWith('https://'));
  delete d.imageMore;
  if (!tries.length) continue;
  if (!ready(tries[0])) d.image = tries.find(ready) ?? tries[0]; // a fallback that already worked earlier
  const rest = tries.filter((u) => u !== d.image);
  const key = keyOf(d.image);
  const base = path.join(OUT, key);
  if ([200,400].every(n => fs.existsSync(`${base}-${n}.webp`) && fs.statSync(`${base}-${n}.webp`).size > 0)) {
    d.image = `/img/p/${key}`;
    reused++;
    continue;
  }
  // Keep cached photos for archived deals without repeatedly fetching missing assets.
  if (d.status === 'expired' || d.status === 'soldout') {
    d.image = null;
    continue;
  }
  // first photo that downloads and decodes wins; a broken or unsafe one falls through to the next partner's photo
  let made1 = null, lastError = null;
  for (const u of [d.image, ...rest]) {
    try {
      const buf = await download(u);
      const b = path.join(OUT, keyOf(u));
      for (const size of [200, 400]) {
        await sharp(buf, { limitInputPixels: 40_000_000 })
          .rotate()
          .resize(size, size, { fit: 'contain', background: '#ffffff' })
          .flatten({ background: '#ffffff' })
          .webp({ quality: 78 })
          .toFile(`${b}-${size}.webp`);
      }
      made1 = keyOf(u);
      break;
    } catch (e) {
      lastError = e;
    }
  }
  if (made1) {
    d.image = `/img/p/${made1}`;
    made++;
  } else {
    const e = lastError ?? new Error('unavailable');
    const code = /^[A-Z0-9_]+$/.test(e.cause?.code ?? '') ? e.cause.code : 'unavailable';
    console.warn(`image skipped for deal ${d.id}: ${/^HTTP [0-9]{3}$/.test(e.message) ? e.message : code}`);
    d.image = null; // the neutral placeholder, never a hotlink
    failed++;
  }
}
fs.writeFileSync(FILE, JSON.stringify(data, null, 1));
console.log(`images: ${made} new, ${reused} reused, ${failed} skipped`);
