// ── benchHandoff.ts (v6.6.6.1 §8/§9) — WHAT HAPPENS AFTER A RUN ────────────
//
// A qualification run ends with one of two useful facts, and until v6.6.6.1
// neither of them went anywhere:
//
//   RED   — these exact claims are not proven, and here is exactly why.
//   GREEN — this exact candidate passed, and could be the next baseline.
//
// The owner had to read a report, re-derive the failure by hand, and retype it
// into a Hub job; and a green candidate had no way to become a baseline except
// by someone remembering which ZIP it was. Both are handoffs, and a handoff
// that loses its evidence is a handoff that costs more than doing it again.
//
// §8 — SEND TO HUB FOR FIX. The repair job carries the failure, not a summary
// of it: the failing assertions with their source refs, the commands and their
// output, the run id, the candidate identity, the frozen plan and claim
// manifest. "The owner should not manually reconstruct the failure."
//
// §9 — MARK AS BASELINE CANDIDATE. A nomination, never a promotion. A later
// failed candidate cannot overwrite the accepted baseline, because nominating
// and accepting are different acts by different authorities — the machine may
// nominate; only the owner accepts.
//
// NO UNBOUNDED REPAIR LOOP (§8.4). Nothing here starts a job. Every function
// returns a record or a seed; a person presses the button.

import type { QualificationManifest, QualificationPlanClaim, BenchAssertion } from './bench/types';

// ── §8.2 — the repair packet ───────────────────────────────────────────────

export interface FailingAssertionRef {
  claimId: string;
  assertionId: string;
  sourceRef?: string;
  detail?: string;
  caseId?: string;
}

export interface FailingCaseRef {
  caseId: string;
  verdict: string;
  command?: string;
  exitCode?: number;
  stdout?: string;
  stderr?: string;
}

export type RegressionClass = 'new-regression' | 'inherited-defect' | 'never-proven' | 'unknown';

export interface RepairPacket {
  /** The run being repaired. Immutable, and referenced rather than copied. */
  failedRunId: string;
  generatedAt: string;
  /** §8.2 — exact candidate/source identity. */
  candidate: { label: string; sha256: string; source: string; identityBasis?: string };
  baseline?: { label: string; sha256: string };
  /** §8.2 — the frozen plan and its claim manifest. */
  buildPlan: { label: string; sha256: string; claimManifestSha256: string; release: string; parserVersion: string };
  /** §8.2 — failed and unproven claims, with what the plan demanded. */
  claims: Array<{
    id: string;
    verdict: string;
    planLine: number;
    requiredEvidence: string[];
    emittedEvidence: string[];
    reasons: string[];
    regression: RegressionClass;
  }>;
  failingAssertions: FailingAssertionRef[];
  failingCases: FailingCaseRef[];
  /** §4.3 integrity failures — defects in the measurement, not the candidate. */
  integrity: string[];
  /** §8.2 — prior build lineage, so a repair of a repair is traceable. */
  lineage: string[];
}

const UNSETTLED = new Set(['UNPROVEN', 'CONTRADICTED', 'BLOCKED']);

/**
 * §8.1 — is there anything here a Hub fix pass could act on?
 *
 * A run whose only problem is an OWNER_SMOKE queue is not fixable by a model;
 * offering the button would invite a paid job that cannot succeed.
 */
export function hasFixableFailures(m: QualificationManifest): boolean {
  const claims = m.planCoverage?.claims ?? [];
  return claims.some(c => UNSETTLED.has(c.verdict))
    || (m.planCoverage?.integrity?.length ?? 0) > 0
    || m.claims.some(c => c.verdict === 'CONTRADICTED');
}

function classify(claimId: string, previous: QualificationManifest | null | undefined): RegressionClass {
  const before = previous?.planCoverage?.claims?.find(c => c.id === claimId);
  if (!before) return 'unknown';
  if (before.verdict === 'PROVEN') return 'new-regression';
  if (UNSETTLED.has(before.verdict)) return 'inherited-defect';
  return 'never-proven';
}

/**
 * §8.2 — build the repair payload from a failed run.
 *
 * ⚠️ IT CARRIES THE EVIDENCE, NOT A DESCRIPTION OF IT. The assertion ids and
 * their `sourceRef`s are what make a repair job able to open the right file;
 * a prose summary would make the Lead rediscover, at cost, what the bench
 * already established for free.
 */
export function buildRepairPacket(
  m: QualificationManifest,
  opts: { previous?: QualificationManifest | null; lineage?: string[] } = {},
): RepairPacket {
  const planClaims: QualificationPlanClaim[] = m.planCoverage?.claims ?? [];
  const unsettled = planClaims.filter(c => UNSETTLED.has(c.verdict));

  const failingAssertions: FailingAssertionRef[] = [];
  for (const claim of planClaims) {
    for (const a of (claim.assertions ?? []) as BenchAssertion[]) {
      if (a.passed) continue;
      failingAssertions.push({
        claimId: claim.id, assertionId: a.id,
        sourceRef: a.sourceRef, detail: a.detail, caseId: a.caseId,
      });
    }
  }

  const failingCases: FailingCaseRef[] = m.claims
    .filter(c => c.verdict === 'CONTRADICTED' || c.verdict === 'BLOCKED')
    .map(c => {
      const command = c.evidence.find(e => e.kind === 'command');
      return {
        caseId: c.id, verdict: c.verdict,
        command: command?.ref,
        exitCode: command?.detail?.startsWith('exit ') ? Number(command.detail.slice(5)) : undefined,
        /* §6 — the real output, not just the exit code. */
        stdout: c.stdoutTail,
        stderr: c.stderrTail,
      };
    });

  const candidate = m.inputs?.find(i => i.role === 'candidate');
  const baseline = m.inputs?.find(i => i.role === 'baseline');

  return {
    failedRunId: m.runId,
    generatedAt: new Date().toISOString(),
    candidate: {
      label: candidate?.label ?? m.candidate,
      sha256: candidate?.sha256 ?? '',
      source: candidate?.source ?? '',
      identityBasis: candidate?.identityBasis,
    },
    baseline: baseline ? { label: baseline.label, sha256: baseline.sha256 } : undefined,
    buildPlan: {
      label: m.planCoverage?.authority?.label ?? m.buildPlan,
      sha256: m.planCoverage?.authority?.sha256 ?? '',
      claimManifestSha256: m.planCoverage?.authority?.claimManifestSha256 ?? '',
      release: m.planCoverage?.authority?.release ?? m.version,
      parserVersion: m.planCoverage?.authority?.parserVersion ?? '',
    },
    claims: unsettled.map(c => ({
      id: c.id, verdict: c.verdict, planLine: c.planLine,
      requiredEvidence: c.requiredEvidence, emittedEvidence: c.emittedEvidence,
      reasons: c.reasons ?? [],
      regression: classify(c.id, opts.previous),
    })),
    failingAssertions,
    failingCases,
    integrity: m.planCoverage?.integrity ?? [],
    lineage: [...(opts.lineage ?? []), m.runId],
  };
}

/**
 * §8.3 — the goal text for a BOUNDED repair job.
 *
 * Targeted at the failed and unproven claims. It deliberately does not ask for
 * the release to be rebuilt: "Do not regenerate the whole release
 * unnecessarily" is the difference between a repair and a second attempt at
 * everything, and the owner is paying for the difference.
 */
export function repairGoalFor(packet: RepairPacket): string {
  const lines: string[] = [
    `REPAIR PASS for release ${packet.buildPlan.release}.`,
    '',
    `Test Bench run ${packet.failedRunId} did not qualify this candidate.`,
    `Candidate: ${packet.candidate.label}${packet.candidate.sha256 ? ` (${packet.candidate.identityBasis ?? 'sha256'} ${packet.candidate.sha256.slice(0, 16)})` : ''}`,
    `Build plan: ${packet.buildPlan.label} · SHA ${packet.buildPlan.sha256.slice(0, 16)} · claim manifest ${packet.buildPlan.claimManifestSha256.slice(0, 16)}`,
    '',
    'Fix ONLY the claims below. Do not rewrite parts of the release that already qualify;',
    'a passing claim that changes has to be re-proven and the owner pays for that twice.',
    '',
  ];

  for (const c of packet.claims) {
    lines.push(`## ${c.id} — ${c.verdict} (plan line ${c.planLine}, ${c.regression.replace(/-/g, ' ')})`);
    lines.push(`Evidence the plan requires: ${c.requiredEvidence.join(', ') || '(none)'}`);
    lines.push(`Evidence actually emitted: ${c.emittedEvidence.join(', ') || 'none'}`);
    for (const r of c.reasons) lines.push(`- ${r}`);
    const mine = packet.failingAssertions.filter(a => a.claimId === c.id);
    for (const a of mine) {
      lines.push(`- failing assertion \`${a.assertionId}\`${a.sourceRef ? ` at ${a.sourceRef}` : ''}${a.detail ? `: ${a.detail}` : ''}`);
    }
    lines.push('');
  }

  if (packet.failingCases.length) {
    lines.push('## Commands that did not pass', '');
    for (const c of packet.failingCases) {
      lines.push(`- \`${c.command ?? c.caseId}\` → ${c.verdict}${typeof c.exitCode === 'number' ? ` (exit ${c.exitCode})` : ''}`);
      /* §6 — what it printed. The Lead should not have to re-run it to find out. */
      const out = (c.stderr || c.stdout || '').trim();
      if (out) lines.push('', '```', out.slice(-1500), '```', '');
    }
    lines.push('');
  }

  if (packet.integrity.length) {
    lines.push('## Grader integrity failures', '');
    lines.push('These are defects in the MEASUREMENT, not necessarily in the candidate. Read them before changing product code.', '');
    for (const i of packet.integrity) lines.push(`- ${i}`);
    lines.push('');
  }

  lines.push(`Prior run lineage: ${packet.lineage.join(' → ')}`);
  return lines.join('\n');
}

// ── §9 — Baseline Candidate ────────────────────────────────────────────────

export interface BaselineCandidate {
  id: string;
  candidateLabel: string;
  candidateSha256: string;
  candidateSource: string;
  version: string;
  qualificationRunId: string;
  buildPlanSha256: string;
  claimManifestSha256: string;
  nominatedAt: number;
  promotionState: 'nominated' | 'accepted' | 'superseded' | 'withdrawn';
  promotedAt?: number;
  /**
   * §3 (recovery) — THE IMMUTABLE SNAPSHOT.
   *
   * ⚠️ `candidateSource` may be `.` or any working path, which can be edited
   * after promotion — leaving `candidateSha256` describing a tree that no
   * longer exists. An accepted baseline therefore references a content-
   * addressed archive frozen at promotion time. `frozenPath` is what future
   * runs compare against; `candidateSource` is kept only as provenance.
   */
  frozenPath?: string;
  frozenSha256?: string;
  frozenBytes?: number;
}

export interface BaselineState {
  /** The baseline a future qualification run compares against. */
  accepted?: BaselineCandidate;
  /** Nominations awaiting the owner, newest first. */
  candidates: BaselineCandidate[];
}

/**
 * §9.1 — may this run be nominated?
 *
 * Only a run that actually passed its gate. The caller supplies the gate result
 * rather than this module recomputing it, so there is exactly one gate
 * authority and this cannot disagree with the report the owner is looking at.
 */
export function canNominateBaseline(m: QualificationManifest, gateOk: boolean): { ok: boolean; reason?: string } {
  if (!gateOk) return { ok: false, reason: 'This run did not pass its release gate, so it cannot be nominated as a baseline.' };
  if (m.qualificationLevel !== 'release') {
    return { ok: false, reason: 'This is a checkpoint qualification, not a release one. A partial run cannot become the baseline.' };
  }
  const candidate = m.inputs?.find(i => i.role === 'candidate');
  if (!candidate?.present || !candidate.sha256) {
    return { ok: false, reason: 'This run has no candidate identity, so there is nothing specific to nominate.' };
  }
  return { ok: true };
}

export function nominateBaselineCandidate(m: QualificationManifest, now = Date.now()): BaselineCandidate {
  const candidate = m.inputs?.find(i => i.role === 'candidate');
  return {
    id: `bc_${now.toString(36)}_${(candidate?.sha256 ?? '').slice(0, 8)}`,
    candidateLabel: candidate?.label ?? m.candidate,
    candidateSha256: candidate?.sha256 ?? '',
    candidateSource: candidate?.source ?? '',
    version: m.version,
    qualificationRunId: m.runId,
    buildPlanSha256: m.planCoverage?.authority?.sha256 ?? '',
    claimManifestSha256: m.planCoverage?.authority?.claimManifestSha256 ?? '',
    nominatedAt: now,
    promotionState: 'nominated',
  };
}

/**
 * §9.3 — the owner promotes. Explicitly.
 *
 * ⚠️ A LATER FAILED CANDIDATE CANNOT OVERWRITE THE ACCEPTED BASELINE.
 * Nothing in this function can be reached by a run finishing, by a job
 * completing, or by a nomination being created. Promotion takes a nomination id
 * and an existing state, and it refuses anything that is not a nomination made
 * from a run that passed. That is the whole safety property: the accepted
 * baseline changes only when a person says so, about a specific candidate.
 */
export function promoteBaselineCandidate(
  state: BaselineState,
  candidateId: string,
  now = Date.now(),
): { ok: boolean; state: BaselineState; reason?: string } {
  const candidate = state.candidates.find(c => c.id === candidateId);
  if (!candidate) return { ok: false, state, reason: 'That Baseline Candidate no longer exists.' };
  if (candidate.promotionState === 'withdrawn') {
    return { ok: false, state, reason: 'That Baseline Candidate was withdrawn and cannot be promoted.' };
  }
  if (state.accepted?.id === candidateId) {
    return { ok: false, state, reason: 'That candidate is already the accepted baseline.' };
  }
  const accepted: BaselineCandidate = { ...candidate, promotionState: 'accepted', promotedAt: now };
  return {
    ok: true,
    state: {
      accepted,
      candidates: state.candidates.map(c => {
        if (c.id === candidateId) return accepted;
        /* The previous accepted baseline is SUPERSEDED, not deleted: the
           history of what was once the baseline is evidence too. */
        if (c.promotionState === 'accepted') return { ...c, promotionState: 'superseded' as const };
        return c;
      }),
    },
  };
}

export function recordNomination(state: BaselineState, candidate: BaselineCandidate): BaselineState {
  /* Re-nominating the same qualification run is a no-op rather than a duplicate
     row: the owner pressing a button twice is not two opinions. */
  if (state.candidates.some(c => c.qualificationRunId === candidate.qualificationRunId)) return state;
  return { ...state, candidates: [candidate, ...state.candidates] };
}

// ── §2 (recovery) — THE BASELINE STORE IS DURABLE ──────────────────────────
//
// ⚠️ `React.useState({ candidates: [] })` in App.tsx meant every nomination
// vanished on reload, and `promoteBaselineCandidate` — which exists and is
// correct — had no production caller at all. So "Mark as Baseline Candidate"
// wrote to memory nobody could read back, and there was no way to accept a
// baseline. Canonical state does not live in a component.
//
// Same durable pattern as every other LocAI store: one IndexedDB key, one
// loader, one writer, subscriber notification.

import { idbGet, idbPut } from './idb';

export const BASELINE_KEY = 'bench:baselines';

let baselineState: BaselineState = { candidates: [] };
let baselineLoaded = false;
let baselineLoading: Promise<void> | null = null;
const baselineListeners = new Set<() => void>();

function emitBaseline(): void { for (const fn of [...baselineListeners]) { try { fn(); } catch { /* keep going */ } } }

export function subscribeBaselines(fn: () => void): () => void {
  baselineListeners.add(fn);
  return () => { baselineListeners.delete(fn); };
}

export async function ensureBaselinesLoaded(): Promise<void> {
  if (baselineLoaded) return;
  if (baselineLoading) return baselineLoading;
  baselineLoading = (async () => {
    try {
      const raw = await idbGet(BASELINE_KEY);
      if (typeof raw === 'string' && raw) {
        const parsed = JSON.parse(raw) as BaselineState;
        baselineState = { accepted: parsed.accepted, candidates: Array.isArray(parsed.candidates) ? parsed.candidates : [] };
      }
    } catch { /* an unreadable store starts empty rather than throwing the app */ }
    baselineLoaded = true; baselineLoading = null; emitBaseline();
  })();
  return baselineLoading;
}

export function getBaselineState(): BaselineState { return baselineState; }

async function persistBaselines(): Promise<void> {
  try { await idbPut(BASELINE_KEY, JSON.stringify(baselineState)); } catch { /* reported by the caller's UI */ }
}

/** §2.1 — nominate, durably. Re-nominating the same run is still a no-op. */
export async function nominateBaselineDurable(candidate: BaselineCandidate): Promise<BaselineState> {
  baselineState = recordNomination(baselineState, candidate);
  await persistBaselines(); emitBaseline();
  return baselineState;
}

/**
 * §2.2 — the owner's explicit promotion, through the production write path.
 *
 * ⚠️ A LATER FAILED CANDIDATE STILL CANNOT TOUCH THE ACCEPTED BASELINE: this
 * is the only durable writer of `accepted`, it takes a nomination id, and
 * `promoteBaselineCandidate` refuses anything that is not a nomination.
 */
export async function acceptBaselineCandidate(
  candidateId: string,
  /* Injected so this module stays transport-free and testable. */
  freeze: (path: string, label: string, expectedSha256: string) => Promise<{ ok: boolean; path?: string; archiveSha256?: string; bytes?: number; error?: string }> = defaultFreeze,
): Promise<{ ok: boolean; reason?: string; state: BaselineState }> {
  const candidate = baselineState.candidates.find(c => c.id === candidateId);
  if (!candidate) return { ok: false, reason: 'That Baseline Candidate no longer exists.', state: baselineState };

  /* §3 — freeze BEFORE promoting. A baseline whose snapshot could not be
     written is not accepted: it would point at something mutable under a SHA
     that promised otherwise. */
  let frozen = { path: candidate.frozenPath, sha: candidate.frozenSha256, bytes: candidate.frozenBytes };
  if (!frozen.path) {
    if (!candidate.candidateSource) {
      return { ok: false, reason: 'This candidate records no source, so no immutable snapshot can be frozen. It cannot become the baseline.', state: baselineState };
    }
    const r = await freeze(candidate.candidateSource, candidate.candidateLabel, candidate.candidateSha256);
    if (!r.ok || !r.path || !r.archiveSha256) {
      return { ok: false, reason: `The baseline snapshot could not be frozen: ${r.error ?? 'unknown error'}. Nothing was promoted.`, state: baselineState };
    }
    frozen = { path: r.path, sha: r.archiveSha256, bytes: r.bytes };
  }

  const withSnapshot = {
    ...baselineState,
    candidates: baselineState.candidates.map(c => (c.id === candidateId
      ? { ...c, frozenPath: frozen.path, frozenSha256: frozen.sha, frozenBytes: frozen.bytes }
      : c)),
  };
  const result = promoteBaselineCandidate(withSnapshot, candidateId);
  if (!result.ok) return { ok: false, reason: result.reason, state: baselineState };
  baselineState = result.state;
  await persistBaselines(); emitBaseline();
  return { ok: true, state: baselineState };
}

async function defaultFreeze(path: string, label: string, expectedSha256: string) {
  try {
    const res = await fetch('/launcher/bench/freeze-baseline', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, /* §2 — the launcher refuses to freeze a candidate that has changed. */
      body: JSON.stringify({ path, label, expectedSha256 }),
    });
    return await res.json() as { ok: boolean; path?: string; archiveSha256?: string; bytes?: number; error?: string };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** §2.3 — the accepted baseline's source, for New Run, when it still exists. */
export function acceptedBaselineSource(): { label: string; source: string; sha256: string } | null {
  const a = baselineState.accepted;
  /* §3 — always the IMMUTABLE snapshot. Never the mutable path it came from. */
  if (!a?.frozenPath) return null;
  return { label: a.candidateLabel, source: a.frozenPath, sha256: a.candidateSha256 };
}

/** Tests only: reset the module-level store. */
export function __resetBaselinesForTests(): void {
  baselineState = { candidates: [] }; baselineLoaded = false; baselineLoading = null;
}
