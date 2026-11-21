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
import { AFM3_PRELUDE, appCode, stageText, schemaWith, CANDIDATE_DESCRIPTION, FRESH_QUESTIONS, STALE_QUESTIONS, LOCKER, SYNTHETIC_MEMORIES,
  switchRealProgram, oneSessionPrograms, permissiveProgram, guidedTextProgram, guidedSchemaProgram, decideWarmPrograms } from './probes/afm3-lib.mjs';
import { judgeSwitchReal, judgeOneSession, judgePermissive, judgeGuided, lightCounts, freshCounts, judgeFresh, judgeDecideWarm, judgeQwen,
  runSwitchReal, runOneSession, runPermissive, runGuided, runFreshField, runDecideWarm, runQwenContention } from './probes/afm3-steps.mjs';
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

test('the stage: setup steps, then the seven parts, each with its module', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['afm-3'], ['kit-self-check', 'os-build', 'locai-launcher', 'native-apps-build', 'senses-sdk27-build',
    'afm3-switch-real', 'afm3-one-session', 'afm3-permissive-profile', 'afm3-guided-light', 'afm3-fresh-field', 'afm3-decide-warm', 'afm3-qwen-contention']);
  for (const id of list.stages['afm-3'].filter(s => s.startsWith('afm3-'))) { assert.ok(existsSync(join(KIT_ROOT, list.probes[id].module)), id); assert.equal(list.probes[id].detail, true); }
});

test("the programs are complete and carry the app's own text; probe text is synthetic", () => {
  assert.equal(text.tools.length, 8, 'eight tool declarations, from appleToolList over the fixture snapshot');
  assert.deepEqual(text.tools.slice(0, 3).map(d => d.name), ['calendar_read', 'spotlight_search', 'projects_files_list'], "LocAI's own read senses first");
  assert.deepEqual(text.lines, [app.workingGuidance('conversation'), app.workingGuidance('planning')]);
  assert.ok(text.prompts.memory.fact.includes(SYNTHETIC_MEMORIES[0]) && !text.prompts.bare.fact.includes(SYNTHETIC_MEMORIES[0]));
  assert.ok(text.prompts.memory.fact.includes(app.APPLE_EXIT_LINE) && !text.prompts.guided.fact.includes(app.APPLE_EXIT_LINE), 'the guided variant has no hand-up line');
  const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
  const progs = [switchRealProgram(text), ...oneSessionPrograms(text), permissiveProgram(), guidedTextProgram(text), guidedSchemaProgram(text), ...decideWarmPrograms(text)];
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
  assert.notEqual(app.ROUTER_SCHEMA.fields.find(f => f.name === 'needs_fresh_information').description, CANDIDATE_DESCRIPTION, "the app's schema is unchanged");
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
