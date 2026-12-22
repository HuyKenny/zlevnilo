// The visitor's cookie decision (components/Consent.astro): statistics (Google Analytics via Tag Manager) and ads
// (Google ad signals + our in-browser ad interest profile). Valid six months, then asked again.
// The inline head script in layouts/Base.astro reads the same key for the Consent Mode defaults: keep them in step.
export const CONSENT_KEY = 'zl-consent';
export const CONSENT_VER = 1;
export const CONSENT_VALID_MS = 183 * 86_400_000;

export interface Consent { v: number; stat: 0 | 1; ads: 0 | 1; t: number }

/** The decision, null = not decided (or expired), 'blocked' = storage is off (then nothing is stored or asked). */
export function readConsent(): Consent | null | 'blocked' {
  try {
    const c = JSON.parse(localStorage.getItem(CONSENT_KEY) ?? 'null') as Consent | null;
    return c && c.v === CONSENT_VER && Date.now() - c.t < CONSENT_VALID_MS ? c : null;
  } catch { return 'blocked'; }
}

export function writeConsent(stat: boolean, ads: boolean) {
  try { localStorage.setItem(CONSENT_KEY, JSON.stringify({ v: CONSENT_VER, stat: stat ? 1 : 0, ads: ads ? 1 : 0, t: Date.now() })); } catch { /* storage off */ }
}
