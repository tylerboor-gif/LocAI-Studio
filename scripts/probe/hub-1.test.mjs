// v6.8.7.5 Gate 3 — stage hub-1 (`hub-talk`, `hub-host`) against a stand-in launcher serving the Hub page's own rows
// (src/utils/hubProbeRows.ts): pass, fail and not-run codes, one question per part, a wait that names what it waits for,
// counts and codes only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as talk from './probes/hub-talk.mjs';
import * as host from './probes/hub-host.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40) };
const TALK = { go: 1, steer: 1, queue: 0, ask: 1, askReplied: 1, askFailed: 0, accept: 1, notesSent: 1, notesDelivered: 1, notesUndelivered: 0, notesDeliveredOnce: 1, memberQuestions: 0, memberAnswered: 0, memberOpen: 0, tasks: 2, tasksDone: 2, finished: true, benchmark: true };
const HOST = { receipts: 1, completed: 0, denied: 1, failed: 0, lastCapability: 'state.write', lastState: 'denied', lastCode: 'undeclared', outcomes: 'state.write · undeclared' };

function standIn(suite, rowsByCall, o = {}) {
  let calls = 0;
  const fetchImpl = async (url) => {
    if (o.down) throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } });
    const u = new URL(url), now = Date.now();
    if (u.pathname === '/tai/telemetry/retention') return Response.json({ days: 30 });
    if (u.pathname === '/tai/telemetry/bench') {
      assert.equal(u.searchParams.get('suite'), suite);
      const rows = rowsByCall[Math.min(calls++, rowsByCall.length - 1)] ?? [];
      return Response.json({ runs: [
        ...rows.map((m, i) => ({ suiteId: suite, source: { ...identity, dirty: false }, runId: 'r', at: now - 1000 + i, event: suite, metrics: m })),
        { suiteId: suite, source: { commit: 'c'.repeat(40), tree: identity.tree, dirty: false }, runId: 'old', at: now, event: suite, metrics: {} },  // another commit never counts
      ] });
    }
    return Response.json({ error: 'unknown' }, { status: 404 });
  };
  return { fetchImpl, calls: () => calls };
}
const ctx = (fetchImpl, answers = ['y'], extra = {}) => {
  const asked = [], said = [];
  return { asked, said, c: { identity, platform: 'darwin', fetchImpl, sleep: async () => {}, everyMs: 0, waitMs: 0, out: { write: t => said.push(t) },
    ask: async q => { asked.push(q); return answers.shift() ?? ''; }, ...extra } };
};
const numbersAndFlags = m => Object.values(m).every(v => typeof v === 'number' || typeof v === 'boolean');

test('talk passes when Go, Steer now and Ask now were used and a steer note was delivered once', async () => {
  const { c, asked, said } = ctx(standIn('hub-talk', [[TALK]]).fetchImpl);
  const r = await talk.run(c);
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'TALK_COMPLETE');
  assert.equal(asked.length, 1, 'one question, one y'); assert.ok(asked[0].startsWith(talk.ASK)); assert.match(asked[0], /Hub › Mission Control/);
  assert.match(said[0], /Expected owner time/);
  assert.ok(numbersAndFlags(r.metrics));
  assert.deepEqual(sanitizeResult('hub-talk', r).metrics, r.metrics, 'nothing is dropped by the receipt: counts only');
});

test('talk names the missing step', () => {
  const c = m => talk.classifyTalk({ metrics: { ...TALK, ...m } }).code;
  assert.equal(c({ steer: 0, notesSent: 0, notesDelivered: 0, notesDeliveredOnce: 0 }), 'NO_STEER');
  assert.equal(c({ ask: 0, askReplied: 0 }), 'NO_ASK');
  assert.equal(c({ askReplied: 0, askFailed: 1 }), 'ASK_NOT_ANSWERED');
  /* Gate 3b — the pass rule is go >= 1, steer >= 1, notesDeliveredOnce >= 1 and askReplied >= ask >= 1. */
  assert.equal(c({ notesDeliveredOnce: 0 }), 'NOTE_NOT_DELIVERED');
  assert.equal(c({ go: 0 }), 'NO_GO');
  assert.equal(talk.classifyTalk(null).code, 'NO_TALK_ROW');
});

test('talk does not need an accepted job: finished, stopped or paused for a decision is ready; accept is a metric', () => {
  const r = m => talk.classifyTalk({ metrics: { ...TALK, ...m } });
  assert.equal(r({ accept: 0 }).code, 'TALK_COMPLETE'); assert.equal(r({ accept: 0 }).metrics.accept, 0);
  assert.equal(r({ finished: false, accept: 0, stopped: true }).code, 'TALK_COMPLETE');
  assert.equal(r({ finished: false, accept: 0, pausedForDecision: true }).code, 'TALK_COMPLETE');
  assert.equal(r({ finished: false, accept: 0, pausedForDecision: true }).metrics.pausedForDecision, true);
  assert.equal(r({ finished: false }).code, 'JOB_NOT_ENDED', 'a job still working is not ready');
  assert.equal(r({ notesUndelivered: 1, notesSent: 2 }).code, 'TALK_COMPLETE', 'a queued note left undelivered by a stop does not fail the check');
});

test('talk waits for the job to end and says what it waits for', async () => {
  const s = standIn('hub-talk', [[], [{ ...TALK, finished: false, accept: 0 }], [TALK]]);
  let t = 0;
  const { c, said } = ctx(s.fetchImpl, ['y'], { waitMs: 60_000, sayEveryMs: 0, now: () => (t += 5_000) });
  const r = await talk.run(c);
  assert.equal(r.code, 'TALK_COMPLETE'); assert.equal(s.calls(), 3);
  assert.ok(said.some(l => /no reading for this commit yet/.test(l)) && said.some(l => /not complete yet/.test(l)));
});

test('host reads the Host line and names the refusal (expected state.write · undeclared)', async () => {
  const { c, asked } = ctx(standIn('hub-host', [[HOST]]).fetchImpl);
  const r = await host.run(c);
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'HOST_STATE_WRITE_UNDECLARED');
  assert.equal(r.metrics.stateWriteUndeclared, true); assert.equal(r.metrics.denied, 1);
  assert.match(asked[0], /"Chess Smoke Take a-billion" › Open artifact/); assert.match(asked[0], /e2 to e4/);
  assert.ok(numbersAndFlags(r.metrics));
  assert.equal(host.classifyHost({ metrics: { ...HOST, outcomes: 'model.invoke · completed', lastCapability: 'model.invoke', lastState: 'completed', lastCode: 'completed', denied: 0, completed: 1 } }).code, 'HOST_MODEL_INVOKE_COMPLETED');
  assert.equal(host.classifyHost({ metrics: { ...HOST, outcomes: 'state.read · completed, model.invoke · model-not-allowed' } }).code, 'HOST_MODEL_INVOKE_MODEL_NOT_ALLOWED', 'the refusal names the cause, not the newest success');
  assert.equal(host.classifyHost({ metrics: { receipts: 0 } }).code, 'HOST_NO_REQUESTS');
});

test('hub-1 not-run codes', async () => {
  for (const [part, suite, row] of [[talk, 'hub-talk', TALK], [host, 'hub-host', HOST]]) {
    assert.equal((await part.run(ctx(standIn(suite, [[]], { down: true }).fetchImpl).c)).code, 'LOCAI_NOT_RUNNING');
    assert.equal((await part.run({ ...ctx(standIn(suite, [[row]]).fetchImpl).c, ask: null })).code, 'OWNER_CHECK_NEEDED');
    assert.equal((await part.run(ctx(standIn(suite, [[row]]).fetchImpl, ['s']).c)).code, 'OWNER_SKIPPED');
  }
  assert.equal((await talk.run(ctx(standIn('hub-talk', [[]]).fetchImpl).c)).code, 'NO_TALK_ROW', 'other commits never count');
  assert.equal((await host.run(ctx(standIn('hub-host', [[]]).fetchImpl).c)).code, 'NO_HOST_ROW');
});

test('stage hub-1 is the kit check, the launcher, talk and host', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['hub-1'], ['kit-self-check', 'locai-launcher', 'hub-talk', 'hub-host']);
  assert.equal(list.probes['hub-talk'].module, 'scripts/probe/probes/hub-talk.mjs');
  assert.equal(list.probes['hub-host'].module, 'scripts/probe/probes/hub-host.mjs');
});
