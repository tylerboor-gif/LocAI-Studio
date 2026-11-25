// v6.8.7.2 D5 — a check-up the owner starts: estimate first, progress only while a run he started is going, cancel.
// Never starts by itself. The launcher yields a run to a live voice session and says so in its state.
import { useCallback, useEffect, useRef, useState } from 'react';
import { evalsCancel, evalsList, evalsProgress, evalsRun, evalsStatus, type EvalProgress, type EvalsList, type EvalsStatus } from '../../utils/tai/insights/client';

export const PROGRESS_EVERY_MS = 1500;
export const minutes = (ms: number | undefined) => (ms == null ? 'unknown time' : ms < 90_000 ? `about ${Math.max(1, Math.round(ms / 60_000))} minute${Math.round(ms / 60_000) > 1 ? 's' : ''}` : `about ${Math.round(ms / 60_000)} minutes`);

export function useCheckup(visible: boolean, onFinished?: () => void) {
  const [status, setStatus] = useState<EvalsStatus | null>(null);
  const [list, setList] = useState<EvalsList | null>(null);
  const [run, setRun] = useState<EvalProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const finished = useRef(onFinished); finished.current = onFinished;

  useEffect(() => {
    if (!visible) return;
    let live = true;
    Promise.all([evalsStatus(), evalsList()]).then(([s, l]) => { if (!live) return; setStatus(s); setList(l); if (s.running) setRun(s.running); })
      .catch(() => { if (live) setError("LocAI isn't answering, so a check-up can't start right now."); });
    return () => { live = false; };
  }, [visible]);

  const runId = run?.state === 'running' ? run.runId : null;
  useEffect(() => {
    if (!runId) return;
    const t = setInterval(() => {
      evalsProgress(runId).then(p => { setRun(p); if (p.state !== 'running') finished.current?.(); }).catch(() => undefined);
    }, PROGRESS_EVERY_MS);
    return () => clearInterval(t);
  }, [runId]);

  const start = useCallback(async (size: 'quick' | 'full', skillIds?: string[]) => {
    setError(null);
    try { setRun(await evalsRun({ size, skillIds, subjects: ['apple', 'qwen'] })); } catch (e) { setError(String((e as Error)?.message ?? e)); }
  }, []);
  /** v6.8.8.2 Gate A: "Check-up · Private cloud": Apple's private cloud alone, quick size, never part of the default run. */
  const startPrivateCloud = useCallback(async () => {
    setError(null);
    try { setRun(await evalsRun({ size: 'quick', subjects: ['pcc'] })); } catch (e) { setError(String((e as Error)?.message ?? e)); }
  }, []);
  const cancel = useCallback(async () => { if (runId) { await evalsCancel(runId).catch(() => undefined); const p = await evalsProgress(runId).catch(() => null); if (p) setRun(p); } }, [runId]);

  const estimate = (size: 'quick' | 'full') => minutes(list?.estimates?.[size]);
  const stateLine = !run ? null
    : run.state === 'running' ? (run.preparing || status?.firstRun ? 'Getting ready (first time only)…' : `Checking… ${run.done} of ${run.total ?? run.steps?.reduce((n, s) => n + s.samples, 0) ?? '?'} questions`)
    : run.state === 'done' ? 'Check-up finished.'
    : run.state === 'cancelled' ? 'Check-up stopped. Nothing more was run.'
    : run.state === 'yielded' ? 'Check-up paused for your voice conversation. Start it again when you are done.'
    : `Check-up didn't finish: ${run.reason ?? 'unknown reason'}.`;
  const privateCloud = list?.privateCloud ?? null;
  return { status, list, run, error, start, startPrivateCloud, privateCloud, cancel, estimate, stateLine, running: run?.state === 'running' };
}
