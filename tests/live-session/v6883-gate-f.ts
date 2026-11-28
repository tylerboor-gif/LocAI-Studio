// v6.8.8.3 Gate F, the page side: the pill's words for a playbook change that practice on the made-up parking site made
// (with its replay in the Why), and for one the watch undid. Real component module; $0, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { changePitch } from '../../src/components/TaiDelivery';
import type { SleepChange } from '../../src/utils/tai/sleep/client';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const reason = 'Practice: step 3 of the parking playbook also answers to "Search lots". Replayed: the failing run passes, 3 of 3 held-out runs pass, steps and retries 21 (were 24).';
const base = { id: 'c1', at: 1, passId: 'p', stepId: 'practice', step: 'practice', kind: 'playbook', text: 'Step 3 also answers to "Search lots"', reason } as unknown as SleepChange;

proves({ ...C, id: 'v6883.f.the_pill_says_a_playbook_change_in_its_own_words', sourceRef: 'TaiDelivery.tsx changePitch (playbook)' }, () => {
  const p = changePitch(base);
  assert.equal(p.pitch, 'TIA practised on the made-up parking site and changed her playbook: Step 3 also answers to "Search lots".');
  assert.equal(p.why, reason, 'the replay is the Why');
  assert.match(p.why, /3 of 3 held-out runs pass/);
  assert.match(changePitch({ ...base, text: undefined, reason: undefined } as unknown as SleepChange).pitch, /changed her playbook: one step of her parking playbook\./, 'no text: a plain sentence');
  assert.equal(changePitch({ ...base, reason: undefined } as unknown as SleepChange).why, 'From practice, replayed before it was kept.');
  assert.equal(changePitch({ ...base, text: 'x'.repeat(300) } as unknown as SleepChange).pitch.length, 'TIA practised on the made-up parking site and changed her playbook: '.length + 120 + 1, 'long text is cut at 120');
  assert.doesNotMatch(p.pitch + p.why, /persona|personality|who she is/i);
});

proves({ ...C, id: 'v6883.f.the_pill_says_when_the_watch_undid_a_playbook_change', sourceRef: 'TaiDelivery.tsx changePitch (playbook, undone by the watchdog)' }, () => {
  const undone = changePitch({ ...base, undoneAt: 2, undoneBy: 'watchdog', undoneWhy: 'Practice passed less often since it (33% of 6 runs, against 50% before).' } as unknown as SleepChange);
  assert.equal(undone.pitch, 'TIA undid a practice change: Step 3 also answers to "Search lots".');
  assert.equal(undone.why, 'Practice passed less often since it (33% of 6 runs, against 50% before).');
  assert.equal(changePitch({ ...base, undoneAt: 2, undoneBy: 'watchdog' } as unknown as SleepChange).why, 'Practice went worse with it.');
  // Ty's own Undo is not the watchdog's wording
  assert.match(changePitch({ ...base, undoneAt: 2, undoneBy: 'owner' } as unknown as SleepChange).pitch, /^TIA practised on the made-up parking site/);
});

finishEvidenceSuite('v6.8.8.3 Gate F page side: the pill\'s words for a playbook change and for one the watch undid');
