// v6.8.8 Block P, P0 — stage afm-2 (scripts/probe/probes/afm2-lib.mjs, afm2-steps.mjs) with a fake toolchain and a fake
// LocAI Senses: each case is its own program; a compile error names its line and kind; each case's pass and fail codes;
// the private-cloud step asks first and spends nothing without a yes; the picture-compare step reads numbers only; every
// result survives the receipt's sanitizer with numbers, true/false and codes only. Swift is compiled only on Ty's Mac.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CASES, PRELUDE_LINES, RESULT_TAG, programSource, firstCompileError, errorKind, resultOf, compileAndRun } from './probes/afm2-lib.mjs';
import { runCase, runModifiers, runPcc, runCompare, compareResult, sensesPcc, PCC_ASK, COMPARE_FIELDS, COMPARE_ASK } from './probes/afm2-steps.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';
import { PCC_PROFILE_CHECK_LINES, PCC_PROFILE_CHECK_SOURCE } from '../tai-native/build.mjs';

const METRIC = /^[a-z][a-zA-Z0-9_]{0,47}$/;
/** A fake Mac: SDK 27.2; swiftc compiles unless `compileError(file)` says otherwise; a built program prints `results[name]`. */
function fakeMac({ results = {}, compileError = () => null, sdk = '27.2' } = {}) {
  const calls = [];
  const exec = (cmd, args) => {
    calls.push([cmd, ...args]);
    if (cmd === 'xcrun' && args[0] === '--show-sdk-version') return { status: 0, stdout: `${sdk}\n`, stderr: '' };
    if (cmd === 'xcrun' && args[0] === 'swiftc') {
      const file = args.at(-1), err = compileError(file);
      return err ? { status: 1, stdout: '', stderr: `${file}:${err.line}:7: error: ${err.message}\n${file}:${err.line + 3}:1: error: another\n` } : { status: 0, stdout: '', stderr: '' };
    }
    const name = cmd.split('/').pop();
    const out = results[name];
    return out === undefined ? { status: 1, stdout: '', stderr: 'crash' } : { status: 0, stdout: `noise\n${RESULT_TAG}${JSON.stringify(out)}\n`, stderr: '' };
  };
  return { exec, calls };
}
const ctxOf = (mac, o = {}) => ({ root: mkdtempSync(join(tmpdir(), 'afm2-')), platform: 'darwin', exec: mac.exec, ...o });
const clean = (id, r) => sanitizeResult(id, r, { allowDetail: true });

test('every case is its own complete program: the prelude, its body, and @main; no unfilled placeholders', () => {
  assert.deepEqual(Object.keys(CASES), ['tools-per-profile', 'modifiers', 'tool-call-hook', 'history-transform', 'continuity', 'switch-cost', 'picture-in-session', 'pcc-as-model']);
  assert.deepEqual(CASES.modifiers.map(v => v.id), ['temperature', 'reasoningLight', 'reasoningDeep', 'model']);
  for (const [id, variants] of Object.entries(CASES)) for (const v of variants) {
    const src = programSource(v.body);
    assert.match(src, /^import Foundation\nimport FoundationModels\n/, id);
    assert.match(src, /@main struct AFM2Case/, id);
    assert.match(src, /func afm2Run\(\) async/, id);
    assert.doesNotMatch(src, /\$\{|undefined/, `${id}/${v.id}`);
    assert.equal(src.split('\n').slice(0, PRELUDE_LINES).join('\n') + '\n', src.slice(0, src.split('\n').slice(0, PRELUDE_LINES).join('\n').length + 1));
  }
  // Synthetic prompts only: nothing reads speech, the camera, memory or a file.
  const all = Object.values(CASES).flat().map(v => v.body).join('\n');
  assert.doesNotMatch(all, /AVCapture|SFSpeech|FileManager|contentsOf|URL\(/);
  // The documented spellings each case is about.
  assert.match(CASES['tools-per-profile'][0].body, /Instructions\([^)]*\)\n\s+tool\n/);
  assert.match(CASES['tool-call-hook'][0].body, /\.onToolCall \{ _ in/);
  assert.match(CASES['history-transform'][0].body, /\.historyTransform \{ history in/);
  assert.match(CASES['pcc-as-model'][0].body, /\.model\(PrivateCloudComputeLanguageModel\(\)\)/);
  assert.match(CASES['picture-in-session'][0].body, /Attachment<ImageAttachmentContent>\(image\)/);
});

test('a compile error is named by its line (in the program and in the case body), its kind and its message', () => {
  const out = `/x/afm-2/modifiers-model.swift:${PRELUDE_LINES + 4}:57: error: value of type 'LanguageModelSession.Profile' has no member 'model'\n/x/afm-2/modifiers-model.swift:60:1: error: other`;
  assert.deepEqual(firstCompileError(out, 'modifiers-model.swift'), { line: PRELUDE_LINES + 4, col: 57, bodyLine: 4, kind: 'NO_MEMBER', message: "value of type 'LanguageModelSession.Profile' has no member 'model'", errors: 2 });
  assert.equal(errorKind("cannot find 'PrivateCloudComputeLanguageModel' in scope"), 'CANNOT_FIND');
  assert.equal(errorKind('incorrect argument label in call'), 'ARGUMENT_LABEL');
  assert.equal(errorKind("contextual closure type '(Transcript) -> Transcript' expects 1 argument, but 2 were used in closure body"), 'CLOSURE_SHAPE');
  assert.equal(errorKind("cannot convert value of type '[Transcript.Entry]' to closure result type 'Transcript'"), 'TYPE_MISMATCH');
  assert.equal(firstCompileError('nothing'), null);
  assert.deepEqual(resultOf(`a\n${RESULT_TAG}{"outcome":"ran"}\n`), { outcome: 'ran' });
  assert.equal(resultOf(`${RESULT_TAG}[1]`), null); assert.equal(resultOf('x'), null);
});

test('one case that does not compile fails alone, with the evidence the planner needs', async () => {
  const mac = fakeMac({ compileError: f => (f.includes('tool-call-hook') ? { line: PRELUDE_LINES + 25, message: "contextual closure type '() throws -> Void' expects 0 arguments, but 1 was used in closure body" } : null),
    results: { 'continuity-main': { outcome: 'ran', t3Answered: true, recalled: true, countBefore: 5, countAfter: 7, t3Ms: 900 } } });
  const ctx = ctxOf(mac);
  const hook = await runCase(ctx, 'tool-call-hook');
  assert.equal(hook.status, 'fail'); assert.equal(hook.code, 'DOES_NOT_COMPILE');
  assert.deepEqual([hook.metrics.compiled, hook.metrics.errorLine, hook.metrics.errorBodyLine, hook.metrics.errorCol, hook.metrics.errors], [false, PRELUDE_LINES + 25, 25, 7, 2]);
  assert.equal(hook.detail.errorKind, 'CLOSURE_SHAPE'); assert.match(hook.detail.error, /expects 0 arguments/);
  const kept = clean('afm2-tool-call-hook', hook);
  assert.equal(kept.detail.errorKind, 'CLOSURE_SHAPE'); assert.equal(kept.metrics.errorBodyLine, 25);
  const cont = await runCase(ctx, 'continuity');
  assert.deepEqual([cont.status, cont.code, cont.metrics.countBefore, cont.metrics.countAfter, cont.metrics.recalled], ['pass', 'FACT_RECALLED_ACROSS_SWITCH', 5, 7, true]);
  // The program and its compiler output stay on the Mac, in the probe's own log folder.
  assert.match(readFileSync(join(ctx.root, '.locai/probe/logs/afm-2/tool-call-hook-main.swift'), 'utf8'), /onToolCall/);
});

test('continuity: a lost fact, a reset history and a failed turn each have their code', async () => {
  const run = async out => runCase(ctxOf(fakeMac({ results: { 'continuity-main': { outcome: 'ran', t3Answered: true, ...out } } })), 'continuity');
  assert.equal((await run({ recalled: false, countBefore: 5, countAfter: 7 })).code, 'FACT_LOST_ACROSS_SWITCH');
  assert.equal((await run({ recalled: true, countBefore: 5, countAfter: 2 })).code, 'HISTORY_RESET_BY_SWITCH');
  const failed = await runCase(ctxOf(fakeMac({ results: { 'continuity-main': { outcome: 'ran', t3Answered: false, t3Error: { type: 'FoundationModels.LanguageModelSession.GenerationError', case: 'rateLimited', domain: 'x', code: 3 } } } })), 'continuity');
  assert.equal(failed.code, 'TURN_AFTER_SWITCH_FAILED'); assert.equal(failed.metrics.recallErrorNsCode, 3); assert.equal(failed.detail.recallErrorCase, 'rateLimited');
  assert.equal((await runCase(ctxOf(fakeMac({ results: { 'continuity-main': { outcome: 'model-unavailable' } } })), 'continuity')).code, 'AFM_UNAVAILABLE');
  assert.equal((await runCase(ctxOf(fakeMac({})), 'continuity')).code, 'RUN_EXIT_1');
  assert.equal((await runCase(ctxOf(fakeMac({ sdk: '26.5' })), 'continuity')).code, 'SDK_27_REQUIRED');
  assert.equal((await runCase({ ...ctxOf(fakeMac({})), platform: 'linux' }, 'continuity')).code, 'PLATFORM');
});

test('tools-per-profile, tool-call-hook, history-transform, switch-cost and picture-in-session judge their numbers', async () => {
  const one = async (id, out, mac = {}) => runCase(ctxOf(fakeMac({ results: { [`${id}-${CASES[id][0].id}`]: { outcome: 'ran', ...out } }, ...mac })), id);
  let r = await one('tools-per-profile', { aAnswered: true, callsA: 1, codeInA: true, bAnswered: true, callsB: 0, codeInB: false });
  assert.deepEqual([r.status, r.code], ['pass', 'TOOL_ONLY_IN_FIRST_PROFILE']);
  assert.equal((await one('tools-per-profile', { aAnswered: true, callsA: 1, codeInA: true, bAnswered: true, callsB: 1, codeInB: true })).code, 'TOOL_CALLED_IN_SECOND_PROFILE');
  assert.equal((await one('tools-per-profile', { aAnswered: true, callsA: 0 })).code, 'MODEL_DID_NOT_CALL_TOOL_IN_FIRST');
  r = await one('tool-call-hook', { threw: true, errorIsHookRefusal: true, hookCalls: 1, toolBodyRuns: 0 });
  assert.deepEqual([r.status, r.code], ['pass', 'HOOK_REFUSED_ERROR_REACHED_CALLER']);
  assert.equal((await one('tool-call-hook', { threw: false, hookCalls: 0, toolBodyRuns: 0 })).code, 'MODEL_DID_NOT_CALL_TOOL');
  assert.equal((await one('tool-call-hook', { threw: true, errorIsHookRefusal: true, hookCalls: 1, toolBodyRuns: 1 })).code, 'TOOL_RAN_DESPITE_HOOK');
  // history-transform: the first spelling does not compile, the second runs; both are reported.
  const ht = await runCase(ctxOf(fakeMac({ compileError: f => (f.includes('history-transform-array') ? { line: 60, message: "cannot convert value of type '[Transcript.Entry]' to closure result type 'Transcript'" } : null),
    results: { 'history-transform-transcript': { outcome: 'ran', keepLast: 2, transformCalls: 1, transformSawEntries: 7, recalledUnderShort: false, recalledAfter: true, countBefore: 5, countAfterShort: 7, countAfterFull: 9 } } })), 'history-transform');
  assert.deepEqual([ht.status, ht.code, ht.metrics.arrayCompiled, ht.metrics.transcriptCompiled, ht.metrics.variantUsed, ht.detail.arrayErrorKind], ['pass', 'TRIMMED_VIEW_STORED_HISTORY_KEPT', false, true, 2, 'TYPE_MISMATCH']);
  assert.equal((await one('history-transform', { transformCalls: 1, recalledUnderShort: true, recalledAfter: true, countBefore: 5, countAfterShort: 7 })).code, 'TRIMMED_PROFILE_STILL_RECALLED');
  assert.equal((await one('history-transform', { transformCalls: 0 })).code, 'TRANSFORM_NEVER_CALLED');
  r = await one('switch-cost', { stayMs: [300, 280, 310, 290, 900], switchMs: [500, 520, 480, 510, 1200] });
  assert.deepEqual([r.code, r.metrics.stayMedianMs, r.metrics.stayWorstMs, r.metrics.switchMedianMs, r.metrics.switchWorstMs, r.metrics.switchCostMedianMs], ['MEASURED', 300, 900, 510, 1200, 210]);
  assert.equal((await one('switch-cost', { stayMs: [300, -1, 310, 290, 900], switchMs: [500, 520, 480, 510, 1200] })).code, 'SOME_TURNS_GAVE_NO_WORDS');
  r = await one('picture-in-session', { pictureAnswered: true, pictureMs: 1400, saidRed: true, countBefore: 5, countAfterPicture: 7, recalledAfterPicture: true });
  assert.deepEqual([r.status, r.code, r.metrics.pictureMs, r.metrics.recalledAfterPicture], ['pass', 'PICTURE_ANSWERED_IN_SESSION', 1400, true]);
  assert.equal((await one('picture-in-session', { pictureAnswered: false, pictureError: { type: 'T', case: 'unsupportedLanguageOrLocale', domain: 'd', code: 1 } })).code, 'PICTURE_NOT_ANSWERED_IN_SESSION');
});

test('modifiers: each is its own program; one that does not compile leaves the others measured', async () => {
  const results = Object.fromEntries(['temperature', 'reasoningLight', 'model'].map(id => [`modifiers-${id}`, { outcome: 'ran', answered: true, correct: true, ms: 400 }]));
  const r = await runModifiers(ctxOf(fakeMac({ results, compileError: f => (f.includes('reasoningDeep') ? { line: PRELUDE_LINES + 22, message: "type 'ReasoningLevel' has no member 'deep'" } : null) })));
  assert.deepEqual([r.status, r.code, r.metrics.modifiersAnswered, r.metrics.reasoningDeepCompiled, r.metrics.reasoningDeepErrorBodyLine, r.detail.reasoningDeepErrorKind], ['fail', 'SOME_MODIFIERS_FAILED', 3, false, 22, 'NO_MEMBER']);
  assert.equal(r.metrics.temperatureMs, 400); assert.equal(r.metrics.modelAnswered, true);
  const all = Object.fromEntries(CASES.modifiers.map(v => [`modifiers-${v.id}`, { outcome: 'ran', answered: true, correct: true, ms: 300 }]));
  assert.equal((await runModifiers(ctxOf(fakeMac({ results: all })))).code, 'ALL_MODIFIERS_RAN');
});

test('pcc-as-model: asks first and spends nothing without a yes; then the standalone program and LocAI Senses, each answered or its exact code', async () => {
  assert.match(PCC_ASK.split('\n')[0], /^This step spends two calls of your free daily Private Cloud Compute allowance/);
  const mac = fakeMac({ results: { 'pcc-as-model-main': { outcome: 'ran', answered: true, saidReady: true, ms: 2600 } } });
  let asked = 0;
  assert.equal((await runPcc(ctxOf(mac))).code, 'OWNER_CHECK_NEEDED');
  assert.equal((await runPcc(ctxOf(mac, { ask: async () => { asked++; return 's'; } }), { invokeSenses: () => assert.fail('no call without a yes') })).code, 'OWNER_SKIPPED');
  assert.equal(asked, 1); assert.equal(mac.calls.filter(c => c[1] === 'swiftc').length, 0, 'nothing compiled or run without a yes');
  const sent = [];
  let r = await runPcc(ctxOf(mac, { ask: async () => 'y' }), { invokeSenses: async (_c, module, op, args) => { sent.push([module, op, args]); return { ok: true, result: { answered: true, saidReady: true, ms: 2900, chars: 5 } }; } });
  assert.deepEqual(sent, [['afm2Probe', 'pccProfile', {}]], 'LocAI Senses is sent no prompt: it uses its own fixed one');
  assert.deepEqual([r.status, r.code, r.metrics.standaloneAnswered, r.metrics.standaloneMs, r.metrics.sensesAnswered, r.metrics.sensesMs], ['pass', 'BOTH_ANSWERED', true, 2600, true, 2900]);
  r = await runPcc(ctxOf(mac, { ask: async () => 'y' }), { invokeSenses: async () => ({ ok: false, code: 'pcc-error', message: 'type=FoundationModels.LanguageModelError case=entitlementMissing domain=FoundationModels.LanguageModelError code=4 ms=40' }) });
  assert.deepEqual([r.status, r.code, r.detail.sensesErrorCode, r.detail.sensesErrorCase, r.metrics.sensesErrorNsCode, r.metrics.sensesMs], ['fail', 'STANDALONE_ONLY', 'pcc-error', 'entitlementMissing', 4, 40]);
  const kept = clean('afm2-pcc-as-model', r);
  assert.equal(kept.detail.sensesErrorCase, 'entitlementMissing'); assert.ok(Object.keys(kept.detail).every(k => METRIC.test(k)));
  const m = {}, d = {};
  sensesPcc({ ok: false, code: 'policy' }, m, d); assert.equal(d.sensesErrorCode, 'SENSES_HAS_NO_AFM2_PROBE');
  sensesPcc({ ok: false, code: 'not-compiled' }, m, d); assert.equal(d.sensesErrorCode, 'SENSES_SPELLING_NOT_COMPILED');
  const noCompile = fakeMac({ compileError: () => ({ line: 45, message: "cannot find 'PrivateCloudComputeLanguageModel' in scope" }) });
  r = await runPcc(ctxOf(noCompile, { ask: async () => 'y' }), { invokeSenses: async () => ({ ok: false, code: 'not-compiled' }) });
  assert.deepEqual([r.code, r.metrics.standaloneCompiled, r.detail.standaloneErrorKind], ['STANDALONE_DOES_NOT_COMPILE', false, 'CANNOT_FIND']);
});

test('LocAI Senses compiles the private-cloud profile only behind the build\'s spelling check, with the same lines, and sends only its fixed prompt', () => {
  const swift = readFileSync('scripts/tai-native/Senses/AppleProbeAFM2.swift', 'utf8');
  for (const line of PCC_PROFILE_CHECK_LINES) assert.ok(swift.includes(line), line);
  for (const line of PCC_PROFILE_CHECK_LINES) assert.ok(PCC_PROFILE_CHECK_SOURCE.includes(line));
  assert.match(swift, /^#if LOCAI_PCC_PROFILE\nimport FoundationModels\n#endif/m);
  const body = swift.slice(swift.indexOf('@MainActor func afm2PccRespond'));
  assert.match(body, /^@MainActor func afm2PccRespond\(\) async throws -> String \{\n#if LOCAI_PCC_PROFILE\n/);
  assert.doesNotMatch(swift, /call\.args/, 'the caller\'s arguments are never read');
  assert.match(swift, /static let maxCallsPerRun = 2/);
  assert.match(readFileSync('scripts/tai-native/Senses/SensesModules.swift', 'utf8'), /AFM2ProbeModule\(\)(, \w+\(\))*\]/);   // v6.8.8.7 s4 (Gate H): AppsModule and MediaModule follow it in the list
  // Nothing in the app calls it.
  assert.equal(readFileSync('src/utils/tai/nativeClient.ts', 'utf8').includes('afm2Probe'), false);
});

test('picture-compare: numbers only from the page\'s row, read once Ty says every answer is marked (v6.8.8 Gate M: a question)', async () => {
  const row = { looks: 4, appleScaled: 1, qwenAsked: 4, qwenAnswered: 4, qwenMarked: 4, qwenRight: 3, qwenMedianMs: 5200, qwenWorstMs: 9100, appleAsked: 4, appleAnswered: 3, appleMarked: 3, appleRight: 2, appleMedianMs: 900, appleWorstMs: 1300 };
  assert.deepEqual(compareResult(null), { status: 'not-run', code: 'NO_PICTURE_COMPARE_ROW' });
  assert.equal(compareResult({ ...row, appleAsked: 0 }).code, 'APPLE_NOT_ASKED');
  const r = compareResult({ ...row, question: 'what is this', answer: 'a mug' });
  assert.deepEqual([r.status, r.code, Object.keys(r.metrics)], ['pass', 'MARKED', COMPARE_FIELDS]);
  assert.equal(compareResult({ ...row, appleMarked: 1 }).code, 'PARTLY_MARKED');
  // --no-ask: read once, never wait.
  let reads = 0;
  let out = await runCompare({ out: { write() {} } }, { read: async () => { reads++; return null; } });
  assert.equal(out.code, 'NO_PICTURE_COMPARE_ROW'); assert.equal(reads, 1);
  // v6.8.8 Gate M (item 4b): with Ty at the keyboard it is a question. It says what to do first (the desk looks the
  // Workbench's table needs), then the Workbench path, then asks for y; the row is read once, after his answer.
  let t = 0, said = '', asked = [];
  reads = 0;
  out = await runCompare({ ask: async q => { asked.push(q); assert.equal(reads, 0, 'nothing is read before Ty answers'); return 'y'; }, now: () => t, sleep: async ms => { t += ms; }, out: { write: s => { said += s; } } },
    { read: async () => { reads++; return { metrics: row }; } });
  assert.equal(out.code, 'MARKED'); assert.equal(reads, 1); assert.equal(out.metrics.waitedMs, 3_000);
  assert.deepEqual(asked, [COMPARE_ASK]); assert.match(COMPARE_ASK, /^Type y when every answer is marked \(s to skip\)\.$/);
  assert.match(said, /THIS STEP IS WAITING FOR YOU/);
  const looks = said.indexOf("point at three or four objects one at a time and ask 'what is this?'"), bench = said.indexOf('Try Apple on a picture');
  assert.ok(looks > 0 && bench > looks, 'first the desk looks, then the Workbench path');
  assert.match(said, /Desk Lab on/);
  const kept = clean('afm2-picture-compare', out);
  assert.deepEqual(Object.keys(kept.metrics).sort(), [...COMPARE_FIELDS, 'waitedMs'].sort());
  // s skips, and nothing is read.
  reads = 0;
  out = await runCompare({ ask: async () => 's', out: { write() {} } }, { read: async () => { reads++; return { metrics: row }; } });
  assert.deepEqual([out.status, out.code, reads], ['not-run', 'OWNER_SKIPPED', 0]);
});

test('stage afm-2: the builds, then the private-cloud step first (so its one y comes at the start), the cases, and the marks last', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['afm-2'], ['kit-self-check', 'os-build', 'locai-launcher', 'native-apps-build', 'senses-sdk27-build', 'afm2-pcc-as-model', 'afm2-tools-per-profile', 'afm2-modifiers',
    'afm2-tool-call-hook', 'afm2-history-transform', 'afm2-continuity', 'afm2-switch-cost', 'afm2-picture-in-session', 'afm2-picture-compare']);
  assert.match(list.probes['afm2-pcc-as-model'].title, /^Spends two calls of your free daily Private Cloud Compute allowance/);
  for (const id of list.stages['afm-2'].filter(s => s.startsWith('afm2-'))) assert.equal(list.probes[id].detail, true, id);
});
