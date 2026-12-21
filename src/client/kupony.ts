/**
 * /kupony/: search shops and codes in one box, category and discount-kind filters, sorting, "show more".
 * State lives in the URL (?q=, ?kat=, ?typ=, ?razeni=) so a filtered view can be shared; the canonical stays /kupony/.
 */
const root = document.querySelector<HTMLElement>('[data-kupony]');
if (root) init(root);

function init(root: HTMLElement) {
  const $ = <T extends Element>(s: string) => root.querySelector<T>(s)!;
  const $$ = <T extends Element>(s: string) => [...root.querySelectorAll<T>(s)];
  const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const q = $<HTMLInputElement>('[data-q]');
  const clear = $<HTMLButtonElement>('[data-clear]');
  const sort = $<HTMLSelectElement>('[data-sort]');
  const list = $<HTMLOListElement>('[data-list]');
  const items = $$<HTMLLIElement>('[data-item]');
  const tiles = $$<HTMLLIElement>('[data-shop-tile]');
  const groups = $$<HTMLElement>('[data-group]');
  const onlyCodes = $<HTMLInputElement>('[data-only-codes]');
  const hits = $<HTMLElement>('[data-hits]');
  const hitsList = $<HTMLUListElement>('[data-hits-list]');
  const popular = root.querySelector<HTMLElement>('[data-when-idle]');
  const count = $<HTMLElement>('[data-count]');
  const empty = $<HTMLElement>('[data-empty]');
  const moreWrap = $<HTMLElement>('[data-more-wrap]');
  const watch = $<HTMLAnchorElement>('[data-watch]');
  const STEP = 24;
  let shown = STEP;
  const state = { q: '', cat: '', kinds: new Set<string>(), sort: 'doporucene' };

  // restore from the URL
  const u = new URL(location.href);
  state.q = u.searchParams.get('q') ?? '';
  state.cat = u.searchParams.get('kat') ?? '';
  for (const k of (u.searchParams.get('typ') ?? '').split(',').filter(Boolean)) state.kinds.add(k);
  state.sort = u.searchParams.get('razeni') ?? 'doporucene';
  if (![...sort.options].some((o) => o.value === state.sort)) state.sort = 'doporucene';
  if (!$$<HTMLButtonElement>('[data-cat]').some((b) => b.dataset.cat === state.cat)) state.cat = '';
  q.value = state.q;
  sort.value = state.sort;

  const words = () => plain(state.q).split(/\s+/).filter(Boolean);
  const matches = (text: string, ws: string[]) => ws.every((w) => text.includes(w));

  function apply(resetPaging = true) {
    if (resetPaging) shown = STEP;
    const ws = words();
    for (const b of $$<HTMLButtonElement>('[data-cat]')) b.setAttribute('aria-pressed', String(b.dataset.cat === state.cat));
    for (const b of $$<HTMLButtonElement>('[data-kind]')) b.setAttribute('aria-pressed', String(state.kinds.has(b.dataset.kind!)));
    clear.hidden = !state.q;

    // codes: filter, sort, page
    const ok = items.filter((li) => {
      if (state.cat && li.dataset.cat !== state.cat) return false;
      const kind = li.dataset.kind!.split(' ');
      for (const k of state.kinds) if (!kind.includes(k)) return false;
      return matches(li.dataset.text!, ws);
    });
    const num = (li: HTMLElement, k: string) => Number(li.dataset[k]);
    const by: Record<string, (a: HTMLElement, b: HTMLElement) => number> = {
      doporucene: (a, b) => num(a, 'rank') - num(b, 'rank'),
      sleva: (a, b) => num(b, 'save') - num(a, 'save') || num(a, 'rank') - num(b, 'rank'),
      konci: (a, b) => num(a, 'exp') - num(b, 'exp') || num(a, 'rank') - num(b, 'rank'),
      nove: (a, b) => num(b, 'new') - num(a, 'new'),
    };
    ok.sort(by[state.sort] ?? by.doporucene!);
    const okSet = new Set(ok);
    for (const li of items) li.hidden = true;
    ok.forEach((li, i) => {
      list.appendChild(li); // keeps the DOM order = the visible order (screen readers, tab order)
      li.hidden = i >= shown;
    });
    for (const li of items) if (!okSet.has(li)) list.appendChild(li);
    count.textContent = String(ok.length);
    empty.hidden = ok.length > 0;
    moreWrap.hidden = ok.length <= shown;

    // shops A–Z: same search and category, optionally only shops with codes
    for (const t of tiles) {
      t.hidden = (state.cat !== '' && t.dataset.cat !== state.cat) || (onlyCodes.checked && t.dataset.codes === '0') || !matches(t.dataset.text!, ws);
    }
    for (const g of groups) g.hidden = !g.querySelector('[data-shop-tile]:not([hidden])');

    // a search shows the matching shops first: people mostly type a shop name
    hitsList.replaceChildren();
    if (ws.length) {
      const found = tiles.filter((t) => matches(t.dataset.text!, ws) && (!state.cat || t.dataset.cat === state.cat));
      found.sort((a, b) => Number(b.dataset.codes) - Number(a.dataset.codes));
      for (const t of found.slice(0, 8)) {
        const c = t.cloneNode(true) as HTMLLIElement;
        c.hidden = false;
        c.removeAttribute('data-shop-tile');
        c.querySelectorAll('img').forEach((img) => img.removeAttribute('loading'));
        hitsList.appendChild(c);
      }
    }
    hits.hidden = hitsList.childElementCount === 0;
    $<HTMLElement>('[data-empty-none]').hidden = !hits.hidden;
    $<HTMLElement>('[data-empty-shop]').hidden = hits.hidden;
    if (popular) popular.hidden = ws.length > 0 || state.cat !== '' || state.kinds.size > 0;
    watch.href = state.q ? `/hlidani/?q=${encodeURIComponent(state.q)}` : '/hlidani/';

    // URL
    const url = new URL(location.href);
    const set = (k: string, v: string) => (v ? url.searchParams.set(k, v) : url.searchParams.delete(k));
    set('q', state.q.trim());
    set('kat', state.cat);
    set('typ', [...state.kinds].join(','));
    set('razeni', state.sort === 'doporucene' ? '' : state.sort);
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  }

  let timer = 0;
  q.addEventListener('input', () => {
    state.q = q.value;
    clearTimeout(timer);
    timer = window.setTimeout(() => apply(), 120);
  });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { q.value = ''; state.q = ''; apply(); }
    if (e.key === 'Enter') {
      e.preventDefault();
      // Enter on an exact shop name opens that shop
      const first = hitsList.querySelector<HTMLAnchorElement>('a');
      const exact = first && plain(first.querySelector('.sc-name')?.textContent ?? '') === plain(state.q);
      if (exact) location.href = first.href;
      else document.getElementById(hits.hidden ? 'h-codes' : 'h-hits')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  clear.addEventListener('click', () => { q.value = ''; state.q = ''; apply(); q.focus(); });
  sort.addEventListener('change', () => { state.sort = sort.value; apply(); });
  onlyCodes.addEventListener('change', () => apply(false));
  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-cat],[data-kind],[data-more],[data-reset]');
    if (!b) return;
    if (b.dataset.cat !== undefined) state.cat = b.dataset.cat;
    else if (b.dataset.kind) {
      if (state.kinds.has(b.dataset.kind)) state.kinds.delete(b.dataset.kind);
      else state.kinds.add(b.dataset.kind);
    }
    else if (b.hasAttribute('data-more')) { shown += STEP; apply(false); return; }
    else if (b.hasAttribute('data-reset')) { state.cat = ''; state.kinds.clear(); state.q = ''; q.value = ''; }
    apply();
  });

  if (state.q || state.cat || state.kinds.size || state.sort !== 'doporucene') apply();
}
