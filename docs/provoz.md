# Provoz, náklady a stav integrací

## Architektura

| Vrstva | Co | Kde |
|---|---|---|
| Stránky | Astro 7, čistě statické HTML (výpisy, detail, kategorie, obchody, značky, kupóny, zdarma, hledání, info) | `dist/`, servíruje Cloudflare jako statické soubory |
| Dynamika | jeden Worker `src/worker.ts`, jen `/api/*` a `/go/*` (`run_worker_first`) | hlasy, uložené, komentáře, nahlášení, přihlášení, účet, přidání akce, moderace, hlídání cen |
| Data | D1 `zlevnilo` (migrace `migrations/`) | uživatelé, relace, hlasy, komentáře, akce z komunity i importu, hlídání, notifikace, outbox |
| Snímek cen | gzip JSON mimo D1 (`data/snapshot/`, v CI cache/artefakt nebo R2) | jen pro pravidlo „pokles od minulé kontroly“ |
| Import | `scripts/import.ts` (Node 24) | stáhne feedy → vyhodnotí → SQL upsert do D1 → notifikace hlídání |

Statická stránka se z D1 obnoví exportem (`scripts/export-deals.mjs`) a novým buildem. Teploty a hlasy se na stránce po načtení
dotáhnou jedním dávkovým voláním `/api/state` (≤ 60 id), takže výpis je aktuální i mezi buildy.

## Odhad nákladů: 100 nových akcí a 10 000 zobrazení denně

Předpoklady: 60 % zobrazení výpisy, 40 % detail; 10 % návštěv přihlášených; 300 hlasů, 40 komentářů, 30 přihlášení,
5 % prokliků do obchodu, 100 importovaných akcí denně, katalog po roce ~36 000 akcí.

| Položka | Požadavky Worker / den | D1 čtení řádků / den | D1 zápisy řádků / den |
|---|---:|---:|---:|
| Statické stránky (10 000) | 0 (statické soubory se nepočítají) | 0 | 0 |
| `/api/state` na každé zobrazení | 10 000 | ~330 000 (≤ 30 karet po PK + hlasy/uložené přihlášených) | 0 |
| Komentáře na detailu (`client:visible`, ~50 % detailů) | 2 000 | ~20 000 | 0 |
| Prokliky `/go/` | 500 | 500 | 0 |
| Hlasy (řádek + index + přepočet + rate limit) | 300 | ~15 000 | ~1 500 |
| Komentáře, přihlášení, účet, moderace | ~600 | ~10 000 | ~600 |
| Import 100 akcí (upsert + 4 indexy) + notifikace | 0 (běží v CI) | ~2 000 | ~1 000 |
| Denní export do statického buildu (celý katalog) | 0 | ≤ 36 000 | 0 |
| **Celkem** | **~13 400** | **~415 000** | **~3 100** |
| Limit Cloudflare Free | 100 000 | 5 000 000 | 100 000 |
| Využití | 13 % | 8 % | 3 % |

**Cena: 0 Kč** na tarifu Workers Free. D1 úložiště: ~36 000 akcí × ~2 kB ≈ 75 MB (limit 5 GB).
Rezerva je i pro 5× větší provoz. Až by katalog přerostl ~500 000 akcí, export přepnout na inkrementální (jen změněné od posledního běhu).

### Co cenu rozbije (hlídat)
- **Boti na `/api/state`** – každý požadavek je jeden Worker request. Před spuštěním zapnout pravidla WAF jako u ostatních webů
  (challenge HTTP/1.x scraperů, blokace podvržených vyhledávačů) a rate limit na `/api/*`.
- **SSR bez cache** – nepřidávat; vše, co jde, zůstává statické.
- **Plný reimport** – importér zapisuje jen akce, které splní práh; nevyhovující nabídky do D1 nejdou vůbec (jsou jen ve snímku mimo D1).

### Buildy
Nové schválené akce se do statických stránek dostanou buildem. Doporučení: veřejné GitHub repo bez tajemství
(Actions zdarma bez limitu minut), plný build s importem v noci 1–3 h a **rychlý režim** (`npm run build` bez importu a bez
vizuálních kontrol, jen export + build + nasazení, ~2 min) každou hodinu přes den, jen když se v D1 od posledního buildu něco změnilo.

## CJ obchody (první várka 20. 12. 2026)
Sportisimo, inSPORTline, Husky, Notino, Dr.Max, Bambule, 4kids, Albi, SUPERZOO, OBI, Kärcher, Tescoma, Philips, Gorenje, Freshlabels
(`src/data/catalog.ts`, pole `cj` = advertiser id). Stahování běží mimo Cloudflare (CI nebo lokálně), do D1 jde jen to, co projde pravidly:
- srovnání stejného EAN ve ≥ 3 obchodech (≥ 15 %), pokles od minulé kontroly (≥ 20 %), sleva uvedená obchodem (≥ 30 %, cena ≥ 200 Kč,
  jen u obchodů, kde je „ve slevě“ nejvýš 40 % sortimentu – Husky a podobné trvalé slevy se nepočítají);
- nejvýš 8 akcí na obchod a 80 celkem za běh (`--per-shop`, `--max`); akce, která přestane splňovat pravidla, se při dalším běhu ukončí
  (jen u obchodů, jejichž stažení se povedlo);
- fotky se při buildu zmenší do `public/img/p/` (200/400 px WebP), na obrázky obchodů se nikdy neodkazuje přímo.

Zápisy do D1: ≤ 80 akcí × ~6 řádků (tabulka + indexy) ≈ 500 zápisů za běh = zlomek limitu Free.

- 21. 12. 2026 přidán **Lidl** (lidl-shop.cz, CJ advertiser 5954793, ~26 000 produktů, EAN u 99,8 %, přeškrtnutá cena u 38 %). lidl.cz neodpovídá HTTP klientu Node (kontrola stránek = neznámé, akce zůstávají); curl i prohlížeč dostanou 200.
- **Várka 2 (21. 12. 2026):** 24 českých obchodů, jejichž zboží se potkává s ostatními přes EAN (Vivantis, Knihy Dobrovský, Baumax, Lékárna.cz, Mojelékárna, Lemon, Rossmann, Sephora, Brasty, Ahifi, Moje dílna, HS Sport, TIPA, D-Sport, Feedo, KitchenShop, Home and Cook, GrilyKrby, E-sportshop, 2sport, Amix, Reedog, Veselý drak, LG) + erotika Sexshop.cz a Lolipop. ~500 tis. produktů, stahování CJ ≈ +1 h; `timeout-minutes` 240.
- **Schválené, ale vynechané:** z 197 programů CJ s produkty v Kč. Tržiště (Allegro 6,7 mil., Aukro 4 mil., OnBuy), B2B (Farnell), zahraniční a slovenské, katalogy bez srovnání (VidaXL, XXXLutz, Answear, Martinus…), digitální zboží. Limit: CJ běh musí skončit před 00:50 UTC (CJ běhy jiných projektů se stejným klíčem); rychlost ~150–280 produktů/s.

## Produkce (od 20. 12. 2026)
- **https://zlevnilo.cz** = Cloudflare Pages projekt `zlevnilo` (statický `dist/` + `dist/_worker.js` jen pro `/api/*` a `/go/*`
  podle `_routes.json`), D1 `zlevnilo-prod` (weur), tarif Free, 0 Kč. Worker slot se nepoužil (účet má 100/100 Workerů).
- DNS: apex i www = CNAME na `zlevnilo.pages.dev` (proxy), www → apex 301.
- WAF a rate limit na zóně (pravidla se spravují mimo tento repozitář).
- E-maily: od 21. 12. 2026 Emailit (`MAIL_MODE=emailit`). Přepnutí zpět na hosty: Pages `MAIL_MODE=off` + smazat repo proměnnou `ZL_MAIL_MODE` + quick deploy.
  Hlasování, komentáře a hlídání proto zatím nejdou (čeká na odesílatele pošty).
- Obnova dat: `scripts/deploy-prod.sh` (import → D1 → export → build → deploy), `--fetch` stáhne i CJ (~45 min), `--quick` = jen rebuild.
  Každou noc ve 23:05 SEČ to dělá GitHub Actions (`.github/workflows/refresh.yml`, veřejné repo = minuty zdarma); ruční běh Actions → refresh → `quick` (jen rebuild) / `import` / `full`.
  GitHub plánované běhy zpožďuje (23. 12. start až 2:58 SEČ místo 23:05).
- **Automatická obnova (od 23. 12. 2026, Kenny: „ať se to aktualizuje samo, běží v cloudu, nejlépe na GitHubu“):**
  `refresh.yml` má tři plány: **full** ve 23:05 (CJ + feedy obchodů + kupóny + import), **feeds** v 6:17, 11:17, 15:17 a 19:17
  (feedy obchodů bez CJ, ~30 min; CJ přes den používají jiné projekty a souběžné dotazy odmítá; CJ ceny jen z noci),
  **changes** každou hodinu v :41: `scripts/d1-fingerprint.mjs` spočítá otisk toho, co build z D1 ukazuje (schválené akce,
  stav, hlasy, komentáře, poslední kontrola importu), porovná ho s živým `/build-state.txt` a rychlý rebuild pustí jen při
  rozdílu (komunitní akce, hlasy a komentáře jsou tak na webu do hodiny). Náklady: veřejné repo = minuty zdarma; D1 ~2,5 tis.
  zápisů na import → ~12 tis./den, čtení ~150 tis./den (Free: 100 tis. zápisů a 5 mil. čtení denně).
- **Paměť importu (23. 12. 2026):** noční běh spadl na „JavaScript heap out of memory“ (pevná halda 4 GB; ~5 mil. položek
  z feedů po přidání AffiliatePortu a Dognetu + historie cen u každé nabídky). Halda se teď počítá z RAM stroje minus 2,5 GB
  (runner 16 GB → ~13,5 GB), log ukazuje `import heap:` a `memory after parsing / at the end`. Když se to zase přiblíží
  stropu: nabídky ve snapshotu ukládat kompaktně (pole čísel místo objektů), ne zvyšovat dál.
  Pád nepřepíše snapshot ani D1, web jen zůstane u akcí z minulého běhu; oprava = `import` (vezme feedy z cache noci).
- **Feedy s 403:** část obchodů (hlavně Shoptet na vlastní doméně) občas odmítne runner GitHubu; 23. 12. to bylo 166 feedů,
  z jiné IP fungovaly. `fetch-feeds.ts` je na konci zkusí znovu po jednom s pauzou; při neúspěchu zůstává předchozí soubor.
- **CJ s 403 (24. 12.):** GitHub pouští noční `schedule` 22:05 UTC se zpožděním 4–5 h (start 2:00–3:00 UTC), tedy
  v době, kdy CJ používají jiné projekty. 24. 12. CJ odmítal všechno 4 h, ~10 min čekání na obchod → běh spadl na
  timeout 240 min a nic se nenasadilo. Od té doby `fetch-cj.ts` po prvním obchodu, který skončí na 403, už neopakuje:
  zbylé obchody zkusí jednou a nechají si včerejší soubor, první úspěšná odpověď opakování zase zapne. Spouštění
  z Maliny kvůli zpoždění Kenny nechce (14. 11.).

## Všichni partneři, u kterých jsme schválení (od 24. 12. 2026, Kenny)
Kenny: „dej tam vždy všechny partnery, kde jsme joined… nejlepší nabídky musí být na webu."
- **Každý schválený program je obchod v katalogu**, i když dnes nemá kupón ani feed: akce, kterou vloží návštěvník,
  dostane náš odkaz a kupóny se objeví, jakmile je síť má. Generují to skripty ve workspace `scripts/zlevnilo/`:
  `ehub-shops.py` (jen eHub záznamy feedů, dávky `data/feeds/probe1.json`, `probe2.json`…), `ap-shops.py`,
  `dognet-shops.py` a nově `cj-shops.py` (→ `src/data/shops-cj.json`). Ručně psané obchody v `catalog.ts` mají přednost.
- **„Jen produkty" (`noCoupons`)**: program zakazuje kupónové weby (eHub restrikce „Propagace na kupónových webech",
  AffiliatePort bez typu 9/19, ale se srovnávači 20 nebo obsahovými weby 12). Obchod má produkty a ceny, ale
  `fetch-coupons.ts` pro něj nestahuje kupóny žádné sítě. Smarty: feed z eHubu, odkaz přes AffiliatePort 776
  (Smarty dovoluje jedinou síť na partnera). Kódy přímo ve feedu (Heureka `SALES_VOUCHER` + `VOUCHER_PRICE`) se
  u produktu ukazují.
- **CJ**: vyřazená tržiště a srovnávače (Allegro, Aukro, OnBuy, iprice), B2B Farnell, Picasee. Obchody nad 150 tis.
  produktů (Martinus, XXXLutz, VidaXL, Factcool, Answear, Bezvasport, Argos) čekají, až se po prvních nocích změří
  paměť importu (`cj-shops.py --max=…`). `fetch-cj.ts` bere obchody od nejdéle neobnoveného a po 150 minutách
  (`FETCH_CJ_BUDGET_MIN`) další nezačne; zbytek má včerejší soubor a jde první příští noc.
- **Feedy eHubu API nevydá**: URL dodává Kenny z panelu (nový záznam do `credentials/.zlevnilo-feeds.json` mezi
  eHub záznamy, `fetch-feeds.ts --probe` → další `probeN.json`, `ehub-shops.py`, `set-feeds-secret.sh`).

## eHub obchody (od 21. 12. 2026)
323 obchodů z eHubu (`src/data/shops-ehub.json`: název, doména, a_bid kampaně – vše veřejné). Feedy (Google Merchant nebo Heureka)
stahuje `scripts/fetch-feeds.ts` proudově po položkách, 4 souběžně, s pojistkami: jen https a veřejné hosty, kontrola každého
přesměrování, žádné DOCTYPE/ENTITY, limit 1,5 GiB a 15 min na feed, produkt musí ležet na doméně obchodu. URL feedů nesou tokeny →
jen v GitHub secretu `FEEDS_JSON`, nikdy v repu ani v logu. Odkaz do obchodu = eHub deep link s naším `a_aid` a `a_bid` kampaně;
`/go/` ho pustí jen pro kampaň obchodu dané akce a cíl na jeho doméně.

Do katalogu nejdou kampaně, kde nejsme schválení, a kampaně s restrikcí „Propagace na kupónových webech“ nebo „Tvorba vlastního
obsahu a použití loga inzerenta“. Vynechané jsou i e-cigarety a tabák (online reklama je v EU zakázaná) a erotické obchody.
Stahovač ukládá jen nabídky skladem, nové a od 200 Kč (z ~6 mil. produktů ~3,3 mil.); useknutý feed (limit velikosti, spadlé
spojení) si nechá kompletní položky do místa přerušení. Importér nejdřív spočítá, v kolika obchodech se prodává každý EAN, a celé
nabídky drží jen tam, kde může pravidlo vyjít (~190 tis.; ostatní jen cenou ve snímku) → ~3 GB RAM, ~3 min. Vyřazené jsou i položky
po expiraci / II. jakosti / rozbalené a erotické zboží podle názvu. Za běh nejvýš 8 akcí na obchod a 160 celkem.

## Kupóny, hlasování hostů, fotky a popisy (od 21. 12. 2026)
- **Kupóny a akce obchodů**: `scripts/fetch-coupons.ts` při každém běhu kromě `quick` (eHub `/vouchers` přes secrety `EHUB_API_KEY` + `EHUB_PUBLISHER_ID`, CJ link-search `promotion-type=coupon` s `CJ_API_KEY`), jen pro obchody z katalogu. Import je založí jako `kind='coupon'` (`source_key` `ehub-v:<id>` / `cj-l:<link>`) a ukončí, když ze sítě zmizí nebo vyprší. CJ kupóny mají holý odkaz bez cíle; `/go/` ho pustí jen pro CJ obchod a naše website id.
- **Hlasování hostů**: bez účtu jeden hlas na akci a prohlížeč (náhodné id v HttpOnly cookie `zl_gv`, tabulka `guest_votes`), limity 40/h na IP a 60/10 min na prohlížeč. Po přihlášení se hlasy převedou na účet. Teplota = základ + hlasy účtů + hlasy hostů.
- **Varianty**: z velikostí/barev jednoho modelu (`variantKey`) zůstane aktivní jen jedna akce; přednost má ta, která už je na webu (stabilní URL), ostatní import ukončí.
- **Fotky**: vlastní fotka obchodu, jinak fotky partnerů se stejným EAN (`image_more`); `images.mjs` zkouší jednu po druhé.
- **Popisy**: feedy (Google `g:description`, Heureka `DESCRIPTION`, CJ `description`) → čistý text ≤ 1 200 znaků; u akce nejinformativnější text ze všech partnerů se stejným EAN bez vět o dopravě/e-shopu, s poznámkou „Popis produktu podle obchodu X“. Upravený popis (`body`) import nepřepisuje.
- **Snímek cen** `data/snapshot/prepared.json.gz`: řádky `klíč⇥cena⇥doprava⇥čas`, zapisuje se proudově (starý JSON se ještě načte); import ~2 GB RAM, `--max-old-space-size=4096`.

## AffiliatePort: obchody, kupóny a produkty (od 22. 12. 2026)
- **Obchody** z AffiliatePortu (partner 5453) v `src/data/shops-ap.json`. Generuje je `scripts/zlevnilo/ap-shops.py` ve workspace (API s klíčem z `credentials/`, pouští se z Maliny ručně, když přibudou programy): schválená nabídka, povolené CZ, typ provozu „kupónové/slevové weby“, živý český kupón NEBO použitelný feed a obchod ještě nemáme přes jinou síť (eHub/CJ/Alza mají přednost). Vyřazené: finance, poptávky, služby bez e-shopu, jen slovenské obchody.
- **Kupóny** bere `scripts/fetch-coupons.ts` z veřejné nástěnky AffiliateClubu `board.affiliateclub.cz/api/public/coupons` (bez klíče), jen `locale=cs` a jen pro obchody v katalogu; `source_key` `ap-c:<id>`.
- **Odkaz**: `https://tracking.affiliateport.eu/click?o=<nabídka>&a=5453` + cílová stránka v parametru, který nabídka chce (`sub_id5` nebo `deep_link`; `shop.ap.deep`). Nabídky bez deep linku dostanou holý odkaz na úvodní stránku. `trackedLink()` pustí jen naše partner id a nabídku daného obchodu. curl na odkaz vrací 404 (ochrana proti botům), v prohlížeči funguje.
- **Produkty z AffiliatePortu (od 22. 12. 2026 odpoledne)**: XML feedy nabídek (creatives typu 4 v API) se stahují v nočním běhu stejně jako eHub — `feed.affiliateport.eu` GitHub Actions pouští (test 22. 12.: 200, BENU 54 MB za 4 s; starší zkušenost „403 z Actions“ už neplatí). `ap-shops.py` je projde `fetch-feeds.ts --probe` a použije feed, který dá ≥ 20 nabídek v Kč na doméně obchodu; zapíše je do `credentials/.zlevnilo-feeds.json` (`src: "ap"`) → `scripts/zlevnilo/set-feeds-secret.sh` → `FEEDS_JSON`. Odkaz produktu = `apLink()` (jen nabídky s deep linkem). Některé feedy AffiliatePort přebírá z jiných sítí: Rakuten (`murl`) a Awin (`ued`) `unwrapTracked()` rozbalí, Heureka bez `PRICE_VAT` bere `PRICE`, když je `CURRENCY` CZK; feedy s odkazem Awinu bez cíle (Zoohit) se nepoužijí. Loga: knihovna kuponmatu, web obchodu, jinak obrázek nabídky v AffiliatePortu.

## Stránky kupónů, hlídání a e-maily (od 21. 12. 2026 večer)
- **Kupóny po obchodech**: `/kupony/` = nejlepší kódy (podle %) + obchody A–Z, `/kupony/<obchod>/` = platné kódy a akce (prvních 30, zbytek tlačítkem), zlevněné zboží, nedávno skončené (60 dní), FAQ (FAQPage), podobné obchody. Indexuje se obchod s ≥ 2 platnými nabídkami. „Zobrazit kód“ otevře obchod v nové záložce přes `/go/<id>/` a na stránce ukáže okno s kódem (zkopíruje ho); `#kod-<id>` okno otevře znovu. Odkaz na obchod `/go/shop/<slug>/` (eHub kampaň nebo CJ deep link z akce obchodu). Síťové kódy už nejsou ve výpisu `/obchod/<slug>/`, tam jsou 3 nahoře s odkazem.
- **Hlídání `/hlidani/`**: výběr (vlastní text + tipy, značky a obchody s kódy, počty z dnešních akcí), upřesnění (kategorie, cena, sleva), náhled shod z `/hlidani/data.json` (živé akce, veřejná pole). Bez e-mailů (guest mode) se hlídání ukládá v prohlížeči a ikona Hlídání v liště ukáže počet nových shod. S e-maily: zadá e-mail → odkaz → po kliknutí se uloží do účtu (`?ulozit=1`, nový účet se vrací na `/hlidani/`).
- **E-maily**: `MAIL_MODE` = `resend` (`RESEND_API_KEY`) nebo `emailit` (`EMAILIT_API_KEY`), odesílatel `MAIL_FROM`. Build pak s repo proměnnou `ZL_MAIL_MODE` (stejná hodnota) → zapne přihlášení, účet, Přidat, komentáře. Upozornění z nočního importu čekají v `outbox` (migrace 0008) a odešle je `POST /api/cron/outbox` (Bearer `CRON_SECRET`, volá `deploy-prod.sh` po importu): jeden souhrnný e-mail na adresu, odhlášení u každého hlídání.

## Produkty s cenou po slevovém kódu (od 21. 12. 2026)
- `src/import/coupon-rules.ts` převede text kupónu ze sítě na pravidlo: procento nebo částka, minimální nákup, rozsah (celý sortiment / slova produktu / značka), „jen nezlevněné“.
- Kód se přiřadí jen tam, kde je pravidlo jisté. Přeskakuje se: „vybrané“, „až“, první nákup, €, dárek/vzorek, odstupňované slevy, vylučující výjimky („neplatí pro …“) a texty bez kódu.
- Na zboží s přeškrtnutou cenou obchodu se kód nepřidá, pokud text výslovně nepovoluje i zlevněné zboží (kombinace v košíku často neprojde).
- Kód na konkrétní model (velkými písmeny nebo v uvozovkách) platí jen pro produkt, na jehož stránku kupón vede. Výjimka je společná akční stránka víc kódů, tam stačí shoda modelového označení.
- Kód se počítá do srovnání mezi obchody (`next_offer`). U poklesu od minulé kontroly a u přeškrtnuté ceny musí akce projít i bez kódu, kód jen sníží zobrazenou cenu. Do snímku cen jde cena bez kódu.
- Akce s kódem mají vlastní kvótu (`--code-lane`, výchozí 12) nad limitem 160, se stejnými prahy a limitem 8 na obchod; končí spolu s kódem (`expires_at`).
- Karta: štítek „s kódem“ u ceny a cena bez kódu v textu. Log importu vypíše přiřazení (`--show-codes`).

## Kontrola stránek produktů a pořadí titulky (od 21. 12. 2026)
- Import před zveřejněním otevře stránku každé vybrané i živé akce (`src/import/page-check.ts`, 8 souběžně, 15 s). 404/410 nebo přesměrování na kategorii či titulku = akce se nevydá a živá skončí; místo ní se doplní další kandidát. 403/429/5xx/timeout = neznámé, akce zůstává. Obchod, kde se přesměrovává víc než 60 % odkazů, se na „přesměrováno“ nehodnotí. Vypnutí: `--no-page-check`.
- Spouštěč: 21. 12. vedlo 10 ze 16 akcí 4kids na zrušené LEGO sety.
- Titulka „Oblíbené“ = (teplota + velikost úspory) / (stáří ve dnech + 1)^1,5; úspora = procenta × √(ušetřené Kč) / 50, srovnání mezi obchody váha 1, pokles 0,8, přeškrtnutá cena 0,6 (`dealScore` v `src/lib/ranking.ts`).

## Alza vlastním affiliate programem (od 21. 12. 2026)
- 18 kategoriových feedů `affiliate.alza.cz/feed.xml?id=…` (Google RSS) v `credentials/.zlevnilo-feeds.json` se `shop: alza` → secret `FEEDS_JSON`; stahuje `fetch-feeds.ts` jako eHub (~1,3 GB, 930 tis. položek, 442 tis. použitelných, ~3 min).
- Odkaz: čistá URL produktu + `idp=9648&banner_id=145760` (`linkParams` v katalogu, `directLink` / `cleanProductUrl` v `src/lib/url.ts`); feedové `idp=2729&banner_id=22435` a dvojité lomítko se odstraní. `/go/` pustí jen URL Alzy s přesně našimi parametry.
- Oprava parseru: `condition` „New“ s velkým písmenem dřív znamenalo „použité“ a celý feed vypadl.

## Loga obchodů a rozcestník /kupony/ (21. 12. 2026)
- Loga: `public/img/shops/<slug>.webp` (max 240×80, ≤ 8 kB) + rozměry v `src/data/shop-logos.json`, komponenta `ShopLogo.astro` (bez loga barevná iniciála). Zdroj = knihovna obchodů kuponmat.cz, skript `scripts/zlevnilo/shop-logos.py` ve workspace (náhled ke kontrole očima, `--apply`, `--only=slug`). Nový obchod → spustit pro jeho slug.
- `/kupony/`: jedno pole hledá obchody i kódy (bez diakritiky), filtry kategorie a druhu slevy, řazení, stav v URL (`?q=&kat=&typ=&razeni=`, kanonická zůstává `/kupony/`). Klientský kód `src/client/kupony.ts`. Z obchodu max. 4 nabídky, všechny na jeho stránce. Seznam A–Z obsahuje i obchody bez kódu, ale se zlevněným zbožím (odkaz na `/obchod/<slug>/`).

## Dognet: obchody, kupóny a produkty (od 22. 12. 2026, Kenny)
- Zatím přes kanál kuponmat.cz (`DG_CHID = 'pcou97un'`, API id 28293 v `src/data/catalog.ts`); odkaz `https://go.dognet.com/?chid=pcou97un&url=<stránka>` (`dgLink`, `trackedLink` pustí jen náš kanál a stránku téhož obchodu). Až bude mít Zlevnilo vlastní kanál, stačí změnit tyto dvě konstanty a přegenerovat.
- Obchody generuje `scripts/zlevnilo/dognet-shops.py` ve workspace (připojené kampaně kanálu, CZ, ne končící, ne tabák/finance/služby/semena konopí, ne obchody už vedené jinou sítí; musí mít živý kupón nebo použitelný feed) → `src/data/shops-dognet.json` + feedy (`src: "dognet"`) v `credentials/.zlevnilo-feeds.json` → `set-feeds-secret.sh`. 22. 12.: 151 obchodů, 142 s feedem, 3 erotické (jen 18+).
- Feedy vrací API (`POST /campaigns/feeds/filter`), většinou vlastní Heureka/Google export obchodu; produkty dostanou náš odkaz Dognetu.
- Kupóny: `fetch-coupons.ts` se v noci přihlásí do API (secrets `DOGNET_EMAIL`, `DOGNET_PASSWORD`) a vezme platné kupóny připojených kampaní (`dg-c:<id>`).
- `FEEDS_JSON` je od 22. 12. uložený zkomprimovaně (`gz:` + base64 gzipu, GitHub dovolí max. 48 KB; čistý seznam měl 38 KB jen s eHubem a AP). Dekóduje ho `fetch-feeds.ts`.

## Léky s povinným upozorněním (od 22. 12. 2026, Kenny)
- `isMedicine()` (`src/import/parse.ts`) pozná nabídky z kategorií léčiv (BENU „Volně prodejné léky“, Lékárna AVE „Léčiva“); import jim nastaví `deals.notice = 'medicine'` (migrace 0010).
- Karta i detail akce pak ukáží text z `src/lib/notice.ts`: „Léčivý přípravek. Před použitím si pozorně přečtěte příbalovou informaci nebo údaje na obalu.“ (výzva podle zákona 40/1995 Sb., § 5d odst. 1 písm. c); detail přidává radu poradit se s lékařem nebo lékárníkem.
- Léky na předpis (`isPrescription()`) se neimportují vůbec: jejich reklama pro veřejnost je zakázaná (§ 5a).

## Erotika 18+ (od 21. 12. 2026, Kenny)
- Obchody s `adult: true` (eHub: Willi, DeepLove, Sexíček, EroticCity, Intimidea) → kategorie `erotika` (`hidden`). `DEALS` je nikdy neobsahuje, takže titulka, výpisy, hledání, hlídání, e-maily, kupóny i sitemapa je nevidí; jen `/kategorie/erotika/`, stránky těch obchodů a detaily akcí (`ADULT_DEALS`).
- Tyto stránky: potvrzení věku (localStorage `zl:18`, fotky rozmazané do potvrzení), `noindex, nofollow`, bez canonical. Odkaz jen v patičce „Pro dospělé (18+)“ (rel=nofollow), když je aspoň jedna živá akce.
- Import: vlastní kvóta 24 akcí (`--adult-lane`) mimo limit 160; filtr erotických názvů platí dál pro všechny ostatní obchody.
- E-cigarety a tabák ne: reklama na ně na internetu je zakázaná (zákon č. 40/1995 Sb., § 3 odst. 3).

## Rozhodnutí před nasazením (čeká na Kennyho)
1. **Slot pro Worker**: účet má 100/100 Workerů. Varianta A: Cloudflare Pages s Functions (`/api/*`, `/go/*`) – nezabírá slot Workeru.
   Varianta B: uvolnit jeden nepoužívaný Worker. Kód funguje v obou (Worker je jen `fetch` handler).
2. **Doména a DNS** – zóna zlevnilo.cz je na Cloudflare aktivní (Free), DNS zatím míří na parkovací stránku WEDOS. Nic se neměnilo, nic není nasazené.
3. **Odesílání e-mailů** – hotovo 21. 12. 2026: Emailit (sdílený workspace s pranicky.cz, free 100 e-mailů/den dohromady), doména zlevnilo.cz ověřená (DNS v CF: MX+SPF `emailit.`, DKIM `emailit._domainkey`, DMARC p=none), Pages `MAIL_MODE=emailit`, `MAIL_FROM`, secret `EMAILIT_API_KEY`, repo proměnná `ZL_MAIL_MODE=emailit`, `ADMIN_EMAILS=h@huy.cz`.
4. **Feedy obchodů** – importér umí Google XML i Heureka XML; pro ostrý běh se doplní `FEEDS_JSON` do secrets.

## Stav integrací

| Integrace | Stav |
|---|---|
| Canva (logo, ikony, OG obrázek, ilustrace) | **živě** – návrhy v Canvě, soubory uložené v `public/brand/` |
| Cloudflare D1 + Worker | **lokálně simulováno** (`wrangler dev`, lokální D1); nic nenasazeno |
| Přihlášení magickým odkazem | **lokálně simulováno** – odkaz se zapíše do tabulky `outbox` |
| E-mail hlídání cen + odhlášení | **lokálně simulováno** – outbox, podepsaný odkaz na odhlášení funguje |
| Import feedů | **CJ živě (lokálně)**: 15 obchodů přes CJ GraphQL, website id 101965333 (`scripts/fetch-cj.ts`), vyhodnocení a zápis do lokální D1; XML feedy (Google/Heureka) zatím jen ukázková data |
| Affiliate sítě | **CJ napojeno**: sledované odkazy `click-101965333-…` uložené u akce, `/go/:id` je použije jen pro klikací doménu CJ s naším ID a cílem ve stejném obchodě; ostatní sítě zatím ne |
| Vyhledávače (GSC, sitemap) | **nenasazeno** – ukázkový build je celý `noindex`, `robots.txt` zakazuje vše |

## Bezpečnost (shrnutí)
- **Veřejné repo, audit 23. 12. 2026 (Kenny: „ať nic neleakne“):** celá historie gitu, všech 88 běhů Actions (veřejné logy)
  a 691 stránek živého webu prověřeny proti skutečným hodnotám z `credentials/` (490 hodnot vč. tokenů ve feedech): 0 nálezů.
  Tokeny z URL feedů a přihlašovací token Dognetu se v Actions maskují (`scripts/mask.ts`, `::add-mask::`). Repo: secret
  scanning + push protection, soukromé hlášení zranitelností, Dependabot alerty i opravy, Actions jen akce od GitHubu,
  výchozí práva workflow jen čtení, `main` bez force-push. Cloudflare token pro Actions má jen D1 Write + Pages Write.
  Lokálně `.git/hooks/pre-push` (není v repu) blokuje větev `local-history` a pouští `~/ai/bin/repo-leak-check.py --range`
  (hodnoty klíčů z `credentials/`); totéž ručně: `--history origin/main`, `--logs HuyKenny/zlevnilo`. Web posílá HSTS.
- Všechny dotazy do D1 parametrizované (`?1`), vstupy přes zod s českými hláškami, tělo požadavku max. 16 kB.
- CSRF: zápisové API přijímá jen `application/json` a kontroluje `Origin`.
- Relace: náhodné id, v DB jen SHA-256, cookie `HttpOnly; SameSite=Lax; Secure` (na https).
- Rate limity na přihlášení (IP i e-mail), hlasy, komentáře, nahlášení; IP se ukládá jen jako hash.
- Jeden hlas na účet vynucený primárním klíčem (`user_id, deal_id`), počítadla se přepočítávají z řádků ve stejné transakci.
- `/go/` přesměruje jen schválenou akci na host ze seznamu obchodů; jinak na úvod.
- Importér: XML bez DOCTYPE/entit (XXE), jen https a veřejné hosty (SSRF), ruční kontrola přesměrování, limit velikosti a času,
  URL produktů jen z hostů daného obchodu, částky v haléřích bez floatů.

### Provoz bez odesílání e-mailů

Při produkčním sestavení bez `ZL_MAIL_MODE=resend` lze ukládat oblíbené položky do prohlížeče i bez přihlášení. Statické stránky v tomto režimu nevolají `/api/state`. Pro zapnutí účtů nejprve nastav na Pages ověřeného odesílatele, `RESEND_API_KEY`, `MAIL_FROM` a `MAIL_MODE=resend`. Po otestování doručení v testovacím prostředí nastav také `ZL_MAIL_MODE=resend` pro sestavení a spusť rychlou obnovu. Staré lokální záložky na stránce hlídání zůstanou přístupné.

Dokud žádná živá nabídka nemá hlas, web řadí podle redakčního výběru, úspory v korunách, procent a data vložení. V přehledu cen dostává přednost porovnání mezi obchody. Adresy vycházejí ze slugu uloženého v D1. Při změně titulku se vygeneruje přesměrování z adresy odvozené od aktuálního názvu na adresu uloženou v databázi.

## Pravý panel: „Aktuálně“ a reklamní místo (22. 12. 2026)

- **Aktuálně** (`src/components/NewsSidebar.astro`): kódy, které končí dnes/zítra, pak nejnovější kódy a diskuze, jeden řádek na obchod. Staví se z dat při buildu (každou noc).
- **Reklama** (`src/components/AdSlot.astro` + `src/client/ad.ts`): jeden banner partnera s popiskem „Reklama“, na desktopu drží při posouvání. Výběr Thompson sampling nad kliky/zobrazeními (Beta(1 + kliky, 200 + zobrazení − kliky)): nové bannery se střídají, ty, na které se kliká, se ukazují častěji, neklikané mizí. Na stránce obchodu a u akce jen bannery toho obchodu, v kategorii bannery obchodů z kategorie (≥ 4), jinak všechny. Na erotice se nezobrazuje.
- **Měření**: `/go/ad/<id>` započítá klik (ne roboty) a přesměruje na odkaz sítě se sub-id `zl-<id>` (CJ `sid`, eHub `data1`) → v reportech provizí půjde dohledat, který banner vydělal. Zobrazení = polovina banneru vidět 1 s, odesílá se 1 z 4 (`AD_VIEW_SAMPLE`) na `POST /api/ad/view`. Tabulka `ad_stats` (migrace 0009, na produkci od 22. 12.); `export-deals.mjs` píše součty za 90 dní do `src/data/generated/ad-stats.json`.
- **Bannery** (`src/data/banners.json`, obrázky `public/img/ads/`): `node scripts/fetch-banners.ts` (CJ link-search Banner + eHub creatives, jen naše obchody, velikosti do 300 px šířky, bez sezónních/cizojazyčných) → kontrolní listy `tmp/banners/sheet-*.png` → špatné id nebo celý obchod (`shop:<slug>`) do `src/data/banner-block.json` → `--apply`. Ručně, ne v noci (výběr se kontroluje očima). 22. 12.: 268 bannerů / 144 obchodů; vyřazeno prádlo, vojenské vybavení, bojové nože, roušky, kratom, vánoční stromky, prošlé kódy a sezónní akce.
- **Výběr podle výdělku (22. 12. 2026)**: skóre = (tah z Beta jako výše) × Kč za proklik × zájem návštěvníka × frekvenční strop. Kč za proklik dává `scripts/ad-value.ts` (každý ne-quick běh, ~20 s → `src/data/generated/ad-value.json` + kopie v `data/snapshot/` pro quick): CJ `three-month-epc` z advertiser-lookup (USD/100 kliků × 23), eHub provize × průměrná objednávka × 0,6 % (`EHUB_CR`), strop 4 Kč, minimum 0,05; vlastní provize z banneru (CJ GraphQL `shopperId` / eHub `lastClickData1` = `zl-<id>`, 90 dní) ji postupně přepíšou (`AD_VALUE_K` = 150 kliků). Program, který skončil (CJ ne-joined, eHub ne-approved), = 0 → banner neběží. Selže-li síť, zůstanou včerejší čísla.
- **Mobil a tablet**: postranní panel je pod 1024 px skrytý, proto `ListingPage` vkládá banner za 6. akci (`AdSlot inline`, bez 300×600); boční slot má `media="(min-width: 1024px)"`, do slotu pro jinou šířku se nic nenačítá. Bez kontextu (titulka, hledání) se pool nevkládá do HTML, stránka si stáhne `/ads.json` (cache 1 h) – titulka je o ~20 kB lehčí.
- **Retargeting jen v prohlížeči, se souhlasem** (`src/client/ad-profile.ts`): jen s volbou „Reklama“ v liště cookies (viz níže). `localStorage` `zl-ad-int`: obchody/kategorie (zobrazení stránky 1, odchod do obchodu přes akci 3, poločas 14 dní), bonus až 2,5× obchod / 1,75× kategorie (max 3,25×), bannery oblíbených obchodů i na jiných stránkách; strop: 3. zobrazení téhož banneru za den 0,7×, 4. 0,49×…, kliknutý v posledních 2 dnech 0,5×. Nic se neposílá na server. Odmítnutí profil smaže.
- **Google Tag Manager `GTM-P5SGKF6D` + lišta cookies (22. 12. 2026)**: `src/components/Consent.astro` + `src/client/consent.ts`, volba v `localStorage` `zl-consent` {v, stat, ads, t}, platí 183 dní. Consent Mode v2: inline skript v hlavičce `Base.astro` nastaví výchozí stav (denied, dokud návštěvník nesouhlasí) a `gtm.start`; `gtm.js` se načte všem, ale až při první interakci nebo 3,5 s po `load`. „Odmítnout vše“ stejně výrazné jako „Přijmout vše“, Escape = odmítnout, „Nastavení cookies“ v patičce. dataLayer: `click_shop` (link_type deal/banner/shop, shop, deal_id, with_code, link_path) a `consent_update`. **Tagy v kontejneru musí respektovat souhlas** (Google tagy ano; cizí pixely jen s triggerem na souhlas).
- **Loga mimo knihovnu kuponmatu** (22. 12.): `scripts/zlevnilo/shop-logos-site.mjs` ve workspace bere logo z webu obchodu (img/svg s „logo“, apple-touch-icon, og:image) → kontrolní list → `--apply slug=domena#n`; ručně stažený soubor jako `slug=/cesta/logo.svg` (Lidl a Gorenje z Wikimedia Commons, jejich weby robota odmítají). Bílá loga pro tmavou hlavičku (czech-kimchi, originalnipneu, svetnapoju, kreativnisvet) přebarvuje přípona `!dark` (světlé pixely → téměř černá). Logo má všech 372 obchodů. **24. 12.:** doplněno 78 nových (katalog 897, chybí jen CheapOair — web blokuje roboty). kuponmat.cz už není WordPress: `scripts/portfolio/shop-logos.py` bere přílohy z exportu `apps/kuponmat-cz/data/posts-attachment.jsonl` a soubory z `media.kuponmat.cz`. Bílé logo s barevnou částí (Autohotárek) přebarvit jen šedé světlé pixely, ne celé `!dark`. Loga jsou i v menu Kupóny, na kartách akcí (jen skutečné logo, iniciála ne), v záhlaví /obchod/… a v detailu akce.

## Odkazy v přidaných akcích: vždy náš affil, cizí pryč (od 22. 12. 2026, Kenny)
Kenny: „když někdo vloží nabídku, tak to změní na náš affil odkaz nebo deeplink; pokud s daným partnerem nespolupracujeme, tak odstraň jejich affil."
- **Rozbalení** (`src/server/links.ts`, `resolveLink`): click odkazy sítí a jiných webů (eHub `desturl`, Dognet/CJ `url`, Awin `ued`, Rakuten `murl`, AP `deep_link`, Partnerize `/destination:`, obecné `url/u/target/…`) se rozbalí na stránku obchodu; zkracovače a click servery bez cíle se dohledají přes hlavičku Location (max. 6 skoků, jen veřejné hosty, nic se nestahuje). Na vlastní web se nikdy nesahá.
- **Čištění** (`stripTracking` v `src/lib/url.ts`): pryč jsou `utm_*`, gclid/fbclid…, parametry sítí (`a_aid`, `a_bid`, `dognet*`, `ap_*`, `awc`, `tduid`, `cjevent`, `irclickid`…) i Alza `idp`/`banner_id`. Uloží se čistá adresa.
- **Náš odkaz** (`ourLink` + `cjLink`): vlastní program obchodu (Alza) → eHub → AffiliatePort (jen nabídky s deeplinkem) → Dognet → CJ (link id z jiné akce obchodu). Ukládá se do `go_url`, `affiliate = 1`. Komunitní akce bez `go_url` dostane náš odkaz až při kliku na `/go/`, takže se počítají i programy přidané později.
- **Obchod mimo naše programy:** akce se přijme (dřív se odmítla), `shop` = holý host (`nejaky-obchod.cz`), odkaz je čistý bez cizího affilu. `/go/` pustí jen na host té akce a jen po schválení moderátorem.
- **Odmítá se** odkaz, který po rozbalení pořád vede přes zkracovač, affil síť, srovnávač nebo jiný slevový web (Heureka, Zboží, Glami, Favi, Biano, kuponmat, mydealz…): „Vložte přímo odkaz na produkt v obchodě".
- Kontrola duplicit (`/api/deals/duplicate`) dělá totéž rozbalení; limit 30 dotazů/h na IP, ať z něj není proxy.

## Výběr nejlepších akcí: historie cen + skóre (od 22. 12. 2026, Kenny)
Kenny: „musíme mít na webu best nabídky… algoritmus, který vybere ty nejlepší produkty, musíme být top."
- **Historie cen** (`src/import/history.ts`) se ukládá do snapshotu v cache Actions, nikdy do D1. U každé nabídky je to typická cena (klouzavý průměr denních cen, okno asi 2 týdny), počet dní a nejnižší cena za ≥ 30 dní (dva 30denní bloky). Za den se započítá jen jednou, takže opakované běhy v jednom dni nic nezdvojí. Nabídka, která chvíli chybí, si historii drží 14 dní.
- **Pravidla** (`evaluate`):
  - pokles vůči **typické ceně**, jakmile je aspoň 7 dní historie (předtím vůči minulé kontrole). Včerejší zdražení a dnešní návrat tak nejsou akce;
  - **přeškrtnutá cena** se od 14 dní historie bere jen tehdy, když je dnešní cena aspoň 10 % pod typickou. Trvalé „−40 %" vypadne;
  - **„Nejnižší cena za N dní"** (≥ 14 dní) se zobrazí jako štítek a v DB je to `low_days`.
- **Skóre** (`scoreOf`, v DB `quality`) = % slevy × √(ušetřené Kč, max. 8 000) × důvěra × nejnižší cena × poptávka × značka.
  - Důvěra: srovnání s jinými obchody 1, vlastní historie 0,95, pokles za jeden den 0,7, ověřená přeškrtnutá cena 0,8, neověřená 0,5.
  - Nejnižší cena za 30+ dní ×1,25 (za 14+ dní ×1,1); bylo levněji nedávno ×0,75.
  - Poptávka: 1 + 0,12·log2(1 + počet obchodů s EAN).
  - Značka v 5+ / 15+ obchodech ×1,1 / ×1,2.
  - Provize do skóre nevstupuje.
- **Pořadí:** jedno skóre místo tří pater podle druhu. Jedna kategorie zabere nejvýš čtvrtinu běhu (`capCandidates` s `groupOf`). Titulka (`dealScore`) bere `quality / 50`, dokud nejsou hlasy.
- **Report běhu** vypisuje u každé akce skóre a jeho složky (`t… l… d… b…`) a stav historie („price history: X of Y offers…").
- Historie začala 22. 12. 2026: ověřování přeškrtnutých cen naběhne asi 5. 1. 2027, „obvyklá cena" asi 29. 12.

## SEO (23. 12. 2026)
- **Search Console:** doména `sc-domain:zlevnilo.cz` i `https://zlevnilo.cz/` ověřené přes DNS TXT servisním účtem
  (`~/ai/scripts/zlevnilo/gsc-setup.py`, idempotentní), sitemapa odeslaná do obou.
- **IndexNow** (Bing, Seznam, Yandex): klíč je soubor `public/<32 hex>.txt` (veřejný z principu, není to tajemství).
  `scripts/deploy-prod.sh` před nasazením stáhne živou sitemapu a po nasazení `scripts/indexnow.mjs` pošle jen nové
  URL nebo URL se změněným lastmod.
- **Sitemapa má lastmod** = kdy přibyla akce nebo kód (detail: vznik akce; výpis: nejnovější živá akce), ne čas
  poslední kontroly ceny. Lastmod, který se mění při každém běhu, vyhledávače přestanou brát vážně.
- **Titulky:** detail akce „název + za cena (−X %)“, název zkrácený na celé slovo do 60 znaků (`dealTitle`, při
  shodě po zkrácení plný název). Přípona „| Zlevnilo.cz“ jen když se celý titulek vejde do 60 znaků.
  Kategorie/značky „X v akci – slevy až −N % (měsíc rok)“, obchody „X akce a výprodej – slevy až −N %“.
  **„Slevový kód“ patří jen `/kupony/<obchod>/`**, `/obchod/<obchod>/` cílí na akce a výprodej, ať si nekonkurují.
- **Text pod výpisem** (`FacetAbout.astro`, jen strana 1): počty, největší a mediánová sleva, nejlevnější
  nabídka, top obchody, značky a podkategorie s odkazy, otázky. Vše spočítané z živých akcí, žádný šablonový text.
- **Odkazy z každé stránky jen na indexovatelné stránky:** menu kategorií (`facetIndexable`), kupóny v menu,
  v „Aktuálně“ a v souvisejících obchodech jen obchody s ≥ 2 kódy (`MIN_COUPONS_FOR_INDEX`).
- **Schema:** úvod WebSite + Organization; detail Product s `gtin` (EAN), `description`, `category`,
  `itemCondition`, `priceValidUntil` (když akce končí), doprava zdarma jako `shippingDetails`. Bez hodnocení
  (teplota je hlas o akci, ne recenze produktu).
- **Cena se 4 desetinnými místy** (feedy originalnipneu, kvalitex: „1867,1533“) se dřív četla jako 18 milionů Kč
  (`parseMoney`), opraveno 23. 12.; jediná živá akce s takovou cenou (id 1495) ručně ukončena. Stará historie
  cen těchto obchodů má nafouknuté hodnoty, pojistka `maxPlausiblePct` z nich falešnou slevu neudělá, vyprší samy.
- **Druhé kolo (23. 12.):**
  - `/vyprodej/` (`src/lib/sale.ts`): živé akce se slevou ≥ 30 % (stejný strop 95 % jako statistiky), od největší.
    Jedna adresa celý rok, mění se jen název podle sezóny: 20. 12.–31. 1. „Povánoční výprodeje <rok Vánoc>“,
    únor „Zimní“, 15. 6.–31. 8. „Letní“, jinak „Výprodeje“. Pod 10 akcí noindex a mimo menu i sitemapu.
  - Úvod: `HomeHub.astro` pod výpisem, odkazy na kategorie, „Akce <obchod>“ a „<obchod> slevový kód“ s počty
    (jen indexovatelné stránky). Úvod je nejsilnější stránka, odkazy z něj nesou nejvíc.
  - Detail akce: „Další akce“ s odkazy na kategorii, nadřazenou kategorii, značku, obchod a kódy obchodu (jen
    indexovatelné, s počtem).
  - `/kupony/<obchod>/`: titulek „X slevový kód až −N % a kupóny (měsíc)“, když se vejde do 60 znaků a N ≥ 10;
    otázky „Jaký je teď nejlepší slevový kód X?“ (nejvyšší % mezi skutečnými kódy, jinak nejlepší akce) a
    „Kolik kódů teď platí?“ z živých dat.
  - Dokud nikdo nehlasuje (`priceMode`), řadí se záložky podle ceny: titulky a H1 `/nejzhavejsi/` a `/trendy/`
    to říkají, `/trendy/` (řazení podle %) je pak noindex, protože je to stejný seznam jako `/vyprodej/`.
  - `facetDeals` má cache v rámci buildu (detail akce se ptá na počty pro odkazy).
- **Třetí kolo, hustší texty (23. 12.):**
  - Průvodci kategorií `src/data/category-guides.ts` (ručně psané, jen obecně ověřitelná fakta: zákon, štítky,
    normy; nic o podmínkách konkrétního obchodu) → „Jak nakupovat … ve slevě“ v `FacetAbout` (kotva `#rady`).
  - Detail akce: `DealVerdict.astro` „Je to výhodná cena?“: cena a doprava, srovnání podle druhu, nejnižší
    cena za N dní, pořadí v kategorii (jen horní polovina, nízké pořadí nic neříká, medián nafukují slevy
    z ceníků), platnost, odkaz na rady kategorie.
  - `/kupony/<obchod>/`: „Slevy v X v kostce“ (počty, nejvyšší a typická sleva, konec platnosti, složení
    nabídek, kategorie zboží, práva spotřebitele).
  - **Past: pojmenované entity ve feedech** (`&aacute;`, `&scaron;`): parser je dřív měnil na mezeru („Zlat
    edice“). Opraveno v `parse.ts` (`decodeNamed`), rozbité popisy v D1 vyprázdněné (`body = ''`). Feedy CJ se
    stahují jen v plném nočním běhu, do té doby mají v cache starý rozbitý text: `looksMangled` (describe.ts) ho nikdy
    nevybere, popis se doplní až z čerstvého stažení.

## Kategorie (rozšířeno 24. 12. 2026, Kenny)
- 15 hlavních kategorií (nově **Nábytek** a **Dětské zboží**) a 43 podkategorií podle toho, jak sortiment dělí české obchody a Heureka. Seznam: `CATEGORIES` v `src/data/catalog.ts`.
- Produkt zařadí `src/import/categories.ts` (`ruleCategory`): první pravidlo, které sedí na „kategorie z feedu + název“, jinak výchozí kategorie obchodu. Konkrétní pravidla jsou nad obecnými (kryt na iPhone → příslušenství, zahradní nábytek → zahrada). Léky podle kategorie feedu → Lékárna. Testy: `tests/unit/categories.test.ts`; nové pravidlo = nový řádek v testu.
- Výchozí kategorii obchodů s jasným sortimentem přebíjí `SHOP_CATEGORY` v `catalog.ts` (to, co hádají skripty sítí z jejich kategorií, bývá moc obecné).
- Strop „jedna kategorie max. čtvrtina běhu“ počítá hlavní kategorie (podkategorie se sčítají k rodiči).
- Stránka podkategorie se indexuje a ukáže v menu až se 2 živými akcemi. Živé akce, které jsou pořád ve feedech, se přeřadí při dalším importu (UPDATE category u živých kandidátů).

## Výprodej podle druhu zboží + titulky na „výprodej“ (24. 12. 2026, Kenny: „brutálně onpage, 1 000 lidí denně“)
- **Data (Marketing Miner, cs):** mimo potraviny lidé hledají „<zboží> výprodej“, ne „<zboží> v akci“: výprodej povlečení
  8 500/měs., zahradní nábytek 2 500, komody 1 400, elektrokola 1 100, LEGO výprodej 1 000, „<obchod> výprodej“
  (JYSK 2 300, Alza 1 700). „<zboží> akce“ jsou skoro jen potraviny z letáků, ty nemáme.
- **`/vyprodej/<druh>/`** (`src/lib/sale-types.ts`, stránka `src/pages/vyprodej/[typ]/[...page].astro`): živé akce
  jednoho druhu zboží (regex na název + povolené hlavní kategorie), od největší slevy, text z dat (počty, největší
  a typická sleva, nejlevnější nabídka, obchody, otázky, 2 rady z průvodce kategorie). Indexuje se od 3 živých akcí
  (`SALE_TYPE_MIN_DEALS`), jinak noindex a žádné odkazy; bez živé akce se stránka nestaví. Odkazy: rozcestník
  `/vyprodej/`, text pod kategorií, „Další akce“ na detailu, sitemapa. Druh, který má vlastní kategorii (TV, LEGO,
  matrace), se neopakuje — tam cílí stránka kategorie.
- **Titulky kategorií a značek** „X výprodej a akce – slevy až −N % (měsíc rok)“ (zkracuje se do 60 znaků), H1
  „X: výprodej a akce“, interní odkazy „X ve výprodeji“. Obchody zůstávají „X akce a výprodej – …“.
- **Import bere 400 nejlepších akcí za běh** (`ZL_MAX_DEALS`, dřív 160): kandidátů je ~45 tisíc, se 160 držel web
  ~500 živých akcí a stránky druhů zboží by zůstaly prázdné.

## Slevové kódy z kuponmatu (27. 12. 2026, Kenny: „ano rozšiř“ — zlevnilo smí konkurovat kuponmatu)
- `scripts/fetch-coupons.ts` má pátý zdroj `km`: veřejné repo HuyKenny/kuponmat-cz (`data/posts-coupon.jsonl` + `terms.jsonl` z raw.githubusercontent; lokálně `KM_DATA_DIR`). Klíč `km-c:<id kuponmatu>`, import je bere jako kupóny (vyprší, když z listu zmizí).
- Bere jen kódy, které kuponmat našel MIMO sítě (`muj_*`, ruční, Affial…); kódy z eHubu/CJ/AP/Dognetu taháme sami s vlastními ID. Stejný kód od sítě má přednost (dedup obchod+kód).
- Vynechává: obchody mimo katalog, `noCoupons` (program zakazuje kupónové weby), 18+ obchody, exkluzivní kódy kuponmatu (`exclusive` nebo „kuponmat“ v kódu/textu), kódy s víc zápornými hlasy, kódy bez konce platnosti starší 120 dní (sezónní — Vánoce, jaro, Black Friday… — 45 dní).
- Odkaz vždy NÁŠ affil (`ourLink`); obchody jen z CJ dostanou holý textový odkaz našeho website id (`link-search link-type=Text Link`, jedno volání na 50 inzerentů).
- Při spuštění 27. 12.: ~36 nových kódů u 24 obchodů (bez CJ obchodů, ty přibudou v Actions s CJ klíčem). Kódy u obchodů mimo náš katalog (Zalando, Expert, Myprotein, Nespresso…) zatím ne — chtělo by to obchody bez affilu s čistým odkazem.
