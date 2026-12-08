import { asTurnJob, busyLine, JobBusy } from '../jobs/inTurn';
import { recordModelSaw, requestDigest } from '../../knowing/modelSaw';
// ── brains/cloudLane.ts (v6.8.6 Gate B) — TAI's two Shortcuts cloud lanes on TAI's existing router ──
//
//   Apple Cloud  "TAI Cloud" shortcut → Use Model (Private Cloud Compute). An escalation target inside TAI's local modes:
//                automatically when the typed route says reasoning_depth "deep" or needs_frontier (never for turns
//                that need fresh information: PCC has no web access), and on explicit owner phrases (cloudIntents.ts).
//   MacGPT       "TAI ChatGPT" shortcut → Use Model → ChatGPT extension (OpenAI via Apple's ChatGPT integration). Only
//                when the owner selects it in the model selector or explicitly asks; never automatically, never as a
//                fallback.
// Both are non-streamed: TIA shows her deliberating look from real heartbeats (route.cloud.state "running"), may speak
// one bridge line in voice sessions, then the whole answer goes through the adapter's existing SpeechSegments path
// (first sentence first). A failure falls back to the local brain that would otherwise have answered and is recorded
// (escalation-failed), never silent. $0 to LocAI; daily limits apply and are unknown; no quota number is ever shown.
import { runShortcut, listTaiShortcuts, LANE_SHORTCUTS, ShortcutRunError, type ShortcutOutcome } from '../senses/shortcuts';
import { buildCloudPrompt, CloudPromptTooLong, BRIDGE_LINES } from './cloudPrompt';
import { explicitCloudLane, type CloudLane } from './cloudIntents';
import { BRAIN_MANIFESTS } from './manifests';
import { personaFor } from '../persona';
import { loadTaiBehavior } from '../behaviorPrefs';
import { loadCloudPrefs, cloudBlockedReason, type CloudPrefsRead } from '../cloudPrefs';
import { lookRequest } from '../senses/look';
import type { TaiResponder, TaiResponderContext } from '../responder';
import type { TaiCloudRoute, TaiReadiness } from '../sessionProtocol';
import type { Brain } from '../contracts';
import { dispatchCapability } from '../capabilities/dispatch';
import { cloudSafeHistory, type SourceCloudPermissions } from '../sourcePolicy';
import { whileTurnDoing } from '../floor/turnFloor';
import { readPccQuota, autoEscalationAllowed, spentNotice, notePccEscalation, notePccQuotaError, looksLikeQuotaError, type PccQuota } from './pccQuota';
import { notePccShortcutCall, SHORTCUT_REACHED_CLOUD } from './pccServe';
/** v6.8.6.5 Gate 4c: each private source needs its own off-device permission, per lane.
 *  v6.8.8.2 Gate B (B1): Ty, 11-24: "PCC may read all of Ty's private sources (Mail, Calendar, Contacts, Reminders, Notes,
 *  Spotlight results, desk and screen descriptions). I already store my digital life in Apple's iCloud infrastructure, so
 *  to me this is no different." This applies to the Apple Cloud lane ONLY: never MacGPT, never any Hub or Roundtable
 *  provider. A picture Ty confirmed may go to Apple's private cloud as well (qwenResponder.ts: the preview he approved,
 *  when the private cloud takes pictures and may be used), never to MacGPT, the Hub or a Roundtable. */
export const SOURCE_CLOUD_PERMISSIONS: Readonly<Record<CloudLane, SourceCloudPermissions>> = Object.freeze({
  'apple-cloud': Object.freeze({ mail: true, reminders: true, contacts: true, shelf: true, hands: true }),
  macgpt: Object.freeze({}),
});

export const LANE_LABEL: Readonly<Record<CloudLane, string>> = Object.freeze({ 'apple-cloud': 'Apple Cloud', macgpt: 'MacGPT' });
export const LANE_DESTINATION: Readonly<Record<CloudLane, NonNullable<TaiCloudRoute['destination']>>> = Object.freeze({ 'apple-cloud': 'apple-private-cloud-compute', macgpt: 'openai-via-apple' });
export const DESTINATION_COPY: Readonly<Record<NonNullable<TaiCloudRoute['destination']>, string>> = Object.freeze({
  'apple-private-cloud-compute': 'Apple Private Cloud Compute', 'openai-via-apple': 'OpenAI via Apple’s ChatGPT integration', 'owner-shortcut': 'Your shortcut',
});
/** Spend and quota wording. LocAI pays nothing; the daily limit is Apple's (or OpenAI's) and is not visible to LocAI. */
export const LANE_COST_COPY = '$0 to LocAI · daily limit applies';
/** A bridge line is skipped when the answer arrives within this long. */
export const BRIDGE_DELAY_MS = 1500;

export class CloudLaneError extends Error {
  constructor(public lane: CloudLane, public outcome: ShortcutOutcome | 'too-long' | 'non-text', message: string, public route: TaiCloudRoute) { super(message); this.name = 'CloudLaneError'; }
}

/** The owner-facing reason for a failed lane run. A failure that might be the quota says so, and only "may be". */
export function laneFailureLabel(lane: CloudLane, outcome: CloudLaneError['outcome']): string {
  const who = LANE_LABEL[lane];
  if (outcome === 'timed-out') return `${who} took too long and was stopped`;
  if (outcome === 'runner-lost') return `LocAI Senses stopped reporting on ${who}`;
  if (outcome === 'cancelled') return `${who} was cancelled`;
  if (outcome === 'too-long') return `This request is too long for ${who}`;
  if (outcome === 'non-text') return `${who} answered with something that isn’t text`;
  if (outcome === 'busy') return `${who} is busy with another request`;
  if (outcome === 'unavailable' || outcome === 'launch-failed') return `${who} is unavailable (LocAI Senses could not run the shortcut)`;
  return lane === 'apple-cloud' ? 'Apple Cloud unavailable (may be the daily limit)' : 'MacGPT is unavailable (may be the daily limit)';
}

export interface CloudLaneDeps {
  run?: typeof runShortcut; list?: typeof listTaiShortcuts; prefs?: () => CloudPrefsRead; now?: () => number;
  /** v6.8.7.3 D1: the private-cloud quota state (Apple's report, or LocAI's own count). Default: brains/pccQuota.ts. */
  quota?: () => Promise<PccQuota>;
  /** v6.8.8.2 Gate B (B5): the private cloud holds the deep seat (deepSeat.ts). Then the deep seat IS the private cloud,
   *  streamed through fm serve, and an automatic escalation through the Shortcut would ask it the same question twice. */
  deepIsPcc?: () => boolean;
  /** v6.8.8.2 B9: the "TAI Cloud" Shortcut answers no turn. Every conversation mode passes true (host.ts); the lane's own
   *  mechanics (still the transport for Ty's own shortcuts and minutes polish) keep their tests without it. */
  retireAppleCloud?: boolean;
  /** Voice sessions speak a bridge line; text sessions never do. */
  voice?: boolean; bridgeDelayMs?: number; readinessTtlMs?: number;
}

/* ── readiness: the reserved shortcut is in the owner's TAI folder (or anywhere), cached briefly ── */
const readinessCache = new Map<CloudLane, { at: number; value: { readiness: TaiReadiness; reason?: string } }>();
export function resetCloudLaneReadinessForTests() { readinessCache.clear(); }
export async function laneReadiness(lane: CloudLane, deps: CloudLaneDeps = {}): Promise<{ readiness: TaiReadiness; reason?: string }> {
  const now = (deps.now ?? Date.now)(), hit = readinessCache.get(lane);
  if (hit && now - hit.at < (deps.readinessTtlMs ?? 30000)) return hit.value;
  const list = deps.list ?? listTaiShortcuts, name = LANE_SHORTCUTS[lane];
  let value: { readiness: TaiReadiness; reason?: string };
  try {
    const folder = await list();
    if (folder.names.includes(name)) value = { readiness: 'ready' };
    else if ((await list({ all: true })).names.includes(name)) value = { readiness: 'ready', reason: `“${name}” is outside the TAI folder; it still runs.` };
    else value = { readiness: 'not-set-up', reason: folder.folderMissing ? `Create a Shortcuts folder named TAI with a shortcut named “${name}”.` : `Add a shortcut named “${name}” to your TAI folder in Shortcuts.` };
  } catch (e) { value = { readiness: 'unavailable', reason: `LocAI Senses could not list Shortcuts: ${String((e as Error)?.message ?? e).slice(0, 160)}` }; }
  readinessCache.set(lane, { at: now, value });
  return value;
}

/** One lane run for one turn. Reports live state and the receipt through context.onRoute; resolves the answer text
 *  (already delivered through onText, after any bridge line), or rejects CloudLaneError after recording the failure. */
export async function runCloudLane(lane: CloudLane, text: string, context: TaiResponderContext, opts: { trigger: NonNullable<TaiCloudRoute['trigger']>; deps?: CloudLaneDeps }): Promise<string> {
  // v6.8.6.5 Gate 4c (replaces the v6.8.6.4 whole-conversation Mail block): runCloudLaneNow packs only the cloud-safe history.
  // v6.8.6.2 Gate B — every lane run (explicit, automatic, selected MacGPT, recipe) is capability `cloud.apple-cloud` /
  // `cloud.macgpt` through the governed dispatcher. The lane's own readiness check, data policy, receipts and failure
  // sentences are unchanged (the binding checks readiness itself and records the failure, as in v6.8.6).
  const run = await dispatchCapability<string>({ id: lane === 'apple-cloud' ? 'cloud.apple-cloud' : 'cloud.macgpt', args: { trigger: opts.trigger }, requestedBy: opts.trigger === 'auto' ? 'system' : 'owner-intent',
    turnId: context.currentTurnId, sessionId: context.sessionId, signal: context.signal, why: `${LANE_LABEL[lane]} (${opts.trigger})`, readinessCheckedByBinding: true,
    // v6.8.7.4 D1: the floor says so only while the private cloud is really being asked (the acknowledgment and the composer's line read it).
    exec: async () => ({ value: lane === 'apple-cloud' ? await whileTurnDoing(context.currentTurnId, 'private-cloud', () => runCloudLaneNow(lane, text, context, opts)) : await runCloudLaneNow(lane, text, context, opts) }) });
  if (run.status === 'ran') return run.result!.value;
  if (run.error) throw run.error;
  const reason = run.reason, startedAt = (opts.deps?.now ?? Date.now)();
  const failed: TaiCloudRoute = { lane, shortcut: LANE_SHORTCUTS[lane], state: run.status === 'cancelled' ? 'cancelled' : 'failed', trigger: opts.trigger, startedAt, destination: LANE_DESTINATION[lane], leftThisMac: false, outcome: 'not-approved', reason, ms: 0 };
  context.onRoute?.({ answeredBy: 'cloud', cloud: failed, escalationReason: `escalation-failed: ${reason}` });
  throw new CloudLaneError(lane, 'not-approved', reason, failed);
}

/* Test-only safety seam: focused cloud-policy tests can stop a lane after policy/dispatch and before shortcut invocation.
   It proves both that no lane ran and that nothing could leave the Mac. */
let transportIntercept: ((attempt: { lane: CloudLane; trigger: string }) => void) | null = null;
export function setCloudTransportIntercept(f: ((attempt: { lane: CloudLane; trigger: string }) => void) | null): void { transportIntercept = f; }
async function runCloudLaneNow(lane: CloudLane, text: string, context: TaiResponderContext, opts: { trigger: NonNullable<TaiCloudRoute['trigger']>; deps?: CloudLaneDeps }): Promise<string> {
  const deps = opts.deps ?? {}, now = deps.now ?? Date.now, prefs = (deps.prefs ?? loadCloudPrefs)();
  const name = LANE_SHORTCUTS[lane], startedAt = now();
  const base: TaiCloudRoute = { lane, shortcut: name, state: 'running', trigger: opts.trigger, startedAt, destination: LANE_DESTINATION[lane], leftThisMac: true };
  const report = (cloud: TaiCloudRoute, extra: Record<string, unknown> = {}) => context.onRoute?.({ answeredBy: 'cloud', cloud, ...extra });
  /* v6.8.6.5 Gate 4c: privacy follows the data. Turns derived from a private source (Mail, Reminders…), local answers made
     with them, and summaries of them are withheld from every off-device request (Private Cloud Compute included); the owner
     hears one line saying so. A private source needs its own off-device permission; none is granted in this build. */
  const safe = cloudSafeHistory(context.history, SOURCE_CLOUD_PERMISSIONS[lane]);
  let prompt;
  try {
    prompt = buildCloudPrompt({ lane, persona: personaFor(BRAIN_MANIFESTS[lane], context.behaviorText ?? loadTaiBehavior().text).text, turn: text, history: safe.history, memory: context.memory ?? null, share: prefs.macgptShare });
  } catch (e) {
    if (!(e instanceof CloudPromptTooLong)) throw e;
    const reason = laneFailureLabel(lane, 'too-long'), failed: TaiCloudRoute = { ...base, state: 'failed', outcome: 'too-long', reason, ms: 0, leftThisMac: false };
    report(failed, { escalationReason: `escalation-failed: ${reason}` });
    throw new CloudLaneError(lane, 'too-long', reason, failed);
  }
  const facts: TaiCloudRoute = { ...base, memoryIncluded: prompt.memoryIncluded, sensoryIncluded: prompt.sensoryIncluded, memoryForm: prompt.memoryForm, promptChars: prompt.promptChars,
    droppedTurns: prompt.droppedTurns, excludedSensoryTurns: prompt.excludedSensoryTurns };
  if (transportIntercept) {
    transportIntercept({ lane, trigger: opts.trigger });
    const reason = 'Stopped by the test transport interceptor before the shortcut ran: nothing left this Mac.', failed: TaiCloudRoute = { ...facts, state: 'failed', outcome: 'unavailable', reason, ms: 0, leftThisMac: false };
    report(failed, { escalationReason: `escalation-failed: ${reason}` });
    throw new CloudLaneError(lane, 'unavailable', reason, failed);
  }
  report(facts, { reason: `${LANE_LABEL[lane]} (${opts.trigger}) · ${DESTINATION_COPY[LANE_DESTINATION[lane]]}${safe.notice ? ` · ${safe.notice}` : ''}` });
  if (safe.notice) context.onText?.(`${safe.notice} `);
  // Voice only: one deterministic bridge line, unless the answer arrives first.
  let bridged = '';
  const bridge = deps.voice && context.onText ? setTimeout(() => {
    const lines = BRIDGE_LINES[lane], line = lines[Math.floor(startedAt / 1000) % lines.length];
    bridged = `${line} `; context.onText?.(bridged);
  }, deps.bridgeDelayMs ?? BRIDGE_DELAY_MS) : null;
  /* v6.8.6.5 Gate 4b: "what the model saw" for this cloud call (metadata only), recorded as it leaves the Mac. */
  void recordModelSaw({
    surface: 'tai', label: `TIA · ${LANE_LABEL[lane]}`, provider: lane, model: name, ...(context.currentTurnId ? { turnId: context.currentTurnId } : {}),
    supplied: [...(prompt.includedTurnIds ?? []).map(id => ({ id, kind: 'conversation-turn', revision: 'unknown', chars: null, extent: 'full' as const })),
      ...(prompt.memoryIncluded ? ((prompt.memoryForm === 'full' ? context.memory?.full.ids : context.memory?.compact.ids) ?? []).map(id => ({ id, kind: 'tai-memory', revision: 'unknown', chars: null, extent: 'full' as const })) : []),
      { id: context.currentTurnId ?? 'current-turn', kind: 'current-turn', revision: 'unknown', chars: text.length, extent: 'full' as const }],
    summaries: [],
    omitted: [...safe.withheld.map(w => ({ id: w.id, kind: 'conversation-turn', reason: `private source (${w.sources.join(', ')}): stays on this Mac` })), ...(prompt.droppedTurnIds ?? []).map(id => ({ id, kind: 'conversation-turn', reason: 'cloud prompt budget' })), ...(prompt.excludedTurnIds ?? []).map(id => ({ id, kind: 'conversation-turn', reason: 'what TIA saw is not shared with this lane (owner setting)' }))],
    budget: { basis: 'estimated', inputTokens: null, chars: prompt.promptChars },
    destination: { offDevice: true, decision: 'allowed', reason: DESTINATION_COPY[LANE_DESTINATION[lane]] },
    requestDigest: await requestDigest(prompt.text), coverage: 'itemized', body: prompt.text,
  }).catch(() => undefined);
  try {
    const r = await (deps.run ?? runShortcut)(name, prompt.text, { auth: { kind: 'lane', lane }, signal: context.signal,
      onHeartbeat: elapsedMs => report({ ...facts, lastHeartbeatAt: now(), elapsedMs }) });
    if (bridge) clearTimeout(bridge);
    if (r.outcome === 'non-text' || r.text == null) throw new CloudLaneError(lane, 'non-text', laneFailureLabel(lane, 'non-text'), { ...facts, state: 'failed', outcome: 'non-text', ms: r.ms, outputKind: r.outputKind, outputBytes: r.outputBytes });
    const answer = r.text.trim();
    if (lane === 'apple-cloud') { notePccEscalation(now()); notePccShortcutCall(true); }   // LocAI's own count; v6.8.8.2 Gate A: and the launcher's usage log
    report({ ...facts, state: 'answered', outcome: 'ok', ms: r.ms, elapsedMs: r.ms, outputKind: 'text', outputBytes: r.outputBytes },
      { answeredModel: { requested: LANE_DESTINATION[lane], resolved: `shortcut:${name}` } });   // the label names who answered
    context.onText?.(answer);
    return `${safe.notice ? `${safe.notice} ` : ''}${bridged}${answer}`;
  } catch (e) {
    if (bridge) clearTimeout(bridge);
    const lost = e instanceof ShortcutRunError ? e : null;
    const outcome = e instanceof CloudLaneError ? e.outcome : lost?.outcome ?? 'unavailable';
    // v6.8.7.3 D1: a quota error from the shortcut means "spent until tomorrow" (LocAI's count), said plainly.
    const quotaError = lane === 'apple-cloud' && looksLikeQuotaError(lost?.result.stderr);
    if (quotaError) notePccQuotaError(now());
    if (lane === 'apple-cloud' && (quotaError || (SHORTCUT_REACHED_CLOUD as readonly string[]).includes(outcome))) notePccShortcutCall(false);   // v6.8.8.2 Gate A: every call that may have reached it
    const reason = quotaError ? "Apple's private cloud is used up for today" : laneFailureLabel(lane, outcome);
    const failed: TaiCloudRoute = { ...facts, state: outcome === 'cancelled' && context.signal?.aborted ? 'cancelled' : 'failed', outcome, reason, ms: lost?.result.ms ?? now() - startedAt,
      ...(lost?.result.stderr ? { rawError: lost.result.stderr.slice(0, 600) } : !lost && !(e instanceof CloudLaneError) ? { rawError: String((e as Error)?.message ?? e).slice(0, 600) } : {}),
      ...(lost?.result.note ? { note: lost.result.note } : {}) };
    report(failed, { escalationReason: `escalation-failed: ${reason}` });
    throw new CloudLaneError(lane, outcome, reason, failed);
  }
}

/** What TIA says before the local answer when a lane failed (the receipt holds the details). */
export function laneFailureNotice(lane: CloudLane): string {
  return lane === 'macgpt' ? 'MacGPT is unavailable right now, so I’ll answer here.' : 'Apple’s cloud didn’t come through, so here’s my local answer.';
}

type AutoDecision = { tier?: string; reasoningDepth?: string; needsFrontier?: boolean; needsFreshInformation?: boolean };
/** v6.8.7.3 D1: what TIA says when an automatic escalation could not go because the conversation holds private sources. */
export const KEPT_ON_MAC_NOTICE = 'I kept this one on the Mac.';
/** The automatic Apple Cloud rule, applied to the typed route (hybrid mode). MacGPT is never automatic.
 *  v6.8.7.3 D1: Apple's private cloud is the third step, never the first: a deep or frontier-level question skips Qwen,
 *  and a Qwen reply caught as a non-answer goes up (hybridBrain.ts calls `cloudAuto(decision, 'qwen-non-answer')`). The
 *  owner's standing permission is the one setting `autoEscalate` ("Let TIA use Apple's private cloud when she needs to"). */
export const autoEscalates = (d: AutoDecision) => d.tier === 'apple-model' && (d.reasoningDepth === 'deep' || d.needsFrontier === true) && d.needsFreshInformation !== true;

/**
 * Wrap a local brain with TAI's cloud lanes: explicit phrases for both lanes, and the automatic Apple Cloud hook the
 * hybrid brain calls with its typed route (`context.cloudAuto`). Placed inside withMemory, so a lane receives the same
 * recall the local brains get. A look request never goes to a cloud lane (no pixels leave the Mac).
 */
export function withCloudLanes<T extends TaiResponder>(responder: T, deps: CloudLaneDeps = {}): T {
  const wrapped = Object.create(responder) as T;
  const prefs = () => (deps.prefs ?? loadCloudPrefs)();
  const local = (text: string, context: TaiResponderContext) => responder.respond(text, { ...context, cloudAuto: undefined });
  async function viaLane(lane: CloudLane, text: string, context: TaiResponderContext, trigger: NonNullable<TaiCloudRoute['trigger']>, fallback: () => Promise<string>) {
    try { return await runCloudLane(lane, text, context, { trigger, deps }); }
    catch (e) {
      if (context.signal?.aborted || !(e instanceof CloudLaneError)) throw e;
      const notice = laneFailureNotice(lane);
      context.onText?.(`${notice} `);
      return `${notice} ${await fallback()}`;
    }
  }
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const lane = lookRequest(text) ? null : explicitCloudLane(text);
    // v6.8.6.3 Gate A (A04): Zero-egress, or cloud settings that could not be read: no cloud lane runs, explicit or
    // automatic; the local brain answers and the receipt says why. (The dispatcher refuses too: this is the plain path.)
    const blocked = cloudBlockedReason(prefs());
    if (blocked) {
      if (lane) context.onRoute?.({ answeredBy: 'none', reason: `${LANE_LABEL[lane]} not used: ${blocked} Answered on this Mac.` });
      return local(text, context);
    }
    if (lane === 'macgpt' && responder.source === 'macgpt') return local(text, context);   // MacGPT is already the selected brain
    if (lane === 'macgpt') return viaLane('macgpt', text, context, 'explicit', () => local(text, context));
    /* v6.8.8.2 B9 (Ty, 11-25): the "TAI Cloud" Shortcut leaves the turn path, explicit and automatic. Its "When I say
       think harder" choice already changed nothing (the deep seat read only appleCloud && !zeroEgress). "Think harder"
       is now a per-turn routing override the typed decision reads (router v5 `request: deeper`: the deep seat answers),
       so the words go to the brain as they are; no phrase sends anything anywhere. MacGPT's lane is unchanged. */
    if (deps.retireAppleCloud === true) {
      if (lane === 'apple-cloud') context.onRoute?.({ answeredBy: 'none', reason: 'The “TAI Cloud” shortcut no longer answers turns (v6.8.8.2): the routing decision reads “think harder” and sends the turn to the deep seat.' });
      return local(text, context);
    }
    const quota = deps.quota ?? (() => readPccQuota());
    if (lane === 'apple-cloud') {
      if (!prefs().appleCloud) { context.onRoute?.({ answeredBy: 'none', reason: 'Apple Cloud is off in TIA’s settings; answered on this Mac.' }); return local(text, context); }
      // v6.8.7.3 D1: when the quota is spent, say so plainly instead of running the shortcut and failing.
      const q = await quota().catch(() => null);
      if (q?.level === 'spent') {
        const notice = spentNotice(q);
        context.onRoute?.({ answeredBy: 'none', reason: `${notice} The shortcut was not run.` });
        context.onText?.(`${notice} `);
        return `${notice} ${await local(text, context)}`;
      }
      return viaLane('apple-cloud', text, context, 'explicit', () => local(text, context));
    }
    const p = prefs();
    if (!p.appleCloud || !p.autoEscalate) return local(text, context);
    if (deps.deepIsPcc?.() === true) return local(text, context);   // B5: the deep seat answers it
    let escalated = false;   // at most one automatic escalation per question
    return responder.respond(text, { ...context, cloudAuto: async (decision, why = 'route') => {
      if (escalated || !(why === 'qwen-non-answer' || autoEscalates(decision))) return null;
      escalated = true;
      const cause = why === 'qwen-non-answer' ? "Qwen's reply was not an answer" : 'a deep question';
      // Private sources never go, exactly as the containment rules say: earlier turns made from Mail and other private
      // sources are withheld from the request (runCloudLaneNow, cloudSafeHistory). A turn that itself carries what LocAI
      // read for it cannot go at all: the local answer stands and TIA says she kept it on the Mac.
      if (context.hostRead || context.hostData) {
        context.onRoute?.({ answeredBy: 'none', cloudHeld: `Not sent to Apple's private cloud (${cause}): this turn uses what LocAI read on this Mac, which stays here.` });
        context.onText?.(`${KEPT_ON_MAC_NOTICE} `);
        return null;
      }
      const q = await quota().catch(() => null), may = q ? autoEscalationAllowed(q) : { allowed: true };
      if (!may.allowed) { context.onRoute?.({ answeredBy: 'none', cloudHeld: may.reason }); return null; }
      if ((await laneReadiness('apple-cloud', deps)).readiness !== 'ready') return null;
      // v6.8.7.4 D4: the escalation is the turn's job (Apple's private cloud counts as heavy). Its insides are unchanged.
      // C1 (the close): it runs on the job's own signal, so the turn ending releases it (it goes on and its answer is
      // delivered); only "never mind" and Stop end it. Its result is the answer itself.
      try { return await asTurnJob(context, { kind: 'private-cloud', title: 'Asking Apple’s private cloud', input: text }, signal => runCloudLane('apple-cloud', text, { ...context, signal }, { trigger: 'auto', deps }), { result: a => String(a ?? '').trim().slice(0, 4000) || null }); }
      catch (e) {
        if (e instanceof JobBusy) { context.onRoute?.({ answeredBy: 'none', cloudHeld: `Not sent to Apple's private cloud: ${busyLine(e)}` }); return null; }
        if (context.signal?.aborted || !(e instanceof CloudLaneError)) throw e;
        context.onText?.(`${laneFailureNotice('apple-cloud')} `);
        return null;   // recorded; the hybrid answers with the brain it would otherwise have used
      }
    } });
  };
  return wrapped;
}

/**
 * MacGPT as the selected brain. Every turn goes to the "TAI ChatGPT" shortcut, except a look (MacGPT cannot see; the
 * local brain answers and says so in the receipt). On failure TIA says MacGPT is unavailable and the default local brain
 * answers, recorded the same way. Selecting MacGPT never starts a paid provider.
 */
export function createMacGptBrain(opts: { fallback: TaiResponder; deps?: CloudLaneDeps }): Brain {
  const { fallback } = opts, deps = opts.deps ?? {};
  let fallbackReady: Promise<void> | null = null;
  const local = async (text: string, context: TaiResponderContext) => {
    fallbackReady ??= Promise.resolve(fallback.prepare?.(context.signal ?? new AbortController().signal)).catch(e => { fallbackReady = null; throw e; });
    await fallbackReady;
    return fallback.respond(text, { ...context, cloudAuto: undefined });
  };
  return {
    manifest: BRAIN_MANIFESTS.macgpt, source: 'macgpt', label: 'MacGPT · ChatGPT via Apple Intelligence', streaming: true,
    model: { requested: 'macgpt', resolved: `shortcut:${LANE_SHORTCUTS.macgpt}` },
    async availability() {
      const r = await laneReadiness('macgpt', deps);
      return r.readiness === 'ready' ? { available: true, state: 'ready' as const, ...(r.reason ? { reason: r.reason } : {}) } : { available: false, state: r.readiness, reason: r.reason };
    },
    async prepare() {
      const r = await laneReadiness('macgpt', { ...deps, readinessTtlMs: 0 });
      if (r.readiness !== 'ready') throw new Error(r.reason ?? 'MacGPT is not set up.');
    },
    async close() { await fallback.close?.(); fallbackReady = null; },
    async respond(text: string, context: TaiResponderContext) {
      if (lookRequest(text)) {
        context.onRoute?.({ answeredBy: 'none', reason: 'MacGPT cannot see images and no pixels leave this Mac; TIA’s local brain takes this look.' });
        return local(text, context);
      }
      if (explicitCloudLane(text) === 'apple-cloud' && (deps.prefs ?? loadCloudPrefs)().appleCloud) return local(text, context);   // the outer wrapper already ran Apple Cloud
      // v6.8.6.3 Gate A (A04): with Zero-egress on (or unreadable cloud settings), MacGPT is not reached; TIA says so once.
      const blocked = cloudBlockedReason((deps.prefs ?? loadCloudPrefs)());
      if (blocked) {
        const notice = `MacGPT is off: ${blocked.replace(/ No cloud lane runs until you check them in What TIA can do\.$/, '')} I’ll answer here.`;
        context.onRoute?.({ answeredBy: 'none', reason: `MacGPT not used: ${blocked}` });
        context.onText?.(`${notice} `);
        return `${notice} ${await local(text, context)}`;
      }
      try { return await runCloudLane('macgpt', text, context, { trigger: 'selected', deps }); }
      catch (e) {
        if (context.signal?.aborted || !(e instanceof CloudLaneError)) throw e;
        const notice = laneFailureNotice('macgpt');
        context.onText?.(`${notice} `);
        return `${notice} ${await local(text, context)}`;
      }
    },
  };
}
