// v6.8.8.6 session 2B Gate H2 (item 1c): TaiDelivery's changePitch for a routing lesson whose replay has no sources (a record of another
// shape, or half a record) says its reason and never throws. Pure, made-up data, $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { changePitch } from '../../src/components/TaiDelivery';
import type { SleepChange } from '../../src/utils/tai/sleep/client';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const base = { id: 'chg-1', at: 1, passId: 'p', stepId: 's', step: 'learn-0', kind: 'decision-lesson', reason: 'Drafted from a turn that went wrong', text: 'who won last night', intent: 'chat',
  lesson: { id: 'l', text: 'who won last night', fields: { needs_fresh_information: true } } } as unknown as SleepChange;
const withReplay = (replay: unknown) => ({ ...base, replay } as unknown as SleepChange);

proves({ ...C, id: 'v6886.s2b.h2.pitch_a_lesson_with_a_whole_replay_still_says_what_it_replayed', sourceRef: 'TaiDelivery.tsx changePitch (decision-lesson)' }, () => {
  const p = changePitch(withReplay({ keep: true, guardrail: 'x', sources: { n: 2, before: 0, after: 2 }, set: { n: 61, before: 50, after: 52, lost: ['r9'], gained: [] } }));
  assert.match(p.why, /Replayed: 2 of 2 of the turns it came from now right \(was 0\); the routing check-up lost 1 of 61\.$/);
});

proves({ ...C, id: 'v6886.s2b.h2.pitch_a_lesson_change_without_sources_does_not_throw', sourceRef: 'TaiDelivery.tsx changePitch (decision-lesson, replay without sources)' }, () => {
  const shapes: Array<[string, unknown]> = [
    ['replay {}', {}], ['replay null', null], ['no replay', undefined], ['sources 3', { sources: 3 }], ["the practice step's replay", { keep: true, fixed: true, heldOutPassed: 3, heldOut: 3, costBefore: 14, costAfter: 9 }],
    ['sources without set', { sources: { n: 1, before: 0, after: 1 } }], ['set without sources', { set: { n: 61, lost: [] } }], ['set.lost missing', { sources: { n: 1, before: 0, after: 1 }, set: { n: 61 } }],
  ];
  for (const [what, replay] of shapes) {
    let p = { pitch: '', why: '' };
    assert.doesNotThrow(() => { p = changePitch(withReplay(replay)); }, what);
    assert.match(p.pitch, /^TIA learned from your turns: /, `${what}: the pitch`);
    assert.ok(p.why.startsWith('Drafted from a turn that went wrong'), `${what}: its reason leads`);
    if (what !== 'set.lost missing') assert.doesNotMatch(p.why, /Replayed:/, `${what}: no replay score is invented`);
  }
  assert.match(changePitch(withReplay({ sources: { n: 1, before: 0, after: 1 }, set: { n: 61 } })).why, /lost 0 of 61/, 'a set with no lost list counts none lost');
  // A routing pin never reads a replay at all.
  assert.doesNotThrow(() => changePitch({ ...base, kind: 'routing-pin', lesson: undefined, replay: {} } as unknown as SleepChange));
});

finishEvidenceSuite('v6.8.8.6 session 2B Gate H2 — changePitch for a lesson change without sources never throws');
