import { useCallback, useEffect, useState } from 'react';
import { Button, ButtonRow, Surface, SurfaceHead } from './ui';
import { SleepHistory, heavyWords, durationWords } from './SleepHistory';
import { TaiKeptChanges } from './TaiKeptChanges';   // v6.8.8.9 s9 (C4): "What she changed" moved here from Today
import { changesMade, sleepHistory, sleepCapLine, studentLine, sleepLine, sleepNight, sleepPause, sleepRunNow, sleepStatus, type SleepStatus } from '../utils/tai/sleep/client';
import { nightWords } from '../../scripts/tai-store/nightReport.mjs';
import type { NightReport } from '../../scripts/tai-store/nightReport.mjs';

const HELP = 'While the Mac is quiet (overnight, or after 30 minutes with no conversation) TIA tidies her memory: she merges repeats, lets an older memory give way to a newer one on the same subject, drops anything she picked up from a test run or from LocAI’s own reminders, and checks what she noticed against your own words. Every change is listed with its reason and can be undone. She stops the moment you start talking, and does nothing while Pause is on or “Idle work” is off.';

/** v6.8.8.2 Gate D: Health › Sleep. The line, Pause or Resume, and a test button that runs a pass now.
 *  v6.8.8.9 s9 (C4): "What she changed" (TaiKeptChanges) sits here, after the passes; the list shows today's passes and
 *  folds each earlier day into one line (SleepHistory). `now` and `kept` are for tests. */
export function SleepHealth({ now, kept }: { now?: () => number; kept?: Parameters<typeof TaiKeptChanges>[0] } = {}) {
  const [s, setS] = useState<SleepStatus | null>(null), [err, setErr] = useState(''), [note, setNote] = useState(''), [ran, setRan] = useState(0);   // 0.6: the list re-reads when a run ends
  const read = useCallback(async () => { try { setS(await sleepStatus()); setErr(''); } catch (e) { setErr((e as Error).message); } }, []);
  useEffect(() => { const t = setTimeout(() => void read(), 0); const i = setInterval(() => void read(), 30_000); return () => { clearTimeout(t); clearInterval(i); }; }, [read]);
  const pause = async (paused: boolean) => { try { setS(await sleepPause(paused)); } catch (e) { setErr((e as Error).message); } };
  const runNow = async () => {
    setNote('Running…');
    try { const r = await sleepRunNow(); const n = changesMade(r.changes); setNote(r.ran ? (r.finished ? `Done: ${n} change${n === 1 ? '' : 's'}.` : `Stopped: ${r.yielded ?? 'yielded'}; it carries on later.`) : `Not run: ${r.why ?? 'not allowed now'}.`); }
    catch (e) { setNote((e as Error).message); }
    setRan(n => n + 1); void read();
  };
  /* v6.8.8.6 session 4B: the heavier step on request, as `node scripts/sleep-heavy.mjs` asks for it (POST run-now
     { heavy: true }: the night's caps, never during a conversation). When the pass ends, what it did, in words. */
  const runHeavy = async () => {
    setNote('Running the heavier step… It stops if you start talking.');
    try {
      const r = await sleepRunNow({ heavy: true });
      if (!r.ran) setNote(`Not run: ${r.why ?? 'not allowed now'}.`);
      else {
        const pass = r.passId ? (await sleepHistory(1).catch(() => ({ passes: [] as Awaited<ReturnType<typeof sleepHistory>>['passes'] }))).passes.find(p => p.passId === r.passId) : undefined;
        const n = changesMade(r.changes), calls = r.pccCalls ?? 0;
        setNote([`${r.finished ? 'Done' : `Stopped (${r.yielded ?? 'yielded'}); it carries on later`}: ${durationWords(r.tookMs ?? null)}, ${calls} private-cloud call${calls === 1 ? '' : 's'}, ${n} change${n === 1 ? '' : 's'}.`, heavyWords(pass?.heavy ?? null) ?? 'The heavier step did not run.'].join(' '));
      }
    } catch (e) { setNote((e as Error).message); }
    setRan(n => n + 1); void read();
  };
  return (<>
    <Surface data-ins-health-sleep data-sleep-state={s?.state ?? (err ? 'unknown' : 'reading')}>
      <SurfaceHead title="Sleep" help={HELP} />
      {err ? <p className="ins-fine" role="alert">{err}</p> : <p className="ins-fine" role="status" data-sleep-line>{sleepLine(s)}</p>}
      {note && <p className="ins-fine" data-sleep-note>{note}</p>}
      {s && sleepCapLine(s.cap) && <p className="ins-fine" data-sleep-cap>{sleepCapLine(s.cap)}</p>}{/* v6.8.8.8 s8 (Gate M) */}
      {s?.students?.map(x => <p key={`${x.student}:${x.key ?? ''}`} className="ins-fine" data-tai-sleep-student={x.student}>{studentLine(x)}</p>)}{/* v6.8.8.9 s8 (T8) */}
      {s && (
        <ButtonRow>
          <Button size="sm" variant="quiet" onClick={() => void pause(!s.paused)} data-sleep-pause>{s.paused ? 'Resume' : 'Pause'}</Button>
          <Button size="sm" variant="quiet" onClick={() => void runNow()} disabled={s.state === 'running' || s.paused || !s.idleWork} data-sleep-run-now>Run sleep now</Button>
          <Button size="sm" variant="quiet" onClick={() => void runHeavy()} disabled={s.state === 'running' || s.paused || !s.idleWork} data-sleep-run-heavy>Run the heavier step now</Button>
        </ButtonRow>
      )}
      <SleepNight />
      <SleepHistory refresh={ran} {...(now ? { now } : {})} />
    </Surface>
    {/* beside the pane, not inside it (no card in a card) */}
    <TaiKeptChanges {...(kept ?? {})} />
  </>);
}

/** v6.8.8.6 session 4 (Gate M): the last 24 hours in words (scripts/tai-store/nightReport.mjs nightWords), from the same
 *  counts the night-1 probe reads. Nothing when an older launcher does not serve them. */
function SleepNight() {
  const [r, setR] = useState<NightReport | null | undefined>(undefined);
  useEffect(() => { let on = true; const t = setTimeout(() => { sleepNight().then(x => { if (on) setR(x); }, () => { if (on) setR(null); }); }, 0); return () => { on = false; clearTimeout(t); }; }, []);
  if (r === undefined || r === null) return null;
  return <div className="sleep-night" data-sleep-night={r.totals.passes}>
    <h4 className="ins-sub">The last 24 hours</h4>
    {nightWords(r).map((l, i) => <p key={i} className="ins-fine">{l}</p>)}
  </div>;
}
