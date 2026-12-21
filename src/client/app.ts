import { newMatchCount } from './alert-local';
// Progressive enhancement for the static pages. Everything works as plain links without this script;
// it adds votes, bookmarks, sharing, coupon copying, dropdowns and the drawer menu.
// Per-user state comes from ONE batched request (/api/state) per page view, never one per card.

import { localBookmarks } from './bookmarks';
const guest = document.body.dataset.guest === 'true';
type State = {
  user: { name: string; role: string } | null;
  temps: Record<string, number>;
  votes: Record<string, 1 | -1>;
  saved: number[];
};

const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T>(sel) as NodeListOf<T>);

function fmtTemp(t: number) {
  return `${t < 0 ? '−' : ''}${Math.abs(Math.round(t))}°`;
}

function toast(msg: string) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    el.style.cssText =
      'position:fixed;left:50%;bottom:84px;transform:translateX(-50%);background:#111;color:#fff;padding:10px 16px;border-radius:999px;font-size:14px;font-weight:700;z-index:90;max-width:90vw;opacity:0;transition:opacity .2s';
    document.body.append(el);
  }
  el.textContent = msg;
  el.style.opacity = '1';
  clearTimeout((el as unknown as { _t?: number })._t);
  (el as unknown as { _t?: number })._t = window.setTimeout(() => (el!.style.opacity = '0'), 2200);
}

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  });
  if (res.status === 401) {
    location.href = `/prihlaseni/?next=${encodeURIComponent(location.pathname + location.search)}`;
    throw new Error('login required');
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

/* ------------------------------------------------------------ dropdowns + drawer */
for (const dd of $$('[data-dd]')) {
  const btn = dd.querySelector('button')!;
  const close = () => {
    dd.removeAttribute('data-open');
    btn.setAttribute('aria-expanded', 'false');
  };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = !dd.hasAttribute('data-open');
    $$('[data-dd][data-open]').forEach((o) => o !== dd && o.removeAttribute('data-open'));
    dd.toggleAttribute('data-open', open);
    btn.setAttribute('aria-expanded', String(open));
    if (open) {
      // keep the panel inside the viewport (the sub-nav scrolls horizontally on phones)
      const panel = dd.querySelector<HTMLElement>('.dd-panel')!;
      const r = btn.getBoundingClientRect();
      panel.style.position = 'fixed';
      panel.style.top = `${r.bottom + 4}px`;
      panel.style.left = `${Math.max(8, Math.min(r.left, innerWidth - 268))}px`;
      panel.querySelector('a')?.focus();
    }
  });
  dd.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      close();
      btn.focus();
    }
  });
}
document.addEventListener('click', () => $$('[data-dd][data-open]').forEach((d) => d.removeAttribute('data-open')));
addEventListener('scroll', () => $$('[data-dd][data-open]').forEach((d) => d.removeAttribute('data-open')), { passive: true });

const drawer = document.getElementById('menu') as HTMLDialogElement | null;
$$('[data-open-drawer]').forEach((b) => b.addEventListener('click', () => drawer?.showModal()));
drawer?.querySelector('[data-close]')?.addEventListener('click', () => drawer.close());
drawer?.addEventListener('click', (e) => {
  if (e.target === drawer) drawer.close();
});

/* ------------------------------------------------------------ filter dialog */
const filters = document.getElementById('filtry') as HTMLDialogElement | null;
$$('[data-open-filters]').forEach((b) =>
  b.addEventListener('click', (e) => {
    if (!filters) return;
    e.preventDefault();
    filters.showModal();
  }),
);
filters?.querySelector('[data-close]')?.addEventListener('click', () => filters.close());

/* ------------------------------------------------------------ votes, bookmarks, per-user state */
const ids = $$('[data-vote]').map((el) => el.dataset.vote!);
let state: State | null = null;

function paintVote(id: string) {
  if (!state) return;
  const box = document.querySelectorAll<HTMLElement>(`[data-vote="${id}"]`);
  box.forEach((b) => {
    const t = state!.temps[id];
    if (typeof t === 'number') {
      const el = b.querySelector<HTMLElement>('[data-temp]')!;
      el.textContent = fmtTemp(t);
      el.classList.toggle('is-cold', t < 0);
      el.classList.toggle('is-warm', t >= 0 && t < 100);
    }
    const v = state!.votes[id] ?? 0;
    b.querySelector('.v-up')?.setAttribute('aria-pressed', String(v === 1));
    b.querySelector('.v-down')?.setAttribute('aria-pressed', String(v === -1));
  });
}

function paintSaved() {
  if (!state) return;
  $$('[data-save]').forEach((b) => b.setAttribute('aria-pressed', String(state!.saved.includes(Number(b.dataset.save)))));
}

async function loadState() {
  try {
    state = await api<State>(`/api/state?ids=${ids.slice(0, 60).join(',')}`);
  } catch {
    return; // static page keeps its build-time temperatures
  }
  ids.forEach(paintVote);
  paintSaved();
  if (state.user) {
    $$('[data-user-label]').forEach((el) => (el.textContent = state!.user!.name));
    $$<HTMLAnchorElement>('[data-login-link]').forEach((a) => (a.href = '/ucet/'));
  }
  document.dispatchEvent(new CustomEvent('zl:state', { detail: state }));
}
// Without accounts only browsers that have voted need the live state (their arrows); everyone else keeps the
// build-time temperatures and costs no API call.
const VOTED = 'zl-voted';
const voted = () => { try { return !!localStorage.getItem(VOTED); } catch { return false; } };
if (!guest || voted()) loadState();
if (guest || document.querySelector('[data-bookmarks]')) localBookmarks(toast, guest);

/* ------------------------------------------------------------ coupon reveal: shop opens in a new tab, the code stays here */
const cdlg = document.querySelector<HTMLDialogElement>('[data-coupon-dialog]');
function revealCoupon(a: HTMLElement, copyNow: boolean) {
  if (!cdlg) return;
  const q = <T extends HTMLElement>(sel: string) => cdlg.querySelector<T>(sel)!;
  const code = a.dataset.code ?? '';
  q('[data-cd-shop]').textContent = a.dataset.shop ?? '';
  q('[data-cd-text]').textContent = a.dataset.text ?? '';
  q('[data-cd-code]').textContent = code;
  q('[data-cd-coderow]').hidden = !code;
  q('[data-cd-nocode]').hidden = !!code;
  q('[data-cd-hint]').textContent = copyNow
    ? code ? 'Kód máte ve schránce a obchod jsme otevřeli v nové záložce. Vložte ho v košíku do pole pro slevový kód.' : 'Obchod jsme otevřeli v nové záložce.'
    : code ? 'Kód vložte v košíku do pole pro slevový kód.' : '';
  q('[data-cd-valid]').textContent = a.dataset.valid ?? '';
  q('[data-cd-terms]').textContent = a.dataset.terms ?? '';
  q<HTMLAnchorElement>('[data-cd-go]').href = a.getAttribute('href')!;
  q<HTMLAnchorElement>('[data-cd-detail]').href = `${a.dataset.detail}#nahlasit`;
  const copyBtn = q<HTMLButtonElement>('[data-cd-copy]');
  copyBtn.onclick = () => navigator.clipboard?.writeText(code).then(() => { copyBtn.querySelector('[data-lbl]')!.textContent = 'Zkopírováno'; }, () => {});
  copyBtn.querySelector('[data-lbl]')!.textContent = 'Kopírovat';
  if (copyNow && code) navigator.clipboard?.writeText(code).then(() => { copyBtn.querySelector('[data-lbl]')!.textContent = 'Zkopírováno'; }, () => {});
  if (!cdlg.open) cdlg.showModal();
  history.replaceState(null, '', `#kod-${a.dataset.reveal}`);
}
cdlg?.addEventListener('close', () => { if (location.hash.startsWith('#kod-')) history.replaceState(null, '', location.pathname + location.search); });
cdlg?.addEventListener('click', (e) => { if (e.target === cdlg) cdlg.close(); });
// a shared link /kupony/shop/#kod-123 opens the code without opening the shop again
const kod = /^#kod-(\d+)$/.exec(location.hash);
if (kod) { const a = document.querySelector<HTMLElement>(`[data-reveal="${kod[1]}"]`); if (a) revealCoupon(a, false); }

document.addEventListener('click', async (e) => {
  const t = e.target as HTMLElement;

  const reveal = t.closest<HTMLElement>('[data-reveal]');
  if (reveal && cdlg && !(e as MouseEvent).ctrlKey && !(e as MouseEvent).metaKey && !(e as MouseEvent).shiftKey) {
    // the link itself opens the shop in a new tab (target=_blank); here we only show the code
    revealCoupon(reveal, true);
    return;
  }

  const vbtn = t.closest<HTMLButtonElement>('[data-vote] button.v');
  if (vbtn) {
    e.preventDefault();
    e.stopPropagation();
    const box = vbtn.closest<HTMLElement>('[data-vote]')!;
    const id = box.dataset.vote!;
    const dir = Number(vbtn.dataset.dir) as 1 | -1;
    const current = state?.votes[id] ?? 0;
    const next = current === dir ? 0 : dir; // same arrow again = remove the vote
    box.querySelectorAll('button').forEach((b) => (b.disabled = true));
    try {
      const r = await api<{ temperature: number; vote: 0 | 1 | -1 }>('/api/vote', { dealId: Number(id), dir: next });
      try { if (guest) localStorage.setItem(VOTED, '1'); } catch { /* private mode: arrows just won't persist */ }
      state ??= { user: null, temps: {}, votes: {}, saved: [] };
      state.temps[id] = r.temperature;
      if (r.vote) state.votes[id] = r.vote;
      else delete state.votes[id];
      paintVote(id);
      toast(r.vote === 1 ? 'Hlas: horké' : r.vote === -1 ? 'Hlas: studené' : 'Hlas odebrán');
    } catch (err) {
      if ((err as Error).message !== 'login required') toast((err as Error).message);
    } finally {
      box.querySelectorAll('button').forEach((b) => (b.disabled = false));
    }
    return;
  }

  const save = t.closest<HTMLButtonElement>('[data-save]');
  if (save && !guest) {
    e.preventDefault();
    const id = Number(save.dataset.save);
    try {
      const r = await api<{ saved: boolean }>('/api/save', { dealId: id });
      state ??= { user: null, temps: {}, votes: {}, saved: [] };
      state.saved = r.saved ? [...state.saved, id] : state.saved.filter((x) => x !== id);
      paintSaved();
      toast(r.saved ? 'Uloženo do oblíbených' : 'Odebráno z oblíbených');
    } catch (err) {
      if ((err as Error).message !== 'login required') toast((err as Error).message);
    }
    return;
  }

  const share = t.closest<HTMLButtonElement>('[data-share]');
  if (share) {
    e.preventDefault();
    const url = new URL(share.dataset.share!, location.origin).href;
    if (navigator.share) navigator.share({ url }).catch(() => {});
    else {
      await navigator.clipboard?.writeText(url).catch(() => {});
      toast('Odkaz zkopírován');
    }
    return;
  }

  const copy = t.closest<HTMLElement>('[data-copy]');
  if (copy) {
    // copy the code, then let the link open the shop in a new tab
    navigator.clipboard?.writeText(copy.dataset.copy!).then(
      () => toast(`Kód ${copy.dataset.copy} zkopírován`),
      () => {},
    );
  }
});

/* ------------------------------------------------------------ sidebar "Nejžhavější" close / restore */
const side = document.querySelector<HTMLElement>('[data-hotbox]');
if (side) {
  const restore = side.nextElementSibling as HTMLButtonElement | null;
  try { side.hidden = localStorage.getItem('zl-hot-hidden') === '1'; } catch { /* optional preference */ }
  side.querySelector('[data-close]')?.addEventListener('click', () => {
    side.hidden = true;
    try { localStorage.setItem('zl-hot-hidden', '1'); } catch { /* optional preference */ }
    restore?.focus();
  });
  restore?.addEventListener('click', () => {
    side.hidden = false;
    try { localStorage.removeItem('zl-hot-hidden'); } catch { /* optional preference */ }
  });
}

/* ------------------------------------------------------------ remember the list position for "back" from a detail */
const KEY = `zl-scroll:${location.pathname}${location.search}`;
addEventListener('pagehide', () => sessionStorage.setItem(KEY, String(scrollY)));
document.addEventListener('zl:results', () => {
  // dynamic lists (search) render after load; restore the position once they exist
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const y = Number(sessionStorage.getItem(KEY) || 0);
  if (nav?.type === 'back_forward' && y > 0) scrollTo(0, y);
});

/* ------------------------------------------------------------ "Nefunguje? Nahlaste to" from a coupon opens the report form */
if (location.hash === '#nahlasit') document.querySelector<HTMLDetailsElement>('#nahlasit details')?.setAttribute('open', '');

/* ------------------------------------------------------------ long coupon lists: the rest is in the page, shown on request */
document.querySelector<HTMLButtonElement>('[data-show-more]')?.addEventListener('click', (e) => {
  document.querySelectorAll<HTMLElement>('[data-more]').forEach((li) => { li.hidden = false; });
  (e.currentTarget as HTMLElement).parentElement!.remove();
});

/* ------------------------------------------------------------ header badge: new deals for alerts kept in this browser */
if (location.pathname !== '/hlidani/') {
  newMatchCount().then((n) => {
    if (!n) return;
    for (const b of document.querySelectorAll<HTMLElement>('[data-alert-badge]')) {
      b.textContent = n > 9 ? '9+' : String(n);
      b.hidden = false;
      b.parentElement?.setAttribute('aria-label', `Hlídání: ${n} ${n === 1 ? 'nová akce' : n < 5 ? 'nové akce' : 'nových akcí'}`);
    }
  }).catch(() => { /* the badge is a nicety */ });
}
