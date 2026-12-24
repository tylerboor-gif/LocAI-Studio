// ── PlanDecisionCheck.tsx (v6.8.8.12 session 2A, B2) — "Decision check" on a plan waiting for Go, and its switch ──
// On the plan's own card (HubSayIt PlanReply), above the Board, and the same switch under "How should it run?" on a new job. The
// switch is one preference on this Mac, off until Ty turns it on. Go never waits for the check.
import { useEffect, useSyncExternalStore } from 'react';
import { Button, Select, Toggle } from './ui';
import { DecisionCheckRows } from './DecisionCheckRows';
import { chooseJudge, chosenJudge, decisionCheckReady, judgesConnected, subscribeJudge, type JudgeId } from '../utils/decisionCheck';
import { checkPlan, planCheckKey, planCheckOn, planCheckRunning, planDecisionOf, setPlanCheckOn, subscribePlanCheck } from '../utils/hubPlanDecision';
import type { HubJob } from '../utils/hub';

export const usePlanCheckOn = (): boolean => useSyncExternalStore(subscribePlanCheck, planCheckOn, planCheckOn);
export const useJudge = (): JudgeId => useSyncExternalStore(subscribeJudge, chosenJudge, chosenJudge);
/** v6.8.8.12 s2B (0.2): which cloud judge a Decision check asks. Only a choice while both keys are connected; else nothing. */
export function JudgeSelect({ disabled = false }: { disabled?: boolean }) {
  const judge = useJudge(), can = judgesConnected();
  if (can.length < 2) return null;
  return <Select<JudgeId> label="Who judges" width="sm" className="dchk-judge" portal disabled={disabled} value={judge} options={can.map(j => ({ value: j.id, label: j.judge.candidate.label }))} onChange={chooseJudge} data-decision-judge={judge} />;
}
export function PlanCheckSwitch() {
  useJudge();
  const on = usePlanCheckOn(), ready = decisionCheckReady();
  return (
    <div className="dchk-switch" data-plan-check-switch={on ? 'on' : 'off'}>
      <div className="dchk-switch-line"><Toggle label="Decision check" showLabel checked={on} disabled={!on && !ready.ready} onChange={setPlanCheckOn} /><JudgeSelect /></div>
      <p className="ui-note">{ready.ready ? `Before you press Go, ${ready.label} reads the plan and flags a task its seat cannot do, work you did not ask for, and lines nobody took. It is sent the plan’s words, no file contents. Under a tenth of a cent for most plans.` : ready.reason}</p>
    </div>
  );
}
/** Runs the check once for the plan as it is, while the switch is on and the plan waits for Go. Mounted with the open job. */
export function usePlanCheck(job: HubJob | null, waiting: boolean, onSpend?: (usd: number, provider: string) => void): void {
  const on = usePlanCheckOn(), due = on && waiting && !!job && !planDecisionOf(job) && decisionCheckReady().ready, key = due ? planCheckKey(job!) : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once per plan (its key); the spend sink is the same one each time
  useEffect(() => { if (due && job) void checkPlan(job.id, { onSpend }); }, [due, key, job?.id]);
}
export function PlanDecisionCheck({ job, onSpend }: { job: HubJob; onSpend?: (usd: number, provider: string) => void }) {
  const running = useSyncExternalStore(subscribePlanCheck, () => planCheckRunning(job.id), () => false), on = usePlanCheckOn(), result = planDecisionOf(job);
  return (
    <section className="dchk-plan" aria-label="Decision check" data-plan-decision-check>
      <PlanCheckSwitch />
      {running ? <p className="ui-note" role="status" data-plan-check-running>Reading the plan…</p> : result && <>
        <DecisionCheckRows result={result} />
        {on && <Button size="sm" variant="quiet" data-plan-check-again onClick={() => void checkPlan(job.id, { again: true, onSpend })}>Check again</Button>}
      </>}
    </section>
  );
}
