import { describe, expect, it } from 'vitest';
import { bestDescription, descriptionScore, looksMangled, stripShopTalk } from '../../src/import/describe';
import { cleanDescription, decodeNamed } from '../../src/import/parse';

const real =
  'Kulmofén Sencor SHS 9100RS kombinuje fén a kulmu v jednom přístroji. Rotační kartáč se otáčí oběma směry, takže vlny vytvoříte na obě strany hlavy. ' +
  'Ionizace omezuje krepatění a tři teplotní stupně s funkcí studeného vzduchu šetří vlasy. Součástí balení jsou dva nástavce různého průměru.';

describe('feed description → plain text', () => {
  it('drops HTML (escaped too), links, e-mails and phone numbers, keeps paragraphs', () => {
    const raw = `&lt;p&gt;${real}&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Výkon 1 000 W&nbsp;a ionizace&lt;/li&gt;&lt;/ul&gt;<script>x()</script> Více na https://www.shop.cz/x nebo info@shop.cz, tel. 777 123 456.`;
    const t = cleanDescription(raw)!;
    expect(t).not.toMatch(/<|&lt;|https?:|@|777/);
    expect(t).toContain('Výkon 1 000 W a ionizace');
    expect(t.split('\n\n').length).toBeGreaterThan(1);
  });
  it('decodes named accented letters instead of dropping them (feeds write "&aacute;", "&scaron;")', () => {
    const raw = 'Zlat&aacute; edice je p&#345;ipravena p&aacute;nem Kouzeln&iacute;kem. Obsah balen&iacute;: kouzeln&aacute; h&#367;lka, &Scaron;a&scaron;ek, sloven&scaron;tina, &uring;, &Ecaron;, &lcaron;, -7&deg;C, &amp;eacute; a&nbsp;dal&scaron;&iacute;ch 150 trik&uring;.';
    const t = cleanDescription(raw)!;
    expect(t).toContain('Zlatá edice je připravena pánem Kouzelníkem');
    expect(t).toContain('kouzelná hůlka, Šašek, slovenština, ů, Ě, ľ, -7°C, é a dalších 150 triků.');
    expect(decodeNamed('Garmin VENU&reg; X1 &foo;')).toBe('Garmin VENU® X1 &foo;');
  });
  it('cuts at a sentence end and ignores stubs', () => {
    expect(cleanDescription(real.repeat(5))!.length).toBeLessThanOrEqual(1200);
    expect(cleanDescription(real.repeat(5))!.endsWith('.')).toBe(true);
    expect(cleanDescription('Krátký text.')).toBeNull();
  });
});

describe('best description among partners', () => {
  it('skips Czech text that lost its accented letters', () => {
    const broken = 'Zlat edice je připravena na m předn m Kouzeln kem Pavlem Kož kem pro kluky i holky, kteř propadli kouzlu čarov n .';
    expect(looksMangled(broken)).toBe(true);
    expect(looksMangled(real)).toBe(false);
    expect(looksMangled('Wireless headphones with active noise cancelling and a long battery life for travel and work.')).toBe(false);
    expect(bestDescription([{ shop: 'a', text: broken }, { shop: 'b', text: real }])?.shop).toBe('b');
  });
  it('strips shop advertising and prefers the informative text', () => {
    expect(stripShopTalk(`${real} Doprava zdarma od 1 500 Kč. Skladem v naší prodejně.`)).toBe(real);
    const best = bestDescription([
      { shop: 'a', text: 'KULMOFÉN SENCOR, KULMA, FÉN, VLASY, KARTÁČ, IONIZACE, STYLING, DÁREK, NOVINKA, AKCE, TOP, HIT, LEVNĚ, SKLADEM' },
      { shop: 'b', text: real },
      { shop: 'c', text: null },
    ]);
    expect(best?.shop).toBe('b');
    expect(descriptionScore('krátké')).toBeLessThan(0);
  });
});
