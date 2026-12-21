import { useEffect, useMemo, useState } from 'preact/hooks';
import { api, kc } from './http';
import { LOCAL_KEY, PENDING_KEY, fold, lastSeen, markSeen, matches, readLocal, type DataDeal, type LocalAlert } from './alert-local';

interface Cat { slug: string; name: string; parent?: string }
interface Group { title: string; items: { label: string; q: string }[] }
type ServerAlert = { id: number; query: string; category: string | null; maxPrice: number | null; minDiscount: number | null; email: number; active: number };
type Draft = Omit<LocalAlert, 'id' | 'createdAt'>;

const blank = (query: string): Draft => ({ query, category: null, maxPrice: null, minDiscount: null });
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage off: nothing to keep */ } };

export default function AlertsOnboarding({ categories, groups, mail }: { categories: Cat[]; groups: Group[]; mail: boolean }) {
  const params = new URLSearchParams(location.search);
  const [deals, setDeals] = useState<DataDeal[] | null>(null);
  const [user, setUser] = useState<boolean | null>(mail ? null : false);
  const [server, setServer] = useState<ServerAlert[]>([]);
  const [local, setLocal] = useState<LocalAlert[]>(readLocal());
  const [draft, setDraft] = useState<Draft[]>(() => (params.get('q') ? [blank(params.get('q')!.slice(0, 60))] : []));
  const [input, setInput] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [email, setEmail] = useState('');
  const [byMail, setByMail] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const seen = useMemo(() => lastSeen(), []); // read before this visit is recorded

  const loadMe = () => api<{ alerts: ServerAlert[] }>('/api/me', undefined, { redirect401: false }).then((m) => { setUser(true); setServer(m.alerts); return true; }).catch(() => { setUser(false); return false; });

  useEffect(() => {
    fetch('/hlidani/data.json').then((r) => r.json()).then((j: { deals: DataDeal[] }) => setDeals(j.deals)).catch(() => setDeals([]));
    // remember this visit: the header badge counts only deals newer than this
    markSeen();
    if (!mail) return;
    loadMe().then(async (logged) => {
      // back from the e-mailed login link: save what was picked before logging in
      let pending: Draft[] = [];
      try { pending = JSON.parse(localStorage.getItem(PENDING_KEY) ?? '[]'); } catch { /* nothing pending */ }
      if (logged && pending.length) {
        await saveToAccount(pending, true);
        localStorage.removeItem(PENDING_KEY);
        setMsg({ ok: true, text: `Hotovo, hlídáme ${pending.length === 1 ? `„${pending[0]!.query}“` : `${pending.length} ${pending.length < 5 ? 'věci' : 'věcí'}`}. Nové akce pošleme e-mailem.` });
      }
    });
  }, []);

  const count = (a: Draft) => (deals ? deals.filter((d) => matches(a, d)).length : null);
  const preview = useMemo(() => {
    if (!deals || !draft.length) return [];
    const seenIds = new Set<number>();
    return deals.filter((d) => draft.some((a) => matches(a, d)) && !seenIds.has(d.i) && seenIds.add(d.i)).slice(0, 6);
  }, [deals, draft]);

  function add(q: string) {
    const query = q.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (query.length < 2) { setMsg({ ok: false, text: 'Napište aspoň 2 znaky.' }); return; }
    if (draft.some((a) => fold(a.query) === fold(query))) return;
    if (draft.length >= 10) { setMsg({ ok: false, text: 'Najednou přidejte nejvýš 10 hlídání.' }); return; }
    setMsg(null);
    setDraft([...draft, blank(query)]);
    setInput('');
  }
  const patch = (i: number, p: Partial<Draft>) => setDraft(draft.map((a, j) => (j === i ? { ...a, ...p } : a)));

  async function saveToAccount(list: Draft[], withMail: boolean) {
    for (const a of list) {
      await api('/api/alerts', { query: a.query, category: a.category ?? '', maxPrice: a.maxPrice, minDiscount: a.minDiscount, email: withMail });
    }
    await loadMe();
  }

  function saveLocal(list: Draft[]) {
    const now = new Date().toISOString().slice(0, 19);
    const next = [...list.map((a, i) => ({ ...a, id: Date.now() + i, createdAt: now })), ...local].slice(0, 30);
    write(LOCAL_KEY, next);
    setLocal(next);
  }

  async function submit(e: Event) {
    e.preventDefault();
    if (!draft.length) { setMsg({ ok: false, text: 'Nejdřív vyberte, co hlídat.' }); return; }
    setBusy(true); setMsg(null);
    try {
      if (user) {
        await saveToAccount(draft, byMail);
        setMsg({ ok: true, text: byMail ? 'Uloženo. Nové akce pošleme e-mailem a uvidíte je i v účtu.' : 'Uloženo. Nové akce uvidíte v účtu.' });
      } else if (mail && email) {
        write(PENDING_KEY, draft);
        await api('/api/auth/login', { email, next: '/hlidani/?ulozit=1' }, { redirect401: false });
        setMsg({ ok: true, text: `Poslali jsme odkaz na ${email}. Klikněte na něj a hlídání se uloží. Heslo nepotřebujete.` });
      } else {
        saveLocal(draft);
        setMsg({ ok: true, text: 'Uloženo v tomto prohlížeči. Když se objeví nová akce, ukážeme ji tady a v horní liště.' });
      }
      setDraft([]);
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function removeLocal(id: number) {
    const next = local.filter((a) => a.id !== id);
    write(LOCAL_KEY, next);
    setLocal(next);
  }
  async function act(id: number, action: string) { await api('/api/alerts/update', { id, action }); loadMe(); }
  async function moveToAccount() {
    setBusy(true);
    try { await saveToAccount(local, true); write(LOCAL_KEY, []); setLocal([]); setMsg({ ok: true, text: 'Hlídání z prohlížeče jsou teď v účtu a chodí e-mailem.' }); }
    catch (err) { setMsg({ ok: false, text: (err as Error).message }); }
    finally { setBusy(false); }
  }

  const catName = (s: string | null) => (s ? categories.find((c) => c.slug === s)?.name : null);
  const describe = (a: Draft) => [catName(a.category), a.maxPrice != null && `do ${kc(a.maxPrice * 100)}`, a.minDiscount && `sleva od ${a.minDiscount} %`].filter(Boolean).join(' · ');

  return (
    <>
      {params.get('odhlaseni') === 'ok' && <p class="notice" role="status">E-maily k tomuto hlídání jsme vypnuli. Upozornění v účtu zůstávají.</p>}
      <form class="panel onb" onSubmit={submit} noValidate>
        <h2><span class="step">1</span>Co chcete hlídat?</h2>
        <div class="onb-add">
          <input class="input" id="onb-q" value={input} maxLength={60} placeholder="např. lego, airpods, robotický vysavač"
            onInput={(e) => setInput((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(input); } }} aria-label="Co hlídat" />
          <button type="button" class="btn btn-outline" onClick={() => add(input)}>Přidat</button>
        </div>
        <p class="hint">Hledáme v názvu akce, bez ohledu na diakritiku. Musí sedět všechna slova.</p>

        {draft.length > 0 && (
          <ul class="onb-draft">
            {draft.map((a, i) => {
              const n = count(a);
              return (
                <li>
                  <div class="onb-row">
                    <b>{a.query}</b>
                    <span class="sub">{n == null ? '…' : n === 0 ? 'teď nic, dáme vědět' : `teď ${n} ${n === 1 ? 'akce' : n < 5 ? 'akce' : 'akcí'}`}{describe(a) && ` · ${describe(a)}`}</span>
                    <span class="acts-inline">
                      <button type="button" class="btn-sm" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>Upřesnit</button>
                      <button type="button" class="btn-sm is-danger" aria-label={`Odebrat ${a.query}`} onClick={() => setDraft(draft.filter((_, j) => j !== i))}>×</button>
                    </span>
                  </div>
                  {open === i && (
                    <div class="grid3">
                      <div class="field"><label for={`c${i}`}>Kategorie</label><select class="select" id={`c${i}`} value={a.category ?? ''} onChange={(e) => patch(i, { category: (e.target as HTMLSelectElement).value || null })}><option value="">Všechny</option>{categories.map((c) => <option value={c.slug}>{c.parent ? '– ' : ''}{c.name}</option>)}</select></div>
                      <div class="field"><label for={`p${i}`}>Nejvýš za (Kč)</label><input class="input" id={`p${i}`} inputMode="numeric" value={a.maxPrice ?? ''} onInput={(e) => { const v = Number((e.target as HTMLInputElement).value.replace(/\D/g, '')); patch(i, { maxPrice: v || null }); }} /></div>
                      <div class="field"><label for={`d${i}`}>Sleva aspoň (%)</label><input class="input" id={`d${i}`} inputMode="numeric" value={a.minDiscount ?? ''} onInput={(e) => { const v = Number((e.target as HTMLInputElement).value.replace(/\D/g, '')); patch(i, { minDiscount: v >= 1 && v <= 95 ? v : null }); }} /></div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {groups.map((g) => (
          <div class="onb-group">
            <h3>{g.title}</h3>
            <div class="chips">
              {g.items.map((s) => {
                const on = draft.some((a) => fold(a.query) === fold(s.q));
                return <button type="button" class={on ? 'chip-btn on' : 'chip-btn'} aria-pressed={on} onClick={() => (on ? setDraft(draft.filter((a) => fold(a.query) !== fold(s.q))) : add(s.q))}>{on ? '✓ ' : '+ '}{s.label}</button>;
              })}
            </div>
          </div>
        ))}

        {preview.length > 0 && (
          <div class="onb-preview">
            <h3>Takové akce by vám teď přišly</h3>
            <ul>{preview.map((d) => <li><a href={d.h}>{d.t}</a><span class="sub">{d.s}{d.p != null && d.p > 0 && ` · ${kc(d.p)}`}{d.o ? ` · −${d.o} %` : ''}</span></li>)}</ul>
          </div>
        )}

        <h2 class="onb-step2"><span class="step">2</span>Jak vám dáme vědět?</h2>
        {user ? (
          <label class="check"><input type="checkbox" checked={byMail} onChange={(e) => setByMail((e.target as HTMLInputElement).checked)} /> Posílat e-mailem (každý e-mail má odkaz na odhlášení). Vždy je uvidíte i v účtu.</label>
        ) : mail ? (
          <div class="field">
            <label for="onb-email">E-mail pro upozornění</label>
            <input class="input" id="onb-email" type="email" autocomplete="email" value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} />
            <span class="hint">Pošleme jednorázový odkaz. Po kliknutí se hlídání uloží a založíme vám účet, heslo není potřeba. Bez e-mailu hlídání uložíme jen v tomto prohlížeči.</span>
          </div>
        ) : (
          <p class="hint">Hlídání uložíme v tomto prohlížeči. Nové akce ukážeme tady a v horní liště webu, když Zlevnilo otevřete. E-mailová upozornění brzy přidáme.</p>
        )}
        {msg && <p class={msg.ok ? 'ok' : 'error'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
        <button class="btn btn-primary" type="submit" disabled={busy || user === null}>
          {busy ? 'Ukládám…' : user ? 'Uložit hlídání' : mail && email ? 'Uložit a poslat odkaz' : 'Uložit hlídání'}
        </button>
      </form>

      {user && local.length > 0 && (
        <div class="panel"><p>V tomto prohlížeči máte {local.length === 1 ? '1 hlídání uložené' : `${local.length} hlídání uložených`} bez účtu.</p><button type="button" class="btn btn-outline" style="margin-top:8px" disabled={busy} onClick={moveToAccount}>Přenést do účtu</button></div>
      )}

      {(server.length > 0 || local.length > 0) && (
        <section class="panel" aria-labelledby="h-mine">
          <h2 id="h-mine">Moje hlídání</h2>
          <ul class="rows">
            {server.map((a) => (
              <li>
                <span><b>{a.query}</b>{!a.active && <span class="pill" style="margin-left:6px">pozastaveno</span>}<br /><span class="sub">{[describe({ query: a.query, category: a.category, maxPrice: a.maxPrice, minDiscount: a.minDiscount }), a.email ? 'i e-mailem' : 'jen v účtu'].filter(Boolean).join(' · ')}</span></span>
                <span class="acts-inline">
                  <button class="btn-sm" type="button" onClick={() => act(a.id, a.active ? 'pause' : 'resume')}>{a.active ? 'Pozastavit' : 'Obnovit'}</button>
                  <button class="btn-sm" type="button" onClick={() => act(a.id, a.email ? 'email_off' : 'email_on')}>{a.email ? 'Bez e-mailu' : 'S e-mailem'}</button>
                  <button class="btn-sm is-danger" type="button" onClick={() => act(a.id, 'delete')} aria-label={`Smazat hlídání ${a.query}`}>Smazat</button>
                </span>
              </li>
            ))}
            {local.map((a) => {
              const found = deals ? deals.filter((d) => matches(a, d)) : [];
              const fresh = found.filter((d) => d.a > (seen > a.createdAt ? seen : a.createdAt));
              return (
                <li>
                  <span>
                    <b>{a.query}</b>{fresh.length > 0 && <span class="pill is-new" style="margin-left:6px">{fresh.length} nové</span>}<br />
                    <span class="sub">{[describe(a), 'v tomto prohlížeči', deals && `teď ${found.length}`].filter(Boolean).join(' · ')}</span>
                    {found.length > 0 && <span class="found">{found.slice(0, 3).map((d) => <a href={d.h}>{d.t}</a>)}{found.length > 3 && <a href={`/hledat/?q=${encodeURIComponent(a.query)}`}>Všech {found.length}</a>}</span>}
                  </span>
                  <span class="acts-inline"><button class="btn-sm is-danger" type="button" onClick={() => removeLocal(a.id)} aria-label={`Smazat hlídání ${a.query}`}>Smazat</button></span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
