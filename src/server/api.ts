import { z } from 'zod';

z.config(z.locales.cs());
import { CATEGORIES, EHUB_AID, shopBySlug } from '../data/catalog';
import { slugify } from '../lib/format';
import { apLink, dgLink, directLink, isPublicHost, safeNext, shopForUrl, siteKey, stripTracking, trackedLink } from '../lib/url';
import { cjLink, dealLink, dealTarget } from './links';
import { bannerById, bannerClickUrl } from '../lib/ads';
import { consumeLoginToken, createLoginToken, currentUser, logout, requireRole, requireUser } from './auth';
import { notifyAlerts, unsubscribeToken, type DealForAlert } from './alerts';
import { HttpError, assertSameOrigin, body, cookies, ipKey, json, now, randomToken, redirect, setCookie, type Env } from './http';
import { limit, sendMail, spamScore, temperatureOf } from './support';
import { assertCron, htmlMail, sendQueued } from './mail';

type Handler = (req: Request, env: Env, url: URL) => Promise<Response>;

const id = z.coerce.number().int().positive().max(2_147_483_647);
const czk = z.coerce.number().min(0).max(10_000_000); // whole crowns from forms → haléře on the server

/* ------------------------------------------------------------------ read: per-page state */
const getState: Handler = async (req, env, url) => {
  const ids = (url.searchParams.get('ids') ?? '')
    .split(',')
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 60);
  const user = await currentUser(req, env);
  const temps: Record<string, number> = {};
  const votes: Record<string, number> = {};
  let saved: number[] = [];
  if (ids.length) {
    const ph = ids.map((_, i) => `?${i + 1}`).join(',');
    const stmts = [env.DB.prepare(`SELECT id, votes_up, votes_down FROM deals WHERE id IN (${ph})`).bind(...ids)];
    if (user) {
      stmts.push(env.DB.prepare(`SELECT deal_id, dir FROM votes WHERE user_id = ?${ids.length + 1} AND deal_id IN (${ph})`).bind(...ids, user.id));
      stmts.push(env.DB.prepare(`SELECT deal_id FROM saves WHERE user_id = ?${ids.length + 1} AND deal_id IN (${ph})`).bind(...ids, user.id));
    } else if (guestId(req)) {
      stmts.push(env.DB.prepare(`SELECT deal_id, dir FROM guest_votes WHERE guest = ?${ids.length + 1} AND deal_id IN (${ph})`).bind(...ids, guestId(req)));
    }
    const [d, v, s] = await env.DB.batch<Record<string, number>>(stmts);
    for (const r of d!.results) temps[r.id!] = temperatureOf(r.votes_up!, r.votes_down!);
    for (const r of v?.results ?? []) votes[r.deal_id!] = r.dir!;
    saved = (s?.results ?? []).map((r) => r.deal_id!);
  }
  return json({ user: user ? { name: user.name, role: user.role } : null, temps, votes, saved });
};

/* ------------------------------------------------------------------ votes: one per account or browser, change/remove allowed */
const GUEST_COOKIE = 'zl_gv';
/** Counters = votes without rows (imports, seeds) + account votes + guest votes, recounted in the same batch. */
export const recount = (env: Env, dealId: number) =>
  env.DB.prepare(
    `UPDATE deals SET
       votes_up = base_up + (SELECT COUNT(*) FROM votes WHERE deal_id = ?1 AND dir = 1) + (SELECT COUNT(*) FROM guest_votes WHERE deal_id = ?1 AND dir = 1),
       votes_down = base_down + (SELECT COUNT(*) FROM votes WHERE deal_id = ?1 AND dir = -1) + (SELECT COUNT(*) FROM guest_votes WHERE deal_id = ?1 AND dir = -1)
     WHERE id = ?1`,
  ).bind(dealId);
const guestId = (req: Request) => {
  const g = cookies(req)[GUEST_COOKIE] ?? '';
  return /^[A-Za-z0-9_-]{32,64}$/.test(g) ? g : null;
};

const postVote: Handler = async (req, env) => {
  assertSameOrigin(req, env);
  const u = await currentUser(req, env);
  const { dealId, dir } = z.object({ dealId: id, dir: z.union([z.literal(1), z.literal(-1), z.literal(0)]) }).parse(await body(req));
  const secure = new URL(req.url).protocol === 'https:';
  let guest: string | null = null;
  const extra: Record<string, string> = {};
  if (u) await limit(env, `vote:${u.id}`, 60, 600);
  else {
    // no account (yet): a random browser id; per-IP and per-browser limits keep cookie clearing from stuffing votes
    guest = guestId(req) ?? randomToken(24);
    await limit(env, `gvote-ip:${await ipKey(req)}`, 40, 3600);
    await limit(env, `gvote:${guest}`, 60, 600);
    extra['set-cookie'] = setCookie(GUEST_COOKIE, guest, 365 * 86_400, secure);
  }
  const deal = await env.DB.prepare(`SELECT id FROM deals WHERE id = ?1 AND moderation = 'approved'`).bind(dealId).first();
  if (!deal) throw new HttpError(404, 'Akce neexistuje.');
  const write = u
    ? dir === 0
      ? env.DB.prepare('DELETE FROM votes WHERE user_id = ?1 AND deal_id = ?2').bind(u.id, dealId)
      : env.DB.prepare(
          'INSERT INTO votes (user_id, deal_id, dir, created_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(user_id, deal_id) DO UPDATE SET dir = excluded.dir, created_at = excluded.created_at',
        ).bind(u.id, dealId, dir, now())
    : dir === 0
      ? env.DB.prepare('DELETE FROM guest_votes WHERE guest = ?1 AND deal_id = ?2').bind(guest, dealId)
      : env.DB.prepare(
          'INSERT INTO guest_votes (guest, deal_id, dir, created_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(guest, deal_id) DO UPDATE SET dir = excluded.dir, created_at = excluded.created_at',
        ).bind(guest, dealId, dir, now());
  // One transaction (D1 batch): change the vote row, then recount from rows. Concurrent requests cannot drift the counters.
  await env.DB.batch([write, recount(env, dealId)]);
  const t = await env.DB.prepare('SELECT votes_up, votes_down FROM deals WHERE id = ?1').bind(dealId).first<{ votes_up: number; votes_down: number }>();
  return json({ vote: dir, temperature: temperatureOf(t!.votes_up, t!.votes_down) }, 200, extra);
};

/** After login: the browser's guest votes become account votes (an existing account vote on the same deal wins). */
async function adoptGuestVotes(req: Request, env: Env, userId: number) {
  const g = guestId(req);
  if (!g) return;
  const rows = (await env.DB.prepare('SELECT deal_id FROM guest_votes WHERE guest = ?1').bind(g).all<{ deal_id: number }>()).results;
  if (!rows.length) return;
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO votes (user_id, deal_id, dir, created_at) SELECT ?1, deal_id, dir, created_at FROM guest_votes WHERE guest = ?2').bind(userId, g),
    env.DB.prepare('DELETE FROM guest_votes WHERE guest = ?1').bind(g),
    ...rows.map((r) => recount(env, r.deal_id)),
  ]);
}

const postSave: Handler = async (req, env) => {
  assertSameOrigin(req, env);
  const u = await requireUser(req, env);
  const { dealId } = z.object({ dealId: id }).parse(await body(req));
  const del = await env.DB.prepare('DELETE FROM saves WHERE user_id = ?1 AND deal_id = ?2').bind(u.id, dealId).run();
  if (del.meta.changes) return json({ saved: false });
  const exists = await env.DB.prepare(`SELECT 1 FROM deals WHERE id = ?1 AND moderation = 'approved'`).bind(dealId).first();
  if (!exists) throw new HttpError(404, 'Akce neexistuje.');
  await env.DB.prepare('INSERT OR IGNORE INTO saves (user_id, deal_id, created_at) VALUES (?1, ?2, ?3)').bind(u.id, dealId, now()).run();
  return json({ saved: true });
};

/* ------------------------------------------------------------------ comments */
const getComments: Handler = async (_req, env, url) => {
  const dealId = id.parse(url.searchParams.get('deal'));
  const { results } = await env.DB.prepare(
    `SELECT c.id, c.deal_id AS dealId, c.parent_id AS parentId, u.name AS author, c.body AS text, c.created_at AS createdAt
     FROM comments c JOIN users u ON u.id = c.user_id WHERE c.deal_id = ?1 AND c.status = 'visible' ORDER BY c.created_at, c.id LIMIT 500`,
  )
    .bind(dealId)
    .all();
  return json({ comments: results });
};

const postComment: Handler = async (req, env) => {
  assertSameOrigin(req, env);
  const u = await requireUser(req, env);
  const p = z
    .object({ dealId: id, parentId: id.nullable().optional(), text: z.string().trim().min(2, 'Komentář je moc krátký.').max(2000, 'Komentář je moc dlouhý (max. 2 000 znaků).') })
    .parse(await body(req));
  await limit(env, `cmt:${u.id}`, 10, 600);
  if (spamScore(p.text) >= 3) throw new HttpError(422, 'Komentář vypadá jako spam. Zkuste ho napsat bez odkazů.');
  const deal = await env.DB.prepare(`SELECT id FROM deals WHERE id = ?1 AND moderation = 'approved'`).bind(p.dealId).first();
  if (!deal) throw new HttpError(404, 'Akce neexistuje.');
  if (p.parentId) {
    // replies are one level deep and must belong to the same deal
    const parent = await env.DB.prepare('SELECT deal_id, parent_id FROM comments WHERE id = ?1').bind(p.parentId).first<{ deal_id: number; parent_id: number | null }>();
    if (!parent || parent.deal_id !== p.dealId) throw new HttpError(400, 'Odpověď nepatří k této akci.');
    if (parent.parent_id) p.parentId = parent.parent_id;
  }
  const t = now();
  const [ins] = await env.DB.batch<{ id: number }>([
    env.DB.prepare('INSERT INTO comments (deal_id, user_id, parent_id, body, created_at) VALUES (?1, ?2, ?3, ?4, ?5) RETURNING id').bind(p.dealId, u.id, p.parentId ?? null, p.text, t),
    env.DB.prepare('UPDATE deals SET comments = comments + 1 WHERE id = ?1').bind(p.dealId),
  ]);
  return json({ comment: { id: ins!.results[0]!.id, dealId: p.dealId, parentId: p.parentId ?? null, author: u.name, text: p.text, createdAt: t } }, 201);
};

/* ------------------------------------------------------------------ reports (anonymous allowed, rate-limited by IP hash) */
const postReport: Handler = async (req, env) => {
  assertSameOrigin(req, env);
  const p = z
    .object({ dealId: id, reason: z.enum(['expired', 'price', 'duplicate', 'spam', 'other']), note: z.string().trim().max(500).optional().default('') })
    .parse(await body(req));
  const u = await currentUser(req, env);
  await limit(env, `rep:${u?.id ?? await ipKey(req)}`, 5, 3600);
  const deal = await env.DB.prepare('SELECT id FROM deals WHERE id = ?1').bind(p.dealId).first();
  if (!deal) throw new HttpError(404, 'Akce neexistuje.');
  await env.DB.prepare('INSERT INTO reports (deal_id, user_id, reason, note, created_at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(p.dealId, u?.id ?? null, p.reason, p.note, now()).run();
  return json({ ok: true }, 201);
};

/* ------------------------------------------------------------------ auth: magic link */
const postLogin: Handler = async (req, env) => {
  assertSameOrigin(req, env);
  // no mail provider yet on production: say so honestly instead of promising a link that never arrives
  if (env.MAIL_MODE === 'off') throw new HttpError(503, 'Přihlašování spouštíme v nejbližších dnech. Akce si zatím můžete prohlížet a otevírat bez účtu.');
  const p = z.object({ email: z.string().trim().toLowerCase().max(254).pipe(z.email('Zadejte platný e-mail.')), next: z.string().optional() }).parse(await body(req));
  await limit(env, `login:${await ipKey(req)}`, 8, 3600);
  await limit(env, `login-mail:${p.email}`, 4, 3600);
  const token = await createLoginToken(env, p.email, safeNext(p.next));
  const link = `${env.APP_URL}/api/auth/verify?t=${encodeURIComponent(token)}`;
  await sendMail(
    env,
    p.email,
    'Přihlášení na Zlevnilo.cz',
    `Přihlaste se tímto odkazem (platí 20 minut a jen jednou):\n${link}\n\nPokud jste o přihlášení nežádali, e-mail ignorujte.\n`,
    htmlMail({ heading: 'Přihlášení na Zlevnilo.cz', intro: 'Klikněte na tlačítko a jste přihlášeni. Odkaz platí 20 minut a jen jednou, heslo nepotřebujete.', button: { label: 'Přihlásit se', href: link }, foot: 'Pokud jste o přihlášení nežádali, e-mail ignorujte. Bez kliknutí se nic nestane.' }),
  );
  // Same answer whether the address exists or not (no account enumeration).
  const local = (env.MAIL_MODE === 'log' || !env.MAIL_MODE) && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(env.APP_URL);
  return json({ ok: true, ...(local ? { dev: 'E-mail je jen v místní schránce (tabulka outbox).' } : {}) });
};

const getVerify: Handler = async (req, env, url) => {
  const t = url.searchParams.get('t') ?? '';
  const secure = new URL(req.url).protocol === 'https:';
  try {
    const r = await consumeLoginToken(env, t, secure);
    await adoptGuestVotes(req, env, r.userId).catch(() => {}); // never block a login over vote bookkeeping
    // a new account normally lands on the welcome page; from the alert onboarding it goes back to save the picked alerts
    const to = r.isNew && !r.next.startsWith('/hlidani/') ? '/ucet/?vitejte=1' : r.next;
    return redirect(to, 302, { 'set-cookie': r.cookie });
  } catch {
    return redirect('/prihlaseni/?chyba=odkaz');
  }
};

const postLogout: Handler = async (req, env) => {
  assertSameOrigin(req, env);
  return json({ ok: true }, 200, { 'set-cookie': await logout(req, env, new URL(req.url).protocol === 'https:') });
};

/* ------------------------------------------------------------------ account */
const getMe: Handler = async (req, env) => {
  const u = await requireUser(req, env);
  const [saved, votes, alerts, notes, mine] = await env.DB.batch([
    env.DB.prepare('SELECT d.id, d.slug, d.title, d.price, d.shop, d.status FROM saves s JOIN deals d ON d.id = s.deal_id WHERE s.user_id = ?1 ORDER BY s.created_at DESC LIMIT 100').bind(u.id),
    env.DB.prepare('SELECT COUNT(*) AS n FROM votes WHERE user_id = ?1').bind(u.id),
    env.DB.prepare('SELECT id, query, category, max_price AS maxPrice, min_discount AS minDiscount, email, active, created_at AS createdAt FROM alerts WHERE user_id = ?1 ORDER BY id DESC').bind(u.id),
    env.DB.prepare(
      'SELECT n.id, n.created_at AS createdAt, n.read_at AS readAt, a.query, d.id AS dealId, d.slug, d.title, d.price FROM notifications n JOIN alerts a ON a.id = n.alert_id JOIN deals d ON d.id = n.deal_id WHERE n.user_id = ?1 ORDER BY n.created_at DESC LIMIT 50',
    ).bind(u.id),
    env.DB.prepare('SELECT id, slug, title, moderation, created_at AS createdAt FROM deals WHERE author_id = ?1 ORDER BY created_at DESC LIMIT 50').bind(u.id),
  ]);
  return json({
    user: { name: u.name, email: u.email, role: u.role },
    saved: saved!.results,
    voteCount: (votes!.results[0] as { n: number }).n,
    alerts: alerts!.results,
    notifications: notes!.results,
    submitted: mine!.results,
  });
};

const postMe: Handler = async (req, env) => {
  assertSameOrigin(req, env);
  const u = await requireUser(req, env);
  const { name } = z.object({ name: z.string().trim().regex(/^[a-z0-9_]{3,20}$/i, 'Přezdívka: 3–20 znaků, písmena bez diakritiky, číslice a podtržítko.') }).parse(await body(req));
  const r = await env.DB.prepare('UPDATE users SET name = ?2 WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM users WHERE lower(name) = lower(?2) AND id != ?1)').bind(u.id, name).run();
  if (!r.meta.changes) throw new HttpError(409, 'Tahle přezdívka už je obsazená.');
  return json({ ok: true, name });
};

/* ------------------------------------------------------------------ submit a deal from a URL */
const getDuplicate: Handler = async (req, env, url) => {
  const raw = (url.searchParams.get('url') ?? '').slice(0, 1000);
  if (!/^https?:\/\//i.test(raw)) throw new HttpError(400, 'Neplatná adresa.');
  // resolving may follow a shortener: keep it from turning into an open fetch proxy
  await limit(env, `resolve:${await ipKey(req)}`, 30, 3600);
  const t = await dealTarget(raw);
  if (!t.norm) throw new HttpError(400, 'Neplatná adresa.');
  const dup = await env.DB.prepare(`SELECT id, slug, title, status, moderation FROM deals WHERE url_norm = ?1 AND moderation != 'rejected' ORDER BY id DESC LIMIT 3`).bind(t.norm).all();
  return json({ normalized: t.norm, url: t.url, redirector: t.redirector, shop: t.redirector ? null : { name: t.shop?.name ?? t.shopKey }, duplicates: dup.results });
};

const SubmitSchema = z.object({
  url: z.string().trim().max(1000).pipe(z.url('Vložte celou adresu produktu.')),
  title: z.string().trim().min(10, 'Název: aspoň 10 znaků.').max(140, 'Název: nejvýše 140 znaků.'),
  kind: z.enum(['deal', 'coupon', 'freebie']).default('deal'),
  price: czk.nullable().optional(),
  listPrice: czk.nullable().optional(),
  shipping: czk.nullable().optional(),
  code: z.string().trim().max(40).regex(/^[A-Za-z0-9_-]*$/, 'Kód smí obsahovat jen písmena, číslice, - a _.').optional().default(''),
  category: z.string().refine((s) => CATEGORIES.some((c) => c.slug === s && !c.hidden), 'Vyberte kategorii.'),
  description: z.string().trim().min(30, 'Popis: aspoň 30 znaků, ať je jasné, proč je to výhodné.').max(3000),
  expiresAt: z.iso.datetime({ offset: true }).nullable().optional(),
  confirmDuplicate: z.boolean().optional(),
});

const postDeal: Handler = async (req, env) => {
  assertSameOrigin(req, env);
  const u = await requireUser(req, env);
  const p = SubmitSchema.parse(await body(req));
  await limit(env, `deal:${u.id}`, 5, 86_400);
  // the link as pasted may be a click link of another site or carry another publisher's parameters: keep only the clean
  // product page, and send visitors through our own program where we have one with the shop
  const t = await dealTarget(p.url);
  const norm = t.norm;
  if (!norm) throw new HttpError(400, 'Tahle adresa nejde použít.');
  if (t.redirector) throw new HttpError(422, 'Vložte přímo odkaz na produkt v obchodě, ne přesměrování přes jiný web nebo zkracovač.');
  const goUrl = t.shop ? await dealLink(env, t.shop, t.url) : null;
  if (p.kind === 'coupon' && !p.code) throw new HttpError(422, 'U kupónu vyplňte kód.');
  if (p.kind !== 'coupon' && p.kind !== 'freebie' && (p.price == null || p.price <= 0)) throw new HttpError(422, 'Vyplňte cenu.');
  if (p.listPrice != null && p.price != null && p.listPrice <= p.price) throw new HttpError(422, 'Původní cena musí být vyšší než akční.');
  if (spamScore(`${p.title} ${p.description}`) >= 3) throw new HttpError(422, 'Text vypadá jako spam.');
  const dup = await env.DB.prepare(`SELECT id FROM deals WHERE url_norm = ?1 AND moderation != 'rejected' AND status = 'active' LIMIT 1`).bind(norm).first<{ id: number }>();
  if (dup && !p.confirmDuplicate) return json({ error: 'Tahle akce už tu nejspíš je.', duplicateId: dup.id }, 409);

  const h = (v: number | null | undefined) => (v == null ? null : Math.round(v * 100));
  const price = p.kind === 'freebie' ? 0 : h(p.price);
  const listPrice = h(p.listPrice);
  // trusted roles skip the queue; everyone else waits for a moderator
  const moderation = u.role === 'user' ? 'pending' : 'approved';
  const row = await env.DB.prepare(
    `INSERT INTO deals (slug, kind, origin, moderation, title, price, comp_kind, comp_price, shipping, shop, category, author_id, url, url_norm, go_url, affiliate, code, summary, body, created_at, expires_at)
     VALUES (?1, ?2, 'community', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?19, ?20, ?14, ?15, ?16, ?17, ?18) RETURNING id, slug`,
  )
    .bind(
      slugify(p.title),
      p.kind,
      moderation,
      p.title,
      price,
      listPrice != null ? 'shop_list' : null,
      listPrice,
      h(p.shipping),
      t.shopKey,
      p.category,
      u.id,
      t.url,
      norm,
      p.code || null,
      p.description.split('\n')[0]!.slice(0, 240),
      p.description,
      now(),
      p.expiresAt ?? null,
      goUrl,
      goUrl ? 1 : 0,
    )
    .first<{ id: number; slug: string }>();
  if (moderation === 'approved') await notifyAlerts(env, [{ id: row!.id, slug: row!.slug, title: p.title, category: p.category, price, comp_price: listPrice }]);
  return json({ id: row!.id, moderation }, 201);
};

/* ------------------------------------------------------------------ moderation */
const getQueue: Handler = async (req, env) => {
  const u = await requireUser(req, env);
  requireRole(u, 'moderator');
  const [deals, reports, comments] = await env.DB.batch([
    env.DB.prepare(`SELECT d.id, d.title, d.url, d.price, d.shop, d.category, d.summary, d.created_at AS createdAt, u.name AS author FROM deals d LEFT JOIN users u ON u.id = d.author_id WHERE d.moderation = 'pending' ORDER BY d.created_at LIMIT 100`),
    env.DB.prepare(`SELECT r.id, r.deal_id AS dealId, d.title, r.reason, r.note, r.created_at AS createdAt FROM reports r JOIN deals d ON d.id = r.deal_id WHERE r.resolved_at IS NULL ORDER BY r.created_at LIMIT 100`),
    env.DB.prepare(`SELECT c.id, c.deal_id AS dealId, c.body AS text, u.name AS author, c.created_at AS createdAt FROM comments c JOIN users u ON u.id = c.user_id WHERE c.status = 'visible' ORDER BY c.created_at DESC LIMIT 50`),
  ]);
  return json({ deals: deals!.results, reports: reports!.results, comments: comments!.results });
};

const postModerate: Handler = async (req, env) => {
  assertSameOrigin(req, env);
  const u = await requireUser(req, env);
  requireRole(u, 'moderator');
  const p = z
    .discriminatedUnion('target', [
      z.object({ target: z.literal('deal'), id, action: z.enum(['approve', 'reject', 'expire', 'soldout', 'reactivate']) }),
      z.object({ target: z.literal('comment'), id, action: z.enum(['hide', 'show']) }),
      z.object({ target: z.literal('report'), id, action: z.literal('resolve') }),
      z.object({ target: z.literal('user'), id, action: z.enum(['ban', 'unban', 'make_moderator', 'make_user']) }),
    ])
    .parse(await body(req));
  if (p.target === 'deal') {
    const set = { approve: `moderation = 'approved'`, reject: `moderation = 'rejected'`, expire: `status = 'expired'`, soldout: `status = 'soldout'`, reactivate: `status = 'active'` }[p.action];
    const r = await env.DB.prepare(`UPDATE deals SET ${set} WHERE id = ?1 RETURNING id, slug, title, category, price, comp_price`).bind(p.id).first<DealForAlert>();
    if (!r) throw new HttpError(404, 'Akce neexistuje.');
    if (p.action === 'approve') await notifyAlerts(env, [r]);
  } else if (p.target === 'comment') {
    await env.DB.prepare('UPDATE comments SET status = ?2 WHERE id = ?1').bind(p.id, p.action === 'hide' ? 'hidden' : 'visible').run();
  } else if (p.target === 'report') {
    await env.DB.prepare('UPDATE reports SET resolved_at = ?2 WHERE id = ?1').bind(p.id, now()).run();
  } else {
    if (p.action.startsWith('make_')) requireRole(u, 'admin');
    if (p.id === u.id) throw new HttpError(400, 'Sami sobě to změnit nemůžete.');
    const sql = { ban: 'banned = 1', unban: 'banned = 0', make_moderator: `role = 'moderator'`, make_user: `role = 'user'` }[p.action];
    await env.DB.batch([
      env.DB.prepare(`UPDATE users SET ${sql} WHERE id = ?1 AND role != 'admin'`).bind(p.id),
      ...(p.action === 'ban' ? [env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(p.id)] : []),
    ]);
  }
  return json({ ok: true });
};

/* ------------------------------------------------------------------ price alerts */
const AlertSchema = z.object({
  query: z.string().trim().min(2, 'Zadejte, co hlídat (aspoň 2 znaky).').max(60),
  category: z.string().refine((s) => !s || CATEGORIES.some((c) => c.slug === s && !c.hidden)).optional().default(''),
  maxPrice: czk.nullable().optional(),
  minDiscount: z.coerce.number().int().min(1).max(95).nullable().optional(),
  email: z.boolean().optional().default(false),
});

const postAlert: Handler = async (req, env) => {
  assertSameOrigin(req, env);
  const u = await requireUser(req, env);
  const p = AlertSchema.parse(await body(req));
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM alerts WHERE user_id = ?1').bind(u.id).first<{ n: number }>();
  if ((n?.n ?? 0) >= 30) throw new HttpError(422, 'Maximálně 30 hlídání na účet.');
  const r = await env.DB.prepare('INSERT INTO alerts (user_id, query, category, max_price, min_discount, email, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) RETURNING id')
    .bind(u.id, p.query, p.category || null, p.maxPrice == null ? null : Math.round(p.maxPrice * 100), p.minDiscount ?? null, p.email ? 1 : 0, now())
    .first<{ id: number }>();
  return json({ id: r!.id }, 201);
};

const postAlertUpdate: Handler = async (req, env) => {
  assertSameOrigin(req, env);
  const u = await requireUser(req, env);
  const p = z.object({ id, action: z.enum(['delete', 'pause', 'resume', 'email_on', 'email_off']) }).parse(await body(req));
  const sql = { delete: 'DELETE FROM alerts', pause: 'UPDATE alerts SET active = 0', resume: 'UPDATE alerts SET active = 1', email_on: 'UPDATE alerts SET email = 1', email_off: 'UPDATE alerts SET email = 0' }[p.action];
  const r = await env.DB.prepare(`${sql} WHERE id = ?1 AND user_id = ?2`).bind(p.id, u.id).run();
  if (!r.meta.changes) throw new HttpError(404, 'Hlídání nenalezeno.');
  return json({ ok: true });
};

const postNotificationsRead: Handler = async (req, env) => {
  assertSameOrigin(req, env);
  const u = await requireUser(req, env);
  await env.DB.prepare('UPDATE notifications SET read_at = ?2 WHERE user_id = ?1 AND read_at IS NULL').bind(u.id, now()).run();
  return json({ ok: true });
};

const getUnsubscribe: Handler = async (_req, env, url) => {
  const a = Number(url.searchParams.get('a'));
  const t = url.searchParams.get('t') ?? '';
  if (!Number.isInteger(a) || t !== (await unsubscribeToken(env, a))) return redirect('/hlidani/?odhlaseni=chyba');
  await env.DB.prepare('UPDATE alerts SET email = 0 WHERE id = ?1').bind(a).run();
  return redirect('/hlidani/?odhlaseni=ok');
};

/* ------------------------------------------------------------------ outgoing links */
async function go(env: Env, dealId: number): Promise<Response> {
  const d = await env.DB.prepare(`SELECT url, go_url, shop, origin FROM deals WHERE id = ?1 AND moderation = 'approved'`)
    .bind(dealId)
    .first<{ url: string; go_url: string | null; shop: string; origin: string }>();
  const headers = { 'x-robots-tag': 'noindex, nofollow' };
  if (!d) return redirect('/', 302);
  const shop = shopForUrl(d.url);
  if (shop) {
    // our stored network link; for a community deal without one, our deep link now (programs added since count too);
    // otherwise the clean page, never with someone else's affiliate parameters
    const to = trackedLink(d.go_url, d.url) ?? (d.origin === 'community' ? await dealLink(env, shop, d.url) : null) ?? stripTracking(d.url);
    return redirect(to, 302, headers);
  }
  // a moderated community deal from a shop outside our programs: only to that deal's own host, cleaned
  const clean = stripTracking(d.url);
  let ok = false;
  try {
    const u = new URL(clean);
    ok = d.origin === 'community' && (u.protocol === 'https:' || u.protocol === 'http:') && isPublicHost(u.hostname) && d.shop === siteKey(clean);
  } catch { /* not a URL */ }
  return redirect(ok ? clean : '/', 302, headers);
}

/* ------------------------------------------------------------------ sidebar ad slot */
const BOT_UA = /bot|crawl|spider|slurp|preview|fetch|monitor|headless|python|curl|wget/i;
const today = () => new Date().toISOString().slice(0, 10);
async function adCount(env: Env, id: string, col: 'views' | 'clicks') {
  // col is one of two literals, never user input
  await env.DB.prepare(`INSERT INTO ad_stats (ad, day, ${col}) VALUES (?1, ?2, 1) ON CONFLICT(ad, day) DO UPDATE SET ${col} = ${col} + 1`).bind(id, today()).run();
}

/** Banner click: count it (people only), then on to the network's tracked link. Unknown ids go back to the site. */
async function goAd(req: Request, env: Env, id: string): Promise<Response> {
  const b = bannerById(id);
  const to = b && bannerClickUrl(b);
  if (!b || !to) return redirect('/', 302);
  if (!BOT_UA.test(req.headers.get('user-agent') ?? '')) {
    try { await adCount(env, b.id, 'clicks'); } catch (e) { console.error('ad click count', (e as Error).message); }
  }
  return redirect(to, 302, { 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'no-store' });
}

/** Viewable impression of a banner (sampled by the page, see AD_VIEW_SAMPLE). */
const postAdView: Handler = async (req, env) => {
  assertSameOrigin(req, env);
  const p = z.object({ id: z.string().max(40) }).parse(await body(req, 200));
  if (!bannerById(p.id) || BOT_UA.test(req.headers.get('user-agent') ?? '')) return json({ ok: false });
  await adCount(env, p.id, 'views');
  return json({ ok: true });
};

/* ------------------------------------------------------------------ router */
/* ------------------------------------------------------------------ cron (nightly Actions run) */
const postCronOutbox: Handler = async (req, env) => {
  await assertCron(req, env);
  return json(await sendQueued(env));
};

const routes: Record<string, Handler> = {
  'POST /api/cron/outbox': postCronOutbox,
  'GET /api/state': getState,
  'POST /api/vote': postVote,
  'POST /api/save': postSave,
  'GET /api/comments': getComments,
  'POST /api/comments': postComment,
  'POST /api/report': postReport,
  'POST /api/auth/login': postLogin,
  'GET /api/auth/verify': getVerify,
  'POST /api/auth/logout': postLogout,
  'GET /api/me': getMe,
  'POST /api/me': postMe,
  'GET /api/deals/duplicate': getDuplicate,
  'POST /api/deals': postDeal,
  'GET /api/mod/queue': getQueue,
  'POST /api/mod/action': postModerate,
  'POST /api/alerts': postAlert,
  'POST /api/alerts/update': postAlertUpdate,
  'GET /api/alerts/unsubscribe': getUnsubscribe,
  'POST /api/notifications/read': postNotificationsRead,
  'POST /api/ad/view': postAdView,
};

/** Shop homepage through our affiliate link: eHub campaign link, or a CJ deep link reused from one of the shop's deals. */
async function goShop(env: Env, slug: string): Promise<Response> {
  const shop = shopBySlug(slug);
  if (!shop) return redirect('/', 302);
  const home = `https://${shop.domain}/`;
  const headers = { 'x-robots-tag': 'noindex, nofollow' };
  const direct = directLink(shop, home);
  if (direct && trackedLink(direct, home)) return redirect(direct, 302, headers);
  const ap = apLink(shop, home);
  if (ap && trackedLink(ap, home)) return redirect(ap, 302, headers);
  const dg = dgLink(shop, home);
  if (dg && trackedLink(dg, home)) return redirect(dg, 302, headers);
  if (shop.ehub) {
    const u = `https://ehub.cz/system/scripts/click.php?a_aid=${EHUB_AID}&a_bid=${encodeURIComponent(shop.ehub)}&desturl=${encodeURIComponent(home)}`;
    if (trackedLink(u, home)) return redirect(u, 302, headers);
  }
  const cj = await cjLink(env, shop, home);
  return redirect(cj ?? home, 302, headers);
}

export async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  try {
    const goMatch = /^\/go\/(\d{1,10})$/.exec(path);
    if (goMatch && req.method === 'GET') return await go(env, Number(goMatch[1]));
    const goShopMatch = /^\/go\/shop\/([a-z0-9-]{1,60})$/.exec(path);
    if (goShopMatch && req.method === 'GET') return await goShop(env, goShopMatch[1]!);
    const goAdMatch = /^\/go\/ad\/((?:cj|eh)-[A-Za-z0-9]{1,20})$/.exec(path);
    if (goAdMatch && req.method === 'GET') return await goAd(req, env, goAdMatch[1]!);
    const h = routes[`${req.method} ${path}`];
    if (!h) return json({ error: 'Nenalezeno.' }, 404);
    return await h(req, env, url);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    if (e instanceof z.ZodError) return json({ error: e.issues[0]?.message ?? 'Neplatná data.' }, 400);
    console.error('api error', path, (e as Error).message);
    return json({ error: 'Něco se pokazilo. Zkuste to znovu.' }, 500);
  }
}

