// ── HubShell.tsx (v6.8.7.5 Gate 3) — the Hub's shell ─────────────────────────
//
// The header's status sentence and settings summary, the ONE primary action, the "More" sheet, the Lead review sheet
// and the "Needs you" strip. Every button that acts on a job calls `hubCommands`; buttons that only open a sheet or a
// view say so through their callback. The words and the choice of next step come from utils/hubShell.ts.

import { showBuildSheet } from './HubBuildSheet';
import { Children, isValidElement, useRef, useState, type ReactElement, type ReactNode } from 'react';
import type { HubJob } from '../utils/hub';
import type { HubCommands } from '../utils/hubCommands';
import type { MoreId, MoreItem, NeedItem, PrimaryAction } from '../utils/hubShell';
import type { VerificationDecision } from '../utils/hubNextStep';
import { fmtUsd } from '../utils/hubCost';
import { HubSheet } from './HubMissionControlUI';
import { MissionActionButton, ContextChip } from './MissionHeader';
import { Popover, TextArea, onShell } from './ui';
import { useEscape } from '../utils/hubUiHelpers';
import { ownerStops } from '../utils/hubStops';
import { opensSheetFirst, SHEET_FIRST_LABEL, SHEET_FIRST_TITLE } from '../utils/hubBuild';

// ── The header's status sentence and settings summary ────────────────────────
/* Gate 3b — the settings one-liner moved to the right rail's Job panel; the header keeps the status sentence. */
export function JobHeadline({ sentence }: { sentence: string }) {
  return (
    <div className="hub-headline" data-job-headline>
      <span className="hub-headline-status" role="status" data-job-status-sentence>{sentence}</span>
    </div>
  );
}

/** Gate 3b — the pulsing ring around the single next thing to click (a steady outline under reduced motion). */
export function NextRing({ on, kind, children }: { on: boolean; kind?: string; children: ReactNode }) {
  if (!on) return <>{children}</>;
  return <span className="hub-next is-next" data-next-step={kind}>{children}</span>;
}

// ── The one primary action ───────────────────────────────────────────────────
export interface PrimaryLabels {
  /** "est $0.12", from the plan's estimate. */
  jobEst: string;
  /** " · 🤘 Full Send" when armed, else "". */
  fullSend: string;
  approvalBlockers: number;
  runnable: { count: number; label: string };
  planRange: { low: number; high: number };
  /** Plan button wording when no Lead can plan. */
  noLead: boolean;
  direct: boolean;
  blockers: number;
  reviewLabel?: string; reviewTitle?: string;
  resumed: boolean;
}

export interface PrimaryHooks {
  /** After a command that leaves the Board as the useful view. */
  onShowBoard?: () => void;
  onReviewTask?: (taskId: string) => void;
  onOpenResult?: () => void;
  onSaved?: (r: { ok: boolean; problems?: string[]; reconcile?: string[] }) => void;
  onReopened?: () => void;
  /** The artifact the Accept step decides on. */
  resultArtifactId?: string;
  /** The open control for the result, which knows whether its bytes can be shown (Review / Open artifact). */
  openControl?: (label: string) => ReactNode;
  /** Gate 3b — "Decide": take the owner to the thread's decision card. */
  onDecide?: () => void;
  /** Gate 4 — Decide opens the choices in place: the paused task's three choices (the same ones the thread's card has). */
  decision?: VerificationDecision | null;
  /** Gate 4 — the result can only be accepted despite a warning: Accept opens "Accept anyway" in place, with the reasons. */
  acceptWarning?: { artifactId: string; reasons: string[] } | null;
  onOpenArtifact?: (artifactId: string) => void;
  /** v6.8.8.5 session 3 (Gate U): a blocked job's step opens the state pill at its Blocked section (each task's choices). */
  onShowBlocked?: () => void;
}

const alertIfRefused = (r: { ok: boolean; reason?: string }) => { if (!r.ok && r.reason && typeof window !== 'undefined') window.alert(r.reason); };

/** v6.8.8.5 session 3 (Gate U): the sentences a step on the sticky row would otherwise show beside its buttons (why the
 *  job stopped, why it waits on your call). On the row they are read in the "Needs you" pill's popover, so the row stays
 *  one line: notifications left, buttons right. */
export function rowSentences(job: HubJob, action: PrimaryAction | null, decision?: VerificationDecision | null, warning?: { reasons: string[] } | null): string[] {
  if (!action) return [];
  if (action.kind === 'resolve-stop') { const stop = ownerStops(job)[0]; return stop ? [stop.text] : []; }
  if (action.kind === 'decide' && decision) return [decision.sentence, !decision.repair.enabled ? decision.repair.reason : undefined, !decision.acceptAnyway.enabled ? decision.acceptAnyway.reason : undefined].filter((t): t is string => !!t);
  if (action.kind === 'accept-result' && warning && action.enabled) return warning.reasons;
  /* a step that is a statement (a grant to renew, nothing that can run) says its reason there too */
  if ((action.kind === 'renew-grant' || action.kind === 'run-blocked') && action.reason) return [action.reason];
  return [];
}

export function JobPrimary({ pulse = false, ...props }: { job: HubJob; action: PrimaryAction | null; labels: PrimaryLabels; commands: HubCommands; hooks: PrimaryHooks; pulse?: boolean; /** on the sticky row: sentences go to the Needs-you popover */ onRow?: boolean }) {
  const button = primaryButton(props);
  return button ? <NextRing on={pulse} kind={props.action?.kind}>{button}</NextRing> : null;
}

function primaryButton({ job, action, labels, commands, hooks, onRow = false }: { job: HubJob; action: PrimaryAction | null; labels: PrimaryLabels; commands: HubCommands; hooks: PrimaryHooks; onRow?: boolean }) {
  if (!action) return null;
  const off = !action.enabled;
  switch (action.kind) {
    case 'cancel-planning':
      return <MissionActionButton className="btn btn-danger" data-stop-job data-primary-action="stop" title="Cancel the Lead's planning turn." onClick={() => alertIfRefused(commands.stop(job.id))}>■ Cancel planning</MissionActionButton>;
    case 'stop':
      return <MissionActionButton className="btn btn-danger" data-stop-job data-primary-action="stop" disabled={off} title={action.reason ?? 'Abort every in-flight turn now and stop the job. Tokens already spent are spent; tasks, evidence and artifacts are kept.'} onClick={() => alertIfRefused(commands.stop(job.id))}>■ Stop job</MissionActionButton>;
    case 'reopen':
      return <MissionActionButton className="btn btn-primary" data-reopen-job data-primary-action="reopen" disabled={off} title="Return this stopped job to a plan you can approve. Nothing runs until you approve it."
        onClick={() => { const r = commands.reopen(job.id); alertIfRefused(r); if (r.ok) hooks.onReopened?.(); }}>↻ Reopen job</MissionActionButton>;
    case 'save-plan':
      return <MissionActionButton className="btn btn-primary" data-save-plan data-primary-action="save-plan" title="Keep exactly what you edited. No Lead call, no cost. Approval is required again."
        onClick={() => { const r = commands.savePlan(job.id); hooks.onSaved?.(r); hooks.onShowBoard?.(); }}>✓ Save Plan</MissionActionButton>;
    case 'plan-again':
      return <MissionActionButton className="btn btn-primary" data-primary-action="plan" disabled={off} title={action.reason ?? 'Plan from the edited goal, crew and settings. No work runs until you approve it.'}
        onClick={() => { hooks.onShowBoard?.(); alertIfRefused(commands.plan(job.id)); }}>◆ Plan with Lead</MissionActionButton>;
    case 'go':
      return <GoInPlace job={job} commands={commands} disabled={off}
        title={action.reason ? `Approval blocked: ${action.reason}` : opensSheetFirst(job) ? SHEET_FIRST_TITLE : `Approve this plan and run it under standing consent. ${labels.jobEst} at list price.`}
        /* Gate 3b — the button says what the status says: "Plan ready · waiting for your Go" → "Go · est $0.24".
           v6.8.8.4 Gate D: on a repository job whose sheet is not approved yet, it says the press opens the sheet. */
        label={labels.approvalBlockers ? `Go · ${labels.approvalBlockers} blocker${labels.approvalBlockers === 1 ? '' : 's'} first` : opensSheetFirst(job) ? SHEET_FIRST_LABEL : `Go · ${labels.jobEst}${labels.fullSend}`} />;
    case 'run':
      return <MissionActionButton className="btn btn-primary" data-run-job data-primary-action="go" disabled={off}
        title={action.reason ?? `Continue under the existing consent: ${labels.runnable.count} runnable task${labels.runnable.count === 1 ? '' : 's'}, est ${labels.runnable.label}.`}
        onClick={() => alertIfRefused(commands.go(job.id))}>
        {labels.resumed ? '▶ Resume' : '▶ Run'} {labels.runnable.count} task{labels.runnable.count === 1 ? '' : 's'} · est {labels.runnable.label}
      </MissionActionButton>;
    case 'run-blocked':
      /* v6.8.8.5 session 3 (Gate U): a blocked job has one clear next step, enabled: it opens the Blocked section, where
         each blocked task says why and offers its choices. Only "Nothing to run" stays a disabled statement. */
      if (labels.blockers && hooks.onShowBlocked) return <MissionActionButton className="btn btn-primary" data-run-blocked data-show-blocked data-primary-action="blocked"
        title={`${action.reason ?? ''} Opens the Blocked section: each blocked task says why and what you can do.`.trim()} onClick={() => hooks.onShowBlocked?.()}>
        Resolve {labels.blockers} blocked task{labels.blockers === 1 ? '' : 's'}
      </MissionActionButton>;
      return <MissionActionButton className="btn btn-ghost" data-run-blocked data-primary-action="go" disabled title={action.reason}>
        {labels.blockers ? `Resolve ${labels.blockers} blocked task${labels.blockers === 1 ? '' : 's'}` : 'Nothing to run'}
      </MissionActionButton>;
    case 'resolve-stop':
      return <StopInPlace job={job} commands={commands} onRow={onRow} />;
    case 'renew-grant':
      /* v6.8.8.5 session 3 (Gate 0.5): the macOS dialog asks; the same job, branch and terms, a new end; then it continues. */
      return <MissionActionButton className="btn btn-primary" data-renew-grant data-primary-action="renew-grant" title={action.reason}
        onClick={() => void commands.renewGrant(job.id).then(alertIfRefused)}>Renew the publishing grant</MissionActionButton>;
    case 'decide':
      /* Gate 4 — Decide opens the three choices in place on this row; the thread's decision card has the same three. */
      if (hooks.decision) return <DecideInPlace job={job} commands={commands} decision={hooks.decision} onOpenArtifact={hooks.onOpenArtifact} onRow={onRow} />;
      return <MissionActionButton className="btn btn-primary" data-decide data-primary-action="decide" title="The checks failed and the job is paused on your call: repair again, accept anyway, or open the artifact."
        onClick={() => hooks.onDecide?.()}>Decide</MissionActionButton>;
    case 'accept-task':
      return <MissionActionButton className="btn btn-primary" data-review-action="accept" data-primary-action="accept" title={labels.reviewTitle}
        onClick={() => alertIfRefused(commands.acceptOne(job.id, action.taskId!))}>{labels.reviewLabel ?? 'Accept'}</MissionActionButton>;
    case 'review-task':
      return <MissionActionButton className="btn btn-primary" data-review-action="review" data-primary-action="review" title={labels.reviewTitle}
        onClick={() => hooks.onReviewTask?.(action.taskId!)}>{labels.reviewLabel ?? 'Review'}</MissionActionButton>;
    case 'review-result':
      if (hooks.openControl) return <>{hooks.openControl('Review')}</>;
      return <MissionActionButton className="btn btn-primary" data-review-result data-primary-action="review" title="Open the result to judge it. Accept is the next step." onClick={() => hooks.onOpenResult?.()}>Review</MissionActionButton>;
    case 'accept-result':
      if (hooks.acceptWarning && !off) return <DecideInPlace job={job} commands={commands} warning={hooks.acceptWarning} onOpenArtifact={hooks.onOpenArtifact} onRow={onRow} />;
      return <MissionActionButton className="btn btn-primary" data-accept-result data-primary-action="accept" disabled={off} title={action.reason ?? 'Accept this result. It is recorded as yours; nothing else runs.'}
        onClick={() => alertIfRefused(commands.accept(job.id, { artifactId: hooks.resultArtifactId }))}>✓ Accept</MissionActionButton>;
    case 'open-result':
      if (hooks.openControl) return <>{hooks.openControl('Open artifact')}</>;
      return <MissionActionButton className="btn btn-primary" data-open-result data-primary-action="open" title="Open the result." onClick={() => hooks.onOpenResult?.()}>Open artifact</MissionActionButton>;
    case 'plan':
      return <MissionActionButton className="btn btn-primary" data-primary-action="plan" disabled={off}
        title={action.reason ?? (labels.noLead ? 'More than one role and no Lead: press ◆ Lead on the role that should assign the work.'
          : labels.direct ? 'The sole role plans the work and success criteria. Behavioral criteria buy a separate source-blind verifier turn.'
            : `Plan and independent verifier scripts. Estimated ${fmtUsd(labels.planRange.low)}–${fmtUsd(labels.planRange.high)} at list price. Tasks land on the board and nothing else runs until you approve.`)}
        onClick={() => { hooks.onShowBoard?.(); alertIfRefused(commands.plan(job.id)); }}>
        {/* Gate 7 corrective 2 — a job on a staged copy shows one figure, the top of what planning may carry. */}
        {labels.noLead ? '◆ Plan · needs a Lead' : job.codeJob?.staged ? `◆ Plan · est ${fmtUsd(labels.planRange.high)}` : `◆ Plan · est ${fmtUsd(labels.planRange.low)}–${fmtUsd(labels.planRange.high)}`}
      </MissionActionButton>;
  }
}

/**
 * Go. When the result calls a model the crew does not include, the first press shows the sentence in place ("Proving this
 * live will call grok-4.7, at most $0.25.") and Go happens on your answer. Gate 5.
 */
export function GoInPlace({ job, commands, disabled, title, label }: { job: HubJob; commands: HubCommands; disabled: boolean; title: string; label: string }) {
  const [ask, setAsk] = useState<string>();
  const press = (liveProof?: boolean) => {
    const r = commands.go(job.id, liveProof === undefined ? {} : { liveProof });
    if (r.needsLiveProofAnswer) { setAsk(r.needsLiveProofAnswer); return; }
    /* Gate 7 — a ticket job: Go opens the one consent sheet; nothing is approved or sent by this press. */
    if (r.needsBuildConsent) { setAsk(undefined); showBuildSheet(job.id); return; }
    setAsk(undefined); alertIfRefused(r);
  };
  if (!ask) return <MissionActionButton className="btn btn-primary" data-approve-plan data-primary-action="go" disabled={disabled} title={title} onClick={() => press()}>{label}</MissionActionButton>;
  return (
    <span className="hub-decide-row" role="group" aria-label="Live proof" data-live-proof-ask>
      <span className="hub-decide-why" data-live-proof-sentence>{ask}</span>
      <MissionActionButton className="btn btn-primary" data-live-proof="approve" data-primary-action="go" title="Run the job, and let the checks call the named model within this limit." onClick={() => press(true)}>Approve and Go</MissionActionButton>
      <MissionActionButton className="btn btn-ghost" data-live-proof="decline" title="Run the job without calling it. What depends on that model will read “not proven”, never passed." onClick={() => press(false)}>Go without live proof</MissionActionButton>
      <MissionActionButton className="btn btn-ghost" data-live-proof="back" aria-label="Back" title="Back" onClick={() => setAsk(undefined)}>✕</MissionActionButton>
    </span>
  );
}

/**
 * Gate 4 — "Decide", opened in place on the row it sits on. Two cases, one shape:
 *   a task paused because its checks failed: Repair again (with its estimate) · Accept anyway · Open artifact;
 *   a result that can only be accepted despite a warning: Accept anyway · Open artifact, with the reasons in words.
 * Every choice calls hubCommands. "Accept despite warning" no longer lives in the artifact header.
 */
export function DecideInPlace({ job, commands, decision, warning, onOpenArtifact, onRow = false }: { job: HubJob; commands: HubCommands; decision?: VerificationDecision; warning?: { artifactId: string; reasons: string[] }; onOpenArtifact?: (artifactId: string) => void; /** Gate U: on the sticky row (its sentences are in the "Needs you" popover) */ onRow?: boolean }) {
  /* v6.8.8.5 session 3 (Gate U): a writer that changed nothing has its clear next step on the row at once (close it, or
     send it back), not behind Decide. */
  const [open, setOpen] = useState(!!decision?.noChange);
  const [problem, setProblem] = useState<string>();
  const act = (r: { ok: boolean; reason?: string }) => { if (onRow) alertIfRefused(r); setProblem(r.ok || onRow ? undefined : r.reason); if (r.ok && !decision?.noChange) setOpen(false); };
  const artifactId = decision?.artifactId ?? warning?.artifactId;
  if (!open) return <MissionActionButton className="btn btn-primary" data-decide data-primary-action="decide" aria-expanded={false}
    title={decision?.noChange ? `${decision.sentence}. Close it as nothing to change, or send it back to the writer.` : decision ? 'The checks failed and the job is paused on your call: repair again, accept anyway, or open the artifact.' : 'This result has a warning. Open your choices.'}
    onClick={() => setOpen(true)}>Decide</MissionActionButton>;
  return (
    <span className={`hub-decide-row${onRow ? ' is-on-row' : ''}`} role="group" aria-label="Your decision" data-decide-choices>
      {decision?.recheck && <MissionActionButton className="btn btn-primary" data-decision="recheck" disabled={!decision.recheck.enabled} title={decision.recheck.reason ?? 'A check was blocked for a reason outside the artifact (a refused call, a cut-off reviewer). Run the unjudged checks again on the saved output; paid.'}
        onClick={() => act(commands.recheck(job.id, decision.taskId))}>Run the checks again · {decision.recheck.estimate}</MissionActionButton>}
      {decision?.noChange && <MissionActionButton className="btn btn-primary" data-decision="close-no-change" title="Close the job: there is nothing to change. No model is called and nothing is pushed."
        onClick={() => act(commands.closeNoChange(job.id))}>Close · nothing to change</MissionActionButton>}
      {decision && <MissionActionButton className={decision.recheck || decision.noChange ? 'btn btn-ghost' : 'btn btn-primary'} data-decision="repair" disabled={!decision.repair.enabled} title={decision.repair.reason ?? 'Queue a scoped repair for the failing checks under the approved plan.'}
        onClick={() => act(commands.repairAgain(job.id, decision.taskId))}>Repair again · {decision.repair.estimate}</MissionActionButton>}
      {decision?.allowMore && <MissionActionButton className="btn btn-primary" data-decision="allow-more" title={`Raises Repairs to ${decision.allowMore.value} for this job and repairs again from what CI said.`}
        onClick={() => act(commands.allowOneMoreRepair(job.id, decision.taskId))}>{decision.allowMore.label}</MissionActionButton>}
      {decision && !decision.noChange && <MissionActionButton className="btn btn-ghost" data-decision="accept-anyway" disabled={!decision.acceptAnyway.enabled} title={decision.acceptAnyway.reason ?? 'Accept the output as it is. The failed checks stay on the record.'}
        onClick={() => act(commands.acceptAnyway(job.id, decision.taskId))}>Accept anyway</MissionActionButton>}
      {!decision && warning && <MissionActionButton className="btn btn-ghost" data-decision="accept-anyway" title={`Accept despite: ${warning.reasons.join(' ')} The warning stays on the record.`}
        onClick={() => act(commands.accept(job.id, { artifactId: warning.artifactId, despiteWarning: true }))}>Accept anyway</MissionActionButton>}
      {artifactId && onOpenArtifact && <MissionActionButton className="btn btn-ghost" data-decision="open" onClick={() => { onOpenArtifact(artifactId); setOpen(false); }}>Open artifact</MissionActionButton>}
      {!decision?.noChange && <MissionActionButton className="btn btn-ghost" data-decide-close aria-label="Close the choices" title="Close the choices" onClick={() => setOpen(false)}>✕</MissionActionButton>}
      {!onRow && (decision ? [decision.sentence, !decision.repair.enabled ? decision.repair.reason : undefined, !decision.acceptAnyway.enabled ? decision.acceptAnyway.reason : undefined] : warning?.reasons ?? []).filter(Boolean).map((t, i) => <span key={i} className="hub-decide-why" data-decide-why>{t}</span>)}
      {problem && <span className="hub-decide-why" role="status" data-decide-problem>{problem}</span>}
    </span>
  );
}

/** v6.8.8.5 Gate L (L4) — a job stopped for you: why, in words, and its choices as buttons (hubStops). Shown where the
 *  Next step is and where the "Needs you" pill lands. */
export function StopInPlace({ job, commands, onRow = false }: { job: HubJob; commands: HubCommands; /** v6.8.8.5 session 3 (Gate U): on
  the sticky row the sentence is not shown beside the buttons (it would wrap above them); it is in the "Needs you" pill's
  popover (needSentences). A refusal is said in an alert there. */ onRow?: boolean }) {
  const [problem, setProblem] = useState<string>();
  const stop = ownerStops(job)[0];
  if (!stop) return null;
  return (
    <span className={`hub-decide-row${onRow ? ' is-on-row' : ''}`} role="group" aria-label="The job stopped for you" data-owner-stop={stop.taskId}>
      {!onRow && <span className="hub-decide-why" data-owner-stop-text>{stop.text}</span>}
      {stop.choices.map((c, i) => (
        <MissionActionButton key={c.id} className={i === 0 ? 'btn btn-primary' : 'btn btn-ghost'} data-stop-choice={c.id} title={onRow ? `${stop.text} ${c.hint}` : c.hint}
          onClick={() => { const r = commands.resolveStop(job.id, stop.taskId, c.id); if (onRow) alertIfRefused(r); else setProblem(r.ok ? undefined : r.reason); }}>{c.label}</MissionActionButton>
      ))}
      {problem && <span className="hub-decide-why" role="status" data-stop-problem>{problem}</span>}
    </span>
  );
}

// ── The "More" sheet ─────────────────────────────────────────────────────────
const MORE_COPY: Record<MoreId, { label: string; title: string; danger?: boolean }> = {
  'stop-scheduled': { label: '■ Stop job', title: 'Stop the approved work before it starts. Tasks, evidence and artifacts are kept; Reopen to continue.', danger: true },
  regenerate: { label: '↻ Regenerate with Lead', title: 'A paid Lead turn that may rewrite every task, including your edits.' },
  'verify-saved': { label: 'Verify saved output · $0', title: 'Re-run deterministic checks on the saved output. No model is called; criteria that need a reviewer stay unresolved.' },
  'send-back': { label: 'Send it back…', title: 'Say what should change. Approved work continues under your consent.' },
  'revise-setup': { label: 'Revise setup', title: 'Clears approval; paid spend, receipts and history are retained. Nothing reruns.' },
  'revise-plan': { label: 'Revise plan', title: 'Clears approval; paid spend, receipts and history are retained. Nothing reruns.' },
  'start-over': { label: 'Start over', title: 'Nothing has executed yet. Start over clears the plan and approval; it keeps Project, audio and repository inputs.' },
  'discard-draft': { label: 'Discard draft', title: 'Delete this never-run draft. Your next job, or the empty box, shows. Other jobs, Project files, spend and telemetry are untouched.', danger: true },
  chain: { label: 'Chain a job', title: 'Create a new linked job. This job, revisions and spend stay unchanged.' },
  'lead-review': { label: 'Lead review', title: 'Read the Lead’s closing review.' },
  team: { label: 'Team', title: 'Who does what, on which model, with what ceiling and tools.' },
  diagnostics: { label: '⇩ Diagnostics', title: 'Export a local diagnostics bundle (safe or full). You can dismiss without exporting.' },
  archive: { label: 'Archive', title: 'Move to Archive. Artifacts, spend, verification, outcomes, diagnostics and telemetry are all kept.' },
  unarchive: { label: 'Unarchive', title: 'Return this job to the Recent list.' },
};

const MORE_DATA: Partial<Record<MoreId, string>> = {
  'stop-scheduled': 'data-stop-scheduled', 'verify-saved': 'data-verify-saved', 'revise-setup': 'data-return-to-draft',
  'revise-plan': 'data-return-to-plan', 'start-over': 'data-start-over', 'discard-draft': 'data-discard-draft',
};

export function MoreButton({ onOpen, count }: { onOpen: () => void; count: number }) {
  return <MissionActionButton className="btn btn-ghost" data-open-more aria-haspopup="dialog" title="Everything else you can do with this job" onClick={onOpen}>More{count ? ` · ${count}` : ''}</MissionActionButton>;
}

/**
 * The "More" sheet drops down from the header, anchored under the More button (it is not a page-wide modal, so the job
 * stays visible behind it). Escape or ✕ closes it.
 */
export function MoreSheet({ jobName, items, result, onPick, onClose }: { jobName: string; items: MoreItem[]; result?: ReactNode; onPick: (id: MoreId) => void; onClose: () => void }) {
  useEscape(onClose);
  return (
    <div className="hub-sheet hub-more-sheet is-anchored" role="dialog" aria-label="More" data-more-sheet>
      <header className="hub-sheet-head">
        <div><strong>More</strong><div className="hub-fine">{jobName}</div></div>
        <button type="button" className="btn btn-ghost hub-sheet-x" onClick={onClose} aria-label="Close">✕</button>
      </header>
      <div className="hub-sheet-body">
        {result && <div className="hub-more-result" data-more-result>{result}</div>}
        <ul className="hub-more-list">
          {items.map(item => {
            const copy = MORE_COPY[item.id];
            const flag = MORE_DATA[item.id];
            return (
              <li key={item.id}>
                <MissionActionButton className={`btn ${copy.danger ? 'btn-danger' : 'btn-ghost'}`} data-more-action={item.id} {...(flag ? { [flag]: true } : {})}
                  disabled={!item.enabled} title={item.reason ?? copy.title} onClick={() => onPick(item.id)}>{copy.label}</MissionActionButton>
                <span className="hub-fine">{item.reason ?? copy.title}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export function LeadReviewSheet({ job, onClose }: { job: HubJob; onClose: () => void }) {
  return (
    <HubSheet title="Lead review" subtitle={job.name} onClose={onClose}>
      {(job.ownerFeedback ?? []).map((f, i) => <div className="hub-fine" key={i} data-owner-feedback><strong>Owner · {f.action}</strong>{f.primaryCause ? ` · ${f.primaryCause}` : ''}{f.contributors?.length ? ` · also ${f.contributors.join(', ')}` : ''}{f.note ? `: ${f.note}` : ''}</div>)}
      {job.summary ? <div className="hub-review-body">{job.summary}</div> : <p className="hub-fine">The Lead has not written a closing review for this job.</p>}
    </HubSheet>
  );
}

export function SendBackSheet({ job, commands, artifactId, onClose }: { job: HubJob; commands: HubCommands; artifactId?: string; onClose: () => void }) {
  const [text, setText] = useState('');
  const [why, setWhy] = useState('');
  return (
    <HubSheet title="Send it back" subtitle={job.name} onClose={onClose}
      footer={<MissionActionButton className="btn btn-primary" data-send-back disabled={!text.trim()} onClick={() => { const r = commands.sendBack(job.id, text, { artifactId }); if (r.ok) onClose(); else setWhy(r.reason ?? ''); }}>Send back</MissionActionButton>}>
      <label className="hub-fine" htmlFor="hub-send-back">What should change?</label>
      <TextArea id="hub-send-back" width="full" rows={4} value={text} onChange={e => setText(e.target.value)} />
      {why && <p role="alert" className="hub-fine">{why}</p>}
    </HubSheet>
  );
}

// ── "Needs you" ──────────────────────────────────────────────────────────────
const NEED_WORDS: Record<NeedItem['kind'], (n: number) => string> = {
  question: n => `${n} question${n === 1 ? '' : 's'} waiting`,
  stop: n => `stopped for you${n > 1 ? ` (${n} tasks)` : ''} · your call`,
  grant: () => 'publishing grant ended · renew it',
  blocked: n => `${n} task${n === 1 ? '' : 's'} blocked · your call`,
  plan: () => 'plan waiting for Go',
  decision: () => 'checks failed · your call',
  'no-change': () => 'the writer made no change · your call',
  result: n => `${n === 1 ? 'result' : `${n} results`} waiting for your judgement`,
};

/** One group per job, in needsYou's order (the most pressing first). */
const needsByJob = (items: readonly NeedItem[]): NeedItem[][] => {
  const groups: NeedItem[][] = [];
  for (const item of items) { const g = groups.find(x => x[0].jobId === item.jobId); if (g) g.push(item); else groups.push([item]); }
  return groups;
};
/** A job's reasons, said together: "1 question waiting and checks failed · your call". */
const saidOf = (group: readonly NeedItem[]): string => {
  const reasons = group.map(i => NEED_WORDS[i.kind](i.count));
  return reasons.length > 1 ? `${reasons.slice(0, -1).join(', ')} and ${reasons[reasons.length - 1]}` : reasons[0];
};

/**
 * v6.8.8.12 session 2A (0.2) — every OTHER job that needs Ty, as one pill in Mission Control's bar: "Needs you (8) ▸", its list
 * on demand. Cause of the wall it replaces: with no job open the strip below wrote one long pill per job across the page, so
 * eight waiting jobs stood over the draft he was writing. The open job (`except`) keeps its own pill on its sticky row.
 */
export function NeedsYouPill({ items, onOpen, except }: { items: NeedItem[]; onOpen: (item: NeedItem) => void; except?: string }) {
  const [open, setOpen] = useState(false), pill = useRef<HTMLButtonElement | null>(null);
  const groups = needsByJob(items.filter(i => i.jobId !== except));
  if (!groups.length) return null;
  const close = () => { setOpen(false); pill.current?.focus?.(); };
  return (
    <>
      <button ref={pill} type="button" className="ui-detail-pill hub-needs-pill" data-needs-you-pill={groups.length} aria-haspopup="dialog" aria-expanded={open} title={`${groups.length === 1 ? 'One job waits' : `${groups.length} jobs wait`} for you. Shows which, and why.`} onClick={() => setOpen(true)}><span>Needs you ({groups.length})</span><span aria-hidden>▸</span></button>
      {open && onShell(
        <Popover title="Needs you" label="Jobs that need you" meta={groups.length === 1 ? '1 job' : `${groups.length} jobs`} onClose={close} className="hub-needs-popover" data-needs-you-list>
          <ul className="hub-needs-list">
            {groups.map(g => <li key={g[0].jobId}>
              <button type="button" className="hub-needs-row" data-need={g[0].kind} data-need-job={g[0].jobId} onClick={() => { setOpen(false); onOpen(g[0]); }}><strong>{g[0].jobName}</strong><span>{saidOf(g)}</span></button>
            </li>)}
          </ul>
        </Popover>)}
    </>
  );
}

/**
 * Gate 4 — the "Needs you" pills sit ON the sticky row (the one that matches the next step pulses).
 * v6.8.8 Gate 0 (issue 31): on an open job's sticky row only that job's items show; other jobs that need Ty are marked
 * in the job list instead. With no job open (`jobId` absent) the strip lists every job, as the page's lead.
 */
export function NeedsYouStrip({ items, onOpen, pulse, jobId, sentences = [] }: { items: NeedItem[]; onOpen: (item: NeedItem) => void; pulse?: { jobId: string; kind: NeedItem['kind'] } | null; jobId?: string;
  /** v6.8.8.5 session 3 (Gate U): this job's sentences from the sticky row (rowSentences). With any, this job's pill
   *  opens a popover that says them, and "Show me" there goes where the pill went. */
  sentences?: string[] }) {
  const ordered = jobId ? items.filter(i => i.jobId === jobId) : items;
  if (!ordered.length) return null;
  const groups = needsByJob(ordered);
  /* v6.8.8 Gate 0b (item 2): ONE pill per job, its reasons said together ("1 question waiting and checks failed ·
     your call"). needsYou() gives one item per reason; before this each reason was its own pill, so one open job showed
     two. The pill's own kind is the one the next step pulses, else the most pressing (needsYou's order). */
  return (
    <nav className="hub-needs-you" aria-label="Needs you" data-needs-you={groups.length}>
      <span className="hub-needs-you-h">Needs you</span>
      {groups.map(g => {
        const job = g[0].jobId;
        const lead = (pulse && pulse.jobId === job && g.find(i => i.kind === pulse.kind)) || g[0];
        const next = !!pulse && pulse.jobId === job && lead.kind === pulse.kind;
        const said = saidOf(g);
        const attrs = { 'data-need': lead.kind, 'data-need-kinds': g.map(i => i.kind).join(' '), 'data-need-mine': job === jobId ? '' : undefined, 'data-need-next': next ? '' : undefined, 'data-need-job': job };
        if (job === jobId && sentences.length) return (
          <span key={job} className={`hub-need-pop k-${lead.kind}${next ? ' is-next' : ''}`} data-need-popover={job}>
            <ContextChip id={`needs-you:${job}`} tone="warn" label={`${g[0].jobName} · ${said}`}>
              <div className="mc-pop-body hub-need-detail" role="status">
                {sentences.map((t, i) => <p key={i} className="hub-need-sentence" data-need-sentence>{t}</p>)}
                <button type="button" className={`btn btn-ghost hub-need k-${lead.kind}`} {...attrs} onClick={() => onOpen(lead)}>Show me</button>
              </div>
            </ContextChip>
          </span>
        );
        return (
          <button key={job} type="button" className={`hub-chip hub-need k-${lead.kind}${next ? ' is-next' : ''}`} {...attrs} onClick={() => onOpen(lead)}>
            <strong>{g[0].jobName}</strong> · {said}
          </button>
        );
      })}
    </nav>
  );
}

// ── The one state pill ───────────────────────────────────────────────────────
type Tone = 'warn' | 'danger' | 'info' | 'review';
const TONE_ORDER: Record<Tone, number> = { review: 0, danger: 1, warn: 2, info: 3 };
export interface StateSectionProps { id: string; tone: Tone; label: string; count?: number; defaultOpen?: boolean; size?: 'standard' | 'form'; children: ReactNode }
/** One fact about this job's state. Rendered only inside JobStatePill, which folds every section into ONE pill. */
export function StateSection({ children }: StateSectionProps) { return <>{children}</>; }

/**
 * Gate 4 — ONE state pill for this job. What used to be separate pills ("1 blocked · review locked", "Needs your
 * attention", "Needs your review", "Plan corrections" …) are sections of one popover. The pill is named after the most
 * pressing section; the rest are counted beside it.
 */
export function JobStatePill({ children }: { children: ReactNode }) {
  const sections = Children.toArray(children).filter((c): c is ReactElement<StateSectionProps> => isValidElement(c) && c.type === StateSection);
  if (!sections.length) return null;
  const ranked = [...sections].sort((a, b) => TONE_ORDER[a.props.tone] - TONE_ORDER[b.props.tone]);
  const top = ranked[0].props;
  const label = sections.length > 1 ? `${top.label} · ${sections.length - 1} more` : top.label;
  return (
    <ContextChip id="job-state" tone={top.tone} label={label} count={sections.length === 1 ? top.count : undefined} defaultOpen={sections.some(x => x.props.defaultOpen)} size={sections.some(x => x.props.size === 'form') ? 'form' : 'standard'}>
      <div className="hub-state-sections" data-job-state={ranked.map(x => x.props.id).join(' ')}>
        {ranked.map(x => (
          <section key={x.props.id} className={`hub-state-section tone-${x.props.tone}`} data-state-section={x.props.id} data-context-chip={x.props.id}>
            {sections.length > 1 && <h4 className="hub-state-h">{x.props.label}{x.props.count ? ` · ${x.props.count}` : ''}</h4>}
            {x.props.children}
          </section>
        ))}
      </div>
    </ContextChip>
  );
}
