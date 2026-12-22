import BANNERS from '../data/banners.json';
import { CJ_CLICK_HOSTS, CJ_PID, EHUB_AID } from '../data/catalog';

/** Partner banners for the sidebar slot, curated by scripts/fetch-banners.ts. */
export interface Banner { id: string; shop: string; w: number; h: number; src: string; go: string }
export const ALL_BANNERS = BANNERS as Banner[];
const byId = new Map(ALL_BANNERS.map((b) => [b.id, b]));
export const bannerById = (id: string) => byId.get(id);

export { AD_PRIOR, AD_VIEW_SAMPLE } from './ads-config';

/**
 * Tracked click URL of a banner, with a sub-id naming the banner so the networks' sale reports can later say which
 * banner earned money (CJ "sid", eHub "data1"). Null when the stored URL is not one of our tracked links.
 */
export function bannerClickUrl(b: Banner): string | null {
  let u: URL;
  try { u = new URL(b.go); } catch { return null; }
  if (CJ_CLICK_HOSTS.includes(u.hostname) && u.pathname.startsWith(`/click-${CJ_PID}-`)) u.searchParams.set('sid', `zl-${b.id}`);
  else if (u.hostname === 'ehub.cz' && u.pathname === '/system/scripts/click.php' && u.searchParams.get('a_aid') === EHUB_AID) u.searchParams.set('data1', `zl-${b.id}`);
  else return null;
  return u.href;
}
