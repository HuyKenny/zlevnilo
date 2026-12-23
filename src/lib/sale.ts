import { BUILD_NOW, FEED, USING_SAMPLE } from './deals';
import { isLive, saving } from './ranking';
import { percentOff } from './format';
import { monthYear } from './coupons';
import type { Deal } from './types';

/** /vyprodej/: live deals with at least this discount against a checked comparison, biggest discount first. */
export const SALE_MIN_PCT = 30;
/** Below this many deals the page would be thin: it stays noindex and out of the menu and the sitemap. */
const SALE_MIN_DEALS = 10;

const pctOf = (d: Deal) => {
  const v = saving(d);
  const pct = v && d.comparison ? percentOff(v.amount, d.comparison.price) : null;
  return pct !== null && pct <= 95 ? pct : null; // the same plausibility cap as the facet stats
};

export const saleDeals: Deal[] = FEED
  .filter((d) => d.kind !== 'coupon' && isLive(d, BUILD_NOW) && (pctOf(d) ?? 0) >= SALE_MIN_PCT)
  .map((d) => ({ d, pct: pctOf(d)! }))
  .sort((a, b) => b.pct - a.pct || b.d.temperature - a.d.temperature || b.d.createdAt.localeCompare(a.d.createdAt))
  .map((x) => x.d);

export const saleIndexable = !USING_SAMPLE && saleDeals.length >= SALE_MIN_DEALS;

/**
 * The season people search for: "povánoční výprodeje" from 20 Dec to the end of January (with the year of that
 * Christmas), "zimní" in February, "letní" from mid-June to August, otherwise plain "výprodeje". Same URL all year.
 */
export function saleSeason(now = BUILD_NOW): { name: string; lead: string } {
  const m = now.getMonth(), day = now.getDate(), y = now.getFullYear();
  if ((m === 11 && day >= 20) || m === 0) return { name: `Povánoční výprodeje ${m === 0 ? y - 1 : y}`, lead: 'Povánoční slevy z českých e-shopů' };
  if (m === 1) return { name: `Zimní výprodeje ${y}`, lead: 'Zimní výprodeje z českých e-shopů' };
  if ((m === 5 && day >= 15) || m === 6 || m === 7) return { name: `Letní výprodeje ${y}`, lead: 'Letní výprodeje z českých e-shopů' };
  return { name: 'Výprodeje', lead: 'Výprodeje z českých e-shopů' };
}

export function saleMeta() {
  const s = saleSeason();
  const max = saleDeals.length ? pctOf(saleDeals[0]!) : null;
  const upTo = max ? `slevy až −${max} %` : 'největší slevy';
  return {
    name: s.name,
    title: /\d{4}$/.test(s.name) ? `${s.name}: ${upTo}` : `${s.name}: ${upTo} (${monthYear()})`,
    h1: s.name,
    lead: `${s.lead}: jen zboží zlevněné aspoň o ${SALE_MIN_PCT} %, seřazené od největší slevy. U každé akce uvádíme, s jakou cenou ji srovnáváme.`,
    description: `${saleDeals.length} produktů ve výprodeji se slevou ${SALE_MIN_PCT}–${max ?? SALE_MIN_PCT} %. Srovnáváme s dalšími obchody a s historií cen, aktualizace několikrát denně.`,
    max,
  };
}
