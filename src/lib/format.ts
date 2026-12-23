// Czech formatting helpers. All money is integer haléře (1 Kč = 100 h); never floats.
const NBSP = '\u00a0';
const NNBSP = '\u00a0'; // thousands separator: plain NBSP (narrow NBSP renders too tight in many fonts)

export const TZ = 'Europe/Prague';

/** 799000 → "7 990 Kč", 12990 → "129,90 Kč", 0 → "Zdarma". Spaces are non-breaking. */
export function formatCzk(halere: number, opts: { zeroAsFree?: boolean } = {}): string {
  if (!Number.isInteger(halere)) throw new TypeError('halere must be an integer');
  if (halere === 0 && opts.zeroAsFree !== false) return 'Zdarma';
  const neg = halere < 0;
  const abs = Math.abs(halere);
  const kc = Math.floor(abs / 100);
  const h = abs % 100;
  const int = kc.toString().replace(/\B(?=(\d{3})+(?!\d))/g, NNBSP);
  const body = h ? `${int},${h.toString().padStart(2, '0')}` : int;
  return `${neg ? '−' : ''}${body}${NBSP}Kč`;
}

/** Percentage saved, rounded down so we never overstate the discount. */
export function percentOff(price: number, reference: number): number | null {
  if (!(reference > 0) || price < 0 || price >= reference) return null;
  return Math.floor(((reference - price) / reference) * 100);
}

const rtf = new Intl.RelativeTimeFormat('cs', { numeric: 'auto' });

/** "Před 24 min", "Před 3 h", "Před 2 dny"; older than 7 days → date. */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const t = new Date(iso).getTime();
  const diff = Math.round((now.getTime() - t) / 1000);
  if (diff < 60) return 'Právě teď';
  if (diff < 3600) return `Před${NBSP}${Math.floor(diff / 60)}${NBSP}min`;
  if (diff < 86400) return `Před${NBSP}${Math.floor(diff / 3600)}${NBSP}h`;
  const days = Math.floor(diff / 86400);
  if (days <= 7) {
    const s = rtf.format(-days, 'day'); // "před 2 dny", "včera"
    return (s.charAt(0).toUpperCase() + s.slice(1)).replace(/ /g, NBSP);
  }
  return formatDate(iso);
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('cs-CZ', { timeZone: TZ, day: 'numeric', month: 'numeric', year: 'numeric' })
    .format(new Date(iso))
    .replace(/ /g, NBSP);
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('cs-CZ', { timeZone: TZ, day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    .format(new Date(iso))
    .replace(/ /g, NBSP);
}

/** Temperature label, e.g. 342 → "342°", -12 → "−12°". */
export function formatTemp(t: number): string {
  return `${t < 0 ? '−' : ''}${Math.abs(Math.round(t))}°`;
}

/** Czech plural: plural(3, ['komentář','komentáře','komentářů']). */
export function plural(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n);
  if (a === 1) return forms[0];
  if (a >= 2 && a <= 4) return forms[1];
  return forms[2];
}

/** Lower-case, no diacritics, single spaces – for search and slugs. */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugify(s: string, max = 70): string {
  const out = fold(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (out.length <= max) return out;
  const cut = out.slice(0, max);
  return cut.slice(0, cut.lastIndexOf('-') > 20 ? cut.lastIndexOf('-') : max);
}

/**
 * Czech typography for display text: non-breaking spaces after one-letter prepositions/conjunctions,
 * inside digit groups ("3 893"), between a number and its unit ("12 kg", "15 %", "799 Kč").
 */
export function typo(s: string): string {
  return s
    .replace(/(^|[\s(„])([kKsSvVzZoOuUaAiI]) /g, `$1$2${NBSP}`)
    .replace(/(\d) (?=\d{3}\b)/g, `$1${NBSP}`)
    .replace(/(\d) (?=(Kč|kg|g|ml|l|cm|mm|m|TB|GB|MB|W|%|ks|dílků|dílky|let|min|h)(?![\p{L}\d]))/gu, `$1${NBSP}`)
    .replace(/(\d) (?=%)/g, `$1${NBSP}`);
}

/** Cut to at most `max` characters at a word boundary (no half words in titles and meta descriptions). */
export function clipWords(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const at = cut.lastIndexOf(' ');
  return (at > max * 0.6 ? cut.slice(0, at) : t.slice(0, max)).replace(/[\s,;:–-]+$/, '');
}
