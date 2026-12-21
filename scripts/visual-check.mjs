// Visual check: screenshots + geometry of our listing at the reference viewports.
// Usage: node scripts/visual-check.mjs [baseUrl] [outDir] [label]
// Prints the same metrics that docs/design-audit.md lists for the reference, so the two can be compared.
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:4400';
const out = process.argv[3] ?? 'shots';
const label = process.argv[4] ?? 'now';
fs.mkdirSync(out, { recursive: true });
const VPS = [[1363, 936], [1440, 900], [1024, 768], [390, 844], [360, 800], [320, 700]];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
const report = {};
for (const [w, h] of VPS) {
  const mobile = w < 768;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, locale: 'cs-CZ', timezoneId: 'Europe/Prague' });
  const page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${out}/home-${w}-${label}.png` });
  report[w] = await page.evaluate(() => {
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y + scrollY), w: Math.round(b.width), h: Math.round(b.height) }; };
    const q = (s, root = document) => root.querySelector(s);
    const cards = [...document.querySelectorAll('article.card')].slice(0, 2);
    const fs = (el) => el && `${getComputedStyle(el).fontSize}/${getComputedStyle(el).lineHeight}`;
    return {
      docW: document.documentElement.scrollWidth,
      header: r(q('.hdr')), logo: r(q('.logo img')), search: r(q('.search input')), h1: r(q('.hero h1')), h1fs: fs(q('.hero h1')),
      lead: r(q('.hero .lead')), heroEnd: r(q('.hero'))?.h + r(q('.hero'))?.y, side: r(q('.side-box')),
      cards: cards.map((c) => ({ card: r(c), img: r(q('.card-img img, .card-img .noimg', c)), vote: r(q('.vote', c)), chip: r(q('.head-chips .chip', c)), title: r(q('.card-title', c)), titleFs: fs(q('.card-title', c)), price: r(q('.price', c)), cta: r(q('.cta', c)) })),
      overflow: [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && getComputedStyle(e).position !== 'fixed' && !e.closest('.subnav-in, .tabs, dialog')).slice(0, 5).map((e) => e.className || e.tagName),
    };
  });
  await ctx.close();
}
fs.writeFileSync(`${out}/metrics-${label}.json`, JSON.stringify(report, null, 1));
for (const [w, m] of Object.entries(report)) {
  const c = m.cards[0] ?? {};
  const c2 = m.cards[1] ?? {};
  console.log(`${w}: docW ${m.docW} | header ${m.header?.h} | h1 y${m.h1?.y} ${m.h1fs} | heroEnd ${m.heroEnd} | card1 ${c.card?.x},${c.card?.y} ${c.card?.w}x${c.card?.h} | img ${c.img?.x},${c.img?.y} ${c.img?.w} | vote ${c.vote?.x},${c.vote?.y} | title ${c.title?.x},${c.title?.y} ${c.titleFs} | price y${c.price?.y} | cta ${c.cta?.w}x${c.cta?.h} | card2 y${c2.card?.y} | side ${m.side ? `${m.side.x},${m.side.y} ${m.side.w}` : '-'} | overflow ${m.overflow.join(',') || 'none'}`);
}
await browser.close();
