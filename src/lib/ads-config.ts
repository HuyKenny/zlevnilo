// Constants of the sidebar ad slot shared by the build, the worker and the page script (no data imports here,
// so the page script stays small).

/** 1 in AD_VIEW_SAMPLE viewable impressions is sent to the server; the build multiplies the count back. */
export const AD_VIEW_SAMPLE = 4;
/**
 * Prior of the click rate in Thompson sampling, as pseudo-impressions without a click: Beta(1, AD_PRIOR) ≈ 0.5 %.
 * A realistic prior (not Beta(1,1)) keeps a banner with a few views and no click from looking hopeless,
 * and one lucky click from making a banner look like a 50 % winner.
 */
export const AD_PRIOR = 200;
