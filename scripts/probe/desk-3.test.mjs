// v6.8.8 D0 — stage desk-3-capture-measure against a stand-in launcher serving the Desk Lab's own rows (DeskRecords in
// deskProtocol.ts, `desk-side-measure`): every code, one question for the stage, receipts of numbers and codes only
// within the 64-metric limit, stage order, and a live line at least every 20 seconds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from './probes/desk3-lib.mjs';
import { run as deskStep, ASK_MEASURE } from './probes/desk3-capture-measure.mjs';
import { run as closeUpStep } from './probes/desk3-capture-measure-closeup.mjs';
import { run as captureStep, ASK_CAPTURE, CAPTURE_STEPS } from './probes/desk3-capture.mjs';
import { run as turntableStep, ASK_TURNTABLE, TURNTABLE_STEPS } from './probes/desk3-turntable.mjs';
import { run as handlingStep, ASK_HANDLING, HANDLING_STEPS } from './probes/desk3-handling.mjs';
import { run as dockStep, ASK_DOCK, DOCK_STEPS } from './probes/desk3-dock.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT, STEP_QUIET_SAY_MS, runModuleProbe } from './kit.mjs';

let clock = 0, commit = 0;
const nextIdentity = () => ({ commit: (++commit).toString(16).padStart(40, 'a'), tree: 'b'.repeat(40) });
const row = (event, metrics, runId = 'run-1') => ({ event, runId, at: ++clock, metrics });
const measure = (o = {}) => row('desk-side-measure', { closeUp: false, found: false, hands: 1, cropShare: 0.08, cropInstances: 3, frameInstances: 5, cropGrip: 1, frameGrip: 2, cropSpanning: 1, frameSpanning: 0,
  largestHandShare: 0.6, personOnHand: 0.1, ms: 150, lift: 1.5, cropSpanShare: 0.4, cropSurface: 0, noForeground: 'spanning', cropPalmWhy: 'no-foreground', cropPalmRatio: -1, cropCapsWhy: 'no-foreground', cropCapsRatio: -1, cropPersonWhy: 'no-person', cropPersonRatio: -1,
  frameCapsWhy: 'too-big', frameCapsRatio: 7.5, framePersonWhy: 'kept', framePersonRatio: 1.2, ...o });
const side = (o = {}) => row('desk-side', { number: 1, added: false, sides: 1, found: false, noForeground: true, onlyHand: false, tooSmall: false, tooBig: false, sliver: false, noMask: false, ratio: -1, held: true, following: true, hands: 1, ...o });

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
const ctx = (rows, answers = ['y'], o = {}) => { const identity = o.identity ?? nextIdentity(); const asked = [], printed = []; return { identity, platform: 'darwin', fetchImpl: standIn(rows, identity, o), settleMs: 0, now: () => Date.now() - 1000, asked, printed, out: { write: t => printed.push(String(t).replace(/\n$/, '')) }, pollMs: o.pollMs ?? 2000,
  ask: o.noAsk ? null : async (q) => { asked.push(q); if (o.answerAfterMs) await new Promise(r => setTimeout(r, o.answerAfterMs)); return answers.shift() ?? ''; } }; };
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
const capture = (o = {}) => row('desk-capture', { number: 1, views: 6, round: 4, over: 1, tried: 9, kept: 6, ms: 42000, copy: true, byButton: true, byKey: false, idle: false, full: false, released: true, handGone: false, discarded: false, stopped: false,
  handsAtStart: 1, followed: true, lost: 0, notHeld: 3, noForeground: 1, onlyHand: 0, mostlyHand: 1, tooSmall: 0, tooBig: 0, blurry: 1, sameView: 1, noMask: 0, ...o });
const turn = (o = {}) => row('desk-turntable', { number: 1, index: 1, of: 3, views: 4, over: false, flip: false, byGesture: false, byButton: true, kept: false, captured: true, ...o });

/** Numbered steps: a heading with the owner time, then one line a step, numbered from 1 with no gap; every press named
 *  by its full path; no line long enough to wrap twice. */
function numberedSteps(steps, minutes) {
  assert.match(steps[0], new RegExp(`About ${minutes} minutes, no spend\\.$`), 'the owner time first');
  const numbered = steps.filter(l => /^ ?\d+\. /.test(l));
  assert.deepEqual(numbered.map(l => Number(l.trim().split('.')[0])), numbered.map((_, i) => i + 1), 'numbered from 1, in order');
  assert.ok(numbered.length >= 6 && numbered.length + 2 >= steps.length, 'every instruction is a numbered step');
  for (const l of steps) { assert.ok(l.length <= 150, `one line each (${l.length}): ${l}`); assert.ok(!l.includes('\n')); }
  for (const l of steps) if (/\bpress\b/i.test(l) && !/arrow key|Return/.test(l)) assert.ok(l.includes('LocAI › Hub › Test Lab › Desk Lab › '), `the full path to what is pressed: ${l}`);
}
/** v6.8.8 D1R (Ty could not do most of the old steps): nothing a step asks for depends on selecting, lifting, enlarging
 *  or a gesture. */
const NEEDS_THE_OLD_FLOW = /\bpoint(ing)? at\b|\bkeep pointing\b|copy lifts|\blift\b|\benlarge|pull them apart|close (a|both) hands?|turn your wrist|roll your wrist|\bswipe\b|\bshove\b|Select another|wait for its number|work area|mark the corners|See more of it|pick it up again to add/i;

test('desk-3 capture: numbered steps from the hand, nothing selected, lifted, enlarged or gestured; one question; three objects pass', async () => {
  numberedSteps(CAPTURE_STEPS, 6);
  assert.match(CAPTURE_STEPS[1], /close spare browser tabs/, 'close spare tabs, at the top (his last run showed the memory line with the sandbox VM off)');
  assert.match(CAPTURE_STEPS[1], /LocAI › Hub › Test Lab › Desk Lab › Camera › Gesture sensitivity on Normal/, 'and gesture sensitivity stays on Normal, so receipts compare');
  assert.ok(!CAPTURE_STEPS.some(l => /sandbox VM off|switch the sandbox/i.test(l)), 'it no longer tells him to switch off a VM that was off');
  for (const l of CAPTURE_STEPS) assert.doesNotMatch(l, NEEDS_THE_OLD_FLOW, l);
  const at = re => CAPTURE_STEPS.findIndex(l => re.test(l));
  assert.ok(at(/Camera › Start/) < at(/hold it up to the camera/) && at(/hold it up to the camera/) < at(/Capture what I’m holding/) && at(/Capture what I’m holding/) < at(/touch nothing/) && at(/touch nothing/) < at(/Set the object down/), 'start the camera, hold it up, press the one control, follow the picture, set it down');
  assert.match(CAPTURE_STEPS[at(/Capture what I’m holding/)], /LocAI › Hub › Test Lab › Desk Lab › the camera picture › Capture what I’m holding \(or the C key\)/);
  assert.match(CAPTURE_STEPS[at(/Set the object down/)], /prints “object 1 of 3 done”/);
  assert.ok(!CAPTURE_STEPS.some(l => /Next step|press Done/i.test(l)), 'no button during a capture');
  assert.ok(ASK_CAPTURE.length < 110 && /\(y\/s\)$/.test(ASK_CAPTURE), 'the question itself is one short line');
  assert.equal((await captureStep(ctx([], ['y'], { down: true }))).code, 'LOCAI_NOT_RUNNING');
  assert.equal((await captureStep(ctx([], ['y'], { noAsk: true }))).code, 'OWNER_CHECK_NEEDED');
  assert.equal((await captureStep(ctx([], ['s']))).code, 'OWNER_SKIPPED');
  assert.deepEqual(pair(await captureStep(ctx([]))), ['not-run', 'NO_CAPTURE_RECORDED']);
  // five captures: one that never saw anything held (idle, no copy), one discarded, then three objects: set down, all
  // twelve views, and the hand taken out of the picture
  const rows = [capture({ number: 1, views: 0, round: 0, over: 0, tried: 4, kept: 0, ms: 30000, copy: false, released: false, idle: true, handsAtStart: 2, followed: false, notHeld: 4, noForeground: 0, onlyHand: 4, mostlyHand: 0, blurry: 0, sameView: 0 }),
    capture({ number: 2, views: 2, round: 1, over: 0, tried: 3, kept: 2, ms: 9000, copy: false, released: false, discarded: true, byButton: false, byKey: true, notHeld: 0, noForeground: 0, mostlyHand: 0, blurry: 1, sameView: 0 }),
    capture({ number: 3 }),
    capture({ number: 4, views: 12, round: 8, over: 3, tried: 15, kept: 12, ms: 80000, released: false, full: true, handsAtStart: 2, lost: 2, notHeld: 0, blurry: 3, noForeground: 0, mostlyHand: 0, sameView: 0 }),
    capture({ number: 5, views: 4, round: 3, over: 0, tried: 5, kept: 4, ms: 30000, released: false, handGone: true, handsAtStart: 0, lost: 1, notHeld: 0, noForeground: 0, mostlyHand: 0, blurry: 0, sameView: 1 })];
  rows.push(side({ sharp: 6, handShare: 0.4, difference: -1, palms: 0.4, behind: 0.1 }), side({ sharp: 2, handShare: 0.6, difference: 0.2, palms: 3, behind: 0.3 }), side({ sharp: -1, handShare: 0.9, difference: -1, palms: 14, behind: 0.5, tooBig: true }),
    side({ difference: 0.01, palms: 12 }), side({ difference: 0.02, palms: 1 }), side({ difference: 0.079 }), side({ difference: 0.08, palms: 20, tooBig: true }));
  const c = ctx(rows), r = await captureStep(c);
  assert.deepEqual(c.asked, [ASK_CAPTURE], 'one question, at the end');
  assert.deepEqual(c.printed.slice(0, CAPTURE_STEPS.length), CAPTURE_STEPS, 'the steps are printed first, one line each');
  assert.deepEqual([r.metrics.medianSharp, r.metrics.medianHandShare, r.metrics.medianDifference], [4, 0.6, 0.08], 'the numbers the gates read, over the tries that reached each gate');
  assert.deepEqual(pair(r), ['pass', 'CAPTURED_THREE']);
  const m = r.metrics;
  assert.deepEqual([m.captures, m.objectsCaptured, m.copies, m.views1, m.views2, m.views3, m.ms1, m.ms2, m.ms3], [5, 3, 3, 6, 12, 4, 42000, 80000, 30000], 'captures, objects captured, and views kept and time for each of the three');
  assert.deepEqual([m.tried, m.kept, m.medianViews, m.medianRound, m.medianOver, m.medianMs, m.maxMs], [36, 24, 4, 3, 0, 30000, 80000]);
  assert.deepEqual([m.noForeground, m.onlyHand, m.mostlyHand, m.blurry, m.sameView, m.tooBig], [1, 4, 1, 5, 2, 0], 'each reason’s count for the tries that kept nothing');
  assert.deepEqual([m.endedIdle, m.endedFull, m.endedReleased, m.endedHandGone, m.endedDiscarded, m.endedStopped, m.byButton, m.byKey], [1, 1, 1, 1, 1, 0, 4, 1], 'how each capture ended and started');
  assert.deepEqual([m.handsAtStart0, m.handsAtStart1, m.handsAtStart2, m.lost, m.neverFollowed, m.notHeld], [1, 2, 2, 3, 1, 7], 'hands in view at the start; how often the followed hand was lost; captures where no hand was ever followed; tries with nothing held');
  // the spreads the planner tunes from
  assert.deepEqual([m.diffUnder002, m.diff002To008, m.diffOver008], [1, 2, 2], 'the difference over tries: under 0.02, 0.02 to 0.08, 0.08 and over');
  assert.deepEqual([m.palmsUnder1, m.palms1To4, m.palms4To12, m.palmsOver12, m.medianPalms, m.medianPalmsTooBig, m.medianBehind], [1, 2, 1, 2, 7.5, 17, 0.3], 'the kept area in square palms: its spread, its median, and its median over the tries refused as too big');
  assert.equal(L.CAPTURE_PASS_VIEWS, 4);
  assert.deepEqual(pair(L.classifyCapture([capture(), capture({ number: 2 }), capture({ number: 3, views: 3 })])), ['fail', 'FEWER_THAN_THREE_CAPTURED'], 'a capture with under four views is not an object captured');
  assert.deepEqual(pair(L.classifyCapture([capture(), capture({ number: 2 }), capture({ number: 3, copy: false, discarded: true })])), ['fail', 'FEWER_THAN_THREE_CAPTURED'], 'nor one that made no copy');
  assert.deepEqual(pair(L.classifyCapture([capture(), capture({ number: 2 })])), ['fail', 'FEWER_THAN_THREE_CAPTURED']);
});

test('desk-3 capture: it says "object N of 3 done" as each capture ends, while the question waits', async () => {
  const said = new Set();
  assert.deepEqual(L.captureProgress([], said), []);
  const poor = capture({ views: 2 }), none = capture({ number: 2, views: 0, copy: false }), gone = capture({ number: 3, views: 5, copy: false, discarded: true });
  assert.deepEqual(L.captureProgress([poor], said), ['  object 1 of 3: that capture kept 2 views, 4 wanted. Hold it up and capture it again.']);
  assert.deepEqual(L.captureProgress([poor, none, gone, capture({ number: 4, views: 5 }), capture({ number: 5, views: 4 })], said),
    ['  object 1 of 3: that capture kept no view, so it made no copy. Hold it up and capture it again.', '  object 1 of 3: that capture was discarded. Hold it up and capture it again.', '  object 1 of 3 done: 5 views kept.', '  object 2 of 3 done: 4 views kept.'], 'only what is new; its place in this run');
  assert.deepEqual(L.captureProgress([poor, none, gone, capture({ number: 4, views: 5 }), capture({ number: 5, views: 4 }), capture({ number: 6 }), capture({ number: 7 }), capture({ number: 8, views: 1 })], said), ['  object 3 of 3 done: 6 views kept.'], 'after the third, nothing more is asked for');
  for (const l of [...L.captureProgress([poor, none, gone], new Set())]) assert.doesNotMatch(l, NEEDS_THE_OLD_FLOW, l);
  // through the step itself: the rows are polled while the question is on the screen, and the lines are printed
  const c = ctx([capture(), capture({ number: 2 }), capture({ number: 3 })], ['y'], { pollMs: 10, answerAfterMs: 120 });
  const r = await captureStep(c);
  assert.deepEqual(pair(r), ['pass', 'CAPTURED_THREE']);
  assert.deepEqual(c.printed.slice(CAPTURE_STEPS.length), ['  object 1 of 3 done: 6 views kept.', '  object 2 of 3 done: 6 views kept.', '  object 3 of 3 done: 6 views kept.'], 'each once');
  for (const l of c.printed) assert.ok(!/\d{5,}/.test(l), 'no ids or times in what is printed');
});

test('desk-3 turntable: numbered steps with no gesture and one question; every view by the arrow keys, and a kept copy stepped', async () => {
  numberedSteps(TURNTABLE_STEPS, 4);
  for (const l of TURNTABLE_STEPS) assert.doesNotMatch(l, NEEDS_THE_OLD_FLOW, l);
  const at = re => TURNTABLE_STEPS.findIndex(l => re.test(l));
  assert.ok(at(/right arrow key until/) < at(/› Keep/) && at(/› Keep/) < at(/› Let it go/) && at(/› Let it go/) < at(/Open .*What’s kept on this Mac\.$/) && at(/Open .*What’s kept on this Mac\.$/) < at(/› Put on the stage/) && at(/› Put on the stage/) < at(/right arrow key again/), 'the arrow keys, Keep, Let it go, Kept objects › What’s kept on this Mac › Put on the stage, the arrow keys again');
  assert.match(TURNTABLE_STEPS[at(/› Put on the stage/)], /LocAI › Hub › Test Lab › Desk Lab › Kept objects › What’s kept on this Mac › Put on the stage/);
  assert.ok(ASK_TURNTABLE.length < 110 && /\(y\/s\)$/.test(ASK_TURNTABLE));
  assert.equal((await turntableStep(ctx([], ['s']))).code, 'OWNER_SKIPPED');
  assert.deepEqual(pair(await turntableStep(ctx([]))), ['not-run', 'NO_TURN_RECORDED']);
  // the copy of capture 3, three round views and one turned over: the right arrow key brings all four round; then the kept copy
  const whole = [turn({ number: 3, index: 2 }), turn({ number: 3, index: 3 }), turn({ number: 3, index: 1, of: 1, over: true, flip: true }), turn({ number: 3, index: 1, flip: true })];
  const keptRows = [turn({ number: -1, kept: true, captured: false, index: 2 }), turn({ number: -1, kept: true, captured: false, index: 3 })];
  const c = ctx([...whole, ...keptRows]), r = await turntableStep(c);
  assert.deepEqual(c.asked, [ASK_TURNTABLE], 'one question, at the end');
  assert.deepEqual(c.printed, TURNTABLE_STEPS, 'the steps are printed first');
  assert.deepEqual(pair(r), ['pass', 'KEYS_SHOWED_EVERY_VIEW_AND_RESTORED']);
  const m = r.metrics;
  assert.deepEqual([m.steps, m.turnOvers, m.byGesture, m.byButton, m.copiesTurned, m.capturedCopiesTurned, m.copiesEveryViewByKey, m.bestViews, m.bestViewsByKey, m.keptSteps, m.keptViews, m.keptViewsSeen], [4, 2, 0, 6, 1, 1, 1, 4, 4, 2, 4, 2]);
  assert.deepEqual(pair(L.classifyTurntable(whole.slice(0, 2))), ['fail', 'NOT_EVERY_VIEW_BY_KEY'], 'two of four views shown');
  // a gesture is never needed, and steps by gesture are only counted: they do not stand in for the keys
  const byHand = whole.map(x => ({ ...x, metrics: { ...x.metrics, byGesture: true, byButton: false } }));
  assert.deepEqual([pair(L.classifyTurntable([...byHand, ...keptRows])), L.classifyTurntable([...byHand, ...keptRows]).metrics.byGesture], [['fail', 'NOT_EVERY_VIEW_BY_KEY'], 4]);
  // a copy lifted by pointing has one picture: stepping one is not this part's proof, and it is not mixed up with capture 3's copy
  assert.deepEqual(pair(L.classifyTurntable([...whole.slice(0, 2), turn({ number: 3, captured: false, index: 1, of: 1, over: true }), turn({ number: 3, captured: false, index: 1 }), ...keptRows])), ['fail', 'NOT_EVERY_VIEW_BY_KEY']);
  assert.deepEqual(pair(L.classifyTurntable(whole)), ['fail', 'NO_KEPT_TURNTABLE_TURNED'], 'no kept copy stepped');
  assert.deepEqual(pair(L.classifyTurntable([...whole, turn({ number: -1, kept: true, captured: false, views: 1, of: 1 })])), ['fail', 'NO_KEPT_TURNTABLE_TURNED'], 'a kept copy that came back with one view has no turntable');
});

test('desk-3 capture and turntable receipts: numbers and codes only, within 64; stage order', () => {
  for (const [n, r] of [['capture', L.classifyCapture([capture(), capture({ number: 2 }), capture({ number: 3 })])], ['turntable', L.classifyTurntable([turn(), turn({ number: -1, kept: true, captured: false })])]]) {
    assert.ok(Object.keys(r.metrics).length <= 64, `${n}: ${Object.keys(r.metrics).length} metrics`);
    const clean = sanitizeResult(n, { ...r, durationMs: 1 });
    assert.deepEqual(Object.keys(clean.metrics), Object.keys(r.metrics), `${n}: nothing dropped by the sanitizer`);
    for (const [k, v] of Object.entries(r.metrics)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/, k); assert.equal(typeof v, 'number', k); }
  }
  const { list } = loadProbeList(KIT_ROOT);
  // v6.8.8 D2: part handling joins the stage after the turntable (the turntable starts from the captured copy)
  assert.deepEqual(list.stages['desk-3'], ['kit-self-check', 'locai-launcher', 'native-apps-build', 'desk3-capture', 'desk3-turntable', 'desk3-handling', 'desk3-dock']);
  for (const id of ['desk3-capture', 'desk3-turntable', 'desk3-handling', 'desk3-dock']) { assert.equal(list.probes[id].platform, 'darwin'); assert.match(list.probes[id].title, /no spend; numbered steps, one question at the end/); }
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

/* ── v6.8.8 D2 ── */
const gesture = (o = {}) => row('replica-gesture', { grab: false, grabPinch: false, grabFist: false, move: false, turn: false, twoHand: false, resize: false, enlarged: false, drop: false, dock: false, shovePush: false, shoveSwipe: false, hover: false, flip: false, fromShelf: false, twoHandsInView: false, ...o });
const held = (o = {}) => row('desk-hold', { pinch: false, fist: true, held: 30, missed: 6, ms: 2000, dock: false, byOpen: true, byLost: false, whileClosed: false, ...o });
const shove = (o = {}) => row('desk-shove', { fired: true, push: true, swipe: false, distance: 0.2, speed: 1.2, angle: 10, stayedOpen: true, notOpen: 0, failedDistance: false, failedSpeed: false, failedDirection: false, failedNotOpen: false, awayFromHands: true, awayVsCornersDeg: 175, ...o });

test('desk-3 capture (D2): one more step for holding low over the desk; the receipt reports what was new at the hand', () => {
  numberedSteps(CAPTURE_STEPS, 6);
  assert.ok(CAPTURE_STEPS.includes(' 3. Hold it however is natural, including low over the desk.'), 'the line the planner asked for');
  assert.match(CAPTURE_STEPS.find(l => /^ 7\. /.test(l)), /Do steps 2 to 6/, 'the repeat step names the renumbered steps');
  const tries = [side({ noForeground: false, nothingNew: true, newPicture: true, newTrusted: true, newGuard: 0.1, newUsed: 0, newShareMin: -1, newRefused: 2, newFallback: false }),
    side({ noForeground: false, found: true, newPicture: true, newTrusted: true, newGuard: 0.3, newUsed: 1, newShareMin: 0.9, newRefused: 1, newFallback: false }),
    side({ noForeground: false, found: true, newPicture: false, newTrusted: false, newGuard: -1, newUsed: 1, newShareMin: -1, newRefused: 0, newFallback: true })];
  const m = L.classifyCapture([capture({ nothingNew: 1 }), ...tries]).metrics;
  assert.deepEqual([m.nothingNew, m.newPictureTries, m.newTrustedTries, m.newFallbackTries, m.newRefused, m.medianNewShare, m.medianNewGuard], [1, 2, 2, 1, 3, 0.9, 0.2]);
  const before = L.classifyCapture([capture(), side()]).metrics;
  assert.deepEqual([before.newPictureTries, before.newRefused, before.medianNewShare, before.medianNewGuard], [0, 0, -1, -1], 'rows from before D2: 0 and -1');
});

test('desk-3 handling (D2): numbered steps with full paths, one question; grabs, drops, hold rates, pushes and swipes of five, and every move off the copy', async () => {
  numberedSteps(HANDLING_STEPS, 5);
  assert.ok(HANDLING_STEPS.filter(l => /Put on the stage/.test(l)).length === 2 && HANDLING_STEPS.some(l => /Each time a push or a swipe lets the copy go/.test(l)), 'putting it back between tries is one line of the steps');
  for (const want of [/move it across the camera picture.*five times/, /push it away from you, fast\. Do this five times/, /swipe it sideways, fast\. Do this five times/]) assert.ok(HANDLING_STEPS.some(l => want.test(l)), String(want));
  assert.ok(ASK_HANDLING.length < 110 && /\(y\/s\)$/.test(ASK_HANDLING));
  assert.equal((await handlingStep(ctx([], ['y'], { down: true }))).code, 'LOCAI_NOT_RUNNING');
  assert.equal((await handlingStep(ctx([], ['s']))).code, 'OWNER_SKIPPED');
  assert.deepEqual(pair(await handlingStep(ctx([]))), ['not-run', 'NO_HANDLING_RECORDED']);
  const five = (f) => Array.from({ length: 5 }, f);
  const good = [...five(() => gesture({ grab: true, grabFist: true })), ...five(() => held()), ...five(() => gesture({ shovePush: true })), ...five(() => gesture({ shoveSwipe: true })),
    ...five(() => shove()), ...five(() => shove({ push: false, swipe: true, angle: 85 })), shove({ fired: false, push: false, speed: 0.6, failedSpeed: true, stayedOpen: false, notOpen: 2 }), shove({ fired: false, push: false, distance: 0.08, speed: 0.5, failedDistance: true }), shove({ fired: false, push: false, angle: 170, failedDirection: true, awayFromHands: false, awayVsCornersDeg: -1 })];
  const c = ctx(good), r = await handlingStep(c);
  assert.deepEqual(c.asked, [ASK_HANDLING], 'one question');
  assert.deepEqual(c.printed.slice(0, HANDLING_STEPS.length), HANDLING_STEPS);
  assert.deepEqual(pair(r), ['pass', 'GRABBED_PUSHED_AND_SWIPED']);
  const m = r.metrics;
  assert.deepEqual([m.grabs, m.drops, m.dropsByOpen, m.dropsByLost, m.dropsWhileClosed, m.fistHoldRate, m.pinchHoldRate, m.pushes, m.swipes], [5, 5, 5, 0, 0, 0.83, -1, 5, 5]);
  assert.deepEqual([m.moves, m.movesFired, m.movesStayedOpen, m.failedSpeed, m.failedDistance, m.failedDirection, m.failedNotOpen, m.awayFromHands, m.medianMoveSpeed, m.medianNotFiredSpeed, m.medianAwayVsCornersDeg], [13, 10, 12, 1, 1, 1, 0, 12, 1.2, 0.6, 175]);
  assert.deepEqual(pair(L.classifyHandling([...good, held({ byOpen: false, byLost: true, whileClosed: true })])), ['fail', 'DROPPED_WHILE_CLOSED']);
  assert.deepEqual(pair(L.classifyHandling(good.filter(x => !(x.event === 'replica-gesture' && x.metrics.shovePush)))), ['fail', 'FEWER_THAN_FIVE_PUSHES']);
  assert.deepEqual(pair(L.classifyHandling(good.filter(x => !(x.event === 'replica-gesture' && x.metrics.shoveSwipe)))), ['fail', 'FEWER_THAN_FIVE_SWIPES']);
  assert.deepEqual(pair(L.classifyHandling(good.filter(x => !(x.event === 'replica-gesture' && x.metrics.grab)))), ['fail', 'FEWER_THAN_FIVE_GRABS']);
  assert.ok(Object.keys(m).length <= 64);
  const clean = sanitizeResult('handling', { ...r, durationMs: 1 });
  assert.deepEqual(Object.keys(clean.metrics), Object.keys(m), 'nothing dropped by the sanitizer');
  for (const [k, v] of Object.entries(m)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/, k); assert.equal(typeof v, 'number', k); }
});

test('desk-3 dock (D2): numbered steps, one question; the counts of Mini TAI\'s placements while a chat scrolls', async () => {
  assert.match(DOCK_STEPS[0], /About 2 minutes, no spend\.$/);
  const numbered = DOCK_STEPS.filter(l => /^ ?\d+\. /.test(l));
  assert.deepEqual(numbered.map(l => Number(l.trim().split('.')[0])), [1, 2, 3, 4]);
  for (const l of DOCK_STEPS) assert.ok(l.length <= 150 && !l.includes('\n'));
  assert.ok(DOCK_STEPS.some(l => /artifact/.test(l)) && DOCK_STEPS.some(l => /Scroll the chat .*20 seconds/.test(l)));
  assert.ok(ASK_DOCK.length < 110 && /\(y\/s\)$/.test(ASK_DOCK));
  assert.equal((await dockStep(ctx([], ['s']))).code, 'OWNER_SKIPPED');
  assert.deepEqual(pair(await dockStep(ctx([]))), ['not-run', 'NO_PLACEMENT_RECORDED']);
  const dock = (o = {}) => row('tai-dock', { placements: 10, trigFirst: 0, trigScroll: 8, trigResize: 0, trigRoute: 0, trigMutation: 1, trigObserver: 2, trigTransition: 0, trigHorizon: 0, trigOwner: 0, trigDesk: 0,
    resClear: 2, resLeastCrowded: 8, resNoSafeRegion: 0, resOwner: 0, moved: 1, sizeChanged: 0, kept: 9, idle: 9, movedUnasked: 1, maxPerSecond: 3, maxIdlePerSecond: 3, costMsMedian: 1.2, costMsMax: 4.5, costMsTotal: 14, windowMs: 4800, ...o });
  const c = ctx([dock(), dock({ placements: 4, trigScroll: 4, trigMutation: 0, trigObserver: 0, moved: 0, kept: 4, idle: 4, movedUnasked: 0, maxPerSecond: 6, costMsMax: 2, costMsMedian: 1.6, costMsTotal: 6 })]), r = await dockStep(c);
  assert.deepEqual(c.asked, [ASK_DOCK]); assert.deepEqual(c.printed.slice(0, DOCK_STEPS.length), DOCK_STEPS);
  assert.deepEqual(pair(r), ['pass', 'PLACEMENTS_COUNTED']);
  const m = r.metrics;
  assert.deepEqual([m.rows, m.placements, m.trigScroll, m.trigMutation, m.trigObserver, m.moved, m.kept, m.idle, m.movedUnasked, m.maxPerSecond, m.costMsMax, m.medianCostMs, m.costMsTotal], [2, 14, 12, 1, 2, 1, 13, 13, 1, 6, 4.5, 1.4, 20]);
  assert.ok(Object.keys(m).length <= 64);
  const clean = sanitizeResult('dock', { ...r, durationMs: 1 });
  assert.deepEqual(Object.keys(clean.metrics), Object.keys(m));
  for (const [k, v] of Object.entries(m)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/, k); assert.equal(typeof v, 'number', k); }
});
