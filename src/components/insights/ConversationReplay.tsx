// ── ConversationReplay.tsx (v6.8.8.7 session 1, Gate R, R2) — TIA › Check-up › Conversation replay ──
// One button in the check-up row: it types the replay's made-up sentences through the real conversation (she speaks each
// answer), then judges each turn record with the one judge the probe stage `replay-1` uses (telemetry/replay.ts). Stop
// ends it. When it is done: how many sentences she got right, each sentence's pass or miss with the reason in words (in a
// popover: the page never grows), and Export (Ty's own CSV download; texts stay on the Mac until he sends it).
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Badge, Button, ButtonRow, DetailPill, Segmented, Stat, Surface, SurfaceHead, Toggle } from '../ui';
import { allowanceLine, missLine, type ReplayJudged, type ReplayRecord } from '../../../scripts/probe/probes/replay-lib.mjs';
import { brainName, brainOfRecord } from '../../utils/tai/brains/brainList';
import { offeredArrangement, replayArrangementsFor, replayLine, REPLAY_TURNS, replayCalls, replayRunLine, replayExport, replayPlan, notScoredLine, replaySeat, runConversationReplay, type ReplayArrangement, type ReplayResult, type ReplaySeat } from '../../utils/tai/telemetry/replay';
import { subscribePaidChoice, paidChoiceRevision } from '../../utils/tai/brains/paidChoice';
import { paidAccent, CARD_ACCENT } from '../../utils/tai/brainAccent';
import { overridePccCalls, type PccPlan } from '../../utils/tai/brains/pccAccount';
import { checkRunner } from '../../utils/tai/insights/checkRunStore';   // v6.8.8.11 s5 (Gate C4)
import type { SpeedScriptProgress } from '../../utils/tai/telemetry/speedScript';

/* v6.8.8.7 s2 (Gate J3): the run's arrangement (two pills), and the account's plan for it in words: what it will spend and
   what is left. It does not start when the account forbids it (the private cloud at its limit, the checks' budget spent, or
   conversation's reserve). */
/* v6.8.8.7 s3 (F3): when the checks' budget or conversation's reserve refuses the run (never Apple's limit), the line says
   what it would spend and what would be left for conversation, and a pill runs it that once; its calls are logged as his
   override. */
export interface ReplayRun { progress: SpeedScriptProgress | null; result: ReplayResult | null; running: boolean; start: () => void; stop: () => void;
  arrangement: ReplayArrangement; setArrangement: (a: ReplayArrangement) => void; plan: PccPlan | null; runAnyway: () => void; overrideLine: string | null;
  /** v6.8.8.9 s3 (0.2), v6.8.8.11 s5: her answers are spoken too (off by default: shown, not spoken) */ spoken: boolean; setSpoken: (on: boolean) => void;
  /** a check from the Scoreboard runs now, so this one waits */ otherRuns: boolean }
/** v6.8.8.11 s5 (Gate C4): the trial's run is LocAI's (insights/checkRunStore.ts), so leaving this page never ends it, and it and the
 *  checks above never run at once. */
export function useConversationReplay(run: typeof runConversationReplay = runConversationReplay, plan: typeof replayPlan = replayPlan, override: typeof overridePccCalls = overridePccCalls): ReplayRun {
  const s = useSyncExternalStore(checkRunner.subscribe, checkRunner.get, checkRunner.get), { arrangement, spoken, running, progress, result, overrideLine } = s.trial, blocked = running || s.running;
  const [planNow, setPlan] = useState<PccPlan | null>(null);
  const seatRevision = useSyncExternalStore(subscribePaidChoice, paidChoiceRevision, paidChoiceRevision);   // M3: the seat changed, so the plan did
  useEffect(() => { let live = true; setPlan(null); void plan(arrangement).then(p => { if (live) setPlan(p); }); return () => { live = false; }; }, [arrangement, running, plan, seatRevision]);
  const start = () => { if (blocked || !planNow?.allowed) return; checkRunner.setTrial({ overrideLine: null }); checkRunner.beginTrial(run, false); };
  const runAnyway = () => {
    if (blocked || planNow?.allowed || !planNow?.overridable) return;
    void override({ kind: 'replay', planned: replayCalls(arrangement) }).then(g => {
      checkRunner.setTrial({ overrideLine: g ? g.line : 'LocAI could not read its account of private-cloud calls, so the replay does not start.' });
      if (g?.granted) checkRunner.beginTrial(run, true);
    });
  };
  return { progress, result, running, otherRuns: s.running, start, stop: checkRunner.stopTrial, arrangement, setArrangement: a => checkRunner.setTrial({ arrangement: a }), plan: planNow, runAnyway, overrideLine, spoken, setSpoken: on => checkRunner.setTrial({ spoken: on }) };
}

/** The button for the check-up row. */
export function ReplayButton({ replay, disabled }: { replay: ReplayRun; disabled: boolean }) {
  return replay.running
    ? <Button variant="quiet" onClick={replay.stop} data-sk-replay-stop>Stop the replay</Button>
    : <Button variant="secondary" disabled={disabled || !replay.plan?.allowed} onClick={replay.start} data-sk-replay-start title={replay.plan?.line}>Conversation replay</Button>;
}
/** B4: the colour of the brain that answers the run (the brain card's accent: Apple + Private Cloud, or the paid model's provider). */
export const runAccent = (seat: ReplaySeat) => (seat.brain === 'paid' ? paidAccent(seat.model) : CARD_ACCENT['qwen-apple']);
/** B4: the run's own line, in the brain's colour. */
export function ReplayRunLine({ line, seat, mark }: { line: string; seat: ReplaySeat; mark: 'next' | 'result' }) {
  return <p className="sk-replay-this-run" data-provider={runAccent(seat)} data-sk-replay-this-run={mark}>{line}</p>;
}
/** J3: the run's arrangement, as two pills, and what the account says; then (v6.8.8.8 B4) one line directly above the
 *  button: "This run:", the brain in the deep seat, the arrangement and what the run will spend, in the brain's colour. */
export function ReplayArrangementPills({ replay }: { replay: ReplayRun }) {
  useSyncExternalStore(subscribePaidChoice, paidChoiceRevision, paidChoiceRevision);
  if (replay.running) return null;
  const seat = replaySeat(), a = offeredArrangement(replay.arrangement, seat);   // A0: "On-device decision first" only while the private cloud is in the seat
  return <div className="sk-replay-arrangement" data-sk-replay-arrangement={a} data-sk-replay-seat={seat.brain}>
    <Segmented label="Conversation replay runs" value={a} tabs={replayArrangementsFor(seat).map(x => ({ id: x.id, label: x.label }))} onChange={replay.setArrangement} />
    <Toggle label="Spoken" showLabel checked={replay.spoken} onChange={replay.setSpoken} data-sk-replay-spoken={replay.spoken ? 'on' : 'off'} />
    <p className="ins-fine" role="status" data-sk-replay-plan={!replay.plan ? 'reading' : replay.plan.allowed ? 'allowed' : 'not-now'}>
      {replay.plan ? replay.plan.line : 'Reading what is left…'}</p>
    <ReplayRunLine line={replayRunLine(a, seat, !replay.spoken)} seat={seat} mark="next" />
  </div>;
}
/** M1 (Ty, 12-08): "Run it anyway" sits on the replay's own row, beside its (blocked) button; one per check. */
export function ReplayRunAnyway({ replay }: { replay: ReplayRun }) {
  if (replay.running || !replay.plan || replay.plan.allowed || !replay.plan.overridable) return null;
  return <Button variant="secondary" size="sm" onClick={replay.runAnyway} data-sk-replay-run-anyway>Run it anyway</Button>;
}
/** M1: under that row, what running it anyway would spend and leave, and what came of pressing it. */
export function ReplayOverrideLines({ replay }: { replay: ReplayRun }) {
  const offer = !replay.running && replay.plan && !replay.plan.allowed && replay.plan.overridable ? replay.plan.overrideLine : null;
  return <>{offer && <p className="ins-fine" role="status" data-sk-replay-anyway>{offer}</p>}
    {replay.overrideLine && <p className="ins-fine" role="status" data-sk-replay-override>{replay.overrideLine}</p>}</>;
}

/** v6.8.8.9 s9 (Gate B3): who answered a sentence, by the brain that answered its record (brains/brainList.ts), never the
 *  deep seat's internal name: a Gemma row reads Gemma, a private-cloud row the private cloud. Null when no record names one. */
export function whoOf(records: readonly ReplayRecord[], sentence: string): string | null {
  const rs = records.filter(r => (r as { text?: { prompt?: string } }).text?.prompt?.trim() === sentence.trim());
  for (const r of [...rs].reverse()) { const n = brainName(brainOfRecord(r as Parameters<typeof brainOfRecord>[0])); if (n) return n; }
  return null;
}
const took = (ms?: number) => (ms == null ? '' : ` It took ${ms < 90_000 ? `${Math.round(ms / 1000)} seconds` : `${(ms / 60_000).toFixed(1)} minutes`}.`);
/** The replay's state in one line, under the check-up row. Pure. */
export function replayStateLine(p: SpeedScriptProgress | null, running: boolean, /** 0.2 */ silent = true): string {
  if (!p) return running ? 'Conversation replay: starting…' : `Conversation replay: ${replayLine(silent)}.`;
  if (p.state === 'running') return p.reason ?? `Conversation replay: sentence ${Math.min(p.done + 1, p.total)} of ${p.total}…`;
  if (p.state === 'finished') return running ? 'Conversation replay: reading her answers…' : `Conversation replay done: ${p.done} of ${p.total} sentences said.${took(p.elapsedMs)}`;
  if (p.state === 'stopped') return `Conversation replay stopped after ${p.done} of ${p.total} sentences.`;
  return `Conversation replay stopped after ${p.done} of ${p.total}: ${p.reason ?? 'TIA could not answer.'}`;
}

/** Each sentence with its pass or miss and the reason in words, by conversation (numbered as they ran). */
export function ReplayList({ judged, records = [] }: { judged: readonly ReplayJudged[]; /** v6.8.8.9 s9 (B3): the run's records, to name who answered each sentence */ records?: readonly ReplayRecord[] }) {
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
                {whoOf(records, t.text) && <span className="ins-fine" data-sk-replay-who> · {whoOf(records, t.text)}</span>}
                {j && !j.right && <p className="ins-fine" data-sk-replay-why>{missLine(j)}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** v6.8.8.10 s5 (0.5): a finished replay's CSV, from the Skills result or the run card. */
export const downloadReplayCsv = (result: ReplayResult) => download(replayExport(result), `locai-tia-replay-${new Date(result.since).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`);
function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' })), a = document.createElement('a');
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The result under the check-up row once a replay has finished or stopped (B4: with the run's own line). */
/* v6.8.8.10 s1 (0.5). Cause (Ty 12-20): the Export on the Skills tab did not say whose result it was: `brain` names it (title, label) and the button reads Export CSV. */
export function ReplayResults({ result, brain }: { result: ReplayResult; brain?: string }) {
  const right = result.judged.filter(j => j.right).length, total = result.judged.length;
  const tone = right === total ? 'good' : right * 2 >= total ? 'warn' : 'bad';
  return (
    <div className="sk-replay" data-sk-replay-result={`${right}/${total}`}>
      {result.runLine && result.runSeat && <ReplayRunLine line={result.runLine} seat={result.runSeat} mark="result" />}
      <Stat label="Conversation replay" value={`${right} of ${total}`} hint="sentences she got right" tone={tone}
        action={<Button variant="quiet" size="sm" onClick={() => download(replayExport(result), `locai-tia-replay-${new Date(result.since).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`)} title={brain ? `Export ${brain}'s replay as CSV` : undefined} aria-label={brain ? `Export CSV, ${brain}` : undefined} data-sk-replay-export>Export CSV</Button>} />
      {result.allowance && <p className="ins-fine" data-sk-replay-allowance>{allowanceLine(result.allowance)}</p>}
      {notScoredLine(result.notScored?.length ?? 0) && <p className="ins-fine" data-sk-replay-not-scored={result.notScored.length}>{notScoredLine(result.notScored.length)}</p>}
      <DetailPill title="Each sentence" hint="Pass or miss, and why" data-sk-replay-each>
        <ReplayList judged={result.judged} records={result.records} />
      </DetailPill>
    </div>
  );
}

/** v6.8.8.9 s9 (Gate K2): the arrangement and wording pills, on Workbench. The Check-up's run is her as she is set up now;
 *  a trial of another arrangement (or wording of her tools) is run here, with the brain in the seat now, and its result is
 *  shown under it. Every piece the check-up row held for it is here: the pills, Spoken, the plan, the run's line, Run it
 *  anyway, the state line and the result with its sentences and Export. */
export function ReplayTrialCard({ replay }: { replay?: ReplayRun }) {
  const own = useConversationReplay();
  const r = replay ?? own;
  return (
    <Surface data-wb-replay-trial>
      <SurfaceHead title="Try another arrangement" help="A conversation replay under another arrangement or wording of her tools, with the brain in the seat now. The checks on the Scoreboard run her as she is." />
      <div className="sk-check-row" data-sk-check-row="replay">
        <ReplayArrangementPills replay={r} />
        <ButtonRow>
          <ReplayButton replay={r} disabled={r.otherRuns} />
          <ReplayRunAnyway replay={r} />
        </ButtonRow>
        <ReplayOverrideLines replay={r} />
      </div>
      <p className="ins-fine" role="status" data-sk-replay-state>{r.otherRuns && !r.running ? 'A check from the Scoreboard is running now. One runs at a time: this one can start when it ends.' : replayStateLine(r.progress, r.running, !r.spoken)}</p>
      {!r.running && r.result && <ReplayResults result={r.result} />}
    </Surface>
  );
}
