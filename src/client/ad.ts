// Partner banner slot (components/AdSlot.astro): picks one banner per slot and page view by expected earnings per view.
// score = (click rate drawn from Beta(1 + clicks, AD_PRIOR + views − clicks)) × (Kč a click is worth, from the build)
//         × (the visitor's interest in the shop/category, with their consent) × (frequency cap)
// The Thompson draw keeps exploring: untested banners still win often (wide distribution), banners with many views
// and no click rarely do. The value term moves the slot toward banners that earn, not just those that get clicked.
import { AD_PRIOR, AD_VIEW_SAMPLE } from '../lib/ads-config';
import { boost, bump, fatigue, loadProfile, noteClick, noteSeen, saveProfile, today, topKeys, type Profile } from './ad-profile';

type Row = [id: string, w: number, h: number, clicks: number, views: number, shop: string, value: number, shopSlug: string, cat: string];

/** Standard normal (Box–Muller). */
function normal(): number {
  let u = 0;
  while (u === 0) u = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
}

/** Gamma(shape ≥ 1, 1) by Marsaglia–Tsang. */
function gamma(k: number): number {
  const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number, v: number;
    do { x = normal(); v = 1 + c * x; } while (v <= 0);
    v = v * v * v;
    const u = Math.random();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

const beta = (a: number, b: number) => { const x = gamma(a); return x / (x + gamma(b)); };

function pick(rows: Row[], p: Profile | null, t: number, taken: Set<string>): Row | undefined {
  let best: Row | undefined, top = -1;
  for (const r of rows) {
    if (taken.has(r[0])) continue;
    const clicks = Math.min(r[3], r[4]);
    let s = beta(1 + clicks, AD_PRIOR + Math.max(0, r[4] - clicks)) * (r[6] || 0.01);
    if (p) s *= boost(p, r[7], r[8], t) * fatigue(p, r[0], t);
    if (s > top) { top = s; best = r; }
  }
  return best;
}

/** Counts a viewable impression: half the banner on screen for a second, then 1 in AD_VIEW_SAMPLE is sent. */
function watch(el: HTMLElement, id: string) {
  if (!('IntersectionObserver' in window)) return;
  let timer = 0;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        timer = window.setTimeout(() => {
          io.disconnect();
          if (Math.random() * AD_VIEW_SAMPLE < 1) {
            fetch('/api/ad/view', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => {});
          }
        }, 1000);
      } else window.clearTimeout(timer);
    }
  }, { threshold: 0.5 });
  io.observe(el);
}

let full: Promise<Row[]> | undefined;
/** The full pool (/ads.json), fetched at most once per page and then served from the browser cache. */
const fullPool = () => (full ??= fetch('/ads.json').then((r) => (r.ok ? (r.json() as Promise<Row[]>) : [])).catch(() => []));

function inlinePool(slot: HTMLElement): Row[] | null {
  const el = slot.querySelector('[data-ad-pool]');
  if (!el) return null;
  try { return JSON.parse(el.textContent ?? '[]') as Row[]; } catch { return []; }
}

const save = (p: Profile | null) => { if (p) saveProfile(p); };

async function main() {
  const slots = [...document.querySelectorAll<HTMLElement>('[data-ad]')];
  if (!slots.length) return;
  const t = today();
  const p = loadProfile();

  // what this page says about the visitor: a shop page counts more than a category listing
  const ctx = slots.find((s) => s.dataset.ctxShop || s.dataset.ctxCat);
  if (p && ctx) {
    bump(p, 's', ctx.dataset.ctxShop, 1, t);
    bump(p, 'c', ctx.dataset.ctxCat, ctx.dataset.ctxShop ? 0.5 : 0.3, t);
    save(p);
  }
  // going to a shop through a deal is the strongest signal (classic retargeting: they may not have bought yet)
  if (p) {
    document.addEventListener('click', (e) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="/go/"]');
      if (!a || a.closest('[data-ad]')) return;
      const card = a.closest<HTMLElement>('[data-shop]');
      const shop = card?.dataset.shop ?? ctx?.dataset.ctxShop, cat = card?.dataset.cat ?? ctx?.dataset.ctxCat;
      bump(p, 's', shop, 3, t);
      bump(p, 'c', cat, 1, t);
      save(p);
    });
  }

  const taken = new Set<string>();
  for (const slot of slots) {
    const media = slot.dataset.adMedia;
    if (media && !window.matchMedia(media).matches) continue; // this placement is for another screen size
    const body = slot.querySelector<HTMLElement>('[data-ad-body]');
    if (!body) continue;
    let rows = inlinePool(slot) ?? (await fullPool());
    if (p) {
      // banners of the shops and categories the visitor cares about, also on pages about something else
      const shops = topKeys(p, 's', t, 1, 3), cats = topKeys(p, 'c', t, 2, 2);
      const have = new Set(rows.map((r) => r[7]));
      if (shops.some((s) => !have.has(s)) || cats.length) {
        const ids = new Set(rows.map((r) => r[0]));
        rows = rows.concat((await fullPool()).filter((r) => !ids.has(r[0]) && (shops.includes(r[7]) || cats.includes(r[8]))));
      }
    }
    const maxH = Number(slot.dataset.adMaxh) || Infinity;
    const r = pick(rows.filter((x) => x[2] <= maxH), p, t, taken);
    if (!r) continue;
    taken.add(r[0]);
    const [id, w, h, , , shop] = r;
    const a = document.createElement('a');
    a.href = `/go/ad/${id}`;
    a.target = '_blank';
    a.rel = 'sponsored nofollow noopener';
    a.className = 'ad-link';
    const img = document.createElement('img');
    img.src = `/img/ads/${id}.webp`;
    img.width = w;
    img.height = h;
    img.alt = `${shop} – reklama partnera`;
    img.decoding = 'async';
    if (slot.classList.contains('ad-inline')) img.loading = 'lazy';
    a.append(img);
    if (p) a.addEventListener('click', () => { noteClick(p, id, t); bump(p, 's', r[7], 1, t); save(p); });
    body.replaceChildren(a);
    slot.hidden = false;
    if (p) { noteSeen(p, id, t); save(p); }
    watch(a, id);
  }
}

void main();
