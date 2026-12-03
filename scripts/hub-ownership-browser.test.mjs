// v6.8.8.5 session 3, Gate 0 fix: the Hub job's Web Lock (src/utils/hubOwnership.ts) in a REAL browser, with real
// navigator.locks and real IndexedDB, two pages of one origin in one browser context. Ty confirmed the real Hub page runs in
// Chrome, so this Chromium run is the proof on the real runtime's engine; Safari need not be covered. The Node tests
// (tests/hub-execution/v6885-s3-gate0-hidden.ts) use an in-memory lock; this is the one that closes the gap between that fake
// and a browser. $0: nothing leaves the machine (a local http server on 127.0.0.1 serves the bundle).
//
// Proves: page A takes a job lease; page B's acquireJobLease gets nothing, even `now` an hour later; page A can take the job
// again after its OWN lease expired (same page: time decides, epoch+1) and its owner-finalization lease is granted; closing
// page A frees the lock and page B then takes the job (epoch+1).
//
// Runs under `node --test scripts/hub-ownership-browser.test.mjs`. Without Playwright or Chromium the test is SKIPPED with
// "NOT RUN": it is not a pass (same pattern as scripts/boot-check.mjs, exit 2). Playwright is not a project dependency: the
// builders' Linux container has it; the CI Mac and Ty's Mac are not known to, so there this reports skipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
let chromium = null;
try { ({ chromium } = require('playwright')); } catch { /* skipped below */ }

async function launch() {
  try { return await chromium.launch(); } catch { /* try the container's path */ }
  try { return await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }); } catch { return null; }
}
const browser = chromium ? await launch() : null;
const skip = browser ? false : 'NOT RUN: Playwright or Chromium is not available here (this is not a pass)';

test('hubOwnership in two real browser pages: the Web Lock keeps a live job, the same page may retake its own', { skip }, async () => {
  const out = await build({
    stdin: { contents: "export * from './src/utils/hubOwnership';", resolveDir: ROOT, loader: 'ts' },
    bundle: true, write: false, format: 'iife', globalName: 'Own', platform: 'browser', target: 'es2022',
  });
  const js = out.outputFiles[0].text;
  const server = createServer((req, res) => {
    if (req.url === '/bundle.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(js); return; }
    res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><title>own</title><script src="/bundle.js"></script>');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const context = await browser.newContext();
  try {
    const open = async () => { const p = await context.newPage(); await p.goto(url); assert.equal(await p.evaluate(() => typeof navigator.locks?.request), 'function', 'the page has real Web Locks'); return p; };
    const a = await open(), b = await open();
    const acquire = (p, job, ago = 0, ahead = 0) => p.evaluate(([j, g, h]) => window.Own.acquireJobLease(j, Date.now() - g + h).then(l => l ?? null), [job, ago, ahead]);
    const finalize = (p, job) => p.evaluate(j => window.Own.acquireOwnerFinalizationLease(j).then(l => l ?? null), job);
    const HOUR = 3_600_000, TEN = 600_000;

    const A1 = await acquire(a, 'job-run'); assert.ok(A1, 'page A takes the job'); assert.equal(A1.epoch, 1);
    assert.ok((await a.evaluate(() => navigator.locks.query())).held.some(l => l.name === 'locai-hub-run:job-run'), 'and holds the job\'s Web Lock');
    assert.equal(await acquire(b, 'job-run'), null, 'page B gets nothing while A is alive');
    assert.equal(await acquire(b, 'job-run', 0, HOUR), null, 'not even an hour later (the lease time ran out, A is hidden but alive)');
    assert.equal(await acquire(b, 'job-run', 0, TEN), null);

    /* the same page after its own lease expired: time decides, it takes the job again (a lock per lease made it refuse itself) */
    const A2 = await acquire(a, 'job-run', 0, TEN); assert.ok(A2, 'page A takes the job again after its own lease expired'); assert.equal(A2.epoch, 2);
    /* the owner-finalization lease, with the run's lease long expired: granted in the page that holds the lock */
    assert.ok(await acquire(a, 'job-final', TEN), 'page A holds a job whose lease is already expired');
    const F = await finalize(a, 'job-final'); assert.ok(F, 'the owner-finalization lease is granted in page A'); assert.equal(F.purpose, 'owner-finalization'); assert.equal(F.epoch, 2);
    assert.equal(await acquire(b, 'job-final', 0, HOUR), null, 'and B is still kept out');

    /* A goes away: the browser drops its locks; B takes both jobs, epoch + 1 */
    await a.close();
    let B1 = null; for (let i = 0; i < 100 && !B1; i++) { B1 = await acquire(b, 'job-run', 0, HOUR); if (!B1) await new Promise(r => setTimeout(r, 50)); }
    assert.ok(B1, 'page B takes the job once page A is gone'); assert.equal(B1.epoch, A2.epoch + 1);
    const B2 = await acquire(b, 'job-final', 0, HOUR); assert.ok(B2, 'and the finalization job too'); assert.equal(B2.epoch, F.epoch + 1);
    await assert.rejects(() => b.evaluate(l => window.Own.renewJobLease(l, Date.now()), A2), /another scheduler took this job \(epoch 3, this one held 2\)/);
  } finally { await context.close(); server.close(); }
});

test.after(async () => { await browser?.close(); });
