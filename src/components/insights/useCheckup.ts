// v6.8.7.2 D5 — a check-up the owner starts: estimate first, progress only while a run he started is going, cancel.
// Never starts by itself. The launcher yields a run to a live voice session and says so in its state.
import { useCallback, useEffect, useRef, useState } from 'react';
import { seatedLocalModel } from '../../utils/tai/localModels';   // v6.8.8.9 s5 (0.4)
import { evalsCancel, evalsDismiss, evalsList, evalsProgress, evalsRun, evalsStatus, type EvalProgress, type EvalsList, type EvalsStatus } from '../../utils/tai/insights/client';

export const PROGRESS_EVERY_MS = 1500;
/** v6.8.8.9 s2 (G1): the on-device check-up's subjects (the launcher's own, for an older launcher that does not send them). */
export const ON_THIS_MAC_SUBJECTS = ['apple', 'router-apple'];
/** G1: its line, said before he presses it. Pure. */
export const onThisMacLine = (withQwen: boolean) => `Apple on this Mac and its routing decision${withQwen ? ', and Qwen' : ''}: 0 private-cloud calls, $0. Nothing leaves this Mac.`;
/** The brains she uses (the launcher's own default, for an older launcher that does not send it). */
export const CHECKUP_SUBJECTS = ['apple', 'router-apple', 'pcc'];
export const minutes = (ms: number | undefined) => (ms == null ? 'unknown time' : ms < 90_000 ? `about ${Math.max(1, Math.round(ms / 60_000))} minute${Math.round(ms / 60_000) > 1 ? 's' : ''}` : `about ${Math.round(ms / 60_000)} minutes`);

export function useCheckup(visible: boolean, onFinished?: () => void) {
  const [status, setStatus] = useState<EvalsStatus | null>(null);
  const [list, setList] = useState<EvalsList | null>(null);
  const [run, setRun] = useState<EvalProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  // v6.8.8.3 Gate A: a failed check-up stays (the launcher keeps it) until Ty dismisses it; Qwen is asked only when loaded or switched in.
  const [failed, setFailed] = useState<EvalProgress | null>(null);
  const [withQwen, setWithQwen] = useState<boolean | null>(null);
  const finished = useRef(onFinished); finished.current = onFinished;

  useEffect(() => {
    if (!visible) return;
    let live = true;
    Promise.all([evalsStatus(), evalsList()]).then(([s, l]) => { if (!live) return; setStatus(s); setList(l); if (s.running) setRun(s.running); else if (s.last) setRun(s.last); setFailed(s.failed ?? null); setWithQwen(q => q ?? l.qwenLoaded === true); })
      .catch(() => { if (live) setError("LocAI isn't answering, so a check-up can't start right now."); });
    return () => { live = false; };
  }, [visible]);

  const runId = run?.state === 'running' ? run.runId : null;
  useEffect(() => {
    if (!runId) return;
    const t = setInterval(() => {
      evalsProgress(runId).then(p => { setRun(p); if (p.state === 'failed') setFailed(p); if (p.state !== 'running') finished.current?.(); }).catch(() => undefined);
    }, PROGRESS_EVERY_MS);
    return () => clearInterval(t);
  }, [runId]);

  const start = useCallback(async (size: 'quick' | 'full', skillIds?: string[]) => {
    setError(null);
    const subjects = [...(list?.defaultSubjects ?? CHECKUP_SUBJECTS), ...(withQwen ? ['qwen'] : [])];
    try { setRun(await evalsRun({ size, skillIds, subjects, localModel: seatedLocalModel().key })); } catch (e) { setError(String((e as Error)?.message ?? e)); }
  }, [list, withQwen]);
  const dismissFailed = useCallback(async () => { const id = failed?.runId; setFailed(null); setError(null); if (id) await evalsDismiss(id).catch(() => undefined); }, [failed]);
  /** v6.8.8.2 Gate A: "Check-up · Private cloud": Apple's private cloud alone, quick size. */
  const startPrivateCloud = useCallback(async (o: { override?: boolean } = {}) => {
    setError(null);
    // v6.8.8.7 s3 (F3): "Run it anyway" sends his override; the launcher grants this run's calls once.
    try { setRun(await evalsRun({ size: 'quick', subjects: ['pcc'], ...(o.override ? { override: true } : {}) })); } catch (e) { setError(String((e as Error)?.message ?? e)); }
  }, []);
  /** v6.8.8.9 s2 (G1): "On this Mac only": Apple on this Mac and its routing, and Qwen when "Also check Qwen" is on; never the
   *  private cloud (0 private-cloud calls). */
  const startOnThisMac = useCallback(async () => {
    setError(null);
    const subjects = [...(list?.onThisMac?.subjects ?? ON_THIS_MAC_SUBJECTS), ...(withQwen ? ['qwen'] : [])];
    try { setRun(await evalsRun({ size: 'quick', subjects, localModel: seatedLocalModel().key })); } catch (e) { setError(String((e as Error)?.message ?? e)); }
  }, [list, withQwen]);
  /** v6.8.8.9 s5 (0.4): the other installed local model, on this Mac only, as its own run (one local model at a time). */
  const otherLocal = (list?.localModels ?? []).filter(m => m.key !== seatedLocalModel().key);
  const startLocalModel = useCallback(async (key: string) => {
    setError(null);
    try { setRun(await evalsRun({ size: 'quick', subjects: [...(list?.onThisMac?.subjects ?? ON_THIS_MAC_SUBJECTS), 'qwen'], localModel: key })); } catch (e) { setError(String((e as Error)?.message ?? e)); }
  }, [list]);
  const onThisMac = list?.onThisMac ? { estimate: minutes(withQwen ? list.onThisMac.withQwenMs : list.onThisMac.estimateMs), line: onThisMacLine(withQwen === true) } : null;
  const cancel = useCallback(async () => { if (runId) { await evalsCancel(runId).catch(() => undefined); const p = await evalsProgress(runId).catch(() => null); if (p) setRun(p); } }, [runId]);

  const estimate = (size: 'quick' | 'full') => minutes(list?.estimates?.[size]);
  const stateLine = !run ? null
    : run.state === 'running' ? `${run.preparing || status?.firstRun ? 'Getting ready (first time only)…' : `Checking… ${run.done} of ${run.total ?? run.steps?.reduce((n, s) => n + s.samples, 0) ?? '?'} questions`}${run.pccPlanLine ? ` ${run.pccPlanLine}` : ''}`
    : run.state === 'done' ? 'Check-up finished.'
    : run.state === 'cancelled' ? 'Check-up stopped. Nothing more was run.'
    : run.state === 'yielded' ? 'Check-up paused for your voice conversation. Start it again when you are done.'
    : `Check-up finished with errors: ${run.reason ?? 'unknown reason'}.`;
  const privateCloud = list?.privateCloud ?? null;
  return { otherLocal, startLocalModel, otherLocalEstimate: minutes(list?.onThisMac?.withQwenMs), status, list, run, error, failed, dismissFailed, withQwen: withQwen === true, setWithQwen, qwenLoaded: list?.qwenLoaded === true, start, startPrivateCloud, privateCloud, startOnThisMac, onThisMac, cancel, estimate, stateLine, running: run?.state === 'running' };
}
