// ── TaiToday.tsx (v6.8.7.4 Gate 6) — Today: the first thing shown when TAI's area opens ──
// Today's brief (built only when asked), what is still open, suggestions, what TIA is working on, and what happened since
// last time. Built from the shared blocks. TIA keeps an eye on things only while LocAI is open, and this page says so.
// Nothing here is built or read on its own except the stored standing state (loops and board notes). Mail is only ever
// the count text the board already holds.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Badge, Button, ButtonRow, DetailPill, PageColumns, Surface, SurfaceHead } from './ui';
import { TaiJobs } from './TaiJobs';
import { standingCount, standingStateGet, standingStatePatch, type BoardNote, type LoopOutcome, type OpenLoop } from '../utils/tai/standing/client';
import { closeLoop, LOOP_OUTCOME_WORD, loopWhy, MAX_SUGGESTIONS, stillOnYourList, SUGGESTION_RULES, sinceLooked, type Suggestion } from '../utils/tai/standing/board';
import { acceptSuggestion, dismissSuggestionKind, lastBeat, subscribeBeat } from '../utils/tai/standing/live';
import type { BriefSection, MorningBrief } from '../utils/tai/triggers/brief';
import { evidenceLabel, openProposals, proposalWhy, type Finding, type FindingAction } from '../utils/tai/analyst/finding';
import { findingsNow, findingsRevision, loadAnalyst, subscribeFindings } from '../utils/tai/analyst/store';
import { actOnProposal, liveActionHost, type ActionHost } from '../utils/tai/analyst/actions';
import { hubRowActions } from '../utils/tai/controls/seam';

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?(AM|PM)$/i, (_m, p: string) => ` ${p.toLowerCase()}`);
export const LOOP_OWNER_WORD: Readonly<Record<OpenLoop['owner'], string>> = { tai: 'TIA is doing this', ty: 'Yours' };
export const LOOP_SOURCE_WORD: Readonly<Record<OpenLoop['from'], string>> = { job: 'from a conversation', noticed: 'noticed in what you said', minutes: 'from minutes TIA took', 'unfinished-job': 'interrupted by a restart' };
/** v6.8.8.6 session 2 (Gate A8): a closed loop's outcome badge. Coloured only for news: failed red, unknown amber. */
export const LOOP_OUTCOME_TONE: Readonly<Record<LoopOutcome, 'neutral' | 'bad' | 'warn'>> = { done: 'neutral', cancelled: 'neutral', failed: 'bad', unknown: 'warn', 'not-owed': 'neutral' };
/** How many closed loops Still open shows under the open ones (the rest open in a popover). */
export const CLOSED_SHOWN = 3;
const CLOSED_DAYS_MS = 7 * 86_400_000;
export const BRIEF_STATUS_WORD: Readonly<Record<BriefSection['status'], string>> = { read: '', off: 'Off, so not included.', failed: 'Didn’t work this time.', empty: 'Nothing to show.' };

export function TaiToday({ buildBrief }: { buildBrief?: () => Promise<MorningBrief> }) {
  const beat = useSyncExternalStore(subscribeBeat, lastBeat, lastBeat);
  const [loops, setLoops] = useState<OpenLoop[]>([]), [notes, setNotes] = useState<BoardNote[]>([]);
  // Gate A8: when Ty last opened Today, as the launcher kept it (read once, when the page opens; then today becomes "last").
  const [seenAt, setSeenAt] = useState<number | null | undefined>(undefined);
  const [hidden, setHidden] = useState<string[]>([]);
  const [brief, setBrief] = useState<MorningBrief | null>(null), [building, setBuilding] = useState(false), [briefError, setBriefError] = useState('');
  const load = useCallback(async () => {
    try { const s = await standingStateGet(); setLoops(s.loops ?? []); setNotes(s.board ?? []); setSeenAt(prev => (prev === undefined ? s.todaySeenAt ?? null : prev)); } catch { /* the launcher is not reachable: nothing to list */ }
  }, []);
  useEffect(() => { void load(); }, [load, beat]);
  useEffect(() => { void standingStatePatch({ todaySeenAt: Date.now() }).catch(() => undefined); }, []);

  // Gate A3: only the loop Ty closed is sent; the launcher merges it by id, and his close wins over any later write.
  const done = async (id: string) => {
    try { const s = await standingStateGet(); await standingStatePatch({ loops: closeLoop(s.loops ?? [], id, Date.now()).filter(l => l.id === id) }); standingCount('loopsClosed'); } catch { /* shown again below */ }
    await load();
  };
  const now = Date.now();
  const open = loops.filter(l => l.state === 'open');
  const closed = loops.filter(l => l.state === 'closed' && now - (l.closedAt ?? 0) < CLOSED_DAYS_MS).sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0));
  // 2B (A2 item 5): a loop closed as "not something to do" (it came from a fact) is kept, but only in the closed-this-week
  // pill: it is not a row of Still open and not a line in Since last time.
  const closedRows = closed.filter(l => l.outcome !== 'not-owed').slice(0, CLOSED_SHOWN);
  const since = seenAt ?? new Date(new Date(now).setHours(0, 0, 0, 0)).getTime();
  const changes = seenAt === undefined ? [] : sinceLooked(loops, notes, since);
  const make = async () => {
    if (!buildBrief) return;
    setBuilding(true); setBriefError('');
    try { setBrief(await buildBrief()); } catch (e) { setBrief(null); setBriefError(`The brief could not be made: ${(e as Error).message}`); }
    setBuilding(false);
  };
  const suggestions: Suggestion[] = (beat?.suggestions ?? []).filter(s => !hidden.includes(s.id)).slice(0, MAX_SUGGESTIONS);
  const hide = (id: string) => setHidden(h => [...h, id]);

  return <PageColumns data-tai-today main={<>
    <Surface aria-labelledby="tai-today-watch-h">
      <SurfaceHead id="tai-today-watch-h" title="Keeping an eye on things" help="TIA keeps an eye on things only while LocAI is open." />
      <p className="ui-list-meta" data-tai-today-checked>{beat ? `Last checked ${clock(beat.at)}.` : 'Not checked yet since LocAI opened.'}</p>
    </Surface>

    <Surface aria-labelledby="tai-today-brief-h" data-tai-today-brief>
      <SurfaceHead id="tai-today-brief-h" title="Today’s brief" help="Built only when you ask, from what you’ve allowed TIA to read."
        actions={buildBrief ? <Button size="sm" variant="secondary" disabled={building} onClick={() => void make()} data-tai-today-make>{building ? 'Making it…' : brief ? 'Make it again' : 'Make today’s brief'}</Button> : undefined} />
      {briefError && <p className="ui-alert" role="alert">{briefError}</p>}
      {!brief && !briefError && <p className="ui-list-meta">Not made yet.</p>}
      {brief && <div data-tai-today-brief-body>
        {brief.sections.map(s => <div key={s.id} data-tai-brief-section={s.id} data-status={s.status}>
          <div className="ui-list-title">{s.title}</div>
          {BRIEF_STATUS_WORD[s.status] && <div className="ui-list-meta" data-tai-brief-status>{BRIEF_STATUS_WORD[s.status]}</div>}
          {s.lines.map((l, i) => <p key={i} className="ui-list-meta">{l}</p>)}
        </div>)}
      </div>}
    </Surface>

    <Surface aria-labelledby="tai-today-open-h" data-tai-today-open>
      <SurfaceHead id="tai-today-open-h" title="Still open" help="What TIA is doing for you, and what’s on your side. Closed ones show how they ended." />
      {!open.length && <p className="ui-list-meta" data-tai-today-open-empty>Nothing open.</p>}
      {(open.length > 0 || closedRows.length > 0) && <ul className="ui-list" data-tai-today-loops>
        {[...open, ...closedRows].map(l => <LoopRow key={l.id} l={l} onDone={done} />)}
      </ul>}
      {closed.length > closedRows.length && <DetailPill title={`All closed this week (${closed.length})`} data-tai-today-closed-all>
        <ul className="ui-list">{closed.map(l => <LoopRow key={l.id} l={l} onDone={done} />)}</ul>
      </DetailPill>}
    </Surface>

    {suggestions.length > 0 && <Surface aria-labelledby="tai-today-sugg-h" data-tai-today-suggestions>
      <SurfaceHead id="tai-today-sugg-h" title="Suggestions" help="One tap, or not now. TIA still asks before quitting anything." />
      <ul className="ui-list">
        {suggestions.map(s => <li key={s.id} className="ui-list-row" data-tai-suggestion={s.id}>
          <div><div className="ui-list-title">{s.text}</div>
            <DetailPill title="Why" data-tai-suggestion-why><p className="ui-list-meta">{suggestionWhy(s)}</p></DetailPill></div>
          <ButtonRow>
            <Button size="sm" variant="primary" data-tai-suggestion-accept onClick={() => { hide(s.id); void acceptSuggestion(s).then(load, () => undefined); }}>{s.kind === 'quit-app' ? 'Ask TIA to quit it' : s.kind === 'rerun-job' ? 'Run it again' : 'Done'}</Button>
            <Button size="sm" variant="quiet" data-tai-suggestion-later onClick={() => { hide(s.id); void dismissSuggestionKind(s.kind).catch(() => undefined); }}>Not now</Button>
          </ButtonRow>
        </li>)}
      </ul>
    </Surface>}

    <TaiProposals />

    <TaiJobs />

    <Surface aria-labelledby="tai-today-since-h" data-tai-today-since>
      <SurfaceHead id="tai-today-since-h" title="Since last time" help={seenAt ? `Since you last opened Today, ${clock(seenAt)}${new Date(seenAt).toDateString() === new Date(now).toDateString() ? '' : ` on ${new Date(seenAt).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}`}.` : 'Since this morning: this is the first time you’ve opened Today.'} />
      {!changes.length ? <p className="ui-list-meta" data-tai-today-since-empty>Nothing new.</p> : <ul className="ui-list">
        {changes.slice(0, 8).map(c => <li key={c.id} className="ui-list-row" data-tai-since-item={c.kind}>
          <div className="ui-list-title">{c.kind === 'new' ? `New: ${c.text}` : c.kind === 'closed' ? `Closed: ${c.text}` : c.text}</div>
          {c.kind === 'closed' && <Badge tone={LOOP_OUTCOME_TONE[c.outcome ?? 'unknown']} data-tai-since-outcome={c.outcome}>{LOOP_OUTCOME_WORD[c.outcome ?? 'unknown']}</Badge>}
        </li>)}
      </ul>}
      {changes.length > 8 && <DetailPill title={`Everything since then (${changes.length})`} data-tai-today-since-all>
        <ul className="ui-list">{changes.map(c => <li key={c.id} className="ui-list-row"><div className="ui-list-title">{c.kind === 'new' ? `New: ${c.text}` : c.kind === 'closed' ? `Closed: ${c.text} (${LOOP_OUTCOME_WORD[c.outcome ?? 'unknown']})` : c.text}</div></li>)}</ul>
      </DetailPill>}
    </Surface>
  </>} />;
}

/** One loop on Still open: what, whose, where from; its outcome once closed; why it is here, on demand. */
function LoopRow({ l, onDone }: { l: OpenLoop; onDone: (id: string) => void }) {
  const ask = stillOnYourList(l, Date.now());   // 2B (A2 item 7): the "Done with it?" offer is on its own row, not a suggestion
  return <li className="ui-list-row" data-tai-loop={l.id} data-state={l.state}>
    <div>
      <div className="ui-list-title">{l.what}</div>
      <div className="ui-list-meta">{LOOP_OWNER_WORD[l.owner]} · {LOOP_SOURCE_WORD[l.from]}{ask && <span data-tai-loop-ask> · Still on your list after three days. Done with it?</span>}</div>
      <DetailPill title="Why it’s here" data-tai-loop-why><p className="ui-list-meta">{loopWhy(l)}</p></DetailPill>
    </div>
    {l.state === 'open'
      ? <ButtonRow><Button size="sm" variant="quiet" data-tai-loop-done onClick={() => void onDone(l.id)}>Done</Button></ButtonRow>
      : <Badge tone={LOOP_OUTCOME_TONE[l.outcome ?? 'unknown']} data-tai-loop-outcome={l.outcome ?? 'unknown'}>{LOOP_OUTCOME_WORD[l.outcome ?? 'unknown']}</Badge>}
  </li>;
}
/** Why a suggestion is offered: its row in the fixed table (what it uses, and when it is offered). */
const suggestionWhy = (s: Suggestion) => { const r = SUGGESTION_RULES.find(x => x.kind === s.kind); return r ? `Offered when ${r.when}. It uses: ${r.uses}.` : ''; };

/* ── v6.8.8 Gate A — TIA's proposals: what she found while the Mac was idle (analyst/cleanup.ts) ──────────────────────
   Each shows its evidence as links and only the actions that fit. None starts a job or writes to GitHub: Work Queue opens
   on the issue, the New ticket sheet opens prefilled (Ty presses Create), or a Hub draft opens (Ty runs it). */
export const PROPOSAL_ACTION_LABEL: Readonly<Record<FindingAction, string>> = {
  'open-in-work-queue': 'Open in Work Queue', 'file-as-ticket': 'File as a ticket', 'make-draft-job': 'Make a draft job', dismiss: 'Dismiss',
};
const ACTION_ORDER: readonly FindingAction[] = ['open-in-work-queue', 'make-draft-job', 'file-as-ticket', 'dismiss'];
function EvidenceLinks({ f }: { f: Finding }) {
  return <span data-tai-proposal-evidence>{f.evidence.map((e, i) => <span key={`${e.kind}:${e.ref}`}>{i > 0 ? ' · ' : ''}{
    e.kind === 'job'
      ? <Button size="sm" variant="quiet" data-tai-evidence="job" disabled={!hubRowActions()} onClick={() => hubRowActions()?.open(e.ref)}>{evidenceLabel(e)}</Button>
      : e.url ? <a href={e.url} target="_blank" rel="noreferrer" data-tai-evidence={e.kind}>{evidenceLabel(e)}</a> : <span data-tai-evidence={e.kind}>{evidenceLabel(e)}</span>
  }</span>)}</span>;
}
export function TaiProposals({ host }: { host?: ActionHost } = {}) {
  useSyncExternalStore(subscribeFindings, findingsRevision, findingsRevision);
  useEffect(() => { void loadAnalyst(); }, []);
  const [notes, setNotes] = useState<Record<string, string>>({}), [status, setStatus] = useState(''), [busy, setBusy] = useState<string | null>(null);
  const proposals = openProposals(findingsNow());
  const act = async (f: Finding, a: FindingAction) => {
    setBusy(f.id);
    try {
      const r = await actOnProposal(f, a, host ?? await liveActionHost());
      if (r.ok) { setStatus(r.text); setNotes(n => { const { [f.id]: _gone, ...rest } = n; return rest; }); } else setNotes(n => ({ ...n, [f.id]: r.text }));
    } catch (e) { setNotes(n => ({ ...n, [f.id]: `That didn’t work: ${(e as Error).message}` })); }
    setBusy(null);
  };
  return <Surface aria-labelledby="tai-today-proposals-h" data-tai-today-proposals>
    <SurfaceHead id="tai-today-proposals-h" title="TIA’s proposals" help="What TIA noticed in GitHub and the Hub’s job history while the Mac was idle. Nothing happens until you choose." />
    {status && <p className="ui-list-meta" role="status" data-tai-proposals-status>{status}</p>}
    {!proposals.length ? <p className="ui-list-meta" data-tai-proposals-empty>Nothing to propose right now.</p> : <ul className="ui-list">
      {proposals.map(f => <li key={f.id} className="ui-list-row" data-tai-proposal={f.id} data-kind={f.kind}>
        <div>
          <div className="ui-list-title">{f.title}</div>
          <div className="ui-list-meta">{f.summary}</div>
          <div className="ui-list-meta">Evidence: <EvidenceLinks f={f} /></div>
          <DetailPill title="Why" data-tai-proposal-why><p className="ui-list-meta">{proposalWhy(f)}</p></DetailPill>
          {notes[f.id] && <div className="ui-list-meta" role="status" data-tai-proposal-note>{notes[f.id]}</div>}
        </div>
        <ButtonRow>{ACTION_ORDER.filter(a => f.actions.includes(a)).map(a =>
          <Button key={a} size="sm" variant={a === 'dismiss' ? 'quiet' : a === ACTION_ORDER.find(x => f.actions.includes(x)) ? 'primary' : 'secondary'} disabled={busy === f.id} data-tai-proposal-action={a} onClick={() => void act(f, a)}>{PROPOSAL_ACTION_LABEL[a]}</Button>)}
        </ButtonRow>
      </li>)}
    </ul>}
  </Surface>;
}
