export type DealKind = 'deal' | 'coupon' | 'freebie';
export type DealStatus = 'active' | 'expired' | 'soldout';
export type Origin = 'community' | 'import' | 'editorial';

/**
 * What the price is compared against. Three different claims that must never be mixed up:
 * - shop_list:  a strike-through price the shop itself states in its feed (g:price vs g:sale_price)
 * - next_offer: the next cheapest comparable offer (same EAN, pack and condition) at another tracked shop
 * - last_check: the same shop's price at our previous check, or (with `days`) its typical price over our last N days
 */
export interface Comparison {
  kind: 'shop_list' | 'next_offer' | 'last_check';
  price: number; // haléře
  shopsCompared?: number; // next_offer: how many tracked shops had the same product
  nextShop?: string; // next_offer: shop slug of the next offer
  checkedAt: string; // ISO
  /** true = `price` is a total incl. the cheapest delivery, and the deal is compared by its own total too. */
  sameDelivery?: boolean;
  /** last_check: `price` is the typical price over this many days of our checks; shop_list: our history confirms it. */
  days?: number;
}

export interface Deal {
  id: number;
  slug: string;
  ean?: string;
  kind: DealKind;
  status: DealStatus;
  origin: Origin;
  title: string;
  /** Current price in haléře; 0 = free; null = coupon without a fixed price. */
  price: number | null;
  comparison?: Comparison | null;
  /** Shipping in haléře: 0 = free, null/undefined = unknown (never shown as free). */
  shipping?: number | null;
  shop: string;
  /** Brand slug (/znacka/<slug>/). */
  brand?: string;
  /** Brand name as the feed writes it (cleaned by src/lib/brand-name.ts). */
  brandName?: string;
  category: string;
  author: string;
  createdAt: string;
  expiresAt?: string | null;
  checkedAt?: string | null;
  image?: string | null;
  imageAlt?: string;
  /** One or two factual sentences for the card. */
  summary: string;
  /** Longer description for the detail, paragraphs. */
  body?: string[];
  code?: string | null;
  /** Mandatory notice shown with the deal ('medicine' = OTC medicinal product, see src/lib/notice.ts). */
  notice?: 'medicine';
  /** Today's price is the lowest of the last N days of our daily checks of this shop. */
  lowDays?: number;
  /** Import ranking score (src/import/evaluate.ts scoreOf); feeds the front-page order before there are votes. */
  quality?: number;
  codeTerms?: string | null;
  url: string;
  /** True = the outgoing link can earn us a commission → "*" and rel="sponsored". Never affects ranking. */
  affiliate: boolean;
  temperature: number;
  votesUp: number;
  votesDown: number;
  /** Net votes in the last 24 h (trending signal). */
  votes24h: number;
  comments: number;
  /** Editorial pick, shown with a visible label while there are too few votes. */
  editorsPick?: boolean;
  /** Local-only sample data; never shipped to production builds. */
  sample?: boolean;
}

export interface Shop {
  slug: string;
  name: string;
  domain: string;
  /** Allowed redirect hosts for /go/ links. */
  hosts: string[];
  /** CJ advertiser id when the shop's products come from CJ (website id = CJ_PID). */
  cj?: string; /** eHub campaign a_bid (public, part of every click link) */ ehub?: string;
  /** AffiliatePort offer (partner AP_PARTNER) and how it takes a deep link: sub_id5 / deep_link, null = homepage only. */
  ap?: { o: string; deep: 'sub_id5' | 'deep_link' | null };
  /** Products only: the program bars coupon sites, so no network coupons are imported for the shop (Smarty). */
  noCoupons?: true;
  /** Dognet campaign id (links go through our channel DG_CHID with the target page in `url`). */
  dg?: { c: string };
  /** Category for products whose own category does not match a rule. */
  defaultCategory?: string;
  /**
   * The shop's struck "regular" prices are not used as a discount signal (most of the range is permanently "on sale").
   * Its deals then come only from comparing shops or from real drops between our checks.
   */
  ignoreListPrice?: boolean;
  /** The feed keeps products the shop no longer sells: a deal needs a product page proven to exist (blocked = skipped). */
  staleFeed?: boolean;
  /** Erotic shop: its deals live only in the hidden 18+ category (age check, noindex, never in other listings). */
  adult?: boolean;
  /**
   * The shop's own affiliate program: our public parameters added to the product URL (Alza: idp + banner_id).
   * Product feeds of such a shop are fetched like eHub feeds (FEEDS_JSON); same-named parameters in the feed are replaced.
   */
  linkParams?: Record<string, string>;
}

export interface Category {
  slug: string;
  name: string;
  parent?: string;
  icon?: string;
  /** Not in menus, category lists or the sitemap; reachable by its URL (and a discreet footer link). */
  hidden?: boolean;
}

export interface Brand {
  slug: string;
  name: string;
}

export interface User {
  username: string;
  avatarHue: number;
  joined: string;
  role?: 'user' | 'moderator' | 'admin';
}

export interface Comment {
  id: number;
  dealId: number;
  parentId?: number | null;
  author: string;
  createdAt: string;
  text: string;
  likes: number;
}

export interface Discussion {
  id: number;
  slug: string;
  title: string;
  author: string;
  createdAt: string;
  excerpt: string;
  comments: number;
  category: string;
}
