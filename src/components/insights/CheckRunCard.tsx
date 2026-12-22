// ── CheckRunCard.tsx (v6.8.8.9 session 9, Gates K1 and K2) — Check-up › run a check ──
// Board "Check-up › run a check" (Ty, 12-19): its words and grouping; LocAI's blocks and tints are the look. Three checks,
// then "Which brain" (each with what it costs, and All), then one line with what will run and one Start (Stop while it runs,
// with its progress). Nothing appears or greys out while a run goes: the row shows Stop and its progress, nothing else.
// The arrangement and wording pills are on Workbench; "Teach her" is its own card in Health.
import { Button, ButtonRow, Surface, SurfaceHead, Toggle } from '../ui';
import { CHECK_IDS, CHECK_LABEL, ALL, costWords, type CheckId } from '../../utils/tai/insights/checkPlan';
import { REPLAY_TURNS } from '../../utils/tai/telemetry/replay';
import type { BrainRun, CheckRun } from './useCheckRun';

const conversations = new Set(REPLAY_TURNS.map(t => t.conversation)).size;
export const CHECK_SAYS: Readonly<Record<CheckId, string>> = Object.freeze({
  quick: 'A short set of questions for each skill.',
  full: 'Every question for each skill.',
  replay: `${REPLAY_TURNS.length} sentences in ${conversations} conversations, through all of her, start to finish.`,
});
export const AS_SET_UP_LINE = 'She runs as she is set up right now, with your switches as they are. Her answers are shown, not spoken.';
export const AS_SET_UP_SPOKEN_LINE = 'She runs as she is set up right now, with your switches as they are. Her answers are shown and spoken, so it takes longer.';

/* v6.8.8.10 s5 (0.5). Cause (Ty's 12-21 Health, image_fec3ba: "Gemma: finished" and nothing to take away; the score and the
   CSV were on Skills only): each brain's finish line says its score. v6.8.8.11 s5 (Gate C4): the card stands only on the
   Scoreboard, right above the result cards, which have each run's Export CSV (CheckResults.tsx). */
/** A finished run's score: a check-up's right answers of its questions, a replay's right sentences; null when none was judged. Pure. */
export function runScoreOf(r: Pick<BrainRun, 'checkup' | 'replay'>): { passed: number; total: number } | null {
  if (r.checkup?.results?.length) { const passed = r.checkup.results.reduce((n, x) => n + x.passed, 0), total = r.checkup.results.reduce((n, x) => n + x.samples, 0); return total ? { passed, total } : null; }
  if (r.replay?.judged?.length) return { passed: r.replay.judged.filter(j => j.right).length, total: r.replay.judged.length };
  return null;
}
/** The finish line's words for one brain ("Gemma: finished · 81 / 92 passed"). Pure. */
export const runDoneWords = (r: Pick<BrainRun, 'name' | 'state' | 'checkup' | 'replay'>): string => { const sc = runScoreOf(r);
  return `${r.name}: ${r.state === 'done' ? 'finished' : r.state === 'stopped' ? 'stopped' : 'failed'}${sc ? ` · ${sc.passed} / ${sc.total} passed` : ''}`; };
/** v6.8.8.11 s5 (Gate C4): on Check-up's other views, a run in one line with its Stop; nothing while none runs. */
export function CheckRunStrip({ run, onOpen }: { run: CheckRun; onOpen: () => void }) {
  if (!run.running) return null;
  return <Surface className="ins-check-strip" data-ins-check-strip><span role="status">{run.progressLine ?? 'Starting…'}</span>
    <ButtonRow><Button variant="quiet" size="sm" onClick={onOpen}>Open Scoreboard</Button><Button variant="secondary" size="sm" onClick={run.stop} data-ins-check-strip-stop>Stop</Button></ButtonRow></Surface>;
}
export function CheckRunCard({ run }: { run: CheckRun }) {
  const plan = run.pccPlan, refused = !!plan && !plan.allowed;
  return (
    <Surface className="ins-check-run" data-ins-check-run={run.running ? 'running' : 'idle'}>
      <SurfaceHead title="Run a check" help="Pick one, pick a brain, start. Nothing starts until you press Start." />
      <div className="ins-check-picks" role="group" aria-label="Which check">
        {CHECK_IDS.map(c => (
          <button key={c} type="button" className={`ins-check-pick${run.check === c ? ' on' : ''}`} aria-pressed={run.check === c} data-ins-check={c} onClick={() => run.setCheck(c)}>
            <span className="ins-check-pick-name">{CHECK_LABEL[c]}</span>
            <span className="ins-check-pick-says">{CHECK_SAYS[c]}</span>
          </button>
        ))}
      </div>
      <div className="ins-check-brains-wrap">
        <span className="ins-sub" id="ins-which-brain">Which brain</span>
        <div className="ins-check-brains" role="group" aria-labelledby="ins-which-brain" data-ins-check-brains={run.check}>
          {run.options.map(b => (
            <button key={b.id} type="button" className={`ins-brain-pick${run.picked === b.id ? ' on' : ''}`} aria-pressed={run.picked === b.id} data-ins-check-brain={b.id} data-provider={b.tint} onClick={() => run.setPicked(b.id)}>
              <span className="ins-brain-pick-name">{b.name}</span>
              <span className="ins-brain-pick-cost" data-ins-check-cost>{costWords(b)}</span>
            </button>
          ))}
          {run.options.length > 0 && (
            <button type="button" className={`ins-brain-pick${run.picked === ALL ? ' on' : ''}`} aria-pressed={run.picked === ALL} data-ins-check-brain={ALL} onClick={() => run.setPicked(ALL)}>
              <span className="ins-brain-pick-name">All</span>
              <span className="ins-brain-pick-cost" data-ins-check-cost>{costWords(run.all, true)}</span>
            </button>
          )}
          {run.options.length === 0 && <p className="ins-fine" role="status">{run.list ? 'No brain this check can run is set up on this Mac.' : run.error ?? 'Reading what this Mac can check…'}</p>}
        </div>
      </div>
      <div className="ins-check-go">
        <div className="ins-check-go-words">
          <span className="ins-check-total" data-ins-check-line>{run.running ? run.progressLine ?? 'Starting…' : run.line}</span>
          <span className="ins-fine">{run.check === 'replay' && run.spoken ? AS_SET_UP_SPOKEN_LINE : AS_SET_UP_LINE}{run.running ? ' It goes on if you leave this page.' : ''}</span>
          {!run.running && run.trialRuns && <span className="ins-fine" role="status" data-ins-check-waits>Lab › Workbench is trying another arrangement now. One runs at a time: stop it there, or wait for it to end.</span>}
          {!run.running && plan && <span className="ins-fine" role="status" data-ins-check-pcc-plan={plan.allowed ? 'allowed' : 'not-now'}>{plan.line}</span>}
          {!run.running && refused && plan?.overridable && plan.overrideLine && <span className="ins-fine" role="status" data-ins-check-anyway-line>{plan.overrideLine}</span>}
          {run.overrideLine && <span className="ins-fine" role="status" data-ins-check-override>{run.overrideLine}</span>}
          {run.error && <span className="ins-fine is-bad" role="status" data-ins-check-error>{run.error}</span>}
        </div>
        {/* v6.8.8.11 s5 (Gate C4): only a conversation replay has answers to speak. */}
        {run.check === 'replay' && !run.running && <Toggle label="Spoken" showLabel checked={run.spoken} onChange={run.setSpoken} data-ins-check-spoken={run.spoken ? 'on' : 'off'} />}
        <ButtonRow>
          {run.running
            ? <Button variant="secondary" onClick={run.stop} data-ins-check-stop>Stop</Button>
            : <>
              <Button variant="primary" disabled={!run.options.length || !run.status || refused || run.trialRuns} onClick={run.start} data-ins-check-start>Start</Button>
              {refused && plan?.overridable && !run.trialRuns && <Button variant="secondary" size="sm" onClick={run.runAnyway} data-ins-check-run-anyway>Run it anyway</Button>}
            </>}
        </ButtonRow>
      </div>
      {run.running && run.now?.checkup && <progress className="sk-progress" max={run.now.checkup.total ?? 0} value={run.now.checkup.done} aria-label="Check progress" data-ins-check-progress />}
      {run.running && run.now?.replay && <progress className="sk-progress" max={run.now.replay.total} value={run.now.replay.done} aria-label="Replay progress" data-ins-check-progress />}
      {/* v6.8.8.10 s1 (0.5). Cause (Ty 12-20): the finish line named no brain; it names each brain that ran, as the brain list does. */}
      {!run.running && run.runs.length > 0 && <div className="ins-check-done" role="status" data-ins-check-done>{run.runs.map(r => <p key={`${r.check}:${r.brainId}`} className="ins-fine" data-ins-check-done-brain={r.brainId}>{runDoneWords(r)}</p>)}</div>}
      {!run.running && run.status?.firstRun && run.check !== 'replay' && <p className="ins-fine" data-sk-first>The first check-up gets ready first (first time only), so it takes longer.</p>}
    </Surface>
  );
}
