// Constants of the partner banner slot shared by the build, the worker and the page script (no data imports here,
// so the page script stays small).

/** 1 in AD_VIEW_SAMPLE viewable impressions is sent to the server; the build multiplies the count back. */
export const AD_VIEW_SAMPLE = 4;
/**
 * Prior of the click rate in Thompson sampling, as pseudo-impressions without a click: Beta(1, AD_PRIOR) ≈ 0.5 %.
 * A realistic prior (not Beta(1,1)) keeps a banner with a few views and no click from looking hopeless,
 * and one lucky click from making a banner look like a 50 % winner.
 */
export const AD_PRIOR = 200;
/**
 * Clicks after which a banner's own earnings weigh as much as the network's Kč-per-click figure for its shop.
 * Sales are rare (≈ 1 in 150 banner clicks), so the network figure leads until a banner has real history.
 */
export const AD_VALUE_K = 150;

/** localStorage key of the ad slot's in-browser interest profile (only with the "Reklama" consent). */
export const AD_PROFILE_KEY = 'zl-ad-int';
/** Google Tag Manager container (public id, part of every page). */
export const GTM_ID = 'GTM-P5SGKF6D';
