import type { APIRoute } from 'astro';
import { CATEGORIES } from '@/data/catalog';
import { BUILD_NOW, DEALS, dealPath } from '@/lib/deals';
import { isLive } from '@/lib/ranking';
import { shopBySlug } from '@/data/catalog';

/**
 * Live deals for the alert preview and the in-browser alert check: public fields only (what every listing shows).
 * o = discount in % against the comparison price, computed exactly like the server-side alert rule.
 */
export const GET: APIRoute = () => {
  const parent = (c: string) => CATEGORIES.find((x) => x.slug === c)?.parent;
  const rows = DEALS.filter((d) => isLive(d, BUILD_NOW)).map((d) => {
    const cp = d.comparison?.price ?? null;
    const same = !!d.comparison?.sameDelivery;
    let o: number | null = null;
    if (d.price != null && cp && !(same && d.shipping == null)) {
      const comparable = d.price + (same ? d.shipping! : 0);
      if (cp > comparable) o = Math.floor((100 * (cp - comparable)) / cp);
    }
    return { i: d.id, t: d.title, c: [d.category, parent(d.category)].filter(Boolean), p: d.price, o, h: dealPath(d), s: shopBySlug(d.shop)?.name ?? '', a: d.createdAt, k: d.kind };
  });
  return new Response(JSON.stringify({ at: BUILD_NOW.toISOString(), deals: rows }), { headers: { 'content-type': 'application/json; charset=utf-8' } });
};
