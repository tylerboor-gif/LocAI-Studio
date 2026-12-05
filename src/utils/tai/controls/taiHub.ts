// ── controls/taiHub.ts (v6.8.7.5 Gate 8) — TIA at the Hub's controls ──
//
// TIA acts on a Hub job through `hubCommands` and nothing else: the same commands the Hub's own screen calls, so a
// spoken request and a button can never disagree about what is allowed. TIA holds five of them (start, go, answer,
// stop, and the read-only `state`); the rest are not in its hands at all (`narrow` below drops them).
//
//   What TIA can do   start a job from Ty's words · say how a job is going · bring Ty a member's question and take his
//                     answer back · answer a member's question from something Ty already said for that job, and say
//                     that it did · stop a job.
//   What TIA never does   accept or send back work, raise a limit, approve live proof, a publishing grant, a draft pull
//                     request or the consent sheet. For each, TIA says it is Ty's to do and where (OWNER_ONLY).
//
// Guards, in this order, for everything here:
//   1. the switch ("The Hub", What TIA can do; off until Ty turns it on): off → HUB_OFF, whatever was asked;
//   2. starting and pressing Go spend, so they run through the governed dispatcher as capability `hub.escalate`: the two
//      dollar limits Ty set (hubLimits.ts) must both be set, and the cost must be inside both. Every other spend effect
//      is still refused by the dispatcher.
//
// Go (item 4). A job TIA starts still stops at its plan. TIA presses Go itself only when ALL of these hold; otherwise it
// says the plan is ready and what it costs, and waits for Ty:
//   · the plan has an estimate, and what the job has cost plus that estimate is inside the per-job limit;
//   · today's total for the jobs TIA started, with this one, stays inside the per-day limit;
//   · the Hub's plan check passes;
//   · nothing is waiting on Ty: no open question, no "prove this live" question, no consent sheet, and the Hub's own Go
//     is enabled;
//   · TIA watched this plan being made in this run of LocAI, and Ty has not pressed Stop since (nothing restarts by
//     itself after a restart or a Stop: house rule 3).
//
// Truth (item 7, house rule 4). "I've started it" and "it's waiting on you". Never "done" until the Hub says the result
// was accepted. A refused start repeats the Hub's own reason.
import type { HubCommands } from '../../hubCommands';
import type { HubJob, HubRole, JobPhase, JobSettings } from '../../hub';
import type { NeedKind } from '../../hubShell';
import { planCheck } from '../../hubPlanCheck';
import { openQuestions, type HubThreadMessage } from '../../hubThread';
import { openBriefQuestions, type BriefJobRequest } from '../../hubBrief';
import { intakeFromWords } from './taiIntake';
import { liveProofOffer } from '../../hubProof';
import { boxDefaultSettings } from '../../hubBoxDefaults';
import { selectedPosture } from '../../spendPosture';
import { currentCapabilitySnapshot, dispatchCapability, registerCapabilityExecutor } from '../capabilities/dispatch';
import { HUB_CAPABILITY_ID } from '../capabilities/declared';
import { setCapabilityHubProbe } from '../capabilities/resolve';
import type { HubFact } from './seam';
import { limitRefusal, loadHubLimits, taiSpendToday, usd, WHERE_LIMITS } from './limits';
import { beginWork, endWork } from '../hands/events';

export const HUB_OFF = 'The Hub is switched off in What TIA can do.';
export const HUB_NOT_LOADED = 'The Hub isn’t loaded in this window yet, so I can’t reach it. Open the Hub once, then ask again.';
/** Where things are in the Hub, as the full path to each (said to Ty; printed in the checkpoint). */
export const whereJob = (name: string) => `Hub › Mission Control › “${name}”`;

/** What TIA needs from the Hub. `commands` is the Hub's own; `view` is the Hub's own reading of a job (the phase the
 *  screen shows, and what its "Needs you" lists). Registered by the app (hubHostApp.ts); tests pass a stand-in. */
export interface TaiHubHost {
  commands: Pick<HubCommands, 'start' | 'go' | 'answer' | 'stop' | 'state'>;
  jobs(): readonly HubJob[];
  crew(): { roles: HubRole[]; problem?: string };
  view(job: HubJob): { phase: JobPhase; needs: readonly NeedKind[] };
  subscribe?(fn: () => void): () => void;
}
const ALLOWED = ['start', 'go', 'answer', 'stop', 'state'] as const;
/** Only the five commands TIA may hold, whatever object it was handed. */
function narrow(c: TaiHubHost['commands']): TaiHubHost['commands'] {
  return Object.freeze(Object.fromEntries(ALLOWED.map(k => [k, (c as Record<string, unknown>)[k]]))) as TaiHubHost['commands'];
}
let host: TaiHubHost | null = null;
const hostListeners = new Set<() => void>();
export function setTaiHubHost(h: TaiHubHost | null): () => void {
  const mine = host = h ? { ...h, commands: narrow(h.commands) } : null;
  for (const f of [...hostListeners]) f();
  return () => { if (host === mine) { host = null; for (const f of [...hostListeners]) f(); } };
}
export const taiHubHost = (): TaiHubHost | null => host;

/* v6.8.8.6 Gate V (V1): a Hub job she started shows as her working while it plans or works (the Hub's own phase, read
   through taiHubView). Watched while the app runs (TaiAppHost); each change of the Hub's jobs is read again. */
const HUB_WORKING: ReadonlySet<TaiHubPhase> = new Set<TaiHubPhase>(['planning', 'working']);
export function hubWorkLines(jobs: readonly HubJob[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const j of jobs) {
    if (!j.tai || j.archivedAt) continue;
    const phase = taiHubView(j).phase;
    if (HUB_WORKING.has(phase)) out.set(`hub:${j.id}`, `${j.name} · ${phase === 'planning' ? 'planning' : 'working'} in the Hub`);
  }
  return out;
}
export function watchHubWork(): () => void {
  let shown = new Set<string>(), unsubJobs: (() => void) | null = null;
  const sync = () => {
    const lines = host ? hubWorkLines(host.jobs()) : new Map<string, string>();
    for (const id of shown) if (!lines.has(id)) endWork(id);
    for (const [id, line] of lines) beginWork(id, line);
    shown = new Set(lines.keys());
  };
  const attach = () => { unsubJobs?.(); unsubJobs = host?.subscribe?.(sync) ?? null; sync(); };
  attach();
  const unsubHost = subscribeTaiHubHost(attach);
  return () => { unsubHost(); unsubJobs?.(); unsubJobs = null; for (const id of shown) endWork(id); shown.clear(); };
}
export const subscribeTaiHubHost = (f: () => void) => { hostListeners.add(f); return () => { hostListeners.delete(f); }; };
setCapabilityHubProbe(() => !!host);

/** The switch, then the Hub being there. Null when TIA may go on. */
export function hubGuard(): string | null {
  const c = currentCapabilitySnapshot().entries.find(e => e.id === HUB_CAPABILITY_ID);
  if (!c || !c.enabled) return HUB_OFF;
  if (!host) return HUB_NOT_LOADED;
  return null;
}
export const hubSwitchedOn = (): boolean => currentCapabilitySnapshot().entries.find(e => e.id === HUB_CAPABILITY_ID)?.enabled === true;

/* ── reading a job (the Hub's own record; nothing is changed here) ── */
export const taiHubJobs = (): HubJob[] => (host?.jobs() ?? []).filter(j => !!j.tai && !j.archivedAt).sort((a, b) => b.tai!.startedAt - a.tai!.startedAt);
export const jobAccepted = (j: Pick<HubJob, 'objectiveDisposition' | 'events'>): boolean => !!j.objectiveDisposition?.startsWith('accepted') || (j.events ?? []).some(e => e.type === 'artifact.accepted');

export interface OpenAsk { id: string; text: string; who: string; kind: 'member' | 'brief' }
/** What is waiting for Ty's words on this job: a member's question (ask_owner), or one of the Lead's about the brief. */
export function openAsks(job: HubJob): OpenAsk[] {
  const roleName = (id: string) => job.roles.find(r => r.id === id)?.name ?? 'A crew member';
  const lead = job.roles.find(r => r.kind === 'lead')?.name ?? 'The Lead';
  return [
    ...openBriefQuestions(job.brief).map((q): OpenAsk => ({ id: q.id, text: q.text, who: lead, kind: 'brief' })),
    ...openQuestions(job).map((q: HubThreadMessage): OpenAsk => ({ id: q.id, text: q.text, who: roleName(q.roleId), kind: 'member' })),
  ];
}

/** TIA's own reading of a job it started, from the Hub's. `state` is the TAI job state it shows as on Today. */
export type TaiHubPhase = 'planning' | 'asking' | 'plan-ready' | 'working' | 'result' | 'accepted' | 'rejected' | 'stopped' | 'held';
export interface TaiHubView { phase: TaiHubPhase; /** v6.8.8.5 session 3 (T8): 'queued' (Today: "Waiting") for a held job nothing is known to wait on Ty for */ state: 'running' | 'waiting-on-you' | 'queued' | 'done' | 'cancelled'; line: string; asks: OpenAsk[];
  /** v6.8.8 U2 (item 5): the same news said aloud: what changed and what, if anything, waits on Ty, once, with no path
   *  (the row on Today keeps `line`, path included). Absent: `line` is already short enough to say. */
  spoken?: string;
  /** v6.8.8 U2 (item 6): held, but nothing is known to wait on Ty (see the last branches): shown on the row, never said aloud. */
  quiet?: boolean;
  /** result only: something is up for Ty's decision (false: the crew finished and put nothing up to accept) */
  toAccept?: boolean }
export function taiHubView(job: HubJob): TaiHubView {
  const v = host?.view(job) ?? { phase: 'draft' as JobPhase, needs: [] as NeedKind[] }, asks = openAsks(job), where = whereJob(job.name);
  if (jobAccepted(job) && (v.phase === 'complete' || job.status === 'done')) return { phase: 'accepted', state: 'done', line: 'Accepted by you.', asks: [] };
  /* v6.8.8 U1 (item 2) — Ty rejected the result (hub.ts ownerReject: status done, disposition rejected). The Hub reads that
     job as finished, so this view went on to "Waiting on you: the crew has finished its tasks…": the row never ended and
     stayed under "What TIA is working on". It ended, by Ty's own decision. */
  if (job.objectiveDisposition === 'rejected' && job.status === 'done') return { phase: 'rejected', state: 'cancelled', line: 'Rejected by you.', asks: [] };
  if (asks.length) return { phase: 'asking', state: 'waiting-on-you', line: `Waiting on you: ${asks[0].who} asks: “${asks[0].text.slice(0, 140)}”`, asks };
  if (v.phase === 'stopped') return { phase: 'stopped', state: 'cancelled', line: 'Stopped.', asks };
  // The start command said planning is under way; the Hub's record shows it a moment later. Until it does (or shows a
  // plan or a failure), TIA goes by what the command said, never by "needs setting up".
  const settingUp = v.phase === 'draft' || v.phase === 'team';
  /* v6.8.8 Gate 0 (issue 61) — TIA's own commands hand the job to the Hub, which tells every listener at once (the bridge
     included) before the work they start (planning, the run) has claimed the job. In that moment the job reads as "draft"
     or "team", and the last branch below said "Waiting on you: the job needs setting up" aloud. The start command adds the
     job BEFORE it returns and `planningDue` is marked. In that window the bridge read a fresh draft as "needs
     setting up" and said so aloud while the Lead was being started. While TIA's own start is still in flight, a job it
     started at or after that moment is only being started: nothing is waiting on Ty. */
  if (settingUp && startInFlight != null && (job.tai?.startedAt ?? 0) >= startInFlight && !job.tasks.length && !job.planFailure)
    return { phase: 'planning', state: 'running', line: 'Starting it in the Hub.', asks };
  /* The same moment after TIA presses Go: the Hub records the approval and tells every listener, then starts the run
     (after any held files are released). Until the run shows, the job reads as set up but not running ("team"). */
  if (job.ownerStoppedAt || (!settingUp && v.phase !== 'awaiting-approval')) runDue.delete(job.id);   // the run showed, or a Stop
  else if (settingUp && job.consentAt && runDue.has(job.id)) return { phase: 'working', state: 'running', line: 'The crew is starting.', asks };
  if (!settingUp || job.tasks.length || job.planFailure) planningDue.delete(job.id);
  if (v.phase === 'planning' || (settingUp && planningDue.has(job.id))) return { phase: 'planning', state: 'running', line: 'The Lead is planning it.', asks };
  if (v.phase === 'running') { const done = job.tasks.filter(t => t.status === 'done').length; return { phase: 'working', state: 'running', line: `The crew is working: ${done} of ${job.tasks.length} tasks done.`, asks }; }
  if (v.needs.includes('plan') || v.phase === 'awaiting-approval') return { phase: 'plan-ready', state: 'waiting-on-you', line: `Waiting on you: the plan is ready${planCost(job) != null ? ` (about ${usd(planCost(job)!)})` : ''}. ${where} › Go.`, asks };
  if (v.needs.includes('result') || v.needs.includes('decision') || v.phase === 'needs-review' || v.phase === 'review-required')
    return { phase: 'result', state: 'waiting-on-you', toAccept: true, line: `Waiting on you: the crew has a result for you to accept or send back. ${where}.`, asks,
      spoken: `The crew has a result for “${job.name}”. It’s waiting on you to accept it or send it back, in the Hub.` };
  // Every task settled and nothing was put up for a decision. The Hub calls that complete; TIA still does not call it
  // done, because nothing was accepted: it is Ty's to look at.
  if (v.phase === 'complete') return { phase: 'result', state: 'waiting-on-you', toAccept: false, line: `Waiting on you: the crew has finished its tasks, and nothing was put up for you to accept. Look at it in ${where}.`, asks,
    spoken: `The crew has gone through its tasks for “${job.name}”, and nothing was put up for you to accept. It’s waiting on you to look at, in the Hub.` };
  // Planning stopped (the Hub's own limit on a planning call, a reply that was not a plan, a provider error): TIA says the
  // Hub's own reason, as the Hub wrote it, and where to look. Nothing is retried by TIA.
  if (settingUp && job.planFailure) { const why = String(job.planFailure.problems?.[0] ?? 'it did not produce a plan.');
    return { phase: 'held', state: 'waiting-on-you', asks, line: `Waiting on you: planning stopped, and nothing was built. The Hub says: ${why.slice(0, 420)} ${where}.`,
      spoken: `Planning stopped, and nothing was built. The Hub says: ${firstSentence(why)} It’s waiting on you in the Hub.` }; }
  /* v6.8.8 U2 (item 6) — cause H. This was the view's catch-all for "draft" and "team": whatever reached it was called
     "Waiting on you: the job needs setting up", and the bridge said that aloud. The states that reach it, each with what
     is actually known from the job's record:
       1. the job cannot be planned as it stands (no goal, no crew, or a crew member with no model: the Hub's own test
          for "draft"). Setting it up IS what it needs, and that is Ty's: said, naming what is missing;
       2. it has a plan that was approved and the crew is not working (LocAI was restarted mid-run, or the run ended
          between tasks without a hold);
       3. it has no plan and nobody is planning it. That is also the moment just after Ty answers the Lead's question
          (the answer starts planning in the background; until planning claims the job this is all the record shows:
          GATE_0 item 7, "same shape, not fixed"), and a job whose planning was cut off by a restart.
     For 2 and 3 nothing is known to be waiting on Ty, so nothing says so, and nothing is said aloud (`quiet`): the row
     shows what is known, and "how is it going?" gets the same. */
  if (settingUp) {
    const missing = !job.goal?.trim() ? 'a goal' : !job.roles.length ? 'a crew' : job.roles.some(r => !r.model) ? 'a model for each crew member' : null;
    if (missing) return { phase: 'held', state: 'waiting-on-you', asks, line: `Waiting on you: the job needs ${missing} before it can be planned. ${where}.`, spoken: `It needs ${missing} before it can be planned. That’s waiting on you in the Hub.` };
    if (job.tasks.length) { const done = job.tasks.filter(t => t.status === 'done').length;
      return { phase: 'held', state: 'queued', quiet: true, asks, line: `Not running: it has a plan and the crew is not working (${done} of ${job.tasks.length} tasks done). ${where}.` }; }
    return { phase: 'held', state: 'queued', quiet: true, asks, line: `Not planned yet: it has no plan, and the Lead is not planning it right now. ${where}.` };
  }
  // Any other phase the Hub reports (a hold kind, blocked, recovering, a wait the Hub names). TIA knows only the Hub's
  // own word for it, and says only that: not who it waits on.
  const hubWord = String(v.phase).replace(/-/g, ' ');
  /* T8: who it waits on is not known here, so it is not called "waiting on you" (Today: "Waiting"). */
  return { phase: 'held', state: 'queued', asks, line: `Not running: the Hub shows it as “${hubWord}”. ${where}.`, spoken: `It is not running: the Hub shows it as “${hubWord}”.` };
}
/** The first sentence of a reason, for saying aloud (a long reason is read in full on the row). */
const firstSentence = (text: string): string => { const t = text.replace(/\s+/g, ' ').trim(), m = /^.{1,200}?[.!?](?=\s|$)/.exec(t); return m ? m[0] : `${t.slice(0, 200).trimEnd()}${t.length > 200 ? '…' : /[.!?]$/.test(t) ? '' : '.'}`; };
/** The plan's estimate, when the Hub has one for every task; null when it is missing or incomplete. */
export function planCost(job: Pick<HubJob, 'estimate' | 'tasks'>): number | null {
  const e = job.estimate, kind = e?.detail?.kind;
  if (!job.tasks.length || !e || !Number.isFinite(e.job) || e.job <= 0 || kind === 'partial' || kind === 'unknown') return null;
  return e.job;
}

/* ── the Go rule (item 4) ── */
export interface GoRule { ok: boolean; reason?: string; estimateUsd: number | null; jobUsd: number | null }
export function goRule(job: HubJob, o: { now?: number; watched?: boolean; stoodDown?: boolean } = {}): GoRule {
  const est = planCost(job), jobUsd = est == null ? null : (Number(job.totalUsd) || 0) + est;
  const no = (reason: string): GoRule => ({ ok: false, reason, estimateUsd: est, jobUsd });
  if (!host) return no(HUB_NOT_LOADED);
  if (!hubSwitchedOn()) return no(HUB_OFF);
  if (o.stoodDown) return no('You pressed Stop, so I’m not starting it by myself.');
  if (o.watched === false) return no('LocAI was restarted since this plan was made, so I’m not starting it by myself.');
  if (job.consentAt || host.view(job).phase !== 'awaiting-approval') return no('The plan is not waiting for Go.');
  if (est == null || jobUsd == null) return no('The plan’s estimate is incomplete, so I can’t tell whether it is inside your limits.');
  const over = limitRefusal({ jobUsd, todayUsd: taiSpendToday(host.jobs(), o.now ?? Date.now(), job.id) });
  if (over) return no(over);
  const check = planCheck(job);
  if (!check || !check.ok) return no(check?.failed[0] ? `The plan check found something to fix: ${check.failed[0].text}` : 'The plan has not passed its check.');
  if (openAsks(job).length) return no('A question is waiting for your answer.');
  if (liveProofOffer(job)) return no('Go asks whether to prove the result live with a model outside the crew, and that answer is yours.');
  const action = host.commands.state(job.id).actions.go;
  if (!action.enabled) return no(action.reason ?? 'The Hub’s Go is not available for this job right now.');
  return { ok: true, estimateUsd: est, jobUsd };
}

/* ── what TIA never does (item 3) ── */
export type OwnerOnlyAction = 'accept' | 'send-back' | 'raise-limit' | 'live-proof' | 'publishing-grant' | 'draft-pr' | 'consent-sheet';
export const OWNER_ONLY: Readonly<Record<OwnerOnlyAction, { what: string; where: (jobName: string) => string }>> = Object.freeze({
  accept: { what: 'Accepting the work', where: n => `${whereJob(n)} › Job › the decision card › Accept` },
  'send-back': { what: 'Sending the work back', where: n => `${whereJob(n)} › More › Send back` },
  'raise-limit': { what: 'Raising a limit', where: () => `${WHERE_LIMITS} for my limits, or the job’s own spend limit in the Hub` },
  'live-proof': { what: 'Approving live proof', where: n => `${whereJob(n)} › Go, then the question it shows` },
  'publishing-grant': { what: 'Approving a publishing grant', where: n => `${whereJob(n)} › Go › the sheet’s Approve` },
  'draft-pr': { what: 'Approving a draft pull request', where: n => `${whereJob(n)} › Job › the draft pull request line in the conversation` },
  'consent-sheet': { what: 'Approving what leaves this Mac', where: n => `${whereJob(n)} › Go › the sheet’s Approve` },
});
/** TIA's answer to being asked for one of these: it is Ty's to do, and where. Nothing is called. */
export function refuseOwnerOnly(action: OwnerOnlyAction, jobName = 'the job'): string {
  const off = hubGuard(); if (off) return off;
  const a = OWNER_ONLY[action];
  return `${a.what} is yours to do, not mine: ${a.where(jobName)}.`;
}
/** The same for "decide" when the request did not say which: the one this job is waiting on, else the list. */
export function ownerOnlyFor(job: HubJob | null): string {
  const off = hubGuard(); if (off) return off;
  if (job) {
    const v = taiHubView(job);
    if (v.phase === 'result' && v.toAccept) return `${refuseOwnerOnly('accept', job.name)} ${refuseOwnerOnly('send-back', job.name)}`;
    if (v.phase === 'plan-ready' && liveProofOffer(job)) return refuseOwnerOnly('live-proof', job.name);
    if (v.phase === 'plan-ready') { const r = goRule(job); return `The plan is ready${r.estimateUsd != null ? ` and costs about ${usd(r.estimateUsd)}` : ''}. ${r.reason ?? ''} Go is yours to press: ${whereJob(job.name)} › Go.`.replace(/\s+/g, ' '); }
  }
  const n = job?.name ?? 'the job';
  return `Those are yours to do, not mine. Accepting or sending back work: ${OWNER_ONLY.accept.where(n)}. Raising a limit: ${OWNER_ONLY['raise-limit'].where(n)}. Every approval (live proof, a publishing grant, a draft pull request, what leaves this Mac): ${whereJob(n)} › Go.`;
}

/* ── the governed part: start and Go (capability hub.escalate) ── */
class HubSaid extends Error { constructor(reason: string) { super(reason); this.name = 'HubSaid'; } }
const watched = new Set<string>();     // jobs whose planning TIA has seen in this run of LocAI
const planningDue = new Set<string>(); // jobs whose start said "planning is under way", until the Hub's own record shows it (or a plan, or a failure)
const stoodDown = new Set<string>();   // jobs Ty pressed Stop on: TIA does nothing by itself for them any more
let startInFlight: number | null = null; // when TIA's own start command began, until it returns (issue 61)
const runDue = new Set<string>();         // jobs TIA pressed Go on, until the Hub's record shows the run (or a stop)
export const hubWatched = (jobId: string) => watched.has(jobId);
export const hubStoodDown = (jobId: string) => stoodDown.has(jobId);
export function standDown(jobId: string): void { stoodDown.add(jobId); }
/* Stop (house rule 3) and a Hub job. TIA's Stop also fires when Ty only cuts a reply short, so it never stops a paid
   crew: TIA stops talking and stops acting on the job by itself, and says which of the two happened. "Stop the job",
   said to TIA or pressed on Today, goes to the Hub's own Stop, and TIA says that instead. */
export const STOPPED_TALKING_RUNNING = 'I’ve stopped talking; the job is still running.';
export const STOPPED_TALKING_WAITING = 'I’ve stopped talking; the job is still there, waiting on you.';
export const STOPPED_THE_JOB = 'I’ve stopped the job.';
/** What Stop did for this job, while it is still open; null when Ty has not pressed Stop on it (or it has ended). */
export function stoodDownLine(job: HubJob): string | null {
  if (!stoodDown.has(job.id) || job.ownerStoppedAt) return null;
  const v = taiHubView(job);
  return v.state === 'running' ? STOPPED_TALKING_RUNNING : v.state === 'waiting-on-you' ? STOPPED_TALKING_WAITING : null;
}
export function noteWatched(jobId: string): void { watched.add(jobId); }
export function resetTaiHubForTests(): void { startsByTurn.clear(); watched.clear(); stoodDown.clear(); planningDue.clear(); runDue.clear(); startInFlight = null; host = null; }

/** The settings of a job TIA starts: the box's own defaults, with the per-job limit as the job's hard stop, and nobody
 *  watching (a member's question gives up after the stated wait instead of holding the job for ever). */
export function taiJobSettings(perJobUsd: number): Partial<JobSettings> {
  return { ...boxDefaultSettings(), jobCeilingUsd: perJobUsd, spendPosture: selectedPosture('hard', perJobUsd), ownerAway: true };
}

registerCapabilityExecutor(HUB_CAPABILITY_ID, async (args) => {
  const h = host; if (!h) throw new HubSaid(HUB_NOT_LOADED);
  const limits = loadHubLimits();
  if (args.op === 'start') {
    // Planning is the first paid turn. Today's total must still have room for it.
    const today = taiSpendToday(h.jobs());
    if (limits.perDayUsd != null && today >= limits.perDayUsd) throw new HubSaid(`Today’s Hub total is already ${usd(today)}, at the ${usd(limits.perDayUsd)} per-day limit you set.`);
    const crew = h.crew();
    if (!crew.roles.length) throw new HubSaid(crew.problem ?? 'No crew is set up for the Hub.');
    startInFlight = Date.now();
    let r: ReturnType<typeof h.commands.start>;
    /* v6.8.8.5 session 3 (Gate C2): a model's intake starts as the box starts "Integrate with the Hub": its name, ask,
       acceptance lines and brief file, on LocAI's code, recording the model it wires in. Her limits are the job's. */
    const brief = args.brief as BriefJobRequest | undefined;
    try {
      r = brief
        ? h.commands.start({ name: brief.name, ask: brief.ask, acceptance: brief.acceptance, ...(brief.files.length ? { files: brief.files, filesFrom: 'box' as const } : {}),
          ...(brief.target === 'locai' ? { repository: { rootId: 'self' } } : {}), ...(brief.integrates ? { integrates: brief.integrates } : {}),
          roles: crew.roles, settings: taiJobSettings(limits.perJobUsd!), startedBy: 'tai' })
        : h.commands.start({ ask: String(args.text ?? ''), roles: crew.roles, settings: taiJobSettings(limits.perJobUsd!), startedBy: 'tai' });
    }
    finally { startInFlight = null; }
    if (!r.ok || !r.jobId) throw new HubSaid(r.reason ?? 'The Hub could not start the job.');
    watched.add(r.jobId);
    if (r.planning === true) planningDue.add(r.jobId);
    return { value: { jobId: r.jobId, planning: r.planning === true, note: r.reason ?? null }, evidence: { op: 'start', planning: r.planning === true } };
  }
  if (args.op === 'go') {
    const job = h.jobs().find(j => j.id === args.jobId);
    if (!job) throw new HubSaid('That job no longer exists.');
    // The rule is checked here, immediately before the press, whatever was true when the request was made.
    const rule = goRule(job, { watched: watched.has(job.id), stoodDown: stoodDown.has(job.id) });
    if (!rule.ok) throw new HubSaid(rule.reason ?? 'The plan is waiting for you.');
    runDue.add(job.id);
    const r = h.commands.go(job.id);   // no live-proof answer and no consent: those are Ty's, and Go then refuses
    if (!r.ok) { runDue.delete(job.id); throw new HubSaid(r.reason ?? 'The Hub did not start the plan.'); }
    return { value: { jobId: job.id, estimateUsd: rule.estimateUsd }, evidence: { op: 'go', estimateUsd: rule.estimateUsd } };
  }
  throw new HubSaid('The Hub has no such action for TIA.');
});

export interface HubTurn { turnId?: string; sessionId?: string | null }
export interface HubStarted { text: string; jobId: string | null; refused: boolean }
/* v6.8.8.5 session 3 (Gate C3, T6). Cause (Astra): a revised sentence restarts the reply for the same turn
   (appleSpeechAdapter REVISION_SETTLE_MS), and nothing guarded a started job: `hub.escalate` has no duplicate key and
   `startInFlight` only names a moment. One turn starts at most one job: a second start for the same turn (or, with no
   turn id, the same words within two minutes) gets the first one's answer, and nothing new is started. */
const startsByTurn = new Map<string, { at: number; started: Promise<HubStarted> }>();
const START_ONCE_MS = 120_000;
const startKey = (words: string, turn: HubTurn) => turn.turnId ? `turn:${turn.turnId}` : `words:${words.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}`;
/** Start a job from Ty's words. The words are the brief, exactly as said. One start per turn (T6). */
export function startFromWords(words: string, turn: HubTurn = {}): Promise<HubStarted> {
  const key = startKey(words, turn), now = Date.now();
  for (const [k, v] of startsByTurn) if (now - v.at > START_ONCE_MS) startsByTurn.delete(k);
  const prior = startsByTurn.get(key);
  if (prior) return prior.started.then(r => r.jobId ? { ...r, text: `That’s already started: ${r.text}` } : r);
  const started = startOnce(words, turn);
  startsByTurn.set(key, { at: now, started });
  void started.then(r => { if (!r.jobId) startsByTurn.delete(key); }, () => startsByTurn.delete(key));
  return started;
}
async function startOnce(words: string, turn: HubTurn): Promise<HubStarted> {
  const off = hubGuard(); if (off) return { text: off, jobId: null, refused: true };
  /* v6.8.8.5 session 3 (Gate C2): words naming a detected model start its intake with the card's full brief. */
  const intake = await intakeFromWords(words).catch(() => null);
  if (intake?.kind === 'say') return { text: intake.text, jobId: null, refused: true };
  const run = await dispatchCapability<{ jobId: string; planning: boolean; note: string | null }>({ id: HUB_CAPABILITY_ID, args: { op: 'start', text: words.trim(), ...(intake?.kind === 'brief' ? { brief: intake.brief } : {}) }, requestedBy: 'owner-intent',
    ...(turn.turnId ? { turnId: turn.turnId } : {}), ...(turn.sessionId ? { sessionId: turn.sessionId } : {}), why: 'Start a Hub job' });
  if (run.status === 'ran' && run.result) {
    const { jobId, planning, note } = run.result.value, name = host?.jobs().find(j => j.id === jobId)?.name ?? 'the job';
    // Said from the command's own result, never from an assumption that planning has begun: `planning` is the Hub's word
    // for "a planning turn is under way", and `note` is its reason when it is not.
    return { jobId, refused: false, text: planning
      ? `I’ve started it: “${name}” is in the Hub and the Lead is planning it now. Nothing is built until the plan is approved; I’ll tell you what it costs.`
      : `I’ve put “${name}” in the Hub, and it is not being planned yet${note ? `: ${note}` : '.'} It’s waiting on you: ${whereJob(name)}.` };
  }
  // A refusal is repeated as it was given: the dispatcher's own (the switch, a missing limit), or the Hub's.
  return { jobId: null, refused: true, text: run.status === 'failed' ? `The Hub didn’t start it: ${run.reason}` : run.reason };
}

export interface HubWent { went: boolean; text: string; estimateUsd: number | null;
  /** v6.8.8 U2 (item 5): the same said aloud, with no path and the name once. */
  spoken: string }
/** The plan is ready. TIA presses Go only inside the rule; otherwise it says what the plan costs and waits. */
export async function goIfAllowed(jobId: string): Promise<HubWent> {
  const job = host?.jobs().find(j => j.id === jobId);
  if (!job) return { went: false, text: 'That job no longer exists.', spoken: 'That job no longer exists.', estimateUsd: null };
  const rule = goRule(job, { watched: watched.has(jobId), stoodDown: stoodDown.has(jobId) });
  const cost = rule.estimateUsd != null ? `It costs about ${usd(rule.estimateUsd)}.` : 'It has no complete estimate yet.';
  const waits = (why: string) => ({ went: false, estimateUsd: rule.estimateUsd, text: `The plan for “${job.name}” is ready. ${cost} ${why} It’s waiting on you: ${whereJob(job.name)} › Go.`.replace(/\s+/g, ' '),
    spoken: `The plan for “${job.name}” is ready. ${cost} ${why} It’s waiting on you to press Go, in the Hub.`.replace(/\s+/g, ' ') });
  if (!rule.ok) return waits(rule.reason ?? '');
  const run = await dispatchCapability({ id: HUB_CAPABILITY_ID, args: { op: 'go', jobId }, requestedBy: 'system', why: 'Press Go on a plan inside the limits' });
  if (run.status !== 'ran') return waits(run.reason);
  const went = `The plan for “${job.name}” is ready and inside your limits (about ${usd(rule.estimateUsd!)}), so I’ve started the crew on it.`;
  return { went: true, estimateUsd: rule.estimateUsd, text: went, spoken: went };
}

/* ── the rest: report, answer, stop (the switch guards them; they spend nothing new) ── */
export function reportOn(job: HubJob): string {
  const off = hubGuard(); if (off) return off;
  const said = stoodDownLine(job);
  return said ? `${said} ${reportLine(job)}` : reportLine(job);
}
function reportLine(job: HubJob): string {
  const v = taiHubView(job), spent = Number(job.totalUsd) || 0, cost = spent > 0 ? ` It has cost ${usd(spent)} so far.` : '';
  switch (v.phase) {
    case 'accepted': return `“${job.name}” is done: you accepted the result.${cost}`;
    case 'asking': return `“${job.name}” is waiting on you. ${v.asks[0].who} asks: “${v.asks[0].text}” Tell me your answer and I’ll pass it on.`;
    case 'stopped': return `“${job.name}” was stopped.${cost}`;
    case 'rejected': return `“${job.name}” has ended: you rejected the result.${cost}`;
    case 'planning': return `I’ve started “${job.name}”: the Lead is still planning it.`;
    case 'working': return `“${job.name}” is under way. ${v.line}${cost}`;
    case 'plan-ready': { const r = goRule(job, { watched: watched.has(job.id), stoodDown: stoodDown.has(job.id) }); return `The plan for “${job.name}” is ready${r.estimateUsd != null ? ` and costs about ${usd(r.estimateUsd)}` : ''}. ${r.ok ? '' : r.reason ?? ''} It’s waiting on you: ${whereJob(job.name)} › Go.`.replace(/\s+/g, ' '); }
    case 'result': return v.toAccept ? `The crew has a result for “${job.name}”. It isn’t done until you accept it: it’s waiting on you in ${whereJob(job.name)}.${cost}`
      : `The crew has gone through its tasks for “${job.name}”, and nothing was put up for you to accept, so I won’t call it done. It’s waiting on you to look at: ${whereJob(job.name)}.${cost}`;
    default: return `“${job.name}” isn’t moving. ${v.line}`;
  }
}

/* v6.8.8.5 session 3 (Gate C3, T7). Cause (Astra): an answer always went to the oldest open question (`openAsks(job)[0]`),
   so with two questions open his answer to the newer one was filed against the other. Now the question his words name
   ("the second question", "question two") takes it; one open question takes it; with several and none named, she reads
   them out, numbered, and asks which he is answering. Nothing is carried on a guess. */
const QUESTION_NUMBER = /\b(?:(first|second|third|fourth|1st|2nd|3rd|4th)\s+(?:one|question)|question\s+(one|two|three|four|1|2|3|4))\b/i;
const QN: Record<string, number> = { first: 1, '1st': 1, one: 1, '1': 1, second: 2, '2nd': 2, two: 2, '2': 2, third: 3, '3rd': 3, three: 3, '3': 3, fourth: 4, '4th': 4, four: 4, '4': 4 };
export function askFor(asks: readonly OpenAsk[], words: string): OpenAsk | null {
  if (asks.length === 1) return asks[0];
  const m = QUESTION_NUMBER.exec(words);
  const n = m ? QN[(m[1] ?? m[2]).toLowerCase()] : undefined;
  return n && asks[n - 1] ? asks[n - 1] : null;
}
/** Carry Ty's answer to the question it answers (T7: the one he names, or the only one). The Hub's reason is repeated on a no. */
export function carryAnswer(job: HubJob, words: string): { ok: boolean; text: string; questionId: string | null } {
  const off = hubGuard(); if (off) return { ok: false, text: off, questionId: null };
  const asks = openAsks(job);
  if (!asks.length) return { ok: false, text: `“${job.name}” isn’t waiting on a question right now.`, questionId: null };
  const ask = askFor(asks, words);
  if (!ask) return { ok: false, questionId: null, text: `“${job.name}” has ${asks.length} questions waiting: ${asks.map((a, i) => `${i + 1}, ${a.who}: “${a.text.slice(0, 120)}”`).join('; ')}. Which one are you answering? Say “question one” or “question two” with your answer.` };
  const r = host!.commands.answer(job.id, ask.id, words.trim());
  return r.ok ? { ok: true, questionId: ask.id, text: `I’ve passed your answer to ${ask.who}.` } : { ok: false, questionId: ask.id, text: `The Hub didn’t take that answer: ${r.reason ?? 'it could not be sent.'}` };
}

/** Something Ty already said for THIS job that answers the question: an earlier answer to the same question (the
 *  Lead's about the brief, or another member's). Only this job's own words: nothing else TIA knows about Ty is sent to
 *  a provider without his say-so (house rule 1). Exact match after tidying, unless a judge is given. */
const tidy = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function earlierAnswers(job: HubJob): Array<{ question: string; answer: string }> {
  const brief = (job.brief?.questions ?? []).filter(q => !!q.answer).map(q => ({ question: q.text, answer: String(q.answer) }));
  const thread = job.thread ?? [];
  const member = thread.filter(m => m.kind === 'answer' && m.replyTo && !/passed this on from what you said earlier/.test(m.text)).map(a => ({ question: thread.find(q => q.id === a.replyTo)?.text ?? '', answer: a.text })).filter(x => x.question);
  return [...brief, ...member];
}
export type SameQuestion = (asked: string, earlier: readonly string[], signal?: AbortSignal) => Promise<number | null>;
export async function factFor(job: HubJob, ask: OpenAsk, judge?: SameQuestion): Promise<{ question: string; answer: string } | null> {
  const known = earlierAnswers(job);
  if (!known.length) return null;
  const exact = known.find(k => tidy(k.question) === tidy(ask.text));
  if (exact) return exact;
  if (!judge) return null;
  try { const i = await judge(ask.text, known.map(k => k.question)); return i != null && i >= 0 && i < known.length ? known[i] : null; } catch { return null; }
}
export const FROM_FACT_NOTE = 'TIA passed this on from what you said earlier for this job; you were not asked again.';
/** Answer a question from what Ty already said for this job, and say so, in the job's record and to Ty. */
export async function answerFromFact(job: HubJob, ask: OpenAsk, judge?: SameQuestion): Promise<{ ok: boolean; text: string } | null> {
  if (hubGuard() || stoodDown.has(job.id)) return null;
  const fact = await factFor(job, ask, judge);
  if (!fact) return null;
  const r = host!.commands.answer(job.id, ask.id, `${fact.answer}\n(${FROM_FACT_NOTE})`);
  if (!r.ok) return null;
  return { ok: true, text: `${ask.who} on “${job.name}” asked: “${ask.text}” I answered from what you said earlier for this job: “${fact.answer.slice(0, 200)}”. Tell me if that’s wrong.` };
}

export function stopHubJob(job: HubJob): { ok: boolean; text: string } {
  const off = hubGuard(); if (off) return { ok: false, text: off };
  const r = host!.commands.stop(job.id);
  stoodDown.add(job.id);
  return r.ok ? { ok: true, text: `${STOPPED_THE_JOB} That was “${job.name}”.` } : { ok: false, text: `The Hub didn’t stop it: ${r.reason ?? 'nothing was running.'}` };
}

/* ── the turn's side: the fact line the routing decision reads, and acting on what it decided (hubTurn.ts) ── */
/* v6.8.8.5 session 3 (Gate C3, T8). Cause (Astra): her status read only jobs she started (`j.tai`), the first four by
   when she started them, ended ones six hours back; a job Ty started in the Hub, or her fifth, did not exist for her; and
   every held job read "held, waiting for the owner", also the ones the Hub holds for nobody (a run cut off by a restart).
   Now: every job open in the Hub (hers and Ty's), open ones first, then hers that ended in the last six hours, up to eight;
   and a held job is said as the Hub's own line says it ("not running: it has a plan and the crew is not working"). */
export const HUB_FACT_JOBS = 8;
const PHASE_WORDS: Record<TaiHubPhase, string> = { planning: 'being planned', asking: 'waiting for Ty’s answer', 'plan-ready': 'plan ready, waiting for Ty', working: 'the crew is working', result: 'has a result, waiting for the owner’s decision', accepted: 'accepted', rejected: 'rejected by the owner', stopped: 'stopped', held: 'held' };
const ENDED_PHASES: ReadonlySet<TaiHubPhase> = new Set(['accepted', 'rejected', 'stopped']);
/** The jobs her status covers (T8): every open Hub job, hers or Ty's, most recently changed first; then hers that ended
 *  in the last six hours. */
export function statusJobs(now = Date.now()): HubJob[] {
  const all = (host?.jobs() ?? []).filter(j => !j.archivedAt);
  const open = all.filter(j => !ENDED_PHASES.has(taiHubView(j).phase)).sort((a, b) => b.updatedAt - a.updatedAt);
  const ended = all.filter(j => !!j.tai && ENDED_PHASES.has(taiHubView(j).phase) && now - j.updatedAt < 6 * 3600_000).sort((a, b) => b.updatedAt - a.updatedAt);
  return [...open, ...ended].slice(0, HUB_FACT_JOBS);
}
/** A held job in words: the Hub's own line for it, without the where. */
const heldWords = (v: TaiHubView) => v.line.replace(/\s*Hub › [^.]*\.?\s*$/, '').replace(/^Waiting on you:\s*/, 'waiting on Ty: ').slice(0, 160);
/** What the routing decision is told about the Hub: that it exists, and TIA's own jobs there, numbered. It goes only to
 *  the model on this Mac that takes the decision. Null without the Hub's engine. */
export function hubFactLine(): HubFact | null {
  if (!host) return null;
  const jobs = statusJobs();
  const base = 'Ty also has the Hub: a crew of models that makes things as a job, for work too large to answer in one reply.';
  // v6.8.8 U2 (item 2a): in play while the switch is on, or while a job TIA started has not ended (accepted, rejected, stopped).
  const ENDED: ReadonlySet<TaiHubPhase> = new Set(['accepted', 'rejected', 'stopped']);
  const inPlay = hubSwitchedOn() || taiHubJobs().some(j => !ENDED.has(taiHubView(j).phase));
  if (!jobs.length) return { fact: `${base} Set work_size from the amount of work the message asks for.`, jobs: false, listed: [], inPlay };
  const list = jobs.map((j, i) => { const v = taiHubView(j); return `${i + 1}. “${j.name.slice(0, 80)}”${j.tai ? '' : ' (started by Ty)'} (${v.phase === 'held' ? heldWords(v) : PHASE_WORDS[v.phase]}${v.asks[0] ? `: “${v.asks[0].text.slice(0, 160)}”` : ''})`; }).join(' ');
  return { fact: `${base} Set work_size from the amount of work the message asks for. Ty's Hub jobs: ${list} Set hub_request to "none" unless the message is about one of them.`, jobs: true, listed: jobs.map(j => j.id), inPlay };
}
