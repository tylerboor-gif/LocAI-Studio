// v6.8.8 K2 (items 3 to 6) — probe truth: the answer's own first sound and each named wait in talk-waits; the
// side-by-side cannot pass empty and carries Apple's error code; "where do I start?" passes on a look at the held or
// indicated object and says which kind; the sides receipt counts every reason LocAI Senses reports.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TALK, sentenceAnswer, namedWaits, waitMetrics } from './probes/talk-lib.mjs';
import { compareResult, appleErrorOf, runCompare, COMPARE_FIELDS } from './probes/afm2-steps.mjs';
import { classifyWhereToStart, classifySides, SIDE_REASON_FLAGS } from './probes/desk2-lib.mjs';
import { sanitizeResult } from './receipt.mjs';

const clean = (id, r) => sanitizeResult(id, { ...r, durationMs: 1 }, { allowDetail: true });

// ── item 3 ──────────────────────────────────────────────────────────────────────────────────────────────────
test('talk-waits: the acknowledgment and the answer are measured apart, and the answering record\'s named waits are listed', () => {
  // Ty's run, turn 1: an acknowledgment at 5,696 ms, the answer 15.8 s after the close.
  const close = 5_000_000;
  const r1 = { at: close, text: { prompt: TALK[0].text }, stages: { speechEnd: close, ackOut: close + 5696, firstAudioOut: close + 15_800 },
    waits: [{ name: 'routing-decision', ms: 2100 }, { name: 'memory-recall', ms: 80 }, { name: 'look-hold', ms: 50 }, { name: 'look-hold', ms: 70 }, { name: 'Not A Name', ms: 9 }] };
  const a = sentenceAnswer([r1]);
  assert.deepEqual(a, { ackMs: 5696, answerMs: 15_800, waits: [['routing-decision', 2100], ['look-hold', 120], ['memory-recall', 80]] });
  assert.deepEqual(namedWaits(null), []);
  // Two records: the answer is the earliest answer after the FIRST record's close, and its record's waits are listed.
  const dup = { at: close + 9000, text: { prompt: `${TALK[0].text}?` }, stages: { speechEnd: close + 9000, firstAudioOut: close + 12_000 }, waits: [{ name: 'web-lookup', ms: 900 }] };
  assert.deepEqual(sentenceAnswer([{ ...r1, stages: { speechEnd: close, ackOut: close + 5696 } }, dup]), { ackMs: 5696, answerMs: 12_000, waits: [['web-lookup', 900]] });
  // No answer: no number (never zero); the last record's waits.
  assert.deepEqual(sentenceAnswer([{ ...r1, stages: { speechEnd: close } }]), { waits: [['routing-decision', 2100], ['look-hold', 120], ['memory-recall', 80]] });
  assert.deepEqual(sentenceAnswer([]), { waits: [] });

  const m = waitMetrics([r1]);
  assert.equal(m.t1AckMs, 5696); assert.equal(m.t1AnswerMs, 15_800); assert.equal(m.t1WaitMs, 5696, 'the first sound is still reported beside them');
  assert.deepEqual([m.t1WaitRoutingDecisionMs, m.t1WaitLookHoldMs, m.t1WaitMemoryRecallMs, m.waitsLeftOut], [2100, 120, 80, 0]);
  const kept = clean('talk-waits', { status: 'pass', code: 'X', metrics: m });
  assert.deepEqual(Object.keys(kept.metrics), Object.keys(m));
});

test('talk-waits: named waits share what the fixed numbers leave of the receipt\'s 64, in turns, and say how many did not fit', () => {
  let at = 9_000_000;
  const many = (text) => { at += 60_000; return { at, text: { prompt: text }, stages: { speechEnd: at, firstAudioOut: at + 1000 }, waits: Array.from({ length: 12 }, (_, i) => ({ name: `wait-${String.fromCharCode(97 + i)}`, ms: 100 + i })) }; };
  const m = waitMetrics(TALK.map((s) => many(s.text)));
  assert.equal(Object.keys(m).length, 64);
  assert.equal(m.waitsLeftOut, 48 - Object.keys(m).filter((k) => /^t\dWait[A-Z].*Ms$/.test(k) && !/^t\dWaitMs$/.test(k)).length);
  for (const t of ['t1', 't2', 't3', 't4']) assert.equal(m[`${t}WaitWaitLMs`], 111, `${t}: the largest of each sentence fits first`);
  assert.equal(Object.keys(clean('talk-waits', { status: 'pass', code: 'X', metrics: m }).metrics).length, 64, 'nothing dropped by the kit');
});

// ── item 4 ──────────────────────────────────────────────────────────────────────────────────────────────────
const row = { looks: 4, appleScaled: 0, qwenAsked: 4, qwenAnswered: 4, qwenMarked: 4, qwenRight: 3, qwenMedianMs: 5200, qwenWorstMs: 9100, appleAsked: 4, appleAnswered: 3, appleMarked: 3, appleRight: 2, appleMedianMs: 900, appleWorstMs: 1300, appleFailed: 1, appleErrorBusy: 1 };
test('side-by-side: Ty\'s empty run (looks 1, every count 0) is not a pass; each missing piece has its own code', () => {
  const empty = { looks: 1, appleScaled: 0, qwenAsked: 1, qwenAnswered: 0, qwenMarked: 0, qwenRight: 0, qwenMedianMs: -1, qwenWorstMs: -1, appleAsked: 1, appleAnswered: 0, appleMarked: 0, appleRight: 0, appleMedianMs: -1, appleWorstMs: -1 };
  const r = compareResult(empty);
  assert.deepEqual([r.status, r.code, r.detail], ['not-run', 'APPLE_DID_NOT_ANSWER', { appleError: 'NOT_RECORDED' }]);
  const refused = compareResult({ ...empty, appleFailed: 1, appleErrorGuardrailRefusal: 1 });
  assert.deepEqual([refused.code, refused.detail, refused.metrics.appleErrorGuardrailRefusal, refused.metrics.appleFailed], ['APPLE_DID_NOT_ANSWER', { appleError: 'GUARDRAIL_REFUSAL' }, 1, 1]);
  assert.deepEqual(clean('afm2-picture-compare', refused).detail, { appleError: 'GUARDRAIL_REFUSAL' }, 'the receipt carries the error code');
  assert.equal(compareResult({ ...row, qwenAnswered: 0, qwenMarked: 0 }).code, 'QWEN_DID_NOT_ANSWER');
  assert.equal(compareResult({ ...row, appleMarked: 0 }).code, 'NO_MARKED_APPLE_ANSWER');
  assert.equal(compareResult({ ...row, qwenMarked: 0 }).code, 'NO_MARKED_QWEN_ANSWER');
  assert.equal(compareResult({ ...row, qwenMarked: 0, appleMarked: 0 }).code, 'NO_MARKED_ANSWER_FROM_EITHER_MODEL');
  for (const x of [{ ...row, appleMarked: 0 }, { ...row, qwenMarked: 0 }, empty]) assert.equal(compareResult(x).status, 'not-run');
  // A pass keeps the error counts as numbers (no detail on a pass).
  const ok = compareResult(row);
  assert.deepEqual([ok.status, ok.code, ok.metrics.appleErrorBusy], ['pass', 'MARKED', 1]);
  assert.deepEqual(Object.keys(ok.metrics), [...COMPARE_FIELDS, 'appleErrorBusy']);
  assert.equal(compareResult({ ...row, appleMarked: 1 }).code, 'PARTLY_MARKED');
  assert.equal(appleErrorOf({ appleErrorBusy: 1, appleErrorHttp500: 3, appleErrorx: 9 }), 'HTTP500');
  assert.equal(appleErrorOf({}), null);
});

// v6.8.8 Gate M (item 4b) replaced the 20-minute wait with a question; what K2 promised about the result still holds.
test('side-by-side: after Ty answers y, Apple put every look and answering none says why, and zero marks never pass', async () => {
  const empty = { looks: 2, qwenAsked: 2, qwenAnswered: 0, qwenMarked: 0, appleAsked: 2, appleAnswered: 0, appleMarked: 0, appleFailed: 2, appleErrorUnavailable: 2 };
  let t = 0, reads = 0;
  const ctx = { ask: async () => 'y', now: () => t, sleep: async (ms) => { t += ms; }, out: { write() {} } };
  let out = await runCompare(ctx, { read: async () => { reads++; return { metrics: empty }; } });
  assert.deepEqual([out.code, out.detail, reads], ['APPLE_DID_NOT_ANSWER', { appleError: 'UNAVAILABLE' }, 1]);
  // Apple answered, nothing marked: never a pass.
  reads = 0;
  out = await runCompare(ctx, { read: async () => { reads++; return { metrics: { ...row, appleMarked: 0, qwenMarked: 0 } }; } });
  assert.deepEqual([out.status, out.code, reads], ['not-run', 'NO_MARKED_ANSWER_FROM_EITHER_MODEL', 1]);
  out = await runCompare(ctx, { read: async () => ({ metrics: row }) });
  assert.equal(out.code, 'MARKED');
});

// ── item 5 ──────────────────────────────────────────────────────────────────────────────────────────────────
let clock = 0;
const r = (event, metrics) => ({ event, runId: 'run-1', at: ++clock, metrics });
const look = (o = {}) => r('desk-look', { object: true, desk: false, number: 2, objects: 1, byDemonstrative: false, byRouter: true, byHandOver: false, byButton: false, attached: true, flashed: true, activity: true, conversation: true, refused: false, ms: 900, ...o });
test('where do I start: the decision said "object" and TAI looked at it — a pass that says which kind was taken', () => {
  const dec = r('desk-decision', { none: false, object: true, desk: false, failed: false, ms: 400 });
  const out = classifyWhereToStart([dec, look()], null);
  assert.deepEqual([out.status, out.code], ['pass', 'WHERE_TO_START_LOOKED_AT_OBJECT']);
  assert.deepEqual([out.metrics.decidedObject, out.metrics.objectLooks, out.metrics.tookObjectLook, out.metrics.tookDeskLook], [1, 1, true, false]);
  // The whole desk still passes as before, and says so.
  const desk = classifyWhereToStart([look({ object: false, desk: true, number: -1, objects: 3 }), r('desk-highlight', { number: 2, known: true, labelled: true })], true);
  assert.deepEqual([desk.code, desk.metrics.tookDeskLook, desk.metrics.tookObjectLook], ['WHERE_TO_START_HIGHLIGHTED', true, false]);
  // An object look that did not attach, or a "what is this?" look, is not one.
  assert.equal(classifyWhereToStart([dec, look({ attached: false, refused: true })], null).status, 'fail');
  assert.equal(classifyWhereToStart([look({ byRouter: false, byDemonstrative: true })], null).code, 'NO_DESK_LOOK_RECORDED');
  // An unknown highlight still fails first.
  assert.equal(classifyWhereToStart([look(), r('desk-highlight', { number: 9, known: false, labelled: false })], null).code, 'HIGHLIGHT_UNKNOWN_NUMBER');
});

// ── item 6 ──────────────────────────────────────────────────────────────────────────────────────────────────
test('sides: every reason LocAI Senses reports is counted; the counts and the views found add up to the failed tries', () => {
  const none = Object.fromEntries(SIDE_REASON_FLAGS.map((f) => [f, false]));
  const miss = (o = {}) => r('desk-side', { number: 1, added: false, sides: 1, found: false, ...none, ratio: -1, ...o });
  const rows = [
    ...Array.from({ length: 20 }, () => miss({ sameView: true })), ...Array.from({ length: 15 }, () => miss({ nothingNew: true })),
    ...Array.from({ length: 5 }, () => miss({ mostlyHand: true })), ...Array.from({ length: 4 }, () => miss({ blurry: true })),
    miss({ onlyHand: true }), miss({ tooSmall: true }), miss(), miss({ found: true }), r('desk-side', { number: 1, added: true, sides: 2, found: true, ...none, ratio: -1 }),
  ];
  const out = classifySides(rows);
  assert.deepEqual([out.metrics.sameView, out.metrics.nothingNew, out.metrics.mostlyHand, out.metrics.blurry, out.metrics.noReasonFlag, out.metrics.noCopy], [20, 15, 5, 4, 1, 1]);
  const failed = out.metrics.tried - out.metrics.added;
  const counted = SIDE_REASON_FLAGS.reduce((n, f) => n + out.metrics[f], 0) + out.metrics.noReasonFlag + out.metrics.noCopy;
  assert.equal(counted, failed, 'every failed try has exactly one place in the receipt');
  assert.deepEqual(Object.keys(clean('desk2-sides', out).metrics), Object.keys(out.metrics));
});
