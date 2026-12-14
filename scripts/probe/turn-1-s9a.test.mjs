// v6.8.8.8 session 9A (Track 2 C4, C6, D1, E4, E5) — turn-lib's new numbers (scripts/probe/probes/turn-lib.mjs):
//   · turnTimesMetrics: checkRefusedTurns/Median/Max (C6), plainLookUps (D1), readEarlyFailed/readEarlyNotAsked (C4);
//   · sentenceOf: an ordinal the recognizer wrote in digits is its word (E5);
//   · vocabularyMetrics: the shortcut filters' counts (E4).
// Made-up records and rows; never today's date. No launcher, no Mac.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TURN_SENTENCES, turnTimesMetrics, sentenceOf, ordinalWord, vocabularyMetrics } from './probes/turn-lib.mjs';

const full = (i) => TURN_SENTENCES[i].parts.join(' ');
let at = 3_000_000;
const rec = (prompt, route = { tier: 'apple-model' }) => { at += 20_000; return { turnId: `q${at}`, at, sessionId: 's', text: { prompt }, stages: { speechEnd: at, firstAudioOut: at + 1800, turnEnd: at + 4000 }, waits: [], outcome: { delivery: 'heard' }, route }; };
const cf = (o) => ({ tier: 'apple-model', commandFirst: o });

test('C6: turns whose check refused the read are counted, with the median and largest ms the read cost', () => {
  const m = turnTimesMetrics([
    rec(`${full(0)}?`, cf({ why: 'check: the app is not installed', ms: 3000 })),
    rec(`${full(1)}?`, cf({ why: 'check: not in his Music library', ms: 4000 })),
    rec(`${full(2)}?`, cf({ why: 'no command in it', ms: 900 })),
  ]);
  assert.equal(m.checkRefusedTurns, 2); assert.equal(m.checkRefusedMedianMs, 3500); assert.equal(m.checkRefusedMaxMs, 4000);
});

test('C6: with no refused turn the count is 0 and no median or largest is made up', () => {
  const m = turnTimesMetrics([rec(`${full(0)}?`, cf({ why: 'no command in it', ms: 900 })), rec(`${full(1)}?`)]);
  assert.equal(m.checkRefusedTurns, 0); assert.ok(!('checkRefusedMedianMs' in m) && !('checkRefusedMaxMs' in m));
});

test('C6: a refused turn whose ms is not a number counts but adds no ms', () => {
  const m = turnTimesMetrics([rec(`${full(0)}?`, cf({ why: 'check: x', ms: 'slow' }))]);
  assert.equal(m.checkRefusedTurns, 1); assert.ok(!('checkRefusedMaxMs' in m));
});

test('D1: a plain question answered with a look-up counts once; s6 never counts', () => {
  const m = turnTimesMetrics([rec(`${full(0)}?`, { tier: 'deep', lookup: { n: 1 } }), rec(`${full(1)}?`), rec(`${full(5)}.`, { tier: 'deep', lookup: { n: 1 } })]);
  assert.equal(m.plainLookUps, 1);
  assert.equal(turnTimesMetrics([rec(`${full(0)}?`)]).plainLookUps, 0);
});

test('C4: an early read that failed is counted, and one the brain never asked is counted apart', () => {
  const m = turnTimesMetrics([
    rec(`${full(0)}?`, cf({ earlyMiss: 'failed', earlyMissCode: 'not-asked' })),
    rec(`${full(1)}?`, cf({ earlyMiss: 'failed', earlyMissCode: 'cancelled' })),
    rec(`${full(2)}?`, cf({ earlyMiss: 'empty' })),
    rec(`${full(3)}?`),
  ]);
  assert.equal(m.readEarlyFailed, 2); assert.equal(m.readEarlyNotAsked, 1);
  const none = turnTimesMetrics([rec(`${full(0)}?`)]);
  assert.equal(none.readEarlyFailed, 0); assert.equal(none.readEarlyNotAsked, 0);
});

test('E5: "1st" written by the recognizer is "first"; sentenceOf finds s6 with its whole cover', () => {
  assert.deepEqual(sentenceOf('Actually just tell me the very 1st one'), { id: 's6', cover: 1 });
  assert.deepEqual(sentenceOf('Actually just tell me the very first one'), { id: 's6', cover: 1 });
  assert.deepEqual([1, 2, 3, 4, 10].map((n) => ordinalWord(`${n}${['st', 'nd', 'rd', 'th', 'th'][[1, 2, 3, 4, 10].indexOf(n)]}`)), ['first', 'second', 'third', 'fourth', 'tenth']);
  assert.equal(ordinalWord('11th'), '11th'); assert.equal(ordinalWord('0th'), '0th'); assert.equal(ordinalWord('first'), 'first');
});

test('E4: vocabularyMetrics reports the shortcut filters\' counts, whole numbers only, and none when LocAI Voice reported none', () => {
  const m = vocabularyMetrics([{ kind: 'vocabulary', shortcuts: 0, shortcutsLeftOut: { listed: 5, noApproval: 2, offered: 3 } }]);
  assert.equal(m.shortcutsListed, 5); assert.equal(m.shortcutsNoApproval, 2); assert.equal(m.shortcutsOffered, 3);
  assert.ok(!('shortcutsMissing' in m) && !('shortcutsOff' in m));
  const all = vocabularyMetrics([{ kind: 'vocabulary', shortcutsLeftOut: { listed: 7, noApproval: 1, missing: 1, off: 1, reserved: 1, takesFile: 1, offered: 2 } }]);
  assert.deepEqual([all.shortcutsMissing, all.shortcutsOff, all.shortcutsReserved, all.shortcutsTakeFile], [1, 1, 1, 1]);
  const old = vocabularyMetrics([{ kind: 'vocabulary', shortcuts: 4 }]);
  assert.ok(!Object.keys(old).some((k) => k.startsWith('shortcuts') && k !== 'shortcuts'));
});
