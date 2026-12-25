// v6.8.8.11 session 2, Gate A (pure and module tests): the background work's looks and neurons. The Dreaming loop (dreaming.ts), the Check-up sweep and the note's
// pulse (backgroundLook.ts), the three work neurons (taiModel.pickBackgroundNode, deliveryBus), the labels that never cover each other (TaiDelivery spreadLabels, ranFor),
// the marks (jobs/background.ts), the sleep watcher (sleep/sleepWork.ts), a check-up whose launcher is gone (useCheckRun progressReader), a saved look without the
// Dreaming sliders, and the stage corner's line (TaiDoingLine). Real modules; stand-ins: made-up jobs and statuses, a fake progress read, a seeded random. No network,
// no model, nothing dated. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DREAM_CYCLE_S, DREAM_CAMOUFLAGE_S, DREAM_SURGE_S, DREAM_SETTLE_S, DREAM_PALETTE, DREAM_DEFAULTS, dreamAt, dreamHue, dreamWave, dreamShape } from '../../src/components/tai/dreaming';
import { BACKGROUND_LOOKS, BACKGROUND_LABEL, BACKGROUND_COLOR, BACKGROUND_CLUSTER, SWEEP_STEP_S, sweepAt, notePulse, isBackgroundLook } from '../../src/components/tai/backgroundLook';
import { buildTaiGraph, TAI_QUALITY, TAI_CLUSTERS, clusterIndex, changesCandidates, pickChangesNode, pickBackgroundNode, hopDistances, seededRandom, BACKGROUND_MIN_HOPS, type TaiQuality } from '../../src/components/tai/taiModel';
import { setOpenNode, setNodeLevel, openNodeState, NODE_KINDS, WORK_NODE_KINDS, __resetDeliveryBusForTests } from '../../src/components/tai/deliveryBus';
import { BACKGROUND_TINT, HORIZON_DEFAULTS, sanitizeTaiAppearance, type TaiAppearance } from '../../src/components/tai/horizon/horizonBus';
import { spreadLabels, ranFor, type LabelBox } from '../../src/components/TaiDelivery';
import { markBackground, endBackground, backgroundMark, backgroundNow, backgroundRevision, subscribeBackground, noteJob, resetBackgroundForTests, BACKGROUND_KINDS } from '../../src/utils/tai/jobs/background';
import { sleepWorkOf, watchSleepWork } from '../../src/utils/tai/sleep/sleepWork';
import { progressReader, CHECK_LOST_AFTER, CHECK_LOST_LINE } from '../../src/components/insights/useCheckRun';
import { TaiDoingLine } from '../../src/components/TaiJobs';
import { createJobQueue, type Job } from '../../src/utils/tai/jobs/queue';
import { beginWork, endWork, resetWorkForTests, currentWork } from '../../src/utils/tai/hands/events';
import type { EvalProgress } from '../../src/utils/tai/insights/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
/** Waits for a condition, not for a length of time. */
const until = async (ok: () => boolean, what: string) => { for (let i = 0; i < 1000; i++) { if (ok()) return; await new Promise(r => setTimeout(r, 2)); } assert.fail(`never happened: ${what}`); };
const TIERS: TaiQuality[] = ['high', 'balanced', 'low'];

/* ── the Dreaming loop ── */
proves({ ...C, id: 'v68811.s2.ga.dream_loop_is_continuous_its_three_phases_in_order_and_camouflage_strongest_without_the_surge', sourceRef: 'dreaming.ts dreamAt' }, () => {
  assert.equal(DREAM_CYCLE_S, DREAM_CAMOUFLAGE_S + DREAM_SURGE_S + DREAM_SETTLE_S);
  assert.deepEqual([DREAM_CAMOUFLAGE_S, DREAM_SURGE_S, DREAM_SETTLE_S], [7, 13, 8]);
  const order: string[] = []; const spent: Record<string, number> = {}; const step = 0.01;
  let was = dreamAt(0), maxSurge = 0, minCamo = 1;
  for (let k = 1; k <= Math.round((2 * DREAM_CYCLE_S) / step); k++) {
    const now = dreamAt(k * step);
    assert.ok(Math.abs(now.surge - was.surge) < 0.006, `surge never snaps (t=${(k * step).toFixed(2)}: ${was.surge} -> ${now.surge})`);
    assert.ok(Math.abs(now.camo - was.camo) < 0.006, `camouflage never snaps (t=${(k * step).toFixed(2)})`);
    assert.ok(now.surge >= 0 && now.surge <= 1 && now.camo > 0 && now.camo <= 1);
    if (now.surge === 0) assert.equal(now.camo, 1, 'camouflage is full when there is no surge'); else assert.ok(now.camo < 1);
    if (now.cycle === 0) { if (order.at(-1) !== now.phase) order.push(now.phase); spent[now.phase] = (spent[now.phase] ?? 0) + step; }
    maxSurge = Math.max(maxSurge, now.surge); minCamo = Math.min(minCamo, now.camo); was = now;
  }
  assert.deepEqual(order, ['camouflage', 'surge', 'consolidation']);
  for (const [phase, s] of [['camouflage', 7], ['surge', 13], ['consolidation', 8]] as const) assert.ok(Math.abs(spent[phase]! - s) < 0.05, `${phase} lasts ${s} s (${spent[phase]})`);
  assert.equal(maxSurge, 1, 'the surge comes fully up'); assert.ok(minCamo > 0.1, 'camouflage never leaves entirely');
  assert.deepEqual({ ...dreamAt(DREAM_CYCLE_S), cycle: 0 }, dreamAt(0), 'the end of the loop is its beginning');
  assert.ok(Math.abs(dreamAt(DREAM_CYCLE_S - 1e-6).surge - dreamAt(0).surge) < 1e-6, 'across the loop');
  assert.equal(dreamAt(-5).phase, 'camouflage', 'before she fell asleep reads as the start');
  assert.deepEqual(DREAM_DEFAULTS, { shape: 1, chroma: 1, fade: 1 });
});
proves({ ...C, id: 'v68811.s2.ga.dream_colours_go_round_all_six_and_wave_and_shape_stay_in_bounds', sourceRef: 'dreaming.ts dreamHue, dreamWave, dreamShape' }, () => {
  assert.equal(DREAM_PALETTE.length, 6);
  const near = (a: readonly number[], b: readonly number[], eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]!) < eps);
  DREAM_PALETTE.forEach((c, i) => assert.ok(near(dreamHue(i / 6), c, 1e-6), `passes colour ${i}`));
  for (const u of [0, 0.03, 0.31, 0.5, 0.77, 0.999]) { assert.ok(near(dreamHue(u + 1), dreamHue(u), 1e-6)); assert.ok(near(dreamHue(u - 3), dreamHue(u), 1e-6)); }
  for (let k = 0; k < 1200; k++) assert.ok(near(dreamHue(k / 1200), dreamHue((k + 1) / 1200), 0.02), `the ring has no seam at ${k}`);
  const g = buildTaiGraph(TAI_QUALITY.low.nodes), rand = seededRandom(5);
  let lo = 1, hi = 0, slo = 0, shi = 0;
  for (let k = 0; k < 4000; k++) {
    const i = Math.floor(rand() * g.n), d: [number, number, number] = [g.dir[i * 3]!, g.dir[i * 3 + 1]!, g.dir[i * 3 + 2]!], clock = rand() * 300;
    const w = dreamWave(d, g.phase[i]!, clock), s = dreamShape(d, g.centroid, clock);
    assert.ok(Number.isFinite(w.hue) && w.lit >= 0.25 - 1e-9 && w.lit <= 1 + 1e-9, `wave ${w.lit}`); assert.ok(s >= -1 && s <= 1, `shape ${s}`);
    lo = Math.min(lo, w.lit); hi = Math.max(hi, w.lit); slo = Math.min(slo, s); shi = Math.max(shi, s);
  }
  assert.ok(hi - lo > 0.4, 'the bands really vary'); assert.ok(slo < -0.3 && shi > 0.3, 'she moves both ways');
});

/* ── the sweep and the pulse ── */
proves({ ...C, id: 'v68811.s2.ga.sweep_visits_every_cluster_in_order_and_the_note_pulse_stays_between_0_and_1', sourceRef: 'backgroundLook.ts sweepAt, notePulse' }, () => {
  const n = TAI_CLUSTERS.length, seen: number[] = [];
  for (let k = 0; k < n * 2; k++) {
    const s = sweepAt((k + 0.5) * SWEEP_STEP_S, n);
    assert.equal(s.cluster, k % n); assert.equal(s.visit, k); assert.ok(s.lit(k % n) > 0.999, 'the one it is on is lit');
    for (let c = 0; c < n; c++) { const l = s.lit(c); assert.ok(l >= 0 && l <= 1); if (c !== k % n) assert.ok(l < 0.001, `only one is lit mid-step (${c})`); }
    seen.push(s.cluster);
  }
  assert.deepEqual([...new Set(seen.slice(0, n))].sort((a, b) => a - b), [...Array(n).keys()], 'every cluster');
  let lo = 1, hi = 0; for (let t = -2; t < 20; t += 0.05) { const p = notePulse(t); assert.ok(p >= 0 && p <= 1); lo = Math.min(lo, p); hi = Math.max(hi, p); }
  assert.ok(lo < 0.01 && hi > 0.99, 'a whole breath');
});
proves({ ...C, id: 'v68811.s2.ga.three_looks_their_words_their_colours_match_the_horizon_tint', sourceRef: 'backgroundLook.ts BACKGROUND_*; horizonBus.ts BACKGROUND_TINT' }, () => {
  assert.deepEqual([...BACKGROUND_LOOKS].sort(), [...WORK_NODE_KINDS].sort()); assert.deepEqual([...BACKGROUND_KINDS], [...BACKGROUND_LOOKS]);
  assert.deepEqual(BACKGROUND_COLOR, BACKGROUND_TINT);
  assert.deepEqual(BACKGROUND_LABEL, { dreaming: 'Dreaming', 'checkup-running': 'Check-up running', 'handover-note': 'Handover note' });
  assert.ok(isBackgroundLook('dreaming') && !isBackgroundLook('processing'));
  for (const k of BACKGROUND_LOOKS) assert.ok(TAI_CLUSTERS.some(c => c.id === BACKGROUND_CLUSTER[k]), `${k} names a real cluster`);
});

/* ── the neurons ── */
proves({ ...C, id: 'v68811.s2.ga.each_work_neuron_is_in_its_cluster_with_pathways_two_hops_from_every_marked_one_at_every_tier', sourceRef: 'taiModel.ts pickBackgroundNode (chosen as taiScene.ts build does)' }, () => {
  for (const q of TIERS) {
    const g = buildTaiGraph(TAI_QUALITY[q].nodes), rand = seededRandom(11);
    let best = -Infinity, idea = -1;   // taiScene's choice of the ideas neuron
    for (let i = 0; i < g.n; i++) { const s = g.pos[i * 3]! + g.pos[i * 3 + 1]! + 0.5 * g.pos[i * 3 + 2]!; if (g.adj[i]!.length && s > best) { best = s; idea = i; } }
    const c = changesCandidates(g, idea);
    for (let trial = 0; trial < 25; trial++) {   // the changes neuron is placed at random each page load
      const at = c[Math.floor(rand() * c.length)]!, changes = pickChangesNode(g, idea, [g.pos[at * 3]!, g.pos[at * 3 + 1]!, g.pos[at * 3 + 2]!]), taken = [idea, changes];
      for (const k of WORK_NODE_KINDS) {
        const cl = clusterIndex(BACKGROUND_CLUSTER[k]), p = pickBackgroundNode(g, cl, taken);
        assert.ok(p >= 0, `${q} ${k}: a neuron`); assert.equal(g.cluster[p], cl, `${q} ${k}: its cluster`); assert.ok(g.adj[p]!.length > 0, `${q} ${k}: pathways`);
        for (const t of taken) { const h = hopDistances(g, t)[p]!; assert.ok(h === -1 || h >= BACKGROUND_MIN_HOPS, `${q} ${k}: ${h} hops from ${t}`); }
        assert.equal(pickBackgroundNode(g, cl, taken), p, 'pure'); taken.push(p);
      }
      assert.equal(new Set(taken).size, 5, `${q}: five distinct neurons`);
    }
  }
  // a cluster with nothing far enough gives its farthest untaken node, and a cluster with no free node gives -1
  const tiny = { n: 2, adj: [[1], [0]], cluster: Uint8Array.from([0, 0]), dir: new Float32Array([1, 0, 0, 1, 0, 0]), centroid: [[1, 0, 0]] } as never;
  assert.equal(pickBackgroundNode(tiny, 0, [0]), 1, 'near is better than none'); assert.equal(pickBackgroundNode(tiny, 0, [0, 1]), -1);
});
proves({ ...C, id: 'v68811.s2.ga.how_far_the_work_is_never_pulses_its_neuron', sourceRef: 'deliveryBus.ts setNodeLevel, NODE_KINDS' }, () => {
  __resetDeliveryBusForTests();
  assert.deepEqual([...NODE_KINDS], ['ideas', 'changes', 'away', 'dreaming', 'checkup-running', 'handover-note', 'thought']);   // v6.8.8.11 s5 (Gate A, rule 19): her thinking has a neuron too, last; v6.8.8.13 Gate Z.0.1: and what was said while LocAI was closed
  setOpenNode('dreaming', 1, 'dreaming'); const rev = openNodeState('dreaming').rev; assert.equal(rev, 1, 'lighting it pulses once');
  for (const level of [0, 0.25, 0.25, 0.9, 1]) { setNodeLevel('dreaming', level); assert.deepEqual(openNodeState('dreaming'), { count: 1, rev, level }); }
  setNodeLevel('dreaming', undefined); assert.deepEqual(openNodeState('dreaming'), { count: 1, rev }, 'no count of steps: no level');
  assert.deepEqual(openNodeState('ideas'), { count: 0, rev: 0 });
  __resetDeliveryBusForTests();
});

/* ── the labels and the clock ── */
const overlap = (a: LabelBox, b: LabelBox) => a.x < b.x + b.w - 1e-6 && a.x + a.w > b.x + 1e-6 && a.y < b.y + b.h - 1e-6 && a.y + a.h > b.y + 1e-6;
proves({ ...C, id: 'v68811.s2.ga.labels_never_cover_each_other_the_countdowns_or_the_composer', sourceRef: 'TaiDelivery.tsx spreadLabels' }, () => {
  const rand = seededRandom(68811);
  let moved = 0;
  for (let run = 0; run < 600; run++) {
    const floor = 500, taken: LabelBox[] = run % 2 ? [{ x: 100 + rand() * 100, y: 100 + rand() * 200, w: 140, h: 30 }] : [];
    const labels: LabelBox[] = Array.from({ length: 2 + Math.floor(rand() * 4) }, () => ({ x: 80 + rand() * 220, y: 40 + rand() * (floor - 70), w: 60 + rand() * 90, h: 18 + rand() * 12 }));
    const dy = spreadLabels(labels, { floor, taken });
    assert.equal(dy.length, labels.length);
    const at = labels.map((b, i) => ({ ...b, y: b.y + dy[i]! }));
    moved += dy.filter(d => d !== 0).length;
    at.forEach((b, i) => {
      assert.ok(b.y + b.h <= floor + 1e-6, `run ${run}: ${i} is above the composer`);
      for (let j = 0; j < i; j++) assert.ok(!overlap(b, at[j]!), `run ${run}: ${i} covers ${j}`);
      for (const t of taken) assert.ok(!overlap(b, t), `run ${run}: ${i} covers the countdowns`);
    });
    if (!taken.some(t => overlap(labels[0]!, { x: t.x - 4, y: t.y - 4, w: t.w + 8, h: t.h + 8 })) && labels[0]!.y + labels[0]!.h <= floor) assert.equal(dy[0], 0, `run ${run}: the first keeps its place`);
  }
  assert.ok(moved > 100, 'the layouts really did collide');
  const clear: LabelBox[] = [{ x: 0, y: 0, w: 50, h: 20 }, { x: 0, y: 60, w: 50, h: 20 }, { x: 200, y: 0, w: 50, h: 20 }];
  assert.deepEqual(spreadLabels(clear), [0, 0, 0], 'already clear: nothing moves'); assert.deepEqual(spreadLabels([]), []);
  assert.deepEqual(spreadLabels([{ x: 0, y: 490, w: 50, h: 20 }], { floor: 500 }), [-10], 'lifted above the composer');
});
proves({ ...C, id: 'v68811.s2.ga.how_long_it_has_run', sourceRef: 'TaiDelivery.tsx ranFor' }, () => {
  assert.deepEqual([-5000, 0, 999, 42_000, 725_000, 3_600_000, 3_729_000].map(ranFor), ['0:00', '0:00', '0:00', '0:42', '12:05', '1:00:00', '1:02:09']);
});

/* ── the marks ── */
proves({ ...C, id: 'v68811.s2.ga.marks_keep_their_start_say_when_it_was_only_seen_and_read_in_one_order', sourceRef: 'jobs/background.ts markBackground, endBackground, backgroundNow' }, () => {
  resetBackgroundForTests(); let heard = 0; const off = subscribeBackground(() => { heard++; }); const realNow = Date.now; let t = 1000; Date.now = () => t;
  try {
    markBackground('handover-note', { line: 'Writing.' });
    assert.deepEqual(backgroundMark('handover-note'), { kind: 'handover-note', line: 'Writing.', since: 1000, sinceSeen: true });
    t = 5000; markBackground('handover-note', { line: 'Writing.' }); assert.equal(heard, 1, 'the same again says nothing'); assert.equal(backgroundMark('handover-note')!.since, 1000, 'kept');
    markBackground('handover-note', { line: 'Checking.', level: 7 }); assert.equal(heard, 2); assert.deepEqual({ since: backgroundMark('handover-note')!.since, level: backgroundMark('handover-note')!.level }, { since: 1000, level: 1 });
    markBackground('dreaming', { line: 'Starting.', since: 10, level: -1 }); assert.deepEqual(backgroundMark('dreaming'), { kind: 'dreaming', line: 'Starting.', since: 10, level: 0 }, 'the work said when it began');
    markBackground('checkup-running', { line: 'x', since: NaN }); assert.equal(backgroundMark('checkup-running')!.sinceSeen, true);
    assert.deepEqual(backgroundNow().map(w => w.kind), ['dreaming', 'checkup-running', 'handover-note'], 'BACKGROUND_KINDS order, not mark order');
    const r = backgroundRevision(); endBackground('dreaming'); assert.ok(backgroundRevision() > r); assert.equal(backgroundMark('dreaming'), null);
    const n = heard; endBackground('dreaming'); assert.equal(heard, n, 'ending what does not run says nothing');
  } finally { Date.now = realNow; off(); resetBackgroundForTests(); }
});
proves({ ...C, id: 'v68811.s2.ga.the_note_is_work_only_while_its_job_runs_and_can_be_cancelled', sourceRef: 'jobs/background.ts noteJob' }, () => {
  const job = (o: Partial<Job>) => ({ id: 'j1', kind: 'handover-note', state: 'running', progress: '  Writing the note. ', startedAt: 200, createdAt: 100, ...o } as Job);
  assert.equal(noteJob([]), null);
  for (const state of ['queued', 'done', 'failed', 'cancelled'] as const) assert.equal(noteJob([job({ state: state as Job['state'] })]), null, state);
  assert.equal(noteJob([job({ kind: 'something-else' })]), null);
  assert.deepEqual(noteJob([job({})]), { kind: 'handover-note', line: 'Writing the note.', since: 200 });
  assert.deepEqual(noteJob([job({ progress: ' ', startedAt: null })]), { kind: 'handover-note', line: 'Starting.', since: 100 });
  const cancelled: string[] = []; noteJob([job({})], id => cancelled.push(id))!.cancel!(); assert.deepEqual(cancelled, ['j1']);
  resetBackgroundForTests(); assert.deepEqual(backgroundNow(noteJob([job({})])).map(w => w.kind), ['handover-note']);
});

/* ── the sleep pass ── */
proves({ ...C, id: 'v68811.s2.ga.the_sleep_status_in_words', sourceRef: 'sleep/sleepWork.ts sleepWorkOf' }, () => {
  for (const s of [null, undefined, { state: 'idle', open: null }, { state: 'paused', open: null }, { state: 'resumable', open: null }]) assert.equal(sleepWorkOf(s as never), null);
  assert.deepEqual(sleepWorkOf({ state: 'running', open: null }), { line: 'Starting.', since: null }, 'an older launcher does not say when');
  assert.deepEqual(sleepWorkOf({ state: 'running', open: { passId: 'p', steps: 9, done: 4 }, runningSince: 77 } as never), { line: 'Step 5 of 9', level: 4 / 9, since: 77 });
  assert.equal(sleepWorkOf({ state: 'running', open: { passId: 'p', steps: 9, done: 9 } } as never)!.line, 'Step 9 of 9', 'never past the last step');
  assert.deepEqual(sleepWorkOf({ state: 'running', open: { passId: 'p', steps: 0, done: 0 } } as never), { line: 'Starting.', since: null });
});
await provesAsync({ ...C, id: 'v68811.s2.ga.the_sleep_watcher_marks_dreaming_skips_a_hidden_page_and_ends_on_a_dead_launcher_or_stop', sourceRef: 'sleep/sleepWork.ts watchSleepWork' }, async () => {
  resetBackgroundForTests(); resetWorkForTests();
  let status: Record<string, unknown> = { state: 'running', open: { passId: 'p', steps: 3, done: 0 }, runningSince: 500 }, reads = 0, shown = true, fail = false;
  const mark = () => backgroundMark('dreaming');
  const stop = watchSleepWork({ everyMs: 2, firstMs: 0, read: async () => { reads++; if (fail) throw new Error('launcher down'); return status as never; }, visible: () => shown });
  try {
    await until(() => !!mark(), 'the mark');
    assert.deepEqual(mark(), { kind: 'dreaming', line: 'Step 1 of 3', since: 500, level: 0 }); assert.equal(currentWork(), null, 'it is not her "working" mark');
    status = { ...status, open: { passId: 'p', steps: 3, done: 1 } }; await until(() => mark()?.line === 'Step 2 of 3', 'it follows the pass');
    status = { state: 'idle', open: null }; await until(() => !mark(), 'finished');
    status = { state: 'running', open: null }; await until(() => !!mark(), 'again');
    shown = false; const before = reads; await new Promise(r => setTimeout(r, 25)); assert.equal(reads, before, 'a hidden page does not ask'); shown = true;
    fail = true; await until(() => !mark(), 'the launcher not answering: nothing is known to run');
    fail = false; await until(() => !!mark(), 'back');
  } finally { stop(); }
  assert.equal(mark(), null, 'stopping ends it'); const after = reads; await new Promise(r => setTimeout(r, 15)); assert.equal(reads, after, 'and it stops asking');
  resetBackgroundForTests();
});

/* ── a check-up whose launcher is gone ── */
await provesAsync({ ...C, id: 'v68811.s2.ga.a_check_up_nobody_has_any_more_ends_as_failed_and_one_good_read_starts_the_count_again', sourceRef: 'insights/useCheckRun.ts progressReader, CHECK_LOST_AFTER' }, async () => {
  assert.equal(CHECK_LOST_AFTER, 10);
  const running = { runId: 'r', state: 'running', done: 1 } as unknown as EvalProgress;
  let ok = false; const next = progressReader(async () => { if (!ok) throw new Error('gone'); return { ...running, done: 2 }; });
  let p: EvalProgress = running;
  for (let i = 1; i < CHECK_LOST_AFTER; i++) { p = await next(p); assert.equal(p.state, 'running', `miss ${i} keeps the last answer`); }
  ok = true; p = await next(p); assert.equal((p as { done: number }).done, 2);
  ok = false; for (let i = 1; i < CHECK_LOST_AFTER; i++) { p = await next(p); assert.equal(p.state, 'running', `after a good read the count starts again (${i})`); }
  p = await next(p); assert.equal(p.state, 'failed'); assert.equal((p as { reason?: string }).reason, CHECK_LOST_LINE); assert.equal(p.runId, 'r'); assert.match(CHECK_LOST_LINE, /lost track/);
});

/* ── a saved look from before the sliders ── */
proves({ ...C, id: 'v68811.s2.ga.a_look_saved_before_the_dreaming_sliders_reads_them_at_full', sourceRef: 'horizonBus.ts sanitizeTaiAppearance, HORIZON_DEFAULTS' }, () => {
  const base: TaiAppearance = { quality: 'auto', volatility: 0.55, calm: false, horizon: { ...HORIZON_DEFAULTS } };
  const { dreamShape: _s, dreamChroma: _c, dreamFade: _f, ...old } = HORIZON_DEFAULTS;
  const back = sanitizeTaiAppearance({ quality: 'high', volatility: 0.2, calm: true, horizon: { ...old, warp: 0.4 } }, base);
  assert.deepEqual([back.horizon.dreamShape, back.horizon.dreamChroma, back.horizon.dreamFade], [1, 1, 1]); assert.equal(back.horizon.warp, 0.4);
  const set = sanitizeTaiAppearance({ horizon: { dreamShape: 0, dreamChroma: 0.35, dreamFade: 4 } }, base).horizon;
  assert.deepEqual([set.dreamShape, set.dreamChroma, set.dreamFade], [0, 0.35, 1], 'kept, and clamped');
  assert.equal(sanitizeTaiAppearance({ horizon: { dreamShape: 'x', dreamFade: -1 } }, base).horizon.dreamShape, 1);
});

/* ── the stage's corner ── */
await provesAsync({ ...C, evidence: 'production-mount', id: 'v68811.s2.ga.the_stage_corner_says_no_background_work_and_still_says_a_read', sourceRef: 'TaiJobs.tsx TaiDoingLine foreground, hands/events.ts foregroundWork' }, async () => {
  const queue = createJobQueue(); const el = document.createElement('div'); document.body.append(el); const root = createRoot(el);
  const line = () => el.querySelector('[data-tai-doing]')?.textContent ?? null;
  try {
    for (const [id, words] of [['hub:a', 'Job a · working in the Hub'], ['packet:gemini:x', 'Gathering the facts on X']] as const) {
      resetWorkForTests(); await act(async () => root.render(React.createElement(TaiDoingLine, { queue, foreground: true, afterMs: 0, key: id })));
      await act(async () => beginWork(id, words)); assert.equal(line(), null, `${id}: not in the corner`);
      await act(async () => root.render(React.createElement(TaiDoingLine, { queue, foreground: false, key: `${id}-mini` }))); assert.equal(line(), words, `${id}: Mini TIA's line still says it`);
    }
    resetWorkForTests(); await act(async () => root.render(React.createElement(TaiDoingLine, { queue, foreground: true, afterMs: 0 })));
    await act(async () => beginWork('read:mail', 'Reading Mail')); assert.equal(line(), 'Reading Mail');
    // a Hub job begun while he waits on the read never hides it
    await act(async () => beginWork('hub:b', 'Job b · working in the Hub'));
    assert.equal(currentWork()!.id, 'hub:b', 'the newest work is the Hub job'); assert.equal(line(), 'Reading Mail', 'the corner still shows the read');
    await act(async () => endWork('read:mail')); assert.equal(line(), null, 'the read ended: the corner is empty'); assert.equal(currentWork()!.id, 'hub:b');
  } finally { await act(async () => root.unmount()); el.remove(); resetWorkForTests(); }
});

finishEvidenceSuite('v68811-s2-gate-a');
