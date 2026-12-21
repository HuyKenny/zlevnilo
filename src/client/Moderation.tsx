import { useEffect, useState } from 'preact/hooks';
import { api, dt, kc } from './http';

type Q = {
  deals: { id: number; title: string; url: string; price: number | null; shop: string; category: string; summary: string; createdAt: string; author: string }[];
  reports: { id: number; dealId: number; title: string; reason: string; note: string; createdAt: string }[];
  comments: { id: number; dealId: number; text: string; author: string; createdAt: string }[];
};
const REASON: Record<string, string> = { expired: 'Skončila', price: 'Jiná cena', duplicate: 'Duplicita', spam: 'Spam', other: 'Jiné' };

export default function Moderation() {
  const [q, setQ] = useState<Q | null>(null);
  const [err, setErr] = useState('');
  const load = () => api<Q>('/api/mod/queue').then(setQ).catch((e) => setErr((e as Error).message));
  useEffect(() => { load(); }, []);
  async function act(target: string, id: number, action: string) {
    try { await api('/api/mod/action', { target, id, action }); load(); } catch (e) { setErr((e as Error).message); }
  }
  if (err) return <div class="panel"><p class="error" role="alert">{err}</p></div>;
  if (!q) return <div class="panel"><p>Načítám…</p></div>;
  return (
    <>
      <section class="panel"><h2>Ke schválení ({q.deals.length})</h2>
        {q.deals.length ? <ul class="rows">{q.deals.map((d) => (
          <li><span><b>{d.title}</b> {kc(d.price)}<br /><span class="sub">{d.author} · {d.shop} · {d.category} · {dt(d.createdAt)} · <a href={d.url} rel="noopener nofollow" target="_blank">odkaz</a></span><br /><span class="sub">{d.summary}</span></span>
            <span class="acts-inline"><button class="btn-sm" type="button" onClick={() => act('deal', d.id, 'approve')}>Schválit</button><button class="btn-sm is-danger" type="button" onClick={() => act('deal', d.id, 'reject')}>Zamítnout</button></span></li>
        ))}</ul> : <p class="sub">Nic nečeká.</p>}
      </section>
      <section class="panel"><h2>Nahlášení ({q.reports.length})</h2>
        {q.reports.length ? <ul class="rows">{q.reports.map((r) => (
          <li><span><b>{REASON[r.reason]}</b>: {r.title}{r.note && <><br /><span class="sub">„{r.note}“</span></>}<br /><span class="sub">{dt(r.createdAt)}</span></span>
            <span class="acts-inline"><button class="btn-sm" type="button" onClick={() => act('deal', r.dealId, 'expire').then(() => act('report', r.id, 'resolve'))}>Označit jako skončenou</button><button class="btn-sm" type="button" onClick={() => act('report', r.id, 'resolve')}>Vyřízeno</button></span></li>
        ))}</ul> : <p class="sub">Žádná nahlášení.</p>}
      </section>
      <section class="panel"><h2>Poslední komentáře</h2>
        <ul class="rows">{q.comments.map((c) => (
          <li><span>{c.text}<br /><span class="sub">{c.author} · {dt(c.createdAt)}</span></span><span class="acts-inline"><button class="btn-sm is-danger" type="button" onClick={() => act('comment', c.id, 'hide')}>Skrýt</button></span></li>
        ))}</ul>
      </section>
    </>
  );
}
