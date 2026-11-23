// v6.8.7.3 Desk Checkpoint 2 — the desk-2 probes against a stand-in launcher serving the Desk Lab's own rows (DeskRecords in
// deskProtocol.ts): every pass, fail and not-run code, each probe's run, receipts of numbers/flags/codes only, stage order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from './probes/desk2-lib.mjs';
import { run as tai } from './probes/desk2-tai-preview.mjs';
import { run as whatIsThis } from './probes/desk2-what-is-this.mjs';
import { run as handToTai } from './probes/desk2-hand-to-tai.mjs';
import { run as whereToStart } from './probes/desk2-where-to-start.mjs';
import { run as sides } from './probes/desk2-sides.mjs';
import { run as names } from './probes/desk2-names.mjs';
import { run as lookSwitch } from './probes/desk2-look-switch.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40) };
let clock = 0;
const row = (event, metrics, runId = 'run-1') => ({ event, runId, at: ++clock, metrics });
const taiRow = (o = {}) => row('desk-tai', { arrived: false, left: false, movedAside: false, turned: false, underHand: false, overControl: false, ...o });
const look = (o = {}) => row('desk-look', { object: true, desk: false, number: 2, objects: 3, byDemonstrative: true, byRouter: false, byHandOver: false, byButton: false, attached: true, flashed: true, activity: true, conversation: true, refused: false, ms: 900, ...o });
const deskLook = (o = {}) => look({ object: false, desk: true, number: -1, byDemonstrative: false, byRouter: true, ...o });
const handLook = (o = {}) => look({ byDemonstrative: false, byHandOver: true, ...o });
const hl = (o = {}) => row('desk-highlight', { number: 2, known: true, labelled: true, ...o });
const side = (o = {}) => row('desk-side', { number: 1, added: true, sides: 2, ...o });
const name = (o = {}) => row('desk-name', { number: 1, suggested: true, accepted: false, byOwner: false, ...o });
const goodTai = () => [taiRow({ arrived: true }), taiRow({ movedAside: true, underHand: true }), taiRow({ turned: true }), taiRow({ left: true })];

function standIn(rows, o = {}) {
  return async (url) => {
    if (o.down) throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } });
    const path = new URL(url).pathname, now = Date.now();
    if (path === '/tai/native/status') return Response.json({ state: 'ready' });
    if (path === '/tai/telemetry/bench') return Response.json({ runs: [
      ...rows.map((r, i) => ({ suiteId: 'hands-workspace', source: { ...identity, dirty: false }, runId: r.runId, at: now - (rows.length - i), event: r.event, metrics: r.metrics })),
      { suiteId: 'hands-workspace', source: { commit: 'c'.repeat(40), tree: identity.tree, dirty: false }, runId: 'old', at: now, event: 'desk-look', metrics: { object: true, byDemonstrative: true, attached: true, flashed: true, activity: true } },   // another commit's row never counts
    ] });
    return Response.json({ error: 'unknown' }, { status: 404 });
  };
}
const ctx = (fetchImpl, answers = ['y', 'y']) => ({ identity, platform: 'darwin', fetchImpl, settleMs: 0, now: () => Date.now() - 1000, ask: async () => answers.shift() ?? '' });
const probes = { tai, whatIsThis, handToTai, whereToStart, sides, names, lookSwitch };
const pair = r => [r.status, r.code];

test('desk-2 probes: not running, no owner, skipped and nothing recorded are NOT RUN, never PASS', async () => {
  for (const [n, run] of Object.entries(probes)) {
    assert.equal((await run({ identity, fetchImpl: standIn([], { down: true }), ask: async () => 'y' })).code, 'LOCAI_NOT_RUNNING', n);
    assert.equal((await run({ identity, fetchImpl: standIn([]), ask: null })).code, 'OWNER_CHECK_NEEDED', n);
    assert.equal((await run(ctx(standIn([]), ['s']))).code, 'OWNER_SKIPPED', n);
    assert.equal((await run(ctx(standIn([])))).status, 'not-run', n);
  }
});

test('tai preview', async () => {
  const r = await tai(ctx(standIn(goodTai())));
  assert.deepEqual([...pair(r), r.metrics], ['pass', 'TAI_ON_PICTURE_OUT_OF_THE_WAY', { arrived: 1, movedAside: 1, turned: 1, underHandRows: 1, overControlRows: 0, left: 1, ownerSaw: true }]);
  assert.deepEqual(pair(L.classifyTaiPreview([...goodTai(), taiRow({ overControl: true })], true)), ['fail', 'TAI_OVER_A_CONTROL']);
  assert.deepEqual(pair(L.classifyTaiPreview([taiRow({ movedAside: true }), taiRow({ turned: true })], true)), ['fail', 'TAI_NEVER_ARRIVED']);
  assert.deepEqual(pair(L.classifyTaiPreview([taiRow({ arrived: true }), taiRow({ underHand: true }), taiRow({ turned: true })], true)), ['fail', 'TAI_DID_NOT_MOVE_ASIDE']);
  assert.deepEqual(pair(L.classifyTaiPreview([taiRow({ arrived: true }), taiRow({ turned: true })], true)), ['not-run', 'NO_HAND_OVER_TAI']);
  assert.deepEqual(pair(L.classifyTaiPreview([taiRow({ arrived: true }), taiRow({ movedAside: true })], true)), ['fail', 'TAI_DID_NOT_TURN']);
  assert.deepEqual(pair(L.classifyTaiPreview(goodTai(), false)), ['fail', 'OWNER_SAW_TAI_IN_THE_WAY']);
  assert.deepEqual(pair(L.classifyTaiPreview(goodTai(), null)), ['not-run', 'OWNER_DID_NOT_ANSWER']);
  assert.deepEqual(pair(L.classifyTaiPreview([])), ['not-run', 'NO_TAI_RECORDED']);
});

test('what is this', async () => {
  const r = await whatIsThis(ctx(standIn([look({ attached: false, refused: true, ms: -1 }), look({ number: 3, ms: 800 }), look({ ms: 1000 })])));
  assert.deepEqual([...pair(r), r.metrics], ['pass', 'LOOK_ATTACHED_TO_POINTED_OBJECT', { looks: 3, attached: 2, number: 2, flashed: 2, activity: 2, refused: 1, refusedNoVision: 0, refusedNoPicture: 0, medianMs: 900 }]);
  // Ty's desk-2 receipt (37df728c): both looks were refused and the receipt couldn't say why. Now it can.
  assert.equal(L.classifyWhatIsThis([look({ attached: false, refused: true, noVision: true })]).code, 'LOOK_REFUSED_VISION_NOT_READY');
  assert.equal(L.classifyWhatIsThis([look({ attached: false, refused: true, noPicture: true })]).code, 'LOOK_REFUSED_NO_PICTURE');
  assert.equal(L.classifyWhatIsThis([look({ byDemonstrative: false })]).code, 'NO_DEMONSTRATIVE_LOOK');
  assert.equal(L.classifyWhatIsThis([look({ attached: false })]).code, 'LOOK_NOT_ATTACHED');
  assert.equal(L.classifyWhatIsThis([look({ flashed: false })]).code, 'LOOK_NOT_FLASHED');
  assert.equal(L.classifyWhatIsThis([look({ activity: false })]).code, 'LOOK_NOT_IN_ACTIVITY');
  assert.deepEqual(pair(L.classifyWhatIsThis([])), ['not-run', 'NO_LOOK_RECORDED']);
});

test('hand to TAI', async () => {
  const both = [handLook({ conversation: true }), handLook({ conversation: false })];
  const r = await handToTai(ctx(standIn(both)));
  // v6.8.8 D2: the receipt also says which model looked and how long Apple took (rows from before D2 carry neither)
  assert.deepEqual([...pair(r), r.metrics], ['pass', 'HANDED_WITH_AND_WITHOUT_CONVERSATION', { withConversation: 1, withoutConversation: 1, attached: 2, flashed: 2, activity: 2, byApple: 0, byQwen: 0, refused: 0, medianAppleAnswerMs: -1, worstAppleAnswerMs: -1 }]);
  const d2 = L.classifyHandToTai([handLook({ conversation: true, qwen: true, apple: false, answerMs: -1 }), handLook({ conversation: false, apple: true, qwen: false, answerMs: 1800 }), handLook({ conversation: false, apple: true, qwen: false, answerMs: 2400 }), handLook({ conversation: false, apple: true, qwen: false, refused: true, answerMs: 300 })]);
  assert.deepEqual([d2.metrics.byApple, d2.metrics.byQwen, d2.metrics.refused, d2.metrics.medianAppleAnswerMs, d2.metrics.worstAppleAnswerMs], [3, 1, 1, 2100, 2400], 'Apple answered three hand-overs with no conversation (one refused), Qwen the one in a conversation');
  assert.deepEqual(pair(L.classifyHandToTai([handLook({ conversation: true })])), ['not-run', 'ONLY_WITH_CONVERSATION']);
  assert.deepEqual(pair(L.classifyHandToTai([handLook({ conversation: false })])), ['not-run', 'ONLY_WITHOUT_CONVERSATION']);
  assert.equal(L.classifyHandToTai([handLook({ conversation: true }), handLook({ conversation: false, attached: false })]).code, 'HAND_OVER_NOT_ATTACHED');
  assert.equal(L.classifyHandToTai([handLook({ conversation: true, flashed: false }), handLook({ conversation: false })]).code, 'HAND_OVER_NOT_FLASHED');
  assert.equal(L.classifyHandToTai([handLook({ conversation: true }), handLook({ conversation: false, activity: false })]).code, 'HAND_OVER_NOT_IN_ACTIVITY');
  assert.equal(L.classifyHandToTai([look()]).code, 'NO_HAND_OVER_RECORDED');
});

test('where to start', async () => {
  const r = await whereToStart(ctx(standIn([deskLook({ objects: 4 }), hl(), hl({ number: 3, labelled: false })])));
  assert.deepEqual([...pair(r), r.metrics], ['pass', 'WHERE_TO_START_HIGHLIGHTED', { deskLooks: 1, objectsOnPicture: 4, highlights: 2, highlightsKnown: 2, highlightsUnknown: 0, labelled: 1, objectLooks: 0, tookDeskLook: true, tookObjectLook: false, ownerSawOutline: true, decisions: 0, decidedDesk: 0, decidedObject: 0, decidedNone: 0, decisionFailed: 0, refusedNoVision: 0, refusedNoPicture: 0 }]);
  // Why no desk look happened: the decision said none, gave no answer, or the look was refused.
  const dec = (o = {}) => row('desk-decision', { none: true, object: false, desk: false, failed: false, ms: 400, ...o });
  assert.equal(L.classifyWhereToStart([dec()], null).code, 'DECISION_SAID_NO_DESK_LOOK');
  assert.equal(L.classifyWhereToStart([dec({ failed: true })], null).code, 'DECISION_NOT_ANSWERED');
  assert.equal(L.classifyWhereToStart([dec({ none: false, desk: true }), deskLook({ attached: false, refused: true, noVision: true })], null).code, 'LOOK_REFUSED_VISION_NOT_READY');
  assert.equal(L.classifyWhereToStart([deskLook(), hl(), hl({ number: 9, known: false })], true).code, 'HIGHLIGHT_UNKNOWN_NUMBER');
  assert.equal(L.classifyWhereToStart([deskLook()], true).code, 'NO_HIGHLIGHT');
  assert.deepEqual(pair(L.classifyWhereToStart([deskLook(), hl()], false)), ['fail', 'OWNER_SAW_NO_OUTLINE']);
  assert.deepEqual(pair(L.classifyWhereToStart([deskLook(), hl()], null)), ['not-run', 'OWNER_DID_NOT_ANSWER']);
  assert.deepEqual(pair(L.classifyWhereToStart([deskLook({ objects: 1 }), hl()], true)), ['not-run', 'TOO_FEW_OBJECTS_ON_PICTURE']);
  assert.deepEqual(pair(L.classifyWhereToStart([look()], true)), ['not-run', 'NO_DESK_LOOK_RECORDED']);
});

test('sides', async () => {
  const r = await sides(ctx(standIn([side({ added: false, sides: 1 }), side({ sides: 3 })])));
  assert.deepEqual([...pair(r), r.metrics], ['pass', 'SIDES_ADDED', { tried: 2, added: 1, maxSides: 3, noForeground: 0, onlyHand: 0, tooSmall: 0, tooBig: 0, sliver: 0, noMask: 0, mostlyHand: 0, blurry: 0, sameView: 0, nothingNew: 0, noReasonFlag: 1, noCopy: 0, medianRatio: -1 }]);
  assert.deepEqual(pair(L.classifySides([side({ added: false, sides: 1 })])), ['fail', 'NO_SIDE_ADDED']);
  // Why each failed try found nothing, and what it saw against the size at rest (Ty's receipt: 26 tries, 1 added, no why).
  const miss = (o = {}) => side({ added: false, sides: 1, found: false, noForeground: false, onlyHand: false, tooSmall: false, tooBig: false, sliver: false, noMask: false, ratio: -1, ...o });
  const why = L.classifySides([side(), miss({ onlyHand: true, ratio: 0.1 }), miss({ onlyHand: true, ratio: 0.2 }), miss({ tooSmall: true, ratio: 0.05 }), miss({ tooBig: true, ratio: 7.5 }),
    miss({ sliver: true, ratio: 0.4 }), miss({ noForeground: true, ratio: 0 }), miss({ noMask: true }), miss({ found: true, sides: 0 })]);
  assert.deepEqual([...pair(why), why.metrics], ['pass', 'SIDES_ADDED', { tried: 9, added: 1, maxSides: 2, noForeground: 1, onlyHand: 2, tooSmall: 1, tooBig: 1, sliver: 1, noMask: 1, mostlyHand: 0, blurry: 0, sameView: 0, nothingNew: 0, noReasonFlag: 0, noCopy: 1, medianRatio: 0.15 }]);
  assert.equal(L.classifySides([miss({ tooBig: true, ratio: 7 }), miss({ tooBig: true, ratio: 9 }), miss({ noMask: true })]).metrics.medianRatio, 8, 'only failed tries that measured one');
  assert.deepEqual(pair(L.classifySides([])), ['not-run', 'NO_SIDE_TRIED']);
});

test('names', async () => {
  const r = await names(ctx(standIn([name({ accepted: true }), name({ suggested: false, byOwner: true })])));
  assert.deepEqual([...pair(r), r.metrics], ['pass', 'NAMED_BOTH_WAYS', { suggested: 1, accepted: 1, byOwner: 1 }]);
  assert.deepEqual(pair(L.classifyNames([name({ accepted: true })])), ['not-run', 'NO_NAME_BY_OWNER']);
  assert.deepEqual(pair(L.classifyNames([name({ suggested: false, byOwner: true })])), ['not-run', 'NO_SUGGESTION_ACCEPTED']);
  assert.deepEqual(pair(L.classifyNames([name()])), ['not-run', 'NO_NAME_ACCEPTED_OR_SAID']);
  assert.deepEqual(pair(L.classifyNames([])), ['not-run', 'NO_NAME_RECORDED']);
});

test('look switch off', async () => {
  const r = await lookSwitch(ctx(standIn([look({ attached: false, refused: true, flashed: false, activity: false })])));
  // v6.8.8 U3 (3c): the row's path flags ride the metrics (how each look was asked for).
  assert.deepEqual([...pair(r), r.metrics], ['pass', 'NO_LOOK_WITH_SWITCH_OFF', { looks: 1, attached: 0, refused: 1, byDemonstrative: 1, byRouter: 0, byHandOver: 0, byButton: 0 }]);
  assert.deepEqual(L.classifyLookSwitch([handLook({ attached: false, refused: true }), look({ attached: false, refused: true, byDemonstrative: false, byButton: true }), deskLook({ attached: false, refused: true })]).metrics,
    { looks: 3, attached: 0, refused: 3, byDemonstrative: 0, byRouter: 1, byHandOver: 1, byButton: 1 });
  assert.deepEqual(pair(L.classifyLookSwitch([look({ attached: false, refused: true }), look()])), ['fail', 'LOOKED_WITH_SWITCH_OFF']);
  assert.deepEqual(pair(L.classifyLookSwitch([])), ['not-run', 'NO_LOOK_ATTEMPTED']);
});

test('desk-2 receipts carry numbers, flags and codes only; stage order', async () => {
  const rows = [...goodTai(), look(), handLook({ conversation: true }), handLook({ conversation: false }), deskLook(), hl(), side(), name({ accepted: true }), name({ byOwner: true })];
  for (const [n, run] of Object.entries(probes)) {
    const r = await run(ctx(standIn(rows), ['y', 'y']));
    const clean = sanitizeResult(n, { ...r, durationMs: 1 });
    assert.deepEqual([clean.status, clean.code, Object.keys(clean.metrics)], [r.status, r.code, Object.keys(r.metrics)], `${n}: nothing dropped by the sanitizer`);
    for (const [k, v] of Object.entries(r.metrics ?? {})) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/, n); assert.ok(typeof v === 'number' || typeof v === 'boolean', `${n}.${k}`); }
  }
  const { list } = loadProbeList(KIT_ROOT), s = list.stages['desk-2'];
  // v6.8.8 D2: the two routing parts move to a later gate (U2's checkpoint): out of this stage's list, kept in the probe list
  assert.deepEqual(s, ['kit-self-check', 'locai-launcher', 'native-apps-build', 'desk2-tai-preview', 'desk2-hand-to-tai', 'desk2-sides', 'desk2-names', 'desk2-look-switch']);
  for (const id of [...s.slice(3), 'desk2-what-is-this', 'desk2-where-to-start']) assert.equal(list.probes[id].platform, 'darwin');
});
