// The ad personalisation question (components/AdConsent.astro). The answer is stored with its date; "n" deletes
// the interest profile at once.
import { AD_CONSENT_KEY, AD_PROFILE_KEY } from '../lib/ads-config';

const box = document.querySelector<HTMLElement>('[data-ad-consent]');
const stored = (): string | null => { try { return localStorage.getItem(AD_CONSENT_KEY); } catch { return 'n'; } };

function sameSiteReferrer(): boolean {
  try { return !!document.referrer && new URL(document.referrer).origin === location.origin; } catch { return false; }
}

function open(withState: boolean) {
  if (!box) return;
  const state = box.querySelector<HTMLElement>('[data-adc-state]');
  if (state) {
    const v = stored();
    state.hidden = !withState || !v;
    state.textContent = v?.startsWith('y') ? 'Teď: povoleno.' : 'Teď: nepovoleno.';
  }
  box.hidden = false;
}

if (box) {
  for (const b of box.querySelectorAll<HTMLButtonElement>('[data-adc]')) {
    b.addEventListener('click', () => {
      const yes = b.dataset.adc === 'y';
      try {
        localStorage.setItem(AD_CONSENT_KEY, `${yes ? 'y' : 'n'}:${new Date().toISOString().slice(0, 10)}`);
        if (!yes) localStorage.removeItem(AD_PROFILE_KEY);
      } catch { /* storage off: nothing is remembered either way */ }
      box.hidden = true;
    });
  }
  if (stored() === null && sameSiteReferrer() && document.querySelector('[data-ad]')) open(false);
}
for (const b of document.querySelectorAll<HTMLElement>('[data-ad-settings]')) {
  b.addEventListener('click', (e) => { e.preventDefault(); open(true); });
}
