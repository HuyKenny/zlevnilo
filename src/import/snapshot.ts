import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { Snapshot } from './evaluate.ts';

/** Last seen prices live in a gzip file (CI cache / R2 in production), never in D1: ~100k rows would cost writes every run. */
export function readSnapshot(file: string): Snapshot {
  if (!fs.existsSync(file)) return {};
  return JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8')) as Snapshot;
}

export function writeSnapshot(file: string, snap: Snapshot) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, zlib.gzipSync(JSON.stringify(snap), { level: 9 }));
  fs.renameSync(tmp, file); // atomic replace: a crashed run never leaves a half-written snapshot
}
