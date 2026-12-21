import { useEffect, useState } from 'preact/hooks';
import type { Comment } from '@/lib/types';

interface Props { dealId: number; initial: Comment[] }

const NBSP = '\u00a0';
function rel(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'právě teď';
  if (s < 3600) return `před${NBSP}${Math.floor(s / 60)}${NBSP}min`;
  if (s < 86400) return `před${NBSP}${Math.floor(s / 3600)}${NBSP}h`;
  return new Date(iso).toLocaleDateString('cs-CZ', { timeZone: 'Europe/Prague' });
}
function hue(name: string) {
  return [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
}

export default function Comments({ dealId, initial }: Props) {
  const [items, setItems] = useState<Comment[]>(initial);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    // fresh comments from D1 (the static HTML holds the build-time copy)
    fetch(`/api/comments?deal=${dealId}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ comments: Comment[] }>) : null))
      .then((j: { comments: Comment[] } | null) => {
        if (j?.comments) setItems(j.comments);
      })
      .catch(() => {});
  }, [dealId]);

  async function submit(e: Event) {
    e.preventDefault();
    setErr('');
    const t = text.trim();
    if (t.length < 2) return setErr('Napište alespoň pár slov.');
    setBusy(true);
    try {
      const res = await fetch('/api/comments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dealId, parentId: replyTo, text: t }) });
      if (res.status === 401) {
        location.href = `/prihlaseni/?next=${encodeURIComponent(location.pathname + '#komentare')}`;
        return;
      }
      const j = (await res.json()) as { error?: string; comment?: Comment };
      if (!res.ok) throw new Error(j.error ?? 'Komentář se nepodařilo uložit.');
      setItems((xs) => [...xs, j.comment as Comment]);
      setText('');
      setReplyTo(null);
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const roots = items.filter((c) => !c.parentId);
  const children = (id: number) => items.filter((c) => c.parentId === id);
  const one = (c: Comment) => (
    <li class="cmt" key={c.id} id={`k${c.id}`}>
      <div class="cmt-head">
        <span class="avatar" style={`background:hsl(${hue(c.author)} 55% 36%);width:20px;height:20px`} aria-hidden="true">{c.author.charAt(0)}</span>
        <b>{c.author}</b>
        <time dateTime={c.createdAt}>{rel(c.createdAt)}</time>
      </div>
      <p>{c.text}</p>
      {!c.parentId && (
        <div class="cmt-acts">
          <button type="button" class="act" onClick={() => { setReplyTo(c.id); document.getElementById('cmt-text')?.focus(); }}>Odpovědět</button>
        </div>
      )}
      {children(c.id).length > 0 && <ol class="cmts">{children(c.id).map(one)}</ol>}
    </li>
  );

  return (
    <div>
      {roots.length ? <ol class="cmts">{roots.map(one)}</ol> : <p class="empty" style="padding:16px 0">Zatím bez komentářů. Napište první.</p>}
      <form class="cmt-form" onSubmit={submit}>
        <label class="sr-only" for="cmt-text">Komentář</label>
        {replyTo && (
          <p style="font-size:13px;margin-bottom:4px">
            Odpověď na komentář <a href={`#k${replyTo}`}>#{replyTo}</a> · <button type="button" class="act" style="height:auto" onClick={() => setReplyTo(null)}>zrušit</button>
          </p>
        )}
        <textarea id="cmt-text" class="textarea" maxLength={2000} placeholder="Přidejte zkušenost, upřesnění podmínek nebo lepší nabídku…" value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
        {err && <p class="error" role="alert">{err}</p>}
        <div class="row"><button class="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Odesílám…' : 'Odeslat komentář'}</button></div>
      </form>
    </div>
  );
}
