import { HttpError, now, type Env } from './http';

/**
 * Fixed-window rate limit in one statement (upsert + RETURNING): one D1 write per guarded action.
 * Throws 429 when `key` exceeded `max` actions in the current window.
 */
export async function limit(env: Env, key: string, max: number, windowSec: number) {
  const win = Math.floor(Date.now() / 1000 / windowSec);
  const row = await env.DB.prepare(
    `INSERT INTO rate (key, window_start, count) VALUES (?1, ?2, 1)
     ON CONFLICT(key) DO UPDATE SET count = CASE WHEN window_start = ?2 THEN count + 1 ELSE 1 END, window_start = ?2
     RETURNING count`,
  )
    .bind(key, win)
    .first<{ count: number }>();
  if ((row?.count ?? 0) > max) throw new HttpError(429, 'Příliš mnoho pokusů. Zkuste to za chvíli.');
}

/** True when the production mail provider is configured (the site then offers login and e-mail alerts). */
export const mailProvider = (env: Env): 'resend' | 'emailit' | null =>
  env.MAIL_MODE === 'resend' && env.RESEND_API_KEY ? 'resend' : env.MAIL_MODE === 'emailit' && env.EMAILIT_API_KEY ? 'emailit' : null;

/**
 * Local-first mail: MAIL_MODE=log writes to the outbox table only. Nothing is sent from a dev machine.
 * In production MAIL_MODE picks the provider (resend | emailit); both take the same JSON fields.
 */
export async function sendMail(env: Env, to: string, subject: string, text: string, html?: string) {
  const mode = env.MAIL_MODE ?? 'log';
  if (mode === 'off') return; // production without a mail provider: nothing is stored or sent
  const provider = mailProvider(env);
  if (provider) {
    const endpoint = provider === 'resend' ? 'https://api.resend.com/emails' : 'https://api.emailit.com/v2/emails';
    const key = provider === 'resend' ? env.RESEND_API_KEY : env.EMAILIT_API_KEY;
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM ?? 'Zlevnilo.cz <ahoj@zlevnilo.cz>', to, subject, text, ...(html ? { html } : {}) }),
    });
    if (!r.ok) {
      console.error('mail send failed', provider, r.status);
      throw new HttpError(502, 'E-mail se nepodařilo odeslat. Zkuste to za chvíli.');
    }
    return;
  }
  await env.DB.prepare('INSERT INTO outbox (to_email, subject, body, created_at) VALUES (?1, ?2, ?3, ?4)').bind(to, subject, text, now()).run();
}

/** Very small spam heuristics for comments and submissions (links, repetition, shouting). */
export function spamScore(text: string): number {
  let s = 0;
  const links = (text.match(/https?:\/\//gi) ?? []).length;
  s += Math.max(0, links - 1) * 2;
  if (/(.)\1{7,}/.test(text)) s += 2;
  const letters = text.replace(/[^a-zá-žA-ZÁ-Ž]/g, '');
  if (letters.length > 20 && letters === letters.toUpperCase()) s += 2;
  if (/\b(casino|viagra|crypto ?bonus|loan|půjčka ihned|telegram\s*@)\b/i.test(text)) s += 3;
  return s;
}

export const temperatureOf = (up: number, down: number) => (up - down) * 4;
