// Download product photos from feed image URLs and store them as square WebP (contain, white background)
// in two sizes: 200 px (mobile / 1×) and 400 px (desktop 2×). Usage:
//   node scripts/fetch-images.mjs <list.json> [outDir]
// list.json = [{ "key": "lego-42172", "url": "https://image.alza.cz/..." }]
// Only hosts from feeds we use are allowed; size and time are capped; private addresses are refused by host allow-list.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ALLOWED = [/(^|\.)alza\.cz$/, /(^|\.)bscom\.cz$/, /(^|\.)myshoptet\.com$/, /(^|\.)sevt\.cz$/, /(^|\.)legenio\.cz$/, /(^|\.)pompo\.cz$/, /(^|\.)smarty\.cz$/];
const MAX_BYTES = 8 * 1024 * 1024;

const [listFile, outDir = 'public/img/p'] = process.argv.slice(2);
if (!listFile) {
  console.error('usage: node scripts/fetch-images.mjs <list.json> [outDir]');
  process.exit(2);
}
const list = JSON.parse(await fs.readFile(listFile, 'utf8'));
await fs.mkdir(outDir, { recursive: true });

async function fetchCapped(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !ALLOWED.some((re) => re.test(u.hostname))) throw new Error(`host not allowed: ${u.hostname}`);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(u, { signal: ctrl.signal, redirect: 'error', headers: { 'user-agent': 'Mozilla/5.0 (zlevnilo image fetch)' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const len = Number(res.headers.get('content-length') || 0);
    if (len > MAX_BYTES) throw new Error('too large');
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) throw new Error('too large');
    return buf;
  } finally {
    clearTimeout(t);
  }
}

let ok = 0;
for (const { key, url } of list) {
  if (!/^[a-z0-9-]+$/.test(key)) throw new Error(`bad key ${key}`);
  try {
    const src = await fetchCapped(url);
    // Trim near-white borders so different products look similarly large, then pad back to a square.
    const trimmed = await sharp(src).flatten({ background: '#ffffff' }).trim({ threshold: 12 }).toBuffer();
    for (const size of [200, 400]) {
      const inner = Math.round(size * 0.92);
      await sharp(trimmed)
        .resize(inner, inner, { fit: 'contain', background: '#ffffff' })
        .extend({ top: (size - inner) >> 1, bottom: size - inner - ((size - inner) >> 1), left: (size - inner) >> 1, right: size - inner - ((size - inner) >> 1), background: '#ffffff' })
        .webp({ quality: 78 })
        .toFile(path.join(outDir, `${key}-${size}.webp`));
    }
    ok++;
  } catch (e) {
    console.error(`skip ${key}: ${e.message}`);
  }
}
console.log(`images: ${ok}/${list.length}`);
