import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readSnapshot, writeSnapshot } from '../../src/import/snapshot';

describe('price snapshot file', () => {
  it('round-trips the line format and still reads the legacy JSON', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zl-snap-'));
    const snap = { 'a:1': { price: 19900, shipping: null, seenAt: '2026-12-21T00:00:00.000Z' }, 'b:x 2': { price: 500, shipping: 0, seenAt: '2026-12-20T00:00:00.000Z' } };
    await writeSnapshot(path.join(dir, 's.gz'), snap);
    expect(readSnapshot(path.join(dir, 's.gz'))).toEqual(snap);
    fs.writeFileSync(path.join(dir, 'old.gz'), zlib.gzipSync(JSON.stringify(snap)));
    expect(readSnapshot(path.join(dir, 'old.gz'))).toEqual(snap);
    expect(readSnapshot(path.join(dir, 'none.gz'))).toEqual({});
  });
});
