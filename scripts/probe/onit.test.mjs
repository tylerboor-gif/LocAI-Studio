// v6.8.7.4 onit-0 — the "On It" probes: what they count from turn records, and the Desk Lab's batched readings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scriptTurns, turnMetrics, waitMetrics, kindResult, setScriptSince, loadScript } from './probes/onit-lib.mjs';
import { run as weekRun } from './probes/onit-week.mjs';
import { run as waitsRun } from './probes/onit-turns-waits.mjs';
import { run as turnsRun, ASK } from './probes/onit-turns.mjs';
import { compare } from './probes/onit-typed-output.mjs';
import { sourceRows, unpackSamples } from './probes/hands-workspace-evidence.mjs';
import { sanitizeResult } from './receipt.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = loadScript(ROOT);
const T = 1_800_000_000_000;
const rec = (text, at, o = {}) => ({ turnId: `t${at}`, at, answeredBy: o.by ?? 'apple', stages: { speechEnd: at, transcriptFinal: at, turnStart: at + 20, ...(o.sound != null ? { firstAudioOut: at + o.sound } : {}), turnEnd: at + 9000, ...(o.stages ?? {}) },
  ...(o.waits ? { waits: o.waits } : {}), qwen: o.qwen ?? null, apple: null, outcome: { delivery: o.delivery ?? 'heard', ...(o.why ? { unheardReason: o.why } : {}) }, resources: null, text: { prompt: text, response: 'never read' } });
const launcherWith = (turns) => async (url) => ({ ok: true, status: 200, json: async () => (String(url).includes('/tai/telemetry/turns') ? { turns } : { days: 90 }) });

test('the script is five light turns, five thinking turns and three follow-ups, each follow-up after a thinking turn', () => {
  const kinds = SCRIPT.map((t) => t.kind);
  assert.deepEqual([kinds.filter((k) => k === 'light').length, kinds.filter((k) => k === 'thinking').length, kinds.filter((k) => k === 'follow-up').length], [5, 5, 3]);
  kinds.forEach((k, i) => { if (k === 'follow-up') assert.equal(kinds[i - 1], 'thinking'); });
  assert.equal(new Set(SCRIPT.map((t) => t.text)).size, SCRIPT.length);
});

test('script turns are found by the exact sentence, newest per sentence, since the check began; other turns are ignored', () => {
  const l1 = SCRIPT[0].text;
  const found = scriptTurns([rec(l1, T - 50_000, { sound: 9000 }), rec(l1, T + 1000, { sound: 2000 }), rec(`  ${l1.toUpperCase()} `, T + 2000, { sound: 1000 }), rec('what is on my calendar', T + 3000), rec(SCRIPT.find((t) => t.id === 't1').text, T + 4000, { by: 'qwen' })], SCRIPT, T);
  assert.deepEqual(found.map((f) => [f.id, f.kind, f.record.at]), [['l1', 'light', T + 2000], ['t1', 'thinking', T + 4000]]);
});

test('turn numbers: first sound, splits, who answered, never heard with reasons, Qwen reading and cache', () => {
  const m = turnMetrics([
    rec('a', T, { sound: 2000, stages: { routeStart: T + 100, routeEnd: T + 400, brainRequestStart: T + 500, brainFirstToken: T + 1500, voiceRequest: T + 1600 }, waits: [{ name: 'memory-recall', ms: 80, phase: 'before-routing' }, { name: 'routing-decision', ms: 300, phase: 'before-routing' }] }),
    rec('b', T, { by: 'qwen', sound: 8000, stages: { ackOut: T + 1500 }, qwen: { promptTokens: 1000, promptReadMs: 5000, cachedPromptTokens: 0, ttftMs: 5600 }, waits: [] }),
    rec('c', T, { by: 'qwen', delivery: 'cancelled', why: 'replaced', qwen: { promptTokens: 1200, promptReadMs: 1000, cachedPromptTokens: 900, ttftMs: 1300 } }),
  ]);
  assert.deepEqual([m.turns, m.withSound, m.soundMedianMs, m.soundWorstTenthMs], [3, 2, 1750, 2000], 'an acknowledgment at 1.5 s is that turn\'s first sound');
  assert.deepEqual([m.routingMedianMs, m.toBrainRequestMedianMs, m.voiceToSoundMedianMs, m.toAckMedianMs], [300, 500, 400, 1500]);
  assert.deepEqual([m.byApple, m.byQwen, m.neverHeard, m.unheardReplaced], [1, 2, 1, 1]);
  assert.deepEqual([m.qwenTurns, m.qwenPromptReadMedianMs, m.qwenTurnsWithCache, m.qwenCachedTokensMedian], [2, 3000, 1, 450]);
  assert.deepEqual([m.withWaits, m.beforeRoutingMedianMs], [2, 40], 'the routing decision is not counted as a wait before routing');
  const clean = sanitizeResult('onit-turns', { status: 'pass', code: 'MEASURED', metrics: m });
  assert.deepEqual(Object.keys(clean.metrics).sort(), Object.keys(m).sort(), 'every metric survives the kit (names and count within its limits)');
});

test('wait numbers: median and worst tenth per name, slowest first, within the kit\'s metric limit', () => {
  const waits = Array.from({ length: 40 }, (_, i) => ({ name: `wait-${String.fromCharCode(97 + (i % 26))}${i}`, ms: i * 10, phase: 'before-routing' }));
  const m = waitMetrics([rec('a', T, { waits: [{ name: 'memory-recall', ms: 100, phase: 'before-routing' }, ...waits] }), rec('b', T, { waits: [{ name: 'memory-recall', ms: 300, phase: 'before-routing' }, { name: 'Not A Name', ms: 1 }] }), rec('c', T)]);
  assert.deepEqual([m.turns, m.withWaits, m.names], [3, 2, 41]);
  assert.equal(m.memoryRecallMedianMs, 200); assert.equal(m.memoryRecallWorstMs, 300);
  assert.ok(Object.keys(m).length <= 64);
  assert.equal(Object.keys(sanitizeResult('x', { status: 'pass', code: 'MEASURED', metrics: m }).metrics).length, Object.keys(m).length);
});

test('a kind of the speed check: measured, incomplete, or not run; never a pass for turns that did not happen', async () => {
  setScriptSince(T);
  const light = SCRIPT.filter((t) => t.kind === 'light');
  const all = light.map((t, i) => rec(t.text, T + 1000 * (i + 1), { sound: 2000 + i * 100 }));
  const ctx = (turns) => ({ root: ROOT, now: () => T + 60_000, fetchImpl: launcherWith(turns) });
  const ok = await kindResult(ctx(all), 'light', 5);
  assert.deepEqual([ok.status, ok.code, ok.metrics.turns, ok.metrics.scripted, ok.metrics.soundMedianMs], ['pass', 'MEASURED', 5, 5, 2200]);
  const some = await kindResult(ctx(all.slice(0, 3)), 'light', 5);
  assert.deepEqual([some.status, some.code, some.metrics.turns], ['fail', 'SPEED_CHECK_INCOMPLETE', 3]);
  const none = await kindResult(ctx([rec('something else', T + 5)]), 'light', 5);
  assert.deepEqual([none.status, none.code], ['not-run', 'NO_SPEED_CHECK_TURNS']);
  const silent = await kindResult(ctx(light.map((t, i) => rec(t.text, T + i + 1, { delivery: 'cancelled' }))), 'light', 5);
  assert.deepEqual([silent.status, silent.code, silent.metrics.neverHeard], ['fail', 'NO_REPLY_HAD_A_SOUND', 5]);
  assert.doesNotMatch(JSON.stringify([ok, some, none, silent]), /never read|Good morning/, 'no prompt or reply text in a result');
});

test('the first step asks Ty to run the check from Health; no one at the keyboard is NOT RUN; LocAI closed is NOT RUN', async () => {
  assert.match(ASK, /Run the speed check/);
  const down = async () => { throw Object.assign(new Error('x'), { cause: { code: 'ECONNREFUSED' } }); };
  assert.deepEqual(await turnsRun({ root: ROOT, fetchImpl: down }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  assert.deepEqual(await turnsRun({ root: ROOT, fetchImpl: launcherWith([]) }), { status: 'not-run', code: 'OWNER_CHECK_NEEDED' });
  assert.deepEqual(await turnsRun({ root: ROOT, fetchImpl: launcherWith([]), ask: async () => 's' }), { status: 'not-run', code: 'OWNER_SKIPPED' });
  const light = SCRIPT.filter((t) => t.kind === 'light');
  let clock = T;
  const r = await turnsRun({ root: ROOT, settleMs: 0, now: () => clock, ask: async () => { clock = T + 60_000; return 'y'; }, fetchImpl: launcherWith(light.map((t, i) => rec(t.text, T + 1000 + i, { sound: 2500 }))) });
  assert.deepEqual([r.status, r.code, r.metrics.soundMedianMs], ['pass', 'MEASURED', 2500]);
  const w = await waitsRun({ root: ROOT, now: () => clock, fetchImpl: launcherWith(light.map((t, i) => rec(t.text, T + 1000 + i, { sound: 2500 }))) });
  assert.deepEqual([w.status, w.code], ['fail', 'NO_WAITS_RECORDED']);
});

test('the seven-day medians: per answerer, only the last seven days, LocAI\'s own sentences left out', async () => {
  const DAY = 86_400_000;
  const turns = [rec('a', T - DAY, { sound: 2000 }), rec('b', T - 2 * DAY, { sound: 4000 }), rec('c', T - DAY, { by: 'qwen', sound: 10_000 }), rec('d', T - DAY, { by: 'none', sound: 5 }), rec('e', T - 8 * DAY, { sound: 100 })];
  const r = await weekRun({ root: ROOT, now: () => T, fetchImpl: launcherWith(turns) });
  assert.deepEqual([r.status, r.code, r.metrics.turns, r.metrics.appleSoundMedianMs, r.metrics.qwenSoundMedianMs, r.metrics.soundWorstTenthMs], ['pass', 'MEASURED', 3, 3000, 10_000, 10_000]);
  const empty = await weekRun({ root: ROOT, now: () => T, fetchImpl: launcherWith([]) });
  assert.deepEqual([empty.status, empty.code], ['not-run', 'NO_TURNS_IN_SEVEN_DAYS']);
});

test('Qwen "follows instructions": harness or model, from the two wordings', () => {
  const schema = JSON.parse(readFileSync(join(ROOT, 'scripts/tai-native/evals/datasets/typed-output.json'), 'utf8')).router.schema;
  // v6.8.8 Gate A2 (A2-3): the router's schema gained about_ty, so a valid decision carries it (the check reads every field).
  const good = (intent) => JSON.stringify({ intent, fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false, about_ty: false, request: 'none' });
  const same = Array(5).fill(good('unknown')), varied = ['small-talk', 'math', 'weather', 'definition', 'advice'].map(good);
  assert.equal(compare(same, varied, schema).code, 'HARNESS_OLD_WORDING_WAS_THE_CAUSE');
  assert.equal(compare(same, same, schema).code, 'MODEL_ONE_FORM_EVEN_WITH_VALUES_LISTED');
  assert.equal(compare(varied, ['{"intent":"chatting"}', ...varied.slice(1)], schema).code, 'MODEL_INVALID_WITH_VALUES_LISTED');
  assert.equal(compare(varied, varied, schema).code, 'BOTH_WORDINGS_FINE');
  assert.deepEqual(compare(same, varied, schema).metrics, { messages: 5, oldValid: 5, oldDistinct: 1, oldEmpty: 0, newValid: 5, newDistinct: 5, newEmpty: 0 });
});

test('the Desk Lab\'s ten-second batches are unpacked into the per-second rows the desk probes read', () => {
  const identity = { commit: 'c', tree: 't' }, source = { commit: 'c', tree: 't', dirty: false }, now = Date.now();
  const batch = { id: 'hands-1', kind: 'probe', suiteId: 'hands-workspace', at: now - 1000, event: 'sample-batch', runId: 'run', source, metrics: { samples: 3 },
    samples: [{ event: 'gesture-sample', at: now - 9000, metrics: { summary: true, hands: 1, analysisRate: 30 } }, { event: 'desk-sample', at: now - 8500, metrics: { watching: true, hands: 0 } }, { event: 'gesture-sample', at: now - 1000, metrics: { summary: true, hands: 0 } }] };
  const single = { id: 'hands-2', kind: 'probe', suiteId: 'hands-workspace', at: now - 500, event: 'desk-object', runId: 'run', source, metrics: { appeared: true } };
  const rows = sourceRows([batch, single, { ...batch, id: 'other', source: { ...source, dirty: true } }], identity, now - 8700);
  assert.deepEqual(rows.map((r) => [r.event, r.runId, r.metrics.hands ?? null]), [['desk-sample', 'run', 0], ['gesture-sample', 'run', 0], ['desk-object', 'run', null]], 'each second keeps its own time, so "since" still cuts inside a batch');
  assert.deepEqual(unpackSamples(single), [single]);
  assert.deepEqual(unpackSamples({ event: 'sample-batch', samples: [{ event: 'x' }, null] }), [], 'a malformed second is dropped');
});

test('the thinking turns, the follow-ups and the week\'s waits read the same records and never pass on nothing', async () => {
  const { run: thinking } = await import('./probes/onit-turns-thinking.mjs');
  const { run: followUp } = await import('./probes/onit-turns-follow-up.mjs');
  const { run: weekWaits } = await import('./probes/onit-week-waits.mjs');
  setScriptSince(T);
  const recs = SCRIPT.filter((t) => t.kind === 'thinking' || t.kind === 'follow-up').map((t, i) => rec(t.text, T + 1000 * (i + 1), { by: 'qwen', sound: 9000, qwen: { promptTokens: 1400, promptReadMs: t.kind === 'follow-up' ? 900 : 6000, cachedPromptTokens: t.kind === 'follow-up' ? 1100 : 0, ttftMs: 6500 },
    waits: [{ name: 'memory-recall', ms: 150, phase: 'before-routing' }] }));
  const ctx = (turns) => ({ root: ROOT, now: () => T + 600_000, fetchImpl: launcherWith(turns) });
  const th = await thinking(ctx(recs)), fu = await followUp(ctx(recs));
  assert.deepEqual([th.status, th.code, th.metrics.turns, th.metrics.scripted, th.metrics.qwenTurnsWithCache], ['pass', 'MEASURED', 5, 5, 0]);
  assert.deepEqual([fu.status, fu.metrics.turns, fu.metrics.qwenTurnsWithCache, fu.metrics.qwenCachedTokensMedian, fu.metrics.qwenPromptReadMedianMs], ['pass', 3, 3, 1100, 900], 'a follow-up shows whether Qwen reused its earlier prompt');
  assert.deepEqual([(await followUp(ctx(recs.slice(0, 2)))).code, (await thinking(ctx([]))).code], ['SPEED_CHECK_INCOMPLETE', 'NO_SPEED_CHECK_TURNS']);
  const ww = await weekWaits(ctx(recs));
  assert.deepEqual([ww.status, ww.code, ww.metrics.memoryRecallMedianMs, ww.metrics.withWaits], ['pass', 'MEASURED', 150, 8]);
  const old = await weekWaits(ctx([rec('x', T + 5, { sound: 1 })]));
  assert.deepEqual([old.status, old.code], ['not-run', 'NO_WAITS_RECORDED_YET'], 'records made before this version carry no waits: not run, not zero');
});
