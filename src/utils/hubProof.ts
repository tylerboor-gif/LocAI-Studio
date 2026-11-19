// ── hubProof.ts (v6.8.7.5 Gate 5) — REHEARSED OR PROVEN LIVE, NEVER MIXED ────
//
// Two words:
//   Rehearsed    passed on the stand-in host, $0.
//   Proven live  passed against your real accounts.
// A success criterion that depends on a live model is not passed on rehearsal alone: it reads "Not proven" and says why.
//
// Three things live here:
//   1. Your answer at Go to "Proving this live will call grok-4.7, at most $0.25." (models the crew does not include).
//      It is bound to the exact plan it was shown with. Approved models that Squad can select join the acceptance host's
//      allowed list; a model that is not selectable reads "not proven: … isn't available on your accounts", never a pass.
//   2. The judge for one checked criterion, from what the HOST recorded (never from the page's source text): a call the
//      page's locai.runtime.json does not list fails the check in plain words; a live call that did not happen leaves a
//      live-dependent criterion not proven.
//   3. The words the conversation, the result and the Ledger use.

import type { HubJob, HubRole } from './hub';
import type { AcceptanceCriterion, AcceptanceResult, AcceptanceStatus, AcceptanceStep } from './artifactAcceptance';
import { liveNeeds } from './hubPlanCheck';
import { RUNTIME_MANIFEST_FILE } from './runtimeAuthority';

// ── 1. Consent at Go ─────────────────────────────────────────────────────────
/** Your answer at Go. It is bound to the exact plan it was shown with; a new plan asks again. */
export interface LiveProofConsent {
  planFingerprint: string;
  /** The models named in the sentence you answered. */
  models: string[];
  maxUsd: number;
  decision: 'approved' | 'declined';
  at: number;
}

/** The most one job's live proof may spend on models outside the crew. */
export const LIVE_PROOF_MAX_USD = 0.25;

export interface LiveProofOffer {
  /** Every model the result calls that the crew does not include. */
  models: string[];
  /** Those Squad can select: approving lets the checks call them. */
  callable: string[];
  /** Those it cannot: what depends on them will read "not proven". */
  unavailable: string[];
  maxUsd: number;
  sentence: string;
}

/** What Go must show before it starts anything. Null when the result calls nothing outside the crew. */
export function liveProofOffer(job: Pick<HubJob, 'hostAbilities' | 'roles'>): LiveProofOffer | null {
  const needs = liveNeeds(job);
  if (!needs.length) return null;
  const callable = needs.filter(n => n.selectable).map(n => n.model);
  const unavailable = needs.filter(n => !n.selectable).map(n => n.model);
  const sentence = callable.length
    ? `Proving this live will call ${callable.join(' and ')}, at most $${LIVE_PROOF_MAX_USD.toFixed(2)}.`
    : `This result calls ${unavailable.join(' and ')}, which ${unavailable.length === 1 ? 'isn’t' : 'aren’t'} available on your accounts. It can be built, but it cannot be proven live.`;
  return { models: needs.map(n => n.model), callable, unavailable, maxUsd: LIVE_PROOF_MAX_USD, sentence };
}

export function liveProofConsent(offer: LiveProofOffer, approve: boolean, planFingerprint: string, at = Date.now()): LiveProofConsent {
  return { planFingerprint, models: approve ? offer.callable : offer.models, maxUsd: offer.maxUsd, decision: approve && offer.callable.length ? 'approved' : 'declined', at };
}

/** The consent that stands for the plan now approved (a consent given for another plan does not). */
function standingConsent(job: Pick<HubJob, 'liveProof' | 'approvedPlanFingerprint'>): LiveProofConsent | undefined {
  return job.liveProof && job.approvedPlanFingerprint && job.liveProof.planFingerprint === job.approvedPlanFingerprint ? job.liveProof : undefined;
}

export interface LiveAllowance {
  /** Models outside the crew the acceptance host may call, with the provider that runs each. */
  allowed: Array<{ model: string; provider: string }>;
  maxUsd: number;
  /** Named by the plan but not selectable in Squad. */
  unavailable: string[];
  /** Named by the plan, callable, but you chose to go without live proof (or were not asked). */
  declined: string[];
}

/** What the acceptance host may call beyond the crew's own models, from your standing consent and the Squad roster. */
export function liveAllowance(job: Pick<HubJob, 'hostAbilities' | 'roles' | 'liveProof' | 'approvedPlanFingerprint'>): LiveAllowance {
  const needs = liveNeeds(job);
  const consent = standingConsent(job);
  const approved = new Set(consent?.decision === 'approved' ? consent.models : []);
  const callable = needs.filter(n => n.selectable && n.provider);
  return {
    allowed: callable.filter(n => approved.has(n.model)).map(n => ({ model: n.model, provider: n.provider! })),
    maxUsd: consent?.maxUsd ?? LIVE_PROOF_MAX_USD,
    unavailable: needs.filter(n => !n.selectable).map(n => n.model),
    declined: callable.filter(n => !approved.has(n.model)).map(n => n.model),
  };
}

/** A seat that exists only to make an approved live-proof call: no tools, no writing, its own wallet capped at the limit you approved. */
export function liveProofSeat(a: { model: string; provider: string }): HubRole {
  return {
    id: `live-proof:${a.model}`, name: `Live proof (${a.model})`, icon: '◇', kind: 'worker',
    provider: (a.provider === 'openai' ? 'gpt' : a.provider) as HubRole['provider'], model: a.model,
    ceilingUsd: LIVE_PROOF_MAX_USD, canWrite: false, tools: {}, brief: 'Answers one call made by the finished page during live proof.',
  };
}

// ── 2. The judge ─────────────────────────────────────────────────────────────
export type Proof = 'rehearsed' | 'proven-live' | 'not-proven';
type Receipt = NonNullable<AcceptanceResult['runtimeReceipts']>[number];
const isLiveCall = (r: Receipt) => r.capability === 'model.invoke' || r.capability === 'tool.invoke';
const completed = (r: Receipt) => r.states.some(s => s.state === 'completed');

/** A criterion that only holds if a live model or tool call really happened (the Lead marks it evidenceKind "runtime"). */
export const dependsOnLive = (c: Pick<AcceptanceCriterion, 'evidenceKind'>): boolean => c.evidenceKind === 'runtime';

/** Host refusals for calls the page's manifest does not list, in plain words. From the host's own receipts. */
export function hostRefusals(receipts: readonly Receipt[]): string[] {
  const caps = [...new Set(receipts.filter(r => r.error?.code === 'undeclared').map(r => r.capability))];
  return caps.map(c => c === 'state.read' || c === 'state.write'
    ? `The page tried to ${c === 'state.write' ? 'save' : 'read'} its state, but its ${RUNTIME_MANIFEST_FILE} does not list "${c}" under "capabilities", so the host refused.`
    : `The page asked the host for ${c}, but its ${RUNTIME_MANIFEST_FILE} does not list it, so the host refused.`);
}

function refusedModel(r: Receipt): string {
  const fromTarget = r.target?.split('/').pop();
  return fromTarget || /^(\S+) is not /.exec(r.error?.reason ?? '')?.[1] || 'the model';
}

export interface Judged { status: AcceptanceStatus; detail: string; proof?: Proof }

/**
 * One host-script criterion, judged from what the host recorded while its script ran.
 *   - an undeclared call is the page's defect: FAIL, in plain words (even when every assertion held);
 *   - a pass during which a live call was refused, or (for a live-dependent criterion) never made, is NOT a pass;
 *   - a pass with a completed live call is "Proven live"; any other pass is "Rehearsed".
 */
export function judgeCriterion(criterion: Pick<AcceptanceCriterion, 'evidenceKind' | 'mechanism'>, r: { status: AcceptanceStatus; detail: string }, receipts: readonly Receipt[], live: Pick<LiveAllowance, 'unavailable' | 'declined'> = { unavailable: [], declined: [] }): Judged {
  if (criterion.mechanism !== 'host-script') return r;   // a reviewer or you judged it; neither word applies
  const refusals = hostRefusals(receipts);
  if (refusals.length && (r.status === 'PASS' || r.status === 'FAIL')) return { status: 'FAIL', detail: `${refusals.join(' ')}${r.status === 'FAIL' ? ` ${r.detail}` : ''}` };
  if (r.status !== 'PASS') return r;
  const calls = receipts.filter(isLiveCall);
  const refused = calls.filter(c => !completed(c) && c.error && c.error.code !== 'cancelled');
  if (refused.length) {
    const model = refusedModel(refused[refused.length - 1]);
    const why = live.unavailable.includes(model) ? `${model} isn’t available on your accounts`
      : live.declined.includes(model) ? `you chose to go without live proof, so ${model} was not called`
        : `the live call to ${model} did not complete (${refused[refused.length - 1].error!.code})`;
    return { status: 'BLOCKED', detail: `Not proven: ${why}. The page’s other behaviour held on rehearsal.`, proof: 'not-proven' };
  }
  const liveDone = calls.filter(c => completed(c) && c.dispatched);
  if (liveDone.length) return { status: 'PASS', detail: `Proven live: ${r.detail} (${liveDone.length} live call${liveDone.length === 1 ? '' : 's'} completed.)`, proof: 'proven-live' };
  if (dependsOnLive(criterion)) {
    const named = [...live.unavailable, ...live.declined];
    return { status: 'BLOCKED', detail: `Not proven: this depends on a live model and no live call was made${named.length ? ` (${named.join(', ')})` : ''}. It passed on rehearsal only, which is not a pass.`, proof: 'not-proven' };
  }
  return { status: 'PASS', detail: `Rehearsed: ${r.detail}`, proof: 'rehearsed' };
}

// ── 3. The words ─────────────────────────────────────────────────────────────
export const PROOF_WORD: Record<Proof, string> = { rehearsed: 'Rehearsed', 'proven-live': 'Proven live', 'not-proven': 'Not proven' };
export const PROOF_MEANING: Record<Proof, string> = {
  rehearsed: 'Passed on the stand-in host, $0.',
  'proven-live': 'Passed against your real accounts.',
  'not-proven': 'Depends on a live model that was not called. Not a pass.',
};

/** The proof of one stored result. A criterion a reviewer or you judged carries none; neither do results from before this build, unless they show a completed live call. */
export function proofOf(r: Pick<AcceptanceResult, 'status' | 'proof' | 'runtimeReceipts'>): Proof | undefined {
  if (r.proof) return r.proof;
  return r.status === 'PASS' && (r.runtimeReceipts ?? []).some(c => isLiveCall(c) && completed(c) && c.dispatched) ? 'proven-live' : undefined;
}

/** The latest result per criterion, counted by proof. For the result card, the Job panel and the Ledger. */
export function proofCounts(job: Pick<HubJob, 'acceptanceEvidence'>): Record<Proof, number> & { reviewed: number; other: number } {
  const latest = new Map<string, AcceptanceResult>();
  for (const r of job.acceptanceEvidence ?? []) { const prev = latest.get(r.criterionId); if (!prev || r.at >= prev.at) latest.set(r.criterionId, r); }
  const out = { rehearsed: 0, 'proven-live': 0, 'not-proven': 0, reviewed: 0, other: 0 };
  for (const r of latest.values()) { const p = proofOf(r); if (p) out[p]++; else if (r.status === 'PASS') out.reviewed++; else out.other++; }
  return out;
}

/** "2 proven live · 5 rehearsed · 1 not proven". Empty when no criterion has been checked. */
export function proofSummary(job: Pick<HubJob, 'acceptanceEvidence'>): string {
  const c = proofCounts(job);
  return [c['proven-live'] ? `${c['proven-live']} proven live` : '', c.rehearsed ? `${c.rehearsed} rehearsed` : '', c.reviewed ? `${c.reviewed} passed by a reviewer` : '', c['not-proven'] ? `${c['not-proven']} not proven` : '', c.other ? `${c.other} failed or not run` : ''].filter(Boolean).join(' · ');
}

// ── 4. Evidence: the steps of one check and what the host observed ───────────
export interface EvidenceLine {
  step: number;
  /** "Click #move", "Check the text of #status is “Your turn”". */
  text: string;
  /** What the host saw at an assertion, in words. */
  observed?: string;
  state: 'done' | 'held' | 'differed' | 'stopped' | 'not-reached';
}

const quote = (v: unknown) => typeof v === 'string' ? `“${v}”` : String(v);

export function stepWords(s: AcceptanceStep): string {
  switch (s.op) {
    case 'click': return `Click ${s.selector}`;
    case 'type': return `Type ${quote(s.value)} into ${s.selector}`;
    case 'reload': return 'Reload the page';
    case 'wait': return `Wait ${s.ms} ms`;
    case 'assert': return s.property === 'count' ? `Check there ${s.expected === 1 ? 'is' : 'are'} ${s.expected} of ${s.selector}`
      : s.property === 'attribute' ? `Check ${s.attribute} of ${s.selector} is ${quote(s.expected)}`
        : s.property === 'checked' ? `Check ${s.selector} is ${s.expected ? 'ticked' : 'not ticked'}`
          : `Check the ${s.property} of ${s.selector} is ${quote(s.expected)}`;
  }
}

/** Each step of a host-script check with what the host observed, in order. Empty for criteria without a script. */
export function evidenceLines(script: readonly AcceptanceStep[] | undefined, r: Pick<AcceptanceResult, 'status' | 'detail' | 'observations' | 'proof'>): EvidenceLine[] {
  if (!script?.length) return [];
  const seen = new Map((r.observations ?? []).map(o => [o.step, o.observed]));
  const ran = r.status === 'PASS' || r.proof !== undefined || seen.size > 0 || /step \d+/.test(r.detail);
  if (!ran) return script.map((s, i) => ({ step: i + 1, text: stepWords(s), state: 'not-reached' as const }));
  const stoppedAt = r.status === 'PASS' || r.proof ? -1 : Number(/step (\d+)/.exec(r.detail)?.[1] ?? (seen.size ? Math.max(...seen.keys()) : -1));
  const norm = (v: unknown) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : v;
  return script.map((s, i) => {
    const base = { step: i + 1, text: stepWords(s) };
    if (stoppedAt >= 0 && i > stoppedAt) return { ...base, state: 'not-reached' as const };
    if (s.op === 'assert' && seen.has(i)) {
      const observed = seen.get(i);
      const held = norm(observed) === norm(s.expected);
      return { ...base, observed: observed === undefined ? 'nothing there' : `saw ${quote(observed)}`, state: held ? 'held' as const : 'differed' as const };
    }
    return { ...base, state: i === stoppedAt ? 'stopped' as const : 'done' as const };
  });
}

// ── 5. A declared model no check called (v6.8.7.5 Gate 6a) ───────────────────
/** Models the plan's host abilities name that no check's host record shows a call to (latest result per criterion). */
export function uncalledModels(job: Pick<HubJob, 'acceptanceEvidence' | 'hostAbilities'>): string[] {
  const named = [...new Set(job.hostAbilities?.models ?? [])];
  if (!named.length || !job.acceptanceEvidence?.length) return [];
  const latest = new Map<string, AcceptanceResult>();
  for (const r of job.acceptanceEvidence) { const prev = latest.get(r.criterionId); if (!prev || r.at >= prev.at) latest.set(r.criterionId, r); }
  const called = new Set([...latest.values()].flatMap(r => (r.runtimeReceipts ?? []).filter(c => c.capability === 'model.invoke').map(refusedModel)));
  return named.filter(m => !called.has(m));
}

/** One line, or empty: "No check called grok-4.7, which the plan says the result calls." */
export function uncalledModelsLine(job: Pick<HubJob, 'acceptanceEvidence' | 'hostAbilities'>): string {
  const m = uncalledModels(job);
  return m.length ? `No check called ${m.join(', ')}, which the plan says the result calls.` : '';
}
