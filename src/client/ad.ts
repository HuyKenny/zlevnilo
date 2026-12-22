// Sidebar ad slot (components/AdSlot.astro): picks one banner per page view by Thompson sampling.
// Each banner's click rate is drawn from Beta(1 + clicks, AD_PRIOR + views − clicks) and the highest draw wins:
// untested banners still win often (wide distribution), banners with many views and no click rarely do.
import { AD_PRIOR, AD_VIEW_SAMPLE } from '../lib/ads-config';

type Row = [id: string, w: number, h: number, clicks: number, views: number, shop: string];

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

function pick(rows: Row[]): Row | undefined {
  let best: Row | undefined, top = -1;
  for (const r of rows) {
    const clicks = Math.min(r[3], r[4]);
    const s = beta(1 + clicks, AD_PRIOR + Math.max(0, r[4] - clicks));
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

for (const slot of document.querySelectorAll<HTMLElement>('[data-ad]')) {
  let rows: Row[] = [];
  try { rows = JSON.parse(slot.querySelector('[data-ad-pool]')?.textContent ?? '[]') as Row[]; } catch { /* no pool, no ad */ }
  const r = pick(rows);
  const body = slot.querySelector<HTMLElement>('[data-ad-body]');
  if (!r || !body) continue;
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
  a.append(img);
  body.replaceChildren(a);
  slot.hidden = false;
  watch(a, id);
}
