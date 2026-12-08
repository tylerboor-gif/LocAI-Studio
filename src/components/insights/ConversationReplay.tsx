// ── ConversationReplay.tsx (v6.8.8.7 session 1, Gate R, R2) — TIA › Check-up › Conversation replay ──
// One button in the check-up row: it types the replay's made-up sentences through the real conversation (she speaks each
// answer), then judges each turn record with the one judge the probe stage `replay-1` uses (telemetry/replay.ts). Stop
// ends it. When it is done: how many sentences she got right, each sentence's pass or miss with the reason in words (in a
// popover: the page never grows), and Export (Ty's own CSV download; texts stay on the Mac until he sends it).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, DetailPill, Stat } from '../ui';
import { missLine, type ReplayJudged } from '../../../scripts/probe/probes/replay-lib.mjs';
import { REPLAY_LINE, REPLAY_TURNS, replayExport, runConversationReplay, type ReplayResult } from '../../utils/tai/telemetry/replay';
import type { SpeedScriptProgress } from '../../utils/tai/telemetry/speedScript';

export interface ReplayRun { progress: SpeedScriptProgress | null; result: ReplayResult | null; running: boolean; start: () => void; stop: () => void }
export function useConversationReplay(run: typeof runConversationReplay = runConversationReplay): ReplayRun {
  const [progress, setProgress] = useState<SpeedScriptProgress | null>(null), [result, setResult] = useState<ReplayResult | null>(null), [running, setRunning] = useState(false);
  const stopper = useRef<AbortController | null>(null);
  useEffect(() => () => stopper.current?.abort(), []);
  const start = () => {
    if (running) return;
    const ac = new AbortController(); stopper.current = ac;
    setRunning(true); setResult(null); setProgress(null);
    void run({ signal: ac.signal, onProgress: setProgress }).then(r => { setResult(r); setProgress(r.progress); }, () => undefined).finally(() => setRunning(false));
  };
  return { progress, result, running, start, stop: () => stopper.current?.abort() };
}

/** The button for the check-up row. */
export function ReplayButton({ replay, disabled }: { replay: ReplayRun; disabled: boolean }) {
  return replay.running
    ? <Button variant="quiet" onClick={replay.stop} data-sk-replay-stop>Stop the replay</Button>
    : <Button variant="secondary" disabled={disabled} onClick={replay.start} data-sk-replay-start>Conversation replay</Button>;
}

const took = (ms?: number) => (ms == null ? '' : ` It took ${ms < 90_000 ? `${Math.round(ms / 1000)} seconds` : `${(ms / 60_000).toFixed(1)} minutes`}.`);
/** The replay's state in one line, under the check-up row. Pure. */
export function replayStateLine(p: SpeedScriptProgress | null, running: boolean): string {
  if (!p) return running ? 'Conversation replay: starting…' : `Conversation replay: ${REPLAY_LINE}.`;
  if (p.state === 'running') return p.reason ?? `Conversation replay: sentence ${Math.min(p.done + 1, p.total)} of ${p.total}…`;
  if (p.state === 'finished') return running ? 'Conversation replay: reading her answers…' : `Conversation replay done: ${p.done} of ${p.total} sentences said.${took(p.elapsedMs)}`;
  if (p.state === 'stopped') return `Conversation replay stopped after ${p.done} of ${p.total} sentences.`;
  return `Conversation replay stopped after ${p.done} of ${p.total}: ${p.reason ?? 'TIA could not answer.'}`;
}

/** Each sentence with its pass or miss and the reason in words, by conversation (numbered as they ran). */
export function ReplayList({ judged }: { judged: readonly ReplayJudged[] }) {
  const groups = useMemo(() => {
    const order = [...new Set(REPLAY_TURNS.map(t => t.conversation))];
    return order.map((c, i) => ({ n: i + 1, rows: REPLAY_TURNS.filter(t => t.conversation === c).map(t => ({ t, j: judged.find(x => x.id === t.id) })) }));
  }, [judged]);
  return (
    <div className="sk-replay-list" data-sk-replay-list>
      {groups.map(g => (
        <section key={g.n} data-sk-replay-conversation={g.n}>
          <h4 className="ins-sub">Conversation {g.n}</h4>
          <ul className="sk-fails">
            {g.rows.map(({ t, j }) => (
              <li key={t.id} data-sk-replay-row={j?.right ? 'pass' : 'miss'}>
                <Badge tone={j?.right ? 'good' : 'bad'}>{j?.right ? 'Pass' : 'Miss'}</Badge> <span>{t.text}</span>
                {j && !j.right && <p className="ins-fine" data-sk-replay-why>{missLine(j)}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' })), a = document.createElement('a');
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The result under the check-up row once a replay has finished or stopped. */
export function ReplayResults({ result }: { result: ReplayResult }) {
  const right = result.judged.filter(j => j.right).length, total = result.judged.length;
  const tone = right === total ? 'good' : right * 2 >= total ? 'warn' : 'bad';
  return (
    <div className="sk-replay" data-sk-replay-result={`${right}/${total}`}>
      <Stat label="Conversation replay" value={`${right} of ${total}`} hint="sentences she got right" tone={tone}
        action={<Button variant="quiet" size="sm" onClick={() => download(replayExport(result), `locai-tia-replay-${new Date(result.since).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`)} data-sk-replay-export>Export</Button>} />
      <DetailPill title="Each sentence" hint="Pass or miss, and why" data-sk-replay-each>
        <ReplayList judged={result.judged} />
      </DetailPill>
    </div>
  );
}
