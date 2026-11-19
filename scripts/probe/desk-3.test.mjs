// v6.8.8 D0 — stage desk-3-capture-measure against a stand-in launcher serving the Desk Lab's own rows (DeskRecords in
// deskProtocol.ts, `desk-side-measure`): every code, one question for the stage, receipts of numbers and codes only
// within the 64-metric limit, stage order, and a live line at least every 20 seconds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from './probes/desk3-lib.mjs';
import { run as deskStep, ASK_MEASURE } from './probes/desk3-capture-measure.mjs';
import { run as closeUpStep } from './probes/desk3-capture-measure-closeup.mjs';
import { run as captureStep, ASK_CAPTURE } from './probes/desk3-capture.mjs';
import { run as turntableStep, ASK_TURNTABLE } from './probes/desk3-turntable.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT, STEP_QUIET_SAY_MS, runModuleProbe } from './kit.mjs';

let clock = 0, commit = 0;
const nextIdentity = () => ({ commit: (++commit).toString(16).padStart(40, 'a'), tree: 'b'.repeat(40) });
const row = (event, metrics, runId = 'run-1') => ({ event, runId, at: ++clock, metrics });
const measure = (o = {}) => row('desk-side-measure', { closeUp: false, found: false, hands: 1, cropShare: 0.08, cropInstances: 3, frameInstances: 5, cropGrip: 1, frameGrip: 2, cropSpanning: 1, frameSpanning: 0,
  largestHandShare: 0.6, personOnHand: 0.1, ms: 150, lift: 1.5, cropSpanShare: 0.4, cropSurface: 0, noForeground: 'spanning', cropPalmWhy: 'no-foreground', cropPalmRatio: -1, cropCapsWhy: 'no-foreground', cropCapsRatio: -1, cropPersonWhy: 'no-person', cropPersonRatio: -1,
  frameCapsWhy: 'too-big', frameCapsRatio: 7.5, framePersonWhy: 'kept', framePersonRatio: 1.2, ...o });
const side = (o = {}) => row('desk-side', { number: 1, added: false, sides: 1, found: false, noForeground: true, onlyHand: false, tooSmall: false, tooBig: false, sliver: false, noMask: false, ratio: -1, ...o });

function standIn(rows, identity, o = {}) {
  return async (url) => {
    if (o.down) throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } });
    const path = new URL(url).pathname, now = Date.now();
    if (path === '/tai/native/status') return Response.json({ state: 'ready' });
    if (path === '/tai/telemetry/bench') return Response.json({ runs: [
      ...rows.map((r, i) => ({ suiteId: 'hands-workspace', source: { ...identity, dirty: false }, runId: r.runId, at: now - (rows.length - i), event: r.event, metrics: r.metrics })),
      { suiteId: 'hands-workspace', source: { commit: 'c'.repeat(40), tree: identity.tree, dirty: false }, runId: 'old', at: now, event: 'desk-side-measure', metrics: { closeUp: true, cropCapsWhy: 'kept' } },   // another commit's row never counts
    ] });
    return Response.json({ error: 'unknown' }, { status: 404 });
  };
}
const ctx = (rows, answers = ['y'], o = {}) => { const identity = o.identity ?? nextIdentity(); const asked = []; return { identity, platform: 'darwin', fetchImpl: standIn(rows, identity, o), settleMs: 0, now: () => Date.now() - 1000, asked, ask: o.noAsk ? null : async (q) => { asked.push(q); return answers.shift() ?? ''; } }; };
const pair = r => [r.status, r.code];

test('desk-3: not running, no owner, skipped and nothing recorded are NOT RUN, never PASS', async () => {
  assert.equal((await deskStep(ctx([], ['y'], { down: true }))).code, 'LOCAI_NOT_RUNNING');
  assert.equal((await deskStep(ctx([], ['y'], { noAsk: true }))).code, 'OWNER_CHECK_NEEDED');
  assert.equal((await deskStep(ctx([], ['s']))).code, 'OWNER_SKIPPED');
  assert.deepEqual(pair(await deskStep(ctx([]))), ['not-run', 'NO_ATTEMPT_RECORDED']);
  assert.deepEqual(pair(await deskStep(ctx([side(), side()]))), ['not-run', 'MEASURE_SWITCH_OFF'], 'tries without measurements: the switch was off');
});

test('desk camera: attempts, medians, and per way kept, reasons and median ratio', async () => {
  const c = ctx([side({ number: 1 }), side({ number: 2, found: true, added: true }), side({ number: 3 }), measure(), measure({ cropCapsWhy: 'too-big', cropCapsRatio: 8, cropPalmWhy: 'kept', cropPalmRatio: 3.56, noForeground: '', found: true, cropSpanning: 0, cropSpanShare: -1 }), measure({ cropCapsWhy: 'kept', cropCapsRatio: 1.1, cropPalmWhy: 'kept', cropPalmRatio: 0.49, noForeground: '', cropInstances: 1, lift: -1 }),
    measure({ closeUp: true, cropCapsWhy: 'kept' })]);
  const r = await deskStep(c);
  assert.deepEqual(c.asked, [ASK_MEASURE], 'one question');
  assert.match(ASK_MEASURE, /^About 10 minutes, no spend\. In LocAI › Test Lab › Desk Lab/, 'the owner time first, then the full path');
  assert.deepEqual(pair(r), ['pass', 'MEASURED']);
  const m = r.metrics;
  assert.deepEqual([m.triedReal, m.foundReal, m.objects, m.attempts], [3, 1, 3, 3]);
  assert.deepEqual([m.cropCapsKept, m.cropCapsNoForeground, m.cropCapsTooBig, m.cropCapsMedianRatio], [1, 1, 1, 4.55], 'the median over tries that measured a ratio');
  assert.equal(m.cropPersonNoPerson, 3);
  assert.deepEqual([m.frameCapsTooBig, m.framePersonKept, m.medianFrameInstances], [undefined, undefined, undefined], 'D1: whole-frame cutting is out, so the receipt no longer lists it');
  assert.deepEqual([m.medianCropInstances, m.medianCropSpanning, m.medianLargestHandShare, m.medianPersonOnHand, m.medianCropShare, m.medianMs], [3, 1, 0.6, 0.1, 0.08, 150]);
  // D1: old against new on the same tries; where each no-foreground was decided; the kept ratio in three bands
  assert.deepEqual([m.cropPalmKept, m.cropPalmNoForeground, m.cropPalmTooBig, m.cropPalmMedianRatio], [2, 1, undefined, 2.03], 'the try that was too big is kept once the limit follows the lift');
  assert.deepEqual([m.noFgNoInstance, m.noFgNotInGrip, m.noFgSpanning], [0, 0, 1], 'counts, zeros included');
  assert.deepEqual([m.cropCapsRatioUnder6, m.cropCapsRatio6To12, m.cropCapsRatioOver12, m.cropPalmRatioUnder6, m.cropPalmRatio6To12, m.cropPalmRatioOver12], [1, 1, 0, 2, 0, 0]);
  assert.deepEqual([m.medianLift, m.medianCropSpanShare, m.medianCropSurface], [1.5, 0.4, 0], 'medians over the tries that have the number');
  assert.equal(m.liftUnknown, 1, 'how many tries had no palm at the desk, so a receipt can say why lift was 1');
  assert.equal(L.measureMetrics([{ lift: -1 }, {}, { lift: 1 }]).liftUnknown, 2);
  const spread = L.measureMetrics([{ cropCapsRatio: 5.99 }, { cropCapsRatio: 6 }, { cropCapsRatio: 12 }, { cropCapsRatio: 12.01 }, { cropCapsRatio: -1 }, {}]);
  assert.deepEqual([spread.cropCapsRatioUnder6, spread.cropCapsRatio6To12, spread.cropCapsRatioOver12], [1, 2, 1], 'under 6, 6 to 12, over 12; a try with no ratio is in none');
  assert.deepEqual(L.measureMetrics([{ noForeground: 'no-instance' }, { noForeground: 'not-in-grip' }, { noForeground: 'not-in-grip' }, { noForeground: '' }]).noFgNotInGrip, 2);
  assert.equal(m.cropCapsOnlyHand, undefined, 'a reason that never happened is not listed');
  assert.equal(L.classifyDeskMeasure([measure({ cropCapsWhy: 'something else' })]).metrics.cropCapsOther, 1, 'off the list is other');
});

test('close-up camera: reads the same run without a question; NOT RUN with no close-up or no y', async () => {
  const identity = nextIdentity();
  const rows = [measure(), measure({ closeUp: true, cropCapsWhy: 'kept', cropCapsRatio: 0.9 }), measure({ closeUp: true, cropCapsWhy: 'no-hand', framePersonWhy: 'no-hand' })];
  assert.equal((await closeUpStep(ctx(rows, [], { identity }))).code, 'OWNER_SKIPPED', 'before the desk question was answered y');
  await deskStep(ctx(rows, ['y'], { identity }));
  const c = ctx(rows, [], { identity }), r = await closeUpStep(c);
  assert.deepEqual(c.asked, [], 'no second question');
  assert.deepEqual([...pair(r), r.metrics.deskAttempts, r.metrics.attempts, r.metrics.cropCapsKept, r.metrics.noHand, r.metrics.cropCapsNoHand], ['pass', 'MEASURED', 1, 2, 1, 1, undefined], 'a still with no hand is counted once, not per way');
  assert.deepEqual(pair(L.classifyCloseUpMeasure([measure()].map(x => x))), ['not-run', 'NO_CLOSE_UP_CHOSEN']);
  assert.deepEqual(pair(L.classifyCloseUpMeasure([])), ['not-run', 'NO_ATTEMPT_RECORDED']);
  const skipped = nextIdentity();
  await deskStep(ctx(rows, ['s'], { identity: skipped }));
  assert.equal((await closeUpStep(ctx(rows, [], { identity: skipped }))).code, 'OWNER_SKIPPED');
});

// ── v6.8.8 D1: stage desk-3, parts capture and turntable ──
const capture = (o = {}) => row('desk-capture', { number: 1, views: 6, round: 4, over: 1, tried: 9, kept: 5, ms: 42000, byPickup: true, byPointHold: false, byButton: false, done: true, full: false, setDown: false, closed: false, stopped: false,
  noForeground: 1, onlyHand: 0, mostlyHand: 1, tooSmall: 0, tooBig: 0, blurry: 1, sameView: 1, noMask: 0, ...o });
const turn = (o = {}) => row('desk-turntable', { number: 1, index: 1, of: 3, views: 4, over: false, flip: false, byGesture: true, byButton: false, kept: false, ...o });

test('desk-3 capture: one instruction and one y; views kept per object, reasons and time; three objects pass', async () => {
  assert.match(ASK_CAPTURE, /^About 6 minutes, no spend\. In LocAI › Hub › Test Lab › Desk Lab/, 'the owner time first, then the full path');
  assert.equal((await captureStep(ctx([], ['y'], { down: true }))).code, 'LOCAI_NOT_RUNNING');
  assert.equal((await captureStep(ctx([], ['y'], { noAsk: true }))).code, 'OWNER_CHECK_NEEDED');
  assert.equal((await captureStep(ctx([], ['s']))).code, 'OWNER_SKIPPED');
  assert.deepEqual(pair(await captureStep(ctx([]))), ['not-run', 'NO_CAPTURE_RECORDED']);
  // object 1 captured twice (the last capture counts), 2 by pointing, 3 with the button and set down early
  const rows = [capture({ views: 2, round: 1, over: 0, kept: 1, ms: 9000 }), capture(), capture({ number: 2, views: 12, round: 8, over: 3, tried: 14, kept: 11, ms: 80000, byPickup: false, byPointHold: true, done: false, full: true, blurry: 3 }),
    capture({ number: 3, views: 4, round: 3, over: 0, tried: 5, kept: 3, ms: 30000, byPickup: false, byButton: true, done: false, setDown: true, sameView: 0, blurry: 0 })];
  rows.push(side({ sharp: 6, handShare: 0.4, difference: -1 }), side({ sharp: 2, handShare: 0.6, difference: 0.2 }), side({ sharp: -1, handShare: 0.9, difference: -1 }));
  const c = ctx(rows), r = await captureStep(c);
  assert.deepEqual(c.asked, [ASK_CAPTURE], 'one question');
  assert.deepEqual([r.metrics.medianSharp, r.metrics.medianHandShare, r.metrics.medianDifference], [4, 0.6, 0.2], 'the numbers the gates read, over the tries that reached each gate');
  assert.deepEqual(pair(r), ['pass', 'CAPTURED_THREE']);
  const m = r.metrics;
  assert.deepEqual([m.captures, m.objects, m.objectsCaptured, m.views1, m.views2, m.views3, m.ms1, m.ms2, m.ms3], [4, 3, 3, 6, 12, 4, 42000, 80000, 30000], 'views kept and time, per object');
  assert.deepEqual([m.tried, m.kept, m.medianViews, m.medianRound, m.medianOver, m.medianMs, m.maxMs], [37, 20, 6, 4, 1, 36000, 80000]);
  assert.deepEqual([m.noForeground, m.mostlyHand, m.blurry, m.sameView, m.tooBig], [4, 4, 5, 3, 0], 'reasons for the tries that kept nothing, summed');
  assert.deepEqual([m.byPickup, m.byPointHold, m.byButton, m.endedDone, m.endedFull, m.endedSetDown, m.endedClosed], [2, 1, 1, 2, 1, 1, 0]);
  assert.equal(L.CAPTURE_PASS_VIEWS, 4);
  assert.deepEqual(pair(L.classifyCapture([capture(), capture({ number: 2 }), capture({ number: 3, views: 3 })])), ['fail', 'FEWER_THAN_THREE_CAPTURED'], 'an object with under four views is not captured');
  assert.deepEqual(pair(L.classifyCapture([capture(), capture({ number: 2 })])), ['fail', 'FEWER_THAN_THREE_CAPTURED']);
});

test('desk-3 turntable: one instruction and one y; every view by gesture, and a kept copy turned', async () => {
  assert.match(ASK_TURNTABLE, /^About 4 minutes, no spend\. In LocAI › Hub › Test Lab › Desk Lab/);
  assert.equal((await turntableStep(ctx([], ['s']))).code, 'OWNER_SKIPPED');
  assert.deepEqual(pair(await turntableStep(ctx([]))), ['not-run', 'NO_TURN_RECORDED']);
  // a copy with three round views and one turned over: all four brought round by the hands; then the kept copy by button
  const whole = [turn({ index: 2 }), turn({ index: 3 }), turn({ index: 1 }), turn({ index: 1, of: 1, over: true, flip: true })];
  const keptRows = [turn({ number: -1, kept: true, byGesture: false, byButton: true, index: 2 }), turn({ number: -1, kept: true, byGesture: false, byButton: true, index: 3 })];
  const c = ctx([...whole, ...keptRows]), r = await turntableStep(c);
  assert.deepEqual(c.asked, [ASK_TURNTABLE], 'one question');
  assert.deepEqual(pair(r), ['pass', 'TURNED_AND_RESTORED']);
  const m = r.metrics;
  assert.deepEqual([m.steps, m.turnOvers, m.byGesture, m.byButton, m.copiesTurned, m.copiesEveryViewByGesture, m.bestViews, m.bestViewsByGesture, m.keptSteps, m.keptViews, m.keptViewsSeen], [5, 1, 4, 2, 1, 1, 4, 4, 2, 4, 2]);
  assert.deepEqual(pair(L.classifyTurntable(whole.slice(0, 2))), ['fail', 'NOT_EVERY_VIEW_BY_GESTURE'], 'two of four views by gesture');
  assert.deepEqual(pair(L.classifyTurntable(whole.map(x => ({ ...x, metrics: { ...x.metrics, byGesture: false, byButton: true } })))), ['fail', 'NOT_EVERY_VIEW_BY_GESTURE'], 'buttons do not count as the gesture');
  assert.deepEqual(pair(L.classifyTurntable(whole)), ['fail', 'NO_KEPT_TURNTABLE_TURNED'], 'no kept copy turned');
  assert.deepEqual(pair(L.classifyTurntable([...whole, turn({ number: -1, kept: true, views: 1, of: 1 })])), ['fail', 'NO_KEPT_TURNTABLE_TURNED'], 'a kept copy that came back with one view has no turntable');
});

test('desk-3 capture and turntable receipts: numbers and codes only, within 64; stage order', () => {
  for (const [n, r] of [['capture', L.classifyCapture([capture(), capture({ number: 2 }), capture({ number: 3 })])], ['turntable', L.classifyTurntable([turn(), turn({ number: -1, kept: true })])]]) {
    assert.ok(Object.keys(r.metrics).length <= 64, `${n}: ${Object.keys(r.metrics).length} metrics`);
    const clean = sanitizeResult(n, { ...r, durationMs: 1 });
    assert.deepEqual(Object.keys(clean.metrics), Object.keys(r.metrics), `${n}: nothing dropped by the sanitizer`);
    for (const [k, v] of Object.entries(r.metrics)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/, k); assert.equal(typeof v, 'number', k); }
  }
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['desk-3'], ['kit-self-check', 'locai-launcher', 'native-apps-build', 'desk3-capture', 'desk3-turntable']);
  for (const id of ['desk3-capture', 'desk3-turntable']) { assert.equal(list.probes[id].platform, 'darwin'); assert.match(list.probes[id].title, /no spend; one question/); }
});

test('desk-3 receipts: numbers and codes only, within the 64-metric limit; stage order; a live line every 20 s at most', async () => {
  // every reason on every way: the most numbers a receipt can carry
  const all = L.REASONS.concat('kept').map(why => measure(Object.fromEntries(L.WAYS.map(w => [`${w}Why`, why]))));
  for (const [n, r] of [['desk', L.classifyDeskMeasure([side(), ...all])], ['closeUp', L.classifyCloseUpMeasure([measure(), ...all.map(x => ({ ...x, metrics: { ...x.metrics, closeUp: true } }))])]]) {
    assert.ok(Object.keys(r.metrics).length <= 64, `${n}: ${Object.keys(r.metrics).length} metrics`);
    const clean = sanitizeResult(n, { ...r, durationMs: 1 });
    assert.deepEqual(Object.keys(clean.metrics), Object.keys(r.metrics), `${n}: nothing dropped by the sanitizer`);
    for (const [k, v] of Object.entries(r.metrics)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/, k); assert.equal(typeof v, 'number', k); }
  }
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['desk-3-capture-measure'], ['kit-self-check', 'locai-launcher', 'native-apps-build', 'desk3-capture-measure', 'desk3-capture-measure-closeup']);
  for (const id of ['desk3-capture-measure', 'desk3-capture-measure-closeup']) assert.equal(list.probes[id].platform, 'darwin');
  assert.ok(STEP_QUIET_SAY_MS + 5000 <= 20_000, 'checked every 5 s, a silent step speaks within 20 s');
  const lines = [];
  await runModuleProbe({ module: 'x', timeoutSec: 60, title: 'x' }, { out: { write: t => lines.push(String(t)) } }, { load: async () => ({ run: async (c) => { c.event('reading'); await new Promise(r => setTimeout(r, 260)); return { status: 'pass', code: 'OK' }; } }), quietSayMs: 100 });
  assert.ok(lines.some(l => /still working .*reading/.test(l)), lines.join('|'));
});
