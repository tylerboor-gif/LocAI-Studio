// v6.8.8 Gate A2 (A2-8, Ty's P1a answer 3): a Hands task counts as just finished for 10 minutes, or until it is dismissed
// or replaced, whichever comes first. The real HandsPilot host over fake storage and a fake site (as v687-hands-pilot).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { HandsPilot, type ParkingTerms } from '../../src/utils/tai/hands/pilot';
import { handsTaskState, HANDS_JUST_FINISHED_MS, resetHandsFinishedForTests } from '../../src/utils/tai/hands/taskContext';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

function world(saved?: string) {
  let observed: { id: string; terms: ParkingTerms } | null = null;
  const deps = { read: async () => saved, write: async (v: string) => { saved = v; }, now: () => 1000,
    execute: async (_id: string, terms: ParkingTerms) => { observed = { id: 'FAKE-CONFIRMATION', terms }; return observed; },
    observeOutcome: async () => observed };
  return { create: () => new HandsPilot(deps), saved: () => saved };
}
async function ready(p: HandsPilot) { await p.open(); await p.startSimulation('standard', true); for (let i = 0; i < 3; i++) await p.continueSimulation(); }

await provesAsync({ claim: 'v688.p1b.judgement_from_the_typed_decision', evidence: 'production-behavior', id: 'v688.a2.hands_just_finished_is_ten_minutes', sourceRef: 'hands/taskContext.ts handsTaskState, noteHandsChange (subscribeHandsPresence)' }, async () => {
  resetHandsFinishedForTests();
  const w = world(), p = w.create();
  try {
    await ready(p);
    assert.equal(handsTaskState(), null, 'a task that has not run is neither running nor finished');
    await p.approveSimulation(p.snapshot()!.proposal!.terms); assert.equal(p.snapshot()!.phase, 'confirmed');
    const t0 = Date.now();
    assert.equal(handsTaskState(t0), 'finished', 'just finished');
    assert.equal(handsTaskState(t0 + HANDS_JUST_FINISHED_MS - 1000), 'finished', 'still within ten minutes');
    assert.equal(handsTaskState(t0 + HANDS_JUST_FINISHED_MS + 1000), null, 'ten minutes on, it no longer counts');
    await p.verifyMail('correct', 'FAKE-CONFIRMATION');
    assert.equal(handsTaskState(Date.now()), 'finished', 'a later check of the same result does not restart or end the ten minutes');
    assert.equal(handsTaskState(t0 + HANDS_JUST_FINISHED_MS + 1000), null);
  } finally { p.dispose(); }
  assert.equal(handsTaskState(), null, 'dismissed: the record is gone');
  // Restored at start-up (LocAI never saw it run): not just finished.
  resetHandsFinishedForTests();
  const restored = world(w.saved()).create();
  try { await restored.open(); assert.equal(restored.snapshot()!.phase, 'confirmed'); assert.equal(handsTaskState(), null, 'a result restored at start-up is not just finished'); }
  finally { restored.dispose(); }
});

finishEvidenceSuite('v6.8.8 Gate A2 — a Hands task is just finished for ten minutes');
