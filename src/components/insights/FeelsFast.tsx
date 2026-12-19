// ── FeelsFast.tsx (v6.8.7.4 D0, targets D1) — Health's "Feels fast" card ──
// How long Ty waits for a sound after he stops speaking (by who answered: median and worst tenth), and each measure Ty
// and the planner set a target for, against that target in plain words (insights/targets.ts). Read once each time
// Health is opened; numbers only, from the turn records on this Mac. Built from the shared blocks.
import { useEffect, useRef, useState } from 'react';
import { Button, ButtonRow, DetailPill, Readout, ReadoutGrid, Surface, SurfaceHead } from '../ui';
import { runSpeedScript, speedScriptPart, PART_ESTIMATE, type SpeedScriptPart, type SpeedScriptProgress } from '../../utils/tai/telemetry/speedScript';
import { feelsFast, type FeelsFast, type FeelsFastStat } from '../../utils/tai/telemetry/client';
import { SPEED_TARGETS, TARGET_ROWS, UNHEARD_WORDS, WAIT_WORDS, type TargetRow } from '../../utils/tai/insights/targets';
import { Gap } from './parts';

const secs = (ms: number | null) => (ms == null ? '—' : (ms / 1000).toFixed(ms < 9950 ? 1 : 0));
/* v6.8.8.9 s9 (Gate B3): the launcher counts the deep seat's replies as `qwen` whoever sat in it (Gemma, the private cloud, a
   paid brain), so its row says the deep brain, never "Qwen". */
const WHO: Array<[string, string]> = [['all', 'Every reply'], ['apple', 'Apple answered'], ['qwen', 'The deep brain answered'], ['apple-then-qwen', 'Apple, then the deep brain'], ['cloud', 'A cloud model answered']];

/** One target's line on the card: the measured value, whether it met its target (null: not measured yet) and its words. */
export interface TargetView { key: TargetRow['key']; label: string; value: string; unit: string; met: boolean | null; hint: string }
export function targetViews(f: FeelsFast): TargetView[] {
  const m = f.targets?.measures;
  return TARGET_ROWS.map(row => {
    const base = { key: row.key, label: row.label };
    const say = (met: boolean | null, n: number, what: string) => (met == null ? `Not measured yet · target ${row.target}` : `Target ${row.target} · ${met ? 'met' : 'missed'} · ${n} ${what}`);
    if (row.key === 'unheard') {
      const u = f.unheard, met = u.share == null ? null : u.share < SPEED_TARGETS.unheardShare;
      return { ...base, value: u.share == null ? '—' : String(Math.round(u.share * 100)), unit: '%', met, hint: say(met, u.of ?? f.turns, `repl${(u.of ?? f.turns) === 1 ? 'y' : 'ies'}`) };
    }
    if (row.key === 'lightRoutingWaits') {
      const w = m?.lightRoutingWaits, met = w?.n ? w.waited <= SPEED_TARGETS.lightRoutingWaits : null;
      return { ...base, value: w?.n ? String(w.waited) : '—', unit: '', met, hint: say(met, w?.n ?? 0, `quick question${w?.n === 1 ? '' : 's'}`) };
    }
    const st = m?.[row.key] as FeelsFastStat | undefined, target = {
      lightFirstSound: SPEED_TARGETS.lightFirstSoundMs, thinkingAck: SPEED_TARGETS.thinkingAckMs, thinkingAnswer: SPEED_TARGETS.thinkingAnswerMs, followUpFirstSound: SPEED_TARGETS.followUpFirstSoundMs,
      qwenPromptRead: SPEED_TARGETS.qwenPromptReadMs, finishComplete: SPEED_TARGETS.finishCompleteMs, deskAck: SPEED_TARGETS.deskAckMs, deskAnswer: SPEED_TARGETS.deskAnswerMs,
    }[row.key];
    const met = !st?.n || st.medianMs == null ? null : row.key === 'finishComplete' ? st.medianMs < target : st.medianMs <= target;
    return { ...base, value: secs(st?.n ? st.medianMs : null), unit: 's', met, hint: say(met, st?.n ?? 0, `turn${st?.n === 1 ? '' : 's'}`) };
  });
}

/** The card's words for one row, also used as its accessible summary. */
export function soundLine(label: string, s: FeelsFastStat): string {
  return s.n ? `${label}: ${secs(s.medianMs)} s typical, ${secs(s.worstTenthMs)} s in the worst tenth, over ${s.n} repl${s.n === 1 ? 'y' : 'ies'}.` : `${label}: no replies with a sound yet.`;
}
export function unheardLine(f: FeelsFast): string {
  if (!f.turns) return 'No replies in this period.';
  const why = Object.entries(f.unheard.reasons).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${UNHEARD_WORDS[k] ?? k}`).join(', ');
  return `${f.unheard.n} of ${f.unheard.of ?? f.turns} replies were never heard${why ? `: ${why}` : ''}.`;
}
/** Replies replaced before TIA said anything: nothing was lost, so they are counted apart from "never heard". */
export function silentlyReplacedLine(f: FeelsFast): string | null {
  const r = f.unheard.replaced, n = r?.count ?? f.unheard.replacedBeforeSound ?? 0;
  if (!n) return null;
  if (!r) return `${n} more ${n === 1 ? 'was' : 'were'} replaced by a newer question before TIA said anything, so nothing was lost; they are not counted above.`;
  const cost = r.costMedianMs == null ? '' : `, costing ${secs(r.costMedianMs)} s${n === 1 ? '' : ' each (median)'}`;
  const flag = r.delayedOver1s > 0 ? ` ${r.delayedOver1s === n ? (n === 1 ? 'It' : 'All of them') : `${r.delayedOver1s} of them`} delayed your answer by more than a second.` : '';
  return `${n} ${n === 1 ? 'reply was' : 'replies were'} replaced before any sound${cost}. Not counted above.${flag}`;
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
  const start = (part: SpeedScriptPart = 'speed') => {
    const ac = new AbortController(); stop.current = ac;
    void runSpeedScript({ part, signal: ac.signal, onProgress: setRun }).then(() => setReads(n => n + 1));
  };
  const took = (ms?: number) => (ms == null ? '' : ` It took ${ms < 90_000 ? `${Math.round(ms / 1000)} seconds` : `${(ms / 60_000).toFixed(1)} minutes`}.`);
  const running = run?.state === 'running';
  const check = (
    <div className="ins-feels-check" data-ins-speed-check={run?.state ?? 'idle'}>
      <ButtonRow>
        {running ? <Button variant="secondary" onClick={() => stop.current?.abort()} data-ins-speed-check-stop>Stop the speed check</Button>
          : <><Button variant="secondary" onClick={() => start('speed')} data-ins-speed-check-start>Run the speed check</Button>
            <Button variant="quiet" onClick={() => start('thinking')} data-ins-thinking-check-start>Thinking turns only</Button>
            <Button variant="quiet" onClick={() => start('continuity')} data-ins-continuity-check-start>Run the continuity check</Button></>}
      </ButtonRow>
      <p className="ins-fine" role="status">{!run ? `Speed check: TIA starts answering ${speedScriptPart('speed').length} short fixed questions out loud; after each answer begins she stops, waits until Qwen has re-read the conversation, and goes on (${PART_ESTIMATE.speed}). Thinking turns only: the check’s ${speedScriptPart('thinking').length} light and thinking questions (${PART_ESTIMATE.thinking}). Continuity check: two questions in two conversations (${PART_ESTIMATE.continuity}). The times land here.`
        : running ? (run.reason ?? `Question ${Math.min(run.done + 1, run.total)} of ${run.total}…`)
        : run.state === 'finished' ? `Done: ${run.done} of ${run.total} questions answered.${took(run.elapsedMs)}`
        : run.state === 'stopped' ? `Stopped after ${run.done} of ${run.total} questions.` : `Stopped after ${run.done} of ${run.total}: ${run.reason ?? 'TIA could not answer.'}`}</p>
    </div>
  );
  const head = <SurfaceHead title="Feels fast" help={`From the moment you stop speaking to TIA’s first sound, over the last ${days} days`} />;
  if (error) return <Surface data-ins-feels-fast>{head}<Gap>Couldn’t read the turn records: {error}</Gap>{check}</Surface>;
  if (!data) return <Surface data-ins-feels-fast>{head}<Gap>Reading your turns…</Gap>{check}</Surface>;
  const rows = WHO.filter(([k]) => k === 'all' || (data.toSound[k]?.n ?? 0) > 0);
  const silent = silentlyReplacedLine(data), waits = Object.entries(data.waits).sort((a, b) => (b[1].worstTenthMs ?? 0) - (a[1].worstTenthMs ?? 0));
  return (
    <Surface data-ins-feels-fast>
      {head}
      {!data.turns ? <Gap>No replies in this period yet. This fills in as you talk to TIA.</Gap> : (
        <>
          <ReadoutGrid>
            {rows.map(([k, label]) => {
              const s = data.toSound[k] ?? { n: 0, medianMs: null, worstTenthMs: null };
              return <Readout key={k} data-ins-feels-who={k} label={label} value={secs(s.medianMs)} unit="s"
                hint={s.n ? `Worst tenth ${secs(s.worstTenthMs)} s · ${s.n} repl${s.n === 1 ? 'y' : 'ies'}` : 'No replies with a sound yet'} />;
            })}
          </ReadoutGrid>
          <p className="ins-fine" data-ins-feels-target>Against your targets (the typical time for each):</p>
          <ReadoutGrid data-ins-feels-targets>
            {targetViews(data).map(v => (
              <Readout key={v.key} data-ins-feels-measure={v.key} data-ins-feels-met={v.met == null ? 'not-measured' : v.met ? 'met' : 'missed'} {...(v.key === 'unheard' ? { 'data-ins-feels-unheard': true } : {})}
                label={v.label} value={v.value} unit={v.unit || undefined} tone={v.met == null ? undefined : v.met ? 'ok' : 'bad'} hint={v.hint} />
            ))}
          </ReadoutGrid>
          <p className="ins-fine" data-ins-feels-unheard-why>{unheardLine(data)}</p>
          {silent && <p className="ins-fine" data-ins-feels-replaced-silently>{silent}</p>}
          <DetailPill title="Where the time goes" hint="Each thing a turn waited for" lazy data-ins-feels-waits>
            {waits.length ? (
              <ul className="ins-feels-waits">
                {waits.map(([name, s]) => <li key={name} data-ins-feels-wait={name}>{WAIT_WORDS[name] ?? name}: {secs(s.medianMs)} s typical, {secs(s.worstTenthMs)} s worst tenth ({s.n} turn{s.n === 1 ? '' : 's'})</li>)}
              </ul>
            ) : <Gap>No waits recorded yet. They are recorded from this version on.</Gap>}
            {data.qwen.turnsReported > 0 && <p className="ins-fine" data-ins-feels-qwen>The model on this Mac read its prompt in {secs(data.qwen.promptRead.medianMs)} s typically; {data.qwen.turnsWithCache} of {data.qwen.turnsReported} turns reused part of an earlier prompt.</p>}
          </DetailPill>
        </>
      )}
      {check}
    </Surface>
  );
}
