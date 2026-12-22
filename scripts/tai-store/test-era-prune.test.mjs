// v6.8.8.10 session 2, Gate B2 — "Prune test-era memories" (TIA > Memory): memory.mjs testEraCounts / pruneTestEra and the routes
// GET and POST /tai/memory/test-era. A real memory store in a temp folder, an injected clock and turn source, made-up memories.
// Proves: the count names a memory a test run taught (testRun), one the memory probe marked (probe) and one a replay window kept
// that is still there (replayKeep), and changes nothing; the POST removes exactly those; a memory Ty wrote, an imported one, a real
// conversation's memory and the handover note are never touched; a second press removes nothing. No model, no clock. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore } from './memory.mjs';

const HOUR = 3_600_000, DAY = 24 * HOUR, START = Date.UTC(2026, 10, 27, 14);
const rec = (turnId, sessionId, at, o = {}) => ({ turnId, sessionId, at, ...o });
const H = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' };
async function call(s, method, path, body) {
  const out = [];
  const req = Object.assign(new (await import('node:events')).EventEmitter(), { method, headers: H });
  const done = s.handle(new URL(`http://127.0.0.1${path}`), req, (code, b) => out.push({ code, b }));
  if (method === 'POST') { req.emit('data', Buffer.from(JSON.stringify(body ?? {}))); req.emit('end'); }
  await done; return out.at(-1);
}
function world() {
  const clock = { t: START - DAY };   // the ordinary memories are made a day before the replay window opens (a memory made inside a window reads as a test run's)
  const s = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-test-era-')), now: () => clock.t });
  const tai = (text, ref, extra = {}) => s.put({ text, kind: 'note', source: 'tai-learned', sourceRefs: [`turn:${ref}`], ...extra }, { by: 'tai', turnRef: ref }).memory;
  s.setTurnSource(() => [rec('rp-1', 'replay-c', START - 2 * DAY, { replay: true }), rec('real-1', 'real-c', START - 3 * DAY)]);
  const m = {
    owner: s.put({ text: 'Ty wrote this about the garage door himself.', kind: 'note', source: 'owner', sourceRefs: ['turn:rp-1'] }, { by: 'owner' }).memory,
    imported: s.put({ text: 'An imported line about a vintage synth manual shelf.', kind: 'note', source: 'imported', sourceRefs: ['turn:locai-probe-i'], importKey: 'k1' }, { by: 'import' }).memory,
    real: tai('Ty drinks a made-up mint tea after supper.', 'real-1'),
    testRun: tai('Ty keeps a made-up violin under the stairs.', 'rp-1'),
    probe: s.put({ text: 'Ty keeps a made-up cello in the attic.', kind: 'note', source: 'tai-learned', sourceRefs: ['turn:locai-probe-x'] }, { by: 'tai', turnRef: 'locai-probe-x' }).memory,
  };
  return { s, m, tai, clock };
}

test('testEraCounts changes nothing; with an open replay window a kept real-grounded memory is counted as replayKeep; owner, imported, real and the note are not counted', async () => {
  const { s, m, tai, clock } = world();
  try {
    s.handoverPut({ schema: 'locai-tai-handover/1', writtenAt: clock.t, by: 'private-cloud', sections: { about: [{ text: 'Ty likes quiet mornings.' }], inProgress: [], lately: [] } });
    assert.deepEqual(s.testEraCounts(), { count: 2, by: { testRun: 1, probe: 1, replayKeep: 0 } }, 'a test run taught one, the probe marked one');
    clock.t = START; const win = s.openScripted('replay');
    const kept = tai('Ty owns a made-up brass kettle from the market.', 'real-1');   // let in by the open replay window and recorded in its kept list
    assert.ok(s.scriptedWindows().find((w) => w.id === win.id).kept.includes(kept.id), 'the window recorded the keep');
    const g = await call(s, 'GET', '/tai/memory/test-era');
    assert.equal(g.code, 200); assert.deepEqual(g.b, { count: 3, by: { testRun: 1, probe: 1, replayKeep: 1 } });
    const g2 = await call(s, 'GET', '/tai/memory/test-era'); assert.deepEqual(g2.b, g.b, 'counting twice is the same');
    for (const x of Object.values(m)) assert.equal(s.get(x.id).deletedAt ?? null, null, 'the count removed nothing');
    assert.ok(s.handoverGet(), 'the note is there');
  } finally { s.close(); }
});

test('POST /tai/memory/test-era removes exactly the test-era memories (testRun, probe, replayKeep) and never owner, imported, a real conversation\'s memory or the note; a second press removes nothing', async () => {
  const { s, m, tai, clock } = world();
  try {
    s.handoverPut({ schema: 'locai-tai-handover/1', writtenAt: clock.t, by: 'private-cloud', sections: { about: [{ text: 'Ty likes quiet mornings.' }], inProgress: [], lately: [] } });
    clock.t = START; s.openScripted('replay');
    const kept = tai('Ty owns a made-up brass kettle from the market.', 'real-1');
    const live = () => s.list({ limit: 100 }).map((x) => x.id);
    assert.ok([m.owner, m.imported, m.real, m.testRun, m.probe, kept].every((x) => live().includes(x.id)), 'all six are live first');
    const noteBefore = JSON.stringify(s.handoverGet());
    const r = await call(s, 'POST', '/tai/memory/test-era', {});
    assert.equal(r.code, 200); assert.equal(r.b.removed, 3); assert.deepEqual(r.b.by, { testRun: 1, probe: 1, replayKeep: 1 }); assert.equal(r.b.count, 3);
    for (const gone of [m.testRun, m.probe, kept]) assert.ok(!live().includes(gone.id), `${gone.text} is removed`);
    for (const stay of [m.owner, m.imported, m.real]) assert.ok(live().includes(stay.id), `${stay.text} stays`);
    assert.equal(JSON.stringify(s.handoverGet()), noteBefore, 'the handover note is untouched');
    assert.equal(s.get(m.owner.id).text, 'Ty wrote this about the garage door himself.');
    assert.deepEqual(s.testEraCounts(), { count: 0, by: { testRun: 0, probe: 0, replayKeep: 0 } });
    const again = await call(s, 'POST', '/tai/memory/test-era', {}); assert.equal(again.b.removed, 0);
  } finally { s.close(); }
});
