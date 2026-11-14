// v6.8.7.3 D7 (Gate 5) — shared by the pickup-b replicator probes. While Ty uses the Desk Lab the page records, in
// LocAI's local telemetry store (suite hands-workspace), one numbers-and-flags record for each:
//   replica-standby  the close-up camera held ready at Start: warm, onDemand, standbyMs
//   replica-spot     the Desk Lab asked where the object in a still hand (or between two framing hands) is, for the border:
//                    found, framed, ms, boxWidth, boxHeight (shares of the picture)
//   replica-lift     every lift that asked for a still (a raise, the Expand gesture around something, the button): found,
//                    fellBack, lifted, paired, framed, aimed, raised, button, noClearObject, closeUpChosen, iphone, warm,
//                    stillMs, analyzeMs, totalMs, gestureToReplicaMs, still and cut-out sizes, hands
//   replica-gesture  the first frame of a move, a turn or the loupe, and each dock, dismiss and flip (one flag true)
//   replica-look     a cut-out sent down the look path: sent, unavailable, expanded, first, asked
// together with the Desk Lab's own per-second summaries (pickup-desk-lib.mjs). A probe can't hold an object up, so it asks
// Ty to do it and reads the records back for this exact commit. No picture, no text: numbers, flags and codes only.
import { launcher } from './launcher-client.mjs';
import { sourceRows } from './hands-workspace-evidence.mjs';
import { median } from './pickup-desk-lib.mjs';

export const GESTURES = ['move', 'rotate', 'loupe', 'dock', 'dismiss', 'flip'];
const r1 = x => x == null ? -1 : Math.round(x * 10) / 10;
const cap = s => s[0].toUpperCase() + s.slice(1);

/** Every Desk Lab record since `since` for this commit: { notRunning, rows: [{ event, runId, at, metrics }] }. */
export async function replicaRows(ctx, since) {
  const r = await launcher(ctx, '/tai/telemetry/bench?suite=hands-workspace&limit=500');
  if (r.notRunning) return { notRunning: true, rows: [] };
  if (!r.ok) return { rows: [] };
  return { rows: sourceRows(r.body.runs, ctx.identity, since).filter(x => /^replica-|^gesture-sample$/.test(String(x.event))).sort((a, b) => a.at - b.at) };
}
const of = (rows, event) => rows.filter(r => r.event === event).map(r => r.metrics ?? {});

/** A lift on Ty's desk: still taken, object found in hand, cut-out size, time from gesture to replica. */
export function classifyLift(rows, ownerSawCopy = null) {
  const lifts = of(rows, 'replica-lift'), found = lifts.filter(m => m.found === true && (m.lifted === true || m.paired === true)), best = found.at(-1) ?? lifts.at(-1);
  const metrics = { lifts: lifts.length, found: found.length, stillTaken: lifts.some(m => m.stillWidth > 0),
    stillWidth: best?.stillWidth ?? -1, stillHeight: best?.stillHeight ?? -1, cutoutWidth: best?.cutoutWidth ?? -1, cutoutHeight: best?.cutoutHeight ?? -1, cutoutBytes: best?.cutoutBytes ?? -1,
    stillMs: r1(median(found.map(m => m.stillMs))), analyzeMs: r1(median(found.map(m => m.analyzeMs).filter(x => x >= 0))), gestureToReplicaMs: r1(median(found.map(m => m.gestureToReplicaMs))),
    fromIphone: found.some(m => m.iphone === true), fellBack: lifts.some(m => m.fellBack === true),
    raised: found.filter(m => m.raised === true).length, framed: found.filter(m => m.framed === true).length, byButton: found.filter(m => m.button === true).length,
    noClearObject: lifts.filter(m => m.noClearObject === true).length, borders: of(rows, 'replica-spot').length, bordersFound: of(rows, 'replica-spot').filter(m => m.found === true).length };
  // Owner Checkpoint B (c34e6835): the "object" was 1920 of 1920 pixels wide, the whole desk. A cut-out that is nearly the
  // whole still is not a lift of an object, whatever Ty saw.
  metrics.cutoutIsWholePicture = metrics.cutoutWidth > 0 && metrics.stillWidth > 0 && metrics.cutoutWidth >= metrics.stillWidth * 0.9 && metrics.cutoutHeight >= metrics.stillHeight * 0.9;
  if (ownerSawCopy !== null) metrics.ownerSawCopy = ownerSawCopy;
  if (!lifts.length) return { status: 'not-run', code: 'NO_LIFT_RECORDED', metrics };
  if (!metrics.stillTaken) return { status: 'fail', code: 'NO_STILL_TAKEN', metrics };
  if (!found.length) return { status: 'fail', code: 'NOTHING_FOUND_IN_HAND', metrics };
  if (metrics.cutoutIsWholePicture) return { status: 'fail', code: 'CUTOUT_IS_THE_WHOLE_PICTURE', metrics };
  if (ownerSawCopy === false) return { status: 'fail', code: 'OWNER_SAW_NO_COPY', metrics };
  return { status: 'pass', code: 'LIFTED', metrics };
}

/** Each of the six new gestures recognised at least once. A missing one is named by a flag. */
export function classifyGestures(rows) {
  const g = of(rows, 'replica-gesture'), metrics = { gestures: g.length };
  for (const k of GESTURES) { metrics[k] = g.filter(m => m[k] === true).length; if (!metrics[k]) metrics[`missing${cap(k)}`] = true; }
  if (!g.length) return { status: 'not-run', code: 'NO_GESTURE_RECORDED', metrics };
  return GESTURES.every(k => metrics[k] > 0) ? { status: 'pass', code: 'ALL_SIX_RECOGNISED', metrics } : { status: 'fail', code: 'GESTURE_NOT_RECOGNISED', metrics };
}

/** The look path fired only when a copy was enlarged: every look carries `expanded`, and none came before the first enlarge. */
export function classifyLook(rows) {
  const looks = rows.filter(r => r.event === 'replica-look'), sent = looks.filter(r => r.metrics?.sent === true), lifts = rows.filter(r => r.event === 'replica-lift');
  const firstLift = lifts.find(r => r.metrics?.found === true)?.at ?? null, firstLook = sent[0]?.at ?? null;
  const metrics = { lifts: lifts.filter(r => r.metrics?.found === true).length, handled: of(rows, 'replica-gesture').length, looks: sent.length, looksWhileExpanded: sent.filter(r => r.metrics?.expanded === true).length,
    looksNotExpanded: sent.filter(r => r.metrics?.expanded !== true).length, unavailable: looks.filter(r => r.metrics?.unavailable === true).length,
    msFromLiftToFirstLook: firstLift != null && firstLook != null ? firstLook - firstLift : -1 };
  if (metrics.looksNotExpanded) return { status: 'fail', code: 'LOOK_WITHOUT_EXPAND', metrics };
  if (!metrics.lifts) return { status: 'not-run', code: 'NO_LIFT_RECORDED', metrics };
  if (!sent.length) return metrics.unavailable ? { status: 'not-run', code: 'TAI_COULD_NOT_LOOK', metrics } : { status: 'not-run', code: 'NO_LOOK_RECORDED', metrics };
  return { status: 'pass', code: 'LOOK_ONLY_ON_EXPAND', metrics };
}

/** The iPhone as close-up camera: what standby costs, whether it disturbs the webcam, and the time to a still per camera.
 *  Compares the run with the iPhone held ready against the run without it (Ty makes both). */
export function classifyCloseUp(rows, thermalNominal = null) {
  const runs = [...new Set(rows.map(r => r.runId))].map(id => rows.filter(r => r.runId === id));
  const warmRun = runs.findLast(rs => rs.some(r => r.event === 'replica-standby' && r.metrics?.warm === true));
  const plainRun = runs.findLast(rs => !rs.some(r => r.event === 'replica-standby') && rs.some(r => r.event === 'gesture-sample'));
  const sums = rs => (rs ?? []).filter(r => r.event === 'gesture-sample' && r.metrics?.summary === true && r.metrics?.sensesTracking === true).map(r => r.metrics);
  const withHand = ms => ms.filter(m => m.hands > 0), a = sums(warmRun), b = sums(plainRun);
  const lifts = of(rows, 'replica-lift').filter(m => m.stillWidth > 0), phone = lifts.filter(m => m.iphone === true), webcam = lifts.filter(m => m.iphone !== true);
  const standby = of(warmRun ?? [], 'replica-standby').find(m => m.warm === true);
  const metrics = {
    standbyWarm: !!standby, standbyMs: standby?.standbyMs ?? -1, onDemand: of(rows, 'replica-standby').some(m => m.onDemand === true),
    secondsWithStandby: a.length, secondsWithout: b.length,
    cpuWithStandby: r1(median(a.map(m => m.cpuPercent).filter(x => x >= 0))), cpuWithout: r1(median(b.map(m => m.cpuPercent).filter(x => x >= 0))),
    analysisFpsWithStandby: r1(median(withHand(a).map(m => m.fps))), analysisFpsWithout: r1(median(withHand(b).map(m => m.fps))),
    videoFpsWithStandby: r1(median(a.map(m => m.videoFps).filter(x => x >= 0))), videoFpsWithout: r1(median(b.map(m => m.videoFps).filter(x => x >= 0))),
    stillMsIphone: r1(median(phone.map(m => m.stillMs))), stillMsIphoneWarm: r1(median(phone.filter(m => m.warm === true).map(m => m.stillMs))), stillMsWebcam: r1(median(webcam.map(m => m.stillMs))),
    iphoneLifts: phone.length, webcamLifts: webcam.length, iphoneFellBack: of(rows, 'replica-lift').filter(m => m.fellBack === true).length,
  };
  if (thermalNominal !== null) metrics.thermalNominal = thermalNominal;
  if (!warmRun) return { status: 'not-run', code: of(rows, 'replica-standby').length ? 'IPHONE_NOT_WARM' : 'NO_IPHONE_RUN', metrics };
  if (a.length < 5) return { status: 'not-run', code: 'STANDBY_RUN_TOO_SHORT', metrics };
  if (!phone.length) return { status: 'fail', code: 'NO_IPHONE_STILL', metrics };
  // Standby must not slow the hand tracking: a clear drop against the run without it, or against the 15 a second it aims for.
  const drop = metrics.analysisFpsWithout > 0 ? metrics.analysisFpsWithout - metrics.analysisFpsWithStandby : 15 - metrics.analysisFpsWithStandby;
  if (metrics.analysisFpsWithStandby >= 0 && drop >= 3) return { status: 'fail', code: 'STANDBY_DISTURBS_WEBCAM', metrics };
  if (metrics.cpuWithout >= 0 && metrics.cpuWithStandby - metrics.cpuWithout >= 25) return { status: 'fail', code: 'STANDBY_COSTLY', metrics };
  if (thermalNominal === false) return { status: 'fail', code: 'STANDBY_WARMS_THE_MAC', metrics };
  return { status: 'pass', code: b.length ? 'MEASURED' : 'MEASURED_NO_BASELINE', metrics };
}
