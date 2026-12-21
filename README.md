# Zlevnilo.cz

Komunitní web se slevami: lidé přidávají a hodnotí akce, importér hledá skutečné poklesy cen ve feedech obchodů.
Statické stránky (Astro) + malý Worker na Cloudflare s D1 jen pro hlasy, komentáře, účty a hlídání cen.

**Stav:** běží jen lokálně. Nic není nasazené, DNS se neměnilo. Viz [docs/provoz.md](docs/provoz.md).

## Spuštění (Node 24)

```bash
export PATH=$HOME/.nvm/versions/node/v24.22.3/bin:$PATH
npm install
npm run test:prep        # lokální D1: migrace + seed + import ukázkových feedů + export + build
npx wrangler dev --port 8787 --local
# http://localhost:8787  – přihlašovací odkaz se při MAIL_MODE=log objeví přímo na stránce i v tabulce outbox
```

Bez D1 jde jen statický náhled: `npm run build && npx astro preview` (hlasování a účty pak nefungují).

## Příkazy

| Příkaz | Co dělá |
|---|---|
| `npm run build` | statický build do `dist/` (ze `src/data/generated/deals.json`, jinak z ukázkových dat; obojí lokální = `noindex`) |
| `npm run check` | `astro check` + typová kontrola Workeru |
| `npm run lint` | ESLint |
| `npm test` | jednotkové testy (vitest): částky, EAN, parsery feedů, prahy, URL, řazení, ceny, hlídání |
| `npm run test:api` | integrační test API proti běžícímu `wrangler dev` |
| `npm run e2e` | Playwright, desktop 1363 px + mobil 390 px (Chromium; WebKit v CI s `--with-deps`) |
| `npm run import:sample` | importér nad `samples/feeds/` jen na zkoušku (vypíše kandidáty, nic nezapíše do D1) |
| `npm run fetch:cj` | stáhne produkty obchodů z CJ (`CJ_API_KEY`, `CJ_CID` v prostředí) do `data/feeds/cj/` |
| `npm run fetch:feeds` | stáhne XML feedy eHub obchodů (`FEEDS_JSON` = JSON nebo cesta k souboru; URL nesou tokeny, nikdy do repa) do `data/feeds/ehub/` |
| `npm run import:cj` | vyhodnotí CJ i eHub obchody (srovnání EAN, pokles od minulé kontroly, sleva obchodu), zapíše do lokální D1, export pro build |
| `npm run import:local` | importér + zápis do lokální D1 + export pro build |
| `node scripts/visual-check.mjs` | geometrie a snímky pro vizuální porovnání |

## Struktura

```
src/pages/          statické stránky (výpisy, /akce/slug-id/, /kategorie/, /obchod/, /znacka/, /kupony/, /zdarma/, /hledat/, účet…)
src/components/     DealCard, VoteBox, ListingPage, HotSidebar, FilterDialog…
src/client/         malý klientský JS + Preact ostrůvky (přihlášení, účet, přidání akce, hlídání, moderace, komentáře)
src/server/         Worker API (D1, relace, limity, moderace, hlídání)
src/import/         stahování feedů (bez XXE/SSRF), parsery Google/Heureka, vyhodnocení slev, snímek cen
src/lib/            formátování (cs-CZ, Europe/Prague), řazení, zobrazení ceny, SEO pravidla
migrations/         schéma D1
samples/            ukázková data (akce, feedy) – oddělená od produkce
docs/               provoz a náklady, design audit, vizuální kontrola, značka
```

## Pravidla dat
- Částky vždy v haléřích (celá čísla). Kupón se odečte jen jednou a jen když už není v ceně.
- Srovnání ceny má vždy zdroj: sleva obchodu (přeškrtnutá), další nabídka stejného EAN (≥ 15 %, ≥ 3 obchody), nebo pokles od minulé kontroly (≥ 20 %).
- Provize nikdy neovlivňuje řazení; odkazy s možnou provizí mají `rel="sponsored"` a hvězdičku.
- Ukázková a lokální data se nikdy neindexují (`noindex`, prázdná sitemap, `robots.txt` zakazuje vše).
