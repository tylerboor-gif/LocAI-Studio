// v6.8.8.9 s9 Gate 0 (0.11), mended in s10 (Z4) — the stage `close-9` (scripts/probe/probes/close9-*.mjs, close9-lib.mjs): one command that measures everything still unknown.
// Linux, no Mac, no model, no network: a stand-in launcher (the real launcher client over an injected fetch), the REAL bundle of the live turn's builder
// (src/utils/tai/turn/liveRequest.ts), made-up records in a temp folder, and the system python3 for the documents part (NOT RUN, printed, when python-docx is
// missing). Proves: the stage and its ten steps (four for "what she says", one per setting) are in the probe list with their modules; every part's receipt shape (the pure readers and each step run
// on the stand-in) is at most 64 numbers per step, named by the receipt's rule, numbers only; a receipt built from them and its comment hold nothing the
// privacy check finds; the kit's own self-check passes; SAY_CASES' argument checks accept a right call and refuse a wrong one; the documents step finds a
// header, a footer and a text box and edits the header. s10 (Z4): part A reads each number where it is kept or says why not; thinking is judged by the worker's own
// thought marks, never tool-call tokens; every answer scored is the asked model's with the asked sampling; refused warm reads and failed turns carry their codes.
// The seat hold with the real launcher service is proved in scripts/probe/close-9-seat.test.mjs.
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
import { setSeatHold } from './probes/launcher-client.mjs';
import LOCAL from '../local-models.json' with { type: 'json' };

const { list } = loadProbeList(KIT_ROOT);
const SAYS = ['close9-says', 'close9-says-g06', 'close9-says-q03', 'close9-says-q06'];
const STEPS = ['close9-records', 'close9-loads', 'close9-conversations', ...SAYS, 'close9-her-words', 'close9-read', 'close9-documents'];
const RUN_OF = { 'close9-records': lib.runRecords, 'close9-loads': lib.runLoads, 'close9-conversations': lib.runConversations, 'close9-her-words': lib.runHerWords, 'close9-read': lib.runRead, 'close9-documents': lib.runDocuments };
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

test('the stage close-9 is in the probe list with its ten steps, each a module with a run that is its part\'s; each says-setting is a part of close9-says', async () => {
  assert.deepEqual(probeListProblems(list), []);
  assert.deepEqual(list.stages['close-9'], ['kit-self-check', 'locai-launcher', ...STEPS], 'the stage: the kit\'s two, then the ten parts, in order');
  for (const id of STEPS) {
    const d = list.probes[id]; assert.ok(d, `${id} is in the list`); assert.equal(d.kind, 'module'); assert.equal(d.withCalls, false, `${id}: no private-cloud call`);
    assert.ok(existsSync(join(KIT_ROOT, d.module)), `${id}: ${d.module} exists`);
    const mod = await import(`./probes/${d.module.split('/').pop()}`);
    if (RUN_OF[id]) assert.equal(mod.run, RUN_OF[id], `${id}: its module's run is the library's part`); else assert.equal(typeof mod.run, 'function');
    assert.ok(d.title.includes('0 private-cloud calls') || d.title.includes('nothing leaves this Mac') || d.title.includes('no model'), `${id}: its title says what it spends`);
    assert.match(d.title, /under a minute|about \d+ minutes?/, `${id}: its title says its minutes`);
  }
  assert.deepEqual(lib.SAY_SETTINGS.map((s) => s.step), SAYS, 'one step per setting, in the stage\'s order');
  for (const id of SAYS.slice(1)) assert.equal(list.probes[id].partOf, 'close9-says', `${id}: --only close9-says runs it too`);
  assert.equal(list.probes['close9-documents'].platform, 'darwin'); assert.equal(list.probes['close9-records'].platform, 'any');
  for (const id of ['close9-records', 'close9-loads', 'close9-conversations', ...SAYS, 'close9-her-words', 'close9-documents']) assert.equal(list.probes[id].detailOnPass, true, `${id}: its detail (codes, tools by name) is kept on a pass`);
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

test('recordsMetrics on made-up records: who started each pass (or why it is not recorded), each student\'s examples, the realtime turns from the store, the load record; numbers only and at most 64', () => {
  const DAY = 86_400_000, at = NOW - 3_600_000;
  // the journal is in the order it was written: oldest first, so p1 below is the newest pass
  const by = { p1: 'you', p2: 'schedule', p3: 'you-heavy', p4: undefined, p5: 'you', p6: 'you', p7: 'you' };
  const journal = [...[7, 6, 5, 4, 3, 2, 1].map((n) => ({ type: 'plan', passId: `p${n}`, at: NOW - n * DAY / 4, by: by[`p${n}`], ...(n === 4 ? { launcherSha: 'abcdef1234567890' } : {}) })),
    { type: 'resumed', passId: 'p1', at, by: 'you' }, { type: 'resumed', passId: 'p1', at, by: 'schedule' }, { type: 'resumed', passId: 'p4', at, by: 'you' },
    { type: 'teacher-sum', passId: 'p1', at, student: 'local', free: 3, candidates: 1, diffs: { route: 2, words: 1 } }, { type: 'teacher-sum', passId: 'p1', at, free: 5, candidates: 2, diffs: {} }, { type: 'teacher-sum', passId: 'old', at: NOW - 3 * DAY, student: 'local', free: 99 }];
  const history = { passes: [{ passId: 'p1' }, { passId: 'p2' }] };
  const teacher = [{ student: 'local', by: 'realtime', askedTurnId: 't1', at }, { student: 'local', by: 'realtime', askedTurnId: 'old1', at: NOW - 2 * DAY }, { student: 'pcc', by: 'paid' }, { student: 'local', favorite: true }, { student: 'pcc', by: 'pcc' }];
  const rt = (id, o = {}) => ({ turnId: id, mode: 'xai-realtime', at, outcome: { delivery: 'heard' }, text: { prompt: 'made-up ask', response: 'made-up reply' }, ...o });
  const turns = [rt('t1'), rt('t2', { outcome: { delivery: 'cancelled' } }), rt('t3', { restricted: ['mail'] }), rt('old1', { at: NOW - 2 * DAY }), { turnId: 'x', mode: 'qwen-local', at }];
  const loads = [{ kind: 'load', model: 'm', features: { prefixCache: { on: true } } }, { kind: 'off', model: 'm', feature: 'prefixCache', why: 'a made-up worker reason' }, { kind: 'kept-check', boundaryTokens: 3500, cachedTokens: 0 }];
  const report = { build: { apps: { voice: { built: true, speechConfidence: { compiled: true } } } } };
  const { metrics, detail } = lib.recordsMetrics({ report, journal, history, teacher, turns, loads, now: NOW });
  assert.deepEqual(shapeProblems('close9-records', { metrics, detail }), []);
  assert.deepEqual([metrics.speechConfidenceCompiled, metrics.speechConfidenceWhy], [1, lib.CONFIDENCE_WHY.read], 'read where the build keeps it: build.apps.voice.speechConfidence');
  assert.equal(metrics.passesRead, 6, 'the last six plans (p7, the oldest, is left out)');
  assert.deepEqual([metrics.pass1By, metrics.pass1ByWhy, metrics.pass1Row, metrics.pass1ResumedByYou], [lib.STARTER_CODE.you, 0, 1, 1], 'the newest pass: started by you, has a row, resumed once by you (the schedule\'s resume is not counted)');
  assert.deepEqual([metrics.pass2By, metrics.pass2Row, metrics.pass3By, metrics.pass3Row], [lib.STARTER_CODE.schedule, 1, lib.STARTER_CODE['you-heavy'], 0], 'a pass with no row in the list says so');
  assert.deepEqual([metrics.pass4By, metrics.pass4ByWhy], [-1, lib.PASS_BY_WHY['not-recorded']], 'a pass planned before `by` was recorded: -1, and the code says it is not recorded');
  assert.ok(detail.pass4By.includes('abcdef123456') && detail.pass4By.includes('resumed by you 1'), 'the detail names the build that planned it and who resumed it: ' + detail.pass4By);
  assert.deepEqual([metrics.localAskedNight, metrics.localCandidates, metrics.localDiffs, metrics.pccAskedNight], [3, 1, 3, 5], 'a student\'s asks in the last 24 hours, not the three-day-old row');
  assert.deepEqual([metrics.rtTurns, metrics.rtHeard, metrics.rtBothText, metrics.rtRestricted, metrics.rtFirstWhy, metrics.rtNoneWhy], [3, 2, 3, 1, lib.REALTIME_WHY['not-heard'], lib.RT_NONE_WHY.some]);
  assert.deepEqual([metrics.rtInStore, metrics.rtNewestAgeH, metrics.rtExAll, metrics.rtExamples, metrics.rtExNewestAgeH, metrics.rtExTurnInStore], [4, 1, 2, 1, 1, 2], 'the store at any age, and the realtime examples against it');
  assert.deepEqual([metrics.loads, metrics.loadsCacheOn, metrics.offRows, metrics.keptRows, metrics.lastKeptBoundary, metrics.lastKeptCached], [1, 1, 1, 1, 3500, 0]);
  assert.ok(detail.off1.includes('a made-up worker reason') && detail.localDiffsByCategory.includes('route 2'), JSON.stringify(detail));
  const none = lib.recordsMetrics({ report: null, journal: [], history: null, teacher: [], turns: [], loads: [], now: NOW }).metrics;
  assert.deepEqual([none.speechConfidenceCompiled, none.speechConfidenceWhy, none.rtNoneWhy, none.rtNewestAgeH], [-1, lib.CONFIDENCE_WHY['no-record'], lib.RT_NONE_WHY['none-in-store'], -1], 'no build record: -1 with its code, not off; no realtime turn in the store says so');
  assert.equal(lib.recordsMetrics({ report: null, journal: [], history: null, teacher: [], turns: [rt('old1', { at: NOW - 2 * DAY })], loads: [], now: NOW }).metrics.rtNoneWhy, lib.RT_NONE_WHY['older-than-24h']);
  assert.equal(lib.recordsMetrics({ report: null, journal: [], history: null, teacher: [], turns: [], turnsRead: false, loads: [], now: NOW }).metrics.rtNoneWhy, lib.RT_NONE_WHY['read-failed']);
  // speechConfidence: each reason it is not recorded
  const sc = (r) => lib.speechConfidenceOf(r);
  assert.deepEqual(sc({ build: { apps: { voice: { built: true, skipped: true, reason: 'sources unchanged' } } } }), { compiled: -1, why: 'voice-skipped' }, 'a build that skipped LocAI Voice replaced the record of its compile');
  assert.deepEqual(sc({ build: { apps: { voice: { built: false, error: 'x' } } } }), { compiled: -1, why: 'voice-failed' });
  assert.deepEqual(sc({ build: { apps: { voice: { built: true } } } }), { compiled: -1, why: 'not-checked' });
  assert.deepEqual(sc({ build: { apps: { senses: {} } } }), { compiled: -1, why: 'no-build' });
  assert.deepEqual(sc({ speechConfidence: { compiled: true } }), { compiled: -1, why: 'no-build' }, 'the top level is not where the build keeps it');
  assert.deepEqual(sc({ build: { apps: { voice: { built: true, speechConfidence: { compiled: false } } } } }), { compiled: 0, why: 'read' });
});

test('loadNumbers, framesOf, textKind, thoughtOf, answeredBy, samplingIs and judge read the worker\'s own frames; SAY_CASES\' argument checks accept a right call and refuse a wrong one', () => {
  const st = { body: { health: { features: { prefixCache: { enabled: false, probeCachedTokens: 12, keptCheck: { boundaryTokens: 3500, cachedTokens: 0 } }, prefillAbort: { enabled: true }, tools: { enabled: true } } } } };
  const n = lib.loadNumbers('g1', { body: { ...st.body, keptStart: { on: false, why: 'made-up worker reason', reloaded: true } } }, { availableMb: 9000.4 }, { availableMb: 7000 });
  assert.deepEqual(n.metrics, { g1Cache: 0, g1Features: 6, g1ProbeReused: 12, g1KeptBoundary: 3500, g1KeptCached: 0, g1Reloaded: 1 }, 'cache on 1, off 0, not reported -1; features as bits (prefill 2 + tools 4); reloaded once by the launcher (R3)');
  assert.deepEqual(n.detail, { g1MemMb: '9000 to 7000', g1KeptWhy: 'made-up worker reason' }, 'memory before and after, and the worker\'s reason, in the detail');
  assert.deepEqual(lib.keptStartOf({ body: { keptStart: { on: true, why: null, reloaded: false } } }), { on: 1, reloaded: 0, why: null }); assert.deepEqual(lib.keptStartOf({ body: {} }), { on: -1, reloaded: -1, why: null });
  // Z4: the kept check is read after the pin (the status before it has none yet: that is where -1 came from)
  const before = { body: { health: { features: { prefixCache: { enabled: true } } } } }, pinned = { body: { health: { features: { prefixCache: { enabled: true, keptCheck: { boundaryTokens: 2453, cachedTokens: 2453 } } } } } };
  assert.deepEqual([lib.loadNumbers('g2', before, {}, {}).metrics.g2KeptCached, lib.loadNumbers('g2', before, {}, {}, pinned).metrics.g2KeptCached, lib.loadNumbers('g2', before, {}, {}, pinned).metrics.g2KeptBoundary], [-1, 2453, 2453]);
  assert.deepEqual(shapeProblems('x', n), []);
  const text = [{ type: 'started' }, { type: 'context', pinnedStart: { shared: 3000, firstDiffAt: 3001 } }, { type: 'tool', name: 'remember', arguments: '{"note":"Peregrine"}' }, { type: 'text', text: 'Noted.' }, { type: 'metrics', cachedPromptTokens: 2900, outputTokens: 9 }, { type: 'completed', metrics: { firstVisibleTextMs: 410 } }, 'not json'].map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n');
  const fr = lib.framesOf(text);
  assert.deepEqual([fr.tools.map((t) => t.name), fr.text, fr.firstMs, fr.context.pinnedStart.shared, fr.metrics.cachedPromptTokens, fr.error], [['remember'], 'Noted.', 410, 3000, 2900, null]);
  assert.equal(lib.framesOf(JSON.stringify({ type: 'error', code: 'worker-failed' })).error, 'worker-failed');
  const kind = (t, extra = {}) => lib.textKind({ text: t, tools: [], metrics: extra });
  assert.equal(kind(''), 'empty'); assert.equal(kind('half a sentence', { finishReason: 'length' }), 'cut'); assert.equal(kind('<tool_call>{"name":"x"}</tool_call>'), 'markup'); assert.equal(kind('{"name": "remember"}'), 'markup');
  // Z4: thinking is judged by her thinking's own marks (the worker's thought metrics), never by tool-call tokens
  assert.equal(kind('Fine.', { thought: { spans: 1, hiddenChars: 40, unclosed: false, spokenChars: 12 } }), 'thought', 'text from inside a span reached the visible text');
  assert.equal(kind('Fine.', { thought: { spans: 1, hiddenChars: 40, unclosed: false, spokenChars: 0 } }), 'clean', 'a span hidden is not thought spoken');
  assert.equal(kind('Fine.', { rawMarks: { beforeText: true, seen: { '<|tool_call>': 1, '<tool_call|>': 1, '<|"|>': 2 } } }), 'clean', 'tool-call tokens are not thinking');
  assert.equal(kind('Fine.', { rawMarks: { beforeText: true, seen: { '<|channel>': 1 } } }), 'clean', 'a raw mark alone is not a measure of what was spoken');
  assert.equal(kind('thought: she is asking'), 'clean', 'no reading of her words for thinking'); assert.equal(kind('Fine.'), 'clean');
  const th = lib.thoughtOf({ metrics: { thought: { spans: 2, hiddenChars: 300, unclosed: true, spokenChars: 0 } }, completed: { thoughtOnly: true } });
  assert.deepEqual(th, { measured: true, spans: 2, hiddenChars: 300, unclosed: true, spokenMeasured: true, spokenChars: 0, only: true });
  // Z5's worker: a reply that was her thinking only is an error frame (empty-response) that says thoughtOnly and carries the metrics; unclosed is a count
  const only = lib.framesOf([{ type: 'context', profile: 'gemma4-e4b' }, { type: 'metrics', thought: { spans: 1, hiddenChars: 512, unclosed: 1, spokenChars: 0 } }, { type: 'error', code: 'empty-response', thoughtOnly: true, metrics: { thought: { spans: 1, hiddenChars: 512, unclosed: 1, spokenChars: 0 }, thoughtOnly: true } }].map((x) => JSON.stringify(x)).join('\n'));
  assert.deepEqual([only.error, lib.thoughtOf(only).only, lib.thoughtOf(only).unclosed, lib.thoughtOf(only).hiddenChars, lib.insteadOf(only, 'empty-response'), lib.insteadOf({ text: '', tools: [] }, 'worker-failed')], ['empty-response', true, true, 512, 'nothing', 'error']);
  assert.deepEqual(lib.thoughtOf({ metrics: {}, completed: {} }), { measured: false, spans: 0, hiddenChars: 0, unclosed: false, spokenMeasured: false, spokenChars: 0, only: false }, 'a model without the marks: not measured');
  // Z3: who answered and with what sampling, from the context frame
  assert.equal(lib.answeredBy({ context: { profile: 'gemma4-e4b' } }, 'gemma4-e4b'), 'own'); assert.equal(lib.answeredBy({ context: { profile: 'qwen3.5-4b' } }, 'gemma4-e4b'), 'other');
  assert.equal(lib.answeredBy({ context: {} }, 'gemma4-e4b'), 'unreported'); assert.equal(lib.answeredBy({ context: null }, 'gemma4-e4b'), 'none');
  assert.equal(lib.samplingIs({ temperature: 0.3, topP: 0.95, topK: null }, { temperature: 0.3, topP: 0.95, topK: null }), true);
  assert.equal(lib.samplingIs({ temperature: 0.3, topP: 0.95, topK: 64 }, { temperature: 0.3, topP: 0.95, topK: null }), false, 'top-k 64 is not none (the 12-19 Gemma 0.3 setting ran at the profile\'s 64)');
  assert.equal(lib.samplingIs(null, { temperature: 0.3, topP: 0.95, topK: null }), false);
  const live = { liveGenerateBody: (r, id) => ({ requestId: id, messages: r.messages, maxTokens: 512, temperature: r.sampling.temperature, topP: r.sampling.topP, ...(Number.isInteger(r.sampling.topK) ? { topK: r.sampling.topK } : {}) }) };
  assert.equal(lib.bodyOf(live, { messages: [], sampling: { temperature: 0.3, topP: 0.95, topK: null } }, 'r').topK, null, 'no top-k is said as null, so the worker does not use the profile\'s own');
  assert.ok('topK' in lib.bodyOf(live, { messages: [], sampling: { temperature: 0.3, topP: 0.95, topK: null } }, 'r'));
  assert.equal(lib.bodyOf(live, { messages: [], sampling: { temperature: 0.6, topP: 0.95, topK: 64 } }, 'r').topK, 64);
  assert.equal(lib.failCode({ ok: false, status: 503, code: 'not-ready' }, { error: null }), 'not-ready'); assert.equal(lib.failCode({ ok: true }, { error: 'worker-failed' }), 'worker-failed'); assert.equal(lib.failCode({ ok: true }, { error: null }), null);
  assert.equal(lib.countLine(['not-ready', 'busy', 'not-ready', null]), 'not-ready 2, busy 1');
  assert.equal(lib.SAY_CASES.length, 17); assert.equal(new Set(lib.SAY_CASES.map((c) => c.id)).size, 17, 'ids are unique');
  for (const id of ['skip', 'stop']) { const c = lib.SAY_CASES.find((x) => x.id === id); assert.ok(c.history?.[0]?.route?.macCommand?.steps?.[0]?.cmd?.kind === 'play', `${id}: after LocAI played a made-up song`); }
  const right = {
    remember1: ['remember', { note: 'cousin Peregrine' }], remember2: ['remember', { note: 'locker code 4417' }], lookup1: ['look_up', { query: 'x' }], lookup2: ['look_up', { query: 'x' }], hold: ['wait', {}],
    sum1: ['calculate', { expression: '17 * 23' }], sum2: ['calculate', { expression: '48 + 129' }], sum3: ['calculate', { expression: '15 percent of 80' }], errand: ['start_errand', { goal: 'x' }], lookupLong: ['look_up', { query: 'x' }],
    header: ['document', { kind: 'edit', changes: [{ part: 1, text: 'April 9' }] }], pause: ['control_media', { action: 'pause' }], resume: ['control_media', { action: 'play' }], resumeLine: ['on_this_mac', { act: 'resume' }], type: ['type_in_app', { text: 'milk and eggs', app: 'Notes' }],
    skip: ['control_media', { app: 'music', action: 'next' }], stop: ['on_this_mac', { kind: 'media', action: 'pause' }],
  };
  const wrong = { remember1: { note: 'something else' }, remember2: { note: '4418' }, sum1: { expression: '17 + 23' }, sum2: { expression: '48 + 128' }, sum3: { expression: '15 percent of 90' }, header: { kind: 'edit', changes: [{ part: 3, text: 'April 9' }] }, pause: { action: 'play' }, resume: { action: 'pause' }, type: { text: 'milk and eggs', app: 'Music' }, skip: { action: 'previous' }, stop: { action: 'play' } };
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
/** A stand-in launcher: the worker's frames as the contract has them (context: profile and the sampling it resolved the way the worker does, from the same
 *  scripts/local-models.json; metrics: thought), and its status with the worker's own profile. `pageSwitch`: the page puts its own brain in the seat before
 *  that many generates (no hold here: the stand-in does not hold; the real service's hold is proved in close-9-seat.test.mjs). */
function standIn({ onGenerate, pageSwitch = null, primeCode = null, generateCode = null, noProfile = false, reloadFor = 0, restartingOnce = false } = {}) {
  const state = { state: 'stopped', profile: null, generates: 0, reloadReads: 0, reloaded: false }, log = [];
  const body = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  const resolve = (req) => { const p = (LOCAL.profiles.find((x) => x.key === state.profile) ?? {}).sampling ?? {}; return { temperature: req.temperature ?? p.temperature, topP: req.topP ?? p.topP, topK: 'topK' in req ? req.topK : p.topK ?? null }; };
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''), req = init.body ? JSON.parse(init.body) : null; log.push(`${init.method ?? 'GET'} ${path.split('?')[0]}`);
    // Z6: after a launch, the launcher loads the model once more for `reloadFor` status reads (keptStart.reloading), then says it reloaded
    const reloading = state.state === 'ready' && state.reloadReads > 0 ? (state.reloadReads--, 'reloading') : null;
    if (path === '/tai/local/status') return body({ state: state.state, keptStart: state.state === 'ready' ? { on: true, why: null, reloaded: state.reloaded, ...(reloading ? { reloading } : {}) } : { on: null, why: null, reloaded: false }, configured: { profile: state.profile, profileKnown: true, pythonExists: true, modelExists: true }, health: state.state === 'ready' ? { ...(noProfile ? {} : { profile: state.profile }), features: { prefixCache: { enabled: true, probeCachedTokens: 20, ...(state.pinned ? { keptCheck: { boundaryTokens: 3500, cachedTokens: 3400 } } : {}) }, prefillAbort: { enabled: true }, tools: { enabled: true }, audio: { enabled: state.profile === 'gemma4-e4b' } }, prefixCacheMemory: { residentGb: 0.4, peakGb: 0.6, maxGb: 1 } } : {} });
    if (path === '/tai/local/launch') { state.state = 'ready'; state.profile = req.profile; state.pinned = false; state.reloadReads = reloadFor; state.reloaded = reloadFor > 0; return body({ ok: true }); }
    if (path === '/tai/local/stop') { state.state = 'stopped'; state.profile = null; state.pinned = false; return body({ ok: true }); }
    if (path === '/tai/local/prime') { if (primeCode) return body({ ok: false, code: primeCode }, 503); state.pinned = true; return body({ ok: true, remembered: false, ms: 5 }); }
    if (path === '/tai/local/generate') {
      state.generates++;
      if (pageSwitch && state.generates === pageSwitch.at) state.profile = pageSwitch.to;   // the page's own brain, as on 12-19
      if (generateCode) return body({ error: 'made-up refusal', code: generateCode }, 503);
      if (restartingOnce && state.generates === 1) return body({ error: 'loading again', code: 'restarting' }, 503);
      const frames = onGenerate ? onGenerate(req, state) : [{ type: 'text', text: 'Fine.' }];
      return new Response([{ type: 'started' }, { type: 'context', ...(noProfile ? {} : { profile: state.profile, sampling: resolve(req) }), pinnedStart: { shared: 3000, firstDiffAt: 3200 } }, ...frames, { type: 'metrics', cachedPromptTokens: 2900, outputTokens: 7, promptProcessingMs: 80, rawMarks: { seen: { '<turn|>': 1 } }, ...(state.profile === 'gemma4-e4b' ? { thought: { spans: 0, hiddenChars: 0, unclosed: false, ...(req.rawMarks ? { spokenChars: 0 } : {}) } } : {}) }, { type: 'completed', metrics: { firstVisibleTextMs: 300 } }].map((f) => JSON.stringify(f)).join('\n') + '\n', { status: 200 });
    }
    if (path.startsWith('/tai/sleep/history')) return body({ passes: [{ passId: 'p1' }] });
    if (path.startsWith('/tai/telemetry/turns')) return body({ turns: path.includes('mode=xai-realtime') ? [{ turnId: 't1', mode: 'xai-realtime', at: NOW - 1000, outcome: { delivery: 'heard' }, text: { prompt: 'made-up ask', response: 'made-up reply' } }] : [] });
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
    writeFileSync(join(root, '.locai', 'native', 'report.json'), JSON.stringify({ build: { apps: { voice: { built: true, speechConfidence: { compiled: true } } } } }));
    writeFileSync(join(tai, 'sleep', 'journal.jsonl'), [{ type: 'plan', passId: 'p1', at: NOW - 1000, by: 'you' }, { type: 'resumed', passId: 'p1', at: NOW, by: 'you' }].map((r) => JSON.stringify(r)).join('\n') + '\n not json\n');
    writeFileSync(join(tai, 'sleep', 'teacher.jsonl'), JSON.stringify({ student: 'local', by: 'realtime', askedTurnId: 't1', at: NOW }) + '\n');
    writeFileSync(join(tai, 'local-loads.jsonl'), JSON.stringify({ kind: 'load', model: 'gemma4-e4b', features: { prefixCache: { on: false } } }) + '\n');
    const s = standIn(); const r = await lib.runRecords(ctxOf({ root, fetchImpl: s.fetchImpl }));
    assert.deepEqual([r.status, r.code], ['pass', 'READ']); assert.deepEqual(shapeProblems('close9-records', r), []);
    assert.deepEqual([r.metrics.speechConfidenceCompiled, r.metrics.passesRead, r.metrics.pass1By, r.metrics.pass1Row, r.metrics.rtTurns, r.metrics.rtInStore, r.metrics.rtExTurnInStore, r.metrics.loads, r.metrics.loadsCacheOn], [1, 1, lib.STARTER_CODE.you, 1, 1, 1, 1, 1, 0]);
    assert.deepEqual(lib.REALTIME_MODES.map((m) => s.log.filter((l) => l === 'GET /tai/telemetry/turns').length > 0), [true, true, true]);
    assert.equal(s.log.filter((l) => l === 'GET /tai/telemetry/turns').length, 3, 'the realtime turns are read from the store by mode, one query per realtime mode');
    results['close9-records'] = r;
    const down = await lib.runRecords(ctxOf({ root, fetchImpl: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); } })); assert.deepEqual([down.status, down.code], ['not-run', 'LOCAI_NOT_RUNNING']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

const SAY_RUN = Object.fromEntries(lib.SAY_SETTINGS.map((x) => [x.step, (ctx) => lib.runSays(ctx, x.key)]));
test('the loads, conversations, each says setting and her-words run on the stand-in launcher: each answer is the asked model\'s with the asked sampling', async () => {
  liveBundle = await lib.liveCode(KIT_ROOT);
  const generates = [];
  const right = (req) => { generates.push(String(req.messages.at(-1).content)); return [{ type: 'text', text: 'Fine.' }]; };
  for (const [id, part] of [['close9-loads', lib.runLoads], ['close9-conversations', lib.runConversations], ...Object.entries(SAY_RUN), ['close9-her-words', lib.runHerWords]]) {
    const s = standIn({ onGenerate: right });
    const r = await part(ctxOf({ fetchImpl: s.fetchImpl, live: liveBundle }));
    assert.equal(r.status, 'pass', `${id}: ${JSON.stringify(r)}`);
    results[id] = r;
  }
  assert.ok(generates.length > 130, 'the says parts asked seventeen cases twice at four settings: ' + generates.length);
  for (const x of lib.SAY_SETTINGS) {
    const m = results[x.step].metrics, p = x.key;
    assert.deepEqual([m[`${p}Asked`], m[`${p}Own`], m[`${p}Other`], m[`${p}SamplingOwn`], m[`${p}Failed`]], [34, 34, 0, 34, 0], `${x.step}: every ask answered by ${x.model} with its own sampling`);
    assert.deepEqual([m[`${p}Temperature`], m[`${p}TopP`], m[`${p}TopK`]], [x.sampling.temperature, x.sampling.topP, x.sampling.topK ?? -1], `${x.step}: the sampling the worker used, on the receipt`);
    assert.equal(m[`${p}Clean`] + m[`${p}Thought`] + m[`${p}Markup`] + m[`${p}Cut`] + m[`${p}Empty`], 34, 'every ask has one kind of text'); assert.equal(m[`${p}RightTool`], 0, 'no call made, none right');
    assert.equal(m[`${p}ThoughtMeasured`], x.model === lib.GEMMA ? 34 : 0, 'her thinking is measured where the tokenizer has its marks');
    assert.equal(results[x.step].detail.tools_skip, '- / -', 'each case names the tools she called (none here)');
  }
  const loads = results['close9-loads'].metrics; assert.ok(['g1', 'g2', 'g3', 'q1'].every((p) => `${p}Cache` in loads), 'Gemma\'s three loads and Qwen\'s one'); assert.equal(loads.g3InstantReused, 2900);
  assert.deepEqual([loads.g1KeptBoundary, loads.g1KeptCached, loads.g1Own, loads.g3Own], [3500, 3400, 2, 3], 'the kept check read after the pin; every turn answered by the model asked');
  const hw = results['close9-her-words'].metrics;
  assert.equal(hw.boundMs, liveBundle.HER_WORDS_BOUND_MS); assert.deepEqual([hw.gSaid, hw.gSaidMask, hw.gInstead1, hw.qOwn, hw.qSamplingOwn, hw.gTopK, hw.qTopK], [3, 7, lib.INSTEAD.sentence, 3, 3, 64, -1]);
  const none = await lib.runLoads(ctxOf({ fetchImpl: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); }, live: liveBundle })); assert.deepEqual([none.status, none.code], ['not-run', 'LOCAI_NOT_RUNNING']);
  assert.deepEqual((await lib.runSays({ ...ctxOf({ live: liveBundle }), twin: false, platform: 'linux' }, 'g03')).code, 'PLATFORM', 'not a Mac and no stand-in: not run');
});

test('a row answered by another model is not scored: the setting is NOT RUN · SEAT_LOST, counted, and the asks stop there', async () => {
  liveBundle ??= await lib.liveCode(KIT_ROOT);
  const s = standIn({ pageSwitch: { at: 5, to: lib.QWEN } });
  const r = await lib.runSays(ctxOf({ fetchImpl: s.fetchImpl, live: liveBundle }), 'g06');
  assert.deepEqual([r.status, r.code], ['not-run', lib.SEAT_LOST]);
  assert.deepEqual([r.metrics.g06Asked, r.metrics.g06Own, r.metrics.g06Other], [5, 4, 1], 'four of Gemma\'s, then one of Qwen\'s, and no more asks');
  assert.ok(r.detail.seatLost.includes(lib.QWEN) && r.detail.answeredBy.includes(`${lib.QWEN} 1`), JSON.stringify(r.detail));
  assert.deepEqual(shapeProblems('close9-says-g06', r), []);
  // the same in the fifteen conversations and her own sentence
  const c = await lib.runConversations(ctxOf({ fetchImpl: standIn({ pageSwitch: { at: 3, to: lib.QWEN } }).fetchImpl, live: liveBundle }));
  assert.deepEqual([c.status, c.code, c.metrics.convOwn, c.metrics.convOther], ['not-run', lib.SEAT_LOST, 2, 1]);
  const h = await lib.runHerWords(ctxOf({ fetchImpl: standIn({ pageSwitch: { at: 2, to: lib.QWEN } }).fetchImpl, live: liveBundle }));
  assert.deepEqual([h.status, h.code, h.metrics.gLost, h.metrics.gOther], ['not-run', lib.SEAT_LOST, 1, 2]);
  // a seat that comes up with another model is lost before anything is asked
  const swapped = standIn(); const launch = swapped.fetchImpl;
  const lost = await lib.runSays(ctxOf({ live: liveBundle, fetchImpl: async (u, init) => { const res = await launch(u, init); if (String(u).endsWith('/tai/local/launch')) swapped.state.profile = lib.QWEN; return res; } }), 'g03');
  assert.deepEqual([lost.status, lost.code], ['not-run', lib.SEAT_LOST]); assert.equal(swapped.state.generates, 0, 'nothing asked of the wrong model');
});

test('a setting not answered with its own sampling is NOT RUN · SAMPLING_NOT_OWN; an older worker that does not say who answered is NOT RUN · PROFILE_UNREPORTED', async () => {
  liveBundle ??= await lib.liveCode(KIT_ROOT);
  const s = standIn(); const f = s.fetchImpl;
  // a launcher that drops the explicit "no top-k" (as the live builder alone did): the worker uses Gemma's own 64
  const dropped = async (u, init) => { if (String(u).endsWith('/generate')) { const b = JSON.parse(init.body); if (b.topK === null) delete b.topK; init = { ...init, body: JSON.stringify(b) }; } return f(u, init); };
  const r = await lib.runSays(ctxOf({ fetchImpl: dropped, live: liveBundle }), 'g03');
  assert.deepEqual([r.status, r.code, r.metrics.g03SamplingOwn, r.metrics.g03TopK], ['not-run', 'SAMPLING_NOT_OWN', 0, 64]); assert.equal(r.detail.samplingSeen, '0.3 / 0.95 / 64');
  const old = await lib.runSays(ctxOf({ fetchImpl: standIn({ noProfile: true }).fetchImpl, live: liveBundle }), 'q06');
  assert.deepEqual([old.status, old.code, old.metrics.q06Unreported], ['not-run', 'PROFILE_UNREPORTED', 34]);
});

test('every refused warm read and every failed turn puts its code on the receipt, counted by code; none answered is a FAIL, not a pass', async () => {
  liveBundle ??= await lib.liveCode(KIT_ROOT);
  const c = await lib.runConversations(ctxOf({ fetchImpl: standIn({ primeCode: 'not-ready', generateCode: 'busy' }).fetchImpl, live: liveBundle }));
  assert.deepEqual([c.status, c.code, c.metrics.warmRefused, c.metrics.convOk, c.metrics.convFailed], ['fail', 'NONE_ANSWERED', 15, 0, 15]);
  assert.deepEqual([c.detail.warmCodes, c.detail.turnCodes], ['not-ready 15', 'busy 15'], 'the fifteen conversations keep their reason');
  assert.deepEqual(shapeProblems('close9-conversations', c), []);
  const kept = sanitizeResult('close9-conversations', c, { allowDetail: 'always' }); assert.equal(kept.detail.warmCodes, 'not-ready 15', 'the code survives the receipt');
  const l = await lib.runLoads(ctxOf({ fetchImpl: standIn({ primeCode: 'prime-unsupported' }).fetchImpl, live: liveBundle }));
  assert.equal(l.status, 'pass'); assert.equal(l.detail.warmCodes, 'prime-unsupported 4'); assert.equal(l.detail.g1Warm, 'prime-unsupported'); assert.equal(l.metrics.g1Warm, lib.WARM_CODE.refused);
  assert.equal(l.metrics.g1KeptCached, -1, 'no pin, no kept check: -1, and the warm read\'s code says why');
  const sy = await lib.runSays(ctxOf({ fetchImpl: standIn({ generateCode: 'worker-failed' }).fetchImpl, live: liveBundle }), 'q03');
  assert.deepEqual([sy.status, sy.code, sy.metrics.q03Failed, sy.detail.failCodes, sy.detail.tools_pause], ['fail', 'NONE_ANSWERED', 34, 'worker-failed 34', 'error / error']);
  const hw = await lib.runHerWords(ctxOf({ fetchImpl: standIn({ generateCode: 'worker-failed' }).fetchImpl, live: liveBundle }));
  assert.deepEqual([hw.metrics.gInstead1, hw.metrics.gSaid, hw.detail.gFailCodes], [lib.INSTEAD.error, 0, 'worker-failed 3']);
});

test('her own sentence: which of the three she said, and what came in its place (a tool call, nothing, an error), per model', async () => {
  liveBundle ??= await lib.liveCode(KIT_ROOT);
  let n = 0; const s = standIn({ onGenerate: () => { n++; return n % 3 === 1 ? [{ type: 'text', text: 'Paused it.' }] : n % 3 === 2 ? [{ type: 'tool', name: 'control_media', arguments: '{}' }] : []; } });
  const r = await lib.runHerWords(ctxOf({ fetchImpl: s.fetchImpl, live: liveBundle }));
  assert.equal(r.status, 'pass', JSON.stringify(r));
  assert.deepEqual([r.metrics.gSaid, r.metrics.gSaidMask, r.metrics.gInstead1, r.metrics.gInstead2, r.metrics.gInstead3], [1, 1, lib.INSTEAD.sentence, lib.INSTEAD.tool, lib.INSTEAD.nothing]);
  assert.equal(r.detail.gInsteadTools, 'control_media');
  assert.deepEqual(shapeProblems('close9-her-words', r), []);
});

test('the says parts name the tool called for each case, by name only, Skip. and Stop. among them', async () => {
  liveBundle ??= await lib.liveCode(KIT_ROOT);
  const s = standIn({ onGenerate: (req) => { const said = String(req.messages.at(-1).content); return said.endsWith('Skip.') ? [{ type: 'tool', name: 'control_media', arguments: '{"app":"music","action":"next"}' }] : said.endsWith('Stop.') ? [{ type: 'tool', name: 'on_this_mac', arguments: '{"kind":"media","action":"pause"}' }] : [{ type: 'text', text: 'Fine.' }]; } });
  const r = await lib.runSays(ctxOf({ fetchImpl: s.fetchImpl, live: liveBundle }), 'q06');
  assert.equal(r.status, 'pass'); assert.deepEqual([r.detail.tools_skip, r.detail.tools_stop, r.detail.tools_remember1], ['control_media / control_media', 'on_this_mac / on_this_mac', '- / -']);
  assert.equal(r.metrics.q06RightTool, 2, 'Skip. and Stop. right');
  const skipBit = 1 << lib.SAY_CASES.findIndex((c) => c.id === 'skip'), stopBit = 1 << lib.SAY_CASES.findIndex((c) => c.id === 'stop');
  assert.equal(r.metrics.q06BothMask, skipBit | stopBit); assert.equal(r.metrics.q06MissMask & (skipBit | stopBit), 0);
});

test('Z6: a seat the launcher is loading once more (keptStart.reloading) is waited out, and a reply refused `restarting` during it is asked once more, not failed; the kept start is on the receipt', async () => {
  liveBundle ??= await lib.liveCode(KIT_ROOT);
  const s = standIn({ reloadFor: 3, restartingOnce: true });
  const r = await lib.runSays(ctxOf({ fetchImpl: s.fetchImpl, live: liveBundle }), 'q06');
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED'], JSON.stringify(r));
  assert.deepEqual([r.metrics.q06Failed, r.metrics.q06Retried, r.metrics.q06Asked, r.metrics.q06KeptOn, r.metrics.q06Reloaded], [0, 1, 34, 1, 1]);
  assert.ok(s.log.filter((l) => l === 'GET /tai/local/status').length >= 4, 'the seat was read until it settled');
  const c = await lib.runConversations(ctxOf({ fetchImpl: standIn({ restartingOnce: true }).fetchImpl, live: liveBundle }));
  assert.deepEqual([c.status, c.metrics.convFailed, c.metrics.convRetried, c.metrics.keptOn], ['pass', 0, 1, 1]);
  const h = await lib.runHerWords(ctxOf({ fetchImpl: standIn({ reloadFor: 2 }).fetchImpl, live: liveBundle }));
  assert.deepEqual([h.status, h.metrics.gKeptOn, h.metrics.gReloaded, h.metrics.qReloaded], ['pass', 1, 1, 1]);
});

test('a part whose seat another owner holds is NOT RUN · SEAT_HELD, and asks nothing', async () => {
  liveBundle ??= await lib.liveCode(KIT_ROOT);
  setSeatHold({ state: 'refused', by: 'checkup' });
  try {
    for (const run of [lib.runLoads, lib.runConversations, (c) => lib.runSays(c, 'g03'), lib.runHerWords]) {
      const s = standIn(); const r = await run(ctxOf({ fetchImpl: s.fetchImpl, live: liveBundle }));
      assert.deepEqual([r.status, r.code, r.detail?.heldBy], ['not-run', 'SEAT_HELD', 'checkup']); assert.equal(s.log.filter((l) => /launch|stop|generate/.test(l)).length, 0);
    }
  } finally { setSeatHold(null); }
});

for (const id of ['close9-loads', 'close9-conversations', ...SAYS, 'close9-her-words']) {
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
  assert.ok(comment.includes('steps asked: the whole stage (10)'), 'the receipt names the steps asked for');
});
