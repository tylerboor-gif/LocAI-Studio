// v6.8.8.6 session 2B Gate H2 (item 1): the proof line of every kind of sleep change the launcher can write (sleep/proof.ts), built from
// the writers' real shapes (scripts/tai-store/sleep.mjs record({ kind }) calls, sleepLearn.mjs replayLesson / replayPin, sleepPractice.mjs
// replay). The playbook's replay once took Check-up down ("Cannot read properties of undefined (reading 'after')"); a malformed record never
// throws. Pure, made-up data, $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { proofLine } from '../../src/utils/tai/sleep/proof';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type In = Parameters<typeof proofLine>[0];

// The writers' shapes.
const lesson: In = { kind: 'decision-lesson', reason: 'drafted from a turn that went wrong (re-asked)', lesson: { id: 'lsn-1', text: 'who won last night' },
  replay: { keep: true, guardrail: 'not-affected', sources: { n: 2, before: 0, after: 2 }, set: { n: 61, before: 50, after: 52, lost: [], gained: ['r1', 'r2'] } }, evidence: { turnIds: ['t1', 't2'] } };
const removedLesson: In = { kind: 'decision-lesson', reason: 'The lessons slice is full; the oldest unproven lesson left first.', removed: true } as In;
const playbook: In = { kind: 'playbook', reason: 'Practice: step 3 of the parking playbook also answers to "Pay now".',
  replay: { keep: true, fixed: true, heldOutPassed: 3, heldOut: 3, costBefore: 14, costAfter: 9, why: null } };
const pin: In = { kind: 'routing-pin', reason: 'Quick lane struggles with calendar asks',
  evidence: { turnIds: ['t1'], rates: { light: { turns: 6, rate: 0.33 }, deep: { turns: 4, rate: 0 }, windowDays: 7 } } };
const habit: In = { kind: 'working-habit', reason: 'Ty steered the same way (verbosity, shorter) in 2 conversations this week.',
  evidence: { turnIds: ['a', 'b'], conversations: 2, pairs: 3, withWins: 3, withoutWins: 0, seat: 'apple' } };
const removedHabit: In = { kind: 'working-habit', reason: 'The habits layer is full; the oldest unproven habit left first.', removed: true } as In;
const demote: In = { kind: 'memory-demote', reason: 'Ty corrected this one.', evidence: { turnIds: ['t1', 't2', 't3'] } };
const retire: In = { kind: 'memory-retire', reason: 'It was a scripted line, not a fact.' };
const rewrite: In = { kind: 'memory-rewrite', reason: 'Two memories said the same thing; one sentence now holds both.' };
const note: In = { kind: 'note-rewrite', reason: 'Her note was rewritten from what she kept.' };

proves({ ...C, id: 'v6886.s2b.h2.proof_playbook_replay_no_longer_crashes_and_reads_its_own_shape', sourceRef: 'sleep/proof.ts proofLine (playbook); sleep.mjs:422 / sleepPractice.mjs replay' }, () => {
  let line = '';
  assert.doesNotThrow(() => { line = proofLine(playbook); }, "the practice step's replay no longer reads sources/set ('after' of undefined)");
  assert.equal(line, 'Practice replay: the failing run now passes; 3 of 3 held-out runs pass; steps and retries 9 (were 14).');
  assert.match(proofLine({ ...playbook, replay: { fixed: false, heldOutPassed: 1, heldOut: 1, costBefore: null, costAfter: 5 } }), /^Practice replay: the failing run still fails; 1 of 1 held-out run pass; steps and retries 5\.$/);
});

proves({ ...C, id: 'v6886.s2b.h2.proof_each_kind_has_its_own_true_line', sourceRef: 'sleep/proof.ts proofLine, one record of every kind sleep.mjs writes' }, () => {
  assert.equal(proofLine(lesson), 'Replay on Apple: 2 of 2 source turns right (was 0); routing set 52 of 61, lost none.');
  assert.match(proofLine({ ...lesson, replay: { sources: { n: 1, before: 0, after: 1 }, set: { n: 61, lost: ['r9'], gained: [] } } }), /^Replay on Apple: 1 of 1 source turn right \(was 0\); routing set \? of 61, lost 1\.$/);
  assert.equal(proofLine(pin), 'Evidence: trouble on 33% of 6 light turns, 0% of 4 deep turns, over 7 days.', "a pin's evidence is evidence.rates (the old code read evidence.light and never showed it)");
  assert.equal(proofLine(habit), 'Dream test: the answer with the habit won 3 of 3; seen in 2 conversations.');
  assert.equal(proofLine(demote), 'Ty corrected this one. (3 turns of evidence)');
  assert.equal(proofLine({ ...demote, evidence: { turnIds: ['t1'] } }), 'Ty corrected this one. (1 turn of evidence)');
  assert.equal(proofLine({ ...demote, evidence: { turnIds: [] } }), 'Ty corrected this one.', 'no turns: the stored reason alone');
  assert.equal(proofLine(retire), 'It was a scripted line, not a fact.');
  assert.equal(proofLine(rewrite), 'Two memories said the same thing; one sentence now holds both.');
  assert.equal(proofLine(note), 'Her note was rewritten from what she kept.');
  assert.equal(proofLine(removedLesson), 'The lessons slice is full; the oldest unproven lesson left first.', 'a removed lesson has no replay: its reason');
  assert.equal(proofLine(removedHabit), 'The habits layer is full; the oldest unproven habit left first.', 'a removed habit has no evidence: its reason');
});

proves({ ...C, id: 'v6886.s2b.h2.proof_a_kind_reads_only_its_own_field', sourceRef: 'sleep/proof.ts proofLine (a pin with a replay, a lesson with rates)' }, () => {
  // A record's other fields never stand in for its own: a pin carrying a lesson-shaped replay still shows its evidence, a lesson carrying rates its replay.
  assert.equal(proofLine({ ...pin, replay: lesson!.replay }), 'Evidence: trouble on 33% of 6 light turns, 0% of 4 deep turns, over 7 days.');
  assert.match(proofLine({ ...lesson, evidence: pin!.evidence }) ?? '', /^Replay on Apple: 2 of 2 source turns right/);
  assert.equal(proofLine({ ...habit, replay: playbook!.replay }), 'Dream test: the answer with the habit won 3 of 3; seen in 2 conversations.');
});

proves({ ...C, id: 'v6886.s2b.h2.proof_a_malformed_or_unknown_record_never_throws', sourceRef: 'sleep/proof.ts proofLine (replay {}, sources 3, evidence "x", unknown kind, null)' }, () => {
  const bad: Array<[string, In]> = [
    ['playbook with replay {}', { kind: 'playbook', reason: 'Why it changed.', replay: {} }],
    ['lesson with sources 3', { kind: 'decision-lesson', reason: 'Why it changed.', replay: { sources: 3 } }],
    ['lesson with replay {}', { kind: 'decision-lesson', reason: 'Why it changed.', replay: {} }],
    ['lesson with sources but no set', { kind: 'decision-lesson', reason: 'Why it changed.', replay: { sources: { n: 'x' } } }],
    ['pin with evidence "x"', { kind: 'routing-pin', reason: 'Why it changed.', evidence: 'x' }],
    ['habit with evidence "x"', { kind: 'working-habit', reason: 'Why it changed.', evidence: 'x' }],
    ['demote with evidence "x"', { kind: 'memory-demote', reason: 'Why it changed.', evidence: 'x' }],
    ['demote with turnIds 5', { kind: 'memory-demote', reason: 'Why it changed.', evidence: { turnIds: 5 } }],
    ['unknown kind with a replay', { kind: 'from-the-future', reason: 'Why it changed.', replay: { sources: { n: 1, after: 1 } } }],
    ['no kind', { reason: 'Why it changed.' }],
  ];
  for (const [what, c] of bad) { let line = ''; assert.doesNotThrow(() => { line = proofLine(c); }, what); assert.equal(line, 'Why it changed.', `${what}: its stored reason`); }
  assert.equal(proofLine(null), 'No proof was recorded for this change.');
  assert.equal(proofLine(undefined), 'No proof was recorded for this change.');
  assert.equal(proofLine({ kind: 'playbook', replay: 7 }), 'No proof was recorded for this change.', 'no reason, no shape: a plain line');
  assert.equal(proofLine({ kind: 'routing-pin', reason: '   ', evidence: null }), 'No proof was recorded for this change.');
  // A hostile getter cannot throw out of it.
  const boom = { kind: 'playbook', get replay(): unknown { throw new Error('boom'); }, reason: 'Still shown.' };
  assert.equal(proofLine(boom), 'Still shown.');
});

finishEvidenceSuite('v6.8.8.6 session 2B Gate H2 — each kind of sleep change has its own proof line; a malformed record never throws');
