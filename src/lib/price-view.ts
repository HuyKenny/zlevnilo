import { saving } from './ranking';
import type { Deal } from './types';
import { formatCzk, percentOff, formatDateTime } from './format';
import { shopBySlug } from '@/data/catalog';

export interface PriceView {
  price: string | null;
  delivered: string | null;
  /** Shop's own strike-through price (only kind shop_list). */
  struck: string | null;
  /** Non-struck reference with its source, e.g. "další nabídka 9 490 Kč". */
  refText: string | null;
  refTitle: string | null;
  badge: string | null;
  shipping: string | null;
  /** One sentence explaining the comparison and when it was checked. */
  note: string | null;
  /** "Nejnižší cena za 30 dní": from our own daily checks of this shop, at least two weeks. */
  lowest: string | null;
}

const SHOPS_FORMS = (n: number) => (n === 1 ? 'sledovaného obchodu' : 'sledovaných obchodů');
/** Czech "z" / "ze": "ze 4" (čtyř), "ze 7" (sedmi), otherwise "z". */
const zPrep = (n: number) => (/^[47]\d?$/.test(String(n)) ? 'ze' : 'z');

export function priceView(d: Deal, _now: Date): PriceView {
  const price = d.price === null ? null : formatCzk(d.price);
  let struck: string | null = null;
  let refText: string | null = null;
  let refTitle: string | null = null;
  let badge: string | null = null;
  let note: string | null = null;
  const c = d.comparison;

  // With sameDelivery the reference is a total incl. the cheapest delivery, so compare our total too.
  const value = saving(d);
  const delivered = d.price !== null && d.shipping != null && d.shipping > 0 ? formatCzk(d.price + d.shipping) : null;
  if (c && value) {
    const mine = value.amount;
    const pct = percentOff(mine, c.price);
    const diff = formatCzk(c.price - mine, { zeroAsFree: false });
    const when = formatDateTime(c.checkedAt);
    badge = pct !== null && pct >= 1 ? `−${pct}\u00a0%` : null;
    switch (c.kind) {
      case 'shop_list':
        struck = formatCzk(c.price);
        refTitle = 'Původní cena, kterou uvádí obchod';
        note = `Sleva uvedená obchodem, kontrola ${when}.`;
        break;
      case 'next_offer': {
        const n = c.shopsCompared ?? 0;
        const next = c.nextShop ? shopBySlug(c.nextShop)?.name : null;
        refText = `jinde ${formatCzk(c.price)}`;
        refTitle = `Nejbližší srovnatelná nabídka${next ? ` (${next})` : ''}${c.sameDelivery ? ', včetně nejlevnější dopravy' : ''}`;
        note = `O\u00a0${diff} levnější než další nabídka${n > 1 ? ` ${zPrep(n)}\u00a0${n}\u00a0${SHOPS_FORMS(n)}` : ''}${c.sameDelivery ? ' včetně dopravy' : ' bez dopravy'}, kontrola ${when}.`;
        break;
      }
      case 'last_check':
        if (c.days) {
          refText = `obvykle ${formatCzk(c.price)}`;
          refTitle = `Průměrná cena stejného obchodu za posledních ${c.days} dní podle našich denních kontrol`;
          note = `O\u00a0${diff} levnější, než je průměrná cena obchodu za posledních ${c.days}\u00a0dní, kontrola ${when}.`;
          break;
        }
        refText = `dříve ${formatCzk(c.price)}`;
        refTitle = `Cena stejného obchodu při minulé kontrole${c.sameDelivery ? ', včetně dopravy' : ''}`;
        note = `Pokles o\u00a0${diff}${c.sameDelivery ? ' včetně dopravy' : ' bez dopravy'} od poslední kontroly ${when}.`;
        break;
    }
  }

  let shipping: string | null = null;
  if (d.shipping === 0) shipping = 'Zdarma';
  else if (typeof d.shipping === 'number' && d.shipping > 0) shipping = formatCzk(d.shipping);
  // unknown shipping (null/undefined) is left out on the card – never shown as free

  const lowest = d.lowDays && d.lowDays >= 14 ? `Nejnižší cena za ${d.lowDays} dní` : null;
  return { price, delivered, struck, refText, refTitle, badge, shipping, note, lowest };
}
