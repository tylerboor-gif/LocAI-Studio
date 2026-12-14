// v6.8.8.7 session 1, Gate T (T2): the replay-1 readers (probes/replay-readers-lib.mjs): who should read a turn, measured. Made-up
// sentences (the replay script's own), a stubbed launcher, a fixed clock. $0; no Mac, no model. The app code is the real bundle.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { decideSchemaProblem } from '../tai-native/apple-decide-kinds.mjs';
import { contextsFor, verbatim, queryOf, readerMetrics, missedLine, runToday, runPcc, runQwen, appCode, commonCode } from './probes/replay-readers-lib.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const script = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'replay-script.json'), 'utf8')).turns;
const NOW = Date.UTC(2026, 2, 4, 12, 0, 0);          // a fixed made-up clock: 2026-03-04
let app;
before(async () => { app = await appCode(root); });

const quiet = () => ({ write() {} });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (lines, status = 200) => new Response(`${lines.map((l) => JSON.stringify(l)).join('\n')}\n`, { status });
/** A launcher stand-in that records every request. `chat(body)` returns the NDJSON lines of one private-cloud answer. */
function stub({ status = { state: 'ready' }, chat = () => [{ type: 'text', text: 'Fine.' }, { type: 'done' }], decide = () => ({}), apple = 'available', plan = () => ({ allowed: true, line: 'It may spend calls.' }) } = {}) {
  const log = { urls: [], chat: [], decide: [], invoke: [], plan: [] };
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''); log.urls.push(path);
    const body = init.body ? JSON.parse(init.body) : null;
    if (path === '/tai/pcc/status') return json(status);
    if (path === '/tai/pcc/plan') { log.plan.push(body); return json(plan(body)); }
    if (path === '/tai/pcc/chat') { log.chat.push(body); return ndjson(chat(body)); }
    if (path === '/tai/local/status') return json(stub.local ?? {});
    if (path === '/tai/native/invoke') {
      log.invoke.push(body);
      if (body.op === 'availability') return ndjson([{ t: 'result', result: { state: apple } }]);
      // v6.8.8.7 s5 (F2): as LocAI Senses does, a schema it cannot take (a number field, an enum with no choices) is `invalid`.
      if (body.op === 'decide') { log.decide.push(body); const problem = decideSchemaProblem(body.args.schema); if (problem) return ndjson([{ t: 'error', code: 'invalid', message: problem }]); return ndjson([{ t: 'result', result: { values: decide(body) } }]); }
    }
    return json({}, 404);
  };
  return { fetchImpl, log };
}
const base = (over = {}) => ({ platform: 'darwin', out: quiet(), replayScript: script, replayRecords: [], app, lessons: null, now: () => NOW, ...over });
const sentenceOf = (body) => body.args.prompt.split('The message: ').at(-1);

/* ── pure helpers ──────────────────────────────────────────────────────────────────────────────────────────── */
test('contextsFor: the turns before it in its own conversation only, her reply from the sounded record', () => {
  const rec = (text, response, sounded = true) => ({ at: 100, text: { prompt: text, response }, stages: sounded ? { firstAudioOut: 5 } : {} });
  const records = [rec('Who are you?', 'I am her.'), rec('Who am I?', 'You are him.'), rec('What do you know about me?', 'A lot.'),
    rec('What is the tallest mountain in Europe?', 'Elbrus.'), rec('Name anything you remember about me.', 'First cut, never sounded.', false), { ...rec('Name anything you remember about me.', 'The sounded one.'), at: 90 }];
  const cs = contextsFor(script, records, 0);
  assert.equal(cs.length, script.length, 'one context for each scripted turn');
  assert.deepEqual(cs[0].before, [], 'the first turn has nothing before it');
  assert.deepEqual(cs[3].before.map((x) => x.said), [script[0].text, script[1].text, script[2].text], 'a4 is given a1 to a3, in order');
  assert.deepEqual(cs[3].before.map((x) => x.reply), ['I am her.', 'You are him.', 'A lot.'], 'her replies come from the records');
  assert.deepEqual(cs[5].before, [], 'b1 opens a new conversation: nothing from conversation a leaks in');
  assert.deepEqual(cs[6].before.map((x) => x.said), [script[5].text], 'b2 sees b1 only');
  assert.equal(cs[6].before[0].reply, 'Elbrus.', 'a reply is found by the sentence it answers');
  const a4 = contextsFor(script, [rec('Name anything you remember about me.', 'unsounded first', false), rec('Name anything you remember about me.', 'sounded', true)], 0);
  assert.equal(a4.find((c) => c.turn.id === 'b1').before.length, 0, 'conversation b never sees a4');
  const noRecords = contextsFor(script);
  assert.equal(noRecords[1].before[0].reply, '', 'with no records the reply is empty, never invented');
  assert.equal(contextsFor(script, records, 1000)[3].before[0].reply, '', 'records older than the run start are ignored');
  assert.equal(contextsFor(script, [rec('Who are you?', 'Sounded.'), { ...rec('Who are you?', 'Later, silent.', false), at: 200 }], 0)[1].before[0].reply, 'Sounded.', 'a sounded record is preferred over a later silent one');
});

test('verbatim and queryOf', () => {
  assert.equal(verbatim("when do the Pittsburgh Steelers play next", 'When do the Pittsburgh Steelers play next?'), true, 'case and punctuation do not count');
  assert.equal(verbatim('Steelers next game', 'When do the Pittsburgh Steelers play next?'), false, 'a rewritten query is not his sentence');
  assert.equal(verbatim('', ''), false, 'an empty query is not verbatim');
  assert.equal(verbatim('what’s up', "What's up"), true, 'a curly apostrophe is the straight one');
  assert.equal(queryOf('{"query":"steelers schedule"}'), 'steelers schedule', 'the query is read from the call');
  for (const bad of ['{"query":', '{"q":"x"}', '{"query":4}', '', undefined, null]) assert.equal(queryOf(bad), '', `${JSON.stringify(bad)} gives no query`);
});

test('readerMetrics: right, the miss mask, median, calls, failures, look-ups and rewritten queries', () => {
  const rows = script.map((t) => ({ id: t.id, ok: true, act: t.act, ms: 100, calls: 1 }));
  assert.deepEqual(readerMetrics(rows, script, 'pcc'), { pccCases: 30, pccRight: 30, pccMissMask: 0, pccCalls: 30, pccFailed: 0, pccMedianMs: 100, pccLookUps: 3 }, 'a perfect reader: all right, no mask, three look-ups, no query numbers without queries');
  const idx = (id) => script.findIndex((t) => t.id === id);
  rows[idx('a1')] = { id: 'a1', ok: true, act: 'look_up', ms: 300, calls: 2 };       // wrong act
  rows[idx('b1')] = { id: 'b1', ok: false, ms: 9000, calls: 1 };                     // failed
  rows[idx('e1')] = { id: 'e1', ok: true, act: 'look_up', ms: 200, calls: 1, query: 'Steelers next game' };   // rewritten
  rows[idx('h2')] = { id: 'h2', ok: true, act: 'look_up', ms: 200, calls: 1, query: 'Has Apple released a new MacBook this month?' };   // verbatim
  rows[idx('h3')] = { id: 'h3', ok: true, act: 'look_up', ms: 200, calls: 1, query: '' };   // no query text: not counted as rewritten
  const m = readerMetrics(rows, script, 'pcc');
  assert.equal(m.pccRight, 28, 'two cases are not right: the wrong act (a1) and the failure (b1); the rewritten and empty-query look-ups still named the right act');
  assert.equal(m.pccMissMask, ((1 << idx('a1')) | (1 << idx('b1'))) >>> 0, 'the mask holds bit i for script position i of each miss');
  assert.equal(m.pccCalls, 31, 'calls add up each row\'s calls (a1 made two)');
  assert.equal(m.pccFailed, 1, 'one failed row');
  assert.equal(m.pccMedianMs, 100, 'the median of the rows that answered (the 9000 ms failure is left out; the 300 and 200 ms rows do not move the middle)');
  assert.equal(m.pccLookUps, 3, 'look-ups are counted over the look-up cases only (a1 is not one)');
  assert.equal(m.pccQueryRewritten, 1, 'one query was not his sentence word for word; the verbatim and the empty ones are not');
  for (const v of Object.values(m)) assert.equal(typeof v, 'number', 'numbers only');
  const none = readerMetrics(script.map((t) => ({ id: t.id, ok: false, ms: 5 })), script, 'qwen');
  assert.equal(none.qwenMedianMs, -1, 'no answered row: the median is -1, not NaN');
  assert.equal(none.qwenRight, 0); assert.equal(none.qwenMissMask, 0x3FFFFFFF, 'all 30 bits set when all are missed');
  assert.equal(readerMetrics([], script, 'x').xRight, 0, 'a row that is absent is a miss');
});

test('missedLine names each miss and what it said, or none', () => {
  const rows = script.map((t) => ({ id: t.id, ok: true, act: t.act }));
  assert.equal(missedLine(rows, script), 'none', 'no misses');
  rows[0] = { id: 'a1', ok: true, act: 'look_up' }; rows[1] = { id: 'a2', ok: false };
  assert.equal(missedLine(rows, script), 'a1 said look_up (wants answer), a2 failed (wants answer)', 'wrong act and failure');
  assert.equal(missedLine([], script.slice(0, 1)), 'a1 failed (wants answer)', 'no row at all reads as failed');
  assert.equal(commonCode([{ ok: false, code: 'x' }, { ok: false, code: 'y' }, { ok: false, code: 'y' }, { ok: true }]), 'y', 'the most common failure code');
});

/* ── runPcc ───────────────────────────────────────────────────────────────────────────────────────────────── */
test('runPcc: ready, a look_up tool line on look-up cases and nothing otherwise: pass, the five tools in every request', async () => {
  const lookUps = new Set(script.filter((t) => t.act === 'look_up').map((t) => t.text));
  const s = stub({ chat: (b) => { const last = b.messages.at(-1).content; return lookUps.has(last) ? [{ type: 'tool', name: 'look_up', arguments: JSON.stringify({ query: last }) }, { type: 'done' }] : [{ type: 'text', text: 'Sure.' }, { type: 'done' }]; } });
  const r = await runPcc(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED');
  assert.equal(r.metrics.pccCases, 30); assert.equal(r.metrics.pccFailed, 0, 'every call answered');
  assert.equal(r.metrics.pccRight, 24, 'the 21 answer cases and the 3 look-ups are right; the calendar, remember, errand and wait cases got no tool, so they are missed');
  assert.equal(r.metrics.asked, 30, 'one call for each sentence');
  assert.equal(r.metrics.pccLookUps, 3, 'three look-up cases looked up');
  assert.equal(r.metrics.pccQueryRewritten, 0, 'his sentence was the query word for word');
  assert.equal(s.log.chat.length, 30, 'exactly 30 private-cloud requests');
  for (const b of s.log.chat) {
    assert.deepEqual(b.tools.map((t) => t.function.name), ['look_up', 'read_calendar', 'remember', 'start_errand', 'wait'], 'every request carries the five tools');
    assert.equal(b.purpose, 'probe', 'logged as a probe call');
    assert.equal(b.messages[0].role, 'system'); assert.ok(b.messages[0].content.includes('2026-03-04'), "the system paragraph has the fixed clock's date, not today's");
  }
  for (const v of Object.values(r.metrics)) assert.ok(typeof v === 'number' || typeof v === 'boolean', 'metrics are numbers or booleans only');
});

test('v6.8.8.7 s2: runPcc asks the account for all 30 calls first; a refusal sends nothing and names why', async () => {
  const ok = stub(); await runPcc(base({ fetchImpl: ok.fetchImpl }));
  assert.deepEqual(ok.log.plan, [{ purpose: 'probe', planned: 30, route: 'pcc' }], 'one plan question for the whole run, before any call');
  const no = stub({ plan: () => ({ allowed: false, why: 'check-budget', line: 'The checks have used their share.' }) });
  const r = await runPcc(base({ fetchImpl: no.fetchImpl }));
  assert.deepEqual([r.status, r.code], ['not-run', 'ALLOWANCE_CHECK_BUDGET']); assert.equal(no.log.chat.length, 0, 'no private-cloud request');
});

test('runPcc: every call failing with Apple\'s rate limit stops after three and is not run PCC_RATE_LIMITED', async () => {
  const s = stub({ chat: () => [{ type: 'error', code: 'upstream', receipt: { error: { apple: 'rate_limited' } } }] });
  const r = await runPcc(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'not-run', 'a limit is not a failure of the candidate');
  assert.equal(r.code, 'PCC_RATE_LIMITED', "Apple's own code");
  assert.equal(s.log.chat.length, 3, 'asked exactly three times, not 30');
  assert.equal(r.metrics.asked, 3); assert.equal(r.metrics.pccFailed, 3);
});

test('runPcc: a call that answers after two failures keeps the run going', async () => {
  let n = 0; const s = stub({ chat: () => (++n <= 2 ? [{ type: 'error', code: 'upstream' }] : [{ type: 'text', text: 'ok' }, { type: 'done' }]) });
  const r = await runPcc(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'pass', 'the stop is for three failures in a row before any answer only');
  assert.equal(s.log.chat.length, 30); assert.equal(r.metrics.pccFailed, 2);
});

test('runPcc: not ready, not running and not a Mac are not run, with no call', async () => {
  const s = stub({ status: { state: 'limit-reached' } });
  const r = await runPcc(base({ fetchImpl: s.fetchImpl }));
  assert.deepEqual([r.status, r.code], ['not-run', 'PCC_LIMIT_REACHED'], 'the status is the code');
  assert.equal(s.log.chat.length, 0, 'no chat request when the cloud is not ready');
  const down = await runPcc(base({ fetchImpl: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); } }));
  assert.deepEqual([down.status, down.code], ['not-run', 'LOCAI_NOT_RUNNING'], 'no launcher');
  const linux = await runPcc(base({ platform: 'linux', fetchImpl: s.fetchImpl }));
  assert.deepEqual([linux.status, linux.code], ['not-run', 'PLATFORM'], 'not a Mac');
});

/* ── runQwen ──────────────────────────────────────────────────────────────────────────────────────────────── */
test('runQwen: never loads Qwen; the two codes', async () => {
  for (const [local, code] of [[{ state: 'stopped' }, 'QWEN_NOT_LOADED'], [{}, 'QWEN_NOT_LOADED'], [{ state: 'loading', pid: 4 }, 'QWEN_NOT_LOADED'], [{ state: 'ready', pid: 4321 }, 'QWEN_TAKES_NO_TOOLS']]) {
    stub.local = local; const s = stub();
    const r = await runQwen(base({ fetchImpl: s.fetchImpl }));
    assert.deepEqual([r.status, r.code], ['not-run', code], `${JSON.stringify(local)}`);
    assert.deepEqual(s.log.urls, ['/tai/local/status'], 'only the status was read: no load, no chat, no tool call');
  }
  stub.local = undefined;
  const down = await runQwen(base({ fetchImpl: async () => { throw Object.assign(new TypeError('x'), { cause: { code: 'ECONNREFUSED' } }); } }));
  assert.equal(down.code, 'LOCAI_NOT_RUNNING');
});

/* ── runToday ─────────────────────────────────────────────────────────────────────────────────────────────── */
test("runToday: the decision and facts by sentence; the calendar sentence is right by LocAI's rule with no model call", async () => {
  const look = new Set(script.filter((t) => t.act === 'look_up').map((t) => t.text));
  const s = stub({ decide: (b) => {
    const said = sentenceOf(b);
    if (b.args.schema.name === 'TaiTurnFacts') return { request: said === 'Hold on a second.' ? 'hold' : 'none' };
    return { intent: 'chat', needs_fresh_information: look.has(said) };
  } });
  const r = await runToday(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED');
  assert.equal(r.metrics.todayCases, 30);
  assert.equal(r.metrics.todayRight, 26, 'all but the two remember and two errand cases: the live reading never starts either');
  const idx = (id) => script.findIndex((t) => t.id === id);
  assert.equal(r.metrics.todayMissMask, ((1 << idx('c1')) | (1 << idx('k1')) | (1 << idx('l1')) | (1 << idx('n1'))) >>> 0, 'the missed are c1 and l1 (remember), k1 and n1 (errand) only; the calendar sentence is not among them');
  assert.equal(s.log.decide.some((b) => sentenceOf(b) === "What's on my calendar today?"), false, 'the calendar sentence made no model call');
  assert.equal(s.log.decide.length, 58, 'two on-device decisions for each of the other 29 sentences');
  assert.equal(r.metrics.todayCalls, 58, 'the calls counted match the calls made');
  assert.equal(s.log.chat.length, 0, 'no private-cloud call');
  for (const v of Object.values(r.metrics)) assert.ok(typeof v === 'number' || typeof v === 'boolean', 'numbers or booleans only');
});

test('runToday: failed decisions are counted as misses; Apple unavailable is not run', async () => {
  const bad = stub(); const orig = bad.fetchImpl;
  const failing = async (url, init) => (String(url).endsWith('/tai/native/invoke') && JSON.parse(init.body).op === 'decide' ? ndjson([{ t: 'error', code: 'model-failed' }]) : orig(url, init));
  const r = await runToday(base({ fetchImpl: failing }));
  assert.equal(r.metrics.todayRight, 1, 'only the calendar sentence is right, by the rule');
  assert.equal(r.metrics.todayFailed, 29, 'every sentence that needed the model failed');
  assert.equal(r.metrics.todayMedianMs, 0, 'the only answered row is the rule\'s, which took no time');
  const off = await runToday(base({ fetchImpl: stub({ apple: 'unavailable' }).fetchImpl }));
  assert.deepEqual([off.status, off.code], ['not-run', 'AFM_UNAVAILABLE']);
});

test('F2 (v6.8.8.7 s5): the stand-in launcher refuses what LocAI Senses refuses, and the readers\' own schemas are all ones it takes', async () => {
  const s = stub(), ask = (schema) => s.fetchImpl('http://127.0.0.1:8890/tai/native/invoke', { body: JSON.stringify({ op: 'decide', args: { prompt: 'x', schema } }) }).then((r) => r.text());
  assert.match(await ask({ name: 'T', fields: [{ name: 'minutes', kind: 'number' }] }), /"code":"invalid"/, 'a number field is invalid');
  assert.match(await ask({ name: 'T', fields: [{ name: 'a', kind: 'enum', choices: [] }] }), /"code":"invalid"/, 'an enum with no choices is invalid');
  assert.match(await ask({ name: 'T', fields: [{ name: 'a', kind: 'string' }] }), /"t":"result"/, 'a string field is taken');
  const run = stub(); await runToday(base({ fetchImpl: run.fetchImpl }));
  assert.ok(run.log.decide.length > 0 && run.log.decide.every((b) => decideSchemaProblem(b.args.schema) === null), 'every decide the readers send is one Senses takes');
});
