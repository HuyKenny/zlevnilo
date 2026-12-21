import { useState } from 'preact/hooks';
import { api } from './http';

export default function Login() {
  const params = new URLSearchParams(location.search);
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [err, setErr] = useState(params.get('chyba') === 'odkaz' ? 'Odkaz už neplatí nebo byl použit. Pošleme nový.' : '');
  const [dev, setDev] = useState('');

  async function submit(e: Event) {
    e.preventDefault();
    setErr('');
    setState('busy');
    try {
      const r = await api<{ dev?: string }>('/api/auth/login', { email, next: params.get('next') ?? '/' }, { redirect401: false });
      setDev(r.dev ?? '');
      setState('sent');
    } catch (e2) {
      setErr((e2 as Error).message);
      setState('idle');
    }
  }

  if (state === 'sent')
    return (
      <div class="panel" role="status">
        <h2>Zkontrolujte e-mail</h2>
        <p style="margin-top:8px">Poslali jsme odkaz na <b>{email}</b>. Platí 20 minut a jen jednou. Heslo nepotřebujete.</p>
        {dev && <p class="ok" style="margin-top:8px">Místní vývoj: {dev}</p>}
      </div>
    );
  return (
    <form class="panel" onSubmit={submit} noValidate>
      <div class="field">
        <label for="email">E-mail</label>
        <input class="input" id="email" type="email" autocomplete="email" required value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} aria-describedby="email-hint" />
        <span class="hint" id="email-hint">Pošleme vám jednorázový odkaz pro přihlášení. Když účet nemáte, rovnou ho založíme.</span>
      </div>
      {err && <p class="error" role="alert" style="margin-bottom:12px">{err}</p>}
      <button class="btn btn-primary" type="submit" disabled={state === 'busy'}>{state === 'busy' ? 'Posílám…' : 'Poslat odkaz'}</button>
    </form>
  );
}
