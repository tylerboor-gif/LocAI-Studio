// ── HubThreadView.tsx (v6.8.7.5 Gate 2) — THE CONVERSATION ON SCREEN ─────────
//
// One component, four placements: the Job tab (the whole conversation), the
// Room (Crew tab), the Dock (beside the Board) and the Peek (on the face of the
// worker popover and the Task Inspector). It renders `jobThread(job)` filtered
// to everyone, one member or one task, with one reply box and three buttons:
// Send after turn · Steer now · Ask now.
//
// Every button calls hubCommands; whether a button is live, and why not, comes
// from the same place (hubJobActions via `commands.state`). This file decides
// nothing about what is allowed.

import { noChangeTask } from '../utils/hubCiLane';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { HubEngineDeps, HubJob, HubRole } from '../utils/hub';
import { executionRoleForTask, isJobBusy, ciWaitOf, ciWaitLine } from '../utils/hub';
import { hubCommands, type HubCommands } from '../utils/hubCommands';
import { jobThread, midTurnRoleIds, waitingOnOwner, type SayMode, type ThreadEntry, type ThreadEntryStatus, type ThreadFilter } from '../utils/hubThread';
import { defaultRecipient, foldPassingChecks, passedLine, sendReason, verificationDecision, type VerificationDecision } from '../utils/hubNextStep';
import { NextRing } from './HubShell';
import { PROOF_WORD, PROOF_MEANING } from '../utils/hubProof';
import { Button, Surface, TextArea } from './ui';
import { draftPrOffer, isFollowingBuild } from '../utils/hubBuild';
import { AttachFiles, HeldFiles, useFileDrop, usePendingFiles } from './HubAttach';
import { attachWaitsForGo } from '../utils/hubJobFiles';
import { SecondOpinionCard } from './HubSecondOpinion';
import { SaveProcedureCard } from './HubProcedures';
import type { OpinionChoice } from '../utils/hubSecondOpinion';

export type ThreadSize = 'job' | 'room' | 'dock' | 'peek';
const ButtonRowLite = ({ children }: { children: ReactNode }) => <div className="hub-thread-send">{children}</div>;
const PEEK_ENTRIES = 4;
const FOLD_LINES = 3;

const STATUS_WORD: Partial<Record<ThreadEntryStatus, string>> = {
  pass: 'Pass', fail: 'Fail', 'not-run': 'Not run', working: 'Working', done: 'Done', blocked: 'Blocked', stopped: 'Stopped',
  waiting: 'Waiting on you', steering: 'Steering…', queued: 'Queued for the next turn', delivered: 'Delivered', answered: 'Answered', closed: 'Closed',
};
const MODES: Array<{ mode: SayMode; label: string; help: string }> = [
  { mode: 'queue', label: 'Send after turn', help: 'Arrives at the start of this member\'s next turn.' },
  { mode: 'steer', label: 'Steer now', help: 'Reaches the member inside the turn it is working on, at its next tool call.' },
  { mode: 'ask', label: 'Ask now', help: 'A short side question. The member answers without tools and without changing any file.' },
];

/** "Waiting on you" — one mark, used on the member, the task, the Crew tab and the job list. */
export function WaitingMark({ count, className }: { count?: number; className?: string }) {
  return <span className={`hub-waiting ${className ?? ''}`} data-waiting-on-you title="A crew member asked you a question and is waiting for your answer.">Waiting on you{count && count > 1 ? ` · ${count}` : ''}</span>;
}

function who(job: HubJob, from: string): string {
  return from === 'owner' ? 'You' : from === 'locai' ? 'LocAI' : job.roles.find(r => r.id === from)?.name ?? from;
}

function FoldedText({ text, id }: { text: string; id: string }) {
  const [open, setOpen] = useState(false);
  const lines = text.split('\n');
  const long = lines.length > FOLD_LINES || text.length > 320;
  const shown = open || !long ? text : lines.slice(0, FOLD_LINES).join('\n').slice(0, 320);
  return (
    <div className="hub-thread-text" data-thread-text={id}>
      <span>{shown}{!open && long ? '…' : ''}</span>
      {long && <Button variant="quiet" size="sm" className="hub-thread-more" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? 'Show less' : 'Show all'}</Button>}
    </div>
  );
}

function Entry({ job, entry, onAnswer, onOpenPrompt, next, body, onWatch, onOpenDraftPr, onCarry, carryCost }: { /** Gate 7 — ask again for the draft pull request after its dialog was refused. */ onOpenDraftPr?: () => Promise<string | undefined>; /** v6.8.8.5 session 4 (Gate F2) */ onCarry?: () => Promise<string | undefined>; /** v6.8.8.5 session 5 (X4): the planning turn the Carry press pays for, shown before it is pressed. */ carryCost?: string; onWatch?: (criterionId: string) => void; job: HubJob; entry: ThreadEntry; onAnswer: (questionId: string, text: string) => string | undefined; onOpenPrompt?: (taskId: string) => void; next?: boolean; /** Gate 4 — a richer body for this entry (the current plan as one reply). */ body?: ReactNode }) {
  const [answer, setAnswer] = useState('');
  const [problem, setProblem] = useState<string>();
  const oneLine = entry.kind === 'check' || entry.kind === 'acceptance';
  const send = () => { const reason = onAnswer(entry.id, answer); setProblem(reason); if (!reason) setAnswer(''); };
  const [asking, setAsking] = useState(false);
  return (
    <li className={`hub-thread-entry k-${entry.kind} ${entry.from === 'owner' ? 'from-owner' : ''} ${entry.status ? `st-${entry.status}` : ''}`} data-thread-entry={entry.kind} data-entry-status={entry.status}>
      <div className="hub-thread-line">
        <span className="hub-thread-who">{who(job, entry.from)}</span>
        <span className="hub-thread-title">{entry.title}</span>
        {/* Gate 5 — a passed check says HOW it passed: Rehearsed (stand-in host, $0) or Proven live (your real accounts). */}
        {entry.status && <span className={`hub-thread-status st-${entry.status}`} data-thread-status={entry.status} data-proof={entry.evidence?.proof} title={entry.evidence?.proof ? PROOF_MEANING[entry.evidence.proof] : undefined}>{entry.evidence?.proof ? PROOF_WORD[entry.evidence.proof] : STATUS_WORD[entry.status]}</span>}
        {oneLine && entry.text && <span className="hub-thread-detail" title={entry.text}>{entry.text.split('\n')[0]}</span>}
        {entry.promptRef && onOpenPrompt && <Button variant="quiet" size="sm" data-thread-prompt={entry.promptRef.taskId} title="Exactly what LocAI told this member for this task." onClick={() => onOpenPrompt(entry.promptRef!.taskId)}>Prompt</Button>}
      </div>
      {!!entry.chips?.length && (
        <div className="hub-thread-chips" aria-label="Tool calls">
          {entry.chips.map((c, i) => <span key={i} className={`hub-thread-chip ${c.ok ? '' : 'bad'}`} data-thread-chip={c.label} title={`${c.detail || c.label}${c.ok ? '' : ' — did not succeed'}`}>{c.label}</span>)}
        </div>
      )}
      {body ?? (!oneLine && entry.text && <FoldedText text={entry.text} id={entry.id} />)}
      {!!entry.evidence?.lines.length && <CheckEvidence evidence={entry.evidence} onWatch={onWatch} />}
      {/* Gate 7 — the draft pull request opens in GitHub; LocAI never merges it. */}
      {entry.link && <a className="hub-thread-link" data-thread-link={entry.kind} href={entry.link.href} target="_blank" rel="noreferrer">{entry.link.label}</a>}
      {entry.action === 'open-draft-pr' && onOpenDraftPr && !job.build?.pr && (
        <div className="hub-thread-answer">
          <Button variant="secondary" size="sm" data-open-draft-pr disabled={asking} title="Prepare the draft pull request again. macOS shows its exact title and body for your approval; nothing is merged." onClick={() => { setAsking(true); void onOpenDraftPr().then(reason => { setProblem(reason); setAsking(false); }); }}>{asking ? 'Waiting for the macOS dialog…' : 'Open draft PR…'}</Button>
          {problem && <span className="hub-thread-problem" role="status">{problem}</span>}
        </div>
      )}
      {/* v6.8.8.5 session 4 (Gate F2): a new job, on the folder as it is now, carries this change onto the target's tip. */}
      {entry.action === 'carry-onto-new-tip' && onCarry && !job.carriedTo && (
        <div className="hub-thread-answer">
          <Button variant="secondary" size="sm" data-carry-onto-new-tip disabled={asking} title={`Starts a new job on the folder as it is now (pull first): the same crew, this change attached. This press pays for its planning turn only (${carryCost ?? 'estimate pending'}); the work itself waits for its own sheet and your Go. This draft stays as it is.`} onClick={() => { setAsking(true); void onCarry().then(reason => { setProblem(reason); setAsking(false); }); }}>{asking ? 'Starting…' : `Carry onto the new tip… · plan ${carryCost ?? 'estimate pending'}`}</Button>
          {problem && <span className="hub-thread-problem" role="status">{problem}</span>}
        </div>
      )}
      {entry.kind === 'question' && entry.status === 'waiting' && (
        <div className="hub-thread-answer" data-thread-answer={entry.id}>
          <TextArea width="full" rows={2} aria-label={`Your answer to ${who(job, entry.from)}`} placeholder="Your answer…" value={answer} onChange={e => setAnswer(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }} />
          <NextRing on={!!next} kind="answer"><Button variant="primary" size="sm" data-thread-answer-send onClick={send}>Answer</Button></NextRing>
          {problem && <span className="hub-thread-problem" role="status">{problem}</span>}
        </div>
      )}
    </li>
  );
}

/* Gate 5 — under one acceptance line: its steps and what the host observed; "Watch this check" replays it in the open viewer. */
function CheckEvidence({ evidence, onWatch }: { evidence: NonNullable<ThreadEntry['evidence']>; onWatch?: (criterionId: string) => void }) {
  const [open, setOpen] = useState(false);
  const mark = { done: '·', held: '✓', differed: '✕', stopped: '✕', 'not-reached': '–' } as const;
  return (
    <div className="hub-thread-evidence" data-check-evidence={evidence.criterionId}>
      <Button variant="quiet" size="sm" aria-expanded={open} data-evidence-toggle onClick={() => setOpen(o => !o)}>{open ? 'Hide the steps' : `Show the ${evidence.lines.length} step${evidence.lines.length === 1 ? '' : 's'}`}</Button>
      {evidence.canWatch && onWatch && <Button variant="quiet" size="sm" data-watch-check={evidence.criterionId} title="Replay this check in the artifact, one step at a time, at a speed you can follow. It does not change the result." onClick={() => onWatch(evidence.criterionId)}>Watch this check</Button>}
      {open && <ol className="hub-evidence">{evidence.lines.map(l => (
        <li key={l.step} data-evidence-step={l.state}><span className="hub-evidence-step">{mark[l.state]} {l.step}. {l.text}</span>{(l.observed || l.state === 'not-reached' || l.state === 'stopped') && <span className="hub-evidence-seen">{l.observed ?? (l.state === 'stopped' ? 'stopped here' : 'not reached')}</span>}</li>
      ))}</ol>}
    </div>
  );
}

/* Gate 3b — two or more passing checks in a row read as one line; Show lists them. */
function PassedChecks({ job, entries, onOpenPrompt, onWatch }: { job: HubJob; entries: ThreadEntry[]; onOpenPrompt?: (taskId: string) => void; onWatch?: (criterionId: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="hub-thread-entry k-passed st-pass" data-thread-entry="passed" data-passed-count={entries.length}>
      <div className="hub-thread-line">
        <span className="hub-thread-who">LocAI</span>
        <span className="hub-thread-title">{passedLine(entries.length)}</span>
        <Button variant="quiet" size="sm" aria-expanded={open} data-passed-toggle onClick={() => setOpen(o => !o)}>{open ? 'Hide' : 'Show'}</Button>
      </div>
      {open && <ol className="hub-thread-list is-nested">{entries.map(e => <Entry key={e.id} job={job} entry={e} onAnswer={() => undefined} onOpenPrompt={onOpenPrompt} onWatch={onWatch} />)}</ol>}
    </li>
  );
}

/* Gate 3b — the job paused because its checks failed: the thread ends with your three choices. */
export function DecisionCard({ job, decision, commands, onOpenArtifact }: { job: HubJob; decision: VerificationDecision; commands: HubCommands; onOpenArtifact?: (artifactId: string) => void }) {
  const [problem, setProblem] = useState<string>();
  const act = (r: { ok: boolean; reason?: string }) => setProblem(r.ok ? undefined : r.reason);
  return (
    <li className="hub-thread-entry k-decision" data-decision-card={decision.taskId} tabIndex={-1}>
      <Surface level={2} as="div" className="hub-decision">
      <div className="hub-decision-sentence" role="status">{decision.sentence}.</div>
      <div className="hub-decision-actions" role="group" aria-label="Your decision">
        {decision.recheck && <Button variant="primary" size="sm" data-decision="recheck" disabled={!decision.recheck.enabled} title={decision.recheck.reason ?? 'A check was blocked for a reason outside the artifact (a refused call, a cut-off reviewer). Run the unjudged checks again on the saved output; paid.'}
          onClick={() => act(commands.recheck(job.id, decision.taskId))}>Run the checks again · {decision.recheck.estimate}</Button>}
        {/* v6.8.8.5 Gate L (L5): a writer that changed nothing closes at no cost first; a paid repair is the second choice. */}
        {decision.noChange && <Button variant="primary" size="sm" data-decision="close-no-change" title="Close the job: there is nothing to change. No model is called and nothing is pushed."
          onClick={() => act(commands.closeNoChange(job.id))}>Close · nothing to change</Button>}
        <Button variant={decision.recheck || decision.noChange ? 'secondary' : 'primary'} size="sm" data-decision="repair" disabled={!decision.repair.enabled} title={decision.repair.reason ?? 'Queue a scoped repair for the failing checks under the approved plan.'}
          onClick={() => act(commands.repairAgain(job.id, decision.taskId))}>Repair again · {decision.repair.estimate}</Button>
        {decision.allowMore && <Button variant="primary" size="sm" data-decision="allow-more" title={`Raises Repairs to ${decision.allowMore.value} for this job and repairs again from what CI said.`}
          onClick={() => act(commands.allowOneMoreRepair(job.id, decision.taskId))}>{decision.allowMore.label}</Button>}
        {!decision.noChange && <Button variant="secondary" size="sm" data-decision="accept-anyway" disabled={!decision.acceptAnyway.enabled} title={decision.acceptAnyway.reason ?? 'Accept the output as it is. The failed checks stay on the record.'}
          onClick={() => act(commands.acceptAnyway(job.id, decision.taskId))}>Accept anyway</Button>}
        {decision.artifactId && onOpenArtifact && <Button variant="quiet" size="sm" data-decision="open" onClick={() => onOpenArtifact(decision.artifactId!)}>Open artifact</Button>}
      </div>
      {(!decision.repair.enabled && decision.repair.reason) && <p className="hub-thread-why" data-decision-why>{decision.repair.reason}</p>}
      {(!decision.noChange && !decision.acceptAnyway.enabled && decision.acceptAnyway.reason) && <p className="hub-thread-why" data-decision-why>{decision.acceptAnyway.reason}</p>}
      {problem && <p className="hub-thread-problem" role="status">{problem}</p>}
      </Surface>
    </li>
  );
}

export function HubThreadView({ job, engine, size, scope = {}, title, onPin, onUnpin, onOpenPrompt, onOpenArtifact, renderPlan, onWatchCheck, secondOpinionChoices }: {
  /** v6.8.7.5 Gate 9 — the models you can pick for a second opinion on the plan (Job tab only). */
  secondOpinionChoices?: readonly OpinionChoice[];
  job: HubJob; engine: HubEngineDeps; size: ThreadSize;
  /** Everyone ({}), one member ({ roleId }) or one task ({ taskId }). */
  scope?: ThreadFilter; title?: string;
  /** Peek only: move this thread into the Board's right column. */
  onPin?: () => void;
  /** Dock only: put the right column back. */
  onUnpin?: () => void;
  onOpenPrompt?: (taskId: string) => void;
  /** Gate 3b — the decision card's Open artifact. */
  onOpenArtifact?: (artifactId: string) => void;
  /** Gate 4 — small and medium jobs: the current plan arrives as one reply (plan, cost, crew, plan check, Go). */
  renderPlan?: () => ReactNode;
  /** Gate 5 — "Watch this check": replay one acceptance check in the open viewer. */
  onWatchCheck?: (criterionId: string) => void;
}) {
  const commands = useMemo(() => hubCommands(engine), [engine]);
  const [prAsking, setPrAsking] = useState(false);
  const [prProblem, setPrProblem] = useState<string>();
  /* v6.8.8.4 session 5 (G1): opening a repository job reads what the publisher holds and brings the job back to it. */
  const [recovery, setRecovery] = useState<{ line: string; next: string }>();
  const [continuing, setContinuing] = useState(false);
  const hasBuild = !!job.build;
  useEffect(() => {
    if (size !== 'job' || !hasBuild) return;
    let live = true;
    void commands.recover(job.id).then(r => { if (live && r.recovery && (r.recovery.next !== 'none' || r.recovery.grant === 'unread')) setRecovery({ line: r.recovery.line, next: r.recovery.next }); });
    return () => { live = false; };
  }, [job.id, size, hasBuild, commands]);
  const midTurn = midTurnRoleIds(job.id);
  const ciWait = ciWaitOf(job.id);
  const all = jobThread(job, scope);
  const entries = size === 'peek' ? all.slice(-PEEK_ENTRIES) : all;
  const lead = job.roles.find(r => r.kind === 'lead') ?? (job.roles.length === 1 ? job.roles[0] : undefined);
  const scopedTask = scope.taskId ? job.tasks.find(t => t.id === scope.taskId) : undefined;
  /* Who the reply box talks to: the member this thread belongs to, else whoever is mid-turn, else the Lead (the owner
     can pick someone else). Gate 3b. */
  const fixed = scope.roleId ?? (scopedTask ? executionRoleForTask(job, scopedTask) : undefined);
  const [picked, setPicked] = useState<string>();
  useEffect(() => setPicked(undefined), [job.id, scope.roleId, scope.taskId]);
  const toId = fixed ?? (picked && job.roles.some(r => r.id === picked) ? picked : defaultRecipient(job, midTurn) ?? lead?.id);
  const to: HubRole | undefined = job.roles.find(r => r.id === toId);

  const [text, setText] = useState('');
  const [busy, setBusy] = useState<SayMode>();
  const [notice, setNotice] = useState<string>();
  const state = commands.state(job.id);
  const estimate = to && text.trim() ? commands.askEstimate(job.id, to.id, text) : undefined;
  const waiting = waitingOnOwner(job).questions.filter(q => (!scope.roleId || q.roleId === scope.roleId) && (!scope.taskId || q.taskId === scope.taskId));

  const send = async (mode: SayMode) => {
    if (!to || busy) return;
    setBusy(mode); setNotice(undefined);
    if (mode === 'ask') setText('');
    const r = await commands.say(job.id, to.id, text, mode, scope.taskId ? { taskId: scope.taskId } : {});
    setBusy(undefined);
    if (r.ok) { if (mode !== 'ask') setText(''); setNotice(mode === 'queue' ? `${to.name} gets it at the start of its next turn.` : mode === 'steer' ? `${to.name} gets it at its next tool call.` : undefined); }
    else { if (mode === 'ask') setText(t => t || text); setNotice(r.reason); }
  };
  const answer = (questionId: string, value: string) => commands.answer(job.id, questionId, value).reason;
  /* Gate 9 — attach or drop files in the reply box. Before Go they are held on this Mac; after Go this press lets the crew read them. */
  const pending = usePendingFiles((job.attachments ?? []).filter(a => !a.error));
  const drop = useFileDrop(list => void pending.add(list));
  const [attaching, setAttaching] = useState(false);
  const waitsForGo = attachWaitsForGo(job);
  const attachNow = async () => {
    setAttaching(true);
    const r = await commands.attach(job.id, pending.files);
    setAttaching(false);
    if (r.ok) { pending.clear(); setNotice(r.held ? 'Attached. Held on this Mac until you press Go.' : 'Attached. The crew may read it now.'); }
    else setNotice(r.reason);
  };
  const items = foldPassingChecks(entries);
  const nextQuestion = waitingOnOwner(job).questions[0]?.id;
  const everyone = !scope.roleId && !scope.taskId;
  const decision = everyone && (size === 'job' || size === 'room') ? verificationDecision(job, { busy: isJobBusy(job.id) }) : null;

  return (
    <section className={`hub-thread size-${size}`} data-hub-thread={size} data-thread-scope={scope.taskId ? `task:${scope.taskId}` : scope.roleId ? `member:${scope.roleId}` : 'everyone'} aria-label={title ?? 'Conversation'}>
      {(title || onPin || onUnpin) && (
        <header className="hub-thread-head">
          {title && <h3 className="hub-thread-heading">{title}</h3>}
          {!!waiting.length && <WaitingMark count={waiting.length} />}
          {onPin && <Button variant="quiet" size="sm" data-thread-pin title="Keep this conversation open beside the Board." onClick={onPin}>Pin beside the Board</Button>}
          {onUnpin && <Button variant="quiet" size="sm" data-thread-unpin title="Close this conversation and bring the Board's side column back." onClick={onUnpin}>Unpin</Button>}
        </header>
      )}
      {size === 'peek' && all.length > entries.length && <p className="hub-thread-earlier">{all.length - entries.length} earlier {all.length - entries.length === 1 ? 'entry' : 'entries'}. Pin this conversation to read all of it.</p>}
      <ol className="hub-thread-list" aria-live="polite">
        {items.map(it => it.kind === 'passed'
          ? <PassedChecks key={it.id} job={job} entries={it.entries} onOpenPrompt={onOpenPrompt} onWatch={onWatchCheck} />
          : <Entry key={it.entry.id} job={job} entry={it.entry} onAnswer={answer} onOpenDraftPr={async () => { const r = await commands.openDraftPr(job.id); return r.ok ? undefined : r.reason; }} onCarry={async () => { const r = await commands.carryOntoNewTip(job.id); return r.ok ? undefined : r.reason; }} carryCost={it.entry.action === 'carry-onto-new-tip' ? commands.carryEstimate(job.id).label : undefined} onOpenPrompt={onOpenPrompt} next={it.entry.id === nextQuestion} onWatch={onWatchCheck} body={it.entry.id === 'plan' && renderPlan && size === 'job' ? renderPlan() : undefined} />)}
        {!entries.length && <li className="hub-thread-empty">Nothing said here yet.</li>}
        {decision && <DecisionCard job={job} decision={decision} commands={commands} onOpenArtifact={onOpenArtifact} />}
        {/* Gate 9 — an optional second opinion before Go (advice only), and "Save how this was done" after you accept. */}
        {size === 'job' && secondOpinionChoices && <SecondOpinionCard job={job} commands={commands} choices={secondOpinionChoices} />}
        {size === 'job' && <SaveProcedureCard job={job} commands={commands} />}
        {/* v6.8.8.4 session 5 (G1) — reopened during or after the CI wait: what the publisher holds, and the next valid step. */}
        {size === 'job' && recovery && (recovery.next === 'recheck' || recovery.next === 'sheet' || recovery.next === 'none') && !isJobBusy(job.id) && (
          <li className="hub-thread-entry k-build" data-thread-entry="build" data-build-recovery={recovery.next}>
            <div className="hub-thread-line"><span className="hub-thread-who">LocAI</span><span className="hub-thread-title">Reopened</span></div>
            <div className="hub-thread-answer">
              <span>{recovery.line}</span>
              {recovery.next === 'recheck' && (
                <Button variant="secondary" size="sm" data-continue-build disabled={continuing} title="Runs the task's checks again on the commit already pushed: the CI run for it, then the checker's read (a paid turn), then the draft pull request. No new writing and nothing pushed again."
                  onClick={() => { setContinuing(true); void commands.continueBuild(job.id).then(r => { setContinuing(false); setRecovery(r.ok ? undefined : { line: r.reason ?? '', next: 'none' }); }); }}>{continuing ? 'Continuing…' : 'Continue from the push'}</Button>
              )}
            </div>
          </li>
        )}
        {/* Gate 7 — LocAI was restarted, or the run ended unwatched: the draft pull request is asked for here, never opened unasked. */}
        {/* v6.8.8.5 Gate L (L5): a writer that made no change pushed nothing; there is no draft to open. */}
        {size === 'job' && job.build?.grant && !job.build.pr && !noChangeTask(job) && !isJobBusy(job.id) && !isFollowingBuild(job.id) && job.tasks.some(t => t.status === 'done' || t.status === 'review') && !job.build.events.some(e => e.kind === 'pr-refused') && (
          <li className="hub-thread-entry k-build" data-thread-entry="build" data-build-pr-offer>
            <div className="hub-thread-line"><span className="hub-thread-who">LocAI</span><span className="hub-thread-title">Draft pull request</span></div>
            <div className="hub-thread-answer">
              {/* v6.8.8.4 session 5 (G5): the summary's first line: "Ready for your review" only when every required check passed. */}
              {(() => { const o = draftPrOffer(job); return o.enabled && o.summary ? <span data-draft-summary={o.caveat ? 'not-ready' : 'ready'}>{o.summary}</span> : null; })()}
              <Button variant="secondary" size="sm" data-open-draft-pr disabled={prAsking} title="Read the remote check receipts again and, if the last one passed and pushed, prepare the draft pull request. macOS shows its exact title and body for your approval; nothing is merged."
                onClick={() => { setPrAsking(true); void commands.openDraftPr(job.id).then(r => { setPrProblem(r.ok ? undefined : r.reason); setPrAsking(false); }); }}>{prAsking ? 'Waiting…' : 'Open draft PR…'}</Button>
              {prProblem && <span className="hub-thread-problem" role="status">{prProblem}</span>}
            </div>
          </li>
        )}
      </ol>
      {to ? (
        <div className={`hub-thread-reply${drop.dragging ? ' is-drop-over' : ''}`} data-thread-reply {...drop.dropProps}>
          {!fixed && job.roles.length > 1 && (
            <div className="hub-thread-to" role="group" aria-label="Send to">
              <span className="hub-thread-to-label">To</span>
              {job.roles.map(r => <Button key={r.id} variant={r.id === to.id ? 'secondary' : 'quiet'} size="sm" aria-pressed={r.id === to.id} data-thread-to={r.id} onClick={() => setPicked(r.id)}>{r.icon} {r.name}</Button>)}
            </div>
          )}
          <TextArea width="full" rows={size === 'peek' ? 2 : 3} aria-label={`Message to ${to.name}`} placeholder={`Say something to ${to.name}…`} value={text} onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send('queue'); } }} />
          <div className="hub-thread-send" role="group" aria-label={`How to send to ${to.name}`}>
            {MODES.map(m => {
              const action = state.say(to.id, m.mode);
              const empty = !text.trim();
              const why = !action.enabled ? action.reason : empty ? 'Type a message first.' : m.help;
              return (
                <Button key={m.mode} variant={m.mode === 'queue' ? 'primary' : 'secondary'} size="sm" data-thread-send={m.mode} disabled={!action.enabled || empty || !!busy} title={why} onClick={() => void send(m.mode)}>
                  {busy === m.mode && m.mode === 'ask' ? 'Asking…' : m.label}{m.mode === 'ask' && action.enabled && estimate?.label ? ` · ${estimate.label}` : ''}
                </Button>
              );
            })}
          </div>
          {size !== 'peek' && <HeldFiles job={job} onRemove={async name => (await commands.removeAttachment(job.id, name)).reason} />}
          {size !== 'peek' && (
            <AttachFiles where="thread" files={pending.files} problems={pending.problems} onAdd={list => void pending.add(list)} onRemove={pending.remove}
              note={waitsForGo ? 'They join the job as job files. The Lead may see their names; their contents stay on this Mac until you press Go.' : 'The plan is already approved: attaching lets the crew read them at once.'}
              action={<ButtonRowLite><Button variant="secondary" size="sm" data-attach-send disabled={attaching} onClick={() => void attachNow()}>{attaching ? 'Attaching…' : waitsForGo ? 'Attach to the job · held until Go' : 'Attach · the crew may read it now'}</Button></ButtonRowLite>} />
          )}
          {/* Gate 3b — a greyed button says why in plain words, beside the buttons, always (not only on hover). */}
          {(() => {
            const why = MODES.map(m => ({ m, r: sendReason(job, to.id, m.mode, midTurn, state.say(to.id, m.mode), ciWait ? ciWaitLine(ciWait) : undefined) })).filter(x => x.r);
            return why.length ? <div className="hub-thread-why" data-thread-why>{why.map(({ m, r }) => <p key={m.mode} data-thread-why-mode={m.mode}><strong>{m.label}:</strong> {r}</p>)}</div> : null;
          })()}
          {notice && <p className="hub-thread-notice" role="status" data-thread-notice>{notice}</p>}
        </div>
      ) : <p className="hub-thread-earlier">Add a crew to talk to it.</p>}
    </section>
  );
}
