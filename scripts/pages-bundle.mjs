// Turns dist/ into a Cloudflare Pages deployment: dist/_worker.js (the API Worker) + dist/_routes.json,
// so only /api/* and /go/* invoke code; every page stays a free static asset.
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
const headersFile = path.join(ROOT, 'dist/_headers');
if (!fs.existsSync(headersFile)) {
  fs.writeFileSync(
    headersFile,
    `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n\n/_astro/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/img/p/*\n  Cache-Control: public, max-age=2592000\n`,
  );
}
console.log(`pages bundle: _worker.js ${(fs.statSync(path.join(ROOT, 'dist/_worker.js')).size / 1024).toFixed(0)} KB, _routes.json`);
