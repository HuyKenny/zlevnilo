import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { Snapshot } from './evaluate.ts';
import type { SnapEntry } from './history.ts';

/**
 * Last seen prices live in a gzip file (CI cache), never in D1: millions of rows would cost writes every run.
 * Format: one line per offer, "shop:offerId<TAB>price<TAB>shipping<TAB>seenAt" (shipping empty = unknown), since
 * 22. 12. 2026 optionally followed by the price history "<TAB>typ<TAB>days<TAB>lo1<TAB>lo2<TAB>blk" (history.ts).
 * Files from before 21. 12. 2026 are one JSON object and are still read.
 */
export function readSnapshot(file: string): Snapshot {
  if (!fs.existsSync(file)) return {};
  const buf = zlib.gunzipSync(fs.readFileSync(file));
  if (buf[0] === 0x7b) return JSON.parse(buf.toString('utf8')) as Snapshot; // legacy JSON
  const snap: Snapshot = {};
  // millions of lines share a handful of run timestamps: one string per timestamp instead of one per line (~150 MB)
  const stamps = new Map<string, string>();
  for (let a = 0, b = buf.indexOf(10); a < buf.length; a = b + 1, b = buf.indexOf(10, a)) {
    if (b < 0) b = buf.length;
    if (b === a) continue;
    const [k, price, ship, seenAt, typ, days, lo1, lo2, blk] = buf.toString('utf8', a, b).split('\t');
    if (!k || !price) continue;
    let at = stamps.get(seenAt ?? '');
    if (at === undefined) stamps.set(seenAt ?? '', (at = seenAt ?? ''));
    const e: SnapEntry = { price: Number(price), shipping: ship ? Number(ship) : null, seenAt: at };
    if (typ && days) e.h = { typ: Number(typ), days: Number(days), lo1: Number(lo1), lo2: Number(lo2) || 0, blk: Number(blk) };
    snap[k] = e;
  }
  return snap;
}

/** Streams the snapshot out in chunks (no giant JSON string); atomic replace, so a crashed run leaves the old file. */
export async function writeSnapshot(file: string, snap: Snapshot) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  const gz = zlib.createGzip({ level: 6 });
  const done = new Promise<void>((resolve, reject) => {
    const ws = fs.createWriteStream(tmp);
    gz.pipe(ws);
    ws.on('close', () => resolve());
    ws.on('error', reject);
    gz.on('error', reject);
  });
  let chunk = '';
  for (const k in snap) {
    const v = snap[k]!;
    const h = v.h ? `\t${v.h.typ}\t${v.h.days}\t${v.h.lo1}\t${v.h.lo2}\t${v.h.blk}` : '';
    chunk += `${k.replace(/[\t\n]/g, ' ')}\t${v.price}\t${v.shipping ?? ''}\t${v.seenAt}${h}\n`;
    if (chunk.length > 1 << 20) {
      if (!gz.write(chunk)) await new Promise((r) => gz.once('drain', r));
      chunk = '';
    }
  }
  gz.end(chunk);
  await done;
  fs.renameSync(tmp, file);
}
