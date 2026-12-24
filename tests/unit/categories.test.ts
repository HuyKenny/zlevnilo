import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../../src/data/catalog';
import { CAT_RULES, ruleCategory } from '../../src/import/categories';

describe('product categories', () => {
  const cases: [string | null, string, string | null][] = [
    [null, 'Apple iPhone 15 Pro 128GB Black Titanium', 'mobilni-telefony'],
    [null, 'Samsung Galaxy S24 8GB/256GB, šedá', 'mobilni-telefony'],
    [null, 'Kryt na iPhone 15 Pro MagSafe', 'prislusenstvi-k-telefonum'],
    [null, 'Lenovo IdeaPad 5 notebook 16" Ryzen 7', 'notebooky-pocitace'],
    [null, 'Samsung QE55Q80D 55" QLED televize', 'televize'],
    [null, 'Elden Ring (PC) Steam klíč', 'herni-konzole-hry'],
    [null, 'Garmin Fenix 8 chytré hodinky', 'chytre-hodinky'],
    [null, 'Fender Squier Stratocaster elektrická kytara', 'hudebni-nastroje'],
    [null, 'Zahradní nábytek ratanový set 4 osoby', 'zahrada'],
    [null, 'Rohová sedačka Kondela Lavena, šedá', 'nabytek'],
    [null, 'Taštičková matrace Dormeo 90×200', 'matrace'],
    [null, 'Kancelářská židle ergonomická Diablo', 'kancelarske-zidle'],
    [null, 'Aku šroubovák Makita 18 V', 'naradi'],
    [null, 'LED žárovka E27 10 W teplá bílá', 'osvetleni'],
    [null, 'Umyvadlová baterie Grohe Eurosmart', 'koupelna'],
    [null, 'Povlečení bavlna 140×200 + 70×90', 'bytovy-textil'],
    [null, 'Husky Spací pytel Muny -10 °C', 'turistika'],
    [null, 'Elektrokolo Crussis e-Atland 7.9', 'cyklistika'],
    [null, 'Rybářský prut Delphin feeder 3,6 m', 'rybareni'],
    [null, 'Sjezdové lyže Atomic Redster 2025', 'zimni-sporty'],
    [null, 'Kettlebell 16 kg litinový', 'fitness'],
    [null, 'Podprsenka push-up Lanotte, černá', 'spodni-pradlo'],
    [null, 'Stříbrný náhrdelník se zirkonem', 'sperky'],
    [null, 'Cestovní kufr skořepinový L 75 cm', 'tasky-batohy'],
    [null, 'Kočárek Cybex Priam 4 set', 'kocarky'],
    [null, 'Autosedačka Britax Römer Kidfix i-Size', 'autosedacky'],
    [null, 'Whisky Jameson 0,7 l 40 %', 'alkohol'],
    [null, 'Zrnková káva Lavazza Qualità Rossa 1 kg', 'kava-caj'],
    [null, 'GymBeam Protein Just Whey 1000 g', 'doplnky-stravy'],
    [null, 'Maybelline řasenka Lash Sensational', 'kosmetika'],
    [null, 'Šampon na vlasy Kérastase 250 ml', 'pece-o-vlasy'],
    ['Léky | Volně prodejné léky | Bolest', 'Paralen 500 mg 24 tablet', 'lekarna'],
    [null, 'Zážitek: Jízda ve Ferrari 15 minut', 'zazitky'],
    [null, 'Pneumatika Michelin Alpin 6 205/55 R16', 'pneumatiky'],
    [null, 'LEGO Technic 42171 Mercedes-AMG F1', 'lego'],
    [null, 'Dámské tenisky Nike Air Max', 'obuv'],
    [null, 'Sluneční brýle Ray-Ban Aviator', 'slunecni-bryle'],
    [null, 'Nějaký úplně obecný produkt', null],
  ];
  for (const [cat, title, want] of cases) it(`${title} → ${want}`, () => expect(ruleCategory(cat, title)).toBe(want));

  it('every rule points at an existing category', () => {
    const slugs = new Set(CATEGORIES.map((c) => c.slug));
    expect(CAT_RULES.map(([, c]) => c).filter((c) => !slugs.has(c))).toEqual([]);
    expect(slugs.has('lekarna')).toBe(true);
  });
  it('subcategories hang under an existing top-level category', () => {
    const top = new Set(CATEGORIES.filter((c) => !c.parent).map((c) => c.slug));
    expect(CATEGORIES.filter((c) => c.parent && !top.has(c.parent)).map((c) => c.slug)).toEqual([]);
  });
});
