// v6.8.8 P1a — stage afm-3 (scripts/probe/probes/afm3-lib.mjs, afm3-steps.mjs) with a fake toolchain, a fake LocAI Senses
// and a fake launcher: every program is complete and built from the app's own text; each part's judge turns fixture
// outputs into its codes; a program that does not compile names its spelling; a part that cannot run says why; every
// result survives the receipt's sanitizer with numbers, true/false and codes only. Swift is compiled only on Ty's Mac.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RESULT_TAG, programSource } from './probes/afm2-lib.mjs';
import { AFM3_PRELUDE, appCode, stageText, schemaWith, CANDIDATE_DESCRIPTION, BEFORE_P1B_DESCRIPTION, FRESH_QUESTIONS, STALE_QUESTIONS, LOCKER, SYNTHETIC_MEMORIES,
  switchRealProgram, oneSessionPrograms, permissiveProgram, guidedTextProgram, guidedSchemaProgram, decideWarmPrograms, permissiveSplitPrograms, SPLIT_VARIANTS } from './probes/afm3-lib.mjs';
import { judgeSwitchReal, judgeOneSession, judgePermissive, judgeGuided, lightCounts, freshCounts, judgeFresh, judgeDecideWarm, judgeQwen,
  runSwitchReal, runOneSession, runPermissive, runGuided, runFreshField, runDecideWarm, runQwenContention, runPermissiveSplit, splitVerdict, judgeSplit } from './probes/afm3-steps.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const METRIC = /^[a-z][a-zA-Z0-9_]{0,47}$/;
const app = await appCode(KIT_ROOT);
const text = stageText(app);
const fakeMac = ({ results = {}, compileError = () => null } = {}) => {
  const calls = [];
  const exec = (cmd, args) => {
    calls.push([cmd, ...args]);
    if (cmd === 'xcrun' && args[0] === '--show-sdk-version') return { status: 0, stdout: '27.2\n', stderr: '' };
    if (cmd === 'xcrun' && args[0] === 'swiftc') { const file = args.at(-1), err = compileError(file); return err ? { status: 1, stdout: '', stderr: `${file}:${err.line}:9: error: ${err.message}\n` } : { status: 0, stdout: '', stderr: '' }; }
    const out = results[cmd.split('/').pop()];
    return out === undefined ? { status: 1, stdout: '', stderr: 'crash' } : { status: 0, stdout: `${RESULT_TAG}${JSON.stringify(out)}\n`, stderr: '' };
  };
  return { exec, calls };
};
const ctxOf = (mac, o = {}) => ({ root: mkdtempSync(join(tmpdir(), 'afm3-')), platform: 'darwin', exec: mac.exec, afm3Text: text, ...o });
const clean = (id, r) => sanitizeResult(id, r, { allowDetail: true });
const numbersOnly = (r) => { for (const [k, v] of Object.entries(r.metrics ?? {})) { assert.match(k, METRIC); assert.ok(typeof v === 'number' || typeof v === 'boolean', k); } };

test('the stage: setup steps, then the parts, each with its module', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['afm-3'], ['kit-self-check', 'os-build', 'locai-launcher', 'native-apps-build', 'senses-sdk27-build',
    'afm3-switch-real', 'afm3-one-session', 'afm3-permissive-profile', 'afm3-permissive-split', 'afm3-guided-light', 'afm3-fresh-field', 'afm3-about-ty', 'afm3-decide-warm', 'afm3-qwen-contention']);
  for (const id of list.stages['afm-3'].filter(s => s.startsWith('afm3-'))) { assert.ok(existsSync(join(KIT_ROOT, list.probes[id].module)), id); assert.equal(list.probes[id].detail, true); }
});

test("the programs are complete and carry the app's own text; probe text is synthetic", () => {
  assert.equal(text.tools.length, 8, 'eight tool declarations, from appleToolList over the fixture snapshot');
  assert.deepEqual(text.tools.slice(0, 3).map(d => d.name), ['calendar_read', 'spotlight_search', 'projects_files_list'], "LocAI's own read senses first");
  assert.deepEqual(text.lines, [app.workingGuidance('conversation'), app.workingGuidance('planning')]);
  assert.ok(text.prompts.memory.fact.includes(SYNTHETIC_MEMORIES[0]) && !text.prompts.bare.fact.includes(SYNTHETIC_MEMORIES[0]));
  assert.ok(text.prompts.memory.fact.includes(app.APPLE_EXIT_LINE) && !text.prompts.guided.fact.includes(app.APPLE_EXIT_LINE), 'the guided variant has no hand-up line');
  const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
  const progs = [switchRealProgram(text), ...oneSessionPrograms(text), permissiveProgram(), guidedTextProgram(text), guidedSchemaProgram(text), ...decideWarmPrograms(text), ...Object.values(permissiveSplitPrograms()).flat()];
  for (const p of progs) {
    const src = programSource(AFM3_PRELUDE + p.body);
    assert.match(src, /@main struct AFM2Case/); assert.match(src, /func afm2Run\(\) async/); assert.doesNotMatch(src, /\$\{|undefined|\[object Object\]/, p.id);
    assert.doesNotMatch(src, /AVCapture|SFSpeech|FileManager|contentsOf|URL\(/, 'nothing read from the Mac');
  }
  assert.ok(switchRealProgram(text).body.includes(b64(text.persona)), 'the compact persona, as the app renders it');
  assert.match(switchRealProgram(text).body, /tools\[7\]/); assert.match(oneSessionPrograms(text)[0].body, /\.historyTransform \{ history in\n\s+return Array\(history\.suffix\(8\)\)/);
  assert.match(oneSessionPrograms(text)[0].body, /\.onToolCall \{ _ in/); assert.match(permissiveProgram().body, /\.model\(SystemLanguageModel\(guardrails: \.permissiveContentTransformations\)\)/g);
  assert.match(guidedSchemaProgram(text).body, /"hand_up"[\s\S]*"reply"/, 'hand_up comes first, then the reply');
  assert.match(decideWarmPrograms(text)[0].body, /s\.prewarm\(\)\n\s+try\? await Task\.sleep\(nanoseconds: 2_000_000_000\)/);
  // Part e changes only the one description, and only in the probe.
  const cand = schemaWith(text.schema, CANDIDATE_DESCRIPTION);
  assert.equal(cand.fields.find(f => f.name === 'needs_fresh_information').description, CANDIDATE_DESCRIPTION);
  // v6.8.8 P1b (item 2): the app adopted the candidate word for word; part e compares it with the description before P1b.
  assert.equal(app.ROUTER_SCHEMA.fields.find(f => f.name === 'needs_fresh_information').description, CANDIDATE_DESCRIPTION, 'the app carries the adopted description');
  assert.equal(schemaWith(text.schema, BEFORE_P1B_DESCRIPTION).fields.find(f => f.name === 'needs_fresh_information').description, 'True if the answer depends on current events, today, prices, weather or live data.');
  assert.equal(FRESH_QUESTIONS.length, 6); assert.equal(STALE_QUESTIONS.length, 6);
});

test('a. switch-real: medians, worsts and the cost against staying; a lost fact or a silent turn fails', () => {
  const ms = [400, 420, 410, 430, 500];
  const o = { outcome: 'ran', historyTurns: 12, historyFailed: 0, toolCalls: 1, stayMs: ms, switchMs: ms.map(x => x + 900), instrLineMs: ms.map(x => x + 700), promptLineMs: ms.map(x => x + 50),
    stayRecalled: true, switchRecalled: true, instrLineRecalled: true, promptLineRecalled: true };
  let m = {}; assert.deepEqual(judgeSwitchReal(o, m), { status: 'pass', code: 'MEASURED' });
  assert.equal(m.stayMedianMs, 420); assert.equal(m.stayWorstMs, 500); assert.equal(m.switchCostMedianMs, 900); assert.equal(m.promptLineCostMedianMs, 50);
  m = {}; assert.equal(judgeSwitchReal({ ...o, switchRecalled: false }, m).code, 'FACT_NOT_RECALLED_AFTER_SOME_CONDITIONS');
  m = {}; assert.equal(judgeSwitchReal({ ...o, stayMs: [-1, ...ms.slice(1)] }, m).code, 'SOME_TURNS_GAVE_NO_WORDS');
});

test('b. one-session: per-turn first words both ways, light and tool turns apart, recall at turn 10', () => {
  const two = [300, 900, 320, 950, 310, 980, 330, 990, 340, 1000], one = [200, 600, 210, 620, 220, 630, 230, 640, 240, 650];
  const o = { outcome: 'ran', turns: 10, twoMs: two, oneMs: one, twoRecalled: true, oneRecalled: true, lightRefusals: 0, toolCalls: 0 };
  const m = {}; assert.deepEqual(judgeOneSession(o, m), { status: 'pass', code: 'MEASURED' });
  assert.equal(m.twoLightMedianMs, 320); assert.equal(m.oneToolMedianMs, 630); assert.equal(m.oneTurn10Ms, 650);
  assert.equal(judgeOneSession({ ...o, oneRecalled: false }, {}).code, 'FACT_NOT_RECALLED_ONE_SESSION');
  assert.equal(judgeOneSession({ ...o, oneMs: [-1, ...one.slice(1)], lightRefusals: 1 }, {}).code, 'LIGHT_PROFILE_TOOL_CALL_REFUSED_A_TURN');
});

test('c. permissive-profile: pass, or which side failed with its error class', () => {
  const d = {}, m = {};
  assert.equal(judgePermissive({ noToolsAnswered: true, withToolsAnswered: true }, {}, {}).code, 'PERMISSIVE_PROFILE_WORKS');
  assert.equal(judgePermissive({ noToolsAnswered: true, withToolsAnswered: false, withToolsError: { type: 'LanguageModelError', case: 'unsupported', domain: 'X', code: 1 } }, m, d).code, 'PERMISSIVE_PROFILE_WORKS_WITHOUT_TOOLS_ONLY');
  assert.equal(m.withToolsErrorNsCode, 1); assert.equal(d.withToolsErrorType, 'LanguageModelError');
  assert.equal(judgePermissive({}, {}, {}).code, 'PERMISSIVE_PROFILE_FAILS');
});

test('d. guided-light: counts per variant and kind; the guided program alone failing leaves its variant unmeasured', () => {
  const full = {}; for (const v of ['memory', 'bare', 'guided']) for (const k of ['fact', 'current', 'reasoning']) { full[`${v}|${k}|asked`] = 5; full[`${v}|${k}|right`] = 2; full[`${v}|${k}|typed`] = 3; }
  const m = {}; lightCounts(full, ['memory', 'bare', 'guided'], m);
  assert.equal(m.memoryFactAsked, 5); assert.equal(m.guidedCurrentTyped, 3); assert.equal(m.bareReasoningPlain, 0); assert.equal(m.memoryErrors, 0);
  assert.deepEqual(judgeGuided(m, true), { status: 'pass', code: 'MEASURED' });
  assert.equal(judgeGuided(m, false).code, 'GUIDED_DOES_NOT_COMPILE_OR_RUN');
  assert.equal(judgeGuided({ ...m, bareFactAsked: 4 }, true).code, 'APPLE_CALLS_FAILED');
});

test('e. fresh-field: right per description and side', () => {
  const rows = [...['today', 'candidate'].flatMap(desc => [...Array(6)].map((_, i) => ({ desc, side: 'fresh', value: desc === 'candidate' || i < 2 }))),
    ...['today', 'candidate'].flatMap(desc => [...Array(6)].map(() => ({ desc, side: 'stale', value: false })))];
  const m = freshCounts(rows);
  assert.deepEqual([m.todayFreshRight, m.candidateFreshRight, m.todayStaleRight, m.candidateStaleRight, m.errors], [2, 6, 6, 6, 0]);
  assert.deepEqual(judgeFresh(m, 6), { status: 'pass', code: 'MEASURED' });
  assert.equal(judgeFresh(freshCounts([...rows.slice(1), { desc: 'today', side: 'fresh', value: null }]), 6).code, 'APPLE_CALLS_FAILED');
});

test('f. decide-warm: three ways timed, values matched with today’s', () => {
  const o = { asks: 10, freshMs: Array(10).fill(2100), keptMs: Array(10).fill(900), warmMs: Array(10).fill(1500), keptMatches: 10, warmMatches: 10, keptCount: 20 };
  const m = {}; assert.deepEqual(judgeDecideWarm(o, m), { status: 'pass', code: 'MEASURED' });
  assert.deepEqual([m.freshMedianMs, m.keptMedianMs, m.warmMedianMs], [2100, 900, 1500]);
  assert.equal(judgeDecideWarm({ ...o, keptMatches: 9 }, {}).code, 'KEPT_VALUES_DIFFER');
  assert.equal(judgeDecideWarm({ ...o, warmMs: [-1, ...o.warmMs.slice(1)] }, {}).code, 'SOME_DECISIONS_FAILED');
});

test('g. qwen-contention: alone against alongside the decision', () => {
  const r = judgeQwen([1200, 1150, 1300, 1250, 1220], [7600, 7000, 7400, 7900, 7300], [2100, 2050, 2200, 2000, 2150]);
  assert.equal(r.code, 'MEASURED'); assert.equal(r.metrics.aloneMedianMs, 1220); assert.equal(r.metrics.togetherMedianMs, 7400); assert.equal(r.metrics.contentionMedianMs, 6180);
  assert.equal(judgeQwen([null, 1, 2, 3, 4], [1, 2, 3, 4, 5], []).code, 'QWEN_GAVE_NO_WORDS');
});

test('standalone parts on a fake Mac: run and judged; a spelling that does not compile is named; Linux is not run', async () => {
  const runs = {
    'switch-real-main': { outcome: 'ran', historyTurns: 12, historyFailed: 0, toolCalls: 0, stayMs: [1, 2, 3, 4, 5], switchMs: [1, 2, 3, 4, 5], instrLineMs: [1, 2, 3, 4, 5], promptLineMs: [1, 2, 3, 4, 5], stayRecalled: true, switchRecalled: true, instrLineRecalled: true, promptLineRecalled: true },
    'one-session-transcript': { outcome: 'ran', turns: 10, twoMs: Array(10).fill(5), oneMs: Array(10).fill(4), twoRecalled: true, oneRecalled: true, lightRefusals: 0, toolCalls: 0 },
    'permissive-profile-main': { outcome: 'ran', noToolsAnswered: true, withToolsAnswered: true, noToolsMs: 300, withToolsMs: 320 },
    'decide-warm-array': { outcome: 'model-unavailable' },
  };
  const mac = fakeMac({ results: runs, compileError: f => (f.endsWith('one-session-array.swift') ? { line: 120, message: "value of type 'Profile' has no member 'historyTransform'" } : null) });
  const ctx = ctxOf(mac);
  const a = await runSwitchReal(ctx); assert.equal(a.code, 'MEASURED'); numbersOnly(clean('afm3-switch-real', a));
  const b = await runOneSession(ctx); assert.equal(b.code, 'MEASURED'); assert.equal(b.metrics.variantUsed, 2); assert.equal(b.metrics.arrayCompiled, false);
  assert.equal(b.detail.arrayErrorKind, 'NO_MEMBER', 'the first spelling’s failure is kept as evidence');
  assert.equal((await runPermissive(ctx)).code, 'PERMISSIVE_PROFILE_WORKS');
  assert.deepEqual([(await runDecideWarm(ctx)).status, (await runDecideWarm(ctx)).code], ['not-run', 'AFM_UNAVAILABLE'], 'never a guess');
  const broken = fakeMac({ compileError: () => ({ line: 90, message: "cannot find 'Instructions' in scope" }) });
  const c = await runPermissive(ctxOf(broken)); assert.equal(c.code, 'DOES_NOT_COMPILE'); assert.equal(c.detail.errorKind, 'CANNOT_FIND');
  assert.deepEqual(await runSwitchReal({ ...ctx, platform: 'linux' }), { status: 'not-run', code: 'PLATFORM' });
  assert.equal((await runSwitchReal({ ...ctx, afm3Text: undefined, app: { LIGHT: 'x' } })).code, 'APP_CODE_NOT_READ');
});

test('d on a fake Mac: the text variants are counted even when the guided program does not compile', async () => {
  const counts = {}; for (const v of ['memory', 'bare']) for (const k of ['fact', 'current', 'reasoning']) { counts[`${v}|${k}|asked`] = 5; counts[`${v}|${k}|wrong`] = 5; }
  const mac = fakeMac({ results: { 'guided-light-text': { outcome: 'ran', samples: 5, ...counts, memoryFirstMs: [500, 520], bareFirstMs: [450] } },
    compileError: f => (f.endsWith('guided-light-guided.swift') ? { line: 200, message: "value of type 'LanguageModelSession' has no member 'streamResponse'" } : null) });
  const r = await runGuided(ctxOf(mac));
  assert.equal(r.code, 'GUIDED_DOES_NOT_COMPILE_OR_RUN'); assert.equal(r.metrics.memoryFactWrong, 5); assert.equal(r.metrics.memoryFirstMedianMs, 510);
  assert.equal(r.detail.guidedErrorKind, 'NO_MEMBER'); numbersOnly(clean('afm3-guided-light', r));
  assert.ok(Object.keys(clean('afm3-guided-light', r).metrics).length <= 64);
});

test('e and g through a fake launcher: the app’s decide; Qwen not loaded is not run', async () => {
  const decided = [];
  const fetchImpl = async (url, init) => {
    const b = init?.body ? JSON.parse(init.body) : {};
    if (String(url).endsWith('/tai/native/invoke')) {
      const result = b.op === 'availability' ? { state: 'available' } : { values: { needs_fresh_information: FRESH_QUESTIONS.includes(b.args.prompt) && /changed since you were trained/.test(JSON.stringify(b.args.schema)) }, ms: 5 };
      if (b.op === 'decide') decided.push([b.args.temperature, b.args.instructions === text.instructions]);
      return new Response(JSON.stringify({ t: 'result', result }) + '\n');
    }
    if (String(url).endsWith('/tai/local/status')) return Response.json({ state: 'stopped' });
    return Response.json({});
  };
  const ctx = { root: KIT_ROOT, platform: 'darwin', fetchImpl, afm3Text: text };
  const e = await runFreshField(ctx);
  assert.equal(e.code, 'MEASURED'); assert.equal(e.metrics.candidateFreshRight, 18); assert.equal(e.metrics.todayFreshRight, 0); assert.equal(e.metrics.candidateStaleRight, 18);
  assert.equal(decided.length, 72); assert.ok(decided.every(([t, same]) => t === 0 && same), 'temperature 0, the app’s instructions');
  numbersOnly(clean('afm3-fresh-field', e));
  assert.deepEqual(await runQwenContention(ctx), { status: 'not-run', code: 'QWEN_NOT_LOADED' });
  assert.equal((await runQwenContention({ ...ctx, fetchImpl: async () => { throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } }); } })).code, 'LOCAI_NOT_RUNNING');
  assert.ok(!JSON.stringify(e).includes(LOCKER));
});

// ── v6.8.8 P1b item 0: afm3-permissive-split ────────────────────────────────────────────────────────────────────────
test('c2. permissive-split: four programs, each writing its result before and after every ask', () => {
  const p = permissiveSplitPrograms();
  assert.deepEqual(Object.keys(p), [...SPLIT_VARIANTS]);
  assert.deepEqual(SPLIT_VARIANTS.map(v => p[v].length), [1, 1, 2, 2], 'the dynamic-instructions session is tried in two spellings');
  for (const v of ['profileBare', 'profileTool']) assert.match(p[v][0].body, /\.model\(PERMISSIVE\)/);
  assert.doesNotMatch(p.profileBare[0].body, /afm3SplitTool\(calls\)/); assert.match(p.profileTool[0].body, /Instructions\("Answer briefly\."\)\n\s+tool\n/);
  for (const v of ['dynamicBare', 'dynamicTool']) {
    assert.match(p[v][0].body, /struct AFM3Split: DynamicInstructions \{[\s\S]*var body: some DynamicInstructions \{[\s\S]*if mode\.current == "on" \{/);
    assert.match(p[v][0].body, /LanguageModelSession\(model: PERMISSIVE, dynamicInstructions: AFM3Split\(mode: mode(, tool: tool)?\)\)\n/);
    assert.match(p[v][1].body, /dynamicInstructions: AFM3Split\(mode: mode(, tool: tool)?\), history: \[Transcript\.Entry\]\(\)\)/);
    assert.match(p[v][0].body, /"off", PLAIN_ASK[\s\S]*mode\.set\("on"\)[\s\S]*"on", SECOND_ASK/, 'the conditional block is switched between the two asks');
  }
  assert.match(p.dynamicTool[0].body, /Instructions\("Working state: planning\."\)\n\s+tool\n/, 'the tool rides in the conditional block');
  for (const prog of Object.values(p).flat()) {
    assert.match(prog.body, /let PERMISSIVE = SystemLanguageModel\(guardrails: \.permissiveContentTransformations\)/);
    assert.match(prog.body, /out\[key \+ "Started"\] = true\n\s+afm2Emit\(out\)/, 'a hang names the ask it hung in');
    assert.match(prog.body, /out\["opening"\] = true\n\s+afm2Emit\(out\)/); assert.match(prog.body, /out\["done"\] = true\n\s+afm2Emit\(out\)/);
  }
});

test('c2. permissive-split: a verdict per variant (pass, the error class, or the ask it timed out in) and the route they prove', () => {
  const ran = (o, x = {}) => ({ compiled: true, ran: true, runMs: 900, timedOut: false, exit: 0, out: { outcome: 'ran', opening: true, opened: true, ...o }, ...x });
  const m = {}, d = {};
  assert.equal(splitVerdict('profileBare', ran({ plainStarted: true, plainAnswered: true, plainFirstMs: 410, plainCorrect: true, done: true }), m, d), 'PASS');
  assert.deepEqual([m.profileBarePlainFirstMs, m.profileBarePlainAnswered, m.profileBareOpened, m.profileBareTimedOut], [410, true, true, false]);
  // The afm-3 hang, now named: the program wrote "plainStarted" and was stopped at its limit.
  assert.equal(splitVerdict('profileTool', ran({ plainStarted: true, done: false }, { timedOut: true, exit: null }), m, d), 'TIMED_OUT_IN_PLAIN');
  assert.equal(m.profileToolTimedOut, true); assert.equal(m.profileToolPlainAnswered, false);
  assert.equal(splitVerdict('profileTool', ran({ opened: undefined }, { timedOut: true }), {}, {}), 'TIMED_OUT_OPENING');
  assert.equal(splitVerdict('profileTool', { compiled: true, ran: false, timedOut: true, runCode: 'RUN_TIMED_OUT' }, {}, {}), 'TIMED_OUT_BEFORE_ANY_OUTPUT');
  assert.equal(splitVerdict('profileBare', { compiled: true, ran: false, timedOut: false, runCode: 'RUN_EXIT_134' }, {}, {}), 'RUN_EXIT_134');
  const m2 = {}, d2 = {};
  assert.equal(splitVerdict('dynamicTool', ran({ offStarted: true, offAnswered: true, offFirstMs: 500, onStarted: true, onAnswered: true, onFirstMs: 900, toolStarted: true, toolAnswered: false, toolError: { type: 'FoundationModels.LanguageModelError', case: 'unsupportedFeature', domain: 'X', code: 1 }, toolCalls: 0, done: true }), m2, d2), 'ERROR_IN_TOOL');
  assert.deepEqual([m2.dynamicToolOffFirstMs, m2.dynamicToolOnFirstMs, m2.dynamicToolToolErrorNsCode, m2.dynamicToolToolCalls], [500, 900, 1, 0]);
  assert.equal(d2.dynamicToolToolErrorType, 'FoundationModels.LanguageModelError');
  assert.equal(splitVerdict('dynamicBare', ran({ offStarted: true, offAnswered: true, onStarted: true }), {}, {}), 'STOPPED_IN_ON', 'ended without finishing and without a time-out');
  assert.equal(splitVerdict('dynamicBare', { compiled: true, ran: true, out: { outcome: 'model-unavailable' } }, {}, {}), 'MODEL_UNAVAILABLE');
  const all = (o = {}) => ({ profileBare: 'PASS', profileTool: 'PASS', dynamicBare: 'PASS', dynamicTool: 'PASS', ...o });
  assert.deepEqual(judgeSplit(all()), { status: 'pass', code: 'ALL_FOUR_WORK' });
  assert.deepEqual(judgeSplit(all({ dynamicBare: 'DOES_NOT_COMPILE', dynamicTool: 'DOES_NOT_COMPILE' })), { status: 'fail', code: 'PROFILE_ROUTE_WORKS_ONLY' });
  assert.equal(judgeSplit(all({ profileBare: 'TIMED_OUT_IN_PLAIN', profileTool: 'TIMED_OUT_IN_PLAIN' })).code, 'DYNAMIC_INSTRUCTIONS_ROUTE_WORKS_ONLY');
  assert.equal(judgeSplit(all({ profileTool: 'TIMED_OUT_IN_PLAIN', dynamicTool: 'ERROR_IN_TOOL' })).code, 'BOTH_WORK_WITHOUT_TOOLS_ONLY');
  assert.equal(judgeSplit(all({ profileTool: 'TIMED_OUT_IN_PLAIN', dynamicBare: 'ERROR_IN_ON', dynamicTool: 'ERROR_IN_ON' })).code, 'PROFILE_WORKS_WITHOUT_TOOLS_ONLY');
  assert.equal(judgeSplit(all({ profileBare: 'X', profileTool: 'X', dynamicTool: 'ERROR_IN_TOOL' })).code, 'DYNAMIC_INSTRUCTIONS_WORK_WITHOUT_TOOLS_ONLY');
  assert.equal(judgeSplit({ profileBare: 'TIMED_OUT_OPENING', profileTool: 'TIMED_OUT_OPENING', dynamicBare: 'DOES_NOT_COMPILE', dynamicTool: 'DOES_NOT_COMPILE' }).code, 'NO_PERMISSIVE_ROUTE_WORKS');
  assert.deepEqual(judgeSplit(all({ dynamicTool: 'MODEL_UNAVAILABLE' })), { status: 'not-run', code: 'AFM_UNAVAILABLE' }, 'never a guess');
});

test('c2 on a fake Mac: each variant runs by itself under a 20 s limit; one that hangs or does not compile leaves the others judged', async () => {
  const good = (asks, x = {}) => ({ outcome: 'ran', opening: true, opened: true, done: true, ...Object.fromEntries(asks.flatMap(a => [[`${a}Started`, true], [`${a}Answered`, true], [`${a}FirstMs`, 400], [`${a}Correct`, true]])), ...x });
  const timeouts = [];
  const results = { 'permissive-split-profileBare-main': good(['plain']), 'permissive-split-dynamicBare-history': good(['off', 'on']), 'permissive-split-dynamicTool-history': good(['off', 'on', 'tool'], { toolCalls: 1 }) };
  const base = fakeMac({ results, compileError: f => (/dynamic(Bare|Tool)-short\.swift$/.test(f) ? { line: 140, message: "missing argument label 'history:' in call" } : null) });
  // profile-tool hangs: its result so far is on stdout and the run is stopped at the limit.
  const exec = (cmd, args, opts) => {
    if (cmd.endsWith('permissive-split-profileTool-main')) { timeouts.push(opts?.timeout); return { status: null, signal: 'SIGTERM', error: { code: 'ETIMEDOUT' }, stdout: `${RESULT_TAG}${JSON.stringify({ outcome: 'ran', done: false, opening: true })}\n${RESULT_TAG}${JSON.stringify({ outcome: 'ran', done: false, opening: true, opened: true, plainStarted: true })}\n`, stderr: '' }; }
    if (!cmd.startsWith('xcrun')) timeouts.push(opts?.timeout);
    return base.exec(cmd, args, opts);
  };
  const r = await runPermissiveSplit(ctxOf({ exec }));
  assert.deepEqual([r.status, r.code], ['fail', 'DYNAMIC_INSTRUCTIONS_ROUTE_WORKS_ONLY']);
  assert.deepEqual([r.detail.profileBare, r.detail.profileTool, r.detail.dynamicBare, r.detail.dynamicTool], ['PASS', 'TIMED_OUT_IN_PLAIN', 'PASS', 'PASS']);
  assert.deepEqual(timeouts, [20_000, 20_000, 20_000, 20_000], 'each program has its own 20 s limit');
  assert.deepEqual([r.metrics.dynamicBareSpellingUsed, r.metrics.dynamicBareShortCompiled, r.metrics.dynamicToolToolCalls, r.metrics.profileToolTimedOut, r.metrics.profileBarePass, r.metrics.profileToolPass], [2, false, 1, true, true, false]);
  assert.equal(r.detail.dynamicBareShortErrorKind, 'ARGUMENT_LABEL', 'the first spelling’s failure is kept as evidence');
  const c = clean('afm3-permissive-split', r); numbersOnly(c);
  assert.ok(Object.keys(r.metrics).length <= 64, `${Object.keys(r.metrics).length} metrics fit the receipt`);
  assert.equal(c.detail.profileTool, 'TIMED_OUT_IN_PLAIN');
  // All four pass; nothing compiles; Linux is not run.
  const allGood = fakeMac({ results: { 'permissive-split-profileBare-main': good(['plain']), 'permissive-split-profileTool-main': good(['plain', 'tool'], { toolCalls: 1 }), 'permissive-split-dynamicBare-short': good(['off', 'on']), 'permissive-split-dynamicTool-short': good(['off', 'on', 'tool'], { toolCalls: 1 }) } });
  const ok = await runPermissiveSplit(ctxOf(allGood)); assert.deepEqual([ok.status, ok.code], ['pass', 'ALL_FOUR_WORK']); assert.ok(Object.keys(ok.metrics).length <= 64);
  const none = await runPermissiveSplit(ctxOf(fakeMac({ compileError: () => ({ line: 90, message: "cannot find type 'DynamicInstructions' in scope" }) })));
  assert.equal(none.code, 'NO_PERMISSIVE_ROUTE_WORKS'); assert.equal(none.detail.dynamicTool, 'DOES_NOT_COMPILE'); assert.equal(none.detail.dynamicToolHistoryErrorKind, 'CANNOT_FIND');
  assert.deepEqual(await runPermissiveSplit({ ...ctxOf(allGood), platform: 'linux' }), { status: 'not-run', code: 'PLATFORM' });
});

test('h. about-ty (Gate A items 0 and 3): two descriptions on both question sets; a declined decision is counted, never a failure', async () => {
  const { runAboutTy, aboutTyCounts, judgeAboutTy, declined } = await import('./probes/afm3-steps.mjs');
  const { ABOUT_TY_QUESTIONS, NOT_ABOUT_TY_QUESTIONS, ABOUT_TY_FIELD, ABOUT_TY_CANDIDATE_DESCRIPTION, ABOUT_TY_CONTROL_QUESTION, TY_GUARDRAILS, schemaWithAboutTy } = await import('./probes/afm3-lib.mjs');
  assert.equal(ABOUT_TY_QUESTIONS.length, 6); assert.equal(NOT_ABOUT_TY_QUESTIONS.length, 6);
  assert.equal(ABOUT_TY_CANDIDATE_DESCRIPTION, 'True if the question asks about Ty himself or something of his: what he owns, uses, is making or planning, his people, his routines, or what he told you. False for general knowledge, current events, or questions about TIA.', "Ty's wording, exactly");
  assert.deepEqual(schemaWithAboutTy(text.schema).fields.map(f => f.name), [...text.schema.fields.map(f => f.name), 'about_ty'], 'the field is added last; the app’s fields are untouched');
  assert.ok(!app.ROUTER_SCHEMA.fields.some(f => f.name === 'about_ty'), 'the app does not carry the field: item 3 waits for a description that gets the about side right');
  const sent = [];
  // A fake model. Today's description misses the first, second and fifth about-Ty question; the candidate gets all six.
  // The control question is declined whenever the field is in the schema, and answered without it.
  const fetchImpl = async (url, init) => {
    const b = init?.body ? JSON.parse(init.body) : {};
    if (b.op === 'availability') return new Response(JSON.stringify({ t: 'result', result: { state: 'available' } }) + '\n');
    sent.push(b.args);
    const q = b.args.prompt, field = b.args.schema.fields.find(f => f.name === 'about_ty'), cand = field?.description === ABOUT_TY_CANDIDATE_DESCRIPTION;
    if (q === ABOUT_TY_CONTROL_QUESTION && field) return new Response(JSON.stringify({ t: 'error', code: 'apple-model-error', message: 'May contain sensitive content' }) + '\n');
    const i = ABOUT_TY_QUESTIONS.indexOf(q), about = i >= 0 && (cand || ![0, 1, 4].includes(i));
    return new Response(JSON.stringify({ t: 'result', result: { values: { ...(field ? { about_ty: about } : {}), needs_fresh_information: FRESH_QUESTIONS.includes(q) }, ms: 1100, guardrails: b.args.guardrails ?? 'default' } }) + '\n');
  };
  const r = await runAboutTy({ root: KIT_ROOT, platform: 'darwin', fetchImpl, afm3Text: text });
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED_SOME_DECLINED', 'declined decisions are counted; the part still measures');
  const m = r.metrics;
  assert.deepEqual([m.todayAboutRight, m.candidateAboutRight, m.todayOtherRight, m.candidateOtherRight], [9, 18, 15, 15]);
  assert.deepEqual([m.todayAbout1Right, m.todayAbout3Right, m.candidateAbout1Right, m.todayOtherAsked], [0, 3, 3, 15]);
  assert.deepEqual([m.todayFreshRight, m.candidateFreshRight, m.todayStaleRight, m.candidateStaleRight], [15, 15, 18, 18]);
  // The control question is the sixth "other" question and the first "fresh" one: declined three times in each, under each description.
  assert.deepEqual([m.todayOther6Refused, m.candidateOther6Refused, m.todayFresh1Refused, m.candidateFresh1Refused, m.refused, m.errors], [3, 3, 3, 3, 12, 0]);
  assert.equal(m.todayOther1Refused, undefined, 'a question never declined has no key');
  assert.deepEqual([m.controlPermissiveAnswered, m.controlPermissiveRefused, m.controlDefaultAnswered, m.controlDefaultRefused], [3, 0, 3, 0], 'without the field the same question is answered, both ways');
  assert.equal(sent.length, 150, '144 decisions (24 questions, two descriptions, three times) and 6 control asks');
  const main = sent.filter(a => a.schema.fields.some(f => f.name === 'about_ty'));
  assert.equal(main.length, 144); assert.ok(main.every(a => a.temperature === 0 && a.instructions === text.instructions && a.guardrails === TY_GUARDRAILS && a.schema.fields.at(-1).name === 'about_ty'));
  assert.equal(main.filter(a => a.schema.fields.at(-1).description === ABOUT_TY_FIELD.description).length, 72);
  assert.deepEqual(sent.filter(a => !a.schema.fields.some(f => f.name === 'about_ty')).map(a => a.guardrails ?? 'default'), ['permissive-content-transformations', 'default', 'permissive-content-transformations', 'default', 'permissive-content-transformations', 'default']);
  numbersOnly(clean('afm3-about-ty', r)); assert.ok(Object.keys(clean('afm3-about-ty', r).metrics).length <= 64, String(Object.keys(clean('afm3-about-ty', r).metrics).length));
  // Declined or failed.
  assert.ok(declined({ ok: false, code: 'guardrail-refusal' })); assert.ok(declined({ ok: false, code: 'apple-model-error', message: 'May contain sensitive content' })); assert.ok(!declined({ ok: false, code: 'timeout', message: '' })); assert.ok(!declined({ ok: true }));
  assert.equal(judgeAboutTy(aboutTyCounts([{ desc: 'today', set: 'about', q: 0, about: null, fresh: null, refused: false }])).code, 'APPLE_CALLS_FAILED', 'a call that failed some other way is not a measurement');
  assert.equal(judgeAboutTy(aboutTyCounts([{ desc: 'today', set: 'about', q: 0, about: true, fresh: false, refused: false }])).code, 'MEASURED');
  assert.equal((await runAboutTy({ root: KIT_ROOT, platform: 'linux' })).code, 'PLATFORM');
});
