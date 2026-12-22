// ── useCheckRun.ts (v6.8.8.9 session 9, Gates K1 and K2; v6.8.8.11 session 5) — the Check-up page's view of the one run ──
// The run itself is LocAI's, not this page's (utils/tai/insights/checkRunStore.ts): leaving Check-up, or closing it, never ends
// it, and coming back shows where it is. This hook adds what only the page knows: the brains it can offer now, what the picked run
// will cost, and the private cloud's account for it before he presses Start.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ALL, allOf, checkBrains, pickFor, runLine } from '../../utils/tai/insights/checkPlan';
import { checkRunner, createCheckRunner, progressLineOf, type CheckRunDeps } from '../../utils/tai/insights/checkRunStore';
import { replayCalls, replayPlan, REPLAY_PAID_INPUT_CHARS, REPLAY_PAID_OUTPUT_TOKENS, type ReplaySeat } from '../../utils/tai/telemetry/replay';
import { planPccCalls, type PccPlan } from '../../utils/tai/brains/pccAccount';
import { PCC_ID, type BrainEntry } from '../../utils/tai/brains/brainList';
import { paidModelOf } from '../../utils/tai/brains/paidChoice';
import { priceFor } from '../../utils/pricing';
import { estimateTextRequestUsd } from '../../utils/inferenceBroker';
export { CHECK_LOST_AFTER, CHECK_LOST_LINE, CHECK_PROGRESS_EVERY_MS, progressReader, type BrainRun, type CheckRunDeps } from '../../utils/tai/insights/checkRunStore';

const PCC_SEAT: ReplaySeat = { brain: 'pcc', name: "Apple's private cloud", model: null, usdEach: null };
/** The paid brain's dollars for one replay, from its price record (replay.ts replaySeat's estimate). Pure over the record. */
export function replayPaidUsd(brains: readonly BrainEntry[]): number | null {
  const p = brains.find(b => b.kind === 'paid' && b.key), m = p ? paidModelOf(p.key) : undefined;
  const rate = m ? priceFor(m.provider, m.id).rate : null;
  if (!rate) return null;
  const each = estimateTextRequestUsd({ inputChars: REPLAY_PAID_INPUT_CHARS, maxOutputTokens: REPLAY_PAID_OUTPUT_TOKENS, rate });
  return each == null ? null : each * replayCalls('as-is', { brain: 'paid' });
}

/** `deps` (tests): a runner of its own with these stand-ins, instead of LocAI's one. */
export function useCheckRun(visible: boolean, brains: readonly BrainEntry[], onFinished?: () => void, deps?: CheckRunDeps) {
  const [runner] = useState(() => (deps ? createCheckRunner(deps) : checkRunner));
  if (deps) runner.setDeps(deps);
  const s = useSyncExternalStore(runner.subscribe, runner.get, runner.get), { check, list, running } = s;
  useEffect(() => { if (visible) void runner.refresh(); }, [visible, runner]);
  // His numbers are read again when a run ends, whether it ended here or while he was elsewhere (the page reads them as it opens).
  const finished = useRef(onFinished), seen = useRef(s.ended); finished.current = onFinished;
  useEffect(() => { if (s.ended !== seen.current) { seen.current = s.ended; finished.current?.(); } }, [s.ended]);

  const options = useMemo(() => checkBrains(check, { list, brains, replayPccCalls: replayCalls('as-is', { brain: 'pcc' }), replayPaidUsd: replayPaidUsd(brains) }), [check, list, brains]);
  const pick = pickFor(s.picked, options);
  const chosen = useMemo(() => (pick === ALL ? options : options.filter(b => b.id === pick)), [pick, options]);
  const withPcc = chosen.some(b => b.id === PCC_ID);
  // The private cloud's account for the run, said before he presses Start (A4): the check-up's from the launcher's list, the replay's asked.
  const [replayPccPlan, setReplayPccPlan] = useState<PccPlan | null>(null), planner = useRef(deps?.plan); planner.current = deps?.plan;
  useEffect(() => {
    if (check !== 'replay' || !withPcc || running) return;
    let live = true; setReplayPccPlan(null);
    void replayPlan('as-is', planner.current ?? planPccCalls, PCC_SEAT).then(p => { if (live) setReplayPccPlan(p); });
    return () => { live = false; };
  }, [check, withPcc, running]);
  const pccPlan: PccPlan | null = !withPcc ? null : check === 'replay' ? replayPccPlan : (list?.privateCloud?.plan ? { why: null, ...list.privateCloud.plan } : null);
  const start = useCallback(() => runner.start(chosen, pccPlan), [runner, chosen, pccPlan]);
  const runAnyway = useCallback(() => runner.runAnyway(chosen, pccPlan), [runner, chosen, pccPlan]);
  return { status: s.status, list, error: s.error, check, setCheck: runner.setCheck, spoken: s.spoken, setSpoken: runner.setSpoken, picked: pick, setPicked: runner.setPicked, options, all: allOf(options), line: runLine(check, pick, options), start, stop: runner.stop, running, now: s.now,
    progressLine: progressLineOf(s.now, s.status?.firstRun), runs: s.runs, lastCheckup: s.runs.find(r => r.checkup)?.checkup ?? s.watched ?? s.status?.last ?? null, failed: s.failed, dismissFailed: runner.dismissFailed, /** the Lab's Workbench is trying another arrangement: one run at a time */ trialRuns: s.trial.running, pccPlan, runAnyway, overrideLine: s.overrideLine };
}
export type CheckRun = ReturnType<typeof useCheckRun>;
