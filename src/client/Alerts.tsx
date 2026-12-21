import { useEffect, useState } from 'preact/hooks';
import { api, kc } from './http';

interface Cat { slug: string; name: string; parent?: string }
type Alert = { id: number; query: string; category: string | null; maxPrice: number | null; minDiscount: number | null; email: number; active: number };

export default function Alerts({ categories }: { categories: Cat[] }) {
  const params = new URLSearchParams(location.search);
  const [user, setUser] = useState<boolean | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [f, setF] = useState({ query: params.get('q') ?? '', category: '', maxPrice: '', minDiscount: '', email: false });
  const [err, setErr] = useState('');
  const unsub = params.get('odhlaseni');

  const load = () => api<{ alerts: Alert[] }>('/api/me', undefined, { redirect401: false }).then((m) => { setUser(true); setAlerts(m.alerts); }).catch(() => setUser(false));
  useEffect(() => { load(); }, []);

  async function add(e: Event) {
    e.preventDefault(); setErr('');
    try {
      await api('/api/alerts', { query: f.query, category: f.category, maxPrice: f.maxPrice ? Number(f.maxPrice) : null, minDiscount: f.minDiscount ? Number(f.minDiscount) : null, email: f.email });
      setF({ ...f, query: '', maxPrice: '', minDiscount: '' });
      load();
    } catch (e2) { setErr((e2 as Error).message); }
  }
  async function act(id: number, action: string) { await api('/api/alerts/update', { id, action }); load(); }

  const empty = (
    <div class="empty">
      <img src="/brand/empty-alerts.webp" srcset="/brand/empty-alerts.webp 1x, /brand/empty-alerts@2x.webp 2x" width="200" height="232" alt="" />
      <p>Zatím nic nehlídáte. Zadejte, co chcete koupit, a dáme vědět, až se objeví akce.</p>
    </div>
  );

  return (
    <>
      {unsub === 'ok' && <p class="notice" role="status" style="margin-bottom:8px">E-maily k tomuto hlídání jsme vypnuli. Upozornění v účtu zůstávají.</p>}
      {unsub === 'chyba' && <p class="notice is-dead" role="alert" style="margin-bottom:8px">Odkaz pro odhlášení nesedí. Vypněte e-maily přímo tady po přihlášení.</p>}
      {user === false ? (
        <div class="panel">{empty}<p style="text-align:center"><a class="btn btn-primary" href={`/prihlaseni/?next=${encodeURIComponent('/hlidani/' + location.search)}`}>Přihlásit se a hlídat</a></p></div>
      ) : (
        <>
          <form class="panel" onSubmit={add} noValidate>
            <h2>Nové hlídání</h2>
            <div class="field" style="margin-top:12px"><label for="a-q">Co hlídat</label><input class="input" id="a-q" value={f.query} onInput={(e) => setF({ ...f, query: (e.target as HTMLInputElement).value })} placeholder="např. lego 42172, rtx 5070" required /><span class="hint">Hledáme v názvu akce bez ohledu na diakritiku; musí sedět všechna slova.</span></div>
            <div class="grid2">
              <div class="field"><label for="a-cat">Kategorie</label><select class="select" id="a-cat" value={f.category} onChange={(e) => setF({ ...f, category: (e.target as HTMLSelectElement).value })}><option value="">Všechny</option>{categories.map((c) => <option value={c.slug}>{c.parent ? '– ' : ''}{c.name}</option>)}</select></div>
              <div class="field"><label for="a-max">Nejvýš za (Kč)</label><input class="input" id="a-max" inputMode="numeric" value={f.maxPrice} onInput={(e) => setF({ ...f, maxPrice: (e.target as HTMLInputElement).value })} /></div>
              <div class="field"><label for="a-min">Sleva aspoň (%)</label><input class="input" id="a-min" inputMode="numeric" value={f.minDiscount} onInput={(e) => setF({ ...f, minDiscount: (e.target as HTMLInputElement).value })} /></div>
            </div>
            <div class="field"><label><input type="checkbox" checked={f.email} onChange={(e) => setF({ ...f, email: (e.target as HTMLInputElement).checked })} /> Posílat i e-mailem (každý e-mail má odkaz na odhlášení)</label></div>
            {err && <p class="error" role="alert" style="margin-bottom:12px">{err}</p>}
            <button class="btn btn-primary" type="submit" disabled={user === null}>Hlídat</button>
          </form>
          <section class="panel" aria-labelledby="h-list">
            <h2 id="h-list">Moje hlídání</h2>
            {alerts.length ? (
              <ul class="rows">
                {alerts.map((a) => (
                  <li>
                    <span><b>{a.query}</b>{!a.active && <span class="pill" style="margin-left:6px">pozastaveno</span>}<br /><span class="sub">{[a.category && categories.find((c) => c.slug === a.category)?.name, a.maxPrice != null && `do ${kc(a.maxPrice)}`, a.minDiscount && `sleva od ${a.minDiscount} %`, a.email ? 'i e-mailem' : 'jen v účtu'].filter(Boolean).join(' · ')}</span></span>
                    <span class="acts-inline">
                      <button class="btn-sm" type="button" onClick={() => act(a.id, a.active ? 'pause' : 'resume')}>{a.active ? 'Pozastavit' : 'Obnovit'}</button>
                      <button class="btn-sm" type="button" onClick={() => act(a.id, a.email ? 'email_off' : 'email_on')}>{a.email ? 'Bez e-mailu' : 'S e-mailem'}</button>
                      <button class="btn-sm is-danger" type="button" onClick={() => act(a.id, 'delete')} aria-label={`Smazat hlídání ${a.query}`}>Smazat</button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : empty}
          </section>
        </>
      )}
    </>
  );
}
