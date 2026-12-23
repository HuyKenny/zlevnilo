#!/usr/bin/env node
// IndexNow (Bing, Seznam, Yandex…): after a deploy, submit the sitemap URLs that are new or whose lastmod changed
// compared with the sitemap that was live before the deploy. The key is public by design: it is the file
// public/<key>.txt that proves we own the host.
//   node scripts/indexnow.mjs <previous-sitemap.xml>   (missing/empty file = submit everything once)
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const HOST = 'zlevnilo.cz';
const key = readdirSync('public').map((f) => f.match(/^([0-9a-f]{32})\.txt$/)?.[1]).find(Boolean);
if (!key) { console.log('indexnow: no key file in public/, skipped'); process.exit(0); }
const parse = (xml) => new Map([...xml.matchAll(/<loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?/g)].map((m) => [m[1], m[2] ?? '']));
const now = parse(readFileSync('dist/sitemap.xml', 'utf8'));
const prevFile = process.argv[2];
const before = prevFile && existsSync(prevFile) ? parse(readFileSync(prevFile, 'utf8')) : new Map();
const urls = [...now].filter(([u, lm]) => before.get(u) !== lm).map(([u]) => u).slice(0, 10_000);
if (!urls.length) { console.log('indexnow: nothing new'); process.exit(0); }
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key, keyLocation: `https://${HOST}/${key}.txt`, urlList: urls }),
  signal: AbortSignal.timeout(30_000),
}).catch((e) => ({ status: String(e) }));
// 200 = accepted, 202 = accepted while the key is being checked; anything else is logged, never fails the deploy
console.log(`indexnow: ${urls.length} URLs → ${res.status}`);
