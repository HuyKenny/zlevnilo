import { alertMatches, type AlertCond, type DealForAlert } from '../lib/alert-match';
import { hmac, now, type Env } from './http';
import { sendMail } from './support';

export interface AlertRow extends AlertCond {
  id: number;
  user_id: number;
  email: number;
}
export type { DealForAlert };

export async function unsubscribeToken(env: Env, alertId: number) {
  return hmac(env.SESSION_SECRET ?? 'local-dev-only', `unsub:${alertId}`);
}

/**
 * Evaluates active alerts against newly approved/imported deals. UNIQUE(alert_id, deal_id) makes it
 * idempotent: re-running an import never notifies twice, and only fresh rows trigger an e-mail.
 */
export async function notifyAlerts(env: Env, deals: DealForAlert[]): Promise<number> {
  if (!deals.length) return 0;
  const { results: alerts } = await env.DB.prepare(
    'SELECT id, user_id, query, category, max_price, min_discount, email FROM alerts WHERE active = 1',
  ).all<AlertRow>();
  let created = 0;
  for (const d of deals) {
    for (const a of alerts) {
      if (!alertMatches(a, d)) continue;
      const r = await env.DB.prepare('INSERT OR IGNORE INTO notifications (user_id, alert_id, deal_id, created_at) VALUES (?1, ?2, ?3, ?4)')
        .bind(a.user_id, a.id, d.id, now())
        .run();
      if (!r.meta.changes) continue;
      created++;
      if (a.email) {
        const u = await env.DB.prepare('SELECT email FROM users WHERE id = ?1 AND banned = 0').bind(a.user_id).first<{ email: string }>();
        if (!u) continue;
        const link = `${env.APP_URL}/akce/${d.slug}-${d.id}/`;
        const unsub = `${env.APP_URL}/api/alerts/unsubscribe?a=${a.id}&t=${await unsubscribeToken(env, a.id)}`;
        await sendMail(
          env,
          u.email,
          `Hlídání „${a.query}“: nová akce`,
          `${d.title}\n${link}\n\nTento e-mail dostáváte, protože máte na Zlevnilo.cz zapnuté hlídání „${a.query}“.\nZrušit e-maily k tomuto hlídání: ${unsub}\n`,
        );
      }
    }
  }
  return created;
}
