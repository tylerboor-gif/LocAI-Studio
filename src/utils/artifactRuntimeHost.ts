// ── artifactRuntimeHost.ts (v6.6.6.8 AR2-01…07) — THE FRONT DESK PHONE ────────
//
// The artifact never talks to providers, tools or files. It calls the host:
//
//   sandboxed artifact ─(window.locai over a host-created MessagePort)→ host
//     → session / nonce / artifact / revision / request-id / size / schema
//     → capability declared?  (manifest = untrusted REQUEST)
//     → owner permission      (Deny · Allow once · Allow for this session)
//     → effective authority   = manifest ∩ host policy ∩ owner grant
//     → spend policy          (canonical typed estimate; blocked BEFORE dispatch)
//     → host executes outside the iframe (deps)
//     → structured receipt → result delivered ONLY to the exact revision/session
//
// Transport-agnostic and dependency-injected: production wires a UI permission
// prompt and the real senders; Test Bench and Hub verification wire the SAME
// code to deterministic stub deps (no prompt, no spend). Pure of global side
// effects except the in-memory session/receipt registries it owns.

import {
  effectiveAuthority, type EffectiveAuthority, type HostPolicy, type OwnerGrant, type RuntimeCapability, type RuntimeRequestManifest, type FileSource,
} from './runtimeAuthority';
import { estimateLabel, reservationUsd, type CostEstimate } from './costEstimate';
import { ProviderExecutionError } from './providerExecutionError';
import { classifyHubFailure } from './hubFailure';

export const RUNTIME_PROTOCOL_VERSION = 2;
export const RUNTIME_MAX_MESSAGE_BYTES = 64 * 1024;
/** v6.8.7.5 Gate 6a — ONE limit for how long a host call may take once it is dispatched. The acceptance driver waits on the
 *  same number (ACCEPTANCE_LIMITS.hostWaitMs), so a check and the owner's own play give a live model the same time. The
 *  clock starts after the owner's permission answer and the spend check: time the owner spends deciding never counts. */
export const RUNTIME_DEFAULT_TIMEOUT_MS = 45_000;
export const RUNTIME_MAX_TIMEOUT_MS = 120_000;

export type RuntimeDenialCode =
  | 'malformed-request' | 'runtime-session-invalid' | 'revision-not-authorized' | 'payload-too-large'
  | 'unknown-capability' | 'undeclared' | 'permission-denied' | 'model-not-allowed' | 'model-unavailable'
  | 'tool-unavailable' | 'file-outside-scope' | 'unsupported-type' | 'call-limit' | 'spend-policy'
  | 'malformed-result' | 'timeout' | 'cancelled' | 'provider-failed' | 'tool-no-receipt' | 'grant-revoked';

export type RuntimeState = 'requested' | 'awaiting-permission' | 'authorized' | 'running' | 'completed' | 'denied' | 'failed' | 'cancelled' | 'timed-out' | 'revision-invalidated';

export interface RuntimeError { code: RuntimeDenialCode; reason: string; sentToProvider: boolean; billed: 'no' | 'yes' | 'possibly';
  /** v6.7.9.1 §0B.6 — production typed failure class for provider-side outcomes. */
  failureClass?: string }

export interface RuntimeReceipt {
  requestId: string; sessionId: string; artifactId: string; revision: number;
  capability: RuntimeCapability | 'state.read' | 'state.write'; target?: string;
  permission?: { decision: 'granted' | 'denied' | 'existing-grant'; grantId?: string; scope?: 'once' | 'session' };
  egress?: string;
  authority?: Pick<EffectiveAuthority, 'maxCalls' | 'maxSpendUsd' | 'maxOutputTokens' | 'limitedBy'>;
  states: Array<{ state: RuntimeState; at: number }>;
  dispatched: boolean;
  startedAt: number; endedAt?: number; latencyMs?: number;
  estimate?: string; spendUsd?: number | null; usage?: unknown;
  schemaStatus?: 'not-requested' | 'valid' | 'invalid';
  error?: RuntimeError;
  /** Set when the grant was revoked while this dispatched request was in flight. */
  revokedDuringFlight?: boolean;
  delivered?: boolean;
  benchmarkId?: string;
}

export interface RuntimeResponse {
  v: 2; type: 'runtime.response'; requestId: string; artifactId: string; revision: number;
  status: 'completed' | 'denied' | 'failed' | 'cancelled' | 'timed-out';
  result?: unknown; error?: RuntimeError; startedAt: number; completedAt: number; spendUsd?: number | null; receiptId: string;
}

export interface PermissionPrompt {
  sessionId: string; artifactId: string; artifactTitle?: string; revision: number; capability: RuntimeCapability;
  /** What the artifact asked for in its manifest (shown verbatim — addendum §4). */
  requested: RuntimeRequestManifest[RuntimeCapability];
  target: string;
  /** What will leave the machine, if anything. */
  egress: string;
  pricing?: string;
  /** min(manifest, host) — the most the owner could grant. */
  ceilingPreview: { maxSpendUsd: number; maxCalls: number; maxOutputTokens: number };
}
export type PermissionDecision = { decision: 'deny' } | { decision: 'once' | 'session'; maxSpendUsd?: number; maxCalls?: number; maxOutputTokens?: number };

export interface RuntimeDeps {
  now(): number;
  policy(): HostPolicy;
  requestPermission(p: PermissionPrompt): Promise<PermissionDecision>;
  providerOf(model: string): string | undefined;
  /** Canonical typed estimate (pricing registry + typed estimate) — no Runtime-II pricing. */
  estimate(provider: string, model: string, promptChars: number, maxOutputTokens: number): CostEstimate;
  invokeModel(a: { provider: string; model: string; messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>; maxOutputTokens: number; signal: AbortSignal; json: boolean; schema?: unknown; budget: { id: string; ceilingUsd: number; committedUsd: number } }): Promise<{ text: string; usd?: number | null; usage?: unknown }>;
  runTool(a: { tool: string; input: Record<string, unknown>; signal: AbortSignal }): Promise<{ result: unknown; receiptId?: string; sources?: string[] }>;
  readFile(a: { source: FileSource; path: string; artifactId: string; revision: number; jobId?: string }): Promise<{ text: string; mime: string; bytes: number } | null>;
  state(a: { capability: 'state.read' | 'state.write'; payload: unknown; artifactId: string; revision: number }): Promise<{ ok: boolean; value?: unknown; error?: string }>;
  recordSpend(r: { provider: string; model: string; usd: number | null; artifactId: string; revision: number; benchmarkId?: string; /** v6.8.7.5 Gate 6a — the job whose artifact made the call, so owner play lands on that job's spend list. */ jobId?: string }): void;
}

export interface RuntimeSession {
  id: string; nonce: string; artifactId: string; revision: number; title?: string; jobId?: string; benchmarkId?: string;
  request?: RuntimeRequestManifest;
  /** Legacy state capabilities declared in the artifact's interactive-web manifest. */
  stateCapabilities: string[];
  createdAt: number; endedAt?: number; endReason?: 'iframe-replaced' | 'revision-changed' | 'closed';
  grants: OwnerGrant[];
  calls: Partial<Record<RuntimeCapability, number>>;
  spentUsd: number;
  seenRequestIds: Set<string>;
  inFlight: Map<string, { controller: AbortController; receipt: RuntimeReceipt; cancelledBy?: 'owner' | 'artifact' }>;
}

const sessions = new Map<string, RuntimeSession>();
const receipts = new Map<string, RuntimeReceipt[]>();
const rid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

export function openRuntimeSession(a: { artifactId: string; revision: number; request?: RuntimeRequestManifest; stateCapabilities?: string[]; title?: string; jobId?: string; benchmarkId?: string; now?: number }): RuntimeSession {
  const s: RuntimeSession = {
    id: `rs_${rid()}`, nonce: `${rid()}${rid()}`, artifactId: a.artifactId, revision: a.revision, request: a.request, title: a.title, jobId: a.jobId, benchmarkId: a.benchmarkId,
    stateCapabilities: a.stateCapabilities ?? [], createdAt: a.now ?? Date.now(), grants: [], calls: {}, spentUsd: 0, seenRequestIds: new Set(), inFlight: new Map(),
  };
  sessions.set(s.id, s);
  return s;
}
export function runtimeSession(id: string): RuntimeSession | undefined { return sessions.get(id); }
/** The iframe was replaced / a new revision opened: pending results can no longer be delivered. */
export function endRuntimeSession(id: string, reason: NonNullable<RuntimeSession['endReason']>, now = Date.now()): void {
  const s = sessions.get(id); if (!s || s.endedAt) return;
  s.endedAt = now; s.endReason = reason;
}
export function runtimeReceipts(artifactId: string, revision: number): RuntimeReceipt[] { return [...(receipts.get(`${artifactId}:r${revision}`) ?? [])]; }
/** v6.7.9.1 — dispatched calls not yet settled (receipts are written at settlement). */
export function runtimeInFlight(sessionId: string): number { return sessions.get(sessionId)?.inFlight.size ?? 0; }
/** v6.8.7.5 Gate 6a — the request ids still in flight on a session (dispatched or awaiting permission). */
export function runtimeInFlightIds(sessionId: string): string[] { return [...(sessions.get(sessionId)?.inFlight.keys() ?? [])]; }
export function sessionGrants(sessionId: string): OwnerGrant[] { return [...(sessions.get(sessionId)?.grants ?? [])]; }

/** Owner revokes immediately. Further calls are denied; a dispatched call's receipt says so. */
export function revokeRuntimeGrant(sessionId: string, grantId: string, now = Date.now()): boolean {
  const s = sessions.get(sessionId); const g = s?.grants.find(x => x.id === grantId);
  if (!s || !g || g.revokedAt) return false;
  g.revokedAt = now;
  for (const f of s.inFlight.values()) if (f.receipt.permission?.grantId === grantId && f.receipt.dispatched) f.receipt.revokedDuringFlight = true;
  bumpRuntimeHost();
  return true;
}
/** Owner or artifact cancels. Before dispatch → nothing sent; after → aborted, billed possibly. */
export function cancelRuntimeRequest(sessionId: string, requestId: string, by: 'owner' | 'artifact'): boolean {
  const f = sessions.get(sessionId)?.inFlight.get(requestId);
  if (!f) return false;
  f.cancelledBy = by; f.controller.abort(new Error('cancelled'));
  return true;
}
/** Revision isolation (AR2-07): may this response be delivered to that live session? */
export function isDeliverable(sessionId: string, resp: Pick<RuntimeResponse, 'artifactId' | 'revision'>): boolean {
  const s = sessions.get(sessionId);
  return !!s && !s.endedAt && s.artifactId === resp.artifactId && s.revision === resp.revision;
}

function pushReceipt(r: RuntimeReceipt) {
  const k = `${r.artifactId}:r${r.revision}`;
  receipts.set(k, [...(receipts.get(k) ?? []), r].slice(-200));
}
const state = (r: RuntimeReceipt, st: RuntimeState, at: number) => { r.states.push({ state: st, at }); };

function activeGrant(s: RuntimeSession, cap: RuntimeCapability): OwnerGrant | undefined {
  return [...s.grants].reverse().find(g => g.capability === cap && !g.revokedAt && !(g.scope === 'once' && g.consumedAt));
}

/**
 * Handle ONE message from the session's port. Returns the response to post
 * back (the caller posts it only if `isDeliverable`), or null for a message
 * that is not an addressable runtime request.
 */
export async function handleRuntimeMessage(sessionId: string, raw: unknown, deps: RuntimeDeps): Promise<RuntimeResponse | null> {
  const now = deps.now();
  const d = raw as Record<string, unknown> | null;
  if (!d || typeof d !== 'object' || d.v !== RUNTIME_PROTOCOL_VERSION || d.type !== 'runtime.request') return null;
  const requestId = typeof d.requestId === 'string' && /^[A-Za-z0-9_-]{4,80}$/.test(d.requestId) ? d.requestId : null;
  if (!requestId) return null;
  const s = sessions.get(sessionId);
  const capability = String(d.capability ?? '');
  const receipt: RuntimeReceipt = {
    requestId, sessionId, artifactId: String(d.artifactId ?? s?.artifactId ?? ''), revision: Number(d.revision ?? s?.revision ?? 0),
    capability: capability as RuntimeReceipt['capability'], states: [{ state: 'requested', at: now }], dispatched: false, startedAt: now, benchmarkId: s?.benchmarkId,
  };
  const finish = (status: RuntimeResponse['status'], extra: Partial<RuntimeResponse> = {}): RuntimeResponse => {
    const end = deps.now();
    receipt.endedAt = end; receipt.latencyMs = end - receipt.startedAt;
    if (extra.error) receipt.error = extra.error;
    state(receipt, status === 'completed' ? 'completed' : status === 'denied' ? 'denied' : status === 'cancelled' ? 'cancelled' : status === 'timed-out' ? 'timed-out' : 'failed', end);
    if (s && s.endedAt) state(receipt, 'revision-invalidated', end);
    pushReceipt(receipt);
    return { v: 2, type: 'runtime.response', requestId, artifactId: receipt.artifactId, revision: receipt.revision, status, startedAt: receipt.startedAt, completedAt: end, receiptId: requestId, ...extra };
  };
  const deny = (code: RuntimeDenialCode, reason: string) => finish('denied', { error: { code, reason, sentToProvider: false, billed: 'no', ...(code === 'spend-policy' ? { failureClass: 'spend-policy' } : {}) } });

  // ── identity: exact session, host nonce, artifact, revision, request id, size ──
  if (!s || s.endedAt || d.sessionId !== s.id || d.nonce !== s.nonce) return deny('runtime-session-invalid', 'This runtime session is not valid (unknown, ended or wrong nonce). Nothing was sent.');
  if (d.artifactId !== s.artifactId || d.revision !== s.revision) return deny('revision-not-authorized', `Only ${s.artifactId} r${s.revision} is authorized on this session.`);
  if (s.seenRequestIds.has(requestId)) return deny('malformed-request', 'Duplicate request id.');
  s.seenRequestIds.add(requestId);
  let size: number; try { size = new TextEncoder().encode(JSON.stringify(d)).byteLength; } catch { return deny('malformed-request', 'The request is not serializable.'); }
  if (size > RUNTIME_MAX_MESSAGE_BYTES) return deny('payload-too-large', `The request is ${size} bytes; the limit is ${RUNTIME_MAX_MESSAGE_BYTES}.`);
  const payload = (d.payload ?? {}) as Record<string, unknown>;
  if (typeof payload !== 'object' || Array.isArray(payload)) return deny('malformed-request', 'payload must be an object.');

  // ── state (existing plumbing, unchanged semantics) ──
  if (capability === 'state.read' || capability === 'state.write') {
    if (!s.stateCapabilities.includes(capability)) return deny('undeclared', `"${capability}" is not declared by this artifact.`);
    const r = await deps.state({ capability, payload, artifactId: s.artifactId, revision: s.revision });
    return r.ok ? finish('completed', { result: r.value }) : finish('failed', { error: { code: 'malformed-request', reason: r.error ?? 'state request failed', sentToProvider: false, billed: 'no' } });
  }
  if (capability !== 'model.invoke' && capability !== 'tool.invoke' && capability !== 'file.read') return deny('unknown-capability', `"${capability}" is not a LocAI artifact capability.`);
  const cap = capability as RuntimeCapability;
  /* Registered from the start so the owner/artifact can cancel while the request
     is still awaiting permission (cancel before dispatch = nothing sent). */
  const controller = new AbortController();
  const flight = { controller, receipt } as { controller: AbortController; receipt: RuntimeReceipt; cancelledBy?: 'owner' | 'artifact' };
  s.inFlight.set(requestId, flight);
  const cancelledEarly = () => flight.cancelledBy ? finish('cancelled', { error: { code: 'cancelled', reason: `Cancelled by the ${flight.cancelledBy} before dispatch. Nothing was sent and nothing was billed.`, sentToProvider: false, billed: 'no' } }) : null;
  try {
  const requested = s.request?.[cap];
  if (!requested) return deny('undeclared', `"${cap}" is not requested in ${s.title ?? 'this artifact'}'s locai.runtime.json.`);
  const policy = deps.policy();

  // ── per-capability target + egress preview ──
  let target = '', egress = 'Nothing leaves this machine.', promptChars = 0, model = '', provider = '';
  let messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
  if (cap === 'model.invoke') {
    model = String(payload.model ?? '');
    const prompt = typeof payload.prompt === 'string' ? payload.prompt : undefined;
    const msgs = Array.isArray(payload.messages) ? payload.messages : undefined;
    messages = msgs ? msgs.filter((m): m is { role: 'system' | 'user' | 'assistant'; content: string } => !!m && typeof m === 'object' && ['system', 'user', 'assistant'].includes((m as { role: string }).role) && typeof (m as { content: unknown }).content === 'string') : prompt !== undefined ? [{ role: 'user', content: prompt }] : [];
    if (!model || !messages.length) return deny('malformed-request', 'model.invoke needs { model, prompt | messages }.');
    if (!(requested as { models: string[] }).models.includes(model)) return deny('model-not-allowed', `${model} is not in this artifact's requested models.`);
    if (!policy.models.includes(model)) return deny('model-unavailable', `${model} is not available on your configured accounts.`);
    provider = deps.providerOf(model) ?? '';
    promptChars = messages.reduce((n, m) => n + m.content.length, 0);
    target = `${provider}/${model}`;
    egress = `${promptChars.toLocaleString()} characters of artifact-supplied text to ${provider} (${model}). No files. No tools.`;
  } else if (cap === 'tool.invoke') {
    const tool = String(payload.tool ?? '');
    if (!policy.tools.includes(tool) || !(requested as { tools: string[] }).tools.includes(tool)) return deny('tool-unavailable', `"${tool}" is not an approved Runtime II host tool for this artifact (allowlist: ${policy.tools.join(', ')}).`);
    target = tool;
    egress = tool === 'web.search' ? `Web search query: "${String((payload.input as Record<string, unknown> | undefined)?.query ?? '').slice(0, 200)}" leaves this machine to the search provider.` : `Tool input to ${tool}.`;
  } else {
    const path = typeof payload.path === 'string' ? payload.path : '';
    const clean = path.replace(/^\.\//, '');
    if (!clean || /(^|\/)\.\.(\/|$)|^\/|\\|\0|^[a-z]+:/i.test(path)) return deny('file-outside-scope', `"${path}" is not a safe relative path inside an authorized source.`);
    target = clean;
  }

  // ── permission (manifest is a request; the owner decides) ──
  let grant = activeGrant(s, cap);
  const ceilingPreview = {
    maxSpendUsd: Math.min((requested as { maxSpendUsd?: number }).maxSpendUsd ?? Infinity, policy.maxSpendUsd),
    maxCalls: Math.min((requested as { maxCallsPerSession?: number }).maxCallsPerSession ?? Infinity, policy.maxCallsPerSession),
    maxOutputTokens: Math.min((requested as { maxOutputTokens?: number }).maxOutputTokens ?? Infinity, policy.maxOutputTokens),
  };
  let est: CostEstimate | undefined;
  if (cap === 'model.invoke') est = deps.estimate(provider, model, promptChars, ceilingPreview.maxOutputTokens);
  if (!grant) {
    state(receipt, 'awaiting-permission', deps.now());
    const decision = await deps.requestPermission({ sessionId: s.id, artifactId: s.artifactId, artifactTitle: s.title, revision: s.revision, capability: cap, requested, target, egress, pricing: est ? estimateLabel(est) : undefined, ceilingPreview });
    const early = cancelledEarly(); if (early) return early;
    if (decision.decision === 'deny') { receipt.permission = { decision: 'denied' }; return deny('permission-denied', 'You denied this request. Nothing was sent and nothing was billed.'); }
    grant = { id: `g_${rid()}`, capability: cap, scope: decision.decision, artifactId: s.artifactId, revision: s.revision, sessionId: s.id, maxSpendUsd: decision.maxSpendUsd, maxCalls: decision.maxCalls, maxOutputTokens: decision.maxOutputTokens, grantedAt: deps.now() };
    s.grants.push(grant);
    receipt.permission = { decision: 'granted', grantId: grant.id, scope: grant.scope };
  } else receipt.permission = { decision: 'existing-grant', grantId: grant.id, scope: grant.scope };
  receipt.target = target; receipt.egress = egress;

  // ── effective authority = request ∩ host ∩ owner ──
  const auth = effectiveAuthority(cap, s.request, policy, grant);
  if (!auth) return deny('grant-revoked', 'The grant is no longer active. Nothing was sent.');
  receipt.authority = { maxCalls: auth.maxCalls, maxSpendUsd: auth.maxSpendUsd, maxOutputTokens: auth.maxOutputTokens, limitedBy: auth.limitedBy };
  const used = s.calls[cap] ?? 0;
  if (used >= auth.maxCalls) return deny('call-limit', `This session may make ${auth.maxCalls} ${cap} call${auth.maxCalls === 1 ? '' : 's'} (${auth.limitedBy.maxCalls} limit). Nothing was sent.`);
  if (cap === 'model.invoke' && !auth.models.includes(model)) return deny('model-not-allowed', `${model} is outside the effective authority.`);
  if (cap === 'file.read') {
    const src = (payload.source === 'workspace' || payload.source === 'artifact' ? payload.source : 'artifact') as FileSource;
    if (!auth.fileSources.includes(src)) return deny('file-outside-scope', `Source "${src}" is not authorized for this session.`);
  }

  // ── spend policy BEFORE dispatch (canonical estimate; no Runtime-II pricing) ──
  let maxOut = auth.maxOutputTokens;
  if (cap === 'model.invoke') {
    maxOut = Math.min(auth.maxOutputTokens, typeof payload.maxOutputTokens === 'number' && payload.maxOutputTokens > 0 ? payload.maxOutputTokens : auth.maxOutputTokens);
    est = deps.estimate(provider, model, promptChars, maxOut);
    receipt.estimate = estimateLabel(est);
    const reserve = reservationUsd(est);
    if (reserve === null) return deny('spend-policy', `Blocked before provider call. ${model}'s published rate is unknown, so the $${auth.maxSpendUsd.toFixed(2)} session ceiling cannot be guaranteed. Nothing was sent and nothing was billed.`);
    const remaining = auth.maxSpendUsd - s.spentUsd;
    if (reserve > remaining) return deny('spend-policy', `Blocked before provider call. This artifact requested ${model}, but its session ceiling has $${Math.max(0, remaining).toFixed(2)} remaining (estimate ${estimateLabel(est)}). Nothing was sent and nothing was billed.`);
  }

  // ── authorized: consume a once-grant NOW (whatever the outcome) and dispatch ──
  if (grant.revokedAt) return deny('grant-revoked', 'The grant was revoked. Nothing was sent.');
  { const early = cancelledEarly(); if (early) return early; }
  state(receipt, 'authorized', deps.now());
  if (grant.scope === 'once') grant.consumedAt = deps.now();
  s.calls[cap] = used + 1;
  const timeoutMs = Math.min(RUNTIME_MAX_TIMEOUT_MS, typeof payload.timeoutMs === 'number' && payload.timeoutMs > 0 ? payload.timeoutMs : RUNTIME_DEFAULT_TIMEOUT_MS);
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(new Error('timeout')); }, timeoutMs);
  try {
    if (cap === 'model.invoke') {
      receipt.dispatched = true; state(receipt, 'running', deps.now());
      const out = await deps.invokeModel({ provider, model, messages, maxOutputTokens: maxOut, signal: controller.signal, json: !!payload.schema, schema: payload.schema, budget: { id: `artifact-runtime:${s.id}`, ceilingUsd: auth.maxSpendUsd, committedUsd: s.spentUsd } });
      const usd = out.usd ?? null;
      s.spentUsd += usd ?? reservationUsd(est!) ?? 0;
      receipt.spendUsd = usd; receipt.usage = out.usage;
      deps.recordSpend({ provider, model, usd, artifactId: s.artifactId, revision: s.revision, benchmarkId: s.benchmarkId, ...(s.jobId ? { jobId: s.jobId } : {}) });
      if (payload.schema) {
        const parsed = parseStructured(out.text, payload.schema as JsonSchemaLite);
        receipt.schemaStatus = parsed.ok ? 'valid' : 'invalid';
        if (!parsed.ok) return finish('failed', { spendUsd: usd, error: { code: 'malformed-result', reason: `The model's reply did not match the requested schema: ${parsed.reason}`, sentToProvider: true, billed: 'yes' } });
        return finish('completed', { result: { json: parsed.value, text: out.text }, spendUsd: usd });
      }
      receipt.schemaStatus = 'not-requested';
      return finish('completed', { result: { text: out.text }, spendUsd: usd });
    }
    if (cap === 'tool.invoke') {
      receipt.dispatched = true; state(receipt, 'running', deps.now());
      const out = await deps.runTool({ tool: target, input: (payload.input ?? {}) as Record<string, unknown>, signal: controller.signal });
      // Tool truth: only a HOST receipt counts. A result without one is not success.
      if (!out.receiptId) return finish('failed', { error: { code: 'tool-no-receipt', reason: `${target} returned no host receipt; its output is not evidence.`, sentToProvider: true, billed: 'possibly' } });
      return finish('completed', { result: { result: out.result, receiptId: out.receiptId, sources: out.sources ?? [] } });
    }
    state(receipt, 'running', deps.now());
    const src = (payload.source === 'workspace' ? 'workspace' : 'artifact') as FileSource;
    const file = await deps.readFile({ source: src, path: target, artifactId: s.artifactId, revision: s.revision, jobId: s.jobId });
    if (!file) return finish('denied', { error: { code: 'file-outside-scope', reason: `"${target}" is not a file in the authorized ${src} source.`, sentToProvider: false, billed: 'no' } });
    if (file.bytes > auth.fileMaxBytes) return finish('denied', { error: { code: 'payload-too-large', reason: `"${target}" is ${file.bytes} bytes; the limit is ${auth.fileMaxBytes}.`, sentToProvider: false, billed: 'no' } });
    if (!/^(text\/|application\/json)/.test(file.mime)) return finish('denied', { error: { code: 'unsupported-type', reason: `"${target}" is ${file.mime}; Runtime II reads text and JSON only.`, sentToProvider: false, billed: 'no' } });
    return finish('completed', { result: { path: target, mime: file.mime, text: file.text } });
  } catch (e) {
    const sent = receipt.dispatched;
    if (flight.cancelledBy) return finish('cancelled', { error: { code: 'cancelled', reason: `Cancelled by the ${flight.cancelledBy} ${sent ? 'after dispatch' : 'before dispatch'}.`, sentToProvider: sent, billed: sent ? 'possibly' : 'no' } });
    if (timedOut) return finish('timed-out', { error: { code: 'timeout', reason: `The host stopped waiting after ${timeoutMs} ms.`, sentToProvider: sent, billed: sent ? 'possibly' : 'no' } });
    const err = e as { requestSent?: boolean; name?: string; message?: string };
    const preClass = (e as { failureClass?: unknown })?.failureClass;
    if (err?.requestSent === false && typeof preClass === 'string' && preClass !== 'spend-policy') return finish('denied', { error: { code: 'model-unavailable', failureClass: preClass, reason: `Blocked before provider call: ${String(err.message ?? preClass).slice(0, 240)}. Nothing was sent and nothing was billed.`, sentToProvider: false, billed: 'no' } });
    if (err?.requestSent === false) return finish('denied', { error: { code: 'spend-policy', failureClass: 'spend-policy', reason: `Blocked before provider call: ${err.message ?? 'spend policy'}. Nothing was sent and nothing was billed.`, sentToProvider: false, billed: 'no' } });
    /* v6.7.9.1 §0B.6 — the provider-failed code stays stable for guests, but it
       now carries the production typed failure class so verification and
       repair can tell a rate limit from an outage, a timeout, an unreadable
       body, a contract violation or a missing credential. */
    const failureClass = runtimeFailureClass(e);
    if (failureClass === 'timeout') return finish('timed-out', { error: { code: 'timeout', failureClass, reason: String(err?.message ?? e).slice(0, 300), sentToProvider: sent, billed: sent ? 'possibly' : 'no' } });
    return finish('failed', { error: { code: 'provider-failed', failureClass, reason: String(err?.message ?? e).slice(0, 300), sentToProvider: sent, billed: sent ? 'possibly' : 'no' } });
  } finally {
    clearTimeout(timer);
  }
  } finally {
    s.inFlight.delete(requestId);
  }
}

// ── structured output (host-side schema validation) ─────────────────────────
export interface JsonSchemaLite { type: 'object'; required?: string[]; properties?: Record<string, { type?: 'string' | 'number' | 'boolean' | 'null' | Array<'string' | 'number' | 'boolean' | 'null'>; pattern?: string; enum?: unknown[] }>; additionalProperties?: boolean }
export function parseStructured(text: string, schema: JsonSchemaLite): { ok: true; value: Record<string, unknown> } | { ok: false; reason: string } {
  const body = (text ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  let v: unknown;
  try { v = JSON.parse(body); } catch { return { ok: false, reason: 'not JSON' }; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { ok: false, reason: 'not a JSON object' };
  const o = v as Record<string, unknown>;
  for (const k of schema.required ?? []) if (!(k in o)) return { ok: false, reason: `missing "${k}"` };
  for (const [k, spec] of Object.entries(schema.properties ?? {})) {
    if (!(k in o)) continue;
    const val = o[k]; const t = val === null ? 'null' : typeof val;
    const types = spec.type === undefined ? undefined : Array.isArray(spec.type) ? spec.type : [spec.type];
    if (types && !types.includes(t as never)) return { ok: false, reason: `"${k}" is ${t}` };
    if (spec.pattern && typeof val === 'string' && !new RegExp(spec.pattern).test(val)) return { ok: false, reason: `"${k}" does not match ${spec.pattern}` };
    if (spec.enum && !spec.enum.includes(val)) return { ok: false, reason: `"${k}" is not an allowed value` };
  }
  if (schema.additionalProperties === false) for (const k of Object.keys(o)) if (!schema.properties?.[k]) return { ok: false, reason: `unexpected "${k}"` };
  return { ok: true, value: o };
}

/* A version counter the UI subscribes to. Bumped from EVENT paths only
   (message handled, grant revoked) — never during a read or render. */
let hostVersion = 0;
const hostListeners = new Set<() => void>();
export function bumpRuntimeHost(): void { hostVersion++; hostListeners.forEach(f => f()); }
export function subscribeRuntimeHost(fn: () => void): () => void { hostListeners.add(fn); return () => { hostListeners.delete(fn); }; }
export function runtimeHostVersion(): number { return hostVersion; }

export function __resetRuntimeHostForTests(): void { sessions.clear(); receipts.clear(); }

/** Production typed failure class for a Runtime II provider error: typed
 *  provider errors first, then the shared Hub classifier. Never a parallel table. */
export function runtimeFailureClass(e: unknown): string {
  if (e instanceof ProviderExecutionError) return e.evidence.failureClass;
  const typed = (e as { failureClass?: unknown })?.failureClass;
  if (typeof typed === 'string' && typed) return typed;
  const name = (e as { name?: unknown })?.name;
  if (name === 'TimeoutError') return 'timeout';
  return classifyHubFailure(String((e as { message?: unknown })?.message ?? e));
}
