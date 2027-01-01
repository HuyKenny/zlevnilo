import { describe, expect, it } from 'vitest';
import { contradictsPrice } from '../../src/import/page-check';

const ld = (...p: number[]) => `<script type="application/ld+json">{${p.map((x) => `"price":"${x}"`).join(',')}}</script>`;

describe('price on the product page', () => {
  it('a shop that charges more than its feed says', () => {
    expect(contradictsPrice(`${ld(4119, 3404.13)}<b>4 119 Kč</b>`, 373600)).toBe(true);
    expect(contradictsPrice(`${ld(3199, 4749)}<b>3&nbsp;199 Kč</b>`, 276900)).toBe(true);
  });
  it('a feed without VAT', () => {
    expect(contradictsPrice('<s>559 Kč</s> <b>499 Kč</b> bez DPH 412 Kč', 41417)).toBe(true);
    expect(contradictsPrice('<b>499 Kč</b> bez DPH 412 Kč', 49900)).toBe(false);
  });
  it('the same price, however it is written', () => {
    expect(contradictsPrice(`${ld(16545, 20019)}<b>20 019 Kč</b>`, 2001900)).toBe(false);
    expect(contradictsPrice(`${ld(26490)}<b>20 019 Kč</b>`, 2001900)).toBe(false);
    expect(contradictsPrice(`${ld(26490)}<span data-p="20019"></span>`, 2001900)).toBe(false);
    expect(contradictsPrice(`${ld(999)}<b>1 005 Kč</b>`, 100000)).toBe(false);
  });
  it('no evidence, no verdict', () => {
    expect(contradictsPrice('<div id="app"></div>', 100000)).toBe(false);
    expect(contradictsPrice('doprava 99 Kč', 100000)).toBe(false);
    expect(contradictsPrice(`${ld(100)}doprava 99 Kč`, 100000)).toBe(false);
  });
});
