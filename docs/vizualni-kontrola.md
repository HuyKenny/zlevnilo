# Vizuální kontrola vůči předloze

Předloha: veřejná verze mydealz.de (světlý režim, nepřihlášený), změřená 20. 12. 2026 (`docs/design-audit.md`).
Snímky předlohy a její naměřená data leží jen lokálně mimo repozitář – nejsou v repozitáři ani na webu.
Naše snímky jsou v `shots/` (gitignorováno). Měří `scripts/visual-compare.mjs` (headless Chromium, DPR 1, `getBoundingClientRect`).

Tolerance zadání: mezery ≤ 4 px, geometrie ≤ 8 px. Rozměry, které určuje **text** (počet řádků titulku, šířka ceny, šířka chipu
s časem, šířka vyhledávání = zbytek řádku po českých popiscích), se nesrovnávají absolutně. U nich se srovnává pozice vůči sousedům
(např. cena 2 px pod spodní hranou titulku).

## Kola

| Kolo | Co se měnilo | Výsledek |
|---|---|---|
| r0 | první verze | první karta o 17 px níž (vyšší sekce nad výpisem), hlasování 109 px místo 116, mobilní fotka nahoře místo uprostřed |
| r1 | výška hlavičky a heroa, sekce nad výpisem, logo 142 × 32 | karta při 1363/1024 na y 392 jako předloha, hlavička 102 px, H1 48/62 |
| r2 | boční panel 250 px při 1024 (v r1 omylem 258 – předloha měří i 8 px vnitřní odsazení), mobilní karta (fotka v boxu 160 px uprostřed, text 12 px od fotky, titulek 8 px pod hlasováním), hlasování 116 px (teplota 44 px + okraje 4 px) | všechny prvky dané rozvržením v toleranci, viz tabulka |

## Před a po (snímky, lokálně)

| Pohled | Před (r0) | Po (r2) | Předloha |
|---|---|---|---|
| úvod 1363 | `shots/home-1363-r0.png` | `shots/home-1363-r2.png` | `tmp/zlevnilo-ref/home-1363.png` |
| úvod 1024 | `shots/home-1024-r0.png` | `shots/home-1024-r2.png` | `tmp/zlevnilo-ref/home-1024.png` |
| úvod 390 | `shots/home-390-r0.png` | `shots/home-390-r2.png` | `tmp/zlevnilo-ref/home-390.png` |
| detail 1440 / 390 | `shots/detail-1440.png`, `shots/detail-390.png` | `shots/detail-1440-r2.png`, `shots/detail-390-r2.png` | `tmp/zlevnilo-ref/detail-1440.png`, `detail-390.png` |

## Tabulka rozdílů (kolo r2)

Souřadnice prvků karty jsou relativní k levému hornímu rohu karty.

| Pohled | Prvek | Naše (x/y/w/h) | Předloha | Max. rozdíl px | Stav |
|---|---|---|---|---:|---|
| úvod 1363 | hlavička | 0/26/1363/102 | 0/26/1363/102 | 0 | ✓ |
| úvod 1363 | H1 | 1248/62 | 1248/62 | 0 | ✓ |
| úvod 1363 | vyhledávání (šířka/výška) | 567/40 | 392/40 | 175 | obsah: šířka = zbytek řádku po českých popiscích tlačítek |
| úvod 1363 | karta (šířka/výška) | 940/265 | 940/273 | 8 | obsah: výška podle délky titulku a popisu |
| úvod 1363 | karta: y na stránce | 392 | 392 | 0 | obsah: závisí na délce H1 (naše 1 řádek, předloha 2 na mobilu) |
| úvod 1363 | karta › fotka | 14/34/198/198 | 14/38/198/198 | 4 | ✓ |
| úvod 1363 | karta › hlasování | 242/16/116/36 | 242/16/116/36 | 0 | ✓ |
| úvod 1363 | karta › teplota | 278/22/44/24 | 278/22/44/24 | 0 | ✓ |
| úvod 1363 | karta › titulek (x, y, šířka) | 242/68/682/0 | 242/68/682/0 | 0 | ✓ |
| úvod 1363 | karta › titulek: řádky | 1 | 2 | 0 | obsah: počet řádků podle textu |
| úvod 1363 | karta › cena (pod titulkem, výška) | 0/2/0/32 | 0/2/0/32 | 0 | ✓ |
| úvod 1363 | karta › chip s časem (výška) | 0/0/0/30 | 0/0/0/30 | 0 | ✓ |
| úvod 1363 | karta › chip s časem (pravý okraj) | -16/0/0/0 | -16/0/0/0 | 0 | ✓ |
| úvod 1363 | boční panel (x, šířka) | 1006/0/300/0 | 1005/0/300/0 | 1 | ✓ |
| úvod 1024 | hlavička | 0/26/1024/102 | 0/26/1024/102 | 0 | ✓ |
| úvod 1024 | H1 | 992/62 | 992/62 | 0 | ✓ |
| úvod 1024 | vyhledávání (šířka/výška) | 311/40 | 136/40 | 175 | obsah: šířka = zbytek řádku po českých popiscích tlačítek |
| úvod 1024 | karta (šířka/výška) | 734/307 | 734/296 | 11 | obsah: výška podle délky titulku a popisu |
| úvod 1024 | karta: y na stránce | 392 | 392 | 0 | obsah: závisí na délce H1 (naše 1 řádek, předloha 2 na mobilu) |
| úvod 1024 | karta › fotka | 14/55/198/198 | 14/49/198/198 | 6 | ≈ (≤ 8) |
| úvod 1024 | karta › hlasování | 242/16/116/36 | 242/16/116/36 | 0 | ✓ |
| úvod 1024 | karta › teplota | 278/22/44/24 | 278/22/44/24 | 0 | ✓ |
| úvod 1024 | karta › titulek (x, y, šířka) | 242/68/476/0 | 242/68/476/0 | 0 | ✓ |
| úvod 1024 | karta › titulek: řádky | 1 | 2 | 0 | obsah: počet řádků podle textu |
| úvod 1024 | karta › cena (pod titulkem, výška) | 0/2/0/32 | 0/2/0/32 | 0 | ✓ |
| úvod 1024 | karta › chip s časem (výška) | 0/0/0/30 | 0/0/0/30 | 0 | ✓ |
| úvod 1024 | karta › chip s časem (pravý okraj) | -16/0/0/0 | -16/0/0/0 | 0 | ✓ |
| úvod 1024 | boční panel (x, šířka) | 758/0/250/0 | 758/0/250/0 | 0 | ✓ |
| úvod 390 | hlavička | 0/26/390/102 | 0/26/390/102 | 0 | ✓ |
| úvod 390 | H1 | 374/42 | 358/84 | 42 | obsah: náš nadpis je kratší (1 řádek) |
| úvod 390 | vyhledávání (šířka/výška) | 246/40 | 246/40 | 0 | ✓ |
| úvod 390 | karta (šířka/výška) | 374/284 | 374/292 | 8 | obsah: výška podle délky titulku a popisu |
| úvod 390 | karta: y na stránce | 375 | 427 | 52 | obsah: závisí na délce H1 (naše 1 řádek, předloha 2 na mobilu) |
| úvod 390 | karta › fotka | 14/90/108/108 | 14/90/108/108 | 0 | ✓ |
| úvod 390 | karta › hlasování | 12/12/116/36 | 12/12/116/36 | 0 | ✓ |
| úvod 390 | karta › teplota | 48/18/44/24 | 48/18/44/24 | 0 | ✓ |
| úvod 390 | karta › titulek (x, y, šířka) | 148/56/214/0 | 148/56/214/0 | 0 | ✓ |
| úvod 390 | karta › titulek: řádky | 2 | 3 | 0 | obsah: počet řádků podle textu |
| úvod 390 | karta › cena (pod titulkem, výška) | 0/2/0/28 | 0/2/0/28 | 0 | ✓ |
| úvod 390 | karta › chip s časem (výška) | 0/0/0/30 | 0/0/0/30 | 0 | ✓ |
| úvod 390 | karta › chip s časem (pravý okraj) | -12/0/0/0 | -12/0/0/0 | 0 | ✓ |
| detail 1440 | hlasování (x, velikost) | 691/0/116/36 | 691/0/116/36 | 0 | ✓ |
| detail 1440 | cena vůči hlasování (x) | 0/0/0/0 | 0/0/0/0 | 0 | ✓ |
| detail 1440 | nadpis: písmo | 24px | (měřeno na wrapperu) | 0 | ✓ |
| detail 390 | hlasování (x, velikost) | 16/0/116/36 | 16/0/116/36 | 0 | ✓ |
| detail 390 | cena vůči hlasování (x) | 0/0/0/0 | 0/0/0/0 | 0 | ✓ |
| detail 390 | nadpis: písmo | 20px | (měřeno na wrapperu) | 0 | ✓ |

## Vědomé odchylky
- **Písmo:** Averta CY nemáme v licenci; používáme lokálně hostované písmo s českou diakritikou. Metriky (velikost/řádkování) jsou stejné, šířky slov se liší o jednotky procent.
- **Barvy malého zeleného textu a CTA:** tmavší zelená kvůli kontrastu 4,5 : 1 (předloha má 3,0 : 1). Cena zůstává světlejší, je to velký tučný text.
- **Nadpis heroa** je kratší (zadání), proto je na mobilu první karta o 52 px výš než v předloze – zadání to přímo chce (první akce s cenou a CTA bez scrollování).
- **Logo, maskot, texty a fotky** jsou vlastní, nic z předlohy se nepřebírá.
