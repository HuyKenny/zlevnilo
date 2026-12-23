// Picks the most useful product description among the partners that sell the same item (same EAN).
// Feed texts are written by shops; we prefer the informative ones and drop shop advertising.

/** Sentences about the shop rather than the product (delivery, "our e-shop", ordering, prices). */
const SHOP_TALK = /(doprav[ae]|doručen|skladem|expedujeme|objedn(ej|áv)|e-?shop|naše?(m|í)? prodejn|u nás|v naší nabídce|nakupte|kupte|sleva|akce|výprodej|cen[aěu] (je|platí)|záruk[auy] \d|vrácení zboží)/iu;

export function stripShopTalk(text: string): string {
  return text
    .split(/\n\n/)
    .map((p) => (p.match(/[^.!?]+[.!?]*\s*/g) ?? [p]).filter((s) => !SHOP_TALK.test(s)).join('').trim())
    .filter((p) => p.length > 1)
    .join('\n\n');
}

/** Higher is better: real length up to ~900 characters, several sentences, not shouting, not a keyword list. */
export function descriptionScore(text: string): number {
  const len = text.length;
  if (len < 120) return -1;
  const letters = text.replace(/[^\p{L}]/gu, '');
  const caps = letters.replace(/[^\p{Lu}]/gu, '').length / Math.max(1, letters.length);
  const sentences = (text.match(/[.!?](\s|$)/g) ?? []).length;
  const commas = (text.match(/,/g) ?? []).length;
  let score = Math.min(len, 900) + Math.min(sentences, 8) * 40;
  if (caps > 0.3) score -= 600;
  if (sentences === 0 && commas > 10) score -= 400; // "tag, tag, tag, …"
  return score;
}

/**
 * Czech text that lost its á í é ý ú š: those letters came as named entities the old cleaner dropped ("Zlat edice",
 * 22. 12. 2026). Cached feed files keep such text until the next fetch, so it is never chosen as a description.
 */
export const looksMangled = (text: string) =>
  text.length >= 80 && !/[áíéýúšÁÍÉÝÚŠ]/.test(text) && (text.match(/[čřěžČŘĚŽ]/g) ?? []).length >= 2;

export function bestDescription(options: { shop: string; text: string | null | undefined }[]): { shop: string; text: string } | null {
  let best: { shop: string; text: string; score: number } | null = null;
  for (const o of options) {
    if (!o.text || looksMangled(o.text)) continue;
    const text = stripShopTalk(o.text);
    const score = descriptionScore(text);
    if (score > 0 && (!best || score > best.score)) best = { shop: o.shop, text, score };
  }
  return best && { shop: best.shop, text: best.text };
}
