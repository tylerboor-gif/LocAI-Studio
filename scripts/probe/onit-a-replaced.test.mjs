// v6.8.7.4 — replaced-before-sound replies: what they cost and how much they delayed the eventual answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { replacedBeforeSoundOf, RULES } from '../tai-store/turn-measures.mjs';
import { unheardMetrics } from './probes/onit-a-lib.mjs';

const T = 1_800_000_000_000;
/** `start` = turnStart; `end` = turnEnd; `sound` = firstAudioOut. All epoch ms offsets from T. */
const r = (id, session, start, o = {}) => ({ turnId: id, sessionId: session, at: T + start, answeredBy: 'qwen',
  stages: { ...(o.noStart ? {} : { turnStart: T + start }), ...(o.sound != null ? { firstAudioOut: T + o.sound } : {}), ...(o.end != null ? { turnEnd: T + o.end } : {}) },
  outcome: { delivery: o.dropped ? 'cancelled' : 'heard', ...(o.dropped ? { unheardReason: 'replaced-before-sound' } : {}) } });

test('the flag comes from the targets file', () => assert.equal(RULES.replacedDelayFlagMs, 1000));

test('a dropped reply followed by an answered one: cost, and delay over and under one second', () => {
  const m = replacedBeforeSoundOf([
    r('d1', 's', 0, { dropped: true, end: 800 }), r('a1', 's', 1500, { sound: 3000, end: 5000 }),     // delay 1500: over
    r('d2', 's', 10_000, { dropped: true, end: 10_600 }), r('a2', 's', 10_700, { sound: 12_000, end: 14_000 }), // delay 700: under
  ]);
  assert.deepEqual(m, { count: 2, costMedianMs: 700, costTotalMs: 1400, costKnown: 2, delayKnown: 2, delayMedianMs: 1100, delayedOver1s: 1 });
});

test('a dropped reply with no later answer: counted with its cost, delay null', () => {
  const m = replacedBeforeSoundOf([r('d', 's', 0, { dropped: true, end: 900 }), r('later-silent', 's', 1000, { end: 2000 }), r('other', 'x', 2000, { sound: 3000 })]);
  assert.deepEqual([m.count, m.costMedianMs, m.delayKnown, m.delayMedianMs, m.delayedOver1s], [1, 900, 0, null, 0]);
});

test('missing stages are never counted as zero', () => {
  const m = replacedBeforeSoundOf([
    r('d1', 's', 0, { dropped: true }),                                     // no turnEnd: no cost
    r('a1', 's', 2000, { sound: 3000 }),
    { turnId: 'd2', sessionId: 't', at: T + 50_000, stages: { turnEnd: T + 50_400 }, outcome: { delivery: 'cancelled', unheardReason: 'replaced-before-sound' } }, // start from `at`
    r('a2', 't', 51_000, { sound: null, end: 52_000 }),                     // never made a sound
  ]);
  assert.deepEqual([m.count, m.costKnown, m.costMedianMs, m.delayKnown, m.delayMedianMs], [2, 1, 400, 1, 2000]);
  assert.equal(replacedBeforeSoundOf([r('d', 's', 0, { dropped: true })]).costTotalMs, null);
  assert.deepEqual(replacedBeforeSoundOf([]).count, 0);
});

test('two sessions interleaved: each dropped reply pairs only with its own session\'s next answer', () => {
  const m = replacedBeforeSoundOf([
    r('d-a', 'A', 0, { dropped: true, end: 500 }), r('d-b', 'B', 100, { dropped: true, end: 700 }),
    r('b2', 'B', 400, { sound: 900 }), r('a2', 'A', 2500, { sound: 3000 }),
  ]);
  assert.deepEqual([m.count, m.delayKnown, m.delayMedianMs, m.delayedOver1s], [2, 2, 1400, 1]);
});

test('the probe step reports the same numbers, numbers only', () => {
  const rows = [r('d', 's', 0, { dropped: true, end: 800 }), r('a', 's', 2000, { sound: 3000, end: 5000 })];
  const m = unheardMetrics(rows, rows);
  assert.deepEqual([m.replacedCount, m.replacedCostMedianMs, m.replacedDelayMedianMs, m.replacedDelayedOver1s], [1, 800, 2000, 1]);
  assert.deepEqual([m.scriptReplacedCount, m.scriptReplacedDelayedOver1s], [1, 1]);
  for (const v of Object.values(m)) assert.ok(typeof v === 'number' || typeof v === 'boolean');
  const none = unheardMetrics([], [r('h', 's', 0, { sound: 1000 })]);
  assert.deepEqual([none.replacedCount, none.replacedDelayedOver1s], [0, 0]);
  assert.equal('replacedCostMedianMs' in none, false, 'no value is not zero');
});
