/**
 * Parses a feed price into integer haléře without floating point: "7 990,00 CZK", "7990.00", "1.299,50 Kč",
 * "7990". Returns null for anything unparseable or non-CZK. Never trusts locale-dependent Number().
 *
 * `decimal`: the source always writes a decimal separator and never groups thousands (CJ, feeds with long decimals),
 * so "899.072" is 899,07 and not 899 072.
 */
export function parseMoney(raw: unknown, decimal = false): number | null {
  if (raw == null) return null;
  let s = String(raw).trim().replace(/\u00a0/g, ' ');
  if (!s) return null;
  const cur = s.match(/[A-Za-z]{3}$|Kč$/i)?.[0];
  if (cur && !/^(czk|kč)$/i.test(cur)) return null;
  s = s.replace(/(czk|kč)$/i, '').trim().replace(/\s+/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;
  // the last separator followed by 1–2 digits, or by 4 and more (some feeds send "1867,1533"), is the decimal point;
  // followed by exactly 3 digits it groups thousands ("1.299"); every other separator groups thousands
  // (exactly 3 digits after 4 or more leading digits, "3214.072", cannot be a thousands group either)
  const m = s.match(/^(.*?)[.,](\d{1,2}|\d{4,})$/) ?? s.match(/^(\d{4,})[.,](\d{3})$/) ?? (decimal ? s.match(/^(\d+)[.,](\d{3})$/) : null);
  const whole = (m ? m[1]! : s).replace(/[.,]/g, '');
  if (!/^\d+$/.test(whole) || whole.length > 9) return null;
  if (!m) return Number(whole) * 100;
  const d = m[2]!;
  // round half up to haléře: "1867,1533" → 1867,15; "9,995" gets here only with `decimal`
  const frac = d.length <= 2 ? Number(d.padEnd(2, '0')) : Math.round(Number(d.slice(0, 3)) / 10);
  return Number(whole) * 100 + frac;
}

/** GTIN/EAN normalisation with checksum: returns a 13-digit EAN (or 14 for GTIN-14), or null. */
export function normalizeGtin(raw: unknown): string | null {
  if (raw == null) return null;
  const d = String(raw).replace(/\D/g, '');
  if (![8, 12, 13, 14].includes(d.length)) return null;
  const digits = d.split('').map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((a, n, i) => a + n * (i % 2 === 0 ? 3 : 1), 0);
  if ((10 - (sum % 10)) % 10 !== check) return null;
  if (/^0+$/.test(d)) return null;
  if (d.length === 14) return d.startsWith('0') ? d.slice(1) : d;
  return d.padStart(13, '0');
}
