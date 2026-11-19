// v6.8.8 D0 — stage desk-3-capture-measure against a stand-in launcher serving the Desk Lab's own rows (DeskRecords in
// deskProtocol.ts, `desk-side-measure`): every code, one question for the stage, receipts of numbers and codes only
// within the 64-metric limit, stage order, and a live line at least every 20 seconds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from './probes/desk3-lib.mjs';
import { run as deskStep, ASK_MEASURE } from './probes/desk3-capture-measure.mjs';
import { run as closeUpStep } from './probes/desk3-capture-measure-closeup.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT, STEP_QUIET_SAY_MS, runModuleProbe } from './kit.mjs';

let clock = 0, commit = 0;
const nextIdentity = () => ({ commit: (++commit).toString(16).padStart(40, 'a'), tree: 'b'.repeat(40) });
const row = (event, metrics, runId = 'run-1') => ({ event, runId, at: ++clock, metrics });
const measure = (o = {}) => row('desk-side-measure', { closeUp: false, found: false, hands: 1, cropShare: 0.08, cropInstances: 3, frameInstances: 5, cropGrip: 1, frameGrip: 2, cropSpanning: 1, frameSpanning: 0,
  largestHandShare: 0.6, personOnHand: 0.1, ms: 150, lift: 1.5, cropSpanShare: 0.4, noForeground: 'spanning', cropPalmWhy: 'no-foreground', cropPalmRatio: -1, cropCapsWhy: 'no-foreground', cropCapsRatio: -1, cropPersonWhy: 'no-person', cropPersonRatio: -1,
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
  assert.deepEqual([m.medianLift, m.medianCropSpanShare], [1.5, 0.4], 'medians over the tries that have the number');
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
