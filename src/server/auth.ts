import { HttpError, cookies, now, randomToken, setCookie, sha256, type Env } from './http';

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role: 'user' | 'moderator' | 'admin';
  banned: number;
}

const COOKIE = 'zl_s';
const SESSION_DAYS = 30;
const LOGIN_TTL_MIN = 20;

export async function currentUser(req: Request, env: Env): Promise<SessionUser | null> {
  const tok = cookies(req)[COOKIE];
  if (!tok || tok.length > 100) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.name, u.email, u.role, u.banned FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = ?1 AND s.expires_at > ?2`,
  )
    .bind(await sha256(tok), now())
    .first<SessionUser>();
  return row ?? null;
}

export async function requireUser(req: Request, env: Env): Promise<SessionUser> {
  const u = await currentUser(req, env);
  if (!u) throw new HttpError(401, 'Nejdřív se přihlaste.');
  if (u.banned) throw new HttpError(403, 'Účet je zablokovaný.');
  return u;
}

export function requireRole(u: SessionUser, role: 'moderator' | 'admin') {
  const ok = role === 'moderator' ? u.role === 'moderator' || u.role === 'admin' : u.role === 'admin';
  if (!ok) throw new HttpError(403, 'Na tuto akci nemáte oprávnění.');
}

/** Creates a single-use login token; the raw token only ever exists in the e-mailed link. */
export async function createLoginToken(env: Env, email: string, next: string): Promise<string> {
  const token = randomToken();
  const t = Date.now();
  await env.DB.prepare('INSERT INTO login_tokens (token_hash, email, next, created_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5)')
    .bind(await sha256(token), email, next, new Date(t).toISOString(), new Date(t + LOGIN_TTL_MIN * 60_000).toISOString())
    .run();
  return token;
}

/** Consumes the token atomically (UPDATE … WHERE used_at IS NULL) and opens a session. */
export async function consumeLoginToken(env: Env, token: string, secure: boolean): Promise<{ cookie: string; next: string; isNew: boolean; userId: number }> {
  const hash = await sha256(token);
  const row = await env.DB.prepare(
    `UPDATE login_tokens SET used_at = ?2 WHERE token_hash = ?1 AND used_at IS NULL AND expires_at > ?2 RETURNING email, next`,
  )
    .bind(hash, now())
    .first<{ email: string; next: string }>();
  if (!row) throw new HttpError(400, 'Odkaz už neplatí. Požádejte o nový.');

  let user = await env.DB.prepare('SELECT id FROM users WHERE email = ?1').bind(row.email).first<{ id: number }>();
  let isNew = false;
  if (!user) {
    isNew = true;
    const admins = (env.ADMIN_EMAILS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const role = admins.includes(row.email) ? 'admin' : 'user';
    const base = row.email.split('@')[0]!.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 16) || 'uzivatel';
    for (let i = 0; i < 6 && !user; i++) {
      const name = i === 0 ? base : `${base}${Math.floor(Math.random() * 9000 + 1000)}`;
      user = await env.DB.prepare('INSERT INTO users (email, name, role, created_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO NOTHING RETURNING id')
        .bind(row.email, name, role, now())
        .first<{ id: number }>();
    }
    if (!user) throw new HttpError(500, 'Účet se nepodařilo založit.');
  }

  const sess = randomToken();
  const exp = new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString();
  await env.DB.prepare('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)')
    .bind(await sha256(sess), user.id, now(), exp)
    .run();
  return { cookie: setCookie(COOKIE, sess, SESSION_DAYS * 86_400, secure), next: row.next, isNew, userId: user.id };
}

export async function logout(req: Request, env: Env, secure: boolean): Promise<string> {
  const tok = cookies(req)[COOKIE];
  if (tok) await env.DB.prepare('DELETE FROM sessions WHERE id = ?1').bind(await sha256(tok)).run();
  return setCookie(COOKIE, '', 0, secure);
}
