// Cookie bar (components/Consent.astro) + Google Tag Manager. Consent Mode v2: the inline head script in
// layouts/Base.astro sets the defaults from the stored decision (denied until the visitor agrees); here the bar
// updates them, and gtm.js is loaded for everyone, but late (first interaction, or 3.5 s after load) so it does not
// slow down phones. Tags in the container must respect consent (Google's own tags do; others need a consent trigger).
import { GTM_ID } from '../lib/ads-config';
import { AD_PROFILE_KEY } from '../lib/ads-config';
import { readConsent, writeConsent } from './consent-state';

type W = Window & { dataLayer: unknown[]; gtag: (...a: unknown[]) => void };
const w = window as unknown as W;
w.dataLayer = w.dataLayer || [];
w.gtag = w.gtag || function gtag() { w.dataLayer.push(arguments); }; // eslint-disable-line prefer-rest-params

let loaded = false;
function loadGtm() {
  if (loaded) return;
  loaded = true;
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
  document.head.appendChild(s);
}
for (const e of ['pointerdown', 'keydown', 'touchstart', 'scroll']) addEventListener(e, loadGtm, { once: true, passive: true });
if (document.readyState === 'complete') setTimeout(loadGtm, 3500); else addEventListener('load', () => setTimeout(loadGtm, 3500));

const g = (on: boolean) => (on ? 'granted' : 'denied');
function apply(stat: boolean, ads: boolean) {
  w.gtag('consent', 'update', { analytics_storage: g(stat), ad_storage: g(ads), ad_user_data: g(ads), ad_personalization: g(ads) });
  if (!ads) { try { localStorage.removeItem(AD_PROFILE_KEY); } catch { /* storage off */ } }
  if (!stat) {
    const host = location.hostname.replace(/^www\./, '');
    for (const c of document.cookie.split(';')) {
      const n = (c.split('=')[0] ?? '').trim();
      if (n === '_ga' || n.startsWith('_ga_') || n === '_gid' || n.startsWith('_gat')) {
        for (const d of ['', `; domain=${host}`, `; domain=.${host}`]) document.cookie = `${n}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d}`;
      }
    }
  }
}

const bar = document.querySelector<HTMLElement>('[data-consent]');
const q = <T extends HTMLElement>(s: string) => bar?.querySelector<T>(s) ?? null;
function show(expanded: boolean) {
  if (!bar) return;
  const c = readConsent();
  const cur = c && c !== 'blocked' ? c : null;
  q<HTMLInputElement>('[data-cc-stat]')!.checked = !!cur?.stat;
  q<HTMLInputElement>('[data-cc-ads]')!.checked = !!cur?.ads;
  q('[data-cc-set]')!.hidden = !expanded;
  q('[data-cc="save"]')!.hidden = !expanded;
  q('[data-cc="settings"]')!.hidden = expanded;
  bar.hidden = false;
}
function decide(stat: boolean, ads: boolean) {
  writeConsent(stat, ads);
  apply(stat, ads);
  w.dataLayer.push({ event: 'consent_update', consent_statistics: stat, consent_ads: ads });
  if (bar) bar.hidden = true;
}

if (readConsent() === null) {
  const open = () => show(false);
  if ('requestIdleCallback' in window) requestIdleCallback(open, { timeout: 1500 }); else setTimeout(open, 800);
}
bar?.addEventListener('keydown', (e) => { if (e.key === 'Escape') decide(false, false); });

document.addEventListener('click', (e) => {
  const t = (e.target as Element | null)?.closest?.<HTMLElement>('[data-cc],[data-consent-open],a[href^="/go/"]');
  if (!t) return;
  if (t.tagName === 'A') {
    // outbound click for GTM (the server-side count in /go/ stays the source of truth)
    const path = new URL((t as HTMLAnchorElement).href).pathname;
    const card = t.closest<HTMLElement>('[data-shop]');
    w.dataLayer.push({
      event: 'click_shop',
      link_type: path.startsWith('/go/ad/') ? 'banner' : path.startsWith('/go/shop/') ? 'shop' : 'deal',
      shop: card?.dataset.shop ?? '',
      deal_id: card?.dataset.deal ?? '',
      with_code: t.hasAttribute('data-copy'),
      link_path: path,
    });
    return;
  }
  if (t.hasAttribute('data-consent-open')) { e.preventDefault(); show(true); return; }
  const a = t.dataset.cc;
  if (a === 'all') decide(true, true);
  else if (a === 'none') decide(false, false);
  else if (a === 'settings') show(true);
  else if (a === 'save') decide(!!q<HTMLInputElement>('[data-cc-stat]')?.checked, !!q<HTMLInputElement>('[data-cc-ads]')?.checked);
});
