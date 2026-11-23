// v6.8.8 D0 — the held-object cut-out, measured (stage desk-3-capture-measure). With the Desk Lab's "Measure held objects"
// switch on, each try of a guided capture is measured and recorded as one `desk-side-measure` row (DeskRecords in
// src/utils/tai/senses/deskProtocol.ts; src/utils/tai/senses/deskMeasure.ts), on the desk camera and, when a close-up
// camera is chosen, on a close-up still taken for that try. Rows come from desk-lib.mjs. Numbers and codes only: no
// picture, no crop, no mask, no name, no owner text. Report-only: a measurement names the cause; nothing here passes or
// fails the cut-out itself.
import { rowsOf as of } from './desk-lib.mjs';

/** The four ways, in the order the receipt lists them: today's (the crop around the hand, the hand taken away by its
 *  outline), the crop with Apple's person mask taking the hand away, the whole frame with the outline, the whole frame
 *  with the person mask. */
export const WAYS = ['cropCaps', 'cropPalm', 'cropPerson'];
// v6.8.8 D1: the whole-frame ways are out (the receipt on f99e2e5b: 0 and 2 of 26 kept), so the receipt no longer lists
// them; `cropPalm` is the cut the Desk Lab uses from D1 (size in square palm lengths of the holding hand in the same
// picture, 0.1 to 12; the desk rule after the hand is taken away), beside `cropCaps`, the old cut, on the same tries.
// `cropPalmRatio` is the kept area in square palm lengths; `cropCapsRatio` the kept area against the area at rest.
// `liftUnknown`: tries where the palm at the desk was not known (lift is only measured now). Every 'no-foreground' of today's way is counted by where it was decided, and
// the kept ratio of each of the two is counted in three bands (the limit is 6).
/** Where a 'no-foreground' was decided (the row's `noForeground`): receipt names. */
export const NO_FOREGROUND = { 'no-instance': 'noFgNoInstance', 'not-in-grip': 'noFgNotInGrip', spanning: 'noFgSpanning' };
/** Reason codes as the rows carry them ('kept' is counted as `<way>Kept`). */
export const REASONS = ['no-foreground', 'only-hand', 'too-small', 'too-big', 'sliver', 'no-mask', 'crop-too-small', 'no-person', 'no-hand', 'no-size', 'no-still', 'other'];
/** A close-up still with no hand, no size at rest, or none at all is a miss on every way at once: counted once per row
 *  (`noHand`, `noSize`, `noStill`), not per way, so a receipt stays within 64 numbers. */
export const ROW_MISSES = ['no-hand', 'no-size', 'no-still'];
const PER_WAY = REASONS.filter(r => !ROW_MISSES.includes(r));
const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase()).replace(/^./, c => c.toUpperCase());
const med = xs => { const s = xs.filter(x => Number.isFinite(x) && x >= 0).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : -1; };
const r2 = x => x < 0 ? -1 : Math.round(x * 100) / 100;
const MEDIANS = ['cropInstances', 'cropGrip', 'cropSpanning', 'cropSurface', 'largestHandShare', 'personOnHand', 'cropShare', 'ms', 'lift', 'cropSpanShare'];
const SPREAD = ['cropCaps', 'cropPalm'];

/** The numbers for one camera's rows: attempts, the medians, and per way how many would have been kept, the median
 *  ratio of the area kept to the area at rest, and a count for each reason that occurred (only those; with the row
 *  misses counted once, at most 63 numbers, within the receipt's 64). v6.8.8 D1: counts, not medians, for where each
 *  'no-foreground' was decided (always all three, 0 included) and for the kept ratio of cropCaps and cropPalm
 *  (`<way>RatioUnder6`, `…6To12`, `…Over12`; tries with no ratio are in none). */
export function measureMetrics(m) {
  const out = { attempts: m.length };
  for (const k of MEDIANS) out[`median${k[0].toUpperCase()}${k.slice(1)}`] = r2(med(m.map(x => x[k])));
  for (const w of WAYS) {
    out[`${w}Kept`] = m.filter(x => x[`${w}Why`] === 'kept').length;
    out[`${w}MedianRatio`] = r2(med(m.map(x => x[`${w}Ratio`])));
  }
  out.liftUnknown = m.filter(x => !(x.lift >= 0)).length;
  for (const [code, name] of Object.entries(NO_FOREGROUND)) out[name] = m.filter(x => x.noForeground === code).length;
  for (const w of SPREAD) {
    const rs = m.map(x => x[`${w}Ratio`]).filter(x => Number.isFinite(x) && x >= 0);
    out[`${w}RatioUnder6`] = rs.filter(x => x < 6).length; out[`${w}Ratio6To12`] = rs.filter(x => x >= 6 && x <= 12).length; out[`${w}RatioOver12`] = rs.filter(x => x > 12).length;
  }
  for (const r of ROW_MISSES) { const n = m.filter(x => x.cropCapsWhy === r).length; if (n) out[camel(r).replace(/^./, c => c.toLowerCase())] = n; }
  for (const w of WAYS) for (const r of PER_WAY) {
    const n = m.filter(x => (x[`${w}Why`] === r) || (r === 'other' && x[`${w}Why`] !== 'kept' && !REASONS.includes(x[`${w}Why`]))).length;
    if (n) out[`${w}${camel(r)}`] = n;
  }
  return out;
}

/** The desk camera's tries, measured. Also how many real tries there were and how many found a view (the `desk-side`
 *  rows), and how many objects were picked up. NOT RUN when nothing was measured: `MEASURE_SWITCH_OFF` when tries
 *  happened without measurements (the switch was off, or LocAI Senses is older than this commit), else `NO_ATTEMPT_RECORDED`. */
export function classifyDeskMeasure(rows) {
  const m = of(rows, 'desk-side-measure').filter(x => x.closeUp !== true), sides = of(rows, 'desk-side');
  const metrics = { triedReal: sides.length, foundReal: sides.filter(x => x.found === true).length, objects: new Set(sides.map(x => x.number)).size, ...measureMetrics(m) };
  if (!m.length) return { status: 'not-run', code: sides.length ? 'MEASURE_SWITCH_OFF' : 'NO_ATTEMPT_RECORDED', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}

/** The close-up camera's stills, one per desk try while none was still being measured. NOT RUN `NO_CLOSE_UP_CHOSEN`
 *  when the desk camera was measured but no close-up row came (no close-up camera, or it was the desk camera). */
export function classifyCloseUpMeasure(rows) {
  const desk = of(rows, 'desk-side-measure').filter(x => x.closeUp !== true), m = of(rows, 'desk-side-measure').filter(x => x.closeUp === true);
  const metrics = { deskAttempts: desk.length, ...measureMetrics(m) };
  if (!m.length) return { status: 'not-run', code: desk.length ? 'NO_CLOSE_UP_CHOSEN' : 'NO_ATTEMPT_RECORDED', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}

/* ── v6.8.8 D1R: stage desk-3, parts capture and turntable ── */
// Rows: `desk-capture` (one per capture from the hand that ended), `desk-side` (one per try), `desk-turntable` (one per
// step or turn-over); DeskRecords in src/utils/tai/senses/deskProtocol.ts. Counts, times, true/false and codes only.
/** A capture counts as an object captured when it made a copy with at least this many views. */
export const CAPTURE_PASS_VIEWS = 4;
const CAPTURE_REASONS = ['noForeground', 'onlyHand', 'mostlyHand', 'tooSmall', 'tooBig', 'blurry', 'sameView', 'noMask', 'nothingNew'];
const sum = (xs, k) => xs.reduce((a, x) => a + (Number.isFinite(x[k]) ? x[k] : 0), 0);
const captured = x => x.copy === true && x.views >= CAPTURE_PASS_VIEWS;

/** Capture from the hand. Each capture is its own object (it is tied to no desk object), so an object captured is a
 *  capture that made a copy with CAPTURE_PASS_VIEWS views or more. PASS `CAPTURED_THREE`: three or more. FAIL
 *  `FEWER_THAN_THREE_CAPTURED`. NOT RUN `NO_CAPTURE_RECORDED`. Reported: captures, objects captured, copies made, tried,
 *  kept, the views and the time of the first three objects captured, how each capture started and ended, hands in view
 *  at the start, how often the followed hand was lost, captures in which no hand was ever followed, tries in which no
 *  hand held anything, each reason's count, and the numbers the gates read with their spreads. */
export function classifyCapture(rows) {
  const c = of(rows, 'desk-capture'), good = c.filter(captured), n = (k, v = true) => c.filter(x => x[k] === v).length;
  const metrics = { captures: c.length, objectsCaptured: good.length, copies: n('copy'), tried: sum(c, 'tried'), kept: sum(c, 'kept'),
    medianViews: r2(med(c.map(x => x.views))), medianRound: r2(med(c.map(x => x.round))), medianOver: r2(med(c.map(x => x.over))), medianMs: r2(med(c.map(x => x.ms))), maxMs: c.length ? Math.max(...c.map(x => x.ms).filter(Number.isFinite), -1) : -1,
    byButton: n('byButton'), byKey: n('byKey'),
    endedIdle: n('idle'), endedFull: n('full'), endedReleased: n('released'), endedHandGone: n('handGone'), endedDiscarded: n('discarded'), endedStopped: n('stopped'),
    handsAtStart0: n('handsAtStart', 0), handsAtStart1: n('handsAtStart', 1), handsAtStart2: c.filter(x => x.handsAtStart >= 2).length,
    lost: sum(c, 'lost'), neverFollowed: n('followed', false), notHeld: sum(c, 'notHeld') };
  for (let i = 1; i <= 3; i++) { const x = good[i - 1]; Object.assign(metrics, { [`views${i}`]: x?.views ?? -1, [`ms${i}`]: x?.ms ?? -1 }); }
  for (const r of CAPTURE_REASONS) metrics[r] = sum(c, r);
  // the numbers the gates read, over every try that reached that gate (`desk-side` rows), so the thresholds can be set from a receipt
  const tries = of(rows, 'desk-side');
  Object.assign(metrics, { medianSharp: r2(med(tries.map(x => x.sharp))), medianHandShare: r2(med(tries.map(x => x.handShare))), medianDifference: r2(med(tries.map(x => x.difference))) });
  // The difference from the last kept view, over the tries that reached that gate, in three bands round the threshold
  // (0.08). The kept area in square palm lengths of the holding hand, over the tries that reached the cut, in four bands
  // (the limit is 12), its median over all of them and over the tries refused as too big; and the median share trimmed
  // as behind the wrist.
  const has = k => tries.map(x => x[k]).filter(x => Number.isFinite(x) && x >= 0), d = has('difference'), p = has('palms');
  Object.assign(metrics, { diffUnder002: d.filter(x => x < 0.02).length, diff002To008: d.filter(x => x >= 0.02 && x < 0.08).length, diffOver008: d.filter(x => x >= 0.08).length,
    palmsUnder1: p.filter(x => x < 1).length, palms1To4: p.filter(x => x >= 1 && x < 4).length, palms4To12: p.filter(x => x >= 4 && x <= 12).length, palmsOver12: p.filter(x => x > 12).length,
    medianPalms: r2(med(p)), medianPalmsTooBig: r2(med(tries.filter(x => x.tooBig === true).map(x => x.palms))), medianBehind: r2(med(tries.map(x => x.behind))) });
  // v6.8.8 D2, the cut keeps what is new at the hand: tries with a picture with no hand to compare with, tries where that
  // comparison was trusted, tries decided by the largest-share-in-the-grip rule (no picture, or not trusted), instances
  // refused as not new, the median lowest share of new pixels of the instances used, and the median guard (the share of
  // the crop's background that differed). Rows from before D2 carry none of these: they read 0 and -1.
  Object.assign(metrics, { newPictureTries: tries.filter(x => x.newPicture === true).length, newTrustedTries: tries.filter(x => x.newTrusted === true).length,
    newFallbackTries: tries.filter(x => x.newFallback === true).length, newRefused: sum(tries, 'newRefused'),
    medianNewShare: r2(med(tries.map(x => x.newShareMin))), medianNewGuard: r2(med(tries.map(x => x.newGuard))) });
  if (!c.length) return { status: 'not-run', code: 'NO_CAPTURE_RECORDED', metrics };
  return good.length >= 3 ? { status: 'pass', code: 'CAPTURED_THREE', metrics } : { status: 'fail', code: 'FEWER_THAN_THREE_CAPTURED', metrics };
}

/** What to print while Ty captures (desk3-capture.mjs): one line as each capture ends. `said` remembers what was
 *  printed (keys only). A capture that made a copy with CAPTURE_PASS_VIEWS views or more is the next object done; any
 *  other says what it kept and to capture that object again. Counts only. */
export function captureProgress(rows, said) {
  const lines = [], c = of(rows, 'desk-capture');
  let done = 0;
  c.forEach((x, i) => {
    const ok = captured(x);
    if (ok) done++;
    if (said.has(i)) return;
    said.add(i);
    if (ok) { if (done <= 3) lines.push(`  object ${done} of 3 done: ${x.views} views kept.`); return; }
    if (done >= 3) return;
    const what = x.discarded === true ? 'that capture was discarded' : x.copy !== true ? 'that capture kept no view, so it made no copy' : `that capture kept ${x.views} view${x.views === 1 ? '' : 's'}, ${CAPTURE_PASS_VIEWS} wanted`;
    lines.push(`  object ${done + 1} of 3: ${what}. Hold it up and capture it again.`);
  });
  return lines;
}

/** The turntable: for each copy a capture made, the views the arrow keys (or previous / next) brought round against the
 *  views it has; and a copy put back from a kept object that was stepped. PASS `KEYS_SHOWED_EVERY_VIEW_AND_RESTORED`: one
 *  captured copy or more with two views or more showed every one by key, and a kept copy with two views or more was
 *  stepped. FAIL `NOT_EVERY_VIEW_BY_KEY`, `NO_KEPT_TURNTABLE_TURNED`. NOT RUN `NO_TURN_RECORDED`. No gesture is needed;
 *  steps by gesture are counted and reported only. */
export function classifyTurntable(rows) {
  const t = of(rows, 'desk-turntable'), live = t.filter(x => x.kept !== true), kept = t.filter(x => x.kept === true);
  const seen = xs => new Set(xs.map(x => `${x.over === true ? 'o' : 'r'}${x.index}`)).size, views = xs => Math.max(0, ...xs.map(x => Number.isFinite(x.views) ? x.views : 0));
  const copies = [...new Set(live.map(x => `${x.captured === true ? 'c' : 'l'}${x.number}`))].map(id => { const all = live.filter(x => `${x.captured === true ? 'c' : 'l'}${x.number}` === id), k = all.filter(x => x.byButton === true); return { captured: id[0] === 'c', views: views(all), byKey: seen(k) }; });
  const whole = copies.filter(x => x.captured && x.views >= 2 && x.byKey >= x.views), best = copies.filter(x => x.captured).sort((a, b) => b.byKey / Math.max(1, b.views) - a.byKey / Math.max(1, a.views))[0];
  const metrics = { steps: t.filter(x => x.flip !== true).length, turnOvers: t.filter(x => x.flip === true).length, byGesture: t.filter(x => x.byGesture === true).length, byButton: t.filter(x => x.byButton === true).length,
    copiesTurned: copies.length, capturedCopiesTurned: copies.filter(x => x.captured).length, copiesEveryViewByKey: whole.length, bestViews: best?.views ?? -1, bestViewsByKey: best?.byKey ?? -1,
    keptSteps: kept.length, keptViews: kept.length ? views(kept) : -1, keptViewsSeen: kept.length ? seen(kept) : -1 };
  if (!t.length) return { status: 'not-run', code: 'NO_TURN_RECORDED', metrics };
  if (!whole.length) return { status: 'fail', code: 'NOT_EVERY_VIEW_BY_KEY', metrics };
  if (!(kept.length && metrics.keptViews >= 2)) return { status: 'fail', code: 'NO_KEPT_TURNTABLE_TURNED', metrics };
  return { status: 'pass', code: 'KEYS_SHOWED_EVERY_VIEW_AND_RESTORED', metrics };
}

/* ── v6.8.8 D2: stage desk-3, part handling ── */
// Rows (DeskRecords in src/utils/tai/senses/deskProtocol.ts): `replica-gesture` (the first frame of each way of handling;
// grab, shovePush, shoveSwipe), `desk-hold` (one per grab that ended: the hold counts for the shape that grabbed, and how
// it ended), `desk-shove` (one per open-hand move that started on the copy, fired or not). Counts and numbers only.
/** Asked of Ty: five of each. */
export const HANDLING_ASKED = 5;
const rate = (held, missed) => held + missed > 0 ? r2(held / (held + missed)) : -1;
/** Handling a copy. PASS `GRABBED_PUSHED_AND_SWIPED`: five grabs or more, five pushes and five swipes fired or more, and
 *  no copy let go while its hand was still closed. FAIL, the first that applies: `DROPPED_WHILE_CLOSED`,
 *  `FEWER_THAN_FIVE_GRABS`, `FEWER_THAN_FIVE_PUSHES`, `FEWER_THAN_FIVE_SWIPES`. NOT RUN `NO_HANDLING_RECORDED`.
 *  Reported: grabs, drops (by an open hand / by the hand not seen; `dropsWhileClosed`: not seen and its last reading
 *  closed), docks, the hold rates of pinch and fist (frames held against frames carried; -1 with none), pushes and
 *  swipes fired, and over the open-hand moves that started on the copy: how many, fired, stayed read open, the median
 *  distance, speed and angle from "away", a count per test failed, how many used "away" from the hands, and the median
 *  angle between that and the corners' value. */
export function classifyHandling(rows) {
  const g = of(rows, 'replica-gesture'), h = of(rows, 'desk-hold'), m = of(rows, 'desk-shove'), n = (xs, k) => xs.filter(x => x[k] === true).length;
  const shape = k => h.filter(x => x[k] === true), pinch = shape('pinch'), fist = shape('fist');
  const metrics = { asked: HANDLING_ASKED, grabs: n(g, 'grab'), drops: h.filter(x => x.dock !== true).length, dropsByOpen: n(h, 'byOpen'), dropsByLost: n(h, 'byLost'), dropsWhileClosed: n(h, 'whileClosed'), docks: n(h, 'dock'),
    pinchHoldRate: rate(sum(pinch, 'held'), sum(pinch, 'missed')), fistHoldRate: rate(sum(fist, 'held'), sum(fist, 'missed')), pinchGrabs: pinch.length, fistGrabs: fist.length,
    pushes: n(g, 'shovePush'), swipes: n(g, 'shoveSwipe'),
    moves: m.length, movesFired: n(m, 'fired'), movesStayedOpen: n(m, 'stayedOpen'),
    medianMoveDistance: r2(med(m.map(x => x.distance))), medianMoveSpeed: r2(med(m.map(x => x.speed))), medianMoveAngle: r2(med(m.map(x => x.angle))),
    medianFiredSpeed: r2(med(m.filter(x => x.fired === true).map(x => x.speed))), medianNotFiredSpeed: r2(med(m.filter(x => x.fired !== true).map(x => x.speed))),
    failedDistance: n(m, 'failedDistance'), failedSpeed: n(m, 'failedSpeed'), failedDirection: n(m, 'failedDirection'), failedNotOpen: n(m, 'failedNotOpen'),
    awayFromHands: n(m, 'awayFromHands'), medianAwayVsCornersDeg: r2(med(m.map(x => x.awayVsCornersDeg))) };
  if (!g.length && !h.length && !m.length) return { status: 'not-run', code: 'NO_HANDLING_RECORDED', metrics };
  if (metrics.dropsWhileClosed > 0) return { status: 'fail', code: 'DROPPED_WHILE_CLOSED', metrics };
  if (metrics.grabs < HANDLING_ASKED) return { status: 'fail', code: 'FEWER_THAN_FIVE_GRABS', metrics };
  if (metrics.pushes < HANDLING_ASKED) return { status: 'fail', code: 'FEWER_THAN_FIVE_PUSHES', metrics };
  if (metrics.swipes < HANDLING_ASKED) return { status: 'fail', code: 'FEWER_THAN_FIVE_SWIPES', metrics };
  return { status: 'pass', code: 'GRABBED_PUSHED_AND_SWIPED', metrics };
}

/* ── v6.8.8 D2: stage desk-3, part dock ── */
// Rows: `tai-dock`, one every few seconds while Mini TAI was placed (src/components/tai/dockStats.ts dockSummary): counts
// per trigger (first, scroll, resize, route, mutation, observer, transition, horizon, owner, desk) and per result (clear,
// least-crowded, no-safe-region, owner), moved, sizeChanged, kept (stayed without re-deciding), idle (neither moved nor
// resized), movedUnasked (moved with no route, arrival or owner's Move asking), the most placements and idle placements in
// one second, and the cost in ms.
const DOCK_SUMS = ['placements', 'trigFirst', 'trigScroll', 'trigResize', 'trigRoute', 'trigMutation', 'trigObserver', 'trigTransition', 'trigHorizon', 'trigOwner', 'trigDesk',
  'resClear', 'resLeastCrowded', 'resNoSafeRegion', 'resOwner', 'moved', 'sizeChanged', 'kept', 'idle', 'movedUnasked', 'costMsTotal', 'windowMs'];
const DOCK_MAX = ['maxPerSecond', 'maxIdlePerSecond', 'costMsMax'];
/** Report-only: PASS `PLACEMENTS_COUNTED` with one placement or more; NOT RUN `NO_PLACEMENT_RECORDED`. The counts say
 *  what triggered his placements while the chat scrolled, and whether he moved or changed size without being asked. */
export function classifyDock(rows) {
  const d = of(rows, 'tai-dock'), metrics = { rows: d.length };
  for (const k of DOCK_SUMS) metrics[k] = Math.round(sum(d, k) * 100) / 100;
  for (const k of DOCK_MAX) metrics[k] = d.length ? Math.max(-1, ...d.map(x => Number.isFinite(x[k]) ? x[k] : -1)) : -1;
  metrics.medianCostMs = r2(med(d.map(x => x.costMsMedian)));
  if (!metrics.placements) return { status: 'not-run', code: 'NO_PLACEMENT_RECORDED', metrics };
  return { status: 'pass', code: 'PLACEMENTS_COUNTED', metrics };
}
