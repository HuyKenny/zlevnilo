import { HttpError, now, sha256, type Env } from './http';
import { unsubscribeToken } from './alerts';
import { mailProvider, sendMail } from './support';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Plain, light HTML wrapper (no images, no tracking): heading, paragraphs or a list, one green button. */
export function htmlMail(o: { heading: string; intro: string; items?: { title: string; href: string; sub?: string }[]; button?: { label: string; href: string }; foot: string }): string {
  const items = o.items?.length
    ? `<ul style="padding:0;margin:16px 0;list-style:none">${o.items.map((i) => `<li style="margin:0 0 12px"><a href="${esc(i.href)}" style="color:#1f7f2b;font-weight:700;text-decoration:none">${esc(i.title)}</a>${i.sub ? `<br><span style="color:#6b6e72;font-size:13px">${esc(i.sub)}</span>` : ''}</li>`).join('')}</ul>`
    : '';
  const button = o.button ? `<p style="margin:24px 0"><a href="${esc(o.button.href)}" style="background:#1f7f2b;color:#fff;padding:12px 22px;border-radius:999px;font-weight:700;text-decoration:none;display:inline-block">${esc(o.button.label)}</a></p>` : '';
  return `<!doctype html><html lang="cs"><body style="margin:0;background:#e9eaec;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#000">
<div style="max-width:560px;margin:0 auto;padding:24px 12px"><div style="background:#fff;border-radius:8px;padding:24px">
<p style="margin:0 0 16px;font-weight:700;color:#1f7f2b">Zlevnilo.cz</p>
<h1 style="font-size:20px;margin:0 0 12px">${esc(o.heading)}</h1><p style="margin:0;line-height:1.5">${esc(o.intro)}</p>${items}${button}
<p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#6b6e72">${o.foot}</p></div></div></body></html>`;
}

/**
 * Sends the alert e-mails the nightly import queued in the outbox: one digest per recipient (max 20 deals listed),
 * each alert with its own unsubscribe link. Rows are stamped only after the provider accepted the e-mail.
 */
export async function sendQueued(env: Env, maxRows = 300): Promise<{ sent: number; rows: number; failed: number }> {
  if (!mailProvider(env)) return { sent: 0, rows: 0, failed: 0 };
  const { results } = await env.DB.prepare(
    `SELECT o.id, o.to_email, o.subject, o.body, o.alert_id, a.query, d.id AS deal_id, d.slug, d.title, d.price
       FROM outbox o LEFT JOIN alerts a ON a.id = o.alert_id LEFT JOIN deals d ON d.id = o.deal_id
      WHERE o.sent_at IS NULL ORDER BY o.id LIMIT ?1`,
  ).bind(maxRows).all<{ id: number; to_email: string; subject: string; body: string; alert_id: number | null; query: string | null; deal_id: number | null; slug: string | null; title: string | null; price: number | null }>();
  const byTo = new Map<string, typeof results>();
  for (const r of results) byTo.set(r.to_email, [...(byTo.get(r.to_email) ?? []), r]);
  let sent = 0;
  let failed = 0;
  for (const [to, rows] of byTo) {
    const alertRows = rows.filter((r) => r.alert_id && r.deal_id && r.slug && r.query);
    const other = rows.filter((r) => !alertRows.includes(r));
    try {
      for (const r of other) await sendMail(env, to, r.subject, r.body);
      if (alertRows.length) {
        const queries = [...new Set(alertRows.map((r) => r.query!))];
        const unsub = await Promise.all([...new Set(alertRows.map((r) => r.alert_id!))].map(async (id) => ({ id, query: alertRows.find((r) => r.alert_id === id)!.query!, href: `${env.APP_URL}/api/alerts/unsubscribe?a=${id}&t=${await unsubscribeToken(env, id)}` })));
        const items = alertRows.slice(0, 20).map((r) => ({ title: r.title!, href: `${env.APP_URL}/akce/${r.slug}-${r.deal_id}/`, sub: `hlídání „${r.query}“${r.price != null && r.price > 0 ? ` · ${Math.round(r.price / 100).toLocaleString('cs-CZ')} Kč` : ''}` }));
        const n = alertRows.length;
        const subject = n === 1 ? `Hlídání „${queries[0]}“: ${alertRows[0]!.title}`.slice(0, 120) : `Hlídání: ${n} ${n < 5 ? 'nové akce' : 'nových akcí'}`;
        const text = `${items.map((i) => `${i.title}\n${i.href}`).join('\n\n')}${n > 20 ? `\n\n…a dalších ${n - 20}: ${env.APP_URL}/hlidani/` : ''}\n\nZrušit e-maily k hlídání:\n${unsub.map((u) => `„${u.query}“: ${u.href}`).join('\n')}\n`;
        const html = htmlMail({
          heading: n === 1 ? 'Objevila se akce, kterou hlídáte' : `Objevilo se ${n} akcí, které hlídáte`,
          intro: `Podle vašeho hlídání ${queries.map((q) => `„${q}“`).join(', ')} jsme našli:`,
          items,
          button: { label: 'Moje hlídání', href: `${env.APP_URL}/hlidani/` },
          foot: `E-mail dostáváte, protože máte na Zlevnilo.cz zapnuté hlídání. Zrušit e-maily: ${unsub.map((u) => `<a href="${esc(u.href)}" style="color:#6b6e72">„${esc(u.query)}“</a>`).join(', ')}.`,
        });
        await sendMail(env, to, subject, text, html);
      }
      const ids = rows.map((r) => r.id);
      await env.DB.prepare(`UPDATE outbox SET sent_at = ?1 WHERE id IN (${ids.map(() => '?').join(',')})`).bind(now(), ...ids).run();
      sent++;
    } catch (e) {
      failed++;
      console.error('queued mail failed', (e as Error).message);
    }
  }
  return { sent, rows: results.length, failed };
}

/** Constant-time comparison of the cron bearer token (hashes first, so lengths never leak). */
export async function assertCron(req: Request, env: Env) {
  const got = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  if (!env.CRON_SECRET || !got) throw new HttpError(401, 'Neplatný token.');
  const [a, b] = await Promise.all([sha256(got), sha256(env.CRON_SECRET)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  if (diff) throw new HttpError(401, 'Neplatný token.');
}
