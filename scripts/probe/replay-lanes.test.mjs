// v6.8.8.7 session 1, Gate C (C1): the replay-1 lanes (probes/replay-lanes-lib.mjs): three ways to Apple's cloud, once each, one fixed
// made-up prompt. A stubbed launcher; no Mac, no model, $0. Receipts hold numbers, booleans and codes: never the answer's text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pccLaneResult, shortcutLaneResult, hasShortcut, runPccLane, runCloudLane, runCloudProLane, PROMPT, CLOUD, CLOUD_PRO } from './probes/replay-lanes-lib.mjs';

const quiet = () => ({ write() {} });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const ndjson = (lines, status = 200) => new Response(`${lines.map((l) => JSON.stringify(l)).join('\n')}\n`, { status });
/** A launcher stand-in that records every request. `names`: the shortcuts on this Mac; `run`: the shortcut's result. */
function stub({ names = [CLOUD], run = { outcome: 'ok', text: 'ready', ms: 812, exitCode: 0 }, chat = [{ type: 'text', text: 'ready' }, { type: 'done', receipt: { httpStatus: 200, bytes: 5 } }], chatStatus = 200, plan = { allowed: true, line: 'It may spend 1 call.' } } = {}) {
  const log = { urls: [], runs: [], lists: [], usage: [], chat: [], plan: [] };
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''); log.urls.push(path);
    const body = init.body ? JSON.parse(init.body) : null;
    if (path === '/tai/pcc/plan') { log.plan.push(body); return json(plan); }
    if (path === '/tai/pcc/chat') { log.chat.push(body); return ndjson(chat, chatStatus); }
    if (path === '/tai/pcc/usage') { log.usage.push(body); return json({ ok: true }); }
    if (path === '/tai/native/invoke') {
      if (body.module === 'shortcuts' && body.op === 'list') { log.lists.push(body); return ndjson([{ t: 'result', result: { names } }]); }
      if (body.module === 'shortcuts' && body.op === 'run') { log.runs.push(body); return run.error ? ndjson([{ t: 'error', code: run.error }]) : ndjson([{ t: 'result', result: run }]); }
    }
    return json({}, 404);
  };
  return { fetchImpl, log };
}
const base = (s, over = {}) => ({ platform: 'darwin', out: quiet(), fetchImpl: s.fetchImpl, ...over });
const textless = (m) => { for (const [k, v] of Object.entries(m)) assert.ok(typeof v === 'number' || typeof v === 'boolean', `metric ${k} is a number or a boolean, never text`); };

test('pccLaneResult: ready, other words, an error with Apple\'s code, and an empty answer', () => {
  const ok = pccLaneResult([{ type: 'text', text: 'Ready.' }, { type: 'done', receipt: { httpStatus: 200, bytes: 6 } }], 420);
  assert.deepEqual([ok.status, ok.code], ['pass', 'ANSWERED'], '"Ready." with a full stop is the one word asked for');
  assert.deepEqual(ok.metrics, { ms: 420, answered: true, saidReady: true, httpStatus: 200, bytes: 6 }, 'the numbers of the receipt');
  const other = pccLaneResult([{ type: 'text', text: 'Sure, I am ready to help.' }, { type: 'done' }], 500);
  assert.deepEqual([other.status, other.code], ['pass', 'ANSWERED_OTHER_WORDS'], 'an answer in other words is still an answer');
  assert.equal(other.metrics.saidReady, false); assert.equal(other.metrics.bytes, 0, 'no receipt: zero bytes, nothing invented');
  const limit = pccLaneResult([{ type: 'error', code: 'upstream', receipt: { error: { apple: 'rate_limited' }, httpStatus: 429 } }], 300);
  assert.deepEqual([limit.status, limit.code], ['fail', 'PCC_RATE_LIMITED'], "Apple's code leads");
  assert.equal(limit.metrics.answered, false); assert.equal(limit.metrics.httpStatus, 429, "the receipt's status");
  assert.equal(pccLaneResult([{ type: 'error', code: 'stream-ended-early' }], 1).code, 'PCC_STREAM_ENDED_EARLY', 'else the launcher\'s code');
  assert.equal(pccLaneResult([{ type: 'done' }], 1).code, 'PCC_EMPTY', 'no text and no error is empty');
  assert.equal(pccLaneResult([{ type: 'text', text: 'partial' }, { type: 'error', code: 'cut' }], 1).status, 'fail', 'text then an error is not an answer');
  assert.equal(pccLaneResult([], 1, 503).metrics.httpStatus, 503, 'the HTTP status passed in is used when there is no receipt');
  for (const r of [ok, other, limit]) textless(r.metrics);
});

test('shortcutLaneResult: answered, other words, failed outcomes, errors, not running', () => {
  const a = shortcutLaneResult({ ok: true, result: { outcome: 'ok', text: ' ready ', ms: 900, exitCode: 0 }, totalMs: 950 });
  assert.deepEqual([a.status, a.code], ['pass', 'ANSWERED']); assert.deepEqual(a.metrics, { ms: 900, answered: true, saidReady: true, exitCode: 0 });
  assert.equal(shortcutLaneResult({ ok: true, result: { outcome: 'ok', text: 'Here you go: ready!', ms: 5 } }).code, 'ANSWERED_OTHER_WORDS', 'other words');
  assert.equal(shortcutLaneResult({ ok: true, result: { outcome: 'ok', text: 'ready' }, totalMs: 77 }).metrics.ms, 77, 'the total time stands in when the shortcut gave none');
  assert.equal(shortcutLaneResult({ ok: true, result: { outcome: 'ok', text: 'ready' } }).metrics.exitCode, -1, 'no exit code: -1');
  const empty = shortcutLaneResult({ ok: true, result: { outcome: 'ok', text: '   ' } });
  assert.deepEqual([empty.status, empty.code], ['fail', 'SHORTCUT_EMPTY'], 'it ran and said nothing');
  const failed = shortcutLaneResult({ ok: true, result: { outcome: 'failed', text: 'ready', exitCode: 1 } });
  assert.deepEqual([failed.status, failed.code], ['fail', 'SHORTCUT_FAILED'], 'an outcome other than ok is not an answer, even with text');
  assert.equal(shortcutLaneResult({ ok: true, result: {} }).code, 'SHORTCUT_UNKNOWN', 'no outcome at all');
  assert.equal(shortcutLaneResult({ ok: false, code: 'deadline', totalMs: 90_000 }).code, 'SHORTCUT_TIMED_OUT', 'a deadline');
  assert.equal(shortcutLaneResult({ ok: false, code: 'timeout' }).code, 'SHORTCUT_TIMED_OUT', 'a timeout');
  const err = shortcutLaneResult({ ok: false, code: 'not-allowed', totalMs: 40 });
  assert.deepEqual([err.status, err.code, err.metrics], ['fail', 'SHORTCUT_NOT_ALLOWED', { ms: 40, answered: false }], 'the senses error code, upper-cased');
  assert.deepEqual(shortcutLaneResult({ notRunning: true, ok: false }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' }, 'no launcher is not a failure');
  textless(a.metrics); textless(err.metrics);
});

test('hasShortcut asks for every shortcut by name and matches the exact name', async () => {
  const s = stub({ names: ['TAI Cloud Pro', 'Other'] });
  assert.deepEqual(await hasShortcut(base(s), CLOUD_PRO), { found: true });
  assert.deepEqual(await hasShortcut(base(s), CLOUD), { found: false }, '"TAI Cloud" is not "TAI Cloud Pro": no prefix matching');
  assert.equal(s.log.lists[0].args.all, true, 'all: true, not only the TAI folder');
  assert.equal((await hasShortcut(base(s), 'tai cloud pro')).found, false, 'the name is exact');
  const down = await hasShortcut({ fetchImpl: async () => { throw Object.assign(new TypeError('x'), { cause: { code: 'ECONNREFUSED' } }); } }, CLOUD);
  assert.deepEqual(down, { notRunning: true });
  const bad = await hasShortcut({ fetchImpl: async () => ndjson([{ t: 'error', code: 'denied' }]) }, CLOUD);
  assert.deepEqual(bad, { unknown: true, code: 'denied' }, 'a list that failed is unknown, not "missing"');
});

test('runCloudProLane: not run when the list lacks "TAI Cloud Pro", and nothing is run or logged', async () => {
  const s = stub({ names: [CLOUD, 'Something else'] });
  const r = await runCloudProLane(base(s));
  assert.deepEqual([r.status, r.code], ['not-run', 'SHORTCUT_NOT_ON_THIS_MAC'], 'TAI Cloud alone is not Pro');
  assert.equal(s.log.runs.length, 0, 'no run request was sent');
  assert.equal(s.log.usage.length, 0, 'nothing was logged to the usage list: nothing ran');
  assert.equal(s.log.chat.length, 0, 'no private-cloud call either');
});

test('runCloudLane when listed: one run with the fixed prompt, one usage line (via shortcut, purpose probe)', async () => {
  const s = stub();
  const r = await runCloudLane(base(s));
  assert.deepEqual([r.status, r.code], ['pass', 'ANSWERED']);
  assert.equal(s.log.runs.length, 1, 'one run');
  assert.equal(s.log.runs[0].args.name, CLOUD); assert.equal(s.log.runs[0].args.inputText, PROMPT, 'the fixed made-up prompt');
  assert.equal(PROMPT, 'Reply with the single word ready.', 'the prompt is the one the paperwork names');
  assert.deepEqual(s.log.usage, [{ via: 'shortcut', ok: true, purpose: 'probe', route: 'pcc' }], 'logged once, as the app logs its own shortcut calls');
  assert.equal(r.metrics.listed, true); textless(r.metrics);
  assert.ok(!JSON.stringify(r).includes('"text"'), "the answer's text is nowhere in the result");
  const pro = stub({ names: [CLOUD, CLOUD_PRO] }); const p = await runCloudProLane(base(pro));
  assert.equal(pro.log.runs[0].args.name, CLOUD_PRO, 'Pro runs the Pro shortcut'); assert.equal(p.status, 'pass'); assert.deepEqual(pro.log.usage, [{ via: 'shortcut', ok: true, purpose: 'probe', route: 'cloud-pro' }], 'Cloud Pro is logged on its own route');
  assert.deepEqual(pro.log.plan, [{ purpose: 'probe', planned: 1, route: 'cloud-pro' }], 'the plan was asked on Cloud Pro\'s route first');
});

test('runCloudLane: a shortcut that ran and failed is logged as not ok; one that never ran is not logged', async () => {
  const s = stub({ run: { outcome: 'failed', text: '', ms: 40, exitCode: 1 } });
  const r = await runCloudLane(base(s));
  assert.deepEqual([r.status, r.code], ['fail', 'SHORTCUT_FAILED']);
  assert.deepEqual(s.log.usage, [{ via: 'shortcut', ok: false, purpose: 'probe', route: 'pcc' }], 'the failed call still counts as a call, once');
  const t = stub({ run: { error: 'denied' } });
  const e = await runCloudLane(base(t));
  assert.equal(e.status, 'fail'); assert.equal(t.log.runs.length, 1);
  assert.equal(t.log.usage.length, 0, 'a run request that never ran the shortcut is not a private-cloud call');
  const missing = await runCloudLane(base(stub({ names: [] })));
  assert.deepEqual([missing.status, missing.code], ['not-run', 'SHORTCUT_NOT_ON_THIS_MAC']);
  const linux = stub(); const l = await runCloudLane(base(linux, { platform: 'linux' }));
  assert.deepEqual([l.status, l.code], ['not-run', 'PLATFORM']); assert.equal(linux.log.urls.length, 0, 'no request off a Mac');
});

test('runPccLane: one call with the fixed prompt, answered; refused with Apple\'s code; not running', async () => {
  const s = stub();
  const r = await runPccLane(base(s));
  assert.deepEqual([r.status, r.code], ['pass', 'ANSWERED']);
  assert.equal(s.log.chat.length, 1, 'one private-cloud call'); assert.equal(s.log.chat[0].purpose, 'probe');
  assert.deepEqual(s.log.chat[0].messages, [{ role: 'user', content: PROMPT }], 'the fixed prompt only');
  assert.equal(s.log.chat[0].tools, undefined, 'no tools on this lane'); textless(r.metrics);
  const lim = await runPccLane(base(stub({ chat: [{ type: 'error', code: 'upstream', receipt: { error: { apple: 'rate_limited' } } }] })));
  assert.deepEqual([lim.status, lim.code], ['fail', 'PCC_RATE_LIMITED']);
  const http = await runPccLane(base(stub({ chatStatus: 500 })));
  assert.deepEqual([http.status, http.code], ['fail', 'PCC_HTTP_500'], 'a non-OK HTTP status');
  const down = await runPccLane(base(stub(), { fetchImpl: async () => { throw Object.assign(new TypeError('x'), { cause: { code: 'ECONNREFUSED' } }); } }));
  assert.deepEqual([down.status, down.code], ['not-run', 'ALLOWANCE_LOCAI_NOT_RUNNING'], 'no launcher: the plan could not be asked, so nothing is sent');
});

test('v6.8.8.7 s2: a refused plan means nothing is sent or logged on any lane, and the code names why', async () => {
  const no = { allowed: false, why: 'limited', line: 'The private cloud is at its limit.' };
  const a = stub({ plan: no }); const r = await runPccLane(base(a));
  assert.deepEqual([r.status, r.code], ['not-run', 'ALLOWANCE_LIMITED']); assert.equal(a.log.chat.length, 0, 'no call');
  const b = stub({ plan: { allowed: false, why: 'turn-first' } }); const c = await runCloudLane(base(b));
  assert.deepEqual([c.status, c.code], ['not-run', 'ALLOWANCE_TURN_FIRST']); assert.equal(b.log.runs.length, 0, 'the shortcut is not run'); assert.equal(b.log.usage.length, 0, 'nothing logged');
  const d = await runPccLane(base(stub(), { fetchImpl: async (u) => (String(u).endsWith('/tai/pcc/plan') ? json({}, 404) : json({})) }));
  assert.deepEqual([d.status, d.code], ['not-run', 'ALLOWANCE_NO_ACCOUNT'], 'a launcher with no plan route allows nothing');
});
