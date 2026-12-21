// Store only public labels and internal links, never account or tracking data.
const key = 'zlevnilo:saved:v1';
type Bookmark = { path: string; title: string };
const allowed = (path: string) => /^\/akce\/[a-z0-9-]+-\d+\/$/.test(path);

export function readBookmarks(): Bookmark[] {
  const values: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
  if (!Array.isArray(values)) throw new Error('Neplatný seznam uložených akcí.');
  return values.filter(row => typeof row?.path === 'string' && allowed(row.path) && typeof row.title === 'string').slice(0,200);
}

export function toggleBookmark(path: string, title: string): boolean {
  if (!allowed(path) || !title) throw new Error('Neplatný odkaz.');
  const items = readBookmarks();
  const exists = items.some(item => item.path === path);
  if (!exists && items.length >= 200) throw new RangeError('Nejprve odeberte některou z 200 uložených akcí.');
  const next = exists ? items.filter(item => item.path !== path) : [{ path, title }, ...items];
  localStorage.setItem(key, JSON.stringify(next));
  return !exists;
}

export function localBookmarks(toast: (message: string) => void, guest: boolean) {
  const root = document.querySelector<HTMLElement>('[data-bookmarks]');
  const buttons = guest ? [...document.querySelectorAll<HTMLButtonElement>('[data-save]')] : [];
  function change(path: string, title: string) {
    try {
      const added = toggleBookmark(path, title);
      paint();
      toast(added ? 'Uloženo v tomto prohlížeči' : 'Odebráno z uložených akcí');
    } catch (err) {
      toast(err instanceof RangeError ? err.message : 'Uložení se nezdařilo. Zkontrolujte úložiště prohlížeče.');
    }
  }
  function paint() {
    let list: Bookmark[];
    try { list = readBookmarks(); }
    catch {
      if (root) root.textContent = 'Úložiště prohlížeče není dostupné.';
      return;
    }
    const ids = new Set(list.map(item => item.path.match(/-(\d+)\/$/)?.[1]));
    for (const btn of buttons) {
      const saved = ids.has(btn.dataset.save);
      btn.setAttribute('aria-pressed',String(saved));
      btn.setAttribute('aria-label',saved ? 'Odebrat z uložených' : 'Uložit v tomto prohlížeči');
      const label = btn.querySelector('[data-save-label]');
      if (label) label.textContent = saved ? 'Uloženo' : 'Uložit';
    }
    if (!root) return;
    root.replaceChildren();
    root.hidden = !guest && !list.length;
    if (!list.length) root.textContent = 'Zatím tu nic není. U nabídky použijte ikonu záložky.';
    for (const item of list) {
      const row = document.createElement('div');
      row.className = 'saved-row';
      const link = document.createElement('a');
      link.href = item.path;
      link.textContent = item.title;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn btn-outline';
      remove.textContent = 'Odebrat';
      remove.setAttribute('aria-label','Odebrat ' + item.title);
      remove.addEventListener('click',() => change(item.path, item.title));
      row.append(link,remove);
      root.append(row);
    }
  }
  for (const btn of buttons) {
    btn.addEventListener('click', e => {
      e.preventDefault();
      const article = btn.closest('article');
      const heading = article?.querySelector<HTMLElement>('.card-title a, h1');
      const url = heading instanceof HTMLAnchorElement ? heading.pathname : location.pathname;
      change(url, heading?.textContent?.trim() ?? '');
    });
  }
  window.addEventListener('storage',e => { if (!e.key || e.key === key) paint(); });
  window.addEventListener('pageshow',paint);
  paint();
}
