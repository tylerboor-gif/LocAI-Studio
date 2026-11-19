// v6.8.6.6 Gate 3b — Shelf scale, measured before meaning search is added. The product limit stays 2,000 files (the
// launcher's maxFiles; only Ty changes it). This file indexes synthetic folders of 200 and 2,000 files through the
// production launcher and index, and prints search latency (p50/p95 over fixed questions) and heap. 10,000 files is a
// STRESS run only, through a launcher built with a raised limit for this file alone; it never changes the product limit.
// What it asserts is behavior: the right file is found at every size, the product limit is 2,000, and a folder over the
// limit is truncated and says so. Timings are printed for the gate report (Linux runner, fake IndexedDB: an
// order-of-magnitude reference, not the Mac's numbers). $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createShelf, SHELF_LAUNCHER_LIMITS } from '../../scripts/tai-store/shelf.mjs';
import { setShelfTransportForTests, previewShelfFolder, addShelfFolder, indexShelfFolder, searchShelf, resetShelfForTests, shelfSearchStats } from '../../src/utils/knowing/shelf';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
const TOPICS = ['harbour ferry', 'oven bread', 'garden tulips', 'invoice tax', 'guitar strings', 'parking garage', 'piano lesson', 'roof repair', 'dentist visit', 'mixing session'];
const STRESS = process.env.LOCAI_SHELF_STRESS === '1';

function makeFolder(n: number): string {
  const root = join(mkdtempSync(join(tmpdir(), `locai-shelf-scale-${n}-`)), 'Docs');
  for (let i = 0; i < n; i++) {
    const dir = join(root, `d${Math.floor(i / 200)}`); if (i % 200 === 0) mkdirSync(dir, { recursive: true });
    const t = TOPICS[i % TOPICS.length];
    const lines = Array.from({ length: 40 }, (_, k) => `Line ${k} of note ${i} about ${t}, with ordinary words ${k % 7} and ${(i * 7 + k) % 97}.`);
    if (i === n - 1) lines[20] = 'The unique reference code is ZX-4471-Q and it appears only here.';
    writeFileSync(join(dir, `note-${i}.md`), lines.join('\n'));
  }
  return root;
}
const pct = (xs: number[], q: number) => { const a = [...xs].sort((x, y) => x - y); return Math.round(a[Math.min(a.length - 1, Math.floor(q * a.length))] * 10) / 10; };

async function measure(n: number, maxFiles = SHELF_LAUNCHER_LIMITS.maxFiles) {
  resetShelfForTests();
  const launcher = createShelf({ dir: mkdtempSync(join(tmpdir(), 'locai-shelf-scale-state-')), locationPolicy: () => null, volumeCheck: async () => ({ verdict: 'local', detail: 'An internal drive.' }), limits: { ...SHELF_LAUNCHER_LIMITS, maxFiles, maxTotalBytes: 2 * 1024 * 1024 * 1024 } });
  setShelfTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input).replace('/launcher', 'http://launcher.invalid'));
    let code = 0, body: unknown = null;
    await launcher.handleLocal(u, { method: init?.method ?? 'GET' } as never, (c: number, b: unknown) => { code = c; body = b; }, async () => ({ body: init?.body ? JSON.parse(String(init.body)) : {} }));
    return new Response(JSON.stringify(body), { status: code || 404 });
  }) as typeof fetch);
  const root = makeFolder(n);
  const p = await previewShelfFolder(root);
  const id = (await addShelfFolder(root, p.digest)).id;
  const t0 = performance.now();
  const rep = await indexShelfFolder(id);
  const indexMs = performance.now() - t0;
  const heapBefore = process.memoryUsage().heapUsed;
  const qs = [...TOPICS.map(t => `what did I note about ${t}`), 'reference code ZX-4471-Q'];
  const cold: number[] = [], warm: number[] = [];
  for (const [i, q] of qs.entries()) { const t = performance.now(); const r = await searchShelf(q, { folders: [id] }); (i === 0 ? cold : warm).push(performance.now() - t); assert.ok(r.length, `found something for ${q}`); }
  for (let k = 0; k < 2; k++) for (const q of qs) { const t = performance.now(); await searchShelf(q, { folders: [id] }); warm.push(performance.now() - t); }
  const exact = await searchShelf('reference code ZX-4471-Q', { folders: [id] });
  const heapMb = Math.round((process.memoryUsage().heapUsed - heapBefore) / 1048576 * 10) / 10;
  const out = { files: n, indexed: rep.added, overLimit: p.summary.byReason["over-limit"] ?? 0, indexMs: Math.round(indexMs), firstSearchMs: Math.round(cold[0]), searchP50Ms: pct(warm, 0.5), searchP95Ms: pct(warm, 0.95), heapDeltaMb: heapMb, chunks: shelfSearchStats().chunks, top: exact[0]?.rel };
  console.log(`  shelf-scale ${JSON.stringify(out)}`);
  return out;
}

await provesAsync({ ...C, id: 'v6866.g3b.supported_sizes_measured', evidence: 'production-behavior', sourceRef: 'shelf.mjs walk/scan/read → knowing/shelf indexShelfFolder → searchShelf' }, async () => {
  assert.equal(SHELF_LAUNCHER_LIMITS.maxFiles, 2000, 'the product limit stays 2,000 files');
  for (const n of [200, 2000]) {
    const m = await measure(n);
    assert.equal(m.indexed, n); assert.equal(m.overLimit, 0);
    assert.equal(m.top, `d${Math.floor((n - 1) / 200)}/note-${n - 1}.md`, 'the exact code is found in the one file that has it');
  }
});

await provesAsync({ ...C, id: 'v6866.g3b.over_the_limit_truncates', evidence: 'production-behavior', sourceRef: 'shelf.mjs walkShelf maxFiles' }, async () => {
  const m = await measure(2100);
  assert.equal(m.overLimit, 100, "a folder over 2,000 files: the preview lists the rest as over the limit");
  assert.equal(m.indexed, 2000);
});

if (STRESS) await provesAsync({ ...C, id: 'v6866.g3b.stress_10000_not_a_product_limit', evidence: 'production-behavior', sourceRef: 'measure(10000) with a raised limit for this run only' }, async () => {
  const m = await measure(10_000, 10_000);
  assert.equal(m.indexed, 10_000);
  assert.equal(SHELF_LAUNCHER_LIMITS.maxFiles, 2000, 'still 2,000 after the stress run');
});

finishEvidenceSuite();
