import { placeOwnerPopover, workspaceViewport, observeWorkspaceLayout, type PopoverSize } from '../utils/popoverPlacement';
// ── MissionHeader.tsx (v6.6.6.4 Gate B) — ONE COMPOSITION, NO SLABS ──────────
//
// The owner's clarified composition:
//   · job identity sits in the Mission Control title composition, left-aligned
//     above the (unchanged) spend scoreboard, with ONE compact state chip;
//   · the Draft → Complete stages ride on that identity row, compact;
//   · the workspace actions stay fixed top-right, directly on the backdrop;
//   · the full-width grey bands are gone — each one's content lives in a
//     compact chip that opens a glass popover with the SAME information and
//     the SAME actions, so nothing the owner could see or do is lost.
//
// Design ladder: backdrop → structural glass → interactive glass → selected.
// Chips are interactive glass; popovers are structural glass lifted above the
// page; tokens only, so both themes hold.

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { openExecution } from '../utils/hubJobActions';
import { overrideClosingReview, ciWaitLine, type HubJob, type JobActivity, type JobPhase } from '../utils/hub';

export type MissionStateKind =
  | 'live' | 'ci-wait' | 'dispatching' | 'queued' | 'planning' | 'idle' | 'awaiting-approval'
  | 'recovering' | 'waiting-provider-setup' | 'waiting-spend' | 'paused-safely' | 'blocked-product-defect' | 'waiting-authority' | 'waiting-owner' | 'review-required' | 'needs-review' | 'blocked' | 'stopped' | 'complete' | 'failed' | 'draft';

export interface MissionState { kind: MissionStateKind; label: string; detail: string }

/** One action geometry; semantic classes retain the primary/secondary hierarchy. */
export function MissionActionButton({style,className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className={`mission-action ${className}`} style={style}/>;
}

/**
 * The one line that says what this job is doing RIGHT NOW. Runtime truth
 * (planning / live attempts) outranks lifecycle phase, because a job can be
 * `blocked` in phase while another task is still billing.
 */
export function missionState(job: HubJob, phase: JobPhase, planning: boolean, activity: JobActivity): MissionState {
  if (job.objectiveDisposition === 'rejected') return { kind: 'failed', label: 'Rejected', detail: 'The owner rejected this result. Feedback and artifacts are preserved.' };
  const n = activity.live.length;
  if (planning) return { kind: 'planning', label: 'Lead planning', detail: 'The Lead is writing the plan. Nothing runs until you approve it.' };
  if (n > 1) return { kind: 'live', label: `Live · ${n} requests`, detail: activity.live.map(a => `${a.model} → ${job.tasks.find(t => t.id === a.taskId)?.title ?? a.taskId}`).join('\n') };
  if (n === 1) {
    const a = activity.live[0];
    const title = job.tasks.find(t => t.id === a.taskId)?.title ?? a.taskId;
    return a.state === 'running'
      ? { kind: 'live', label: `Live · ${a.model}`, detail: `${a.provider}/${a.model} is working on “${title}”.` }
      : { kind: 'dispatching', label: `Starting · ${a.model}`, detail: `A request to ${a.provider}/${a.model} for “${title}” is being prepared.` };
  }
  /* v6.8.8.5 session 3 (Gate 0.4): during the CI wait the header says that, with the run, not "Live · <model>". */
  if (activity.ciWait) return { kind: 'ci-wait', label: `Waiting on your CI Mac${activity.ciWait.runId ? ` · run ${activity.ciWait.runId}` : ''}`, detail: ciWaitLine(activity.ciWait) };
  if (activity.queued.length) return { kind: 'queued', label: `Queued · ${activity.queued[0].model}`, detail: 'A recovery worker is selected; no provider request has started.' };
  /* v6.6.6.6 Gate H4 — a job whose every task has SETTLED is finished, whatever
     status string the scheduler left behind. It is never "Paused". */
  if (phase === 'complete' && job.tasks.length && !openExecution(job)) {
    const failed = job.tasks.filter(t => !t.repairOfTaskId && t.finalOutcome === 'failed');
    if (failed.length) return { kind: 'failed', label: 'Ended with failures', detail: `${failed.length} task${failed.length === 1 ? '' : 's'} did not pass: ${failed.map(t => t.title).join(', ')}. Nothing is running.` };
  }
  switch (phase) {
    case 'waiting-provider-setup':case 'waiting-spend':case 'paused-safely':case 'blocked-product-defect':return{kind:phase,label:({'waiting-provider-setup':'Waiting for provider setup','waiting-spend':'Waiting for spend authority','paused-safely':'Paused safely','blocked-product-defect':'Blocked · product defect'} as const)[phase],detail:job.tasks.find(t=>t.holdpoint)?.holdpoint?.reason??'Checkpoint retained.'};
    case 'recovering':case 'waiting-authority':case 'waiting-owner':return{kind:phase,label:phase==='recovering'?'Recovering':phase==='waiting-authority'?'Waiting for authority':'Paused safely',detail:job.tasks.find(t=>t.holdpoint)?.holdpoint?.reason??'Checkpoint retained.'};
    case 'review-required': return { kind: 'review-required', label: 'Review required', detail: job.closingReview?.defects[0] ?? 'The closing review did not authorize completion.' };
    case 'needs-review': return { kind: 'needs-review', label: 'Needs review', detail: 'A result is waiting for your decision.' };
    case 'blocked': return { kind: 'blocked', label: 'Blocked', detail: 'A task cannot proceed. Open Blocked for the reason and the fix.' };
    case 'stopped': return { kind: 'stopped', label: job.ownerStoppedAt ? 'Stopped by you' : 'Paused', detail: job.ownerStoppedAt ? 'You stopped this job. Reopen it to continue.' : 'Nothing is running.' };
    case 'complete': return { kind: 'complete', label: 'Complete', detail: 'Finished and settled.' };
    case 'awaiting-approval': return { kind: 'awaiting-approval', label: 'Awaiting approval', detail: 'Review the plan, then Approve & run.' };
    case 'draft': case 'team': return { kind: 'draft', label: 'Draft', detail: 'Not planned yet.' };
    default: return { kind: 'idle', label: 'Idle', detail: 'No provider request is live.' };
  }
}

export function MissionStateChip({ state }: { state: MissionState }) {
  const animated = state.kind === 'live' || state.kind === 'planning' || state.kind === 'ci-wait';
  return (
    <span className={`mc-state is-${state.kind}`} data-mission-state={state.kind} title={state.detail} role="status" aria-live="polite">
      <span className={`mc-state-dot ${animated ? 'is-pulsing' : ''}`} aria-hidden />
      {state.label}
    </span>
  );
}

/**
 * A compact chip that opens a glass popover. Used where a full-width band used
 * to be: the summary line stays visible; the full content and its actions are
 * one click away and unchanged.
 */
/* ── v6.6.6.6 Gate H3 — ONE placement/stacking authority for context popovers ─
   Blocked, Needs attention, Review Required, Plan corrections… each used to be
   an independent <details>; several could be open at once and their absolutely
   positioned panels overlapped. Now at most ONE is open: opening one closes the
   others, and when several ask to open by default the most urgent tone wins
   (danger > review > warn > info). All panels share one z-layer and anchor. */
const TONE_RANK: Record<string, number> = { danger: 0, review: 1, warn: 2, info: 3 };
let openChip: string | null = null;
const chipListeners = new Set<() => void>();
const defaultClaims = new Map<string, number>();
export function openContextChip(id: string | null): void { openChip = id; chipListeners.forEach(f => f()); }
export function openContextChipId(): string | null { return openChip; }
function useOpenChip(): string | null {
  return useSyncExternalStore(fn => { chipListeners.add(fn); return () => chipListeners.delete(fn); }, () => openChip, () => openChip);
}

const DisclosureGroup = createContext<{id:string|null;setId:(id:string|null)=>void}|null>(null);
/** Reuses ContextChip's disclosure authority within one summary row; peers never overlap. */
export function ContextChipGroup({children}:{children:ReactNode}) {
  const [id,setId]=useState<string|null>(null);
  return <DisclosureGroup.Provider value={{id,setId}}>{children}</DisclosureGroup.Provider>;
}

/** Viewport origin of the element that actually contains `position:fixed` for `el` (0,0 when it is the viewport). */
export function fixedContainingBlockOffset(el: Element | null): { top: number; left: number } {
  if (typeof getComputedStyle !== 'function') return { top: 0, left: 0 };   // non-layout hosts (tests, SSR)
  for (let n = el?.parentElement ?? null; n && n !== document.documentElement; n = n.parentElement) {
    const c = getComputedStyle(n) as CSSStyleDeclaration & { backdropFilter?: string; webkitBackdropFilter?: string };
    const captures = (c.transform && c.transform !== 'none') || (c.filter && c.filter !== 'none') || (c.backdropFilter && c.backdropFilter !== 'none')
      || (c.webkitBackdropFilter && c.webkitBackdropFilter !== 'none') || (c.perspective && c.perspective !== 'none') || /paint|layout|strict|content/.test(c.contain ?? '') || /transform|filter|perspective/.test(c.willChange ?? '');
    if (captures) { const r = n.getBoundingClientRect(); return { top: r.top - n.clientTop + 0, left: r.left - n.clientLeft + 0 }; }
  }
  return { top: 0, left: 0 };
}

export function ContextChip({ id, tone, label, count, children, defaultOpen, independent, size = 'standard' }: {
  id: string; tone: 'warn' | 'danger' | 'info' | 'review'; label: string; count?: number; children: ReactNode; defaultOpen?: boolean;
  /** v6.7.9.1 reissue §4 — a peer action (e.g. Spend details) with its own open state: opening it
   *  is not nested in the plan summary. Within a pre-run group, opening it closes peers. */
  independent?: boolean;
  size?: PopoverSize;
}) {
  const shared = useOpenChip();
  const [ownOpen, setOwnOpen] = useState(false);
  const group = useContext(DisclosureGroup);
  const current = group ? group.id : independent ? (ownOpen ? id : null) : shared;
  const trigger = useRef<HTMLElement>(null), panel = useRef<HTMLDivElement>(null);
  const [placement,setPlacement] = useState<React.CSSProperties>({});
  useEffect(() => {
    if (!defaultOpen || independent) return;
    defaultClaims.set(id, TONE_RANK[tone] ?? 9);
    const best = [...defaultClaims.entries()].sort((a, b) => a[1] - b[1])[0]?.[0];
    const holder = openChip ? defaultClaims.get(openChip) : undefined;
    if (!openChip || (holder !== undefined && best === id && (TONE_RANK[tone] ?? 9) < holder)) openContextChip(id);
    return () => { defaultClaims.delete(id); if (openChip === id) openContextChip(null); };
  }, [id, tone, defaultOpen, independent]);
  const open = current === id;
  const close = () => { if (group) group.setId(null); else if (independent) setOwnOpen(false); else openContextChip(null); trigger.current?.querySelector<HTMLElement>('summary')?.focus({preventScroll:true}); };
  useLayoutEffect(()=>{
    if (!open) return;
    const place=()=>{
      const t=trigger.current?.getBoundingClientRect(),p=panel.current?.getBoundingClientRect();if(!t||!p)return;
      const next=placeOwnerPopover(t,panel.current?.scrollHeight||p.height,workspaceViewport(trigger.current),size);
      /* An ancestor with transform / filter / backdrop-filter / perspective / contain becomes the containing block of a
         position:fixed descendant (Mission Control's glass panes use backdrop-filter). placeOwnerPopover returns VIEWPORT
         coordinates, so subtract that block's viewport origin; otherwise the popover is offset by the pane's position. */
      const cb=fixedContainingBlockOffset(panel.current);
      const top=typeof next.top==='number'?next.top-cb.top:next.top, left=typeof next.left==='number'?next.left-cb.left:next.left;
      setPlacement({...next,top,left,position:'fixed',bottom:'auto'});
    };
    const dismiss=(e:Event)=>{const n=e.target as Node;/* v6.8.8.12 s2A: a menu opened from inside this pill is drawn on the app shell; choosing in it is not a click away. */if((n as Element).closest?.('[data-select-portal]'))return;if(!trigger.current?.contains(n)&&!panel.current?.contains(n))close();};
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){close();trigger.current?.querySelector('summary')?.focus();}};
    const stopLayout = observeWorkspaceLayout(trigger.current, place);
    place();window.addEventListener('resize',place);window.addEventListener('scroll',place,true);
    document.addEventListener('pointerdown',dismiss);document.addEventListener('keydown',escape);
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(place);if(panel.current)observer?.observe(panel.current);
    return()=>{stopLayout();observer?.disconnect();window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true);document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',escape);};
  },[open,size]);

  return (
    <details className={`mc-chip is-${tone}`} data-context-chip={id} open={open} ref={trigger as React.Ref<HTMLDetailsElement>} data-popover-layer="context">
      <summary title={label} onClick={e => { e.preventDefault(); if (group) group.setId(open ? null : id); else if (independent) setOwnOpen(!open); else openContextChip(open ? null : id); }}>
        <span className="mc-chip-mark" aria-hidden />
        <span className="mc-chip-label">{label}</span>
        {typeof count === 'number' && <span className="mc-chip-count">{count}</span>}
      </summary>
      {/* v6.8.2.1 §context_popover_geometry — see fixedContainingBlockOffset: coordinates are corrected for the glass
          ancestor that captures position:fixed, so the panel lands at its trigger, not mid-board. */}
      <div className="mc-pop" ref={panel} style={placement} data-popover-size={size} data-popover-owner={id} role="dialog" aria-label={label}><button type="button" className="hub-inspector-close" aria-label={`Close ${label}`} onClick={close}>✕</button>{children}</div>
    </details>
  );
}

/**
 * v6.6.6.4 Gate G/B — what a failed closing review needs from the owner: the
 * Lead's exact defects and checks, and the three honest choices — let the
 * bounded repair run (automatic, already queued when allowed), return to plan,
 * or accept the work anyway WITH a recorded reason. The review is never
 * rewritten; the override is stored beside it.
 */
export function ReviewRequiredPanel({ job, onReturnToPlan }: { job: HubJob; onReturnToPlan: () => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const review = job.closingReview;
  if (!review) return null;
  return (
    <div className="mc-pop-body" data-review-required>
      <strong>The closing review said: {review.outcome === 'needs-repair' ? 'needs repair' : 'blocked'}</strong>
      <p className="hub-fine">{review.summary}</p>
      {review.defects.length > 0 && <ul className="mc-list">{review.defects.map(d => <li key={d}>{d}</li>)}</ul>}
      {review.checks.length > 0 && <details><summary className="hub-fine">Checks the Lead expects</summary><ul className="mc-list">{review.checks.map(c => <li key={c}>{c}</li>)}</ul></details>}
      {(job.closingReviewRepairs ?? 0) > 0 && <p className="hub-fine">LocAI already ran {job.closingReviewRepairs} bounded repair{job.closingReviewRepairs === 1 ? '' : 's'} from closing reviews.</p>}
      <label className="mc-field">
        <span>Accept anyway — why?</span>
        <textarea rows={2} value={reason} onChange={e => { setReason(e.target.value); setError(''); }} placeholder="Recorded with the review; the review itself is kept unchanged." data-override-reason />
      </label>
      {error && <span className="hub-fine hub-warn">{error}</span>}
      <div className="mc-pop-actions">
        <button type="button" className="btn btn-ghost" onClick={onReturnToPlan} data-review-return>Return to plan</button>
        <button type="button" className="btn btn-primary" data-review-override
          onClick={() => { const r = overrideClosingReview(job.id, reason); if (!r.ok) setError(r.reason ?? 'Not accepted.'); }}>
          Accept despite review
        </button>
      </div>
    </div>
  );
}
