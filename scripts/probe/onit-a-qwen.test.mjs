// v6.8.7.4 onit-a (Gate 2) — Qwen's prefix cache, picture turns, the shadowed follow-ups and the check-up in two layouts:
// fixture records and launcher answers in, the receipt's numbers and codes out (never text).
import test from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { loadScript, setScriptSince } from './probes/onit-lib.mjs';
import { qwenCacheMetrics, qwenCacheStep, cacheSettingsMetrics, pictureCacheStep, shadowMetrics, shadowStep, compareLayouts, checkupLayoutsStep, loadCheckupInstructions, PERSONA_SKILLS } from './probes/onit-a-qwen-lib.mjs';
import { PERSONA_SKILLS as SERVICE_PERSONA_SKILLS } from '../tai-native/evals.mjs';
import { sanitizeResult } from './receipt.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = loadScript(ROOT);
const T = 1_800_000_000_000;
const rec = (text, at, o = {}) => ({ turnId: `t${at}`, sessionId: o.session ?? 'sess-1', at, answeredBy: o.qwen ? 'qwen' : 'apple', stages: { turnStart: at }, route: o.route ?? {}, qwen: o.qwen ?? null,
  outcome: { delivery: 'heard' }, text: { prompt: text, response: 'never read' } });
const status = { state: 'ready', health: { cacheSettings: { checkpointIntervalTokens: 512, checkpointEntries: 8, intervalSource: 'default', entriesSource: 'default', primeHistory: true },
  features: { prefixCache: { enabled: true, warmAbort: true, probeCachedTokens: 1024 } }, prime: { supported: true, runs: 2, remembered: 1, yielded: 0, systemOnly: 1, withHistory: 1, last: { promptTokens: 1801, boundaryTokens: 1800, exactBoundary: true, ms: 9000 } } } };
const fetchWith = (routes) => async (url, init) => {
  const u = String(url), body = init?.body ? JSON.parse(init.body) : undefined;
  for (const [k, v] of Object.entries(routes)) if (u.includes(k)) { const out = typeof v === 'function' ? v(body, u) : v; return { ok: (out.status ?? 200) < 400, status: out.status ?? 200, json: async () => out.body ?? out }; }
  return { ok: false, status: 404, json: async () => ({}) };
};
const IDENTITY = 'You are ' + 'TAI';   // split: the identity sentence lives only in persona.ts (tai-persona-registry)
const noText = (x) => assert.doesNotMatch(JSON.stringify(x), new RegExp(`never read|${IDENTITY}|PERSONA TEXT|minor chord|floors creak`, 'i'), 'no text in a result');
const byKind = (kind) => SCRIPT.filter((t) => t.kind === kind);

test('the speed check gained three thinking + shadowed follow-up pairs, kept out of the existing kinds', () => {
  assert.deepEqual([byKind('light').length, byKind('thinking').length, byKind('follow-up').length, byKind('thinking-shadow-lead').length, byKind('follow-up-shadow').length], [5, 5, 3, 3, 3]);
  assert.equal(new Set(SCRIPT.map((t) => t.text)).size, SCRIPT.length, 'every sentence is distinct (records are found by sentence)');
});

test('Qwen cache: first Qwen turn warm from the prime, later turns cached against 1.5 s, settings that ran; each failing way has its code', async () => {
  const qwenTexts = [...byKind('thinking'), ...byKind('follow-up')];
  const all = [rec('earlier', T - 5000, { qwen: { cachedPromptTokens: 0, promptTokens: 2000, promptReadMs: 9000 }, session: 'other' }),
    ...qwenTexts.map((t, i) => rec(t.text, T + i * 1000, { qwen: { cachedPromptTokens: i === 0 ? 1800 : 2600, promptTokens: 3000, promptReadMs: i === 0 ? 6000 : 1200 } }))];
  const found = qwenTexts.map((t, i) => ({ id: t.id, kind: t.kind, record: all[i + 1] }));
  const { metrics: m, code } = qwenCacheMetrics(found, all);
  assert.deepEqual([code, m.firstTurnWarm, m.firstTurnCachedTokens, m.firstTurnInScript, m.laterTurns, m.laterCachedTokensMedian, m.laterCachedSharePct, m.laterReadMedianMs, m.readTargetMet, m.promptLayersOnRecord],
    ['CACHE_WARM_FROM_FIRST_TURN', true, 1800, true, 7, 2600, 86.7, 1200, true, false], 'the other conversation\'s cold turn does not count as this one\'s first');
  const cold = qwenCacheMetrics(found.map((f, i) => ({ ...f, record: { ...f.record, qwen: { ...f.record.qwen, cachedPromptTokens: i ? 2600 : 0 } } })), []);
  assert.equal(cold.code, 'FIRST_TURN_COLD');
  assert.equal(qwenCacheMetrics(found.map((f) => ({ ...f, record: { ...f.record, qwen: { ...f.record.qwen, cachedPromptTokens: 0 } } })), []).code, 'LATER_TURNS_UNCACHED');
  assert.equal(qwenCacheMetrics(found.map((f) => ({ ...f, record: { ...f.record, qwen: { ...f.record.qwen, promptReadMs: 2500 } } })), []).code, 'READ_TARGET_MISSED');
  const layered = qwenCacheMetrics(found.map((f) => ({ ...f, record: { ...f.record, qwen: { ...f.record.qwen, promptLayers: { fixedChars: 3000, slowChars: 400, turnChars: 900 } } } })), []);
  assert.deepEqual([layered.metrics.promptLayersOnRecord, layered.metrics.fixedCharsMedian, layered.metrics.turnCharsMedian], [true, 3000, 900]);
  assert.deepEqual(Object.entries(cacheSettingsMetrics(status)).filter(([k]) => /checkpoint|prime(Runs|WithHistory)|warmAbort|lastPrimeExact/.test(k)),
    [['checkpointIntervalTokens', 512], ['checkpointEntries', 8], ['checkpointSettingsConfigured', false], ['warmAbort', true], ['primeRuns', 2], ['primeWithHistory', 1], ['lastPrimeExact', true]]);
  setScriptSince(T - 1);
  const r = await qwenCacheStep({ root: ROOT, now: () => T + 60_000, fetchImpl: fetchWith({ '/tai/telemetry/turns': { turns: all }, '/tai/local/status': status }) });
  assert.deepEqual([r.status, r.code, r.metrics.checkpointIntervalTokens, r.metrics.primeSupported], ['pass', 'CACHE_WARM_FROM_FIRST_TURN', 512, true]);
  noText(r); assert.ok(Object.keys(r.metrics).length <= 64); assert.equal(Object.keys(sanitizeResult('x', r).metrics).length, Object.keys(r.metrics).length);
  assert.equal((await qwenCacheStep({ root: ROOT, now: () => T + 60_000, fetchImpl: fetchWith({ '/tai/telemetry/turns': { turns: [] }, '/tai/local/status': status }) })).code, 'NO_QWEN_TURNS');
});

test('picture turns: reported as not supported by mlx-vlm 0.7.8 (never a pass), with the week\'s look numbers', async () => {
  const look = rec('what is this?', T - 1000, { qwen: { promptReadMs: 6500, promptTokens: 1400, cachedPromptTokens: 0 }, route: { intent: 'look' } });
  const r = await pictureCacheStep({ root: ROOT, now: () => T, fetchImpl: fetchWith({ '/tai/local/status': status, '/tai/telemetry/turns': { turns: [look] } }) });
  assert.deepEqual([r.status, r.code, r.metrics.lookTurnsWeek, r.metrics.lookPromptReadMedianMs, r.metrics.lookTurnsWithCache], ['not-run', 'PICTURE_CACHE_NOT_SUPPORTED', 1, 6500, 0]);
  noText(r);
});

test('shadowed follow-ups: the cost against plain follow-ups, the decision\'s time, arrived first, would have said Apple; NOT RUN without one', async () => {
  setScriptSince(T - 1);
  const plain = byKind('follow-up').map((t, i) => rec(t.text, T + i, { qwen: { ttftMs: 3000 + i * 100 } }));
  const shadow = byKind('follow-up-shadow').map((t, i) => rec(t.text, T + 100 + i, { qwen: { ttftMs: 3400 }, route: { shadowDecision: { firstWordsMs: 3400, decisionMs: 900 + i * 100, arrivedBeforeFirstWords: i < 2, wouldAnswer: i === 0 ? 'apple' : 'qwen' } } }));
  const r = await shadowStep({ root: ROOT, now: () => T + 60_000, fetchImpl: fetchWith({ '/tai/telemetry/turns': { turns: [...plain, ...shadow] } }) });
  assert.deepEqual([r.status, r.code, r.metrics.plainFirstWordsMedianMs, r.metrics.shadowedFirstWordsMedianMs, r.metrics.shadowCostMs, r.metrics.decisionMedianMs, r.metrics.arrivedBeforeFirstWords, r.metrics.wouldAnswerApple],
    ['pass', 'MEASURED', 3100, 3400, 300, 1000, 2, 1]);
  noText(r);
  assert.equal(shadowMetrics([]).shadowedFollowUps, 0);
  assert.deepEqual([(await shadowStep({ root: ROOT, now: () => T + 60_000, fetchImpl: fetchWith({ '/tai/telemetry/turns': { turns: plain } }) })).code], ['NO_SHADOWED_TURN']);
});

test('check-up in two layouts: per-skill pass counts side by side; a drop is named; the text never reaches the receipt', async () => {
  assert.deepEqual(PERSONA_SKILLS, SERVICE_PERSONA_SKILLS, 'the probe and the launcher agree on which skills send TAI\'s instructions');
  const row = (skillId, subject, passed, instructions) => ({ skillId, subject, summary: { passed, samples: 5 }, ...(instructions ? { instructions } : {}) });
  const old = [...PERSONA_SKILLS.map((id) => row(id, 'qwen', 4, 'production-old')), row('typed-output', 'qwen', 5), ...PERSONA_SKILLS.map((id) => row(id, 'apple', 3, 'stand-in'))];
  const same = compareLayouts(old, PERSONA_SKILLS.map((id) => row(id, 'qwen', 4, 'production-new')), old);
  assert.deepEqual([same.code, same.metrics.fastLaneQualityOldPassed, same.metrics.fastLaneQualityNewPassed, same.metrics.typedOutputQwenPassed, same.metrics.latencyApplePassed], ['CHECKUP_NEW_AT_LEAST_OLD', 4, 4, 5, 3]);
  const worse = compareLayouts(old, PERSONA_SKILLS.map((id) => row(id, 'qwen', id === 'context' ? 2 : 5, 'production-new')));
  assert.deepEqual([worse.code, worse.dropped, worse.metrics.contextDropped, worse.metrics.skillsDropped], ['CHECKUP_NEW_WORSE', ['context'], true, 1]);
  assert.equal(compareLayouts(old, PERSONA_SKILLS.map((id) => row(id, 'qwen', 4, 'stand-in'))).code, 'INSTRUCTIONS_NOT_APPLIED');
  // Through the launcher: two runs, the instructions travel with each, the receipt holds numbers only.
  const runs = [];
  const fetchImpl = fetchWith({
    '/tai/evals/status': { engine: 'swift' },
    '/tai/evals/run': (b) => { runs.push(b); return { runId: `run${runs.length}` }; },
    '/tai/evals/progress': { state: 'done' },
    '/tai/evals/result': (_b, u) => ({ results: u.includes('run1') ? old : PERSONA_SKILLS.map((id) => row(id, 'qwen', 4, 'production-new')) }),
  });
  const r = await checkupLayoutsStep({ root: ROOT, platform: 'darwin', pollMs: 1, fetchImpl, checkupInstructions: async () => ({ old: 'PERSONA TEXT old', new: 'PERSONA TEXT new' }) });
  assert.deepEqual([r.status, r.code], ['pass', 'CHECKUP_NEW_AT_LEAST_OLD']);
  assert.deepEqual(runs.map((b) => [b.subjects, b.qwenInstructions.label, b.skills ?? null]), [[['apple', 'qwen'], 'production-old', null], [['qwen'], 'production-new', [...PERSONA_SKILLS]]]);
  noText(r); assert.ok(Object.keys(r.metrics).length <= 64);
  assert.equal((await checkupLayoutsStep({ root: ROOT, platform: 'darwin', fetchImpl, checkupInstructions: async () => ({ error: 'CHECKUP_INSTRUCTIONS_NOT_EXPORTED' }) })).code, 'CHECKUP_INSTRUCTIONS_NOT_EXPORTED');
});

test('the check-up instructions are read from the app\'s own export through esbuild; a missing export is named', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-instr-'));
  try {
    assert.deepEqual(await loadCheckupInstructions(dir), { error: 'CHECKUP_INSTRUCTIONS_NOT_EXPORTED' });
    mkdirSync(join(dir, 'src/utils/tai'), { recursive: true });
    writeFileSync(join(dir, 'src/utils/tai/fixed.ts'), "export const FIXED: string = 'Fixed part.';\n");
    writeFileSync(join(dir, 'src/utils/tai/persona.ts'), "import { FIXED } from './fixed';\nexport function qwenCheckupInstructions(layout: 'old' | 'new'): string { return layout === 'old' ? `${FIXED} Old.` : `New. ${FIXED}`; }\n");
    assert.deepEqual(await loadCheckupInstructions(dir), { old: 'Fixed part. Old.', new: 'New. Fixed part.' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
