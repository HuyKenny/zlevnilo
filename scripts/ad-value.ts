// What a click on each partner banner is worth, for the ad slot to rank banners by expected earnings, not by clicks.
//   node scripts/ad-value.ts   → src/data/generated/ad-value.json (+ a copy in data/snapshot/ for quick builds)
// Per banner [prior, earned, sales]:
//   prior  = the network's estimate of Kč per click for the shop: CJ three-month EPC (network-wide, USD per 100 clicks),
//            eHub commission × the shop's average order × EHUB_CR. 0 = the program is no longer joined/approved
//            (the banner then leaves the pool until the program is back).
//   earned = our own commissions from that banner over the last 90 days (CJ "sid" / eHub "data1" = zl-<banner id>,
//            set by bannerClickUrl), declined sales left out.
// Runs in every non-quick deploy (a few API calls, ~30 s). A network that fails keeps its previous numbers.
// Keys come from the environment only (CJ_API_KEY, CJ_CID, EHUB_API_KEY, EHUB_PUBLISHER_ID) and are never printed.
import fs from 'node:fs';
import path from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import { CJ_PID, SHOPS } from '../src/data/catalog.ts';
import BANNERS from '../src/data/banners.json' with { type: 'json' };

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'src/data/generated/ad-value.json');
const SNAP = path.join(ROOT, 'data/snapshot/ad-value.json');
const UA = 'ZlevniloBot/1.0 (+https://zlevnilo.cz)';
const DAY = 86_400_000;
/**
 * Share of eHub clicks that end in a sale. eHub publishes no EPC, only the commission and the shop's average order;
 * 0.6 % puts its shops on the scale of CJ's EPCs (median ≈ 0.3 Kč a click). Our own sales replace the guess as they come.
 */
const EHUB_CR = 0.006;
/** CJ reports EPC in USD. A rough rate is enough: it only puts CJ and eHub shops on one scale. */
const USD_CZK = 23;
/** A network estimate above this is an outlier (a lead program, a premium action): capped, our own sales can still lift it. */
const PRIOR_CAP = 4;
/** A live program without any network figure yet (no sales anywhere) still gets a small value, not 0 (= out of the pool). */
const PRIOR_FLOOR = 0.05;

type Value = [prior: number, earned: number, sales: number];
interface Banner { id: string; shop: string }
const banners = BANNERS as Banner[];
const shopBySlug = new Map(SHOPS.map((s) => [s.slug, s]));
const prev: Record<string, Value> = (() => {
  for (const f of [OUT, SNAP]) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* next */ } }
  return {};
})();

async function get(url: string, init: RequestInit = {}) {
  const res = await fetch(url, { ...init, headers: { 'user-agent': UA, ...(init.headers as Record<string, string>) }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${new URL(url).hostname}`);
  return res.text();
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const round = (n: number) => Math.round(n * 100) / 100;

/** CJ: Kč per click by advertiser id, for the programs we are joined to. */
async function cjPrior(): Promise<Map<string, number>> {
  const key = process.env.CJ_API_KEY, cid = process.env.CJ_CID;
  if (!key || !cid) throw new Error('CJ_API_KEY / CJ_CID not set');
  const xml = new XMLParser({ ignoreAttributes: true, parseTagValue: false });
  const out = new Map<string, number>();
  for (let page = 1; page < 20; page++) {
    const q = new URLSearchParams({ 'requestor-cid': cid, 'advertiser-ids': 'joined', 'records-per-page': '100', 'page-number': String(page) });
    const doc = xml.parse(await get(`https://advertiser-lookup.api.cj.com/v2/advertiser-lookup?${q}`, { headers: { authorization: `Bearer ${key}` } }));
    const raw = doc?.['cj-api']?.advertisers?.advertiser;
    const list: Record<string, string>[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
    for (const a of list) {
      if (a['relationship-status'] !== 'joined' || a['account-status'] !== 'Active') continue;
      // three months is steadier; a new program has only the seven-day figure
      // ("New" for a fresh program); EPC is in USD per 100 clicks
      const epc = Number(a['three-month-epc']) || Number(a['seven-day-epc']) || 0;
      out.set(String(a['advertiser-id']), Math.max(PRIOR_FLOOR, (epc / 100) * USD_CZK));
    }
    if (list.length < 100) break;
    await sleep(2600); // 25 calls a minute
  }
  return out;
}

/** CJ: our commissions per banner (sid zl-<id> on the zlevnilo website id) over the last 90 days. */
async function cjEarned(): Promise<Map<string, [number, number]>> {
  const key = process.env.CJ_API_KEY!, cid = process.env.CJ_CID!;
  const out = new Map<string, [number, number]>();
  const now = Date.now();
  for (let w = 0; w < 3; w++) { // the API takes at most 31 days per query
    const since = new Date(now - (w + 1) * 30 * DAY).toISOString().slice(0, 10) + 'T00:00:00Z';
    const before = new Date(now - w * 30 * DAY + DAY).toISOString().slice(0, 10) + 'T00:00:00Z';
    const query = `{ publisherCommissions(forPublishers: ["${cid}"], sincePostingDate: "${since}", beforePostingDate: "${before}") { records { websiteId shopperId pubCommissionAmountPubCurrency actionStatus } } }`;
    const d = JSON.parse(await get('https://commissions.api.cj.com/query', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ query }) }));
    if (d.errors?.length) throw new Error(`CJ commissions: ${String(d.errors[0]?.message).slice(0, 120)}`);
    for (const r of d.data?.publisherCommissions?.records ?? []) {
      const sid = String(r.shopperId ?? '');
      if (String(r.websiteId) !== CJ_PID || !sid.startsWith('zl-') || /declin|reject/i.test(String(r.actionStatus))) continue;
      const id = sid.slice(3), amount = Number(r.pubCommissionAmountPubCurrency) || 0; // Kč
      const [e, n] = out.get(id) ?? [0, 0];
      out.set(id, [e + amount, n + (amount > 0 ? 1 : 0)]);
    }
  }
  return out;
}

/** eHub: Kč per click by the a_bid of the campaign's default link (= Shop.ehub), approved campaigns only. */
async function ehubPrior(): Promise<Map<string, number>> {
  const key = process.env.EHUB_API_KEY, pid = process.env.EHUB_PUBLISHER_ID;
  if (!key || !pid) throw new Error('EHUB_API_KEY / EHUB_PUBLISHER_ID not set');
  const out = new Map<string, number>();
  for (let page = 1; page < 50; page++) {
    const d = JSON.parse(await get(`https://api.ehub.cz/v3/publishers/${encodeURIComponent(pid)}/campaigns?apiKey=${encodeURIComponent(key)}&perPage=100&page=${page}`));
    const list: Record<string, unknown>[] = d.campaigns ?? [];
    for (const c of list) {
      let bid = '';
      try { bid = new URL(String(c.defaultLink)).searchParams.get('a_bid') ?? ''; } catch { continue; }
      const avg = Number(c.averageAmount) || 0;
      let perSale = 0;
      for (const g of (c.commissionGroups as { status?: string; commissions?: { commissionType?: string; valueType?: string; value?: number }[] }[] | undefined) ?? []) {
        if (g.status !== 'approved') continue;
        for (const k of g.commissions ?? []) {
          // "%" of the order, else a fixed amount ("$" in the API, paid in Kč); PPA is a rarer extra action (a premium
          // subscription) on top of the sale, so it counts at a fifth
          const v = Number(k.value) || 0;
          const each = k.valueType === '%' ? (v / 100) * avg : v;
          perSale = Math.max(perSale, k.commissionType === 'PPA' ? each / 5 : each);
        }
      }
      if (bid) out.set(bid, Math.max(PRIOR_FLOOR, perSale * EHUB_CR));
    }
    if (list.length < 100) break;
  }
  return out;
}

/** eHub: our commissions per banner (data1 zl-<id>) over the last 90 days; the list comes newest first. */
async function ehubEarned(): Promise<Map<string, [number, number]>> {
  const key = process.env.EHUB_API_KEY!, pid = process.env.EHUB_PUBLISHER_ID!;
  const out = new Map<string, [number, number]>();
  const since = Date.now() - 90 * DAY;
  for (let page = 1; page < 100; page++) {
    const d = JSON.parse(await get(`https://api.ehub.cz/v3/publishers/${encodeURIComponent(pid)}/transactions?apiKey=${encodeURIComponent(key)}&perPage=100&page=${page}`));
    const list: Record<string, unknown>[] = d.transactions ?? [];
    let older = false;
    for (const t of list) {
      if (Date.parse(String(t.dateInserted)) < since) { older = true; continue; }
      const tag = String(t.lastClickData1 ?? t.firstClickData1 ?? '');
      if (!tag.startsWith('zl-') || t.status === 'declined') continue;
      const id = tag.slice(3), amount = Number(t.commission) || 0;
      const [e, n] = out.get(id) ?? [0, 0];
      out.set(id, [e + amount, n + 1]);
    }
    if (older || list.length < 100) break;
  }
  return out;
}

const [cjP, cjE, ehP, ehE] = await Promise.allSettled([cjPrior(), cjEarned(), ehubPrior(), ehubEarned()]);
for (const [name, r] of [['cj epc', cjP], ['cj sales', cjE], ['ehub commission', ehP], ['ehub sales', ehE]] as const) {
  if (r.status === 'rejected') console.log(`ad-value: ${name} failed (${(r.reason as Error).message}), previous numbers kept`);
}
// a near-empty program list is a broken answer, not every program ending at once
const ok = <T>(r: PromiseSettledResult<T>, min = 0) => (r.status === 'fulfilled' && (!(r.value instanceof Map) || r.value.size >= min) ? r.value : null);

const out: Record<string, Value> = {};
for (const b of banners) {
  const shop = shopBySlug.get(b.shop);
  const cj = b.id.startsWith('cj-');
  const priors = ok(cj ? cjP : ehP, 20), earned = ok(cj ? cjE : ehE);
  const old = prev[b.id];
  const progKey = cj ? shop?.cj : shop?.ehub;
  const prior = priors ? (progKey ? priors.get(String(progKey)) ?? 0 : 0) : old?.[0] ?? 0;
  const [e, n] = earned ? earned.get(b.id) ?? [0, 0] : [old?.[1] ?? 0, old?.[2] ?? 0];
  out[b.id] = [round(Math.min(prior, PRIOR_CAP)), round(e), n];
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.mkdirSync(path.dirname(SNAP), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));
fs.writeFileSync(SNAP, JSON.stringify(out));

const vals = Object.values(out);
const live = vals.filter((v) => v[0] > 0).map((v) => v[0]).sort((a, b) => a - b);
const top = Object.entries(out).sort((a, b) => b[1][0] - a[1][0]).slice(0, 5).map(([id, v]) => `${banners.find((b) => b.id === id)?.shop} ${v[0]}`);
console.log(`ad-value: ${vals.length} banners, ${live.length} with a live program (median ${live[live.length >> 1] ?? 0} Kč/click; top ${top.join(', ')}), ${vals.length - live.length} out of the pool; own sales ${vals.reduce((a, v) => a + v[2], 0)} = ${round(vals.reduce((a, v) => a + v[1], 0))} Kč in 90 days`);
