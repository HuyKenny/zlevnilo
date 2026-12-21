# Design audit: reference listing (mydealz.de), measured 2026-12-20

Source: public logged-out mydealz.de in light mode, consent dismissed with "Ohne Zustimmung weiter".
Measured with headless Chromium 131 on Linux aarch64, DPR 1, `getBoundingClientRect` + `getComputedStyle`.
Mobile = `isMobile` + `hasTouch` + iPhone UA. Reference screenshots live only in a local folder outside the repository
(outside the repo, never published). No reference code, CSS, logo, mascot, photos or texts are reused.

## A. Measured values

### Breakpoints (viewport sweep 420–1400 px)
- **W3 = 768 px:** from 768 up, the desktop card (226 px image column, 198 px photo, title 18/26, price 24/32). Below 768: mobile card.
- **W4 = 1024 px:** from 1024 up, the right sidebar and the full first header row (Menu / Deal alarm / Login / + Post).
  Below 1024: a fixed bottom bar (Menu, Alarms, Post, Login) and a compact header (logo + search).
- Page container: `max-width 1280px; padding 0 16px` → content 1248 px. Below 768 the page padding is 8 px.
- Listing columns at 1363: list 940 + 8 gap + sidebar 300. At 1200: 880 + 288 (the sidebar shrinks with the viewport);
  1100: 804 + 264; 1024: 734 + 258. List share ≈ 75 % of the container, capped at 940/300.

### Top strip + header (1363 × 936)
- Disclosure strip: y 0–26, 12 px text, centred, light grey background.
- Header row 1: y 26, height 56, white. Logo 141 × 55 hit area at x 58. Menu button 89 × 40, radius pill, 1 px #C5C7CA, text 14 px.
  Search input 40 px tall, radius pill, 1 px rgba(3,12,25,.23), 14/20 text, 35 px left padding for the icon, flexible width (392 px at 1363).
  "Deal alarm" text button 16/24 w700, login 16/24 w700 with a 16 px person icon, "+ Post" 107 × 36 outlined green (1 px #30A83C, text #30A83C).
- Header row 2: y 82, height 46. Items are 36 px tall flat tags, radius 8, 16/24 w400, 4 px horizontal padding, 8 px chevron on dropdowns.
- Header total height 102 (y 26–128), sticky.

### Hero
- Box: padding 16, y 128–255. H1 at y 144: 48/62 w700, #000. Below 768: 32/42.
- Subline: 20/28 w400, rgba(4,8,13,.59) ≈ #6B6E72 on white. Below 768: 16/24.
- Tabs row: tab text 14–16 px, active green with a 3 px green underline; white area ends at y ≈ 307 (desktop).
- Filter button: outlined pill on the right, slider icon.

### Listing background and section title
- Page background below the hero: rgb(233,234,236) = #E9EAEC.
- Section title "Beliebte Deals" ~20 px bold, grey; one explanatory line 16 px grey.
- First card at y = 392 (1363 and 1024), y = 427 at 390.

### Deal card, desktop (≥ 768)
- `article`: 940 × 273 (short description) – 296 px (longer), bg #FFF, radius 8,
  shadow `0 4px 12px rgba(11,22,44,.09)`; hover shadow `0 8px 17px rgba(11,22,44,.09), 0 6px 20px rgba(11,22,44,.09), 0 0 0 1px rgba(9,24,47,.13)`.
- Gap between cards: 8 px (392 → 673 with height 273).
- Image column: 226 px wide, full card height, padding 12. Photo frame 202 × 202 (white, radius 8), image 198 × 198, vertically centred.
- Header row: padding 16 16 0, height 52. Vote box at x +242 (card x 58 → 300), 116 × 36, pill, bg rgba(15,55,95,.05), padding 0 4.
  Vote buttons 28 × 28 circles, 1 px rgba(3,12,25,.23), white; down arrow #034EB1, up arrow #CE1736.
  Temperature 16/24 w700, hot = #CE1736 (rendered colour), between the buttons with 4 px margins.
- Time chip right-aligned: 30 px tall, radius 4, padding 4 8, 14/20 text rgba(4,8,13,.59), bg rgba(15,55,95,.05);
  expiry variant: text #CE1736 on #FCF3F2.
- Title: y = card + 68, 18/26 w700, #000 (visited/hot variants green), 2 lines max.
- Price row directly below title (y + 122): price 24/32 w700 #30A83C; struck-through old price 16/24 #6B6D70 with 4 px gap;
  discount badge 16/24 w700 #197E25 on #DEFDE4, radius 4, padding 2 4; shipping 16/24 rgba(4,8,13,.59) with an 18 × 14 truck icon;
  12 px gaps; a 1 × 23 px divider; "available at {shop}" 14/20 (shop w700 black) and author 14/20 with an 18 px round avatar.
- Description: 14/20 rgba(4,8,13,.59), 2 lines clamp, 7 px top padding.
- Footer: height 56, padding 0 16 16. Comments (22 × 21 icon + count, 14 px w700 #6B6D70), share 36 × 36, bookmark 36 × 36.
  CTA group right-aligned, 40 px tall pill; the solid green CTA "Kopieren und Weiterleiten*" with an external-link icon.
  For a deal without a code the reference shows a plain green pill "Zum Deal*".

### Deal card, mobile (< 768, measured at 390)
- Card 374 wide (8 px page padding), radius 8, 244–292 px tall.
- The vote box sits top-left above the photo (x 20, y +12), white background; the time chip top-right.
- Image column 136 px wide; photo frame 112, image 108 × 108.
- Title 16/24 w700, 3 lines clamp; price 20/28; old price 16/24; badge 14/20; shipping 14/20; shop/author 12/18, stacked.
- Description hidden. Footer: comments + share left, CTA pill right (flexible width).
- Bottom bar fixed, 70 px, white, 1 px top border rgba(9,24,47,.13).

### Sidebar (≥ 1024)
- 300 px white card, radius 8, top aligned with the first card (y 392). Padding 16 0 65.
- Header: title 18/26 w700 + 28 × 28 close button (16 px cross, #6B6D70).
- 3 rows, each 104 px tall with 16 px between: thumbnail 112 × 104 (radius 8, white frame), temperature badge over the photo,
  title 14/20 3 lines, price 20 px bold green, old price struck.
- Footer link "Discover more →" 14 px w700 green.

### Detail page (1440)
- Breadcrumbs 12 px grey under the header. White panel 970 px wide (x 235–1205), radius 8.
- Expiry notice: full-width light-blue box (#EAF2FD-ish), blue text, clock icon, 56 px tall.
- Gallery left (thumbnails 48 px column + main photo ~300 px), info column right from x 691:
  vote box + comment/share/save on one row, "posted 2 days ago" 14 px grey, H1 ~24/32 w700,
  price 32/40 green + old price + badge, shipping line, CTA 56 px tall pill.
- Mobile detail: photo carousel full width, then vote box + icons, title 20/28, price 20/28.

### Typography and colour (computed)
- Font: "Averta CY" (commercial, no licence → not used). Weights in use: 400, 700.
- Text #000; secondary rgba(4,8,13,.59); neutral #6B6D70; brand green #30A83C; green text on light green #197E25 / #DEFDE4;
  hot red #CE1736; cold blue #034EB1; page grey #E9EAEC; borders #C5C7CA, #DFE1E4, rgba(3,12,25,.23).

## B. Our own estimates and decisions (not measured)
- **Font:** Averta CY is not licensed here. Candidates hosted locally: Plus Jakarta Sans and DM Sans (both with Czech glyphs).
  Selection by the width of the H1 "Co dnes zlevnilo?" and the title wrap on the card; see section C after the comparison.
- **Contrast:** #30A83C on white is 3.0:1. That passes only for large/bold text (the 24 px price is fine),
  but not for 14 px green text or white 14 px text on a green button. We use #1F8A2E (≈ 4.6:1) for small green text and
  as the CTA background with white text; the price stays #2E9E3A (3.3:1, 24 px bold = large text).
  Secondary grey rgba(4,8,13,.59) on white ≈ 5.0:1 – kept.
- **Hero:** our H1 "Co dnes zlevnilo?" uses the same 48/62 and 20/28 metrics.
- The tab underline thickness (3 px) and the section-title size (20 px) are estimated from screenshots, not from computed styles.

## C. Results of the comparison
See `docs/vizualni-kontrola.md` (filled in after each visual-check round).
