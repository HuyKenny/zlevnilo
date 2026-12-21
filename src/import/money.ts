/**
 * Parses a feed price into integer haléře without floating point: "7 990,00 CZK", "7990.00", "1.299,50 Kč",
 * "7990". Returns null for anything unparseable or non-CZK. Never trusts locale-dependent Number().
 */
export function parseMoney(raw: unknown): number | null {
  if (raw == null) return null;
  let s = String(raw).trim().replace(/\u00a0/g, ' ');
  if (!s) return null;
  const cur = s.match(/[A-Za-z]{3}$|Kč$/i)?.[0];
  if (cur && !/^(czk|kč)$/i.test(cur)) return null;
  s = s.replace(/(czk|kč)$/i, '').trim().replace(/\s+/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;
  // the last separator followed by exactly 1–2 digits is the decimal point; any other separator groups thousands
  const m = s.match(/^(.*?)[.,](\d{1,2})$/);
  const whole = (m ? m[1]! : s).replace(/[.,]/g, '');
  const frac = m ? m[2]!.padEnd(2, '0') : '00';
  if (!/^\d+$/.test(whole) || whole.length > 9) return null;
  return Number(whole) * 100 + Number(frac);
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
