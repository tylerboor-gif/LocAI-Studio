// ── FeelsFast.tsx (v6.8.7.4 D0) — Health's "Feels fast" card ──
// How long Ty waits for a sound after he stops speaking (by who answered: median and worst tenth), and the share of
// replies he never heard, against the targets. Read once each time Health is opened; numbers only, from the turn records
// on this Mac. Built from the shared blocks.
import { useEffect, useRef, useState } from 'react';
import { Button, ButtonRow, Disclosure, Readout, ReadoutGrid, Surface, SurfaceHead } from '../ui';
import { runSpeedScript, SPEED_SCRIPT, type SpeedScriptProgress } from '../../utils/tai/telemetry/speedScript';
import { feelsFast, type FeelsFast, type FeelsFastStat } from '../../utils/tai/telemetry/client';
import { SPEED_TARGETS, UNHEARD_WORDS, WAIT_WORDS } from '../../utils/tai/insights/targets';
import { Gap } from './parts';

const secs = (ms: number | null) => (ms == null ? '—' : (ms / 1000).toFixed(ms < 9950 ? 1 : 0));
const WHO: Array<[string, string]> = [['all', 'Every reply'], ['apple', 'Apple answered'], ['qwen', 'Qwen answered'], ['apple-then-qwen', 'Apple, then Qwen'], ['cloud', 'A cloud model answered']];
const provisional = SPEED_TARGETS.provisional ? ' (provisional)' : '';
const toneFor = (value: number | null, target: number): 'ok' | 'warn' | 'bad' | undefined => (value == null ? undefined : value <= target ? 'ok' : value <= target * 2 ? 'warn' : 'bad');

/** The card's words for one row, also used as its accessible summary. */
export function soundLine(label: string, s: FeelsFastStat): string {
  return s.n ? `${label}: ${secs(s.medianMs)} s typical, ${secs(s.worstTenthMs)} s in the worst tenth, over ${s.n} repl${s.n === 1 ? 'y' : 'ies'}.` : `${label}: no replies with a sound yet.`;
}
export function unheardLine(f: FeelsFast): string {
  if (!f.turns) return 'No replies in this period.';
  const why = Object.entries(f.unheard.reasons).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${UNHEARD_WORDS[k] ?? k}`).join(', ');
  return `${f.unheard.n} of ${f.turns} replies were never heard${why ? `: ${why}` : ''}.`;
}

export function FeelsFastCard({ visible = true, days = 7 }: { visible?: boolean; days?: number }) {
  const [reads, setReads] = useState(0);
  const [data, setData] = useState<FeelsFast | null>(null), [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    let live = true;
    feelsFast(days).then(f => { if (live) { setData(f); setError(null); } }).catch(e => { if (live) setError(String((e as Error)?.message ?? e)); });
    return () => { live = false; };
  }, [visible, days, reads]);
  const [run, setRun] = useState<SpeedScriptProgress | null>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const start = () => {
    const ac = new AbortController(); stop.current = ac;
    void runSpeedScript({ signal: ac.signal, onProgress: setRun }).then(() => setReads(n => n + 1));
  };
  const running = run?.state === 'running';
  const check = (
    <div className="ins-feels-check" data-ins-speed-check={run?.state ?? 'idle'}>
      <ButtonRow>
        {running ? <Button variant="secondary" onClick={() => stop.current?.abort()} data-ins-speed-check-stop>Stop the speed check</Button>
          : <Button variant="secondary" onClick={start} data-ins-speed-check-start>Run the speed check</Button>}
      </ButtonRow>
      <p className="ins-fine" role="status">{!run ? `TAI answers ${SPEED_SCRIPT.length} short fixed questions out loud, one after another (about five minutes). The times land here.`
        : running ? `Question ${Math.min(run.done + 1, run.total)} of ${run.total}…`
        : run.state === 'finished' ? `Done: ${run.done} of ${run.total} questions answered.`
        : run.state === 'stopped' ? `Stopped after ${run.done} of ${run.total} questions.` : `Stopped after ${run.done} of ${run.total}: ${run.reason ?? 'TAI could not answer.'}`}</p>
    </div>
  );
  const head = <SurfaceHead title="Feels fast" help={`From the moment you stop speaking to TAI’s first sound, over the last ${days} days`} />;
  if (error) return <Surface data-ins-feels-fast>{head}<Gap>Couldn’t read the turn records: {error}</Gap>{check}</Surface>;
  if (!data) return <Surface data-ins-feels-fast>{head}<Gap>Reading your turns…</Gap>{check}</Surface>;
  const rows = WHO.filter(([k]) => k === 'all' || (data.toSound[k]?.n ?? 0) > 0);
  const share = data.unheard.share, waits = Object.entries(data.waits).sort((a, b) => (b[1].worstTenthMs ?? 0) - (a[1].worstTenthMs ?? 0));
  return (
    <Surface data-ins-feels-fast>
      {head}
      {!data.turns ? <Gap>No replies in this period yet. This fills in as you talk to TAI.</Gap> : (
        <>
          <ReadoutGrid>
            {rows.map(([k, label]) => {
              const s = data.toSound[k] ?? { n: 0, medianMs: null, worstTenthMs: null };
              return <Readout key={k} data-ins-feels-who={k} label={label} value={secs(s.medianMs)} unit="s" tone={k === 'all' ? toneFor(s.medianMs, SPEED_TARGETS.firstSoundMedianMs) : undefined}
                hint={s.n ? `Worst tenth ${secs(s.worstTenthMs)} s · ${s.n} repl${s.n === 1 ? 'y' : 'ies'}` : 'No replies with a sound yet'} />;
            })}
            <Readout data-ins-feels-unheard label="Replies never heard" value={share == null ? '—' : Math.round(share * 100)} unit="%" tone={toneFor(share, SPEED_TARGETS.unheardShare)}
              hint={`${data.unheard.n} of ${data.turns} · target under ${Math.round(SPEED_TARGETS.unheardShare * 100)}%${provisional}`} />
          </ReadoutGrid>
          <p className="ins-fine" data-ins-feels-target>Target: a first sound within {secs(SPEED_TARGETS.firstSoundMedianMs)} s on a typical turn{provisional}.</p>
          <p className="ins-fine" data-ins-feels-unheard-why>{unheardLine(data)}</p>
          <Disclosure title="Where the time goes" hint="Each thing a turn waited for" lazy data-ins-feels-waits>
            {waits.length ? (
              <ul className="ins-feels-waits">
                {waits.map(([name, s]) => <li key={name} data-ins-feels-wait={name}>{WAIT_WORDS[name] ?? name}: {secs(s.medianMs)} s typical, {secs(s.worstTenthMs)} s worst tenth ({s.n} turn{s.n === 1 ? '' : 's'})</li>)}
              </ul>
            ) : <Gap>No waits recorded yet. They are recorded from this version on.</Gap>}
            {data.qwen.turnsReported > 0 && <p className="ins-fine" data-ins-feels-qwen>Qwen read its prompt in {secs(data.qwen.promptRead.medianMs)} s typically; {data.qwen.turnsWithCache} of {data.qwen.turnsReported} turns reused part of an earlier prompt.</p>}
          </Disclosure>
        </>
      )}
      {check}
    </Surface>
  );
}
