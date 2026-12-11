// v6.8.7.3 D4 — the pickup-a "Say automation" probe against a stand-in launcher: the steps it takes, the codes it
// reports, that it always deletes its own automation, and that its receipt carries no text (house rule 1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, runCode, nextMinute, SENTENCE, PROBE_NAME } from './probes/pickup-say-automation.mjs';

function launcherStandIn(o = {}) {
  const calls = [];
  let runs = [], saved = null, clock = o.clock ?? Date.UTC(2026, 10, 13, 15, 0, 10);
  const fetchImpl = async (url, init = {}) => {
    const path = new URL(url).pathname, body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ path, body });
    if (o.down) { const e = new Error('refused'); e.cause = { code: 'ECONNREFUSED' }; throw e; }
    const json = (b, status = 200) => new Response(JSON.stringify(b), { status });
    if (path === '/tai/speech/status') return json({ state: 'running', subscribed: o.subscribed === true });
    if (path === '/tai/triggers/save') { if (o.refuseSay) return json({ error: 'Choose what TAI should do.' }, 422); saved = { id: 'trg-probe', name: body.name, action: body.action, schedule: body.schedule }; return json({ triggers: [saved], runs, pending: [] }); }
    if (path === '/tai/triggers/enable') return json({ triggers: [saved], runs, pending: [] });
    if (path === '/tai/triggers/delete') return json({ triggers: [], runs, pending: [] });
    if (path === '/tai/triggers') return json({ triggers: saved ? [saved] : [], runs, pending: [] });
    return json({ error: 'unknown' }, 404);
  };
  return { calls, fetchImpl, setRun: (r) => { runs = [{ triggerId: 'trg-probe', ...r }]; }, now: () => clock, advance: (ms) => { clock += ms; } };
}

test('nextMinute: the next whole minute at least 25 s away, local time', () => {
  const t = new Date(2026, 10, 13, 15, 0, 50).getTime();
  const n = nextMinute(t);
  assert.equal(n.time, '15:02'); assert.equal(new Date(n.at).getSeconds(), 0);
  assert.equal(nextMinute(new Date(2026, 10, 13, 15, 0, 10).getTime()).time, '15:01');
});

test('runCode names what happened without its text', () => {
  assert.equal(runCode({ status: 'done', summary: 'Said aloud: “x”.' }), 'SPOKEN');
  assert.equal(runCode({ status: 'missed' }), 'MISSED_NO_WINDOW');
  assert.equal(runCode({ status: 'failed', summary: 'Not said aloud: TAI’s voice wasn’t ready in time.' }), 'NOT_SAID_VOICE_NOT_READY');
  assert.equal(runCode(null), 'NO_RUN_RECORDED');
});

test('not running / no owner: NOT RUN, never PASS', async () => {
  assert.equal((await run({ fetchImpl: launcherStandIn({ down: true }).fetchImpl })).code, 'LOCAI_NOT_RUNNING');
  const l = launcherStandIn();
  const r = await run({ fetchImpl: l.fetchImpl });
  assert.equal(r.status, 'not-run'); assert.equal(r.code, 'OWNER_CHECK_NEEDED');
  assert.equal(l.calls.some(c => c.path === '/tai/triggers/save'), false, 'nothing saved without the owner at the keyboard');
});

test('an older launcher that refuses Say says so', async () => {
  const l = launcherStandIn({ refuseSay: true });
  const r = await run({ fetchImpl: l.fetchImpl, ask: async () => '', now: l.now, sleep: async () => {} });
  assert.equal(r.status, 'fail'); assert.equal(r.code, 'LAUNCHER_REFUSED_SAY_RESTART_LOCAI');
});

test('fires with no conversation open; Ty presses Enter → PASS; the probe automation is deleted', async () => {
  const l = launcherStandIn();
  let asked = '';
  const r = await run({ fetchImpl: l.fetchImpl, now: l.now, sleep: async (ms) => l.advance(ms), ask: async (q) => { asked = q; l.setRun({ status: 'done', summary: `Said aloud: “${SENTENCE}”.`, scheduledFor: 1000, claimedAt: 1600, finishedAt: 4600 }); return ''; } });
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'OWNER_HEARD_SAY');
  assert.match(asked, /Press Enter when you hear it/);
  const save = l.calls.find(c => c.path === '/tai/triggers/save').body;
  assert.equal(save.name, PROBE_NAME); assert.deepEqual(save.action, { kind: 'say', text: SENTENCE }, 'a fixed sentence, never the owner’s words');
  assert.deepEqual(save.delivery, { mac: false, remote: false, nextConversation: false });
  assert.equal(save.madeFor, 'test', 'v6.8.8.8 s5 Z3: the probe\'s automation says it is made for a test, so it is never due in his conversation');
  assert.ok(l.calls.some(c => c.path === '/tai/triggers/enable' && c.body.enabled === true));
  assert.ok(l.calls.at(-1).path === '/tai/triggers/delete', 'cleaned up');
  assert.deepEqual(r.metrics, { conversationOpen: false, saved: true, fired: true, ownerHeard: true, runCode: 'SPOKEN', pickupDelayMs: 600, sayMs: 3000 });
  for (const v of Object.values(r.metrics)) assert.ok(typeof v !== 'string' || /^[A-Z_]+$/.test(v), 'codes, numbers and booleans only');
});

test('Enter before the sentence is due is not an observation: asked once more, then NOT RUN (the Checkpoint A receipt)', async () => {
  const l = launcherStandIn(); const asked = [];
  const early = await run({ fetchImpl: l.fetchImpl, now: l.now, sleep: async (ms) => l.advance(ms), ask: async (q) => { asked.push(q); return ''; } });
  assert.equal(early.status, 'not-run'); assert.equal(early.code, 'ANSWERED_BEFORE_IT_WAS_DUE'); assert.equal(early.metrics.answeredBeforeDue, true);
  assert.equal(asked.length, 2); assert.match(asked[1], /before it was due/);
  assert.equal(l.calls.at(-1).path, '/tai/triggers/delete');
  // Asked again, he waits and hears it: PASS.
  const l2 = launcherStandIn(); let n = 0;
  const ok = await run({ fetchImpl: l2.fetchImpl, now: l2.now, sleep: async (ms) => l2.advance(ms), ask: async () => { if (++n === 2) l2.setRun({ status: 'done', summary: `Said aloud: “${SENTENCE}”.`, scheduledFor: 1000, claimedAt: 1600, finishedAt: 4600 }); return ''; } });
  assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'OWNER_HEARD_SAY'); assert.equal(ok.metrics.answeredBeforeDue, true);
});

test('Ty heard nothing: the run’s own code; a conversation still open: NOT RUN', async () => {
  const l = launcherStandIn();
  const r = await run({ fetchImpl: l.fetchImpl, now: l.now, sleep: async (ms) => l.advance(ms), ask: async () => { l.setRun({ status: 'missed', summary: 'x' }); return 'n'; } });
  assert.equal(r.status, 'fail'); assert.equal(r.code, 'MISSED_NO_WINDOW'); assert.equal(l.calls.at(-1).path, '/tai/triggers/delete');
  const open = launcherStandIn({ subscribed: true });
  const r2 = await run({ fetchImpl: open.fetchImpl, now: open.now, sleep: async () => {}, ask: async () => '' });
  assert.equal(r2.status, 'not-run'); assert.equal(r2.code, 'CONVERSATION_STILL_OPEN'); assert.equal(r2.metrics.conversationOpen, true);
});
