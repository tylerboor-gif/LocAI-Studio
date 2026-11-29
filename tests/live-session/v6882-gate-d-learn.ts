// v6.8.8.2 Gate D (D4–D7), the page side of what the sleep pass learns: recall and the note's lines only when they fit the
// turn, the lessons slice in the routing decision, a pin to the deep seat leaving the fast set, and how a learned change
// and a watchdog revert are worded. Real modules, pure calls. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { fitHits } from '../../src/utils/tai/memory/withMemory';
import { fitNote } from '../../src/utils/tai/memory/withHandoverNote';
import { decisionRequest, effectiveFastSet } from '../../src/utils/tai/router/router';
import { changePitch } from '../../src/components/TaiDelivery';
import type { SleepChange } from '../../src/utils/tai/sleep/client';
import type { RoutingRules } from '../../src/utils/tai/telemetry/client';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6882.gate_d_learn' as never, evidence: 'production-behavior' as const };

proves({ ...C, id: 'v6882.d4.recall_keeps_only_what_fits_the_learned_score', sourceRef: 'memory/withMemory.ts fitHits' }, () => {
  const hits = [
    { score: 0.9, memory: { source: 'owner' } }, { score: 0.5, memory: { source: 'tai-noticed' } },
    { score: 0.2, memory: { source: 'tai-noticed' } }, { score: 0.1, memory: { source: 'tai-verified' } },
  ];
  assert.deepEqual(fitHits(hits, null), { kept: hits, dropped: 0 }, 'no learned fit yet: everything, as before');
  assert.deepEqual(fitHits(hits, undefined), { kept: hits, dropped: 0 });
  const f = fitHits(hits, 0.4);
  assert.deepEqual(f.kept.map(h => h.score), [0.9, 0.5, 0.1], 'below the score is dropped; LocAI’s own verified record stays however low');
  assert.equal(f.dropped, 1);
  assert.equal(fitHits(hits, 0.5).kept.length, 3, 'a score equal to the fit is kept');
});

proves({ ...C, id: 'v6882.d4.the_note_keeps_only_lines_that_fit_the_turn', sourceRef: 'memory/withHandoverNote.ts fitNote' }, () => {
  const note = ['Where we left off:', '- Ty was planning the guitar recording session', '- Ty dislikes mushrooms on pizza', '- The kitchen renovation budget is settled', 'Nothing else open.'].join('\n');
  const r = fitNote(note, 'How is the guitar recording going? kitchen');
  assert.equal(r.lines, 3);
  assert.equal(r.kept, 2);
  const out = (r.note ?? '').split('\n');
  assert.ok(out.includes('Where we left off:') && out.includes('Nothing else open.'), 'headings and prose stay');
  assert.ok(out.some(l => /guitar/.test(l)) && out.some(l => /kitchen/.test(l)));
  assert.ok(!out.some(l => /mushrooms/.test(l)), 'a line sharing no five-letter word is left out');
  assert.deepEqual(fitNote(undefined, 'anything'), { note: undefined, lines: 0, kept: 0 });
  assert.equal(fitNote(note, 'hello there').kept, 0, 'a turn about none of it: no list line goes');
});

proves({ ...C, id: 'v6882.d7.lessons_follow_the_decision_instructions_and_nothing_else_changes', sourceRef: 'router/router.ts decisionRequest' }, () => {
  const plain = decisionRequest(), none = decisionRequest(undefined, undefined, null), blank = decisionRequest(undefined, undefined, '');
  assert.equal(none.instructions, plain.instructions, 'no lessons: unchanged');
  assert.equal(blank.instructions, plain.instructions);
  const withL = decisionRequest(undefined, undefined, 'LESSONS');
  assert.equal(withL.instructions, `${plain.instructions}\nLESSONS`);
  assert.deepEqual(withL.schema, plain.schema);
});

proves({ ...C, id: 'v6882.d5.a_deep_pin_leaves_the_fast_set', sourceRef: 'router/router.ts effectiveFastSet' }, () => {
  const base = effectiveFastSet(null), intent = [...base][0];
  assert.ok(intent, 'the default fast set has an intent to pin');
  const rules = (pin: 'apple' | 'qwen' | 'deep') => ({ thresholds: {}, rules: [{ intent, pin, demoted: false, updatedAt: 1, reason: null }], changes: [] }) as unknown as RoutingRules;
  assert.ok(!effectiveFastSet(rules('deep')).has(intent as never), 'pinned deep: not Apple’s');
  assert.ok(!effectiveFastSet(rules('qwen')).has(intent as never));
  assert.ok(effectiveFastSet(rules('apple')).has(intent as never));
  assert.equal(effectiveFastSet(rules('deep')).size, base.size - 1);
});

proves({ ...C, id: 'v6882.d7.a_learned_change_and_a_revert_are_worded', sourceRef: 'components/TaiDelivery.tsx changePitch' }, () => {
  const replay = { keep: true, sources: { n: 4, before: 0, after: 3 }, set: { n: 61, lost: [] as string[], gained: [] as string[] }, guardrail: 'not-run' };
  const pin = { id: 'c1', at: 1, passId: 'p', stepId: 's', step: 'learn-0', kind: 'routing-pin', intent: 'writing', pin: 'deep', reason: 'Sleep pass: 2 of 6 went wrong.', replay, evidence: { turnIds: ['a', 'b'] } } as unknown as SleepChange;
  const p = changePitch(pin);
  assert.match(p.pitch, /learned from your turns: writing questions go to her deep brain/);
  // Since v6.8.8.2 Gate S (S2b) a pin shows its evidence (the quick lane's friction against the deep seat's), never a replay score.
  assert.doesNotMatch(p.why, /Replayed|now right/);
  assert.match(p.why, /2 turns/);
  const withRates = changePitch({ ...pin, evidence: { turnIds: ['a', 'b'], rates: { light: { turns: 6, rate: 0.33 }, deep: { turns: 4, rate: 0 }, windowDays: 7 } } } as unknown as SleepChange);
  assert.match(withRates.why, /Evidence: 33% of 6 quick-lane turns went wrong, against 0% of 4 in the deep seat, over 7 days/);
  const lesson = { ...pin, kind: 'decision-lesson', lesson: { id: 'l', text: 'who won last night', fields: { needs_fresh_information: true } } } as unknown as SleepChange;
  assert.match(changePitch(lesson).pitch, /“who won last night” is read as needs fresh information: true/);
  // A lesson shows the replay: how many of its source turns it fixed, and what the routing check-up lost.
  assert.match(changePitch(lesson).why, /3 of 4 of the turns it came from now right \(was 0\)/);
  assert.match(changePitch(lesson).why, /lost 0 of 61/);
  assert.match(changePitch(lesson).why, /2 turns/);
  const reverted = changePitch({ ...pin, undoneAt: 2, undoneBy: 'watchdog', undoneWhy: 'More re-asks since it.' } as unknown as SleepChange);
  assert.match(reverted.pitch, /TIA undid a change she made: writing questions go to her deep brain/);
  assert.equal(reverted.why, 'More re-asks since it.');
});

finishEvidenceSuite('v6.8.8.2 Gate D (D4–D7) page side: recall and note fit, lessons in the decision, deep pins, the wording of learned changes and watchdog reverts');
