// v6.8.6.6 Gate 1e (Astra) — background work yields MID-RUN. A running background job is preempted when interactive work
// is queued on its worker or when the owner speaks or types; it stops at its next safe point, the worker is released (the
// job's own signal aborts, which cancels the native call end to end), and it resumes afterwards from where it was. Atomic
// steps are never cut; a job that already finished is never re-run; a job preempted MAX_PREEMPTIONS times finishes. The
// yield is measured, not promised. Background loops (the Shelf index) wait at their safe point while the owner is active.
// Deterministic fakes; the timing numbers come from the owner's Mac (ready-a probe). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { withPriority, priorityStats, resetPriorityForTests, noteOwnerActivity, ownerActive, yieldToOwner, ownerYieldStats, isPreempted, MAX_PREEMPTIONS, OWNER_QUIET_MS } from '../../src/utils/knowing/workPriority';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6866.background_yields' };
const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));
/** A fake worker that does `steps` atomic steps, checking its signal between them (its safe points). */
const worker = (log: string[], name: string, steps: number, stepMs = 10) => {
  let done = 0, starts = 0;
  const run = async (signal?: AbortSignal) => {
    starts++;
    while (done < steps) {
      if (signal?.aborted) { log.push(`${name}:yield@${done}`); throw Object.assign(new Error('stopped'), { name: 'AbortError' }); }
      await tick(stepMs); done++; log.push(`${name}:step${done}`);   // an atomic step: never cut in the middle
    }
    return `${name} done`;
  };
  return { run, get done() { return done; }, get starts() { return starts; } };
};

await provesAsync({ ...C, id: 'v6866.g1e.running_background_yields_to_interactive_and_resumes', evidence: 'production-behavior', sourceRef: 'workPriority.withPriority preemptBackground + requeue' }, async () => {
  resetPriorityForTests();
  const log: string[] = [];
  const bg = worker(log, 'summary', 6);
  const summary = withPriority('apple', 'background', bg.run);
  await tick(25);   // the summary is running (two steps in)
  const answer = withPriority('apple', 'interactive', async () => { log.push('answer'); await tick(5); return 'answer'; });
  assert.equal(await answer, 'answer');
  assert.equal(await summary, 'summary done', 'the summary still finishes');
  const yieldAt = log.findIndex(x => x.startsWith('summary:yield')), answerAt = log.indexOf('answer');
  assert.ok(yieldAt >= 0 && yieldAt < answerAt, `the running summary yielded before the answer ran: ${log.join(', ')}`);
  assert.equal(log.filter(x => x.startsWith('summary:step')).length, 6, 'every step ran exactly once: resumed, not restarted');
  assert.equal(bg.starts, 2, 'resumed once after the interaction');
  const st = priorityStats('apple');
  assert.equal(st.preemptions, 1); assert.ok(typeof st.yieldP95Ms === 'number' && st.yieldP95Ms <= 30, `yield measured and bounded by one step (${st.yieldP95Ms} ms)`);
});

await provesAsync({ ...C, id: 'v6866.g1e.owner_speaking_preempts_and_the_signal_reaches_the_worker', evidence: 'production-behavior', sourceRef: 'workPriority.noteOwnerActivity; background fn signal' }, async () => {
  resetPriorityForTests();
  let seen: AbortSignal | undefined, first: AbortSignal | undefined, released = false;
  const job = withPriority('apple', 'background', async (signal) => {
    seen = signal; first ??= signal;
    if (released) return 'ok';   // resumed after the interaction
    if (seen && !seen.aborted) await new Promise<void>(r => seen!.addEventListener('abort', () => r(), { once: true }));
    if (isPreempted(seen) && !released) { released = true; throw Object.assign(new Error('cancelled in LocAI Senses'), { name: 'AbortError' }); }
    return 'ok';
  });
  await tick(5);
  assert.equal(noteOwnerActivity(), 1, 'the owner spoke: one running background job asked to yield');
  assert.equal(ownerActive(), true);
  assert.equal(isPreempted(first), true, 'the worker call receives the preemption (it cancels the native call: the resource is released)');
  await tick(1);
  assert.equal(released, true);
  assert.equal(await job, 'ok', 'it resumed and finished');
  // The owner's own cancel is not a preemption: it rejects and is not resumed.
  const ac = new AbortController();
  const cancelled = withPriority('apple', 'background', async (signal) => { await new Promise((_, rej) => signal!.addEventListener('abort', () => rej(Object.assign(new Error('x'), { name: 'AbortError' })), { once: true })); }, { signal: ac.signal });
  await tick(5); ac.abort();
  await assert.rejects(cancelled);
});

await provesAsync({ ...C, id: 'v6866.g1e.finished_work_is_never_rerun_and_preemption_is_bounded', evidence: 'production-behavior', sourceRef: 'workPriority MAX_PREEMPTIONS; resolve wins over a late preempt' }, async () => {
  resetPriorityForTests();
  let runs = 0;
  // An atomic job that ignores its signal: the preemption cannot cut it; it resolves and is never re-run.
  const atomic = withPriority('embed', 'background', async () => { runs++; await tick(20); return 'batch'; });
  await tick(5); noteOwnerActivity();
  assert.equal(await atomic, 'batch'); assert.equal(runs, 1, 'a finished atomic step is kept, not redone');
  // Preempted again and again: after MAX_PREEMPTIONS it is left to finish, so background work always completes.
  resetPriorityForTests();
  let starts = 0;
  const stubborn = withPriority('apple', 'background', async (signal) => {
    starts++;
    await tick(5);
    if (signal?.aborted) throw Object.assign(new Error('yield'), { name: 'AbortError' });
    return 'finished';
  });
  for (let i = 0; i < MAX_PREEMPTIONS + 3; i++) { await tick(2); noteOwnerActivity(); }
  assert.equal(await stubborn, 'finished');
  assert.ok(starts <= MAX_PREEMPTIONS + 1, `bounded: ${starts} starts`);
});

await provesAsync({ ...C, id: 'v6866.g1e.background_loops_wait_at_their_safe_point', evidence: 'production-behavior', sourceRef: 'workPriority.yieldToOwner (Shelf index between files)' }, async () => {
  resetPriorityForTests();
  assert.equal(await yieldToOwner(), 0, 'nobody is interacting: the loop goes straight on');
  noteOwnerActivity();
  const t0 = Date.now();
  const waited = await yieldToOwner();
  assert.ok(waited >= OWNER_QUIET_MS - 150 && Date.now() - t0 < OWNER_QUIET_MS + 600, `the loop waited while the owner was active (${waited} ms), then carried on`);
  assert.equal(ownerYieldStats().samples, 1);
  // A cancel ends the wait at once.
  noteOwnerActivity();
  const ac = new AbortController(); setTimeout(() => ac.abort(), 20);
  assert.ok(await yieldToOwner(ac.signal) < 400);
});

finishEvidenceSuite();
