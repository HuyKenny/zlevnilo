import { useState } from 'preact/hooks';
import { api, ApiError, dealHref } from './http';

interface Cat { slug: string; name: string; parent?: string }
interface Dup { id: number; slug: string; title: string; status: string; moderation: string }

export default function Submit({ categories }: { categories: Cat[] }) {
  const [f, setF] = useState({ url: '', title: '', kind: 'deal', price: '', listPrice: '', shipping: '', code: '', category: '', description: '' });
  const [check, setCheck] = useState<{ shop: { name: string } | null; redirector?: boolean; duplicates: Dup[] } | null>(null);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<{ id: number; moderation: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDup, setConfirmDup] = useState(false);
  const set = (k: keyof typeof f) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });

  async function checkUrl() {
    setCheck(null);
    if (!/^https?:\/\//.test(f.url)) return;
    try { setCheck(await api(`/api/deals/duplicate?url=${encodeURIComponent(f.url)}`)); } catch { /* shown on submit */ }
  }
  const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(/\s/g, '').replace(',', '.')));

  async function submit(e: Event) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await api<{ id: number; moderation: string }>('/api/deals', {
        url: f.url, title: f.title, kind: f.kind, price: num(f.price), listPrice: num(f.listPrice), shipping: num(f.shipping), code: f.code, category: f.category, description: f.description, confirmDuplicate: confirmDup,
      });
      setDone(r);
    } catch (e2) {
      const ae = e2 as ApiError;
      setErr(ae.message);
      if (ae.status === 409) checkUrl();
    } finally { setBusy(false); }
  }

  if (done)
    return (
      <div class="panel" role="status">
        <h2>Díky, akce je odeslaná</h2>
        <p style="margin-top:8px">{done.moderation === 'pending' ? 'Moderátor ji zkontroluje, obvykle do pár hodin. Stav uvidíte ve svém účtu.' : 'Akce je zveřejněná. Na výpisu se objeví po nejbližším sestavení webu.'}</p>
        <p style="margin-top:12px"><a href="/ucet/">Můj účet</a> · <a href="/pridat/" onClick={() => location.reload()}>Přidat další</a></p>
      </div>
    );

  return (
    <form class="panel" onSubmit={submit} noValidate>
      <div class="field">
        <label for="url">Odkaz na produkt</label>
        <input class="input" id="url" type="url" inputMode="url" required value={f.url} onInput={set('url')} onBlur={checkUrl} placeholder="https://www.alza.cz/…" aria-describedby="url-hint" />
        <span class="hint" id="url-hint">Odkaz přímo na produkt v e-shopu. Sledovací a cizí partnerské parametry z něj sami odstraníme.</span>
        {check?.redirector && <span class="error">Tohle je přesměrování přes jiný web nebo zkracovač. Otevřete ho a vložte odkaz z adresního řádku obchodu.</span>}
        {check?.shop && <span class="hint">Obchod: {check.shop.name}</span>}
        {check?.duplicates.length ? (
          <div class="notice" style="justify-content:flex-start;text-align:left;margin-top:4px" role="status">
            <span>Tenhle odkaz už tu je: {check.duplicates.map((d) => <a href={dealHref(d)} style="display:block">{d.title}{d.moderation === 'pending' ? ' (čeká na schválení)' : ''}</a>)}
              <label style="display:block;margin-top:6px;font-size:14px"><input type="checkbox" checked={confirmDup} onChange={(e) => setConfirmDup((e.target as HTMLInputElement).checked)} /> Moje akce je jiná (jiná cena, jiný kód)</label></span>
          </div>
        ) : null}
      </div>
      <div class="field"><label for="title">Název</label><input class="input" id="title" required maxLength={140} value={f.title} onInput={set('title')} placeholder="Značka, model, varianta – bez vykřičníků" /></div>
      <div class="grid2">
        <div class="field"><label for="kind">Typ</label><select class="select" id="kind" value={f.kind} onChange={set('kind')}><option value="deal">Akce</option><option value="coupon">Slevový kód</option><option value="freebie">Zdarma</option></select></div>
        <div class="field"><label for="cat">Kategorie</label><select class="select" id="cat" required value={f.category} onChange={set('category')}><option value="">Vyberte</option>{categories.map((c) => <option value={c.slug}>{c.parent ? '– ' : ''}{c.name}</option>)}</select></div>
        {f.kind !== 'freebie' && <div class="field"><label for="price">Cena v akci (Kč)</label><input class="input" id="price" inputMode="decimal" value={f.price} onInput={set('price')} /></div>}
        {f.kind !== 'freebie' && <div class="field"><label for="list">Původní cena v obchodě (Kč)</label><input class="input" id="list" inputMode="decimal" value={f.listPrice} onInput={set('listPrice')} aria-describedby="list-hint" /><span class="hint" id="list-hint">Jen pokud ji obchod sám uvádí. Nepovinné.</span></div>}
        <div class="field"><label for="ship">Doprava (Kč)</label><input class="input" id="ship" inputMode="decimal" value={f.shipping} onInput={set('shipping')} aria-describedby="ship-hint" /><span class="hint" id="ship-hint">0 = zdarma, prázdné = nevím.</span></div>
        {f.kind === 'coupon' && <div class="field"><label for="code">Slevový kód</label><input class="input" id="code" value={f.code} onInput={set('code')} maxLength={40} /></div>}
      </div>
      <div class="field"><label for="desc">Proč je to výhodné</label><textarea class="textarea" id="desc" required maxLength={3000} value={f.description} onInput={set('description')} placeholder="S čím jste cenu srovnali, podmínky, do kdy platí…" /></div>
      {err && <p class="error" role="alert" style="margin-bottom:12px">{err}</p>}
      <button class="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Odesílám…' : 'Odeslat ke schválení'}</button>
    </form>
  );
}
