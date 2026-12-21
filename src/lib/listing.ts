import { DEALS, BUILD_NOW } from './deals';
import { SORTS, isLive, priceOrder, sortDeals, paginate, PAGE_SIZE, type SortKey } from './ranking';

const live = DEALS.filter(d => isLive(d, BUILD_NOW));
export const priceMode = live.length > 0 && live.every(d => d.votesUp + d.votesDown === 0);
const curated = live.some(d => d.editorsPick);
const priceLabels = [
  { label: 'Výběr', title: curated ? 'Tipy redakce' : 'Výběr nabídek', lead: curated ? 'Nejdřív tipy redakce, poté další aktuální nabídky.' : 'Nejdřív nabídky s porovnanou cenou včetně dopravy.' },
  { label: 'Úspora v Kč', title: 'Největší rozdíl v korunách', lead: 'Nejdřív porovnání mezi obchody, pak poklesy cen a nakonec slevy z ceníku.' },
  { label: 'Sleva v %', title: 'Největší rozdíl v procentech', lead: 'Řadíme podle procent v každé skupině. Přednost má srovnání mezi obchody.' },
];
export const listingTabs = SORTS.map((tab,i) => priceMode ? { ...tab, ...priceLabels[i] } : tab);

export function sortedListing(key: SortKey) {
  if (priceMode) {
    if (key === 'nejzhavejsi') return priceOrder(live, 'difference', BUILD_NOW);
    if (key === 'trendy') return priceOrder(live, 'ratio', BUILD_NOW);
    if (key === 'oblibene' && !curated) return priceOrder(live, 'ratio', BUILD_NOW)
      .sort((a,b) => Number(!!b.comparison?.sameDelivery) - Number(!!a.comparison?.sameDelivery));
  }
  return sortDeals(DEALS, key, BUILD_NOW);
}

/** getStaticPaths helper: page 1 is the base path, pages 2..n are `${base}${n}/`. */
export function pageParams(total: number) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return Array.from({ length: pages - 1 }, (_, i) => i + 2);
}

export const sortMeta = (key: SortKey) => listingTabs.find((s) => s.key === key)!;
export { paginate };
