// v6.8.7.1 D4 "Show me": live frames (memory only, only when the frame changes) and LocAI-captured evidence frames
// (full-size PNG, SHA-256, kept under the evidence folder with 30-day / 500 MB pruning). Real supervisor + the LocAI
// Browser twin against a loopback fixture page. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readdirSync, rmSync, utimesSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNativeSupervisor } from './supervisor.mjs';
import { createBrowserShow, pruneEvidence } from './browser-show.mjs';
import { startFixtureServer } from './browser-fixtures.mjs';

test('live frames are kept in memory only and re-issued only when the frame changes; evidence is captured, hashed and kept', async () => {
  const fixtures = await startFixtureServer();
  const sup = createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', browserLoopback: true, platform: 'linux' });
  const evidenceDir = mkdtempSync(join(tmpdir(), 'locai-evidence-test-'));
  const show = createBrowserShow({ supervisor: sup, selfRoot: process.cwd(), evidenceDir, periodMs: 40 });
  try {
    await sup.ensure('browser');
    await sup.invoke('browser', 'browser', 'open', { url: fixtures.url('article-long'), taskId: 'task-show-1' });
    assert.equal(show.frame(), null, 'no frame before the first tick answers');
    const until = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise(r => setTimeout(r, 20)); };
    await until(() => show.frame() !== null);
    const first = show.frame();
    assert.equal(first.format, 'jpeg'); assert.ok(first.data.length > 0); assert.equal(first.title, 'The long fixture article');
    await new Promise(r => setTimeout(r, 200));
    assert.equal(show.frame().frameId, first.frameId, 'an identical frame is not re-issued');
    assert.ok(show.status().pumping);
    assert.equal(readdirSync(evidenceDir).length, 0, 'live frames are never written to disk');

    const ev = await show.capture({ taskId: 'task-show-1', purpose: 'outcome', step: 1 });
    assert.match(ev.frameId, /^frame-[0-9a-f]{16}$/); assert.match(ev.sha256, /^[0-9a-f]{64}$/);
    assert.equal(ev.capturedBy, 'locai'); assert.equal(ev.title, 'The long fixture article'); assert.match(ev.url, /article-long\.html$/);
    const back = show.readEvidence('task-show-1', ev.frameId);
    assert.equal(back.sha256, ev.sha256, 'the stored file matches its hash');
    assert.equal(createHash('sha256').update(back.bytes).digest('hex'), ev.sha256);
    assert.equal(show.readEvidence('../x', ev.frameId), null, 'ids are checked');
    assert.equal(show.readEvidence('task-show-1', 'frame-../../x'), null);
    await assert.rejects(show.capture({ taskId: 'bad id with spaces' }), /task id/);
  } finally { show.stop(); await sup.shutdown(); await fixtures.close(); rmSync(evidenceDir, { recursive: true, force: true }); }
});

test('evidence pruning: older than 30 days removed, then the oldest until under the cap', () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-prune-'));
  try {
    const now = Date.now(), day = 86400000;
    const put = (task, name, ageDays, bytes) => { mkdirSync(join(dir, task), { recursive: true }); const p = join(dir, task, name); writeFileSync(p, Buffer.alloc(bytes)); const t = new Date(now - ageDays * day); utimesSync(p, t, t); return p; };
    const old = put('a', 'frame-old.png', 31, 10), mid = put('b', 'frame-mid.png', 5, 600), young = put('b', 'frame-new.png', 1, 600);
    const r = pruneEvidence(dir, { now, capBytes: 1000 });
    assert.equal(existsSync(old), false, 'past retention');
    assert.equal(existsSync(mid), false, 'oldest removed to get under the cap');
    assert.equal(existsSync(young), true);
    assert.equal(existsSync(join(dir, 'a')), false, 'empty task folders are removed');
    assert.deepEqual(r, { removed: 2, bytes: 600 });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
