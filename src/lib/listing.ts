import { DEALS, BUILD_NOW } from './deals';
import { SORTS, sortDeals, paginate, PAGE_SIZE, type SortKey } from './ranking';

export function sortedListing(key: SortKey) {
  return sortDeals(DEALS, key, BUILD_NOW);
}

/** getStaticPaths helper: page 1 is the base path, pages 2..n are `${base}${n}/`. */
export function pageParams(total: number) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return Array.from({ length: pages - 1 }, (_, i) => i + 2);
}

export const sortMeta = (key: SortKey) => SORTS.find((s) => s.key === key)!;
export { paginate };
