import { useEffect, useState } from 'preact/hooks';
import { api, dealHref, dt, kc } from './http';

type Me = {
  user: { name: string; email: string; role: string };
  saved: { id: number; slug: string; title: string; price: number | null; shop: string; status: string }[];
  voteCount: number;
  notifications: { id: number; createdAt: string; readAt: string | null; query: string; dealId: number; slug: string; title: string; price: number | null }[];
  submitted: { id: number; slug: string; title: string; moderation: string; createdAt: string }[];
};
const MOD: Record<string, [string, string]> = { pending: ['Čeká na schválení', 'is-wait'], approved: ['Zveřejněno', 'is-ok'], rejected: ['Zamítnuto', ''] };

export default function Account() {
  const [me, setMe] = useState<Me | null>(null);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    api<Me>('/api/me').then((m) => { setMe(m); setName(m.user.name); }).catch(() => {});
  }, []);
  if (!me) return <div class="panel"><p>Načítám účet…</p></div>;

  const unread = me.notifications.filter((n) => !n.readAt).length;
  async function rename(e: Event) {
    e.preventDefault(); setErr(''); setMsg('');
    try { await api('/api/me', { name }); setMsg('Přezdívka uložena.'); } catch (e2) { setErr((e2 as Error).message); }
  }
  async function readAll() {
    await api('/api/notifications/read', {});
    setMe({ ...me!, notifications: me!.notifications.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })) });
  }
  async function logout() {
    await api('/api/auth/logout', {});
    location.href = '/';
  }

  return (
    <>
      {new URLSearchParams(location.search).has('vitejte') && <p class="notice" style="margin-bottom:8px">Účet je založený. Můžete si upravit přezdívku.</p>}
      <section class="panel" aria-labelledby="h-notif">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <h2 id="h-notif">Upozornění {unread > 0 && <span class="pill is-wait">{unread} nová</span>}</h2>
          {unread > 0 && <button class="btn-sm" type="button" onClick={readAll}>Označit jako přečtené</button>}
        </div>
        {me.notifications.length ? (
          <ul class="rows">
            {me.notifications.map((n) => (
              <li><span><a href={dealHref(n)}>{n.title}</a> {n.price != null && <b>{kc(n.price)}</b>}<br /><span class="sub">Hlídání „{n.query}“ · {dt(n.createdAt)}</span></span>{!n.readAt && <span class="pill is-wait">nové</span>}</li>
            ))}
          </ul>
        ) : <p class="sub" style="margin-top:8px">Zatím nic. <a href="/hlidani/">Nastavte si hlídání</a> a upozorníme vás tady.</p>}
      </section>
      <section class="panel" aria-labelledby="h-saved">
        <h2 id="h-saved">Uložené akce</h2>
        {me.saved.length ? <ul class="rows">{me.saved.map((d) => <li><a href={dealHref(d)}>{d.title}</a><span class="sub">{kc(d.price)}{d.status !== 'active' ? ' · skončila' : ''}</span></li>)}</ul> : <p class="sub" style="margin-top:8px">Akci uložíte ikonou záložky na kartě.</p>}
      </section>
      <section class="panel" aria-labelledby="h-mine">
        <h2 id="h-mine">Moje příspěvky</h2>
        {me.submitted.length ? <ul class="rows">{me.submitted.map((d) => <li><span>{d.moderation === 'approved' ? <a href={dealHref(d)}>{d.title}</a> : d.title}</span><span class={`pill ${MOD[d.moderation]?.[1] ?? ''}`}>{MOD[d.moderation]?.[0]}</span></li>)}</ul> : <p class="sub" style="margin-top:8px">Zatím žádné. <a href="/pridat/">Přidat akci</a></p>}
        <p class="sub" style="margin-top:12px">Hlasovali jste u {me.voteCount} akcí.</p>
      </section>
      <section class="panel" aria-labelledby="h-prof">
        <h2 id="h-prof">Profil</h2>
        <form onSubmit={rename} style="margin-top:12px">
          <div class="field"><label for="nick">Přezdívka</label><input class="input" id="nick" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} maxLength={20} /><span class="hint">Zobrazuje se u vašich akcí a komentářů. E-mail ({me.user.email}) nikde neukazujeme.</span></div>
          {err && <p class="error" role="alert">{err}</p>}{msg && <p class="ok" role="status">{msg}</p>}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn btn-primary" type="submit">Uložit</button><button class="btn btn-outline" type="button" onClick={logout}>Odhlásit se</button>{me.user.role !== 'user' && <a class="btn btn-outline" href="/moderace/">Moderace</a>}</div>
        </form>
      </section>
    </>
  );
}
