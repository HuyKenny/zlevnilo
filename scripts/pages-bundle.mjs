// Turns dist/ into a Cloudflare Pages deployment: dist/_worker.js (the API Worker) + dist/_routes.json,
// so only /api/* and /go/* invoke code; every page stays a free static asset.
import { slugify } from '../src/lib/format.ts';
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
await build({
  entryPoints: [path.join(ROOT, 'src/worker.ts')],
  outfile: path.join(ROOT, 'dist/_worker.js'),
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  minify: true,
  conditions: ['workerd', 'worker', 'browser'],
  mainFields: ['module', 'main'],
  logLevel: 'warning',
});
fs.writeFileSync(path.join(ROOT, 'dist/_routes.json'), JSON.stringify({ version: 1, include: ['/api/*', '/go/*'], exclude: [] }, null, 2));
// security headers for static pages (the Worker sets its own on /api/ and /go/)
// Older builds used the display title in URLs. Retain the immutable D1 slug and redirect its former alias.
const dataFile = path.join(ROOT, 'src/data/generated/deals.json');
if (fs.existsSync(dataFile)) {
  const redirects = [];
  for (const { id, title, slug } of JSON.parse(fs.readFileSync(dataFile, 'utf8')).deals) {
    const alias = slugify(title);
    if (Number.isSafeInteger(id) && slug && /^[a-z0-9-]+$/.test(slug) && alias && alias !== slug) {
      redirects.push(`/akce/${alias}-${id}/ /akce/${slug}-${id}/ 301`);
    }
  }
  if (redirects.length) fs.writeFileSync(path.join(ROOT, 'dist/_redirects'), redirects.join('\n') + '\n');
}
const headersFile = path.join(ROOT, 'dist/_headers');
if (!fs.existsSync(headersFile)) {
  fs.writeFileSync(
    headersFile,
    `/*\n  Strict-Transport-Security: max-age=31536000\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n\n/_astro/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/img/p/*\n  Cache-Control: public, max-age=2592000\n\n/img/shops/*\n  Cache-Control: public, max-age=604800\n\n/img/ads/*\n  Cache-Control: public, max-age=604800\n\n/ads.json\n  Cache-Control: public, max-age=3600\n\n/build-state.txt\n  Cache-Control: no-store\n`,
  );
}
console.log(`pages bundle: _worker.js ${(fs.statSync(path.join(ROOT, 'dist/_worker.js')).size / 1024).toFixed(0)} KB, _routes.json`);
