// ── runtimeDeps.ts (v6.6.6.8 AR2) — wiring the front desk phone ──────────────
//
// `connectRuntimePort` joins a session to a MessagePort (browser iframe or
// Node vm — the SAME code path). `createStubRuntimeDeps` is the deterministic
// host used by BOTH the Test Bench canaries and Hub verification (addendum §3):
// real bridge + protocol, no owner prompt, no provider call, no spend.
// `canonicalTextEstimate` is the ONE estimate path for model.invoke — the
// pricing registry + typed estimate, never Runtime-II-specific pricing.

import { handleRuntimeMessage, isDeliverable, runtimeReceipts, bumpRuntimeHost, type RuntimeDeps, type RuntimeSession, type PermissionDecision, type PermissionPrompt } from './artifactRuntimeHost';
import { DEFAULT_HOST_POLICY, type FileSource } from './runtimeAuthority';
import { textRequestEstimate, type CostEstimate } from './costEstimate';
import { exactTextPrice } from './exactPricing';
import { priceFor } from './pricing';
import { sampleFromSchema } from './runtimeContract';

export function canonicalTextEstimate(provider: string, model: string, promptChars: number, maxOutputTokens: number): CostEstimate {
  const exact = exactTextPrice(provider, model);
  const table = exact ? null : priceFor((provider === 'openai' ? 'gpt' : provider) as never, model);
  const rate = exact ? { input: exact.input, output: exact.output, source: exact.source } : table?.how === 'exact' && table.rate ? { input: table.rate[0], output: table.rate[1], source: 'exact table' } : null;
  return textRequestEstimate({ rate, semanticChars: promptChars, maxOutputTokens });
}

/** Post the init (with the transferred port) and route every port message through the host. */
export function connectRuntimePort(session: RuntimeSession, hostPort: MessagePort, deps: RuntimeDeps, postInit: (msg: unknown, transfer: MessagePort[]) => void, guestPort: MessagePort): void {
  hostPort.onmessage = async (e: MessageEvent) => {
    const resp = await handleRuntimeMessage(session.id, e.data, deps);
    if (!resp) return;
    // AR2-07 — a result may only reach the exact live session/revision that asked.
    const deliver = isDeliverable(session.id, resp);
    const r = runtimeReceipts(resp.artifactId, resp.revision).find(x => x.requestId === resp.requestId && x.sessionId === session.id);
    if (r) r.delivered = deliver;
    if (deliver) hostPort.postMessage(resp);
    bumpRuntimeHost();
  };
  hostPort.start?.();
  postInit({ type: 'locai-runtime-init', v: 2, sessionId: session.id, nonce: session.nonce, artifactId: session.artifactId, revision: session.revision }, [guestPort]);
}

export interface StubRuntimeOptions {
  models?: string[];
  providerOf?: (model: string) => string | undefined;
  /** Scripted owner decisions; default: allow for this session (no prompt). */
  decide?: (p: PermissionPrompt) => PermissionDecision;
  modelReply?: (a: { model: string; messages: Array<{ role: string; content: string }> }) => string | Promise<string>;
  modelUsd?: number;
  toolReply?: (a: { tool: string; input: Record<string, unknown> }) => { result: unknown; receiptId?: string; sources?: string[] };
  files?: Partial<Record<FileSource, Record<string, { text: string; mime?: string }>>>;
  now?: () => number;
}
export interface StubRuntimeLog { prompts: PermissionPrompt[]; modelCalls: Array<{ model: string; messages: Array<{ role: string; content: string }>; maxOutputTokens: number }>; toolCalls: Array<{ tool: string; input: Record<string, unknown> }>; spend: Array<{ model: string; usd: number | null }>; providerFetches: number }

/** Deterministic host deps: real authority/spend/receipt logic, fixture edges, $0. */
export function createStubRuntimeDeps(o: StubRuntimeOptions = {}): { deps: RuntimeDeps; log: StubRuntimeLog } {
  const log: StubRuntimeLog = { prompts: [], modelCalls: [], toolCalls: [], spend: [], providerFetches: 0 };
  const stateStore = new Map<string, unknown>();
  const deps: RuntimeDeps = {
    now: o.now ?? (() => Date.now()),
    policy: () => ({ ...DEFAULT_HOST_POLICY, models: o.models ?? ['grok-4.7'] }),
    requestPermission: async p => { log.prompts.push(p); return o.decide ? o.decide(p) : { decision: 'session' }; },
    providerOf: o.providerOf ?? (m => (/^grok/.test(m) ? 'xai' : /^claude/.test(m) ? 'anthropic' : /^gpt/.test(m) ? 'openai' : /^gemini/.test(m) ? 'gemini' : /^kimi/.test(m) ? 'kimi' : undefined)),
    estimate: canonicalTextEstimate,
    invokeModel: async a => {
      if (a.signal.aborted) throw a.signal.reason ?? new Error('aborted');
      log.modelCalls.push({ model: a.model, messages: a.messages, maxOutputTokens: a.maxOutputTokens });
      const text = await new Promise<string>((res, rej) => {
        a.signal.addEventListener('abort', () => rej(a.signal.reason ?? new Error('aborted')), { once: true });
        /* Default reply: a deterministic sample of the requested schema (plumbing, not intelligence). */
        Promise.resolve(o.modelReply ? o.modelReply({ model: a.model, messages: a.messages }) : a.schema ? JSON.stringify(sampleFromSchema(a.schema as never)) : 'stub reply').then(res, rej);
      });
      return { text, usd: o.modelUsd ?? 0, usage: { stub: true } };
    },
    runTool: async a => { log.toolCalls.push({ tool: a.tool, input: a.input }); return o.toolReply ? o.toolReply(a) : { result: [], receiptId: `tool_${log.toolCalls.length}` }; },
    readFile: async a => { const f = o.files?.[a.source]?.[a.path]; return f ? { text: f.text, mime: f.mime ?? (a.path.endsWith('.json') ? 'application/json' : 'text/plain'), bytes: new TextEncoder().encode(f.text).byteLength } : null; },
    state: async a => {
      const k = `${a.artifactId}:r${a.revision}`;
      if (a.capability === 'state.read') return { ok: true, value: stateStore.has(k) ? stateStore.get(k) : null };
      stateStore.set(k, (a.payload as { value?: unknown }).value); return { ok: true, value: true };
    },
    recordSpend: r => { log.spend.push({ model: r.model, usd: r.usd }); },
  };
  return { deps, log };
}

// ── PRODUCTION wiring (v6.6.6.8 AR2) ─────────────────────────────────────────
// Same host, same checks; only the edges are live. model.invoke uses the ONE
// registered model runner — App registers the SAME speaker sender the Hub uses,
// with the session ceiling passed as a broker budget, so pricing, reservation
// and typed error classification are the Hub's (no Runtime-II bypass).

export interface RuntimeModelRunner {
  available(): string[];
  providerOf(model: string): string | undefined;
  invoke(a: { provider: string; model: string; messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>; maxOutputTokens: number; signal: AbortSignal; json: boolean; budget: { id: string; ceilingUsd: number; committedUsd: number } }): Promise<{ text: string; usd?: number | null; usage?: unknown }>;
}
let modelRunner: RuntimeModelRunner | null = null;
export function setRuntimeModelRunner(r: RuntimeModelRunner | null): void { modelRunner = r; }

/* addendum §9 — the Runtime II tool allowlist is `web.search` ONLY, whatever else a host registry holds. */
export const RUNTIME_TOOL_ALLOWLIST = ['web.search'] as const;
const toolRunners = new Map<string, (a: { input: Record<string, unknown>; signal: AbortSignal }) => Promise<{ result: unknown; receiptId?: string; sources?: string[] }>>();
export function setRuntimeToolRunner(tool: string, run: ((a: { input: Record<string, unknown>; signal: AbortSignal }) => Promise<{ result: unknown; receiptId?: string; sources?: string[] }>) | null): void {
  if (!(RUNTIME_TOOL_ALLOWLIST as readonly string[]).includes(tool)) return;   // cannot widen Runtime II
  if (run) toolRunners.set(tool, run); else toolRunners.delete(tool);
}

/* Permission prompts awaiting the owner (rendered by ArtifactViewer). */
export interface PendingPermission { id: string; prompt: PermissionPrompt; resolve: (d: PermissionDecision) => void }
let pendingPermissions: PendingPermission[] = [];
const permListeners = new Set<() => void>();
export function subscribeRuntimePermissions(fn: () => void): () => void { permListeners.add(fn); return () => { permListeners.delete(fn); }; }
export function runtimePermissions(): PendingPermission[] { return pendingPermissions; }
/* v6.6.6.9 final recovery C5 — honest lifecycle receipts (permission request / grant / deny,
   session close) reported to whoever registers (the viewer → Hub events). No cycles. */
export type RuntimeLifecycleEvent = 'runtime.permission-requested' | 'runtime.permission-granted' | 'runtime.permission-denied' | 'runtime.session-closed';
let lifecycleReporter: ((e: { type: RuntimeLifecycleEvent; sessionId: string; artifactId?: string; revision?: number; reason: string }) => void) | null = null;
export function setRuntimeLifecycleReporter(fn: typeof lifecycleReporter): void { lifecycleReporter = fn; }
export function reportRuntimeLifecycle(e: Parameters<NonNullable<typeof lifecycleReporter>>[0]): void { try { lifecycleReporter?.(e); } catch { /* receipts never break the runtime */ } }
export function answerRuntimePermission(id: string, d: PermissionDecision): void {
  const p = pendingPermissions.find(x => x.id === id); if (!p) return;
  reportRuntimeLifecycle({ type: d.decision === 'deny' ? 'runtime.permission-denied' : 'runtime.permission-granted', sessionId: p.prompt.sessionId, artifactId: p.prompt.artifactId, revision: p.prompt.revision, reason: `${p.prompt.capability} → ${d.decision}` });
  pendingPermissions = pendingPermissions.filter(x => x.id !== id); permListeners.forEach(f => f());
  p.resolve(d);
}
/** Deny every pending prompt for a session (iframe replaced / viewer closed). */
export function denyPendingForSession(sessionId: string): void {
  for (const p of pendingPermissions.filter(x => x.prompt.sessionId === sessionId)) answerRuntimePermission(p.id, { decision: 'deny' });
}

export function productionRuntimeDeps(io: {
  readArtifactFile(artifactId: string, revision: number, path: string): Promise<{ text: string } | null>;
  readWorkspaceFile(jobId: string | undefined, path: string): Promise<{ text: string } | null>;
  state(a: { capability: 'state.read' | 'state.write'; payload: unknown; artifactId: string; revision: number }): Promise<{ ok: boolean; value?: unknown; error?: string }>;
  recordSpend(r: { provider: string; model: string; usd: number | null; artifactId: string; revision: number; benchmarkId?: string }): void;
}): RuntimeDeps {
  const mime = (p: string) => (p.endsWith('.json') ? 'application/json' : /\.(md|txt|csv|html?|css|js)$/i.test(p) ? 'text/plain' : 'application/octet-stream');
  return {
    now: () => Date.now(),
    policy: () => ({ ...DEFAULT_HOST_POLICY, models: modelRunner?.available() ?? [], tools: RUNTIME_TOOL_ALLOWLIST.filter(t => toolRunners.has(t)) }),
    requestPermission: prompt => new Promise(resolve => {
      pendingPermissions = [...pendingPermissions, { id: `perm_${Math.random().toString(36).slice(2, 10)}`, prompt, resolve }];
      reportRuntimeLifecycle({ type: 'runtime.permission-requested', sessionId: prompt.sessionId, artifactId: prompt.artifactId, revision: prompt.revision, reason: `${prompt.capability} · ${prompt.target}` });
      permListeners.forEach(f => f());
    }),
    providerOf: m => modelRunner?.providerOf(m),
    estimate: canonicalTextEstimate,
    invokeModel: a => { if (!modelRunner) return Promise.reject(new Error('No model runner is connected.')); return modelRunner.invoke(a); },
    runTool: a => { const run = toolRunners.get(a.tool); return run ? run({ input: a.input, signal: a.signal }) : Promise.reject(new Error(`${a.tool} is not available in this host.`)); },
    readFile: async a => {
      const f = a.source === 'artifact' ? await io.readArtifactFile(a.artifactId, a.revision, a.path) : await io.readWorkspaceFile(a.jobId, a.path);
      return f ? { text: f.text, mime: mime(a.path), bytes: new TextEncoder().encode(f.text).byteLength } : null;
    },
    state: io.state,
    recordSpend: io.recordSpend,
  };
}
