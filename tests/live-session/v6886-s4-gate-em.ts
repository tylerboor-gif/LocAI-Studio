// v6.8.8.6 session 4 (Gates E and M), the pure UI side of the heavier overnight step: sleep/proof.ts proofLine for a heavy
// decision-lesson (the comparison on N cases, the arms, the routing set), the old lesson line unchanged, a malformed heavy
// replay falling back to the reason; and SleepHistory's heavyWords (what the step did in a pass, in words). Made-up records
// in the writers' real shapes (sleep.mjs heavyStep: replay.heavy). Pure, $0, no network, no clock.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import * as declared from '../../scripts/tai-store/nightReport.mjs';
import { proofLine } from '../../src/utils/tai/sleep/proof';
import { heavyWords } from '../../src/components/SleepHistory';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type In = Parameters<typeof proofLine>[0];
const arm = (fixed: number, broke: number) => ({ fixed, broke, unrun: 0, right: fixed });

// What sleep.mjs heavyStep writes: replay: { heavy: { cases, now, A, B, composed, set, supported, parts, proposed } }
const heavy: In = { kind: 'decision-lesson', reason: 'The night compared two candidate lessons for a "chat" turn that went wrong (offer-accepted-not-done) and kept the parts the comparison supported.', heavy: true,
  replay: { heavy: { cases: 4, now: 1, A: arm(3, 0), B: arm(2, 0), composed: arm(3, 0), set: { lost: 0, unrun: 0, n: 61 }, supported: 2, proposed: 'pcc' } }, evidence: { turnIds: ['t1'], sources: [{ source: 'own-replay', turnIds: ['t1'], cases: 4, fixed: 3, broke: 0 }] } } as In;
const plain: In = { kind: 'decision-lesson', reason: 'drafted from a turn that went wrong (re-asked)', replay: { keep: true, guardrail: 'not-affected', sources: { n: 2, before: 0, after: 2 }, set: { n: 61, before: 50, after: 52, lost: [], gained: ['r1'] } } } as In;

proves({ ...C, id: 'v6886.s4.em.proof_line_of_a_heavy_change_says_what_was_compared', sourceRef: 'sleep/proof.ts proofLine / heavyProof (replay.heavy)' }, () => {
  const line = proofLine(heavy);
  assert.match(line, /^Compared on 4 cases: /, line);
  assert.ok(line.includes('1 right as she is'), line);
  assert.ok(line.includes('general (A) fixed 3, broke 0'), line);
  assert.ok(line.includes('this kind (B) fixed 2, broke 0'), line);
  assert.ok(line.includes('composed fixed 3, broke 0'), line);
  assert.ok(line.includes('routing set of 61 lost none'), line);
  assert.ok(line.endsWith('.'), line);
  assert.equal(line, 'Compared on 4 cases: 1 right as she is; general (A) fixed 3, broke 0; this kind (B) fixed 2, broke 0; composed fixed 3, broke 0; routing set of 61 lost none.');
  assert.ok(!line.includes('Replay on Apple'), 'not the old lesson line');
});

proves({ ...C, id: 'v6886.s4.em.proof_line_of_a_heavy_change_edge_cases', sourceRef: 'sleep/proof.ts heavyProof' }, () => {
  const rep = (h: Record<string, unknown>) => ({ kind: 'decision-lesson', reason: 'why', replay: { heavy: h } }) as In;
  assert.match(proofLine(rep({ cases: 1, now: 0, composed: arm(1, 0), set: { lost: 2, n: 10 } })), /^Compared on 1 case: 0 right as she is; composed fixed 1, broke 0; routing set of 10 lost 2\.$/, 'a singular case, a set that lost two');
  assert.equal(proofLine(rep({ cases: 3, now: 2 })), 'Compared on 3 cases: 2 right as she is.', 'no arms and no set: only what is there');
  assert.equal(proofLine(rep({ cases: 3, now: 2, A: { fixed: 1 }, B: 'x', composed: null, set: { lost: 0 } })), 'Compared on 3 cases: 2 right as she is; routing set lost none.', 'an arm missing a field is left out, a set with no size says no size');
  assert.equal(proofLine(rep({ cases: 3, now: 2, A: arm(1, 0) })), 'Compared on 3 cases: 2 right as she is; general (A) fixed 1, broke 0.');
});

proves({ ...C, id: 'v6886.s4.em.plain_lesson_keeps_its_replay_on_apple_line', sourceRef: 'sleep/proof.ts proofLine (decision-lesson without replay.heavy)' }, () => {
  assert.equal(proofLine(plain), 'Replay on Apple: 2 of 2 source turns right (was 0); routing set 52 of 61, lost none.');
  // a heavy flag with no heavy replay is not the heavy line
  assert.equal(proofLine({ ...plain, heavy: true } as In), 'Replay on Apple: 2 of 2 source turns right (was 0); routing set 52 of 61, lost none.');
});

proves({ ...C, id: 'v6886.s4.em.malformed_heavy_replay_falls_back_to_the_reason_and_never_throws', sourceRef: 'sleep/proof.ts proofLine' }, () => {
  const reason = 'The night compared two candidate lessons.';
  const bad = (heavyReplay: unknown, extra: Record<string, unknown> = {}) => ({ kind: 'decision-lesson', reason, replay: { heavy: heavyReplay }, ...extra }) as In;
  for (const h of [{}, { cases: 'four', now: 1 }, { cases: 4 }, { now: 1 }, { cases: NaN, now: 1 }, { cases: Infinity, now: 1 }, { cases: null, now: null }, [], 'x', 7]) {
    let out = '';
    assert.doesNotThrow(() => { out = proofLine(bad(h)); }, JSON.stringify(h));
    assert.equal(out, reason, `heavy replay ${JSON.stringify(h)} falls back to the stored reason`);
  }
  assert.equal(proofLine(bad({}, { reason: '' })), 'No proof was recorded for this change.', 'no reason either: a plain line');
  assert.equal(proofLine(bad({ cases: 'x' }, { reason: '  padded reason  ' })), 'padded reason', 'the reason is trimmed');
  assert.doesNotThrow(() => proofLine({ kind: 'decision-lesson', reason, replay: { heavy: { cases: 2, now: 1, A: { get fixed() { throw new Error('boom'); }, broke: 0 } } } } as In), 'a record that throws when read');
  assert.equal(proofLine(null), 'No proof was recorded for this change.'); assert.equal(proofLine(undefined), 'No proof was recorded for this change.');
});

/* ── SleepHistory heavyWords ────────────────────────────────────────────────────────────────────────────────── */
proves({ ...C, id: 'v6886.s4.em.heavy_words_null_for_none', sourceRef: 'components/SleepHistory.tsx heavyWords' }, () => {
  assert.equal(heavyWords(null), null); assert.equal(heavyWords(undefined), null);
  assert.equal(heavyWords('x' as never), null, 'not an object');
});

proves({ ...C, id: 'v6886.s4.em.heavy_words_say_what_the_step_did', sourceRef: 'components/SleepHistory.tsx heavyWords' }, () => {
  const kept = heavyWords({ asked: false, window: true, stop: 'kept', label: 'chat', candidates: 2, cases: 4, decisions: 19, supported: 2, kept: 2, libraryLookedUp: 0, hubLessonsRead: 0, proposed: 'pcc' });
  assert.equal(kept, 'Heavier step (overnight) on chat: kept a change; 2 candidates run on 4 cases (19 decisions), 2 supported edits.');
  const unsupported = heavyWords({ asked: true, window: false, stop: 'unsupported', label: 'web', candidates: 2, cases: 1, decisions: 3, supported: 0 });
  assert.equal(unsupported, 'Heavier step (asked for) on web: no edit was supported by the runs; 2 candidates run on 1 case (3 decisions), 0 supported edits.');
  assert.match(heavyWords({ asked: false, window: true, stop: 'set-lost' })!, /cost the routing set a case/);
  assert.match(heavyWords({ asked: false, window: true, stop: 'check-unavailable' })!, /waits for the next night/);
  assert.match(heavyWords({ asked: false, window: true, stop: 'nothing-to-try' })!, /^Heavier step \(overnight\): nothing to work on\.$/, 'no cases, no counts, no label');
  assert.equal(heavyWords({ asked: false, window: true, stop: null }), 'Heavier step (overnight): not finished.');
  assert.equal(heavyWords({ asked: false, window: true, stop: 'odd-code' }), 'Heavier step (overnight): odd-code.', 'an unknown code is shown as it is');
});

proves({ ...C, id: 'v6886.s4.em.heavy_words_mention_library_and_hub_lessons_when_read', sourceRef: 'components/SleepHistory.tsx heavyWords' }, () => {
  const both = heavyWords({ asked: false, window: true, stop: 'kept', label: 'chat', cases: 4, candidates: 2, decisions: 5, supported: 1, libraryLookedUp: 2, hubLessonsRead: 1 })!;
  assert.ok(both.includes('read 2 library lessons and 1 Hub job lesson'), both);
  assert.ok(both.endsWith('.'));
  const hubOnly = heavyWords({ asked: false, window: true, stop: 'kept', hubLessonsRead: 3 })!;
  assert.ok(hubOnly.includes('read 0 library lessons and 3 Hub job lessons'), hubOnly);
  const libOnly = heavyWords({ asked: false, window: true, stop: 'kept', libraryLookedUp: 1 })!;
  assert.ok(libOnly.includes('read 1 library lesson and 0 Hub job lessons'), libOnly);
  const none = heavyWords({ asked: false, window: true, stop: 'kept', libraryLookedUp: 0, hubLessonsRead: 0 })!;
  assert.ok(!/library|Hub/.test(none), 'nothing read, nothing said');
});

/* v6.8.8.6 session 4 (CI run 47609892175): the page reads this module through its type declaration. The declaration must
   name every export of the module, so the types never drift from the code (and the quick lane sees the declaration read). */
proves({ claim: undefined as never, evidence: 'source-static', id: 'v6886.s4.em.night_report_declaration_names_every_export', sourceRef: 'scripts/tai-store/nightReport.d.mts against nightReport.mjs' }, () => {
  const d = readFileSync('scripts/tai-store/nightReport.d.mts', 'utf8');
  const named = new Set([...d.matchAll(/export (?:declare )?(?:function|const|interface|type) (\w+)/g)].map(m => m[1]));
  const missing = Object.keys(declared).filter(k => !named.has(k));
  assert.deepEqual(missing, [], 'scripts/tai-store/nightReport.d.mts declares every export of scripts/tai-store/nightReport.mjs');
});

finishEvidenceSuite('v6.8.8.6 session 4 Gates E and M — a heavy change\'s proof line and the heavier step in words');
