// API integration test against a running local Worker (npm run preview) with a freshly seeded local D1.
//   npm run db:reset && npm run build && (npm run preview &) && npm run test:api
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const B = process.env.BASE ?? 'http://localhost:8787';
const d1 = (sql) => JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'zlevnilo', '--local', '--json', '--command', sql], { stdio: ['ignore', 'pipe', 'pipe'] }).toString())[0].results;
let passed = 0;
const t = async (name, fn) => { await fn(); passed++; console.log(`  ✓ ${name}`); };

async function call(path, { body, cookie, origin, method } = {}) {
  const res = await fetch(B + path, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    redirect: 'manual',
    headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}) },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* redirects */ }
  return { status: res.status, json, location: res.headers.get('location'), setCookie: res.headers.get('set-cookie') };
}

async function login(email) {
  await call('/api/auth/login', { body: { email, next: '/akce/x-1001/' } });
  const body = d1(`SELECT body FROM outbox WHERE to_email = '${email}' ORDER BY id DESC LIMIT 1`)[0].body;
  const link = body.match(/https?:\/\/\S+/)[0];
  const r = await call(new URL(link).pathname + new URL(link).search);
  assert.equal(r.status, 302);
  return { cookie: r.setCookie.split(';')[0], link: new URL(link).pathname + new URL(link).search, location: r.location };
}

console.log(`API smoke against ${B}`);
const email = `t${Date.now()}@zlevnilo.invalid`;
let user;

await t('cross-site POST is refused (Origin check)', async () => assert.equal((await call('/api/auth/login', { body: { email }, origin: 'https://evil.example' })).status, 403));
await t('form-encoded POST is refused (JSON only)', async () => {
  const r = await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `email=${email}` });
  assert.equal(r.status, 415);
});
await t('magic link logs in once, new account lands on /ucet/', async () => {
  user = await login(email);
  assert.match(user.location, /\/ucet\/\?vitejte=1$/);
  assert.match((await call(user.link)).location, /chyba=odkaz/);
});
await t('alert onboarding: a new account from /hlidani/ goes back there to save the picked alerts', async () => {
  const mail = 'onboarding@zlevnilo.invalid';
  await call('/api/auth/login', { body: { email: mail, next: '/hlidani/?ulozit=1' } });
  const body = d1(`SELECT body FROM outbox WHERE to_email = '${mail}' ORDER BY id DESC LIMIT 1`)[0].body;
  const link = new URL(body.match(/https?:\/\/\S+/)[0]);
  const r = await call(link.pathname + link.search);
  assert.equal(r.location, '/hlidani/?ulozit=1');
  const cookie = r.setCookie.split(';')[0];
  assert.equal((await call('/api/alerts', { cookie, body: { query: 'lego', category: '', maxPrice: null, minDiscount: null, email: true } })).status, 201);
});
await t('one vote per account: up, change to down, remove', async () => {
  const t0 = (await call('/api/state?ids=1001')).json.temps['1001'];
  assert.equal((await call('/api/vote', { body: { dealId: 1001, dir: 1 }, cookie: user.cookie })).json.temperature, t0 + 4);
  assert.equal((await call('/api/vote', { body: { dealId: 1001, dir: 1 }, cookie: user.cookie })).json.temperature, t0 + 4, 'same vote twice counts once');
  assert.equal((await call('/api/vote', { body: { dealId: 1001, dir: -1 }, cookie: user.cookie })).json.temperature, t0 - 4);
  assert.equal((await call('/api/vote', { body: { dealId: 1001, dir: 0 }, cookie: user.cookie })).json.temperature, t0);
});
await t('parallel votes from one account do not double count', async () => {
  const t0 = (await call('/api/state?ids=1002')).json.temps['1002'];
  await Promise.all(Array.from({ length: 6 }, () => call('/api/vote', { body: { dealId: 1002, dir: 1 }, cookie: user.cookie })));
  assert.equal((await call('/api/state?ids=1002')).json.temps['1002'], t0 + 4);
  await Promise.all([1, -1, 0, 1, -1, 1].map((dir) => call('/api/vote', { body: { dealId: 1002, dir }, cookie: user.cookie })));
  const row = d1(`SELECT base_up + (SELECT COUNT(*) FROM votes WHERE deal_id = 1002 AND dir = 1) AS want_up, votes_up, base_down + (SELECT COUNT(*) FROM votes WHERE deal_id = 1002 AND dir = -1) AS want_down, votes_down FROM deals WHERE id = 1002`)[0];
  assert.equal(row.votes_up, row.want_up, 'counter equals rows after a burst of mixed votes');
  assert.equal(row.votes_down, row.want_down);
});
await t('guest vote: one per browser, remembered, moved to the account at login', async () => {
  const t0 = (await call('/api/state?ids=1003')).json.temps['1003'];
  const first = await call('/api/vote', { body: { dealId: 1003, dir: 1 } });
  assert.equal(first.status, 200);
  assert.match(first.setCookie, /zl_gv=.*HttpOnly/);
  const g = first.setCookie.split(';')[0];
  assert.equal(first.json.temperature, t0 + 4);
  assert.equal((await call('/api/vote', { body: { dealId: 1003, dir: 1 }, cookie: g })).json.temperature, t0 + 4, 'same browser counts once');
  assert.equal((await call('/api/state?ids=1003', { cookie: g })).json.votes['1003'], 1);
  const em = `g${Date.now()}@zlevnilo.invalid`;
  await call('/api/auth/login', { body: { email: em, next: '/' } });
  const link = new URL(d1(`SELECT body FROM outbox WHERE to_email = '${em}' ORDER BY id DESC LIMIT 1`)[0].body.match(/https?:\/\/\S+/)[0]);
  const uc = (await call(link.pathname + link.search, { cookie: g })).setCookie.split(';')[0];
  const st = (await call('/api/state?ids=1003', { cookie: uc })).json;
  assert.equal(st.votes['1003'], 1, 'guest vote now belongs to the account');
  assert.equal(st.temps['1003'], t0 + 4, 'and is still counted once');
});
await t('invalid input is rejected with a Czech message', async () => {
  const r = await call('/api/vote', { body: { dealId: 1001, dir: 5 }, cookie: user.cookie });
  assert.equal(r.status, 400);
  assert.ok(!/invalid/i.test(r.json.error));
});
await t('save toggles', async () => {
  assert.equal((await call('/api/save', { body: { dealId: 1001 }, cookie: user.cookie })).json.saved, true);
  assert.equal((await call('/api/save', { body: { dealId: 1001 }, cookie: user.cookie })).json.saved, false);
});
await t('comment + reply (stored as text, threads one level)', async () => {
  const c = await call('/api/comments', { body: { dealId: 1001, text: '<script>alert(1)</script> díky' }, cookie: user.cookie });
  assert.equal(c.status, 201);
  const r = await call('/api/comments', { body: { dealId: 1001, parentId: c.json.comment.id, text: 'Odpověď' }, cookie: user.cookie });
  assert.equal(r.json.comment.parentId, c.json.comment.id);
  const list = (await call('/api/comments?deal=1001')).json.comments;
  assert.ok(list.some((x) => x.text.startsWith('<script>')), 'raw text is returned; the client renders it as text');
});
await t('spam comment is refused', async () => assert.equal((await call('/api/comments', { body: { dealId: 1001, text: 'CASINO http://a.cz http://b.cz http://c.cz' }, cookie: user.cookie })).status, 422));
await t('SQL-looking ids are rejected, not executed', async () => assert.equal((await call('/api/comments?deal=1001%20OR%201=1')).status, 400));
await t('duplicate check ignores tracking params', async () => {
  const r = await call(`/api/deals/duplicate?url=${encodeURIComponent('https://www.legenio.cz/lego-technic-42172-mclaren-p1-p75290/?utm_source=x#top')}`);
  assert.equal(r.json.duplicates[0].id, 1001);
});
let newId;
await t('submit: duplicate → 409, redirector → 422, other shop → clean link, valid → pending with our link', async () => {
  const dup = await call('/api/deals', { cookie: user.cookie, body: { url: 'https://www.legenio.cz/lego-technic-42172-mclaren-p1-p75290/?utm_source=fb', title: 'LEGO McLaren P1 znovu levně', price: 7990, category: 'lego', description: 'Stejná akce jako minule, jen přes Facebook, chci ji sdílet znovu.' } });
  assert.equal(dup.status, 409);
  const via = await call('/api/deals', { cookie: user.cookie, body: { url: 'https://www.heureka.cz/lego-42171/', title: 'Něco úplně jiného levně', price: 10, category: 'lego', description: 'Popis popis popis popis popis popis popis.' } });
  assert.equal(via.status, 422);
  const other = await call('/api/deals', { cookie: user.cookie, body: { url: 'https://www.nejaky-obchod.example/lego?a_aid=cizi&utm_source=kuponmat&id=7', title: 'LEGO z obchodu mimo katalog', price: 10, category: 'lego', description: 'Popis popis popis popis popis popis popis.' } });
  assert.equal(other.status, 201);
  assert.deepEqual(d1(`SELECT url, go_url, shop, affiliate FROM deals WHERE id = ${other.json.id}`)[0], { url: 'https://www.nejaky-obchod.example/lego?id=7', go_url: null, shop: 'nejaky-obchod.example', affiliate: 0 });
  const ok = await call('/api/deals', { cookie: user.cookie, body: { url: `https://www.alza.cz/lego-42171-d${Date.now()}.htm?idp=1111&utm_source=x`, title: 'LEGO Technic 42171 Mercedes-AMG F1 W14', price: 4290, listPrice: 5299, shipping: 0, category: 'lego', description: 'Alza má Mercedes F1 za 4 290 Kč, obvykle 5 299 Kč. Doprava na AlzaBox zdarma.' } });
  assert.equal(ok.status, 201);
  assert.equal(ok.json.moderation, 'pending');
  newId = ok.json.id;
  const row = d1(`SELECT url, go_url, affiliate FROM deals WHERE id = ${newId}`)[0];
  assert.doesNotMatch(row.url, /idp=|utm_/);
  assert.match(row.go_url, /idp=9648/);
  assert.equal(row.affiliate, 1);
});
await t('pending deal cannot be voted on or redirected to', async () => {
  assert.equal((await call('/api/vote', { body: { dealId: newId, dir: 1 }, cookie: user.cookie })).status, 404);
  assert.equal((await call(`/go/${newId}/`)).location, `/`);
});
await t('roles: member cannot moderate', async () => assert.equal((await call('/api/mod/queue', { cookie: user.cookie })).status, 403));
await t('alert + approval → exactly one notification and one e-mail with a working unsubscribe', async () => {
  assert.equal((await call('/api/alerts', { cookie: user.cookie, body: { query: 'mercedes f1', category: 'lego', maxPrice: 5000, email: true } })).status, 201);
  const admin = await login('redakce@zlevnilo.invalid');
  await call('/api/mod/action', { cookie: admin.cookie, body: { target: 'deal', id: newId, action: 'approve' } });
  await call('/api/mod/action', { cookie: admin.cookie, body: { target: 'deal', id: newId, action: 'approve' } });
  const me = (await call('/api/me', { cookie: user.cookie })).json;
  assert.equal(me.notifications.filter((n) => n.dealId === newId).length, 1);
  const mail = d1(`SELECT body FROM outbox WHERE to_email = '${email}' AND subject LIKE 'Hlídání%'`);
  assert.equal(mail.length, 1);
  const unsub = mail[0].body.match(/https?:\/\/\S+unsubscribe\S+/)[0];
  assert.match((await call(new URL(unsub).pathname + new URL(unsub).search)).location, /odhlaseni=ok/);
  assert.match((await call(new URL(unsub).pathname + new URL(unsub).search.replace(/t=[^&]+/, 't=forged'))).location, /odhlaseni=chyba/);
});
await t('/go/ redirects only to tracked shop hosts, through our link', async () => {
  // a community deal stored without a network link goes through our eHub deep link to the same page
  assert.equal((await call('/go/1001/')).location, `https://ehub.cz/system/scripts/click.php?a_aid=052443b7&a_bid=193ec796&desturl=${encodeURIComponent('https://www.legenio.cz/lego-technic-42172-mclaren-p1-p75290/')}`);
  assert.equal((await call("/go/999999/")).location, "/");
  assert.match((await call(`/go/${newId}/`)).location, /^https:\/\/www\.alza\.cz\/lego-42171-d\d+\.htm\?.*idp=9648/);
});
await t('/go/shop/ goes to the shop homepage (tracked link when the shop has one), unknown shop → home', async () => {
  assert.match((await call('/go/shop/legenio/')).location, /legenio\.cz/);
  assert.equal((await call('/go/shop/nope-shop/')).location, '/');
});
await t('cron outbox: refused without the bearer token; nothing sent without a mail provider', async () => {
  assert.equal((await call('/api/cron/outbox', { body: {} })).status, 401);
  assert.equal((await call('/api/cron/outbox', { method: 'POST', body: {}, cookie: 'x=1' })).status, 401);
});
await t('rate limit on login mails', async () => {
  let last;
  for (let i = 0; i < 6; i++) last = await call('/api/auth/login', { body: { email: 'limit@zlevnilo.invalid' } });
  assert.equal(last.status, 429);
});
await t('logout ends the session', async () => {
  await call('/api/auth/logout', { body: {}, cookie: user.cookie });
  assert.equal((await call('/api/me', { cookie: user.cookie })).status, 401);
});
console.log(`${passed} API checks passed`);
