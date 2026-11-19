// v6.8.8 D0 — the Desk Lab's measuring switch for a held object ("Measure held objects", off by default).
// Off: the call to LocAI Senses is exactly what it was (no `measure`), the run takes no measuring seam, and a try records
// only its `desk-side` row, as before. On: the call carries `desk.measure`; each measured try is one `desk-side-measure`
// row of numbers and closed-list codes for the desk camera and, with a close-up camera, one for a close-up still (one at
// a time); nothing after Stop. LocAI Senses' side (Swift) runs the measurement only when `desk.measure` is true.
import '../support/setup';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deskTrackArgs, type DeskFrame, type DeskRun, type DeskRunOptions } from '../../src/utils/tai/senses/deskLab';
import { DeskSession } from '../../src/utils/tai/senses/deskSession';
import { DeskWatch, type DeskCloseUpMeasure } from '../../src/utils/tai/senses/deskWatch';
import { ReplicaStage } from '../../src/utils/tai/senses/replicaStage';
import { deskMeasureOn, deskMeasureRow, setDeskMeasureOn } from '../../src/utils/tai/senses/deskMeasure';
import type { DeskCorners, DeskSideMeasureInfo } from '../../src/utils/tai/senses/deskProtocol';
import type { PagePicture } from '../../src/utils/tai/senses/deskPicture';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const CORNERS: DeskCorners = [[0.05, 0.95], [0.95, 0.95], [0.95, 0.05], [0.05, 0.05]];
const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));
const MEASURED: DeskSideMeasureInfo = { object: 7, side: 200001, found: false, reason: 'no-foreground', hands: 1, restPalm2: 0.42, cropShare: 0.0811,
  cropInstances: 3, frameInstances: 5, cropGrip: 1, frameGrip: 2, cropSpanning: 1, frameSpanning: 0, largestHandShare: 0.61, personOnHand: 0.12, ms: 140,
  lift: 1.8, cropSpanShare: 0.37, cropSurface: 0, cropPalmWhy: 'no-foreground', cropPalmRatio: -1,
  cropCapsWhy: 'no-foreground', cropCapsRatio: -1, cropPersonWhy: 'no-person', cropPersonRatio: -1, frameCapsWhy: 'too-big', frameCapsRatio: 7.2, framePersonWhy: 'kept', framePersonRatio: 1.4 };

proves({ ...C, id: 'v688.desk.measure_off_asks_senses_exactly_as_before', sourceRef: 'deskLab.deskTrackArgs' }, () => {
  const base = { deviceId: 'cam', fps: 30, preview: false, corners: CORNERS };
  assert.deepEqual(deskTrackArgs(base), { deviceId: 'cam', fps: 30, preview: false, desk: { corners: CORNERS } }, 'off: the track call as it was');
  assert.deepEqual(deskTrackArgs({ ...base, measureSides: false }), deskTrackArgs(base));
  assert.deepEqual(deskTrackArgs({ ...base, measureSides: true }), { deviceId: 'cam', fps: 30, preview: false, desk: { corners: CORNERS, measure: true } }, 'on: desk.measure');
  assert.deepEqual(deskTrackArgs({ deviceId: 'cam', measureSides: true }), { deviceId: 'cam', fps: 30, preview: false }, 'no work area: no desk, so nothing to measure');
  assert.deepEqual(deskTrackArgs({ deviceId: 'cam', replayFile: 'desk-clip.ldc', measureSides: true }), { file: 'desk-clip.ldc' }, 'a replay is never measured');
});

proves({ ...C, id: 'v688.desk.measure_switch_is_off_unless_turned_on', sourceRef: 'deskMeasure.deskMeasureOn / setDeskMeasureOn' }, () => {
  localStorage.removeItem('locai.deskLab.measureSides');
  assert.equal(deskMeasureOn(), false);
  setDeskMeasureOn(true); assert.equal(deskMeasureOn(), true);
  setDeskMeasureOn(false); assert.equal(deskMeasureOn(), false);
});

await provesAsync({ ...C, id: 'v688.desk.measure_off_run_takes_no_measuring_seam', sourceRef: 'deskSession.DeskSession.start → startDeskRun options' }, async () => {
  const runs: DeskRunOptions[] = [];
  const startRun = (o: DeskRunOptions): DeskRun => { runs.push(o); return { stop: () => {}, done: new Promise(() => {}) }; };
  const picture = () => ({ status: { pageVideoLive: true, previewFallback: false, videoFps: 30, reason: null }, open: async () => true, startPreview: () => {}, sample: () => {}, attachVideo: () => {}, source: () => ({ video: null, bitmap: null, aspect: null }), close: () => {} }) as unknown as PagePicture;
  const make = () => new DeskSession({ startRun, picture: picture as never, emit: (async () => null) as never, readoutMs: 100000 });
  const off = make();
  await off.start({ id: 'cam', label: 'Desk webcam' }, null, { corners: CORNERS });
  assert.deepEqual(Object.keys(runs[0]).sort(), ['corners', 'deviceId', 'fps', 'onDeskObject', 'onDeskSide', 'onFrame', 'preview', 'replayFile'], 'off: the options a run had before');
  off.stop();
  const on = make(), got: DeskSideMeasureInfo[] = [];
  on.onDeskSideMeasure(m => got.push(m));
  await on.start({ id: 'cam', label: 'Desk webcam' }, null, { corners: CORNERS, measureSides: true });
  assert.equal(runs[1].measureSides, true);
  runs[1].onDeskSideMeasure?.(MEASURED);
  assert.deepEqual(got, [MEASURED], 'on: each measured try reaches the Desk Lab');
  on.stop();
  runs[1].onDeskSideMeasure?.(MEASURED);
  assert.equal(got.length, 1, 'nothing after Stop');
});

proves({ ...C, id: 'v688.desk.measure_row_is_numbers_and_closed_codes', sourceRef: 'deskMeasure.deskMeasureRow' }, () => {
  const r = deskMeasureRow(MEASURED, { closeUp: false });
  assert.deepEqual(r, { closeUp: false, found: false, hands: 1, cropShare: 0.0811, cropInstances: 3, frameInstances: 5, cropGrip: 1, frameGrip: 2, cropSpanning: 1, frameSpanning: 0,
    largestHandShare: 0.61, personOnHand: 0.12, ms: 140, cropCapsWhy: 'no-foreground', cropCapsRatio: -1, cropPersonWhy: 'no-person', cropPersonRatio: -1,
    frameCapsWhy: 'too-big', frameCapsRatio: 7.2, framePersonWhy: 'kept', framePersonRatio: 1.4,
    lift: 1.8, cropSpanShare: 0.37, cropSurface: 0, noForeground: 'spanning', cropPalmWhy: 'no-foreground', cropPalmRatio: -1 });
  // v6.8.8 D1: where a no-foreground was decided, from the counts of the same cut; '' when today's way ended any other way
  const nf = (o: Partial<DeskSideMeasureInfo>) => deskMeasureRow({ ...MEASURED, ...o }, { closeUp: false }).noForeground;
  assert.deepEqual([nf({ cropInstances: 0, cropGrip: 0, cropSpanning: 0 }), nf({ cropInstances: 2, cropGrip: 0, cropSpanning: 0 }), nf({ cropInstances: 2, cropGrip: 2, cropSpanning: 2 }), nf({ cropCapsWhy: 'too-big' }), deskMeasureRow(null, { closeUp: true, miss: 'no-hand' }).noForeground],
    ['no-instance', 'not-in-grip', 'spanning', '', '']);
  // old against new on one try: the old cut says too big against the outline at rest, the cut sized in palm lengths keeps it (2.96 square palms)
  const raised = deskMeasureRow({ ...MEASURED, cropCapsWhy: 'too-big', cropCapsRatio: 9.6, cropPalmWhy: 'kept', cropPalmRatio: 2.96 }, { closeUp: false });
  assert.deepEqual([raised.cropCapsWhy, raised.cropCapsRatio, raised.cropPalmWhy, raised.cropPalmRatio, raised.lift], ['too-big', 9.6, 'kept', 2.96, 1.8]);
  const older = { ...MEASURED } as Record<string, unknown>; delete older.cropPalmWhy; delete older.cropPalmRatio; delete older.lift;
  const old = deskMeasureRow({ ...older, cropCapsWhy: 'too-big', cropCapsRatio: 7 } as DeskSideMeasureInfo, { closeUp: false });
  assert.deepEqual([old.cropPalmWhy, old.cropPalmRatio, old.lift], ['too-big', 7, -1], 'LocAI Senses from before D1: the new way says what the old said, lift unknown');
  const odd = deskMeasureRow({ ...MEASURED, cropCapsWhy: 'a name', frameInstances: Number.NaN, personOnHand: -3 } as DeskSideMeasureInfo, { closeUp: false });
  assert.deepEqual([odd.cropCapsWhy, odd.frameInstances, odd.personOnHand], ['other', -1, -1], 'anything off the list is "other"; a bad number is -1');
  const miss = deskMeasureRow(null, { closeUp: true, miss: 'no-hand', hands: 0 });
  assert.deepEqual([miss.closeUp, miss.found, miss.hands, miss.cropCapsWhy, miss.framePersonWhy, miss.cropInstances], [true, false, 0, 'no-hand', 'no-hand', -1], 'a close-up still with no hand');
  for (const v of Object.values(r)) assert.ok(typeof v === 'number' || typeof v === 'boolean' || /^[a-z-]+$/.test(String(v)), `numbers, flags and codes only: ${v}`);
});

await provesAsync({ ...C, id: 'v688.desk.measured_tries_are_rows_desk_and_close_up', sourceRef: 'deskWatch.DeskWatch.deskSideMeasure' }, async () => {
  const records: Array<{ event: string; metrics: Record<string, unknown> }> = [];
  const stage = new ReplicaStage({ lift: async () => ({ found: false, reason: 'failed', message: 'none' }), record: () => {}, now: () => 0, momentMs: 5 });
  const watch = new DeskWatch({ stage, record: (event, metrics) => records.push({ event, metrics: metrics as unknown as Record<string, unknown> }) });
  const of = (event: string) => records.filter(r => r.event === event).map(r => r.metrics);
  // Off: a try records its desk-side row only (no object known for it here, so not even that), and no measure row.
  stage.runStarted('desk', null); watch.start(CORNERS);
  await watch.deskSide({ object: 7, side: 200001, n: 0, found: false, reason: 'no-foreground', ratio: -1 });
  assert.deepEqual(of('desk-side-measure'), []);
  // On, desk camera only.
  await watch.deskSideMeasure(MEASURED);
  assert.deepEqual(of('desk-side-measure'), [deskMeasureRow(MEASURED, { closeUp: false })]);
  // On, with a close-up camera: one close-up still per try, one at a time; the size at rest is passed in palm lengths.
  watch.stop(); records.length = 0;
  let release!: () => void; const asked: number[] = [];
  const closeUp: DeskCloseUpMeasure = async restPalm2 => { asked.push(restPalm2); await new Promise<void>(r => { release = r; }); return { hands: 1, reason: null, measure: { ...MEASURED, hands: 1 } }; };
  watch.start(CORNERS, false, closeUp);
  const first = watch.deskSideMeasure(MEASURED);
  await tick(); await watch.deskSideMeasure(MEASURED);   // the still for the first try is still being measured
  release(); await first;
  assert.deepEqual(asked, [0.42], 'one close-up still at a time');
  assert.deepEqual(of('desk-side-measure').map(m => m.closeUp), [false, false, true], 'two desk rows, one close-up row');
  // A close-up still that could not be taken says so on every way.
  watch.stop(); records.length = 0;
  watch.start(CORNERS, false, async () => null);
  await watch.deskSideMeasure(MEASURED);
  assert.deepEqual(of('desk-side-measure').filter(m => m.closeUp === true).map(m => [m.cropCapsWhy, m.framePersonWhy]), [['no-still', 'no-still']]);
  watch.stop(); records.length = 0;
  await watch.deskSideMeasure(MEASURED);
  assert.deepEqual(records, [], 'nothing after Stop');
});

proves({ ...C, id: 'v688.desk.senses_measures_only_when_asked', evidence: 'artifact', sourceRef: 'Senses/HandPoseModule.swift, Senses/ObjectLiftModule.swift' }, () => {
  // Swift is compiled on the sandbox Mac, not here: this pins the one way the measurement is reached in LocAI Senses.
  const hp = readFileSync('scripts/tai-native/Senses/HandPoseModule.swift', 'utf8'), ol = readFileSync('scripts/tai-native/Senses/ObjectLiftModule.swift', 'utf8');
  assert.match(hp, /var measureSides = false/, 'off by default');
  assert.match(hp, /let measureSides = \(\(call\.args\["desk"\] as\? \[String: Any\]\)\?\["measure"\] as\? Bool\) == true/, 'set only from desk.measure');
  assert.equal(hp.match(/deskMeasureSide\(/g)?.length, 1, 'one call');
  assert.match(hp, /if measure \{\s*\n\s*var m = deskMeasureSide\(/, 'and it is behind the switch');
  assert.match(ol, /var result = measure \? liftMeasure\(from: image, restPalm2: restPalm2\) : liftObject\(from: image, focus: focus, framed: framed, boxOnly: boxOnly\)/, 'a lift without measure is the lift it was');
});

finishEvidenceSuite('v6.8.8 D0 — the Desk Lab measuring switch: off changes nothing; on records numbers and codes');
