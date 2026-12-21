// Round-trip visual comparison: measures our pages and diffs them against reference measurements.
// Usage: node scripts/visual-compare.mjs <refMeasure.json> [baseUrl] [outDir] [label]
// The reference file and screenshots stay outside the repository (local comparison only).
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const [refFile, base = 'http://localhost:8787', out = 'shots', label = 'r2'] = process.argv.slice(2);
if (!refFile) throw new Error('usage: visual-compare.mjs <refMeasure.json> [baseUrl] [outDir] [label]');
const ref = JSON.parse(fs.readFileSync(refFile, 'utf8'));
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });

const box = (b) => (b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) } : null);
const rows = [];
function cmp(view, name, ours, theirs, { pos = true, note } = {}) {
  if (!ours || !theirs || theirs.w == null) return;
  const d = { x: ours.x - theirs.x, y: ours.y - theirs.y, w: ours.w - theirs.w, h: ours.h - theirs.h };
  const keys = pos ? ['x', 'y', 'w', 'h'] : ['w', 'h'];
  const worst = Math.max(...keys.map((k) => Math.abs(d[k])));
  rows.push({ view, name, ours: keys.map((k) => ours[k]).join('/'), ref: keys.map((k) => theirs[k]).join('/'), worst, note: worst > 4 ? note : undefined });
}

async function measure(w, h, path, fn) {
  const mobile = w < 768;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, locale: 'cs-CZ', timezoneId: 'Europe/Prague' });
  const page = await ctx.newPage();
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${out}/${path === '/' ? 'home' : 'detail'}-${w}-${label}.png` });
  const m = await page.evaluate(fn);
  await ctx.close();
  return m;
}

const homeFn = () => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y + scrollY, w: b.width, h: b.height }; };
  const q = (s, root = document) => root.querySelector(s);
  const c = q('article.card');
  return {
    header: r(q('.hdr')), search: r(q('.search input')), h1: r(q('.hero h1')), h1sub: r(q('.hero .lead')), side: r(q('.side-box')),
    card: r(c), imgbox: r(q('.card-img', c)), img: r(q('.card-img img, .card-img .noimg', c)), title: r(q('.card-title', c)),
    price: r(q('.price', c)), vote: r(q('.vote', c)), temp: r(q('.temp', c)), time: r(q('.head-chips .chip', c)),
    docW: document.documentElement.scrollWidth,
  };
};
for (const [w, h] of [[1363, 936], [1024, 768], [390, 844]]) {
  const o = await measure(w, h, '/', homeFn);
  const t = ref[`home-${w}`];
  const c = t.cards[0];
  const v = `úvod ${w}`;
  cmp(v, 'hlavička', box(o.header), t.header);
  cmp(v, 'H1', box(o.h1), t.h1, { pos: false, note: 'náš nadpis je kratší (1 řádek)' });
  cmp(v, 'vyhledávání (šířka/výška)', box(o.search), t.search, { pos: false, note: 'šířka = zbytek řádku po českých popiscích tlačítek' });
  // our first card sits higher/lower when our H1 wraps differently; compare positions relative to the card
  const rel = (b) => b && o.card && { x: b.x - o.card.x, y: b.y - o.card.y, w: b.w, h: b.h };
  const relT = (b) => b && c.card && { x: b.x - c.card.x, y: b.y - c.card.y, w: b.w, h: b.h };
  cmp(v, 'karta (šířka/výška)', box(o.card), c.card, { pos: false, note: 'výška podle délky titulku a popisu' });
  rows.push({ view: v, name: 'karta: y na stránce', ours: Math.round(o.card.y), ref: c.card.y, worst: Math.abs(Math.round(o.card.y) - c.card.y), note: 'závisí na délce H1 (naše 1 řádek, předloha 2 na mobilu)' });
  cmp(v, 'karta › fotka', box(rel(o.img)), relT(c.img));
  cmp(v, 'karta › hlasování', box(rel(o.vote)), relT(c.vote));
  cmp(v, 'karta › teplota', box(rel(o.temp)), relT(c.temp));
  const tl = (b) => b && { x: b.x, y: b.y, w: b.w, h: 0 };
  cmp(v, 'karta › titulek (x, y, šířka)', box(tl(rel(o.title))), tl(relT(c.title)));
  rows.push({ view: v, name: 'karta › titulek: řádky', ours: Math.round(o.title.h / parseFloat(c.title.lh)), ref: Math.round(c.title.h / parseFloat(c.title.lh)), worst: 0, note: 'počet řádků podle textu' });
  // price sits right under the title in both: compare the offset from the title's bottom edge and the left edge
  const under = (p, t) => p && t && { x: p.x - t.x, y: p.y - (t.y + t.h), w: 0, h: p.h };
  cmp(v, 'karta › cena (pod titulkem, výška)', box(under(o.price, o.title)), under(c.price, c.title));
  cmp(v, 'karta › chip s časem (výška)', { ...box(o.time), w: 0, x: 0, y: 0 }, { ...c.time, w: 0, x: 0, y: 0 });
  cmp(v, 'karta › chip s časem (pravý okraj)', { x: Math.round(o.time.x + o.time.w - o.card.x - o.card.w), y: 0, w: 0, h: 0 }, { x: c.time.x + c.time.w - c.card.x - c.card.w, y: 0, w: 0, h: 0 });
  if (w >= 1024) {
    const sideContent = t.sidebar && { x: t.sidebar.x + 8, y: t.sidebar.y + 8, w: t.sidebar.w - 8, h: 0 };
    if (o.side && sideContent) cmp(v, 'boční panel (x, šířka)', { ...box(o.side), y: 0, h: 0 }, { ...sideContent, y: 0, h: 0 });
  }
}

const detailFn = () => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y + scrollY, w: b.width, h: b.height }; };
  const q = (s) => document.querySelector(s);
  return { h1: r(q('main h1')), price: r(q('main .price')), vote: r(q('main .vote')), img: r(q('main .gallery img, main .d-img img')), h1fs: getComputedStyle(q('main h1')).fontSize };
};
const detailPath = process.env.DETAIL ?? '/akce/lego-technic-mclaren-p1-42172-3-893-dilku-1001/';
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const o = await measure(w, h, detailPath, detailFn);
  const t = ref[`detail-${w}`];
  const v = `detail ${w}`;
  const rel = (b) => b && o.vote && { x: b.x - o.vote.x, y: b.y - o.vote.y, w: b.w, h: b.h };
  const relT = (b) => b && t.vote && { x: b.x - t.vote.x, y: b.y - t.vote.y, w: b.w, h: b.h };
  cmp(v, 'hlasování (x, velikost)', { ...box(o.vote), y: 0 }, { ...t.vote, y: 0 });
  cmp(v, 'cena vůči hlasování (x)', { ...box(rel(o.price)), y: 0, w: 0, h: 0 }, { ...relT(t.price), y: 0, w: 0, h: 0 });
  rows.push({ view: v, name: 'nadpis: písmo', ours: o.h1fs, ref: '(měřeno na wrapperu)', worst: 0 });
}
await browser.close();

const lines = ['| Pohled | Prvek | Naše (x/y/w/h) | Předloha | Max. rozdíl px | Stav |', '|---|---|---|---|---:|---|'];
for (const r of rows) lines.push(`| ${r.view} | ${r.name} | ${r.ours} | ${r.ref} | ${r.worst} | ${r.note ? `obsah: ${r.note}` : r.worst <= 4 ? '✓' : r.worst <= 8 ? '≈ (≤ 8)' : '✗'} |`);
fs.writeFileSync(`${out}/compare-${label}.md`, lines.join('\n') + '\n');
console.log(lines.join('\n'));
