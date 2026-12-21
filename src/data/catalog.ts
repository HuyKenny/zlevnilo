import type { Brand, Category, Shop, User } from '@/lib/types';
// eHub shops: generated from the eHub API (public data only: name, domain, campaign a_bid). `existing` adds the a_bid
// to shops that are already listed below.
import EHUB from './shops-ehub.json' with { type: 'json' };
const EHUB_EXISTING = EHUB.existing as Record<string, string>;

// Shops we track. `hosts` = the only redirect targets /go/ may send a visitor to.
export const SHOPS: Shop[] = ([
  { slug: 'alza', name: 'Alza.cz', domain: 'alza.cz', hosts: ['www.alza.cz', 'alza.cz'] },
  { slug: 'smarty', name: 'Smarty.cz', domain: 'smarty.cz', hosts: ['www.smarty.cz'] },
  { slug: 'bscom', name: 'BScom', domain: 'bscom.cz', hosts: ['www.bscom.cz'] },
  { slug: 'legenio', name: 'Legenio', domain: 'legenio.cz', hosts: ['www.legenio.cz'] },
  { slug: 'pompo', name: 'Pompo', domain: 'pompo.cz', hosts: ['pompo.cz', 'www.pompo.cz'] },
  { slug: 'museum-of-bricks', name: 'Museum of Bricks', domain: 'eshop.museumofbricks.cz', hosts: ['eshop.museumofbricks.cz'] },
  { slug: 'mraky-hracek', name: 'Mraky hraček', domain: 'mrakyhracek.cz', hosts: ['www.mrakyhracek.cz'] },
  { slug: 'sparkys', name: 'Sparkys', domain: 'sparkys.cz', hosts: ['www.sparkys.cz'] },
  { slug: 'tlama-games', name: 'Tlama Games', domain: 'tlamagames.com', hosts: ['www.tlamagames.com'] },
  { slug: 'sevt', name: 'SEVT', domain: 'sevt.cz', hosts: ['sevt.cz', 'www.sevt.cz'] },
  { slug: 'modadeti', name: 'Móda dětí', domain: 'modadeti.cz', hosts: ['www.modadeti.cz'] },
  { slug: 'zuriel', name: 'Zuriel', domain: 'zuriel.cz', hosts: ['www.zuriel.cz'] },
  // CJ advertisers (first batch, 20. 12. 2026). Product feeds via the CJ GraphQL API, links tracked with CJ_PID.
  { slug: 'sportisimo', name: 'Sportisimo', domain: 'sportisimo.cz', hosts: ['www.sportisimo.cz'], cj: '5177969', defaultCategory: 'sport' },
  { slug: 'insportline', name: 'inSPORTline', domain: 'insportline.cz', hosts: ['www.insportline.cz'], cj: '4754417', defaultCategory: 'sport' },
  { slug: 'husky', name: 'Husky', domain: 'huskycz.cz', hosts: ['www.huskycz.cz'], cj: '5404810', defaultCategory: 'sport', ignoreListPrice: true },
  { slug: 'notino', name: 'Notino', domain: 'notino.cz', hosts: ['www.notino.cz'], cj: '4510889', defaultCategory: 'krasa-zdravi' },
  { slug: 'drmax', name: 'Dr.Max', domain: 'drmax.cz', hosts: ['www.drmax.cz'], cj: '4883722', defaultCategory: 'krasa-zdravi' },
  { slug: 'bambule', name: 'Bambule', domain: 'bambule.cz', hosts: ['www.bambule.cz'], cj: '4949011', defaultCategory: 'hracky' },
  { slug: '4kids', name: '4kids', domain: '4kids.cz', hosts: ['www.4kids.cz'], cj: '5153670', defaultCategory: 'hracky', staleFeed: true },
  { slug: 'albi', name: 'Albi', domain: 'albi.cz', hosts: ['albi.cz', 'www.albi.cz'], cj: '5343940', defaultCategory: 'hracky' },
  { slug: 'superzoo', name: 'SUPERZOO', domain: 'superzoo.cz', hosts: ['www.superzoo.cz'], cj: '4758296', defaultCategory: 'zvirata' },
  { slug: 'obi', name: 'OBI', domain: 'obi.cz', hosts: ['www.obi.cz'], cj: '6857406', defaultCategory: 'dum-zahrada' },
  { slug: 'karcher', name: 'Kärcher', domain: 'karcher.com', hosts: ['www.karcher.com'], cj: '4927529', defaultCategory: 'domaci-spotrebice' },
  { slug: 'tescoma', name: 'Tescoma', domain: 'tescoma.cz', hosts: ['www.tescoma.cz'], cj: '4356323', defaultCategory: 'kuchyne' },
  { slug: 'philips', name: 'Philips', domain: 'philips.cz', hosts: ['www.philips.cz'], cj: '5223984', defaultCategory: 'domaci-spotrebice' },
  { slug: 'gorenje', name: 'Gorenje', domain: 'cz.gorenje.com', hosts: ['cz.gorenje.com'], cj: '6112132', defaultCategory: 'domaci-spotrebice' },
  // added 21. 12. 2026 (Kenny asked for Lidl): lidl-shop.cz, joined in CJ, ~27 000 products with EAN
  { slug: 'lidl', name: 'Lidl', domain: 'lidl.cz', hosts: ['www.lidl.cz'], cj: '5954793', defaultCategory: 'dum-zahrada' },
  { slug: 'freshlabels', name: 'Freshlabels', domain: 'freshlabels.cz', hosts: ['www.freshlabels.cz'], cj: '4643822', defaultCategory: 'moda' },
  ...(EHUB.shops as Shop[]),
] as Shop[]).map((s) => (EHUB_EXISTING[s.slug] ? { ...s, ehub: EHUB_EXISTING[s.slug] } : s));

/** CJ website id of zlevnilo.cz (public: part of every CJ click link). */
export const CJ_PID = '101965333';
/** eHub publisher id (public: part of every eHub click link). */
export const EHUB_AID = '052443b7';
/** CJ click domains a tracked link may start with. */
export const CJ_CLICK_HOSTS = ['www.anrdoezrs.net', 'www.dpbolvw.net', 'www.jdoqocy.com', 'www.kqzyfj.com', 'www.tkqlhce.com', 'www.emjcd.com'];

export const CATEGORIES: Category[] = [
  { slug: 'elektronika', name: 'Elektronika', icon: 'package' },
  { slug: 'graficke-karty', name: 'Grafické karty', parent: 'elektronika' },
  { slug: 'disky-ssd', name: 'Disky a SSD', parent: 'elektronika' },
  { slug: 'sluchatka', name: 'Sluchátka', parent: 'elektronika' },
  { slug: 'hracky', name: 'Hračky', icon: 'gift' },
  { slug: 'lego', name: 'LEGO stavebnice', parent: 'hracky' },
  { slug: 'spolecenske-hry', name: 'Společenské hry', parent: 'hracky' },
  { slug: 'domaci-spotrebice', name: 'Domácí spotřebiče', parent: 'elektronika' },
  { slug: 'sport', name: 'Sport a outdoor', icon: 'dumbbell' },
  { slug: 'moda', name: 'Móda', icon: 'shirt' },
  { slug: 'krasa-zdravi', name: 'Krása a zdraví', icon: 'heart' },
  { slug: 'dum-zahrada', name: 'Dům a zahrada', icon: 'sofa' },
  { slug: 'kuchyne', name: 'Kuchyně', parent: 'dum-zahrada' },
  { slug: 'zvirata', name: 'Chovatelské potřeby', icon: 'house' },
  { slug: 'potraviny', name: 'Potraviny a nápoje', icon: 'coffee' },
  { slug: 'knihy', name: 'Knihy a papírnictví', icon: 'book-open' },
  { slug: 'auto-moto', name: 'Auto-moto', icon: 'car' },
  { slug: 'sluzby', name: 'Služby a předplatné', icon: 'ticket' },
  { slug: 'erotika', name: 'Erotika', icon: 'eye-off', hidden: true }, // 18+ only, see ADULT_CATEGORY in src/lib/deals.ts
];

export const BRANDS: Brand[] = [
  { slug: 'lego', name: 'LEGO' },
  { slug: 'msi', name: 'MSI' },
  { slug: 'samsung', name: 'Samsung' },
  { slug: 'brit', name: 'Brit' },
  { slug: 'dino', name: 'Dino' },
  { slug: 'jbl', name: 'JBL' },
  { slug: 'ravensburger', name: 'Ravensburger' },
  { slug: 'delonghi', name: "De'Longhi" },
];

export const USERS: User[] = [
  { username: 'redakce', avatarHue: 128, joined: '2026-12-01', role: 'admin' },
  { username: 'kostkar', avatarHue: 20, joined: '2026-12-03' },
  { username: 'hw_lovec', avatarHue: 210, joined: '2026-12-04' },
  { username: 'mamina_z_brna', avatarHue: 320, joined: '2026-12-05' },
  { username: 'sleva_hunter', avatarHue: 45, joined: '2026-12-06' },
  { username: 'psicek', avatarHue: 170, joined: '2026-12-07' },
  { username: 'deskovkar', avatarHue: 265, joined: '2026-12-08' },
  { username: 'import', avatarHue: 0, joined: '2026-12-01', role: 'moderator' },
];

export const shopBySlug = (s: string) => SHOPS.find((x) => x.slug === s);
export const categoryBySlug = (s: string) => CATEGORIES.find((x) => x.slug === s);
export const brandBySlug = (s: string) => BRANDS.find((x) => x.slug === s);
export const userByName = (s: string) => USERS.find((x) => x.username === s);
