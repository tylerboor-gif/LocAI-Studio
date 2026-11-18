// ── HubShell.tsx (v6.8.7.5 Gate 3) — the Hub's shell ─────────────────────────
//
// The header's status sentence and settings summary, the ONE primary action, the "More" sheet, the Lead review sheet
// and the "Needs you" strip. Every button that acts on a job calls `hubCommands`; buttons that only open a sheet or a
// view say so through their callback. The words and the choice of next step come from utils/hubShell.ts.

import { useState, type ReactNode } from 'react';
import type { HubJob } from '../utils/hub';
import type { HubCommands } from '../utils/hubCommands';
import type { MoreId, MoreItem, NeedItem, PrimaryAction } from '../utils/hubShell';
import { fmtUsd } from '../utils/hubCost';
import { HubSheet } from './HubMissionControlUI';
import { MissionActionButton } from './MissionHeader';
import { TextArea } from './ui';
import { useEscape } from '../utils/hubUiHelpers';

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
}

const alertIfRefused = (r: { ok: boolean; reason?: string }) => { if (!r.ok && r.reason && typeof window !== 'undefined') window.alert(r.reason); };

export function JobPrimary({ pulse = false, ...props }: { job: HubJob; action: PrimaryAction | null; labels: PrimaryLabels; commands: HubCommands; hooks: PrimaryHooks; pulse?: boolean }) {
  const button = primaryButton(props);
  return button ? <NextRing on={pulse} kind={props.action?.kind}>{button}</NextRing> : null;
}

function primaryButton({ job, action, labels, commands, hooks }: { job: HubJob; action: PrimaryAction | null; labels: PrimaryLabels; commands: HubCommands; hooks: PrimaryHooks }) {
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
      return <MissionActionButton className="btn btn-primary" data-approve-plan data-primary-action="go" disabled={off}
        title={action.reason ? `Approval blocked: ${action.reason}` : `Approve this plan and run it under standing consent. ${labels.jobEst} at list price.`}
        onClick={() => alertIfRefused(commands.go(job.id))}>
        {/* Gate 3b — the button says what the status says: "Plan ready · waiting for your Go" → "Go · est $0.24". */}
        {labels.approvalBlockers ? `Go · ${labels.approvalBlockers} blocker${labels.approvalBlockers === 1 ? '' : 's'} first` : `Go · ${labels.jobEst}${labels.fullSend}`}
      </MissionActionButton>;
    case 'run':
      return <MissionActionButton className="btn btn-primary" data-run-job data-primary-action="go" disabled={off}
        title={action.reason ?? `Continue under the existing consent: ${labels.runnable.count} runnable task${labels.runnable.count === 1 ? '' : 's'}, est ${labels.runnable.label}.`}
        onClick={() => alertIfRefused(commands.go(job.id))}>
        {labels.resumed ? '▶ Resume' : '▶ Run'} {labels.runnable.count} task{labels.runnable.count === 1 ? '' : 's'} · est {labels.runnable.label}
      </MissionActionButton>;
    case 'run-blocked':
      return <MissionActionButton className="btn btn-ghost" data-run-blocked data-primary-action="go" disabled title={action.reason}>
        {labels.blockers ? `Resolve ${labels.blockers} blocked task${labels.blockers === 1 ? '' : 's'}` : 'Nothing to run'}
      </MissionActionButton>;
    case 'decide':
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
        {labels.noLead ? '◆ Plan · needs a Lead' : `◆ Plan · est ${fmtUsd(labels.planRange.low)}–${fmtUsd(labels.planRange.high)}`}
      </MissionActionButton>;
  }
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
  'discard-draft': { label: 'Discard draft', title: 'Discard this never-run draft and return to a clean New Job. Other jobs, Project files, spend and telemetry are untouched.', danger: true },
  chain: { label: 'Chain a job', title: 'Create a new linked job. This job, revisions and spend stay unchanged.' },
  'lead-review': { label: 'Lead review', title: 'Read the Lead’s closing review.' },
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
  plan: () => 'plan waiting for Go',
  decision: () => 'checks failed · your call',
  result: n => `${n === 1 ? 'result' : `${n} results`} waiting for your judgement`,
};

export function NeedsYouStrip({ items, onOpen, pulse }: { items: NeedItem[]; onOpen: (item: NeedItem) => void; pulse?: { jobId: string; kind: NeedItem['kind'] } | null }) {
  if (!items.length) return null;
  return (
    <nav className="hub-needs-you" aria-label="Needs you" data-needs-you={items.length}>
      <span className="hub-needs-you-h">Needs you</span>
      {items.map(item => (
        <button key={`${item.jobId}:${item.kind}`} type="button" className={`hub-chip hub-need k-${item.kind}${pulse && pulse.jobId === item.jobId && pulse.kind === item.kind ? ' is-next' : ''}`} data-need={item.kind}
          data-need-next={pulse && pulse.jobId === item.jobId && pulse.kind === item.kind ? '' : undefined} data-need-job={item.jobId} onClick={() => onOpen(item)}>
          <strong>{item.jobName}</strong> · {NEED_WORDS[item.kind](item.count)}
        </button>
      ))}
    </nav>
  );
}

