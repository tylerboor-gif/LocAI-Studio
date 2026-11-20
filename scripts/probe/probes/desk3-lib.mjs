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

/* ── v6.8.8 D1: stage desk-3, parts capture and turntable ── */
// Rows: `desk-capture` (one per guided capture that ended), `desk-turntable` (one per step or turn-over); DeskRecords in
// src/utils/tai/senses/deskProtocol.ts. Counts, times, true/false and codes only.
/** A captured object counts when its copy has at least this many views, the at-rest picture included. */
export const CAPTURE_PASS_VIEWS = 4;
const CAPTURE_REASONS = ['noForeground', 'onlyHand', 'mostlyHand', 'tooSmall', 'tooBig', 'blurry', 'sameView', 'noMask'];
const sum = (xs, k) => xs.reduce((a, x) => a + (Number.isFinite(x[k]) ? x[k] : 0), 0);

/** Guided capture: views kept per object (the last capture of each of the first three objects), reasons for the tries
 *  that kept nothing, and the time taken. PASS `CAPTURED_THREE`: three or more objects with CAPTURE_PASS_VIEWS views or
 *  more. FAIL `FEWER_THAN_THREE_CAPTURED`. NOT RUN `NO_CAPTURE_RECORDED`. */
export function classifyCapture(rows) {
  const c = of(rows, 'desk-capture'), numbers = [...new Set(c.map(x => x.number))], last = n => c.filter(x => x.number === n).at(-1);
  const per = numbers.map(last), good = per.filter(x => x.views >= CAPTURE_PASS_VIEWS).length;
  const metrics = { captures: c.length, objects: numbers.length, objectsCaptured: good, tried: sum(c, 'tried'), kept: sum(c, 'kept'),
    medianViews: r2(med(per.map(x => x.views))), medianRound: r2(med(per.map(x => x.round))), medianOver: r2(med(per.map(x => x.over))), medianMs: r2(med(c.map(x => x.ms))), maxMs: c.length ? Math.max(...c.map(x => x.ms).filter(Number.isFinite), -1) : -1,
    byPickup: c.filter(x => x.byPickup === true).length, byPointHold: c.filter(x => x.byPointHold === true).length, byButton: c.filter(x => x.byButton === true).length,
    startedByPickup: c.filter(x => x.startedByPickup === true).length, startedByButton: c.filter(x => x.startedByButton === true).length,
    endedIdle: c.filter(x => x.idle === true).length, endedFull: c.filter(x => x.full === true).length, endedSetDown: c.filter(x => x.setDown === true).length, endedClosed: c.filter(x => x.closed === true || x.stopped === true).length };
  for (let i = 1; i <= 3; i++) { const x = per[i - 1]; Object.assign(metrics, { [`views${i}`]: x?.views ?? -1, [`ms${i}`]: x?.ms ?? -1 }); }
  for (const r of CAPTURE_REASONS) metrics[r] = sum(c, r);
  // the numbers the gates read, over every try that reached that gate (`desk-side` rows), so the thresholds can be set from a receipt
  const tries = of(rows, 'desk-side');
  Object.assign(metrics, { medianSharp: r2(med(tries.map(x => x.sharp))), medianHandShare: r2(med(tries.map(x => x.handShare))), medianDifference: r2(med(tries.map(x => x.difference))) });
  // D1 correction, so the planner can tune from the next receipt. The difference from the last kept view, over the tries
  // that reached that gate, in three bands round the threshold (0.08). The kept area in square palm lengths of the
  // holding hand, over the tries that reached the cut, in four bands (the limit is 12), its median over all of them and
  // over the tries refused as too big; and the median share trimmed as behind the wrist.
  const has = k => tries.map(x => x[k]).filter(x => Number.isFinite(x) && x >= 0), d = has('difference'), p = has('palms');
  Object.assign(metrics, { diffUnder002: d.filter(x => x < 0.02).length, diff002To008: d.filter(x => x >= 0.02 && x < 0.08).length, diffOver008: d.filter(x => x >= 0.08).length,
    palmsUnder1: p.filter(x => x < 1).length, palms1To4: p.filter(x => x >= 1 && x < 4).length, palms4To12: p.filter(x => x >= 4 && x <= 12).length, palmsOver12: p.filter(x => x > 12).length,
    medianPalms: r2(med(p)), medianPalmsTooBig: r2(med(tries.filter(x => x.tooBig === true).map(x => x.palms))), medianBehind: r2(med(tries.map(x => x.behind))) });
  if (!c.length) return { status: 'not-run', code: 'NO_CAPTURE_RECORDED', metrics };
  return good >= 3 ? { status: 'pass', code: 'CAPTURED_THREE', metrics } : { status: 'fail', code: 'FEWER_THAN_THREE_CAPTURED', metrics };
}

/** What to print while Ty captures (desk3-capture.mjs): one line as each capture ends. `said` remembers what was
 *  printed (keys only). An object is done when its copy has CAPTURE_PASS_VIEWS views or more; with fewer the line says
 *  how to add more. Numbers only: the desk's own number for the object is not printed, only its place in this run. */
export function captureProgress(rows, said) {
  const lines = [], c = of(rows, 'desk-capture'), order = [...new Set(c.map(x => x.number))];
  c.forEach((x, i) => {
    if (said.has(i)) return;
    said.add(i);
    const k = order.indexOf(x.number) + 1;
    if (k > 3) return;
    lines.push(x.views >= CAPTURE_PASS_VIEWS ? `  object ${k} of 3 done: ${x.views} views kept.` : `  object ${k} of 3: ${x.views} view${x.views === 1 ? '' : 's'} so far, ${CAPTURE_PASS_VIEWS} wanted. Enlarge its copy and pick it up again to add more.`);
  });
  return lines;
}

/** The turntable: for each copy with more than one view, the views the hands brought round (a step or a turn-over by
 *  gesture) against the views it has; and a copy put back from a kept object that turned. PASS `TURNED_AND_RESTORED`:
 *  one copy or more showed every view by gesture, and a kept copy with two views or more stepped. FAIL
 *  `NOT_EVERY_VIEW_BY_GESTURE`, `NO_KEPT_TURNTABLE_TURNED`. NOT RUN `NO_TURN_RECORDED`. */
export function classifyTurntable(rows) {
  const t = of(rows, 'desk-turntable'), live = t.filter(x => x.kept !== true), kept = t.filter(x => x.kept === true);
  const seen = xs => new Set(xs.map(x => `${x.over === true ? 'o' : 'r'}${x.index}`)).size, views = xs => Math.max(0, ...xs.map(x => Number.isFinite(x.views) ? x.views : 0));
  const copies = [...new Set(live.map(x => x.number))].map(n => { const all = live.filter(x => x.number === n), g = all.filter(x => x.byGesture === true); return { views: views(all), byGesture: seen(g) }; });
  const whole = copies.filter(x => x.views >= 2 && x.byGesture >= x.views), best = copies.slice().sort((a, b) => b.byGesture / Math.max(1, b.views) - a.byGesture / Math.max(1, a.views))[0];
  const metrics = { steps: t.filter(x => x.flip !== true).length, turnOvers: t.filter(x => x.flip === true).length, byGesture: t.filter(x => x.byGesture === true).length, byButton: t.filter(x => x.byButton === true).length,
    copiesTurned: copies.length, copiesEveryViewByGesture: whole.length, bestViews: best?.views ?? -1, bestViewsByGesture: best?.byGesture ?? -1,
    keptSteps: kept.length, keptViews: kept.length ? views(kept) : -1, keptViewsSeen: kept.length ? seen(kept) : -1 };
  if (!t.length) return { status: 'not-run', code: 'NO_TURN_RECORDED', metrics };
  if (!whole.length) return { status: 'fail', code: 'NOT_EVERY_VIEW_BY_GESTURE', metrics };
  if (!(kept.length && metrics.keptViews >= 2)) return { status: 'fail', code: 'NO_KEPT_TURNTABLE_TURNED', metrics };
  return { status: 'pass', code: 'TURNED_AND_RESTORED', metrics };
}
