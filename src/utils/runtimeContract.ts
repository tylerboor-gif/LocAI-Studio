// ── runtimeContract.ts (v6.6.6.8 AR2 · addendum §2/§3) ────────────────────────
//
// (1) THE AUTHORING CONTRACT the Hub's planner and artifact producers actually
//     see, so a Hub-built artifact naturally calls `window.locai.invokeModel`
//     instead of inventing a bridge.
// (2) THE DETERMINISTIC RUNTIME VERIFIER used by Hub verification: it boots the
//     artifact through the SAME production path — `connectRuntimePort` over a
//     real MessageChannel into `handleRuntimeMessage` (permission, effective
//     authority, spend policy, schema validation, receipts) — with stub edges:
//     no owner prompt, no provider, $0. Production sandbox = hidden sandboxed
//     iframe; tests inject a Node vm sandbox. No function shortcut exists.

import { openRuntimeSession, runtimeReceipts, endRuntimeSession, type RuntimeDeps, type RuntimeSession, type JsonSchemaLite } from './artifactRuntimeHost';
import { connectRuntimePort, createStubRuntimeDeps } from './runtimeDeps';
import { RUNTIME_MANIFEST_FILE, validateRuntimeManifest, requiredCapabilityErrors, type RuntimeCapability, type RuntimeRequestManifest } from './runtimeAuthority';
import { RUNTIME_GUEST_SHIM } from './artifactRuntimeGuest';
import { usedRuntimeCapabilities, declaredStateCapabilities } from './runtimeCapabilityUsage';
import type { DeclarableCapability } from './artifactCapabilities';
import { composeSrcdoc, ARTIFACT_SANDBOX } from './interactiveArtifact';

export const RUNTIME_II_AUTHORING_CONTRACT = [
  'ARTIFACT RUNTIME II (host-mediated capabilities). If the artifact needs a model, a web search or a file, it NEVER calls a provider, fetch() or a key — it asks the LocAI host:',
  `1. Write ${RUNTIME_MANIFEST_FILE} beside index.html declaring ONLY what it needs (a REQUEST; the owner and host decide), e.g. {"model.invoke":{"models":["grok-4.7"],"maxCallsPerSession":20,"maxSpendUsd":0.5,"maxOutputTokens":300,"structuredOutput":true,"purpose":"…"},"tool.invoke":{"tools":["web.search"]},"file.read":{"sources":["artifact"]}}. Only "web.search" exists as a tool.`,
  '2. Call the host API the page is given (do NOT write postMessage code): await window.locai.ready; const r = await window.locai.invokeModel({ model, prompt, schema: { type:"object", required:[…], properties:{…} }, maxOutputTokens }) → r.json (validated by the host) and r.text; window.locai.invokeTool({ tool:"web.search", input:{ query } }); window.locai.readFile({ path, source:"artifact" }); window.locai.state.read() / window.locai.state.write(value).',
  '3. A call can reject with err.code (permission-denied, spend-policy, malformed-result, timeout, …): show that to the user, never retry blindly, never assume success.',
  'Declare local state use in capabilities: ["state.read", "state.write"] in locai.runtime.json; retain capability-keyed objects for model.invoke/tool.invoke/file.read.',
  '4. Define window.locaiSelfTest = async () => { … } that exercises EVERY capability in the manifest once through window.locai and returns { exercised: [capabilities] }. It must not throw on a well-formed but unusable model reply (e.g. an illegal move): handle it. LocAI verification runs it on a deterministic host.',
  '5. Each saved revision starts with fresh runtime state and no permissions.',
].join('\n');

/** Deterministic schema sample for the stub model (plumbing proof, not intelligence). */
export function sampleFromSchema(schema: JsonSchemaLite | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, spec] of Object.entries(schema?.properties ?? {})) {
    if (spec.enum?.length) { out[k] = spec.enum[0]; continue; }
    const t = Array.isArray(spec.type) ? spec.type[0] : spec.type;
    if (t === 'number') out[k] = 0; else if (t === 'boolean') out[k] = false; else if (t === 'null') out[k] = null;
    else out[k] = spec.pattern ? samplePattern(spec.pattern) : 'stub';
  }
  return out;
}
function samplePattern(p: string): string {
  // Take the first member of each character class / literal in a simple anchored pattern.
  let out = ''; const body = p.replace(/^\^|\$$/g, '');
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '[') { const end = body.indexOf(']', i); out += body[i + 1]; i = end; }
    else if (c === '\\') { const n = body[++i]; out += n === 'd' ? '0' : n === 'w' ? 'a' : n; }
    else if (!'?*+{}()|'.includes(c)) out += c;
  }
  return out || 'stub';
}

export type RuntimeSandboxRunner = (a: { files: Array<{ name: string; text: string }>; entry: string; session: RuntimeSession; deps: RuntimeDeps; timeoutMs: number }) => Promise<{ value?: unknown; error?: string }>;

/** Production sandbox: a hidden sandboxed iframe (allow-scripts, no same-origin) joined by a MessagePort. */
export const iframeRuntimeRunner: RuntimeSandboxRunner = a => new Promise(resolve => {
  if (typeof document === 'undefined') { resolve({ error: 'no browser sandbox available' }); return; }
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', ARTIFACT_SANDBOX);   // same sandbox as owner preview
  frame.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;border:0;left:-9999px';
  const runner = `<script>addEventListener('load',function(){Promise.resolve(window.locai&&window.locai.ready).then(function(){return typeof window.locaiSelfTest==='function'?window.locaiSelfTest():{__locaiNotRegistered:true};}).then(function(v){parent.postMessage({type:'locai-selftest',ok:true,value:v},'*');},function(e){parent.postMessage({type:'locai-selftest',ok:false,error:String((e&&e.name&&e.name!=='Error'?e.name+': ':'')+(e&&e.message||e))},'*');});});</script>`;
  frame.srcdoc = composeSrcdoc(a.files, a.entry).replace(/<head[^>]*>/i, m => `${m}${RUNTIME_GUEST_SHIM}`) + runner;
  let done = false;
  const finish = (r: { value?: unknown; error?: string }) => { if (done) return; done = true; window.removeEventListener('message', onMsg); clearTimeout(t); frame.remove(); resolve(r); };
  const onMsg = (e: MessageEvent) => { if (e.source !== frame.contentWindow || (e.data as { type?: string })?.type !== 'locai-selftest') return; const d = e.data as { ok: boolean; value?: unknown; error?: string }; finish(d.ok ? { value: d.value } : { error: d.error }); };
  window.addEventListener('message', onMsg);
  const t = setTimeout(() => finish({ error: `self-test did not finish within ${a.timeoutMs} ms` }), a.timeoutMs);
  frame.addEventListener('load', () => { const { port1, port2 } = new MessageChannel(); connectRuntimePort(a.session, port1, a.deps, (msg, transfer) => frame.contentWindow?.postMessage(msg, '*', transfer), port2); }, { once: true });
  document.body.appendChild(frame);
});
let runner: RuntimeSandboxRunner = iframeRuntimeRunner;
/** Which boundary produced the evidence. A substituted runner is an adjacent deterministic substitute, NEVER "production hidden-browser verification". */
export type RunnerKind = 'iframe-browser' | 'injected-substitute';
let runnerKind: RunnerKind = 'iframe-browser';
export function currentRunnerKind(): RunnerKind { return runnerKind; }
/** Tests inject the Node vm sandbox; production keeps the iframe. */
export function setRuntimeSandboxRunner(r: RuntimeSandboxRunner | null): void { runner = r ?? iframeRuntimeRunner; runnerKind = r ? 'injected-substitute' : 'iframe-browser'; }

/**
 * What a piece of Runtime-II evidence actually is. Release evidence must say which boundary executed it, and a substituted runner can never be
 * described as production hidden-browser verification.
 */
export function evidenceBoundaryLabel(kind: RunnerKind): string {
  if (kind === 'injected-substitute') return 'adjacent deterministic substitute (Node vm sandbox) — not production hidden-browser verification';
  return (globalThis as { __LOCAI_EMULATED_BROWSER__?: boolean }).__LOCAI_EMULATED_BROWSER__
    ? 'production runner code · emulated browser/DOM'
    : 'production hidden-browser verification';
}
/** May this evidence satisfy a claim named "production hidden-browser verification"? Only the real iframe runner in a real browser. */
export function satisfiesProductionBrowserClaim(kind: RunnerKind): boolean { return evidenceBoundaryLabel(kind) === 'production hidden-browser verification'; }

/**
 * The exported, SAFE summary of one hidden Runtime-II verification (plan §15.5): which boundary produced it, what the self-test did, and for each
 * requested capability the host receipt's state, safe error code/reason, requested model/target, dispatch status and whether it ran on the
 * deterministic stub. Never a prompt body, never a credential, never hidden reasoning.
 */
export interface RuntimeEvidenceSummary {
  runner: RunnerKind; boundary: string; selfTest: SelfTestOutcome; selfTestDetail?: string; deterministicStub: true;
  providerCalls: number; passed: boolean; capabilities: CapabilityEvidence[]; verifiedAt: number;
}
export function runtimeEvidenceSummary(rt: RuntimeVerification, now: number = Date.now()): RuntimeEvidenceSummary | undefined {
  if (!rt.applies || !rt.runner || !rt.selfTest) return undefined;
  return {
    runner: rt.runner, boundary: evidenceBoundaryLabel(rt.runner), selfTest: rt.selfTest,
    ...(rt.selfTestDetail ? { selfTestDetail: safeDiagnostic(rt.selfTestDetail) } : {}),
    deterministicStub: true, providerCalls: rt.providerCalls, passed: rt.passed, verifiedAt: now,
    capabilities: (rt.evidence ?? []).map(e => ({ ...e, ...(e.reason ? { reason: safeDiagnostic(e.reason, 200) } : {}) })),
  };
}

/** A diagnostic that is safe to keep and export: whitespace-collapsed, length-capped, and credential-shaped strings redacted. Never a prompt body. */
export function safeDiagnostic(s: unknown, max = 240): string {
  return String(s ?? '').replace(/\s+/g, ' ')
    .replace(/(sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{20,}|xai-[A-Za-z0-9]{10,}|Bearer\s+[A-Za-z0-9._-]{10,}|api[_-]?key["'\s:=]+[A-Za-z0-9._-]{8,})/gi, '[redacted]')
    .slice(0, max);
}

/** What the self-test itself did — kept apart from what the capabilities did. */
export type SelfTestOutcome = 'not-registered' | 'skipped' | 'threw' | 'timed-out' | 'runner-unavailable' | 'ran';
/** What happened to ONE requested capability, from the HOST's receipts (never from the guest's own claim). */
export type CapabilityOutcome = 'completed' | 'never-attempted' | 'denied' | 'failed' | 'incomplete' | 'schema-invalid';
export interface CapabilityEvidence {
  capability: DeclarableCapability; outcome: CapabilityOutcome;
  receiptState?: string; code?: string; reason?: string; target?: string; dispatched?: boolean; sentToProvider?: boolean;
}

export interface RuntimeVerification {
  applies: boolean; passed: boolean; detail: string; exercised: DeclarableCapability[]; request?: RuntimeRequestManifest; providerCalls: number;
  /** v6.7 — the evidence boundary and the specific truth behind `detail`. Always a deterministic stub host, $0. */
  runner?: RunnerKind; selfTest?: SelfTestOutcome; selfTestDetail?: string; evidence?: CapabilityEvidence[]; deterministicStub?: true;
  /** v6.8.7.5 Gate 3 — set when the ONLY problem is a host spend-policy denial: the call was blocked before the provider, so the
      artifact's behavior was not judged. Inconclusive, never a failed artifact. */
  inconclusive?: true;
}

/** Verify a Runtime II artifact through the real bridge on the deterministic stub host. */
export async function verifyRuntimeBridge(files: Array<{ name: string; text: string }>, entry = 'index.html', timeoutMs = 8000, required: { capabilities: DeclarableCapability[]; models?: string[] } = { capabilities: [] }): Promise<RuntimeVerification> {
  /* v6.6.6.9 reissue A2 — FAIL CLOSED: a present-but-invalid manifest, or a
     required capability that is not declared, is a deterministic failure — never
     "no capabilities requested → skip". File existence is not verification. */
  const used = usedRuntimeCapabilities(files).filter(c => c !== 'state.read' && c !== 'state.write' || files.some(f => /\blocai\s*\.\s*state\s*\./.test(f.text)) || files.some(f => f.name === RUNTIME_MANIFEST_FILE));
  // State-only Runtime I benchmarks retain their existing verifier. Modern locai.state
  // calls or a Runtime II manifest require complete self-test receipt coverage.
  const modernState = files.some(f => /\blocai\s*\.\s*state\s*\./.test(f.text) || f.name === RUNTIME_MANIFEST_FILE);
  const needed = [...new Set([...required.capabilities.filter(c => modernState || c !== 'state.read' && c !== 'state.write'), ...used])];
  const hostNeeded = needed.filter((c): c is RuntimeCapability => c === 'model.invoke' || c === 'tool.invoke' || c === 'file.read');
  const stateCapabilities = declaredStateCapabilities(files);
  const stateErrors = needed.filter(c => (c === 'state.read' || c === 'state.write') && !stateCapabilities.includes(c)).map(c => `Required capability ${c} is not declared in locai.runtime.json capabilities.`);
  const text = files.find(f => f.name === RUNTIME_MANIFEST_FILE)?.text;
  if (text === undefined && !needed.length) return { applies: false, passed: true, detail: 'No Runtime II capabilities requested.', exercised: [], providerCalls: 0 };
  if (text === undefined) return { applies: true, passed: false, detail: 'Runtime II manifest: locai.runtime.json is missing.', exercised: [], providerCalls: 0 };
  const v = validateRuntimeManifest(text);
  const reqErr = v.ok ? requiredCapabilityErrors(v.manifest, { ...required, capabilities: hostNeeded }) : [];
  if (!v.ok || reqErr.length || stateErrors.length) return { applies: true, passed: false, detail: `Runtime II manifest: ${[...v.errors, ...reqErr, ...stateErrors].join(' ')}`, exercised: [], providerCalls: 0 };
  const request = v.manifest!;
  const requested: DeclarableCapability[] = [...new Set([...needed, ...(request.capabilities ?? []), ...(['model.invoke', 'tool.invoke', 'file.read'] as RuntimeCapability[]).filter(c => request[c])])];
  const models = request['model.invoke']?.models ?? [];
  const { deps, log } = createStubRuntimeDeps({ models, files: { artifact: Object.fromEntries(files.map(f => [f.name, { text: f.text }])) } });
  const session = openRuntimeSession({ artifactId: `verify:${Math.random().toString(36).slice(2, 10)}`, revision: 0, request, stateCapabilities, title: 'Runtime II verification' });
  const usedRunner = runnerKind;
  const r = await runner({ files, entry, session, deps, timeoutMs });
  endRuntimeSession(session.id, 'closed');
  const receipts = runtimeReceipts(session.artifactId, 0);

  /* THE SELF-TEST, on its own terms. Five different things used to read as one sentence. */
  const val = r.value as { exercised?: DeclarableCapability[]; __locaiNotRegistered?: boolean; skipped?: boolean; reason?: unknown } | undefined;
  let selfTest: SelfTestOutcome = 'ran'; let selfTestDetail = '';
  if (r.error) {
    selfTestDetail = safeDiagnostic(r.error);
    selfTest = /no browser sandbox available/i.test(r.error) ? 'runner-unavailable' : /did not finish within|sandbox timeout/i.test(r.error) ? 'timed-out' : 'threw';
  } else if (val && typeof val === 'object' && val.__locaiNotRegistered) selfTest = 'not-registered';
  else if (val && typeof val === 'object' && val.skipped === true) { selfTest = 'skipped'; selfTestDetail = safeDiagnostic(val.reason ?? ''); }

  /* EACH CAPABILITY, from the host's own receipts. */
  const evidence: CapabilityEvidence[] = requested.map(c => {
    const mine = receipts.filter(x => x.capability === c);
    if (!mine.length) return { capability: c, outcome: 'never-attempted' as const };
    const done = mine.find(x => x.states.some(st => st.state === 'completed'));
    if (done) {
      const schemaBad = c === 'model.invoke' && !!request['model.invoke']?.structuredOutput && done.schemaStatus !== 'valid';
      return { capability: c, outcome: schemaBad ? 'schema-invalid' as const : 'completed' as const, receiptState: 'completed', target: done.target, dispatched: done.dispatched };
    }
    const last = mine[mine.length - 1]; const state = last.states[last.states.length - 1]?.state;
    const terminal = state === 'denied' ? 'denied' : (state === 'failed' || state === 'timed-out' || state === 'cancelled') ? 'failed' : 'incomplete';
    return { capability: c, outcome: terminal as CapabilityOutcome, receiptState: state, code: last.error?.code, reason: last.error ? safeDiagnostic(last.error.reason, 200) : undefined, target: last.target, dispatched: last.dispatched, sentToProvider: last.error?.sentToProvider };
  });
  const exercised = evidence.filter(e => e.outcome === 'completed').map(e => e.capability);

  const selfTestLine: Record<SelfTestOutcome, string> = {
    'not-registered': 'self-test not registered: the artifact defines no window.locaiSelfTest',
    'skipped': `self-test skipped${selfTestDetail ? `: ${selfTestDetail}` : ''} — nothing was exercised`,
    'threw': `window.locaiSelfTest threw: ${selfTestDetail}`,
    'timed-out': `self-test timed out (${selfTestDetail})`,
    'runner-unavailable': 'no browser sandbox was available to run window.locaiSelfTest — a verifier environment fault, not evidence about the artifact',
    'ran': '',
  };
  const capLine = (e: CapabilityEvidence): string => {
    switch (e.outcome) {
      case 'never-attempted': return `${e.capability} was never attempted (no host receipt was produced${selfTest !== 'ran' ? `; the self-test ${selfTest === 'not-registered' ? 'was not registered' : selfTest === 'runner-unavailable' ? 'could not run' : selfTest.replace('-', ' ')}` : ''})`;
      case 'denied': case 'failed': return `${e.capability} was attempted and ${e.outcome.toUpperCase()} by the host (receipt ${e.receiptState}${e.code ? ` · code ${e.code}` : ''}${e.reason ? ` · ${e.reason}` : ''}${e.target ? ` · target ${e.target}` : ''} · ${e.sentToProvider ? 'sent to provider' : 'not sent to provider'})`;
      case 'incomplete': return `${e.capability} was dispatched but never completed (receipt stayed ${e.receiptState})`;
      case 'schema-invalid': return `${e.capability} completed but its structured output failed schema validation`;
      default: return '';
    }
  };
  /* v6.8.7.5 Gate 3 — a host denial with code spend-policy happens before any provider call: the artifact's behavior was
     not judged, so it is inconclusive (as the acceptance check already records it), not a failure. Only that code. */
  const spendBlocked = (e: CapabilityEvidence) => e.outcome === 'denied' && e.code === 'spend-policy';
  const blocked = evidence.filter(spendBlocked).map(e => `${e.capability} was blocked before the provider call by the host's spend policy (code spend-policy); artifact behavior was not judged`);
  const problems = [
    selfTestLine[selfTest],
    ...(val?.exercised ?? []).filter(c => !requested.includes(c)).map(c => `Self-test claims undeclared capability ${safeDiagnostic(c)}.`),
    ...evidence.filter(e => e.outcome !== 'completed' && !spendBlocked(e)).map(capLine),
    receipts.some(x => x.error?.code === 'malformed-request') ? 'a malformed runtime request was sent' : '',
  ].filter(Boolean);
  if (!problems.length && blocked.length) return {
    applies: true, passed: false, inconclusive: true, exercised, request, providerCalls: log.providerFetches,
    runner: usedRunner, selfTest, selfTestDetail: selfTestDetail || undefined, evidence, deterministicStub: true,
    detail: `Runtime II bridge inconclusive: ${blocked.join('; ')}. [runner: ${usedRunner}]`,
  };
  if (blocked.length) problems.push(...blocked);
  return {
    applies: true, passed: !problems.length, exercised, request, providerCalls: log.providerFetches,
    runner: usedRunner, selfTest, selfTestDetail: selfTestDetail || undefined, evidence, deterministicStub: true,
    detail: problems.length ? `Runtime II bridge: ${problems.join('; ')}. [runner: ${usedRunner}]` : `Runtime II bridge: ${exercised.join(', ')} exercised through the real host bridge on the deterministic stub (${receipts.length} receipt${receipts.length === 1 ? '' : 's'}, $0).`,
  };
}
