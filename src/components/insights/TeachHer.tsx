// ── insights/TeachHer.tsx (v6.8.8.8 session 8, Gate M2, N1) — "Teach her", in the row with the check-ups ──
// Its line says, before he presses: how many cases (at most ten), which paid model answers them (the one on the "Apple +
// Paid Cloud" card), the estimated dollars from that model's price record, and that the lesson is used at her next sleep
// pass. Stop ends it. The page makes the paid calls while LocAI is open (teacher/lesson.ts).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button, ButtonRow } from '../ui';
import { lessonCases, lessonLine, lessonUsd, runLesson, type LessonCase, type LessonProgress } from '../../utils/tai/teacher/lesson';
import { paidChoice, paidChoiceRevision, paidModelOf, subscribePaidChoice } from '../../utils/tai/brains/paidChoice';

export function TeachHer({ disabled = false, load = lessonCases, run = runLesson }: { disabled?: boolean; load?: typeof lessonCases; run?: typeof runLesson }) {
  useSyncExternalStore(subscribePaidChoice, paidChoiceRevision);
  const model = paidModelOf(paidChoice()?.model) ?? null;
  const [cases, setCases] = useState<LessonCase[] | null>(null), [progress, setProgress] = useState<LessonProgress | null>(null), [running, setRunning] = useState(false), [note, setNote] = useState('');
  const stop = useRef<AbortController | null>(null);
  const read = useCallback(async () => { try { setCases(await load()); } catch { setCases([]); } }, [load]);
  useEffect(() => { void read(); }, [read]);
  const usd = model && cases ? lessonUsd(model, cases.length) : null;
  const line = cases === null ? 'Reading what she could learn…' : lessonLine({ cases: cases.length, model: model?.label ?? null, usd });
  const start = async () => {
    if (!cases?.length) return;
    const ctl = new AbortController(); stop.current = ctl; setRunning(true); setNote(''); setProgress({ done: 0, total: cases.length, kept: 0, failed: 0 });
    const p = await run(cases, { signal: ctl.signal, onProgress: setProgress });
    setRunning(false); stop.current = null;
    setNote(ctl.signal.aborted ? `Stopped. ${p.kept} kept for her next sleep pass.` : `Done: ${p.kept} of ${p.total} kept for her next sleep pass${p.failed ? `; ${p.failed} could not be asked` : ''}.`);
    await read();
  };
  return <div className="sk-check-row" data-sk-check-row="teach" data-sk-teach>
    <ButtonRow>
      <Button variant="secondary" disabled={disabled || running || !model || !cases?.length} onClick={() => void start()} data-sk-teach-start>Teach her</Button>
      {running && <Button variant="quiet" onClick={() => stop.current?.abort()} data-sk-teach-stop>Stop</Button>}
    </ButtonRow>
    <p className="ins-fine" role="status" data-sk-teach-line>{running && progress ? `Asking ${model?.label ?? 'the paid model'}: ${progress.done} of ${progress.total}.` : note || line}</p>
  </div>;
}
