import { useCallback, useEffect, useState } from 'react';
import { Button, ButtonRow, Surface, SurfaceHead } from './ui';
import { SleepHistory } from './SleepHistory';
import { sleepLine, sleepPause, sleepRunNow, sleepStatus, type SleepStatus } from '../utils/tai/sleep/client';

const HELP = 'While the Mac is quiet (overnight, or after 30 minutes with no conversation) TIA tidies her memory: she merges repeats, lets an older memory give way to a newer one on the same subject, drops anything she picked up from a test run or from LocAI’s own reminders, and checks what she noticed against your own words. Every change is listed with its reason and can be undone. She stops the moment you start talking, and does nothing while Pause is on or “Idle work” is off.';

/** v6.8.8.2 Gate D: Health › Sleep. The line, Pause or Resume, and a test button that runs a pass now. */
export function SleepHealth() {
  const [s, setS] = useState<SleepStatus | null>(null), [err, setErr] = useState(''), [note, setNote] = useState('');
  const read = useCallback(async () => { try { setS(await sleepStatus()); setErr(''); } catch (e) { setErr((e as Error).message); } }, []);
  useEffect(() => { const t = setTimeout(() => void read(), 0); const i = setInterval(() => void read(), 30_000); return () => { clearTimeout(t); clearInterval(i); }; }, [read]);
  const pause = async (paused: boolean) => { try { setS(await sleepPause(paused)); } catch (e) { setErr((e as Error).message); } };
  const runNow = async () => {
    setNote('Running…');
    try { const r = await sleepRunNow(); setNote(r.ran ? (r.finished ? `Done: ${r.changes ?? 0} change${r.changes === 1 ? '' : 's'}.` : `Stopped: ${r.yielded ?? 'yielded'}; it carries on later.`) : `Not run: ${r.why ?? 'not allowed now'}.`); }
    catch (e) { setNote((e as Error).message); }
    void read();
  };
  return (
    <Surface data-ins-health-sleep data-sleep-state={s?.state ?? (err ? 'unknown' : 'reading')}>
      <SurfaceHead title="Sleep" help={HELP} />
      {err ? <p className="ins-fine" role="alert">{err}</p> : <p className="ins-fine" role="status" data-sleep-line>{sleepLine(s)}</p>}
      {note && <p className="ins-fine" data-sleep-note>{note}</p>}
      {s && (
        <ButtonRow>
          <Button size="sm" variant="quiet" onClick={() => void pause(!s.paused)} data-sleep-pause>{s.paused ? 'Resume' : 'Pause'}</Button>
          <Button size="sm" variant="quiet" onClick={() => void runNow()} disabled={s.state === 'running' || s.paused || !s.idleWork} data-sleep-run-now>Run sleep now</Button>
        </ButtonRow>
      )}
      <SleepHistory />
    </Surface>
  );
}
