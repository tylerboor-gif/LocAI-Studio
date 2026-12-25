// ── capabilities/dispatch.ts (v6.8.6.2 Gate B) — the ONE governed dispatcher for every TAI capability ──────────────────
//
// Models request; LocAI executes. A model (Apple's tool call, the conductor's retrieval, a cloud lane) or an owner intent
// may ask for a capability; only `dispatchCapability` runs it, and only after these checks, in this order:
//
//   Phase 1 — before the reply, on TAI's critical path (local, code-only, model-free; target < 20 ms added overhead):
//     1. resolve the capability (an unknown id fails closed)
//     2. readiness and the capability's switches (§4.2.1; a switched-off capability is neither used nor offered)
//     3. the effect-class policy and approval, through the caller's EXISTING approval flow (card, Ask-first answer,
//        preview confirmation). send/delete ask every run; spend never runs
//     4. the local duplicate guard (Gate E: Activity Ledger lookup only); s10Z (F6): a run that will ask him is checked
//        against it before the card too, so he is never asked to approve what it would refuse
//     5. execute through the binding
//     6. return the result, so TIA can speak
//   Phase 2 — after the reply, in the background (`pendingVerification`): verification postcheck, the Activity Ledger
//     entry (create/send/delete and their refusals), the verified-outcome memory, the turn's verification chip.
//     Phase 2 never blocks the next turn; cancelling a turn cancels phase 1 only; an action that ran is always recorded.
//
// One run per capability id at a time: a properly chained queue per id (v6.8.6.3 Gate A, audit A01). A run that had to
// wait behind another run of the same capability re-checks readiness, switches, requester rules and the policy, and the
// duplicate guard always runs after the wait, immediately before execution (so a duplicate queued behind its original is
// stopped). A recordable action (create/send/delete/unknown) is written to the durable pending-action journal before it
// executes and completed afterwards (audit A03, phase2.ts). A requester of 'apple-tool-call' may only reach
// capabilities that are model-callable, read-class, ready, switched on, auto-approved and while "Let TIA decide" is on —
// whatever the model names.
import { clearNeed, emitNeed } from '../../needsTy';
import type { TaiCapability } from '../contracts';
import { resolveTaiCapabilities, loadCapabilityInputs, navigatorAvailable, OWN_CHOICE_CARD_IDS, type CapabilitySnapshot, type ResolverInputs } from './resolve';
import { declaredCapability, HUB_CAPABILITY_ID } from './declared';
import { missingLimit } from '../controls/limits';
import { loadShortcutPrefs } from '../shortcutPrefs';
import { loadCloudPrefs, cloudBlockedReason } from '../cloudPrefs';
import { leavesMac, policyNeedsAsk, SPEND_REFUSAL, policyEffect, recordsActivity } from './policy';
import { setConsentChangeListener } from '../nativeClient';
import { LOOK_SENSE_IDS } from '../remote/remoteContext';
import { setActionState, type TaiActionState } from './actionState';
import { whileWorking } from '../hands/events';
import { approvalsCanBeAsked, NO_WINDOW_TO_ASK } from '../../toolApproval';
import { resolveOrigin, nonLocalInFlight, originLabel, type TurnOrigin } from '../origin/turnOrigin';
import { ActionIntentError, DuplicateActionError, beginAction, existingActionSentence, findAction, finishAction, isUncertainError, paramsDigest, type ActionRecord } from './actionRecords';
import { actionClaimTransport, claimAsRecord, claimSentence } from './actionClaims';
import { sayDate } from '../dateWords';

export type RequestedBy = 'owner-intent' | 'apple-tool-call' | 'conductor' | 'system';
/** v6.8.6.6 Gate 2a: `uncertain` — the action was attempted and its effect cannot be confirmed (a timeout, a cancel mid-run). */
export type DispatchStatus = 'ran' | 'failed' | 'refused' | 'declined' | 'duplicate' | 'cancelled' | 'uncertain';

export interface ExecContext { capability: TaiCapability; request: DispatchRequest; signal?: AbortSignal;
  /** v6.8.8.13 s2 (Gate 0.2): why nothing may leave this Mac on this run (Zero-egress, or an automation he keeps on this Mac),
   *  or null. For an ability that can do part of its work here (a song from his own library, never looked up). */
  stays: string | null }
/** What a binding returns. `evidence` is what verification and the Activity Ledger may read (bounded, no secrets). */
export interface ExecResult<T = unknown> { value: T; evidence?: Record<string, unknown> }
export type Executor<T = unknown> = (args: Record<string, unknown>, ctx: ExecContext) => Promise<ExecResult<T>>;

export interface ApprovalAnswer { approved: boolean; args?: Record<string, unknown>; by?: string; validate?: () => Promise<void>;
  /** v6.8.8.13 s4: a phone's request that he answered on its card here at the Mac, where he may edit it: what runs is what he approved. */ atMac?: boolean }
export interface DispatchRequest {
  id: string;
  args?: Record<string, unknown>;
  requestedBy: RequestedBy;
  turnId?: string;
  sessionId?: string;
  signal?: AbortSignal;
  /** A short paraphrase of the owner's request (never raw transcript text beyond the turn reference). */
  why?: string;
  /** The caller's existing approval flow (a tool card, the calendar preview…), used when the policy asks. */
  approve?: (capability: TaiCapability, args: Record<string, unknown>) => Promise<ApprovalAnswer>;
  /** The caller's existing flow asks even when the policy would not (stricter only; kept for behavior parity). */
  callerAlwaysAsks?: boolean;
  /** A single-use confirmation the owner gave for exactly this run (confirmCapabilityRun). */
  confirmation?: string;
  /** Trusted host lifecycle check, after queue/duplicate waits, immediately before execution. Never model-supplied. */
  beforeExecute?: () => Promise<void>;
  /** The binding's implementation, injected by the module that owns it (tests use this). Never accepted from a model. */
  exec?: Executor;
  /** v6.8.6.6 Gate 2a — the stable id of this approved action. A retry, a second tab or a restart that presents the same id
   *  never executes it twice: it reads the existing record. Defaults to the single-use confirmation's id when there is one. */
  actionId?: string;
  /** Skip the duplicate guard: the owner just answered "do it again" for this exact run. */
  duplicateConfirmed?: boolean;
  /** The binding performs its own authoritative readiness check and records its failure receipt (the cloud lanes, as
   *  in v6.8.6). The dispatcher then does not refuse on cached readiness. Never accepted from a model. */
  readinessCheckedByBinding?: boolean;
  /** v6.8.6.3 Gate D / Stage 3 F0.2 — set by the dispatcher itself from the origin BOUND TO THIS REQUEST'S TURN (its
   *  `turnId`, else its abort signal), never by a caller or a model: `local`, `remote:<device>` or `trigger:<id>`;
   *  recorded on the receipt and in TAI Activity. */
  origin?: string;
  /** Set by the dispatcher: the owner allowed screen/camera senses for remote turns. */
  remoteLookAllowed?: boolean;
}

export interface Phase2Record { capability: TaiCapability; request: DispatchRequest; status: DispatchStatus; reason: string; result?: ExecResult; error?: string; at: number; ms: number; approval: { policy: string; by: string; at: number } | null; activityId: string }
export interface DispatchOutcome<T = unknown> {
  status: DispatchStatus;
  /** Plain words, for the caller to say or record. */
  reason: string;
  capability: TaiCapability | null;
  result?: ExecResult<T>;
  error?: unknown;
  /** Phase-1 time added by the dispatcher (excludes the owner's approval wait and the binding itself). */
  overheadMs: number;
  ms: number;
  /** Resolves when phase 2 (verification, Activity Ledger, memory) has finished for this run; null when none applies. */
  pendingVerification: Promise<unknown> | null;
  activityId: string;
  /** The duplicate guard's match, when it stopped the run. */
  duplicate?: DuplicateHit;
  /** v6.8.6.6 Gate 2a — the stable action id, and the existing record when this id had already been attempted. */
  actionId?: string;
  existingAction?: ActionRecord;
  /** False when the outcome could not be written (the attempt then reads as uncertain; TIA says so). */
  outcomeRecorded?: boolean;
}

/* ── bindings ── */
const executors = new Map<string, Executor>();
/** A module registers the implementation of its binding (`binding.handler`). */
export function registerCapabilityExecutor(handler: string, fn: Executor): void { executors.set(handler, fn); }
export const capabilityExecutorRegistered = (handler: string) => executors.has(handler);

/* ── the snapshot the dispatcher reads (cached native inputs, live local prefs) ── */
let cachedInputs: ResolverInputs | null = null;
/** Cached native facts older than this are never decided on without a fresh read. */
export const CACHE_MAX_AGE_MS = 120000;
/** A consent change made from this app (arm/disarm) drops the cache at once. */
export function invalidateCapabilityInputs(): void { cachedInputs = null; }
setConsentChangeListener(invalidateCapabilityInputs);
let refreshing: Promise<ResolverInputs> | null = null;
let inputsOverride: (() => ResolverInputs) | null = null;
/** Tests: the resolver inputs the dispatcher uses (no launcher). */
export function setDispatchInputsForTests(f: (() => ResolverInputs) | null): void { inputsOverride = f; cachedInputs = null; }
async function refreshInputs(): Promise<ResolverInputs> {
  refreshing ??= loadCapabilityInputs().then(i => { cachedInputs = i; return i; }).finally(() => { refreshing = null; });
  return refreshing;
}
const needsNative = (id: string | undefined) => {
  if (!id || id.startsWith('shortcut:')) return true;
  const d = declaredCapability(id);
  return !d || (d.readinessFrom.kind !== 'always' && d.readinessFrom.kind !== 'host' && d.readinessFrom.kind !== 'not-in-this-build') || d.consentFrom.kind === 'ledger';
};
const RESERVED_UNKNOWN = { 'TAI Save to Notes': null, 'TAI Read Note': null, 'TAI Cloud': null, 'TAI ChatGPT': null };
/** Cached native inputs + live local prefs (shortcut approvals, switches, cloud settings, the navigator). */
const localInputs = (): ResolverInputs => ({ ...(cachedInputs ?? { native: null, consent: null, reserved: RESERVED_UNKNOWN }), shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), navigator: navigatorAvailable(), asOf: Date.now() });
/** The snapshot for a capability that needs no fresh native facts: synchronous (an approval card is raised in the
 *  same tick as before migration) and launcher-free. */
function localSnapshot(): CapabilitySnapshot {
  if (inputsOverride) return resolveTaiCapabilities(inputsOverride());
  // No launcher call here: a host rule or LocAI-only capability never depends on (or triggers) native reads.
  return resolveTaiCapabilities(localInputs());
}
/** The snapshot as the dispatcher sees it right now, without waiting: cached native facts, live local switches. */
export const currentCapabilitySnapshot = (): CapabilitySnapshot => localSnapshot();
/** Refresh the cached native facts (manifests, consent, reserved shortcuts) off the critical path. */
export async function refreshCapabilityInputs(): Promise<CapabilitySnapshot> { if (!inputsOverride) await refreshInputs().catch(() => undefined); return localSnapshot(); }
/** The live snapshot the dispatcher would use now. A native-backed capability (senses, shortcuts, lanes, ledger consent)
 *  reads the launcher's manifests and consent fresh for this run, exactly as the v6.8.5 calendar path did each turn;
 *  host rules and LocAI's own capabilities never wait on the launcher. */
export async function dispatchSnapshot(id?: string): Promise<CapabilitySnapshot> {
  if (inputsOverride) return resolveTaiCapabilities(inputsOverride());
  if (needsNative(id)) { await refreshInputs().catch(() => undefined); return resolveTaiCapabilities(localInputs()); }
  return localSnapshot();
}

/* ── single-use owner confirmations (like Ask-first shortcuts): bound to one capability and one exact argument set ── */
const confirmations = new Map<string, { id: string; argsKey: string; expiresAt: number }>();
const argsKey = (a: Record<string, unknown> = {}) => JSON.stringify(Object.keys(a).sort().map(k => [k, a[k]]));
/** Called only by deterministic owner-confirmation paths (a tap, the owner's "yes", a confirmed preview). */
export function confirmCapabilityRun(id: string, args: Record<string, unknown> = {}, now = Date.now()): string {
  const token = `cap-${now.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  confirmations.set(token, { id, argsKey: argsKey(args), expiresAt: now + 120000 });
  return token;
}
const confirmationPending = (token: string | undefined, id: string) => { const c = token ? confirmations.get(token) : undefined; return !!c && c.id === id && c.expiresAt > Date.now(); };
function takeConfirmation(token: string | undefined, id: string, args: Record<string, unknown>): boolean {
  const c = token ? confirmations.get(token) : undefined;
  if (!c) return false;
  confirmations.delete(token!);
  return c.id === id && c.argsKey === argsKey(args) && c.expiresAt > Date.now();
}

/* ── hooks for later gates ── */
export type DuplicateHit = { at: number; title: string; stillExists?: boolean | null };
export type DuplicateGuard = (capability: TaiCapability, args: Record<string, unknown>) => Promise<DuplicateHit | null> | DuplicateHit | null;
let duplicateGuard: DuplicateGuard | null = null;
export function setDuplicateGuard(g: DuplicateGuard | null): void { duplicateGuard = g; }
type Phase2 = (r: Phase2Record) => Promise<unknown> | unknown;
const phase2 = new Set<Phase2>();
/** Register phase-2 work (verification, Activity Ledger, memory). Runs after the reply, never blocking it. */
export function onCapabilityPhase2(f: Phase2): () => void { phase2.add(f); return () => { phase2.delete(f); }; }

/* ── v6.8.6.3 Gate A (A03): the durable pending-action journal, installed by phase2.ts. `begin` is written before a
   recordable action executes; `complete` replaces it with the final record when the run ends (phase 2 then records it
   in the Activity Ledger and clears it). The dispatcher never depends on the journal working: a failing journal is the
   journal's problem to surface, never a reason to run or not run an action. ── */
export interface PendingJournal { begin(r: Phase2Record): void; complete(r: Phase2Record): void }
let journal: PendingJournal | null = null;
export function setPendingJournal(j: PendingJournal | null): void { journal = j; }
const journalSafely = (f: () => void) => { try { f(); } catch { /* the journal reports its own failures */ } };

/* ── observation (smoke panel, tests) ── */
export interface DispatchLogEntry { at: number; id: string; requestedBy: RequestedBy; status: DispatchStatus; overheadMs: number; ms: number; turnId?: string; queuedMs?: number }
const log: DispatchLogEntry[] = [];
export const dispatchLog = (): readonly DispatchLogEntry[] => log;
export function resetDispatcherForTests(): void { log.length = 0; confirmations.clear(); tails.clear(); cachedInputs = null; duplicateGuard = null; phase2.clear(); journal = null; }

/* ── one run per capability id: a chained queue (A01). Each run appends itself to the id's chain and waits for every run
   ahead of it, so exactly one executes at a time and they execute in arrival order. A waiter that is cancelled leaves at
   once; the runs behind it still wait for the runs ahead of it (the chain includes them). ── */
const tails = new Map<string, Promise<void>>();
interface QueueSlot { ahead: Promise<void> | null; release: () => void }
function enterQueue(id: string): QueueSlot {
  const ahead = tails.get(id) ?? null;
  let open!: () => void;
  const mine = new Promise<void>(r => { open = r; });
  const tail = (ahead ?? Promise.resolve()).then(() => mine);
  tails.set(id, tail);
  let released = false;
  return { ahead, release: () => { if (released) return; released = true; open(); void tail.then(() => { if (tails.get(id) === tail) tails.delete(id); }); } };
}
/** Tests and the smoke panel: how many runs of this id are executing or waiting (0 when idle). */
export const capabilityQueueBusy = (id: string) => tails.has(id);

let seq = 0;
const briefArgs = (args: Record<string, unknown>) => Object.entries(args).filter(([k]) => !['body', 'text', 'notes'].includes(k)).map(([k, v]) => `${k}: ${String(typeof v === 'object' ? JSON.stringify(v) : v).replace(/\s+/g, ' ').slice(0, 80)}`).join(' · ').slice(0, 300);
const newActivityId = (at: number) => `act-${at.toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** v6.8.8.13 s2 (Gate 0.2): why nothing may leave this Mac on a run from this origin, or null: Zero-egress (or cloud settings
 *  that cannot be read), then an automation he did not allow to. Read as it is asked, so a change applies at once. */
function staysReason(origin: TurnOrigin): string | null {
  return cloudBlockedReason(loadCloudPrefs())
    ?? (origin.kind === 'trigger' && !origin.allowCloud ? `“${origin.name}” is set to keep everything on this Mac (its switch “May use things that leave this Mac” is off).` : null);
}

function refusalFor(c: TaiCapability, req: DispatchRequest, origin: TurnOrigin, letTaiDecide: boolean, args = req.args): string | null {
  if (!c.enabled) return `${c.title} is switched off in Abilities.`;
  // v6.8.6.3 Gate D: senses that look at the Mac are off for remote turns unless the owner turned them on for remote use.
  if (req.origin?.startsWith('remote:') && LOOK_SENSE_IDS.has(c.id) && !req.remoteLookAllowed) return `${c.title} is off for requests from your phone. Turn on "Let remote requests look at this Mac" in Native capabilities → Remote access.`;
  // Nothing spends, with one exception (v6.8.7.5 Gate 8): the Hub, switched on above, and only while the owner has set
  // both dollar limits. Which limit is missing is said. Each run's own cost is checked against the limits by its binding
  // (controls/taiHub.ts), immediately before it acts. A model never reaches it (not model-callable; refused below).
  if (policyEffect(c.effect) === 'spend' || c.method === 'hub-escalation') {
    if (c.id !== HUB_CAPABILITY_ID) return SPEND_REFUSAL;
    if (req.requestedBy !== 'owner-intent' && req.requestedBy !== 'system') return `${c.title} is not something TIA’s model may call. Only you can ask for it.`;
    const missing = missingLimit();
    if (missing) return missing;
  }
  // v6.8.6.3 Gate A (A04): Zero-egress refuses everything whose residency is not this Mac. Checked here, at the one execution
  // point, whatever asked. v6.8.8.13 s1: settings that cannot be read refuse the same (they refused cloud lanes only), and so
  // does an ability that runs on this Mac and sends something out (`egress`: a page opened in his browser, his own shortcut that sends).
  // v6.8.8.13 s2 (Gate 0.2): an automation he did not allow to use things that leave this Mac is held by the same rule, here.
  const why = leavesMac(c, args) ? staysReason(origin) : null;
  if (why) return `${c.title} can’t run: ${why}`;
  if (req.requestedBy === 'apple-tool-call') {
    if (req.exec || req.readinessCheckedByBinding || req.beforeExecute) return 'A model cannot supply an implementation or skip readiness.';
    if (!letTaiDecide) return 'Let TIA decide is off: TIA acts only on your explicit requests.';
    if (!c.modelCallable || c.effect !== 'read') return `${c.title} is not something TIA’s model may call. Only you can ask for it.`;
    if (c.readiness !== 'ready') return `${c.title} is not ready${c.readinessReason ? `: ${c.readinessReason}` : '.'}`;
    if (c.approval.policy !== 'auto') return `${c.title} needs your approval, so TIA’s model cannot call it.`;
  }
  if (!req.readinessCheckedByBinding && (c.readiness === 'unavailable' || c.readiness === 'not-set-up' || c.readiness === 'not-ready')) return `${c.title} is not available${c.readinessReason ? `: ${c.readinessReason}` : '.'}`;
  if (c.approval.policy === 'refused') return `${c.title} can’t run: ${c.approval.source}.`;
  return null;
}

/* v6.8.8.6 Gate V (V1): a read of Ty's mail, reminders, contacts or calendar is a job she is doing, so she shows it working
   (hands/events.ts) for as long as its executor runs, wherever the read was asked from (a reader, a brain's tool call).
   A read the dispatcher refuses or that waits for approval never runs, so it never shows. */
const READ_WORK: Readonly<Record<string, string>> = Object.freeze({
  'sense.mail.read': 'Reading Mail', 'sense.mail.message': 'Reading Mail', 'sense.reminders.read': 'Reading Reminders',
  'sense.contacts.read': 'Reading Contacts', 'sense.calendar.read': 'Reading the calendar',
  // v6.8.8.11 s2 (Gate C): the first of these may wait on macOS's question, so she shows what she is doing
  'sense.desktop.finder': 'Reading your Finder selection', 'sense.desktop.browser': 'Reading your browser tab',
  'locai.code.read': 'Reading LocAI’s own code' });
let readSeq = 0;
export async function dispatchCapability<T = unknown>(request: DispatchRequest): Promise<DispatchOutcome<T>> {
  const t0 = performance.now(), at = Date.now(), activityId = newActivityId(at);
  // v6.8.6.3 Gate D / Stage 3 F0.2: provenance and remote/trigger rules come from the origin bound to THIS request's turn
  // (never from the request's own fields, never from whichever turn happens to be running).
  const resolved = resolveOrigin(request), origin: TurnOrigin = resolved.origin;
  const remote = origin.kind === 'remote' ? origin : null, trigger = origin.kind === 'trigger' ? origin : null;
  const req: DispatchRequest = { ...request, origin: originLabel(origin), remoteLookAllowed: !!remote?.lookSenses };
  let waited = 0, execMs = 0, queuedMs = 0, journaled = false;
  /** Gate A5: the action id this run claimed at the launcher (its outcome is written there too). */
  let claimed: string | null = null;
  const args = structuredClone(req.args ?? {});
  let approvalValidate: (() => Promise<void>) | undefined;
  const confirmationExpiry = req.confirmation ? confirmations.get(req.confirmation)?.expiresAt : undefined;
  let refreshAfter = false;
  const done = (status: DispatchStatus, reason: string, c: TaiCapability | null, extra: Partial<DispatchOutcome<T>> = {}, approval: Phase2Record['approval'] = null): DispatchOutcome<T> => {
    if (refreshAfter) { refreshAfter = false; setTimeout(() => void refreshInputs().catch(() => undefined), 0); }
    const ms = Math.round(performance.now() - t0), overheadMs = Math.max(0, Math.round((performance.now() - t0 - waited - execMs) * 100) / 100);
    log.push({ at, id: req.id, requestedBy: req.requestedBy, status, overheadMs, ms, ...(req.turnId ? { turnId: req.turnId } : {}), ...(queuedMs ? { queuedMs: Math.round(queuedMs) } : {}) }); if (log.length > 200) log.shift();
    // F0.3: the action's state on its turn comes from what the dispatcher did, never from the model's words.
    if (c && req.turnId && recordsActivity(c.effect)) {
      const by = status === 'declined' ? (approval?.by?.startsWith('no answer') ? 'no answer' as const : approval?.by?.startsWith('unattended') || trigger ? 'unattended' as const : 'owner' as const) : status === 'refused' || status === 'duplicate' || status === 'cancelled' ? 'policy' as const : undefined;
      const st: TaiActionState = status === 'ran' || status === 'uncertain' ? 'unknown' : status === 'failed' ? 'failed' : 'refused';
      const detail = status === 'uncertain' ? 'outcome uncertain: check it' : status === 'ran' ? (c.verification ? 'checking' : 'not checked automatically') : status === 'duplicate' ? 'already done recently' : status === 'cancelled' ? 'cancelled' : status === 'declined' && trigger ? 'waiting for your approval in TIA Activity' : reason;
      setActionState({ turnId: req.turnId, capabilityId: c.id, title: c.title, state: st, activityId, detail, ...(by ? { by } : {}) });
    }
    let pending: Promise<unknown> | null = null;
    // Phase 2: an action that changes something is always recorded (also its refusal or duplicate stop); reads are
    // recorded on the turn receipt by the caller. Verification and memory run only after a run.
    const recordable = c && recordsActivity(c.effect) && phase2.size > 0;
    const runsVerification = c && status === 'ran' && phase2.size > 0;
    if (recordable || runsVerification) {
      const record: Phase2Record = { capability: c!, request: { ...req, signal: undefined, exec: undefined, approve: undefined, beforeExecute: undefined, args }, status, reason, ...(extra.result ? { result: extra.result as ExecResult } : {}),
        ...(extra.error ? { error: String((extra.error as Error)?.message ?? extra.error).slice(0, 400) } : {}), at, ms, approval, activityId };
      if (journaled) journalSafely(() => journal?.complete(record));
      pending = new Promise(resolve => setTimeout(resolve, 0)).then(() => Promise.allSettled([...phase2].map(f => Promise.resolve().then(() => f(record)))));
    }
    return { status, reason, capability: c, overheadMs, ms, pendingVerification: pending, activityId, ...extra };
  };

  // 1. resolve (fails closed)
  // Gate S R2 (1b latency): a native-backed run decides from the cached native facts when it has them (the background
  // refresh keeps them current; LocAI Senses and the consent ledger still enforce every native call, so a stale "allowed"
  // fails closed there). Only when the cached view would refuse or ask, and on a cold cache, are fresh facts awaited, so
  // "arm, then ask" still works. Before, every native-backed run waited for a launcher round trip on TAI's critical path.
  const native = needsNative(req.id) && !inputsOverride;
  const fromCache = native && cachedInputs != null && Date.now() - cachedInputs.asOf < CACHE_MAX_AGE_MS;
  let snap = !native ? localSnapshot() : fromCache ? localSnapshot() : await dispatchSnapshot(req.id);
  refreshAfter = fromCache;   // after the run, never competing with it
  let c = snap.entries.find(e => e.id === req.id) ?? null;
  if (fromCache && (!c || refusalFor(c, req, origin, snap.letTaiDecide) || policyNeedsAsk(c.approval.policy))) {
    snap = await dispatchSnapshot(req.id); c = snap.entries.find(e => e.id === req.id) ?? null;
  }
  if (!c) return done('refused', `TIA has no capability called ${req.id}.`, null);
  if (req.signal?.aborted) return done('cancelled', 'Cancelled.', c);
  // 2–3 readiness, switches, requester rules, refused policies
  const refused = refusalFor(c, req, origin, snap.letTaiDecide);
  if (refused) return done('refused', refused, c);
  // v6.8.6.6 Gate 2a: a consequential action has one stable id. One that was already attempted (completed, failed, or
  // uncertain) is never executed again under that id, and is not even asked about again: TIA reads its record.
  const consequential = recordsActivity(c.effect);
  const actionId = consequential ? (req.actionId ?? (req.confirmation ? `confirm:${req.confirmation}` : activityId)) : undefined;
  if (actionId && actionId !== activityId) {
    const prior = findAction(actionId);
    if (prior) return done('duplicate', existingActionSentence(prior), c, { existingAction: prior, actionId });
    // v6.8.8.6 session 2 (Gate A5): another window or browser may hold it at the launcher (read only here; the claim is
    // taken immediately before execution). A failed read is not a refusal yet: the claim below decides.
    const held = await actionClaimTransport()?.read(actionId).catch(() => null);
    if (held) return done('duplicate', claimSentence(held), c, { existingAction: claimAsRecord(held), actionId });
  }
  // F0.2 fail closed: while a remote or trigger turn is in flight, a request that names no turn cannot be attributed. If
  // it would need an approval or look at the Mac, it is refused rather than guessed (an owner click on the Mac carries
  // its own single-use confirmation and is not ambiguous).
  if (!resolved.bound && nonLocalInFlight() > 0 && (LOOK_SENSE_IDS.has(c.id) || ((policyNeedsAsk(c.approval.policy) || req.callerAlwaysAsks === true) && !confirmationPending(req.confirmation, c.id))))
    return done('refused', `${c.title} didn’t run: a remote or scheduled request is in progress and LocAI couldn’t tell which conversation asked. Ask again in a moment.`, c);
  // Stage 3 Gate G: an unattended trigger never runs anything that needs approval (the trigger runner files a pending approval
  // instead), and nothing that leaves this Mac unless the owner allowed it for that trigger (refusalFor, above).
  if (trigger) {
    if (LOOK_SENSE_IDS.has(c.id) || c.id.startsWith('mic.') || c.id === 'scribe.start') return done('refused', `${c.title} never runs unattended (no microphone, screen or camera from a trigger).`, c);
  }
  // 3. approval
  let approval: Phase2Record['approval'] = { policy: c.approval.policy, by: 'policy', at: Date.now() };
  /* v6.8.8.9 s9 (S8): an event or a reminder he set to "On her own" runs without its card only on his own turn at the Mac; from
     an automation or his phone it still asks (the safer reading: "On her own" is his choice for what he says to her here). */
  const mustAsk = policyNeedsAsk(c.approval.policy) || req.callerAlwaysAsks === true || ((!!trigger || !!remote) && OWN_CHOICE_CARD_IDS.has(c.id));
  /* v6.8.8.8 s10Z (F6). Ty's 12-13 run: "Remind me to pack tomorrow at 8 PM." again was rightly refused as a duplicate, and
     her line reached him 14.9 s after his turn closed, 3.5 s of it the read: the reminder's card was put up and waited for
     his answer (this step 3) before the duplicate guard (step 5) refused what he had just approved. A run that will ask
     him is checked against the duplicate guard first, so he is never asked to approve what will be refused; the guard
     runs again immediately before execution, as before (a duplicate queued behind its original is still stopped). */
  if (mustAsk && duplicateGuard && c.duplicateKey && policyEffect(c.effect) !== 'read' && !req.duplicateConfirmed && !confirmationPending(req.confirmation, c.id)) {
    const hit = await duplicateGuard(c, args);
    if (hit) return done('duplicate', `You already have ${hit.title} from ${sayDate(hit.at, { time: true })}. Do it again?`, c, { duplicate: hit });
  }
  const track = (state: TaiActionState) => { if (req.turnId && recordsActivity(c!.effect)) setActionState({ turnId: req.turnId, capabilityId: c!.id, title: c!.title, state, activityId }); };
  if (mustAsk && !confirmationPending(req.confirmation, c.id)) track('awaiting-approval');
  /* v6.8.8.12 s1 (A3): while a card is up, the action is one of the things that need Ty (needsTy.ts); it goes with the answer,
     a Stop or an error, whichever ends the wait. */
  const asked = async (ask: () => Promise<ApprovalAnswer>): Promise<ApprovalAnswer> => {
    const id = `approval:${activityId}`;
    emitNeed({ id, kind: 'approval', urgency: 'now', line: `${c!.title}: TIA waits for your yes.`, target: { space: 'hub', view: 'tai-companion', id: activityId } });
    try { return await ask(); } finally { clearNeed(id); }
  };
  if (mustAsk) {
    if (takeConfirmation(req.confirmation, c.id, args)) approval = { policy: c.approval.policy, by: 'owner confirmation', at: Date.now() };
    else if (trigger) {
      // Never approved unattended. The trigger's approver either reports the owner's STANDING approval for this trigger
      // (read-class only, exact arguments the owner saved, e.g. the brief's weather coordinates), or files a pending
      // approval for the owner and answers "not now". create/send/delete are never approved here, whatever it answers.
      const w = performance.now();
      let answer: ApprovalAnswer;
      try { answer = trigger.approve ? await trigger.approve(c, args) : { approved: false, by: 'unattended' }; } catch { answer = { approved: false, by: 'unattended' }; } finally { waited += performance.now() - w; }
      if (!(answer.approved && policyEffect(c.effect) === 'read' && !answer.args)) return done('declined', `${c.title} needs your approval; it is waiting for you in TIA Activity.`, c, {}, { policy: c.approval.policy, by: answer.approved ? 'unattended (trigger): only reads can be pre-approved' : answer.by ?? 'unattended (trigger)', at: Date.now() });
      approval = { policy: c.approval.policy, by: (answer.by ?? `owner standing approval (trigger ${trigger.name})`).slice(0, 80), at: Date.now() };
    } else if (remote) {
      // v6.8.6.3 Gate D: the owner is on a paired remote device, so the ask goes there: exact arguments, read-only (no
      // edits), time-bounded; no answer is a decline. The Mac's own card is not used for a remote turn.
      if (!remote.approve) return done('refused', `${c.title} needs your approval, and this remote device cannot answer approvals.`, c);
      const w = performance.now();
      let answer: ApprovalAnswer;
      const viaDevice = remote.approve, cap = c;
      try { answer = await asked(() => viaDevice(cap, args)); } catch { answer = { approved: false, by: 'no answer' }; } finally { waited += performance.now() - w; }
      if (req.signal?.aborted) return done('cancelled', 'Cancelled.', c);
      // Gate F: an Ask TIA approval may be answered on another of the owner's paired devices (the Remote TAI page).
      const by = (answer.by?.startsWith('owner on ') ? answer.by : `owner on ${remote.deviceName}`).slice(0, 80);
      if (!answer.approved) return done('declined', `You declined ${c.title}.`, c, {}, { policy: c.approval.policy, by: answer.by === 'no answer' ? 'no answer (remote)' : by, at: Date.now() });
      approvalValidate = answer.validate;
      if (answer.atMac && answer.args) Object.assign(args, answer.args);
      approval = { policy: c.approval.policy, by: answer.atMac ? 'owner' : by, at: Date.now() };
    } else if (!approvalsCanBeAsked()) {   // v6.8.8.13 s3 (Gate A2): TIA Home
      return done('refused', `${c.title} needs your yes, and ${NO_WINDOW_TO_ASK}`, c);
    } else if (req.approve) {
      const w = performance.now();
      let answer: ApprovalAnswer;
      const card = req.approve, cap = c;
      try { answer = await asked(() => card(cap, args)); } finally { waited += performance.now() - w; }
      if (req.signal?.aborted) return done('cancelled', 'Cancelled.', c);
      if (!answer.approved) return done('declined', `You declined ${c.title}.`, c, {}, { policy: c.approval.policy, by: answer.by ?? 'owner', at: Date.now() });
      if (answer.args) Object.assign(args, answer.args);
      approval = { policy: c.approval.policy, by: answer.by ?? 'owner', at: Date.now() };
    } else return done('refused', `${c.title} needs your confirmation first.`, c);
  }
  if (mustAsk) track('authorized');
  // 4. one run per id (A01): wait behind every earlier run of this capability, in order. The owner's approval was asked
  //    before joining the queue, so an open card never blocks other runs.
  const exec = req.exec ?? (c.binding.handler ? executors.get(c.binding.handler) : undefined);
  if (!exec) return done('refused', `${c.title} has no implementation in this build.`, c);
  const slot = enterQueue(c.id);
  try {
    if (slot.ahead) {
      const w = performance.now();
      const aborted = req.signal ? new Promise<void>(r => { if (req.signal!.aborted) r(); else req.signal!.addEventListener('abort', () => r(), { once: true }); }) : null;
      await (aborted ? Promise.race([slot.ahead, aborted]) : slot.ahead);
      queuedMs = performance.now() - w; waited += queuedMs;
      if (req.signal?.aborted) return done('cancelled', 'Cancelled.', c, {}, approval);
      // The world may have changed while this run waited: re-check readiness, switches, requester rules and policy.
      const snap2 = await snapshotFor(req.id);
      const c2 = snap2.entries.find(e => e.id === req.id) ?? null;
      if (!c2) return done('refused', `TIA has no capability called ${req.id}.`, c, {}, approval);
      const refused2 = refusalFor(c2, req, origin, snap2.letTaiDecide, args);
      if (refused2) return done('refused', refused2, c2, {}, approval);
      if (!mustAsk && policyNeedsAsk(c2.approval.policy)) return done('refused', `${c2.title} now needs your confirmation first.`, c2, {}, approval);
      c = c2;
    }
    // 5. local duplicate guard (create/send/delete with a duplicate key), immediately before execution, so a duplicate
    //    queued behind its original sees the original's record.
    if (duplicateGuard && c.duplicateKey && policyEffect(c.effect) !== 'read' && !req.duplicateConfirmed) {
      const hit = await duplicateGuard(c, args);
      if (hit) return done('duplicate', `You already have ${hit.title} from ${sayDate(hit.at, { time: true })}. Do it again?`, c, { duplicate: hit }, approval);
    }
    if (req.signal?.aborted) return done('cancelled', 'Cancelled.', c, {}, approval);
    // Corrective TAI02/03/04: authority may expire or be revoked during ANY awaited work, including duplicate checks.
    if (confirmationExpiry != null && Date.now() >= confirmationExpiry) return done('refused', 'That confirmation expired while waiting. Review the action again.', c, {}, approval);
    try {
      if (origin.kind !== 'local') await origin.validate?.(c, args);
      await approvalValidate?.();
      await req.beforeExecute?.();
    } catch (e) { return done('refused', String((e as Error)?.message ?? e).slice(0, 300), c, {}, approval); }
    if (req.signal?.aborted) return done('cancelled', 'Cancelled.', c, {}, approval);
    // v6.8.8.13 s2 (Gate 0.2): what leaves this Mac is looked at once more with the arguments as they will run: he may have
    // edited the address on the card, or turned Zero-egress on while the card was up.
    const stays = staysReason(origin);
    if (stays && leavesMac(c, args)) return done('refused', `${c.title} can’t run: ${stays}`, c, {}, approval);
    // 6. execute through the binding. A recordable action is journaled first (A03): if LocAI stops mid-action, the
    //    journal still knows it started, and recovery records it as interrupted (never re-runs it).
    // v6.8.6.6 Gate 2a: the intent first, durably — what was approved, the exact parameters, by whom, and when the attempt
    // started. No durable intent, no action. Another tab or an earlier page holding the same id stops this run here.
    if (actionId && recordsActivity(c.effect)) {
      // v6.8.8.6 session 2 (Gate A5): the launcher's claim first. The first claim wins; anyone after gets its record and
      // does not run. No claim (the launcher did not answer), no action.
      const claims = actionClaimTransport();
      if (claims) {
        let answer: Awaited<ReturnType<typeof claims.claim>>;
        try { answer = await claims.claim({ actionId, capabilityId: c.id, title: c.title, paramsDigest: paramsDigest(args) }); }
        catch (e) { return done('refused', `I couldn't claim ${c.title} at LocAI's launcher before doing it, so I didn't do it. Nothing was changed. ${String((e as Error)?.message ?? e).slice(0, 120)}`.slice(0, 400), c, { actionId }, approval); }
        if (!answer.ok) return done('duplicate', claimSentence(answer.existing), c, { existingAction: claimAsRecord(answer.existing), actionId }, approval);
        claimed = actionId;
      }
      try {
        beginAction({ actionId, activityId, capabilityId: c.id, title: c.title, paramsDigest: paramsDigest(args), params: briefArgs(args), approval: approval ? { by: approval.by, at: approval.at, policy: approval.policy } : null, attemptedAt: Date.now(), turnId: req.turnId ?? null });
      } catch (e) {
        // The launcher's claim is ours but the browser record could not be written: the action does not run, and the claim
        // is closed as failed so it never reads as uncertain.
        if (claimed) void actionClaimTransport()?.finish(claimed, 'failed', 'its browser record could not be written; it did not run').catch(() => undefined);
        claimed = null;
        if (e instanceof DuplicateActionError) return done('duplicate', existingActionSentence(e.existing), c, { existingAction: e.existing, actionId }, approval);
        const why = e instanceof ActionIntentError ? e.message : String((e as Error)?.message ?? e);
        return done('refused', `I couldn't save a record of ${c.title} before doing it, so I didn't do it. Nothing was changed. ${why}`.slice(0, 400), c, { actionId }, approval);
      }
    }
    if (recordsActivity(c.effect) && phase2.size > 0 && journal) {
      const cap = c;
      journalSafely(() => journal?.begin({ capability: cap, request: { ...req, signal: undefined, exec: undefined, approve: undefined, beforeExecute: undefined, args }, status: 'ran', reason: 'started', at, ms: 0, approval, activityId }));
      journaled = true;
    }
    track('executing');
    const e0 = performance.now();
    // After the run, the outcome: completed / failed / uncertain. A failed outcome write is said, never hidden.
    const outcome = (o: 'completed' | 'failed' | 'uncertain', detail: string | null) => {
      if (!actionId || !recordsActivity(c!.effect)) return {};
      // Gate A5: the launcher's claim gets the same outcome. A failed write leaves it reading "uncertain": never re-run.
      if (claimed) void actionClaimTransport()?.finish(claimed, o, detail).catch(() => undefined);
      const ok = finishAction(actionId, o, detail);
      return ok ? { actionId, outcomeRecorded: true } : { actionId, outcomeRecorded: false };
    };
    const unrecorded = (r: { outcomeRecorded?: boolean }, text: string) => r.outcomeRecorded === false ? `${text} I couldn't record the outcome, so it shows as uncertain in TIA Activity.` : text;
    try {
      const capability = c, caption = READ_WORK[c.id] && (request.args as { firstGrant?: unknown } | undefined)?.firstGrant === true ? 'Asking macOS for permission' : READ_WORK[c.id];   // v6.8.8.11 s2: his Test permission reads nothing
      const run = () => exec(args, { capability, request: req, signal: req.signal, stays });
      const result = await (caption ? whileWorking(`read:${c.id}:${++readSeq}`, caption, run) : run()) as ExecResult<T>;
      execMs = performance.now() - e0;
      const o = outcome('completed', null);
      return done('ran', unrecorded(o, `${c.title} ran.`), c, { result, ...o }, approval);
    } catch (e) {
      execMs = performance.now() - e0;
      const msg = String((e as Error)?.message ?? e).slice(0, 400);
      // A timeout, or a cancel after the action started, cannot be confirmed either way: uncertain, never retried blindly.
      if (isUncertainError(e) || req.signal?.aborted) {
        const why = req.signal?.aborted && !isUncertainError(e) ? 'cancelled while it was running' : 'it timed out';
        const o = outcome('uncertain', why);
        return done('uncertain', unrecorded(o, `I can't confirm whether ${c.title} happened (${why}). I won't retry it; check it first.`), c, { error: e, ...o }, approval);
      }
      const o = outcome('failed', msg);
      return done('failed', unrecorded(o, msg), c, { error: e, ...o }, approval);
    }
  } finally { slot.release(); }
}

/** The snapshot a run decides on: cached native facts while fresh (the background refresh keeps them current), else a
 *  fresh read; host rules and LocAI's own capabilities never wait on the launcher. */
async function snapshotFor(id: string): Promise<CapabilitySnapshot> {
  if (inputsOverride || !needsNative(id)) return localSnapshot();
  const fresh = cachedInputs != null && Date.now() - cachedInputs.asOf < CACHE_MAX_AGE_MS;
  return fresh ? localSnapshot() : dispatchSnapshot(id);
}
