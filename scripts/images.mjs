// Copies the product photos of exported deals into public/img/p/<key>-200.webp and -400.webp, so pages never hotlink
// multi-megabyte shop images. Runs after scripts/export-deals.mjs; idempotent (existing files are reused).
// Safety: https only, public hosts only, 8 MB / 20 s per image, images only (sharp decodes or the photo is dropped).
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
  const u = new URL(url);
  if (u.protocol !== 'https:' || !isPublicHost(u.hostname)) throw new Error('host not allowed');
  const res = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'ZlevniloBot/1.0 (+https://zlevnilo.cz)' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!isPublicHost(new URL(res.url).hostname)) throw new Error('redirect to a non-public host');
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > MAX) throw new Error('too big');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX) throw new Error('too big');
  return buf;
}

const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
fs.mkdirSync(OUT, { recursive: true });
let made = 0, reused = 0, failed = 0;
for (const d of data.deals) {
  if (typeof d.image !== 'string' || !d.image.startsWith('https://')) continue;
  const key = crypto.createHash('sha1').update(d.image).digest('hex').slice(0, 16);
  const base = path.join(OUT, key);
  if (fs.existsSync(`${base}-400.webp`)) {
    d.image = `/img/p/${key}`;
    reused++;
    continue;
  }
  try {
    const src = await download(d.image);
    for (const size of [200, 400]) {
      await sharp(src, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize(size, size, { fit: 'contain', background: '#ffffff' })
        .flatten({ background: '#ffffff' })
        .webp({ quality: 78 })
        .toFile(`${base}-${size}.webp`);
    }
    d.image = `/img/p/${key}`;
    made++;
  } catch (e) {
    console.warn(`image skipped for deal ${d.id}: ${e.message}`);
    d.image = null; // a broken or unsafe photo becomes the neutral placeholder, never a hotlink
    failed++;
  }
}
fs.writeFileSync(FILE, JSON.stringify(data, null, 1));
console.log(`images: ${made} new, ${reused} reused, ${failed} skipped`);
