// ── TaiToday.tsx (v6.8.8.6 session 3, Gate T) — Today, from Ty's locked mock-up ──
// The mock-up is docs/reference/tia-design/today.dc.html (locked 12-05); its data is made up, its layout and rules are
// what is built here. The facts come from one read of the standing state (loops, board notes, when Ty last opened
// Today), the last beat (suggestions, what is timed ahead), the page's job board and TIA's proposals. The pure rules
// that turn them into rows are in utils/tai/standing/today.ts. TIA keeps an eye on things only while LocAI is open, and
// the page says so. Mail is only ever a count.
//
// Every action Today had before this gate is still here: Done on a loop (Yours, and TIA's own); a suggestion's accept
// action and Not now; every action of a proposal (Open in Work Queue, Make a draft job, File as a ticket, Dismiss) and
// its evidence links; each job's controls (TaiJobs' JobRow); "Why" on each item; the brief; the closed list.
import { StartBriefCard } from './tai/TaiMiniConversation';   // v6.8.8.9 s5 (B2)
import { useBookings } from './TaiTermsCard';
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactElement } from 'react';
import { Badge, Button, ButtonRow, ChipFilter, DetailPill, PageColumns, Stat, StatStrip, Surface, SurfaceHead } from './ui';
import { JobRow, onToday, boardOrder } from './TaiJobs';
import { ErrandRow, useOpenErrands } from './TaiErrands';
import { timersNow, readTimers, cancelTimer, clockLeft, subscribeCountdowns, countdownsRevision } from '../utils/tai/standing/timers';   // v6.8.8.7 s4 (C4)
import { ErrandPill } from './TaiErrandPill';
import { TaiReadIdeas } from './MacReadScore';
import { standingCount, standingStateGet, standingStatePatch, type BoardNote, type OpenLoop } from '../utils/tai/standing/client';
import { closeLoop, LOOP_OUTCOME_WORD, loopWhy, SUGGESTION_RULES, type Suggestion } from '../utils/tai/standing/board';
import { acceptSuggestion, canCheckNow, checkNow, dismissSuggestionKind, lastBeat, subscribeBeat } from '../utils/tai/standing/live';
import { clockWord, closedThisWeek, dayLine, doingCounts, needCounts, needHint, needsYou, NEED_KIND_WORD, nextUp, OUTCOME_ORDER, OUTCOME_TONE, outcomeCountWord, sinceSummary, tiaLoops, workingJobs, type DayRow, type NeedItem, type NeedKind } from '../utils/tai/standing/today';
import type { BriefSection, MorningBrief } from '../utils/tai/triggers/brief';
import { evidenceLabel, openProposals, proposalWhy, type Finding, type FindingAction } from '../utils/tai/analyst/finding';
import { findingsNow, findingsRevision, loadAnalyst, subscribeFindings } from '../utils/tai/analyst/store';
import { actOnProposal, liveActionHost, type ActionHost } from '../utils/tai/analyst/actions';
import { hubRowActions } from '../utils/tai/controls/seam';
import { dismissJob, loadOpenJobs, taiJobs } from '../utils/tai/jobs/client';
import type { JobQueue } from '../utils/tai/jobs/queue';
import { previewReminder, proposeReminder } from '../utils/tai/senses/reminderCreate';
import { telemetryTurns } from '../utils/tai/telemetry/client';
import { BrainRows, brainsOfRecords } from './insights/BrainRows';   // v6.8.8.9 s9 (B1)

export const BRIEF_STATUS_WORD: Readonly<Record<BriefSection['status'], string>> = { read: '', off: 'Off, so not included.', failed: 'Didn’t work this time.', empty: 'Nothing to show.' };
export const PROPOSAL_ACTION_LABEL: Readonly<Record<FindingAction, string>> = {
  'open-in-work-queue': 'Open in Work Queue', 'file-as-ticket': 'File as a ticket', 'make-draft-job': 'Make a draft job', dismiss: 'Dismiss',
};
const ACTION_ORDER: readonly FindingAction[] = ['open-in-work-queue', 'make-draft-job', 'file-as-ticket', 'dismiss'];
/** How many rows of the past "Your day" shows before the rest open in a popover. */
export const DAY_PAST_SHOWN = 10;
const dateWord = (t: number) => new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const suggestionWhy = (s: Suggestion) => { const r = SUGGESTION_RULES.find(x => x.kind === s.kind); return r ? `Offered when ${r.when}. It uses: ${r.uses}.` : 'Offered by TIA.'; };
const acceptWord = (s: Suggestion) => (s.kind === 'quit-app' ? 'Ask TIA to quit it' : s.kind === 'rerun-job' ? 'Run it again' : 'Done');
type Filter = 'all' | NeedKind;

export interface TaiTodayProps {
  buildBrief?: () => Promise<MorningBrief>;
  /** "Read it to me": says the brief through the Say path (the speak-up host's say). Absent: no button. */
  readAloud?: (text: string) => Promise<unknown>;
  /** for tests: the job board and the proposals' action host */
  queue?: JobQueue; proposalHost?: ActionHost;
  /** for tests: the clock (s9 C4: what is "today" is read from it, never from a test's own date) */
  now?: () => number;
  /** for tests: the turn records (s9 B1: who answered today); the launcher's by default */
  readTurns?: (limit?: number) => Promise<{ turns: TodayTurn[] }>;
}
type TodayTurn = Parameters<typeof brainsOfRecords>[0][number];
/** v6.8.8.9 s9 (C4) [Ty, 12-11: "Today shows today"]: the start of the day `at` falls in (this Mac's clock). Pure. */
export const startOfDay = (at: number) => new Date(new Date(at).setHours(0, 0, 0, 0)).getTime();

export function TaiToday({ buildBrief, readAloud, queue = taiJobs, proposalHost, now: clock = Date.now, readTurns = telemetryTurns }: TaiTodayProps) {
  // v6.8.8.7 s4 (C4): running timers, read from the launcher when Today opens, ticking each second while any runs.
  useSyncExternalStore(subscribeCountdowns, countdownsRevision, countdownsRevision);
  const timers = timersNow(), [clockNow, setClockNow] = useState(() => clock());
  useEffect(() => { void readTimers(); }, []);
  useEffect(() => { if (!timers.length) return; const t = setInterval(() => setClockNow(clock()), 1000); return () => clearInterval(t); }, [timers.length]);
  const beat = useSyncExternalStore(subscribeBeat, lastBeat, lastBeat);
  useSyncExternalStore(queue.subscribe, () => queue.version, () => queue.version);
  useSyncExternalStore(subscribeFindings, findingsRevision, findingsRevision);
  const [loops, setLoops] = useState<OpenLoop[]>([]), [notes, setNotes] = useState<BoardNote[]>([]);
  // Gate A8: when Ty last opened Today, as the launcher kept it (read once, when the page opens; then today becomes "last").
  const [seenAt, setSeenAt] = useState<number | null | undefined>(undefined);
  const [hidden, setHidden] = useState<string[]>([]);
  const [brief, setBrief] = useState<MorningBrief | null>(null), [building, setBuilding] = useState(false), [briefError, setBriefError] = useState(''), [briefShown, setBriefShown] = useState(false);
  const [checking, setChecking] = useState(false), [checkNote, setCheckNote] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [rowNotes, setRowNotes] = useState<Record<string, string>>({}), [status, setStatus] = useState(''), [busy, setBusy] = useState<string | null>(null);
  // v6.8.8.6 session 5A (Gate F): the open errands, kept by the launcher (they survive a restart).
  const { errands, reload: reloadErrands } = useOpenErrands(beat);
  const { bookings } = useBookings(beat);   // v6.8.8.6 session 5B (G2): an errand's booking, its card and steps
  const load = useCallback(async () => {
    try { const s = await standingStateGet(); setLoops(s.loops ?? []); setNotes(s.board ?? []); setSeenAt(prev => (prev === undefined ? s.todaySeenAt ?? null : prev)); } catch { /* the launcher is not reachable: nothing to list */ }
  }, []);
  useEffect(() => { void load(); }, [load, beat]);
  useEffect(() => { void standingStatePatch({ todaySeenAt: clock() }).catch(() => undefined); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void loadAnalyst(); if (queue === taiJobs) void loadOpenJobs(); }, [queue]);
  // v6.8.8.9 s9 (B1): the turn records, read when Today opens and at each beat, for "Who answered today".
  const [turns, setTurns] = useState<TodayTurn[]>([]);
  useEffect(() => { let live = true; readTurns(1000).then(r => { if (live) setTurns(r.turns ?? []); }, () => undefined); return () => { live = false; }; }, [readTurns, beat]);

  const now = clock();
  /* s9 (C4) [Ty, 12-11]: Today shows today. What he last saw before today is not re-listed: "Since you last looked" and
     Your day start at the later of when he last looked and the start of today, and the closed list is today's. Earlier days
     are Activity's (what she did, by day). */
  const dayStart = startOfDay(now), seenToday = seenAt != null && seenAt >= dayStart ? seenAt : null;
  const jobs = queue.jobs();
  const suggestions = (beat?.suggestions ?? []).filter(s => !hidden.includes(s.id));
  const needs = needsYou({ loops, suggestions, proposals: openProposals(findingsNow()), jobs, now });
  const counts = needCounts(needs);
  const shown = needs.filter(n => filter === 'all' || n.kind === filter);
  const working = boardOrder(workingJobs(jobs, onToday, needs)), herLoops = tiaLoops(loops, jobs);
  const jobDoing = doingCounts(working.filter(j => j.state !== 'done' && j.state !== 'failed' && j.state !== 'cancelled'), herLoops);
  // An errand she is finding counts as running; one waiting on his answer, or ready to act, as waiting on him.
  const errandsWaiting = errands.filter(e => e.state !== 'finding').length;
  const doing = { total: jobDoing.total + errands.length, running: jobDoing.running + errands.length - errandsWaiting, waiting: jobDoing.waiting + errandsWaiting };
  const since = seenToday ?? dayStart;
  const sinceNow = sinceSummary(loops, notes, since);
  const next = nextUp(beat?.ahead, now);
  const day = seenAt === undefined ? [] : dayLine({ since: seenToday, now, loops, notes, ahead: beat?.ahead });
  const closedToday = closedThisWeek(loops.filter(l => (l.closedAt ?? 0) >= dayStart), now);

  // Gate A3: only the loop Ty closed is sent; the launcher merges it by id, and his close wins over any later write.
  const done = async (id: string) => {
    try { const s = await standingStateGet(); await standingStatePatch({ loops: closeLoop(s.loops ?? [], id, Date.now()).filter(l => l.id === id) }); standingCount('loopsClosed'); } catch { /* shown again below */ }
    await load();
  };
  const hide = (id: string) => setHidden(h => [...h, id]);
  const accept = (s: Suggestion) => { hide(s.id); void acceptSuggestion(s).then(load, () => undefined); };
  const notNow = (s: Suggestion) => { hide(s.id); void dismissSuggestionKind(s.kind).catch(() => undefined); };
  // "Remind me": session 2's reminder review card, with the item as the title (nothing is written until he approves it).
  const remind = async (n: NeedItem) => {
    setRowNotes(r => ({ ...r, [n.id]: 'The reminder card is open where you talk to TIA.' }));
    try { const o = await proposeReminder(previewReminder({ title: n.title.slice(0, 200), due: null }), { why: `Make a reminder from Today: “${n.title.slice(0, 60)}” (your click)` }); setRowNotes(r => ({ ...r, [n.id]: o.sentence })); }
    catch (e) { setRowNotes(r => ({ ...r, [n.id]: `No reminder was made: ${(e as Error).message}` })); }
  };
  const act = async (f: Finding, a: FindingAction, rowId: string) => {
    setBusy(f.id);
    try {
      const r = await actOnProposal(f, a, proposalHost ?? await liveActionHost());
      if (r.ok) { setStatus(r.text); setRowNotes(n => { const { [rowId]: _gone, ...rest } = n; return rest; }); } else setRowNotes(n => ({ ...n, [rowId]: r.text }));
    } catch (e) { setRowNotes(n => ({ ...n, [rowId]: `That didn’t work: ${(e as Error).message}` })); }
    setBusy(null);
  };
  const check = async () => {
    setChecking(true); setCheckNote('');
    try { if (!await checkNow()) setCheckNote('TIA starts checking about half a minute after LocAI opens. Try again in a moment.'); } catch { setCheckNote('That check did not finish.'); }
    setChecking(false); await load();
  };
  const make = async () => {
    if (!buildBrief) return;
    setBuilding(true); setBriefError(''); setBriefShown(true);
    try { setBrief(await buildBrief()); } catch (e) { setBrief(null); setBriefError(`The brief could not be made: ${(e as Error).message}`); }
    setBuilding(false);
  };

  const pastRows = day.filter(r => !r.ahead && r.kind !== 'now'), later = day.filter(r => r.ahead), nowRow = day.find(r => r.kind === 'now');
  const pastShown = pastRows.slice(-DAY_PAST_SHOWN);

  return <div className="tai-today" data-tai-today>
    <StartBriefCard where="today" />
    <Surface className="tai-today-head" aria-labelledby="tai-today-h" data-tai-today-head>
      <SurfaceHead id="tai-today-h" level={2} title="Today"
        help={<>{dateWord(now)} · <span data-tai-today-checked>{beat ? `Last checked ${clockWord(beat.at)}` : 'Not checked yet since LocAI opened'}</span> · TIA keeps an eye on things only while LocAI is open.</>}
        actions={<ButtonRow>
          <Button size="sm" variant="secondary" disabled={checking} data-tai-today-check onClick={() => void check()} title={canCheckNow() ? 'One check now, as the timer would' : undefined}>{checking ? 'Checking…' : 'Check now'}</Button>
          {buildBrief && <Button size="sm" variant="primary" disabled={building} data-tai-today-make onClick={() => (briefShown && brief && !building ? setBriefShown(false) : void make())}>{building ? 'Making it…' : briefShown && brief ? 'Hide the brief' : 'Make today’s brief'}</Button>}
        </ButtonRow>} />
      {checkNote && <p className="ui-list-meta" role="status" data-tai-today-check-note>{checkNote}</p>}
    </Surface>

    <TaiReadIdeas />{/* v6.8.8.8 s8 (R4): an idea from the read's own score, never a switch */}
    <StatStrip data-tai-today-readouts>
      <Stat data-tai-today-next label="Next up" value={next ? `${next.item.title} · ${clockWord(next.item.at)}` : 'Nothing timed'}
        hint={next ? next.line : beat ? (beat.aheadRead?.calendar === false ? 'The calendar was not read' : 'for the rest of today') : 'Not checked yet'} />
      <Stat data-tai-today-needs label="Needs you" value={counts.all} tone={counts.all ? 'warn' : 'neutral'} hint={needHint(needs)} />
      <Stat data-tai-today-doing label="TIA is doing" value={doing.total ? `${doing.total} ${doing.total === 1 ? 'thing' : 'things'}` : 'Nothing'} hint={`${doing.running} running · ${doing.waiting} waiting on you`} />
      <Stat data-tai-today-since label={seenToday ? `Since you last looked, ${clockWord(seenToday)}` : 'Since this morning'} value={`${sinceNow.changes} ${sinceNow.changes === 1 ? 'change' : 'changes'}`}
        tone={sinceNow.failed ? 'bad' : 'neutral'} hint={sinceNow.hint} />
    </StatStrip>
    {/* v6.8.8.9 s9 (B1) [Ty, 12-18: "sensibly"]: every brain he uses, the way three were shown; one with nothing today shows
        its name with no numbers. "Today" is from Today's own clock. */}
    <Surface aria-labelledby="tai-today-brains-h" data-tai-today-brains>
      <SurfaceHead id="tai-today-brains-h" title="Who answered today" />
      <BrainRows brains={brainsOfRecords(turns, { since: dayStart })} label="Who answered today" empty="Nothing today." />
    </Surface>

    {briefShown && <Surface aria-labelledby="tai-today-brief-h" data-tai-today-brief>
      <SurfaceHead id="tai-today-brief-h" title="Today’s brief" help={brief ? 'Made from what you’ve allowed TIA to read.' : 'Built only when you ask, from what you’ve allowed TIA to read.'}
        actions={brief && readAloud ? <Button size="sm" variant="secondary" data-tai-today-read onClick={() => void readAloud(brief.full).catch(() => undefined)}>Read it to me</Button> : undefined} />
      {briefError && <p className="ui-alert" role="alert">{briefError}</p>}
      {building && !brief && <p className="ui-list-meta">Making it…</p>}
      {brief && <div className="tai-today-tiles" data-tai-today-brief-body>
        {brief.sections.map(s => <Surface level={2} as="div" key={s.id} className="tai-today-tile" data-tai-brief-section={s.id} data-status={s.status}>
          <span className="ui-stat-label">{s.title}</span>
          {BRIEF_STATUS_WORD[s.status] && <p className="ui-list-meta" data-tai-brief-status>{BRIEF_STATUS_WORD[s.status]}</p>}
          {s.lines.map((l, i) => <p key={i} className="tai-today-tile-line">{l}</p>)}
        </Surface>)}
      </div>}
    </Surface>}

    <PageColumns className="tai-today-cols" main={<>
      <Surface aria-labelledby="tai-today-needs-h" data-tai-today-needs-list>
        <SurfaceHead id="tai-today-needs-h" title="Needs you" help="One list. Nothing happens until you choose." />
        <ChipFilter<Filter> label="Show" value={filter} onChange={setFilter} chips={[{ id: 'all', label: 'All', count: counts.all }, { id: 'yours', label: 'Yours', count: counts.yours }, { id: 'suggestion', label: 'Suggestions', count: counts.suggestion }, { id: 'idea', label: 'Ideas', count: counts.idea }]} />
        {status && <p className="ui-list-meta" role="status" data-tai-proposals-status>{status}</p>}
        {!shown.length ? <p className="ui-list-meta" data-tai-today-needs-empty>{counts.all ? 'Nothing of this kind.' : 'Nothing here needs you.'}</p> : <ul className="ui-list">
          {shown.map(n => <NeedRow key={n.id} n={n} note={rowNotes[n.id]} onDismissJob={id => dismissJob(id, queue)} busy={!!n.finding && busy === n.finding.id}
            onDone={id => void done(id)} onRemind={() => void remind(n)} onAccept={accept} onNotNow={notNow} onAct={(f, a) => void act(f, a, n.id)} />)}
        </ul>}
      </Surface>

      <Surface aria-labelledby="tai-today-working-h" data-tai-today-working>
        <SurfaceHead id="tai-today-working-h" title="TIA is working on" help="Her side of what is open: errands, and her jobs. Finished ones move to your day, with how they ended." actions={<ErrandPill where="today" />} />
        {!working.length && !herLoops.length && !errands.length && !timers.length ? <p className="ui-list-meta" data-tai-today-working-empty>Nothing right now.</p> : <ul className="ui-list" data-tai-jobs-list>
          {/* v6.8.8.7 s4 (C4): the timers he set, running now (the launcher holds them). */}
          {timers.map(t => <li key={t.id} className="ui-list-row" data-tai-today-timer={t.id}>
            <div>
              <div className="ui-list-title"><Badge>Timer</Badge> {t.label ? `${t.label[0]!.toUpperCase()}${t.label.slice(1)}` : 'A timer'}</div>
              <div className="ui-list-meta">{clockLeft(t.endsAt - clockNow)} left · ends {new Date(t.endsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</div>
            </div>
            <ButtonRow><Button size="sm" variant="quiet" data-tai-today-timer-cancel onClick={() => void cancelTimer({ id: t.id })}>Cancel</Button></ButtonRow>
          </li>)}
          {errands.map(e => <ErrandRow key={e.id} e={e} bookings={bookings.filter(b => b.errandId === e.id)} onClosed={() => void reloadErrands()} />)}
          {herLoops.map(l => <li key={l.id} className="ui-list-row" data-tai-loop={l.id} data-state={l.state}>
            <div>
              <div className="ui-list-title"><Badge>Doing</Badge> {l.what}</div>
              <div className="ui-list-meta">TIA is doing this · started {dateWord(l.createdAt)}</div>
              <DetailPill title="Why" data-tai-loop-why><p className="ui-list-meta">{loopWhy(l)}</p></DetailPill>
            </div>
            <ButtonRow><Button size="sm" variant="quiet" data-tai-loop-done onClick={() => void done(l.id)}>Done</Button></ButtonRow>
          </li>)}
          {working.map(j => <JobRow key={j.id} j={j} queue={queue} />)}
        </ul>}
      </Surface>
      {/* s9 (C4) [Ty, 12-11]: "What she changed" moved to Check-up › Health › Sleep (SleepHealth.tsx), beside the passes that made it. */}
    </>} side={<>
      <Surface aria-labelledby="tai-today-day-h" data-tai-today-day>
        <SurfaceHead id="tai-today-day-h" title="Your day" help="What changed, and what’s ahead." />
        <ol className="tai-day" aria-label="Your day, in time order">
          {pastShown.map(r => <DayItem key={r.id} r={r} />)}
          {nowRow && <DayItem r={nowRow} />}
          {later.map(r => <DayItem key={r.id} r={r} />)}
        </ol>
        {!beat && <p className="ui-list-meta" data-tai-today-day-unread>What is ahead shows after TIA’s first check.</p>}
        {pastRows.length > pastShown.length && <DetailPill title={`Everything since then (${pastRows.length})`} data-tai-today-day-all>
          <ol className="tai-day">{pastRows.map(r => <DayItem key={r.id} r={r} />)}</ol>
        </DetailPill>}
      </Surface>

      <Surface aria-labelledby="tai-today-closed-h" data-tai-today-closed>
        <SurfaceHead id="tai-today-closed-h" title="Closed today" />
        {!closedToday.list.length ? <p className="ui-list-meta" data-tai-today-closed-empty>Nothing closed today.</p> : <>
          <div className="tai-today-counts" data-tai-today-closed-counts>{OUTCOME_ORDER.filter(k => closedToday.counts[k]).map(k =>
            <Badge key={k} tone={OUTCOME_TONE[k]} data-tai-closed-count={k}>{outcomeCountWord(k, closedToday.counts[k]!)}</Badge>)}</div>
          <DetailPill title={`Show all ${closedToday.list.length}`} data-tai-today-closed-all>
            <ul className="ui-list">{closedToday.list.map(l => <li key={l.id} className="ui-list-row" data-tai-closed-loop={l.id}>
              <div><div className="ui-list-title">{l.what}</div><p className="ui-list-meta">{loopWhy(l)}</p></div>
              <Badge tone={OUTCOME_TONE[l.outcome ?? 'unknown']} data-tai-loop-outcome={l.outcome ?? 'unknown'}>{LOOP_OUTCOME_WORD[l.outcome ?? 'unknown']}</Badge>
            </li>)}</ul>
          </DetailPill>
        </>}
      </Surface>
    </>} />
  </div>;
}

/** One row of Needs you: its kind, the title, where it came from, one main and one quiet action, "Why" on demand, and
 *  any other action under "More". */
function NeedRow({ n, note, busy, onDone, onDismissJob, onRemind, onAccept, onNotNow, onAct }: { n: NeedItem; note?: string; busy: boolean; onDone: (loopId: string) => void; onDismissJob: (jobId: string) => void; onRemind: () => void; onAccept: (s: Suggestion) => void; onNotNow: (s: Suggestion) => void; onAct: (f: Finding, a: FindingAction) => void }) {
  let main: ReactElement | null = null, quiet: ReactElement | null = null, why = '';
  const more: ReactElement[] = [];
  if (n.kind === 'yours' && n.loop) {
    const l = n.loop, s = n.suggestion;
    why = loopWhy(l);
    const doneBtn = <Button key="done" size="sm" variant={s ? 'secondary' : 'primary'} data-tai-loop-done onClick={() => onDone(l.id)}>Done</Button>;
    const remindBtn = <Button key="remind" size="sm" variant={s ? 'secondary' : 'quiet'} data-tai-need-remind onClick={onRemind}>Remind me</Button>;
    if (s) {
      // A job a restart interrupted: running it again is the main action; Done, Remind me and the board's Dismiss stay here.
      main = <Button size="sm" variant="primary" data-tai-suggestion-accept onClick={() => onAccept(s)}>{acceptWord(s)}</Button>;
      quiet = <Button size="sm" variant="quiet" data-tai-suggestion-later onClick={() => onNotNow(s)}>Not now</Button>;
      more.push(doneBtn, remindBtn);
      if (s.action.kind === 'rerun-job') { const jobId = s.action.jobId; more.push(<Button key="dismiss" size="sm" variant="secondary" data-tai-job-dismiss onClick={() => { onDismissJob(jobId); onDone(l.id); }}>Dismiss the job</Button>); }
      why = `${why} ${suggestionWhy(s)}`;
    } else { main = doneBtn; quiet = remindBtn; }
  } else if (n.kind === 'suggestion' && n.suggestion) {
    const s = n.suggestion;
    why = suggestionWhy(s);
    main = <Button size="sm" variant="primary" data-tai-suggestion-accept onClick={() => onAccept(s)}>{acceptWord(s)}</Button>;
    quiet = <Button size="sm" variant="quiet" data-tai-suggestion-later onClick={() => onNotNow(s)}>Not now</Button>;
  } else if (n.kind === 'idea' && n.finding) {
    const f = n.finding, acts = ACTION_ORDER.filter(a => f.actions.includes(a)), first = acts.find(a => a !== 'dismiss') ?? acts[0];
    why = proposalWhy(f);
    const btn = (a: FindingAction, variant: 'primary' | 'secondary' | 'quiet') => <Button key={a} size="sm" variant={variant} disabled={busy} data-tai-proposal-action={a} onClick={() => onAct(f, a)}>{PROPOSAL_ACTION_LABEL[a]}</Button>;
    if (first) main = btn(first, 'primary');
    if (acts.includes('dismiss') && first !== 'dismiss') quiet = btn('dismiss', 'quiet');
    for (const a of acts) if (a !== first && a !== 'dismiss') more.push(btn(a, 'secondary'));
  }
  return <li className="ui-list-row tai-need" data-tai-need={n.id} data-kind={n.kind} {...(n.loop ? { 'data-tai-loop': n.loop.id, 'data-state': n.loop.state } : {})} {...(n.suggestion ? { 'data-tai-suggestion': n.suggestion.id } : {})} {...(n.finding ? { 'data-tai-proposal': n.finding.id } : {})}>
    <div>
      <div className="ui-list-title"><Badge data-tai-need-kind={n.kind}>{NEED_KIND_WORD[n.kind]}</Badge> {n.title}</div>
      <div className="ui-list-meta" data-tai-need-from>{n.from}{n.finding && n.finding.evidence.length > 0 && <> · Evidence: <EvidenceLinks f={n.finding} /></>}</div>
      {note && <div className="ui-list-meta" role="status" data-tai-need-note>{note}</div>}
    </div>
    <ButtonRow>
      {main}{quiet}
      <DetailPill title="Why" data-tai-need-why><p className="ui-list-meta">{why}</p></DetailPill>
      {more.length > 0 && <DetailPill title="More" data-tai-need-more><ButtonRow>{more}</ButtonRow></DetailPill>}
    </ButtonRow>
  </li>;
}

function EvidenceLinks({ f }: { f: Finding }) {
  return <span data-tai-proposal-evidence>{f.evidence.map((e, i) => <span key={`${e.kind}:${e.ref}`}>{i > 0 ? ' · ' : ''}{
    e.kind === 'job'
      ? <Button size="sm" variant="quiet" data-tai-evidence="job" disabled={!hubRowActions()} onClick={() => hubRowActions()?.open(e.ref)}>{evidenceLabel(e)}</Button>
      : e.url ? <a href={e.url} target="_blank" rel="noreferrer" data-tai-evidence={e.kind}>{evidenceLabel(e)}</a> : <span data-tai-evidence={e.kind}>{evidenceLabel(e)}</span>
  }</span>)}</span>;
}

/** One moment of Your day. Its kind is in its words and its marker's shape (data-kind), never colour alone. */
function DayItem({ r }: { r: DayRow }) {
  return <li className="tai-day-row" data-day-kind={r.kind} data-ahead={r.ahead || undefined}>
    <span className="tai-day-time">{clockWord(r.at)}</span>
    <span className="tai-day-mark" data-kind={r.kind} aria-hidden="true" />
    <span className="tai-day-body">
      <span className="tai-day-text">{r.text}{r.badge && <> <Badge tone={r.badgeTone} data-tai-day-badge>{r.badge}</Badge></>}</span>
      {r.note && <span className="ui-list-meta">{r.note}</span>}
    </span>
  </li>;
}
