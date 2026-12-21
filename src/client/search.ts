// Filters the static result cards by the URL parameters (q, kategorie, obchod, znacka, typ, cena_od, cena_do, doprava, stav).
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const NAMES: Record<string, string> = { kategorie: 'Kategorie', obchod: 'Obchod', znacka: 'Značka', typ: 'Typ', cena_od: 'Od', cena_do: 'Do', doprava: 'Doprava', stav: 'Stav' };
const TYP: Record<string, string> = { deal: 'Akce', coupon: 'Kupóny', freebie: 'Zdarma' };

function run() {
  const p = new URLSearchParams(location.search);
  const q = fold(p.get('q') ?? '');
  const words = q.split(' ').filter(Boolean);
  const kat = p.get('kategorie') ?? '';
  const obchod = p.get('obchod') ?? '';
  const znacka = p.get('znacka') ?? '';
  const typ = p.get('typ') ?? '';
  const od = Number(p.get('cena_od') || 0) * 100;
  const doCena = Number(p.get('cena_do') || 0) * 100;
  const shipFree = p.get('doprava') === 'zdarma';
  const all = p.get('stav') === 'vse';

  const input = document.getElementById('s-q') as HTMLInputElement | null;
  if (input) input.value = p.get('q') ?? '';
  // reflect the URL state in the filter dialog
  const form = document.querySelector<HTMLFormElement>('#filtry form');
  if (form) for (const [k, v] of p) { const el = form.elements.namedItem(k) as HTMLInputElement | HTMLSelectElement | null; if (!el) continue; if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = true; else el.value = v; }

  let n = 0;
  for (const li of document.querySelectorAll<HTMLLIElement>('[data-results] > li')) {
    const d = li.dataset;
    const price = d.price === '' ? null : Number(d.price);
    const ok =
      words.every((w) => d.s!.includes(w)) &&
      (!kat || d.cat === kat || d.parent === kat) &&
      (!obchod || d.shop === obchod) &&
      (!znacka || d.brand === znacka) &&
      (!typ || d.kind === typ) &&
      (!od || (price !== null && price >= od)) &&
      (!doCena || (price !== null && price <= doCena)) &&
      (!shipFree || d.ship === '0') &&
      (all || d.live === '1');
    li.hidden = !ok;
    if (ok) n++;
  }
  const title = document.querySelector('[data-result-title]');
  if (title) title.textContent = q || [...p.keys()].length ? `Nalezeno: ${n}` : `Platné akce: ${n}`;
  document.querySelector<HTMLElement>('[data-no-results]')!.hidden = n > 0;
  const al = document.querySelector<HTMLAnchorElement>('[data-alert-link]');
  if (al && q) al.href = `/hlidani/?q=${encodeURIComponent(p.get('q')!)}`;

  const chips = document.querySelector('[data-active-filters]');
  if (chips) {
    chips.replaceChildren(
      ...[...p.entries()].filter(([k, v]) => k !== 'q' && v && NAMES[k]).map(([k, v]) => {
        const a = document.createElement('a');
        const rest = new URLSearchParams(p);
        rest.delete(k);
        a.href = `/hledat/${rest.size ? `?${rest}` : ''}`;
        a.textContent = `${NAMES[k]}: ${k === 'typ' ? TYP[v] ?? v : k === 'doprava' ? 'zdarma' : k === 'stav' ? 'i skončené' : v} ✕`;
        a.setAttribute('aria-label', `Zrušit filtr ${NAMES[k]}`);
        return a;
      }),
    );
  }
  document.dispatchEvent(new Event('zl:results'));
}
run();
