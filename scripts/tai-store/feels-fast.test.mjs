// v6.8.7.4 D0 — "Feels fast", the check-up export and the Desk Lab's health readings, in the telemetry store.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTelemetryStore, worstTenth, brainIdOf } from './telemetry.mjs';

const T = Date.UTC(2026, 10, 15, 15, 0, 0), DAY = 86_400_000;
const store = () => createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-feels-')), now: () => T });
const turn = (id, at, answeredBy, o = {}) => ({ turnId: id, sessionId: 's1', mode: 'qwen-apple', at, answeredBy, fingerprintId: null,
  stages: { speechEnd: at, transcriptFinal: at + 1600, turnStart: at + 1650, ...(o.sound != null ? { firstAudioOut: at + o.sound } : {}), ...(o.ack != null ? { ackOut: at + o.ack } : {}), turnEnd: at + 9000, ...(o.stages ?? {}) },
  ...(o.waits ? { waits: o.waits } : {}), route: null, assists: [], apple: null, qwen: o.qwen ?? null,
  outcome: { reaskedWithin30s: false, ownerCorrection: false, ownerRating: null, cancelledByBargeIn: false, delivery: o.delivery ?? 'heard', endedBy: null, ...(o.why ? { unheardReason: o.why } : {}) }, resources: null, text: { prompt: 'p', response: 'r' } });

test('worst tenth is the nearest-rank 90th percentile', () => {
  assert.equal(worstTenth([]), null);
  assert.equal(worstTenth([5]), 5);
  assert.equal(worstTenth([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), 9);
  assert.equal(worstTenth([10, 1, NaN, 3]), 10);
});

test('end of speech to first sound, by who answered: median and worst tenth; an acknowledgment counts as the first sound', () => {
  const tel = store();
  tel.putTurns([
    turn('a1', T - 1000, 'apple', { sound: 2000 }), turn('a2', T - 2000, 'apple', { sound: 4000 }), turn('a3', T - 3000, 'apple', { sound: 3000 }),
    turn('q1', T - 4000, 'qwen', { sound: 11000, ack: 1500 }), turn('q2', T - 5000, 'qwen', { sound: 9000 }),
    turn('n1', T - 6000, 'none', { sound: 100 }),             // LocAI's own sentence: not a reply by a model
    turn('old', T - 9 * DAY, 'apple', { sound: 500 }),        // outside the seven days
  ]);
  const f = tel.feelsFast({ days: 7 });
  assert.equal(f.turns, 5);
  assert.deepEqual(f.toSound.apple, { n: 3, medianMs: 3000, worstTenthMs: 4000 });
  assert.deepEqual(f.toSound.qwen, { n: 2, medianMs: 5250, worstTenthMs: 9000 }, 'the acknowledgment at 1.5 s is that turn\'s first sound');
  assert.equal(f.toSound.all.n, 5);
  assert.equal(f.splits.endOfSpeechToAcknowledgment.n, 1);
});

test('replies never heard are counted with their reasons; a record from before reasons existed says so', () => {
  const tel = store();
  tel.putTurns([
    turn('h', T - 1000, 'apple', { sound: 2000 }),
    turn('i1', T - 2000, 'qwen', { delivery: 'interrupted', why: 'replaced' }), turn('i2', T - 3000, 'qwen', { delivery: 'interrupted', why: 'talked-over' }),
    turn('c1', T - 4000, 'qwen', { delivery: 'cancelled', why: 'desk-event' }), turn('c2', T - 5000, 'qwen', { delivery: 'cancelled' }),
    turn('c3', T - 6000, 'qwen', { delivery: 'cancelled', why: 'made-up-reason' }),
  ]);
  const u = tel.feelsFast({}).unheard;
  assert.deepEqual([u.n, u.interrupted, u.cancelled], [5, 2, 3]);
  assert.equal(Math.round(u.share * 100), 83);
  assert.deepEqual(u.reasons, { replaced: 1, 'talked-over': 1, 'desk-event': 1, 'not-recorded': 2 }, 'an unknown word is never passed through as a reason');
});

test('named waits: per name, and the time before routing leaves out the routing decision and the end-of-speech delay', () => {
  const tel = store();
  const w = (name, ms, phase = 'before-routing') => ({ name, ms, phase });
  tel.putTurns([
    turn('t1', T - 1000, 'qwen', { sound: 8000, waits: [w('end-of-speech-delay', 1600, 'before-reply'), w('memory-recall', 300), w('routing-decision', 900), w('senses', 200, 'after-routing')], qwen: { promptReadMs: 5900, cachedPromptTokens: 0 } }),
    turn('t2', T - 2000, 'qwen', { sound: 6000, waits: [w('memory-recall', 100), w('previous-reply-settle', 4000, 'before-reply'), w('bad name!', 5)], qwen: { promptReadMs: 1500, cachedPromptTokens: 800 } }),
    turn('t3', T - 3000, 'apple', { sound: 2000, waits: [] }),
    turn('t4', T - 4000, 'apple', { sound: 2000 }),   // recorded before waits existed: not counted as "waited 0"
  ]);
  const f = tel.feelsFast({});
  assert.deepEqual(f.waits['memory-recall'], { n: 2, medianMs: 200, worstTenthMs: 300 });
  assert.equal(f.waits['bad name!'], undefined);
  assert.deepEqual(f.beforeRouting, { n: 3, medianMs: 300, worstTenthMs: 4100 });
  assert.deepEqual([f.qwen.turns, f.qwen.turnsReported, f.qwen.turnsWithCache, f.qwen.promptRead.medianMs], [2, 2, 1, 3700]);
});

test('the route answers with numbers only (no prompt or reply text)', async () => {
  const tel = store();
  tel.putTurns([turn('a1', T - 1000, 'apple', { sound: 2000 })]);
  let body = null;
  await tel.handle(new URL('http://127.0.0.1/tai/telemetry/feels-fast?days=7'), { method: 'GET', headers: { host: '127.0.0.1:8890', 'x-locai-client': 'locai-app' } }, (code, b) => { body = { code, b }; }, {});
  assert.equal(body.code, 200);
  assert.equal(body.b.turns, 1);
  assert.doesNotMatch(JSON.stringify(body.b), /"prompt"|"response"|"text"/);
});

test('the turns CSV carries the new stage times, the reason and the waits', () => {
  const tel = store();
  tel.putTurns([turn('i1', T - 2000, 'qwen', { delivery: 'interrupted', why: 'replaced', waits: [{ name: 'memory-recall', ms: 300, phase: 'before-routing' }], stages: { voiceRequest: T + 5 }, qwen: { promptTokens: 924, cachedPromptTokens: 512, promptReadMs: 2100 } })]);
  const [head, row] = tel.exportData('turns', 'csv').trim().split('\n');
  const col = (name) => row.split(',')[head.split(',').indexOf(name)];
  assert.equal(col('outcome.unheardReason'), 'replaced');
  assert.equal(col('qwen.cachedPromptTokens'), '512');
  assert.equal(col('stages.voiceRequest'), String(T + 5));
  assert.equal(col('waits'), 'memory-recall:300');
});

test('v6.8.8.4 B7: the turns CSV carries the routing model\'s own time and the facts call\'s (route.decideMs, route.factsMs); an older record leaves them empty', () => {
  const tel = store(), withRoute = { ...turn('f1', T - 2000, 'apple', { sound: 2000 }), route: { tier: 'apple-model', intent: 'math', routeMs: 90, decideMs: 61, factsMs: 47 } };
  tel.putTurns([withRoute, turn('f0', T - 3000, 'apple', { sound: 2000 })]);
  const [head, ...rows] = tel.exportData('turns', 'csv').trim().split('\n'), cols = head.split(',');
  assert.ok(cols.includes('route.decideMs') && cols.includes('route.factsMs'));
  const by = Object.fromEntries(rows.map((r) => [r.split(',')[0], (n) => r.split(',')[cols.indexOf(n)]]));
  assert.deepEqual([by.f1('route.routeMs'), by.f1('route.decideMs'), by.f1('route.factsMs')], ['90', '61', '47']);
  assert.deepEqual([by.f0('route.decideMs'), by.f0('route.factsMs')], ['', ''], 'a record from before has no time here: empty, never 0');
});

// v6.8.8.9 s9 (B3): `answeredBy` stays the stored value; `whoAnswered` beside it names the brain (brainList.ts brainOfRecord's id).
test('v6.8.8.9 s9 B3: the turns CSV says who answered beside answeredBy: Gemma, the private cloud and the paid model are never Qwen', () => {
  const tel = store(), at = T - 2000;
  tel.putTurns([
    { ...turn('g1', at, 'qwen', { sound: 2000 }), localModel: 'gemma4-e4b', route: { deepBrain: 'qwen' } },
    { ...turn('p1', at - 1, 'qwen', { sound: 2000 }), route: { deepBrain: 'pcc' } },
    { ...turn('c1', at - 2, 'qwen', { sound: 2000 }), route: { deepBrain: 'paid', paidModel: 'made-up-model-1' } },
    { ...turn('q0', at - 3, 'qwen', { sound: 2000, qwen: { ttftMs: 400 } }), route: null },
    { ...turn('a1', at - 4, 'apple', { sound: 2000 }) },
    { ...turn('n1', at - 5, 'none', { sound: 2000 }) },
    { ...turn('x1', at - 6, 'none', { sound: 2000 }), mode: 'xai-realtime' },
  ]);
  const [head, ...rows] = tel.exportData('turns', 'csv').trim().split('\n'), cols = head.split(',');
  assert.equal(cols[cols.indexOf('answeredBy') + 1], 'whoAnswered', 'beside answeredBy');
  const by = Object.fromEntries(rows.map((r) => [r.split(',')[0], (n) => r.split(',')[cols.indexOf(n)]]));
  assert.deepEqual(['g1', 'p1', 'c1', 'q0', 'a1', 'n1', 'x1'].map((id) => by[id]('whoAnswered')), ['local:gemma4-e4b', 'pcc', 'paid:made-up-model-1', 'local:qwen3.5-4b', 'apple', '', 'grok-realtime']);
  assert.equal(by.g1('answeredBy'), 'qwen', 'answeredBy is kept as it is');
  assert.equal(brainIdOf({ answeredBy: 'qwen', route: { deepBrain: 'cloud-pro' } }), 'cloud-pro');
  assert.equal(brainIdOf({ answeredBy: 'qwen', route: { deepBrain: 'paid' } }), 'paid', 'a paid turn with no model');
  assert.equal(brainIdOf({ answeredBy: 'qwen', mode: 'gemini-live-paid' }), 'gemini-live');
  assert.equal(brainIdOf({ answeredBy: 'qwen', mode: 'openai-live' }), 'openai-live');   // v6.8.8.13 s5 (B2, rule 19): GPT Live
  assert.equal(brainIdOf({}), null);
});

test('the check-up export has one line per question with its score and time, and only check-up runs', () => {
  const tel = store();
  tel.putBench({ id: 'r1:web-faithfulness:qwen', kind: 'evaluation', suiteId: 'web-faithfulness', at: T - 1000, runId: 'r1', subject: 'qwen', size: 'quick', engine: 'locai-checker', judge: 'apple-on-device',
    summary: { samples: 2, passed: 1, graded: { good: 1, wrong: 1 } }, timing: { totalMs: 9000 },
    samples: [{ id: 'w01', pass: true, grade: 'good', ms: 2100.4, scores: { faithful: 5 }, timing: { firstMs: 800, judgeMs: 1200 } }, { id: 'w03', pass: false, grade: 'wrong', ms: 1900, scores: {}, judgeMissing: 'rule-failed-not-judged' }] });
  for (let i = 0; i < 600; i++) tel.putBench({ id: `hands-${i}`, kind: 'probe', suiteId: 'hands-workspace', at: T - i, event: 'desk-object', metrics: {} });   // a busy Desk Lab session
  const lines = tel.exportData('checkup', 'csv').trim().split('\n');
  assert.equal(lines.length, 3, 'a flood of Desk Lab rows no longer pushes check-ups out of the export');
  assert.equal(lines[1], 'r1,' + (T - 1000) + ',quick,web-faithfulness,qwen,,locai-checker,apple-on-device,2,1,9000,,w01,true,good,2100,faithful=5,,800,1200,,,,');   // runMetrics, the question's text and the calls cell are empty when none was stored; v6.8.8.10 s2 (0.4, Rule 19): localModel follows subject, empty for a run with none
  assert.match(lines[2], /,w03,false,wrong,1900,,rule-failed-not-judged,{6}$/);
  const json = tel.exportData('checkup', 'json');
  assert.equal(json.rows.length, 1); assert.equal(json.schema, 'locai-tai-checkup-export/1');
});

test('a Desk Lab health reading keeps its analysis rate and processor use; each reading of a run is kept', () => {
  const tel = store();
  tel.putSample({ id: 'desk-lab:run1:1', at: T - 10_000, source: 'desk-lab', refId: 'run1', memoryPressure: 'warning', thermalState: 'fair', analysisPerSecond: 14.6, cpuPercent: 61, ownerText: 'never stored' });
  tel.putSample({ id: 'desk-lab:run1:2', at: T - 5000, source: 'desk-lab', refId: 'run1', memoryPressure: 'normal', thermalState: 'nominal', analysisPerSecond: 5 });
  const s = tel.samples({ since: T - DAY });
  assert.deepEqual(s.map((x) => [x.source, x.refId, x.analysisPerSecond, x.cpuPercent]), [['desk-lab', 'run1', 14.6, 61], ['desk-lab', 'run1', 5, undefined]]);
  assert.equal('ownerText' in s[0], false);
  assert.throws(() => tel.putSample({ id: 'x', source: 'somewhere-else' }), /source/);
});

// v6.8.7.4 D1: each measure Ty and the planner set a target for, read defensively from Gate 1's new fields.
test('the targets\' measures: light by route.path, thinking acknowledgment and answer, follow-ups, looks, finish, routing waits', () => {
  const tel = store();
  const at = (i) => T - 1000 * (i + 1);
  const withRoute = (t, route, extra = {}) => ({ ...t, route, ...extra });
  tel.putTurns([
    withRoute(turn('l1', at(0), 'apple', { sound: 2000 }), { path: 'light' }),
    withRoute(turn('l2', at(1), 'apple', { sound: 4000, waits: [{ name: 'routing-decision', ms: 900, phase: 'before-routing' }] }), { path: 'light', headStart: 'dropped' }),
    withRoute(turn('t1', at(2), 'qwen', { sound: 6000, ack: 1400, qwen: { promptReadMs: 1200 } }), { path: 'slow', headStart: 'adopted', escalationReason: 'apple-refused' }),
    withRoute(turn('f1', at(3), 'qwen', { sound: 3500, qwen: { promptReadMs: 1800 } }), { path: 'slow', preScreen: 'follow-up' }),
    withRoute(turn('k1', at(4), 'qwen', { sound: 9000, ack: 2000, stages: { pictureCaptured: at(4) + 500 } }), { path: 'slow', intent: 'look' }, { finish: { rule: 'complete-request', silenceMs: 350 } }),
    withRoute(turn('o1', at(5), 'apple', { sound: 1000 }), null, { finish: { rule: 'default', silenceMs: 1600 } }),   // before Gate 1: no path, not counted as light
  ]);
  const f = tel.feelsFast({});
  const m = f.targets.measures;
  assert.deepEqual([m.lightFirstSound.n, m.lightFirstSound.medianMs], [2, 3000]);
  assert.deepEqual(m.lightRoutingWaits, { n: 2, waited: 1 });
  assert.deepEqual([m.thinkingAck.medianMs, m.thinkingAnswer.medianMs], [1400, 6000], 'the acknowledgment is a thinking turn\'s first sound; the answer is its own');
  assert.equal(m.followUpFirstSound.medianMs, 3500);
  assert.deepEqual([m.deskAck.medianMs, m.deskAnswer.medianMs, m.deskAck.n], [2000, 9000, 1]);
  assert.deepEqual([m.qwenPromptRead.n, m.finishComplete.completeRequest, m.finishComplete.byDefault, m.finishComplete.medianMs], [2, 1, 1, 1600], 'a complete request closed 1.6 s after the end of speech; the default rule is counted, not timed');
  assert.equal(f.targets.values.lightFirstSoundMs, 3000);
  assert.deepEqual([f.floor.acknowledged, f.floor.headStartAdopted, f.floor.headStartDropped, f.floor.escalated], [2, 1, 1, 1]);
});

test('never heard leaves out replies replaced before any sound, in the count and the total; Gate 1\'s reasons are kept', () => {
  const tel = store();
  tel.putTurns([turn('h', T - 1000, 'apple', { sound: 2000 }), turn('h2', T - 1100, 'apple', { sound: 2000 }),
    turn('s1', T - 2000, 'qwen', { delivery: 'cancelled', why: 'replaced-before-sound' }), turn('s2', T - 2100, 'qwen', { delivery: 'cancelled', why: 'replaced-before-sound' }),
    turn('r1', T - 3000, 'qwen', { delivery: 'interrupted', why: 'late-revision' }), turn('c1', T - 3000, 'apple', { sound: 500, ack: 100, stages: {} })]);
  const u = tel.feelsFast({}).unheard;
  assert.deepEqual([u.n, u.of, u.replacedBeforeSound, u.reasons], [1, 4, 2, { 'late-revision': 1 }]);
  assert.equal(u.share, 0.25);
});

test('replaced-before-sound replies: counted on their own with cost and delay to the eventual answer; the headline leaves them out', () => {
  const tel = store();
  const at = T - 60_000;
  const dropped = turn('d', at, 'qwen', { delivery: 'cancelled', why: 'replaced-before-sound', stages: { turnEnd: at + 1650 + 800 } });
  const next = turn('n', at + 2000, 'qwen', { sound: 3000 });
  tel.putTurns([dropped, next, turn('h', T - 1000, 'apple', { sound: 2000 }), turn('nl', T - 5000, 'qwen', { delivery: 'cancelled', why: 'new-look' })]);
  const u = tel.feelsFast({}).unheard;
  assert.equal(u.replacedBeforeSound, 1, 'the existing count stays a number');
  assert.deepEqual(u.replaced, { count: 1, costMedianMs: 800, costTotalMs: 800, costKnown: 1, delayKnown: 1, delayMedianMs: 2000, delayedOver1s: 1 });
  assert.deepEqual(u.reasons, { 'new-look': 1 }, 'a new look is a recorded reason, counted in the headline');
  assert.equal(u.n, 1);
});

// v6.8.8.3 corrective G2 — Check-up › Skills: "Export this run" (?run=<runId>) and "Export all" (no run).
test('the check-up export keeps one run when asked (?run=), and all of them otherwise', async () => {
  const tel = store();
  const run = (runId, at, sampleId) => tel.putBench({ id: `${runId}:web-faithfulness:qwen`, kind: 'evaluation', suiteId: 'web-faithfulness', at, runId, subject: 'qwen', size: 'quick', engine: 'locai-checker', judge: 'apple-on-device',
    summary: { samples: 1, passed: 1, graded: { good: 1 } }, timing: { totalMs: 1000 }, samples: [{ id: sampleId, pass: true, grade: 'good', ms: 100, scores: {}, timing: {} }] });
  run('r1', T - 2000, 'a01'); run('r2', T - 1000, 'b01');
  const ids = (csv) => csv.trim().split('\n').slice(1).map((l) => l.split(',')[0]);
  assert.deepEqual(ids(tel.exportData('checkup', 'csv')).sort(), ['r1', 'r2'], 'Export all');
  assert.deepEqual(ids(tel.exportData('checkup', 'csv', 'r2')), ['r2'], 'Export this run');
  assert.deepEqual(ids(tel.exportData('checkup', 'csv', 'nope')), [], 'an unknown run is an empty export, never everything');
  const json = tel.exportData('checkup', 'json', 'r1');
  assert.deepEqual(json.rows.map((r) => r.runId), ['r1']); assert.equal(json.runId, 'r1');
  assert.equal(tel.exportData('checkup', 'json').runId, undefined);
  // the route: ?run= filters a check-up export, and is ignored for turns and benchmarks
  const get = async (qs) => { let out = ''; const res = { statusCode: 0, setHeader() {}, end(s) { out = s; } };
    const req = Object.assign(new (await import('node:events')).EventEmitter(), { method: 'GET', headers: { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' } });
    await tel.handle(new URL(`http://127.0.0.1/tai/telemetry/export?${qs}`), req, (c, b) => { out = JSON.stringify(b); }, res); return out; };
  assert.deepEqual(ids(await get('kind=checkup&format=csv&run=r1')), ['r1']);
  assert.deepEqual(ids(await get('kind=checkup&format=csv')).sort(), ['r1', 'r2']);
  assert.equal(ids(await get('kind=turns&format=csv&run=r1')).length, 0, 'turns have no runs; the filter does not apply to them (no turns here)');
});

// v6.8.8.4 A5 — the check-up export carries what each question asked and what came back (Ty, 11-30: pass and fail alone could not say why n1, n2, r4, r5 failed).
// A small RFC 4180 reader, so the test reads rows back the way a spreadsheet would.
const readCsv = (text) => { const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); } return rows; };
test('the check-up export rows carry the question, expected and actual text, CSV-quoted safely, and a skill run\'s own counts', () => {
  const tel = store();
  const tricky = 'Say "hello", then\nanswer in two lines, please';
  tel.putBench({ id: 'r9:memory:qwen', kind: 'evaluation', suiteId: 'memory', at: T - 1000, runId: 'r9', subject: 'qwen', size: 'quick', engine: 'locai-checker', judge: 'apple-on-device',
    summary: { samples: 2, passed: 1, graded: { good: 1 }, metrics: { turnsRead: 12, kept: 3, refused: 1, label: 'ignored text', ratio: 0.5 } }, timing: { totalMs: 1000 },
    samples: [{ id: 'n1', pass: false, grade: 'poor', ms: 100, scores: {}, timing: {}, input: tricky, expected: 'It says, "kept"', actual: 'It refused,\nand said so' },
      { id: 'n2', pass: true, grade: 'good', ms: 90, scores: {}, timing: {}, input: 'x'.repeat(5000), expected: { shape: ['a', 'b'] }, actual: 'plain' },
      { id: 'n3', pass: true, grade: 'good', ms: 80, scores: {}, timing: {} }] });
  const csv = tel.exportData('checkup', 'csv', 'r9'), rows = readCsv(csv), head = rows[0], col = (r, name) => r[head.indexOf(name)];
  for (const c of ['runMetrics', 'input', 'expected', 'actual']) assert.ok(head.includes(c), `the export has a ${c} column`);
  assert.equal(rows.length, 4, 'one row per question under the header, embedded newlines kept inside their cell'); assert.ok(rows.every((r) => r.length === head.length), 'every row has every column: nothing split a cell');
  const [n1, n2, n3] = rows.slice(1);
  assert.deepEqual([col(n1, 'sampleId'), col(n1, 'input'), col(n1, 'expected'), col(n1, 'actual')], ['n1', tricky, 'It says, "kept"', 'It refused,\nand said so'], 'commas, quotes and newlines come back exactly');
  assert.equal(col(n2, 'input').length, 2000, 'text is bounded to 2,000 characters'); assert.equal(col(n2, 'expected'), '{"shape":["a","b"]}', 'a structured value is its JSON, bounded'); assert.equal(col(n2, 'actual'), 'plain');
  assert.deepEqual([col(n3, 'input'), col(n3, 'expected'), col(n3, 'actual')], ['', '', ''], 'a question stored without text exports empty cells');
  for (const r of [n1, n2, n3]) assert.equal(col(r, 'runMetrics'), 'turnsRead=12 kept=3 refused=1 ratio=0.5', 'the run\'s own counts ride on every row, numbers only');
  const json = tel.exportData('checkup', 'json', 'r9');
  assert.equal(json.rows[0].samples[0].input, tricky, 'the JSON export keeps each run whole, text included');
  // a run with no samples and no metrics keeps its one header row, with the new columns empty
  tel.putBench({ id: 'r8:memory:qwen', kind: 'evaluation', suiteId: 'memory', at: T - 500, runId: 'r8', summary: { samples: 0, passed: 0 }, timing: { totalMs: 5 } });
  const bare = readCsv(tel.exportData('checkup', 'csv', 'r8')); assert.deepEqual([bare[1][bare[0].indexOf('runMetrics')], bare[1][bare[0].indexOf('input')]], ['', '']);
});
