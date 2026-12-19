// v6.8.8.9 s9 Gate 0 (0.11) — the stage `close-9` (scripts/probe/probes/close9-*.mjs, close9-lib.mjs): one command that measures everything still unknown.
// Linux, no Mac, no model, no network: a stand-in launcher (the real launcher client over an injected fetch), the REAL bundle of the live turn's builder
// (src/utils/tai/turn/liveRequest.ts), made-up records in a temp folder, and the system python3 for the documents part (NOT RUN, printed, when python-docx is
// missing). Proves: the stage and its seven steps are in the probe list with their modules; every part's receipt shape (the pure readers and each step run
// on the stand-in) is at most 64 numbers per step, named by the receipt's rule, numbers only; a receipt built from them and its comment hold nothing the
// privacy check finds; the kit's own self-check passes; SAY_CASES' argument checks accept a right call and refuse a wrong one; the documents step finds a
// header, a footer and a text box and edits the header.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildReceipt, privacyFindings, receiptShapeProblems, renderComment, sanitizeResult } from './receipt.mjs';
import { loadProbeList, probeListProblems, KIT_ROOT } from './kit.mjs';
import { run as runSelfCheck } from './probes/self-check.mjs';
import * as lib from './probes/close9-lib.mjs';

const { list } = loadProbeList(KIT_ROOT);
const STEPS = ['close9-records', 'close9-loads', 'close9-conversations', 'close9-says', 'close9-her-words', 'close9-read', 'close9-documents'];
const RUN_OF = { 'close9-records': lib.runRecords, 'close9-loads': lib.runLoads, 'close9-conversations': lib.runConversations, 'close9-says': lib.runSays, 'close9-her-words': lib.runHerWords, 'close9-read': lib.runRead, 'close9-documents': lib.runDocuments };
const METRIC = /^[a-z][a-zA-Z0-9_]{0,47}$/;
const NOW = Date.UTC(2026, 11, 19, 12, 0, 0);
const quiet = { write() {} };

/** The receipt's rules, applied to what a step returned (before the receipt's own cut): at most 64 numbers, named by the rule, numeric or boolean; strings only in `detail`. */
function shapeProblems(id, r) {
  const p = [], m = r.metrics ?? {};
  if (Object.keys(m).length > 64) p.push(`${id}: ${Object.keys(m).length} metrics (the receipt keeps 64 and silently drops the rest)`);
  for (const [k, v] of Object.entries(m)) { if (!METRIC.test(k)) p.push(`${id}: metric name ${k}`); if (!(typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)))) p.push(`${id}: ${k} is not a number: ${JSON.stringify(v)}`); }
  const kept = sanitizeResult(id, r);
  for (const k of Object.keys(m)) if (!(k in kept.metrics)) p.push(`${id}: ${k} does not survive the receipt's sanitizer`);
  return p;
}

test('the stage close-9 is in the probe list with its seven steps, each a module with a run that is its part\'s', async () => {
  assert.deepEqual(probeListProblems(list), []);
  assert.deepEqual(list.stages['close-9'], ['kit-self-check', 'locai-launcher', ...STEPS], 'the stage: the kit\'s two, then the seven parts, in order');
  for (const id of STEPS) {
    const d = list.probes[id]; assert.ok(d, `${id} is in the list`); assert.equal(d.kind, 'module'); assert.equal(d.withCalls, false, `${id}: no private-cloud call`);
    assert.ok(existsSync(join(KIT_ROOT, d.module)), `${id}: ${d.module} exists`);
    const mod = await import(`./probes/${d.module.split('/').pop()}`); assert.equal(mod.run, RUN_OF[id], `${id}: its module's run is the library's part`);
    assert.ok(d.title.includes('0 private-cloud calls') || d.title.includes('nothing leaves this Mac') || d.title.includes('no model'), `${id}: its title says what it spends`);
  }
  assert.equal(list.probes['close9-documents'].platform, 'darwin'); assert.equal(list.probes['close9-records'].platform, 'any');
  for (const id of ['close9-records', 'close9-loads', 'close9-says', 'close9-documents']) assert.equal(list.probes[id].detailOnPass, true, `${id}: its detail is kept on a pass (the addendum is written from it)`);
});

test('the kit\'s own self-check passes', async () => {
  const r = await runSelfCheck({ root: KIT_ROOT, platform: process.platform, identity: { commit: 'a'.repeat(40), tree: 'b'.repeat(40), dirty: false } }); assert.equal(r.status, 'pass', JSON.stringify(r));
});

test('realtimeWhy names the first reason a realtime turn did not become an example, from its record and never its words', () => {
  const heard = { outcome: { delivery: 'heard' }, text: { prompt: 'made-up ask', response: 'made-up reply' } };
  assert.equal(lib.realtimeWhy({ ...heard, replay: true }, false), 'replay'); assert.equal(lib.realtimeWhy({ ...heard, outcome: { delivery: 'cancelled' } }, false), 'not-heard');
  assert.equal(lib.realtimeWhy({ ...heard, text: { prompt: ' ', response: 'x' } }, false), 'no-text'); assert.equal(lib.realtimeWhy({ ...heard, restricted: ['mail'] }, false), 'restricted');
  assert.equal(lib.realtimeWhy(heard, true), 'none'); assert.equal(lib.realtimeWhy(heard, false), 'no-example');
  assert.deepEqual(Object.keys(lib.REALTIME_WHY), ['none', 'not-heard', 'no-text', 'restricted', 'replay', 'no-example']);
});

test('recordsMetrics on made-up records: who started each pass, each student\'s examples, the realtime turns, the load record; numbers only and at most 64', () => {
  const DAY = 86_400_000, at = NOW - 3_600_000;
  // the journal is in the order it was written: oldest first, so p1 below is the newest pass
  const by = { p1: 'you', p2: 'schedule', p3: 'you-heavy', p4: undefined, p5: 'you', p6: 'you', p7: 'you' };
  const journal = [...[7, 6, 5, 4, 3, 2, 1].map((n) => ({ type: 'plan', passId: `p${n}`, at: NOW - n * DAY / 4, by: by[`p${n}`] })),
    { type: 'resumed', passId: 'p1', at, by: 'you' }, { type: 'resumed', passId: 'p1', at, by: 'schedule' },
    { type: 'teacher-sum', passId: 'p1', at, student: 'local', free: 3, candidates: 1, diffs: { route: 2, words: 1 } }, { type: 'teacher-sum', passId: 'p1', at, free: 5, candidates: 2, diffs: {} }, { type: 'teacher-sum', passId: 'old', at: NOW - 3 * DAY, student: 'local', free: 99 }];
  const history = { passes: [{ passId: 'p1' }, { passId: 'p2' }] };
  const teacher = [{ student: 'local', by: 'realtime', askedTurnId: 't1', at }, { student: 'pcc', by: 'paid' }, { student: 'local', favorite: true }, { student: 'pcc', by: 'pcc' }];
  const rt = (id, o = {}) => ({ turnId: id, mode: 'xai-realtime', at, outcome: { delivery: 'heard' }, text: { prompt: 'made-up ask', response: 'made-up reply' }, ...o });
  const turns = [rt('t1'), rt('t2', { outcome: { delivery: 'cancelled' } }), rt('t3', { restricted: ['mail'] }), { turnId: 'x', mode: 'qwen-local', at }];
  const loads = [{ kind: 'load', model: 'm', features: { prefixCache: { on: true } } }, { kind: 'off', model: 'm', feature: 'prefixCache', why: 'a made-up worker reason' }, { kind: 'kept-check', boundaryTokens: 3500, cachedTokens: 0 }];
  const { metrics, detail } = lib.recordsMetrics({ report: { speechConfidence: { compiled: true } }, journal, history, teacher, turns, loads, now: NOW });
  assert.deepEqual(shapeProblems('close9-records', { metrics, detail }), []);
  assert.equal(metrics.speechConfidenceCompiled, 1); assert.equal(metrics.passesRead, 6, 'the last six plans (p7, the oldest, is left out)');
  assert.deepEqual([metrics.pass1By, metrics.pass1Row, metrics.pass1ResumedByYou], [lib.STARTER_CODE.you, 1, 1], 'the newest pass: started by you, has a row, resumed once by you (the schedule\'s resume is not counted)');
  assert.deepEqual([metrics.pass2By, metrics.pass2Row, metrics.pass3By, metrics.pass3Row, metrics.pass4By], [lib.STARTER_CODE.schedule, 1, lib.STARTER_CODE['you-heavy'], 0, -1], 'a pass with no row in the list says so, and one planned before `by` was recorded is -1');
  assert.deepEqual([metrics.localAskedNight, metrics.localCandidates, metrics.localDiffs, metrics.pccAskedNight], [3, 1, 3, 5], 'a student\'s asks in the last 24 hours, not the three-day-old row');
  assert.deepEqual([metrics.rtTurns, metrics.rtHeard, metrics.rtBothText, metrics.rtRestricted, metrics.rtFirstWhy], [3, 2, 3, 1, lib.REALTIME_WHY['not-heard']]);
  assert.deepEqual([metrics.loads, metrics.loadsCacheOn, metrics.offRows, metrics.keptRows, metrics.lastKeptBoundary, metrics.lastKeptCached], [1, 1, 1, 1, 3500, 0]);
  assert.ok(detail.off1.includes('a made-up worker reason') && detail.localDiffsByCategory.includes('route 2'), JSON.stringify(detail));
  assert.deepEqual(lib.recordsMetrics({ report: null, journal: [], history: null, teacher: [], turns: [], loads: [], now: NOW }).metrics.speechConfidenceCompiled, -1, 'no build record: -1, not off');
});

test('loadNumbers, framesOf, textKind and judge read the worker\'s own frames; SAY_CASES\' argument checks accept a right call and refuse a wrong one', () => {
  const st = { body: { health: { features: { prefixCache: { enabled: false, probeCachedTokens: 12, keptCheck: { boundaryTokens: 3500, cachedTokens: 0 } }, prefillAbort: { enabled: true }, tools: { enabled: true } } } } };
  const n = lib.loadNumbers('g1', st, { availableMb: 9000.4 }, { availableMb: 7000 });
  assert.deepEqual(n, { g1Cache: 0, g1Features: 6, g1ProbeReused: 12, g1KeptBoundary: 3500, g1KeptCached: 0, g1MemBeforeMb: 9000, g1MemAfterMb: 7000 }, 'cache on 1, off 0, not reported -1; features as bits (prefill 2 + tools 4)');
  assert.deepEqual(shapeProblems('x', { metrics: n }), []);
  const text = [{ type: 'started' }, { type: 'context', pinnedStart: { shared: 3000, firstDiffAt: 3001 } }, { type: 'tool', name: 'remember', arguments: '{"note":"Peregrine"}' }, { type: 'text', text: 'Noted.' }, { type: 'metrics', cachedPromptTokens: 2900, outputTokens: 9 }, { type: 'completed', metrics: { firstVisibleTextMs: 410 } }, 'not json'].map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n');
  const fr = lib.framesOf(text);
  assert.deepEqual([fr.tools.map((t) => t.name), fr.text, fr.firstMs, fr.context.pinnedStart.shared, fr.metrics.cachedPromptTokens, fr.error], [['remember'], 'Noted.', 410, 3000, 2900, null]);
  assert.equal(lib.framesOf(JSON.stringify({ type: 'error', code: 'worker-failed' })).error, 'worker-failed');
  const kind = (t, extra = {}) => lib.textKind({ text: t, tools: [], metrics: extra });
  assert.equal(kind(''), 'empty'); assert.equal(kind('half a sentence', { finishReason: 'length' }), 'cut'); assert.equal(kind('<tool_call>{"name":"x"}</tool_call>'), 'markup'); assert.equal(kind('{"name": "remember"}'), 'markup');
  assert.equal(kind('thought: she is asking'), 'thought'); assert.equal(kind('Fine.', { rawMarks: { beforeText: true, seen: { '<|channel>': 1 } } }), 'thought', 'a special token before her text'); assert.equal(kind('Fine.', { rawMarks: { beforeText: true, seen: { '<end_of_turn>': 1 } } }), 'clean', 'an ending mark is not thought'); assert.equal(kind('Fine.'), 'clean');
  assert.equal(lib.SAY_CASES.length, 15); assert.equal(new Set(lib.SAY_CASES.map((c) => c.id)).size, 15, 'ids are unique');
  const right = {
    remember1: ['remember', { note: 'cousin Peregrine' }], remember2: ['remember', { note: 'locker code 4417' }], lookup1: ['look_up', { query: 'x' }], lookup2: ['look_up', { query: 'x' }], hold: ['wait', {}],
    sum1: ['calculate', { expression: '17 * 23' }], sum2: ['calculate', { expression: '48 + 129' }], sum3: ['calculate', { expression: '15 percent of 80' }], errand: ['start_errand', { goal: 'x' }], lookupLong: ['look_up', { query: 'x' }],
    header: ['document', { kind: 'edit', changes: [{ part: 1, text: 'April 9' }] }], pause: ['control_media', { action: 'pause' }], resume: ['control_media', { action: 'play' }], resumeLine: ['on_this_mac', { act: 'resume' }], type: ['type_in_app', { text: 'milk and eggs', app: 'Notes' }],
  };
  const wrong = { remember1: { note: 'something else' }, remember2: { note: '4418' }, sum1: { expression: '17 + 23' }, sum2: { expression: '48 + 128' }, sum3: { expression: '15 percent of 90' }, header: { kind: 'edit', changes: [{ part: 3, text: 'April 9' }] }, pause: { action: 'play' }, resume: { action: 'pause' }, type: { text: 'milk and eggs', app: 'Music' } };
  for (const c of lib.SAY_CASES) {
    const [name, args] = right[c.id], frames = { text: '', tools: [{ name, arguments: JSON.stringify(args) }], metrics: {} }, j = lib.judge(c, frames);
    assert.equal(j.right, true, `${c.id}: a right call is judged right (${JSON.stringify(j)})`); assert.equal(j.both, true, `${c.id}: with no text, a call alone is both`);
    assert.equal(lib.judge(c, { text: 'Sure.', tools: [], metrics: {} }).right, false, `${c.id}: no call is not right`);
    assert.equal(lib.judge(c, { text: '', tools: [{ name: 'some_other_tool', arguments: '{}' }], metrics: {} }).right, false, `${c.id}: another tool is not right`);
    if (wrong[c.id]) assert.equal(lib.judge(c, { text: '', tools: [{ name, arguments: JSON.stringify(wrong[c.id]) }], metrics: {} }).right, false, `${c.id}: the right tool with a wrong argument is not right`);
  }
  assert.equal(lib.judge(lib.SAY_CASES[0], { text: '<tool_call>x</tool_call>', tools: [{ name: 'remember', arguments: '{"note":"Peregrine"}' }], metrics: {} }).both, false, 'a right call with tool markup as text is right but not both');
  assert.equal(lib.judge(lib.SAY_CASES[0], { text: '', tools: [{ name: 'remember', arguments: 'not json' }], metrics: {} }).right, false, 'unreadable arguments are not right');
});

/* ── the steps run on a stand-in launcher ── */
function standIn({ onGenerate } = {}) {
  const state = { state: 'stopped', profile: null }, log = [];
  const body = (b) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''), req = init.body ? JSON.parse(init.body) : null; log.push(`${init.method ?? 'GET'} ${path.split('?')[0]}`);
    if (path === '/tai/local/status') return body({ state: state.state, configured: { profile: state.profile, profileKnown: true, pythonExists: true, modelExists: true }, health: state.state === 'ready' ? { features: { prefixCache: { enabled: true, probeCachedTokens: 20, keptCheck: { boundaryTokens: 3500, cachedTokens: 3400 } }, prefillAbort: { enabled: true }, tools: { enabled: true }, audio: { enabled: state.profile === 'gemma4-e4b' } }, prefixCacheMemory: { residentGb: 0.4, peakGb: 0.6, maxGb: 1 } } : {} });
    if (path === '/tai/local/launch') { state.state = 'ready'; state.profile = req.profile; return body({ ok: true }); }
    if (path === '/tai/local/stop') { state.state = 'stopped'; state.profile = null; return body({ ok: true }); }
    if (path === '/tai/local/prime') return body({ ok: true, remembered: false, ms: 5 });
    if (path === '/tai/local/generate') {
      const frames = onGenerate ? onGenerate(req, state) : [{ type: 'text', text: 'Fine.' }];
      return new Response([{ type: 'started' }, { type: 'context', pinnedStart: { shared: 3000, firstDiffAt: 3200 } }, ...frames, { type: 'metrics', cachedPromptTokens: 2900, outputTokens: 7, promptProcessingMs: 80, rawMarks: { seen: { '<turn|>': 1 } } }, { type: 'completed', metrics: { firstVisibleTextMs: 300 } }].map((f) => JSON.stringify(f)).join('\n') + '\n', { status: 200 });
    }
    if (path.startsWith('/tai/sleep/history')) return body({ passes: [{ passId: 'p1' }] });
    if (path.startsWith('/tai/telemetry/turns')) return body({ turns: [{ turnId: 't1', mode: 'xai-realtime', at: NOW - 1000, outcome: { delivery: 'heard' }, text: { prompt: 'made-up ask', response: 'made-up reply' } }] });
    if (path.startsWith('/tai/insights/health')) return body({ availableMemBytes: 8e9, freeMemBytes: 1e9, memoryPressure: 'normal' });
    return new Response('{}', { status: 404 });
  };
  return { fetchImpl, state, log };
}
let liveBundle = null;
const ctxOf = (o = {}) => ({ platform: 'linux', twin: true, root: KIT_ROOT, out: quiet, now: () => NOW, sleep: async () => {}, event: () => {}, ...o });
const results = {};

test('close9-records on made-up files in a temp checkout: numbers only, at most 64', async () => {
  const root = mkdtempSync(join(tmpdir(), 'locai-close9-')); const tai = join(root, '.locai', 'tai');
  try {
    mkdirSync(join(root, '.locai', 'native'), { recursive: true }); mkdirSync(join(tai, 'sleep'), { recursive: true });
    writeFileSync(join(root, '.locai', 'native', 'report.json'), JSON.stringify({ speechConfidence: { compiled: true } }));
    writeFileSync(join(tai, 'sleep', 'journal.jsonl'), [{ type: 'plan', passId: 'p1', at: NOW - 1000, by: 'you' }, { type: 'resumed', passId: 'p1', at: NOW, by: 'you' }].map((r) => JSON.stringify(r)).join('\n') + '\n not json\n');
    writeFileSync(join(tai, 'sleep', 'teacher.jsonl'), JSON.stringify({ student: 'local', by: 'realtime', askedTurnId: 't1', at: NOW }) + '\n');
    writeFileSync(join(tai, 'local-loads.jsonl'), JSON.stringify({ kind: 'load', model: 'gemma4-e4b', features: { prefixCache: { on: false } } }) + '\n');
    const s = standIn(); const r = await lib.runRecords(ctxOf({ root, fetchImpl: s.fetchImpl }));
    assert.deepEqual([r.status, r.code], ['pass', 'READ']); assert.deepEqual(shapeProblems('close9-records', r), []);
    assert.deepEqual([r.metrics.passesRead, r.metrics.pass1By, r.metrics.pass1Row, r.metrics.rtTurns, r.metrics.loads, r.metrics.loadsCacheOn], [1, lib.STARTER_CODE.you, 1, 1, 1, 0]); results['close9-records'] = r;
    const down = await lib.runRecords(ctxOf({ root, fetchImpl: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); } })); assert.deepEqual([down.status, down.code], ['not-run', 'LOCAI_NOT_RUNNING']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the loads, conversations, says and her-words parts run on the stand-in launcher and each leaves the launcher as it found it', async () => {
  liveBundle = await lib.liveCode(KIT_ROOT);
  const generates = [];
  const right = (req) => { const said = String(req.messages.at(-1).content); const c = lib.SAY_CASES.find((x) => said.endsWith(x.text)); generates.push(said); return c ? [{ type: 'text', text: 'Fine.' }] : [{ type: 'text', text: 'Fine.' }]; };
  for (const [id, part, startState] of [['close9-loads', lib.runLoads, { ready: false }], ['close9-conversations', lib.runConversations, { ready: true, profile: 'qwen3.5-4b' }], ['close9-says', lib.runSays, { ready: false }], ['close9-her-words', lib.runHerWords, { ready: false }]]) {
    const s = standIn({ onGenerate: right }); if (startState.ready) { s.state.state = 'ready'; s.state.profile = startState.profile; }
    const r = await part(ctxOf({ fetchImpl: s.fetchImpl, live: liveBundle }));
    assert.equal(r.status, 'pass', `${id}: ${JSON.stringify(r)}`);
    assert.deepEqual([s.state.state, s.state.profile], [startState.ready ? 'ready' : 'stopped', startState.ready ? startState.profile : null], `${id}: the launcher is left as it was found`);
    results[id] = r;
  }
  assert.ok(generates.length > 100, 'the says part asked fifteen cases twice at four settings: ' + generates.length);
  const says = results['close9-says'].metrics; assert.deepEqual([says.g03Asked, says.g06Asked, says.q03Asked, says.q06Asked], [30, 30, 30, 30]);
  assert.equal(says.g03Clean + says.g03Thought + says.g03Markup + says.g03Cut + says.g03Empty, 30, 'every ask has one kind of text'); assert.equal(says.g03RightTool, 0, 'no call made, none right');
  const loads = results['close9-loads'].metrics; assert.ok(['g1', 'g2', 'g3', 'q1'].every((p) => `${p}Cache` in loads), 'Gemma\'s three loads and Qwen\'s one'); assert.equal(loads.g3InstantReused, 2900);
  assert.equal(results['close9-her-words'].metrics.boundMs, liveBundle.HER_WORDS_BOUND_MS);
  const none = await lib.runLoads(ctxOf({ fetchImpl: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); }, live: liveBundle })); assert.deepEqual([none.status, none.code], ['not-run', 'LOCAI_NOT_RUNNING']);
  assert.deepEqual((await lib.runSays({ ...ctxOf({ live: liveBundle }), twin: false, platform: 'linux' })).code, 'PLATFORM', 'not a Mac and no stand-in: not run');
});

for (const id of ['close9-loads', 'close9-conversations', 'close9-says', 'close9-her-words']) {
  test(`${id}: its numbers are at most 64, named by the receipt's rule, and every one survives the receipt`, () => {
    assert.ok(results[id], `${id} ran on the stand-in`);
    assert.deepEqual(shapeProblems(id, results[id]), [], `${id}: the receipt shape`);
  });
}

test('the read part\'s four answers to her question are skipped by the live turn, and the six one-word commands are not', async () => {
  liveBundle ??= await lib.liveCode(KIT_ROOT);
  const answers = lib.READ_CASES.filter((c) => c.after), words = lib.READ_CASES.filter((c) => !c.after);
  assert.deepEqual([answers.length, words.length], [4, 6]); assert.ok(words.every((c) => /^[A-Z][a-z]+\.$/.test(c.text)), 'one-word commands');
  const after = (c) => [{ role: 'assistant', id: 'a', generatedText: c.after, heardText: c.after }, { role: 'user', id: 'u' }];
  assert.equal(answers.filter((c) => liveBundle.answersHerQuestion(after(c), 'u')).length, 4, 'each of the four follows a question');
  assert.equal(liveBundle.answersHerQuestion([{ role: 'assistant', id: 'a', generatedText: 'Playing it.' }], 'u'), false);
  const r = await lib.runRead(ctxOf({ live: liveBundle, platform: 'linux', fetchImpl: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); } }));
  assert.deepEqual([r.status, r.code], ['not-run', 'LOCAI_NOT_RUNNING'], 'with LocAI not running the read says so');
  results['close9-read'] = { status: 'pass', code: 'MEASURED', metrics: { r1Yes: 5, r1Named: 5, r1YesMask: 31, r1MsMed: 700, r2Yes: 5, r2Named: 5, r2YesMask: 31, r2MsMed: 650, r3Yes: 5, r3Named: 5, r3YesMask: 31, r3MsMed: 640, answersSkipped: 4 } };
  assert.deepEqual(shapeProblems('close9-read', results['close9-read']), []);
});

const python3 = (() => { const r = spawnSync('python3', ['-I', '-c', 'import docx, sys; print(sys.executable)'], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; })();
if (!python3) console.log('NOT RUN: python3 with python-docx is not on this machine; close9-documents is proved where it is.');
test('close9-documents with the system python: a header, a footer and a text box are found and the header is edited', { skip: python3 ? false : 'python-docx not installed (NOT RUN, not a pass)' }, async () => {
  const r = await lib.runDocuments(ctxOf({ docsPython: python3 }));
  assert.deepEqual(shapeProblems('close9-documents', r), []);
  assert.equal(r.status, 'pass', JSON.stringify(r)); assert.equal(r.code, 'MEASURED');
  assert.deepEqual([r.metrics.header, r.metrics.footer, r.metrics.box, r.metrics.headerEdited], [1, 1, 1, 1], 'the header, the footer and the text box are parts, and the header edit reads back: ' + JSON.stringify(r));
  assert.ok(r.metrics.parts >= 5);
  for (const k of ['pdfIn', 'docxOut', 'pdfOut']) assert.ok([-1, 0, 1].includes(r.metrics[k]), `${k} is -1 (not measured), 0 or 1 (a PDF needs the Mac's own libraries; the step does not fail on it)`);
  results['close9-documents'] = r;
  const none = await lib.runDocuments(ctxOf({ docsPython: join(tmpdir(), 'no-such-python') })); assert.deepEqual([none.status, none.code], ['not-run', 'DOCS_NOT_INSTALLED']);
});

test('a receipt built from every part\'s result and its comment hold nothing the privacy check finds; each row keeps all its numbers', async () => {
  for (const id of STEPS) results[id] ??= { status: 'not-run', code: 'NO_STAND_IN', metrics: {} };
  const rows = [{ id: 'kit-self-check', status: 'pass', code: 'OK', durationMs: 5 }, ...STEPS.map((id) => ({ id, ...results[id], durationMs: 100 }))];
  const receipt = buildReceipt({ identity: { commit: 'a'.repeat(40), tree: 'b'.repeat(40), dirty: false }, stage: 'close-9', probeListSha256: 'c'.repeat(64), mac: { platform: 'darwin', macos: '26.1', build: '25B78', chip: 'Apple M4 Pro', locaiVersion: '6.8.8.9' }, results: rows, startedAt: '2026-12-19T12:00:00.000Z', finishedAt: '2026-12-19T12:20:00.000Z', detailFor: (id) => (list.probes[id]?.detailOnPass ? 'always' : false), run: { asked: STEPS, only: false, withCalls: false } });
  assert.deepEqual(receiptShapeProblems(receipt), []);
  const comment = renderComment(receipt, { titles: Object.fromEntries(STEPS.map((id) => [id, list.probes[id].title])) });
  assert.deepEqual(privacyFindings(comment), [], 'the comment holds nothing personal');
  for (const id of STEPS) { const kept = receipt.results.find((x) => x.id === id), want = Object.keys(results[id].metrics ?? {}).length; assert.equal(Object.keys(kept.metrics).length, want, `${id}: the receipt kept all ${want} of its numbers (a cut for room drops them)`); }
  assert.ok(comment.includes('steps asked: the whole stage (7)'), 'the receipt names the steps asked for');
});
