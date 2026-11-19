// v6.8.8 D0 — the held-object cut-out, measured (stage desk-3-capture-measure). With the Desk Lab's "Measure held objects"
// switch on, each "more sides" try is measured four ways and recorded as one `desk-side-measure` row (DeskRecords in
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
// them; `cropPalm` is cropCaps with the upper limit widened by lift² (how the Desk Lab cuts from D1), beside `cropCaps`,
// the band as it was, on the same tries. Every 'no-foreground' of today's way is counted by where it was decided, and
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
const MEDIANS = ['cropInstances', 'cropGrip', 'cropSpanning', 'largestHandShare', 'personOnHand', 'cropShare', 'ms', 'lift', 'cropSpanShare'];
const SPREAD = ['cropCaps', 'cropPalm'];

/** The numbers for one camera's rows: attempts, the medians, and per way how many would have been kept, the median
 *  ratio of the area kept to the area at rest, and a count for each reason that occurred (only those; with the row
 *  misses counted once, at most 61 numbers, within the receipt's 64). v6.8.8 D1: counts, not medians, for where each
 *  'no-foreground' was decided (always all three, 0 included) and for the kept ratio of cropCaps and cropPalm
 *  (`<way>RatioUnder6`, `…6To12`, `…Over12`; tries with no ratio are in none). */
export function measureMetrics(m) {
  const out = { attempts: m.length };
  for (const k of MEDIANS) out[`median${k[0].toUpperCase()}${k.slice(1)}`] = r2(med(m.map(x => x[k])));
  for (const w of WAYS) {
    out[`${w}Kept`] = m.filter(x => x[`${w}Why`] === 'kept').length;
    out[`${w}MedianRatio`] = r2(med(m.map(x => x[`${w}Ratio`])));
  }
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
