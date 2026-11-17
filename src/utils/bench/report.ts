// ── bench/report.ts (v6.6.6 §20/§21/§14) — THE PURE REPORT AUTHORITY ────────
//
// Browser-safe by construction. `lanes.ts` runs commands and hashes files, so
// it imports `node:fs`, `node:crypto` and `node:child_process` — which means
// the Test Bench UI cannot import it, and anything re-exporting it drags Node
// built-ins into the Vite bundle. The split is deliberate: the CLI and the UI
// share THIS module, and only the CLI loads the runner.
//
//   run (node)  →  manifest  →  JSON | Markdown | UI     ← one authority
//
import type {
  BenchResult, BenchRun, BenchEvidence, BenchLane, BenchCase,
  QualificationManifest, QualificationClaim, QualificationInputIdentity,
} from './types';
import type { BenchVerdict } from './verdicts';
import type { PlanClaimManifest } from './planClaims';
import type { FrozenPlanReceipt } from './receipts';
import type { RecordedAssertion } from './assertions';
import { gradePlan } from './planGrading';
import { PERMANENT_SUITES, releaseManifest, RELEASE_MANIFESTS } from './suites';
import { SUITE_INTENT } from './planIntent';

/** Numeric dotted-version order: 6.8.10 is newer than 6.8.9, and 6.8.7 is newer than 6.8.6.6. */
export function compareReleaseVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** The release the Bench qualifies by default: the newest manifest by version. v6.8.7.5 Gate 0 (F11): the list is not
 *  kept in order (newest-first, then older blocks appended), so its last entry was 6.7.4, not the newest. */
export const CURRENT_BENCH_RELEASE = RELEASE_MANIFESTS
  .map(m => m.version)
  .reduce((newest, v) => (compareReleaseVersions(v, newest) > 0 ? v : newest));

/** §12 — the lanes, and what each one is FOR. Data only; no execution here. */
export const BENCH_LANES: BenchLane[] = [
  { id: 'core', label: 'Core', description: 'Version, types, production build' },
  { id: 'hub', label: 'Hub Factory', description: 'Intake, execution, audio, CDA' },
  { id: 'interact', label: 'Interact', description: 'Conversation and outcome durability' },
  { id: 'wire', label: 'Provider Wire', description: 'Exact outbound request contracts' },
  { id: 'plan', label: 'Plan Compliance', description: 'Corrective scope and release authority' },
  { id: 'artifact', label: 'Artifact', description: 'Produced-file and lineage contracts' },
  { id: 'ui', label: 'UI Contract', description: 'Mounting, tokens and interaction semantics' },
];

/**
 * §12 — cases are adapters over the deterministic scripts this repo already
 * has. A case that invented its own checking logic would be a second test
 * framework; these run the suites and read their exit codes.
 */
/* v6.6.6.6 Gate B — cases are DERIVED from the permanent suites. There is no
   hand-listed per-version case any more: one case per permanent suite, each
   running `scripts/run-suites.mjs --suite <id>`. Adding a regression to a suite
   folder adds it to the Bench with no edit here. */
export const CORE_CASES: BenchCase[] = [
  { id: 'version', profile: 'core', title: 'package.json and APP_VERSION agree', command: ['node', 'scripts/check-version.mjs'] },
  { id: 'typecheck', profile: 'core', title: 'TypeScript typecheck passes', command: ['npm', 'run', 'typecheck'] },
  { id: 'build', profile: 'core', title: 'Production build succeeds', command: ['npm', 'run', 'build'] },
];
export const BENCH_CASES: BenchCase[] = [
  ...CORE_CASES,
  ...PERMANENT_SUITES.map(s => ({
    id: `suite:${s.id}`, profile: s.lane, title: `${s.label} — ${s.description}`, suiteId: s.id, suiteDir: s.dir, ...(SUITE_INTENT[s.id] ? { intendsClaims: [...SUITE_INTENT[s.id]] } : {}),
    command: ['node', 'scripts/run-suites.mjs', '--suite', s.id],
  })),
];

export function benchCase(id: string): BenchCase | undefined {
  return BENCH_CASES.find(c => c.id === id);
}
/**
 * Cases for the selected lanes. Full Release = the core cases plus exactly the
 * suites the CURRENT release manifest marks release-blocking.
 *
 * ⚠️ v6.6.6.6 — the v6.6.6.3 filter this replaces kept only ids
 * `hub-lifecycle` / `v6663-closure`, which no longer existed, so Full Release
 * silently ran version + typecheck + build and nothing else.
 */
export function casesForLanes(lanes: string[], profile = '', release = CURRENT_BENCH_RELEASE): BenchCase[] {
  const eligible = BENCH_CASES.filter(c => lanes.includes(c.profile));
  if (profile === 'full-release') {
    const m = releaseManifest(release);
    const blocking = new Set((m?.releaseBlocking ?? PERMANENT_SUITES.map(s => s.id)).map(id => `suite:${id}`));
    return BENCH_CASES.filter(c => c.profile === 'core' || blocking.has(c.id));
  }
  return eligible;
}

/**
 * §9 — paths whose contents are QUALIFICATION OUTPUT, not candidate source.
 *
 * A run writes `docs/qualification/runs/<runId>.json`. If those files counted
 * toward the candidate's tree fingerprint, every run would change the identity
 * of the thing it just qualified: run twice on an untouched tree and the second
 * run reports a different candidate. Measured, not assumed — writing one probe
 * file moved the fingerprint and the file count.
 *
 * Excluded here rather than in `scripts/heal/common.mjs`, because the shared
 * manifest authority is used to detect workspace DRIFT and must keep seeing
 * these files; it is only *candidate identity* that must ignore them.
 */
export const QUALIFICATION_OUTPUT_PREFIXES = [
  'docs/qualification/',
  /* Promotion regenerates the Releases projection from the immutable manifest.
     It is qualification output, not a product-source change to re-qualify. */
  'src/data/qualificationSummary.ts',
];

export function isQualificationOutput(rel: string): boolean {
  return QUALIFICATION_OUTPUT_PREFIXES.some(p => rel.startsWith(p));
}

export type BenchInputIdentity = QualificationInputIdentity;

// ── §20 — ONE authority: run → manifest → (JSON | Markdown | UI) ───────────

export interface ManifestOptions {
  version: string;
  inputs: BenchInputIdentity[];
  /**
   * v6.6.6.1 §3.3 — the frozen plan this run is graded against. Without it the
   * run can still record what its lanes did, but it cannot be a RELEASE: the
   * integrity gate refuses a qualification with no plan authority.
   */
  planReceipt?: FrozenPlanReceipt;
  planManifest?: PlanClaimManifest;
  /** The plan Markdown, for the independent parser-completeness recount. */
  planMarkdown?: string;
  /** v6.6.6.8 TB-04 — composed contract documents (each recounted on its own text). */
  planDocuments?: Array<{ name: string; markdown: string; manifest: PlanClaimManifest }>;
  /** Case declarations, for the §4.3 nonexistent-case gates. */
  declaredCases?: Array<{ id: string; intendsClaims?: string[] }>;
  /** Extra owner-smoke / canary lines beyond those the plan claims produce. */
  ownerSmoke?: string[];
  liveCanaries?: string[];
  deferments?: string[];
}

function verdictOf(results: BenchResult[], caseId: string): BenchVerdict {
  return results.find(r => r.caseId === caseId)?.verdict ?? 'UNPROVEN';
}

/** Structural replay does not establish subjective owner visual acceptance. */
export const OWNER_VISUAL_REQUIREMENTS:Readonly<Record<string,string>>={
 'roundtable.overview.projects_visual_sibling':'Roundtable Overview owner visual sibling parity',
 'hub.ui.prerun_progressive_disclosure':'Hub owner pre-run hierarchy visual acceptance',
 'conversation.presentation.provider_surface_parity':'Conversation owner visual/API smoke',
 'accounts.provider_chassis.visual_parity':'Account owner visual parity',
 'ledger.leaderboard.controls_compact':'Leaderboard owner control density',
 'ledger.leaderboard.table_readable':'Leaderboard owner readability',
 'ledger.spend.chart_identified':'Ledger Spend owner visual acceptance',
 'squad.capabilities.true_subspace':'Capabilities owner visual acceptance',
 'alibaba.catalog.production_to_discovery':'Alibaba catalog owner visual acceptance',
};
export function qualificationClaimLabel(id:string,verdict:BenchVerdict|'DEFERRED'):string {
 return OWNER_VISUAL_REQUIREMENTS[id]&&verdict==='PROVEN'?'PASS (deterministic) · PENDING (owner visual)':verdict;
}

export function manifestFromRun(run: BenchRun, opts: ManifestOptions): QualificationManifest {
  const claims: QualificationClaim[] = run.results.map(r => {
    const c = benchCase(r.caseId);
    const evidence: BenchEvidence[] = [
      ...r.evidence,
      ...(typeof r.exitCode === 'number' ? [{ kind: 'command' as const, ref: r.caseId, detail: `exit ${r.exitCode}` }] : []),
    ];
    /* §6 (recovery) — a failing case carries its output forward. */
    const failed = r.verdict !== 'PROVEN' && r.verdict !== 'SUPPORTED';
    return {
      id: r.caseId, title: c?.title ?? r.caseId, verdict: r.verdict, evidence,
      ...(failed && r.stdout ? { stdoutTail: r.stdout.slice(-4000) } : {}),
      ...(failed && r.stderr ? { stderrTail: r.stderr.slice(-2000) } : {}),
    };
  });
  const passed = run.results.filter(r => r.verdict === 'PROVEN').length;
  const failed = run.results.filter(r => r.verdict === 'CONTRADICTED').length;
  const blocked = run.results.filter(r => r.verdict === 'BLOCKED');
  const typecheck = verdictOf(run.results, 'typecheck');
  const build = verdictOf(run.results, 'build');
  const grade = (v: BenchVerdict): 'pass' | 'fail' | 'blocked' =>
    v === 'PROVEN' ? 'pass' : v === 'BLOCKED' ? 'blocked' : 'fail';

  /* An absent comparison input blocks the FULL RELEASE verdict — a run that
     could not see its baseline has not compared a candidate to anything.
     It must NOT erase what the lanes actually proved, though: the lane results
     above are real evidence about this candidate, gathered by real commands,
     and discarding them because a delta was impossible would throw away the
     work and force a re-run. So the claims stand, and the blocker is recorded
     alongside them. `evaluateReleaseGate` is what refuses; the evidence keeps. */
  const missing = opts.inputs.filter(i => !i.present && i.role !== 'build-plan').map(i => `${i.role} input missing: ${i.source || '(none)'}`);

  /* ── §4.2/§4.3 — PLAN-DRIVEN GRADING ───────────────────────────────────
     Claims come from the frozen plan; evidence comes from assertions that
     actually executed. There is no hand-maintained list in this path, so there
     is nothing for an engineer to forget to enumerate. */
  const assertions: RecordedAssertion[] = run.results.flatMap(r =>
    (r.assertions ?? []).map(a => ({ ...a, caseId: a.caseId ?? r.caseId })));
  const planInput = opts.inputs.find(i => i.role === 'build-plan');

  const planGrade = opts.planReceipt && opts.planManifest
    ? gradePlan({
      planReceipt: opts.planReceipt,
      manifest: opts.planManifest,
      planMarkdown: opts.planMarkdown,
      planDocuments: opts.planDocuments,
      assertions,
      ranCaseIds: run.results.map(r => r.caseId),
      declaredCases: opts.declaredCases ?? BENCH_CASES.map(c => ({ id: c.id, intendsClaims: c.intendsClaims })),
      retainedCaseIds: BENCH_CASES.map(c => c.id),
      inputs: opts.inputs,
    })
    : null;

  /* §4.3 — malformed evidence packets are an integrity failure, not noise. */
  const evidenceProblems = run.results.flatMap(r =>
    (r.evidenceProblems ?? []).map(p => `${r.caseId}: ${p}`));

  const planCoverage = planGrade
    ? { ...planGrade.coverage, integrity: [...planGrade.coverage.integrity, ...evidenceProblems] }
    : {
      authority: { label: planInput?.label ?? '(none)', sha256: planInput?.sha256 ?? '', claimManifestSha256: '', parserVersion: '', release: '' },
      accounted: 0, deferred: 0, total: 0,
      unaccounted: [],
      claims: [],
      integrity: [
        'No frozen build plan receipt was supplied to this run, so no release claim could be graded.',
        ...evidenceProblems,
      ],
    };

  const qualificationLevel: 'checkpoint' | 'release' =
    planGrade && planGrade.level === 'release' && !evidenceProblems.length ? 'release' : 'checkpoint';

  return {
    runId: run.id,
    runAddressed: true,
    version: opts.version,
    baseline: opts.inputs.find(i => i.role === 'baseline')?.label ?? run.input.baselineVersion,
    candidate: opts.inputs.find(i => i.role === 'candidate')?.label ?? run.input.candidateVersion,
    buildPlan: opts.inputs.find(i => i.role === 'build-plan')?.label ?? (run.input.buildPlan ?? ''),
    generatedAt: new Date(run.finishedAt ?? Date.now()).toISOString(),
    profile: run.input.profile,
    qualificationLevel,
    inputs: opts.inputs,
    planCoverage,
    claims,
    tests: { name: run.input.profile, passed, failed },
    typecheck: run.results.some(r => r.caseId === 'typecheck') ? grade(typecheck) : undefined,
    productionBuild: run.results.some(r => r.caseId === 'build') ? grade(build) : undefined,
    deferments: [...(planGrade?.deferments ?? []), ...(opts.deferments ?? [])],
    ownerSmoke: [...(planGrade?.ownerSmoke ?? []), ...(opts.ownerSmoke ?? []), ...Object.entries(OWNER_VISUAL_REQUIREMENTS).filter(([id])=>planCoverage.claims.some(c=>c.id===id)).map(([,label])=>`${label}: PENDING. Deterministic structural/behavioral evidence does not establish visual acceptance.`)],
    liveCanaries: [...(planGrade?.liveCanaries ?? []), ...(opts.liveCanaries ?? [])],
    blockers: [...missing, ...blocked.map(b => `${b.caseId}: ${b.blocker ?? 'blocked'}`)],
  };
}

// ── §21 — the release gate ─────────────────────────────────────────────────

export interface GateResult {
  /** Whether this candidate may be promoted to `current`. */
  ok: boolean;
  /** `checkpoint` when lanes passed but required plan scope is missing. */
  level?: 'checkpoint' | 'release';
  /** True when lanes ran and produced evidence, even if the gate refused. */
  evidenceCollected?: boolean;
  /** Lane verdicts survive a blocked gate; this says what they proved. */
  laneSummary?: { proven: number; contradicted: number; unproven: number; blocked: number };
  /** Why packaging as `current` is refused. Sentences, not codes. */
  reasons: string[];
  /** Visible but non-blocking, per §21. */
  visible: string[];
}

/**
 * §21 — a release cannot be `current` unless the required gates pass.
 *
 * `OWNER_SMOKE` and `LIVE_CANARY` do NOT block packaging; they are surfaced so
 * nobody mistakes "the machine is satisfied" for "a person has looked at it".
 */
export function evaluateReleaseGate(
  m: QualificationManifest,
  opts: { requireBuild?: boolean } = {},
): GateResult {
  const reasons: string[] = [];
  if (m.typecheck !== 'pass') reasons.push(`Typecheck is ${m.typecheck ?? 'not run'}; it must pass.`);
  if (opts.requireBuild !== false && m.productionBuild !== 'pass') {
    reasons.push(`Production build is ${m.productionBuild ?? 'not run'}; it must pass.`);
  }
  if (!m.candidate) reasons.push('The candidate has no identity.');
  if (!m.runId || !m.runAddressed) reasons.push('The manifest is not tied to an immutable run.');
  if (!m.inputs?.find(i => i.role === 'candidate' && i.present && i.sha256)) reasons.push('Candidate identity is incomplete.');
  if (!m.planCoverage?.authority?.sha256) reasons.push('Build-plan authority is missing or unhashed.');
  if (!m.planCoverage?.authority?.claimManifestSha256) reasons.push('The parsed claim manifest has no identity, so the graded claims cannot be tied to the plan.');
  /* §4.3 — an integrity failure is a defect in the MEASUREMENT, which no lane
     could ever detect. Every entry blocks RELEASE. */
  for (const i of m.planCoverage?.integrity ?? []) reasons.push(`Integrity: ${i}`);
  const contradicted = m.claims.filter(c => c.verdict === 'CONTRADICTED');
  for (const c of contradicted) reasons.push(`Contradicted: ${c.title}.`);
  for (const b of m.blockers) reasons.push(`Blocked: ${b}`);
  /* §21 — required plan scope that does not exist keeps Full Release blocked.
     Lanes prove what they cover; they cannot prove the absence of scope, which
     is how a run with ten green lanes was promoted while three checkpoints of
     the plan were unbuilt. */
  for (const u of m.planCoverage?.unaccounted ?? []) {
    reasons.push(`Unimplemented required claim: ${u}`);
  }
  if (m.claims.some(c => c.verdict === 'UNPROVEN')) reasons.push('One or more executed claims remain UNPROVEN.');

  const visible = [
    ...m.claims.filter(c => c.verdict === 'OWNER_SMOKE').map(c => `Owner smoke: ${c.title}`),
    ...m.ownerSmoke.map(s => `Owner smoke: ${s}`),
    ...m.liveCanaries.map(s => `Live canary: ${s}`),
    ...m.claims.filter(c => c.verdict === 'UNPROVEN').map(c => `Unproven: ${c.title}`),
  ];
  /* Reported separately from `ok` so a caller can say "the gate is blocked AND
     these nine lanes passed", which is the truthful reading of a run whose
     baseline was missing. */
  const laneSummary = {
    proven: m.claims.filter(c => c.verdict === 'PROVEN').length,
    contradicted: m.claims.filter(c => c.verdict === 'CONTRADICTED').length,
    unproven: m.claims.filter(c => c.verdict === 'UNPROVEN').length,
    blocked: m.claims.filter(c => c.verdict === 'BLOCKED').length,
  };
  return {
    ok: reasons.length === 0, reasons, visible,
    level: reasons.length === 0 ? 'release' : 'checkpoint',
    evidenceCollected: m.claims.length > 0,
    laneSummary,
  };
}

// ── §14 — regression delta against a previous manifest ─────────────────────

/**
 * §14 — a delta must distinguish WHO BROKE IT.
 *
 * "3 contradicted" is useless on its own: a candidate inheriting a defect from
 * its baseline and a candidate introducing one are the same number and
 * completely different facts. Four categories, because the first Full Release
 * run of v6.6.6 surfaced exactly this — three suites red, all of them red in
 * the baseline too, and the summary could not say so.
 */
export interface QualificationDelta {
  /** Proven here, and not present in the baseline at all. */
  newlyProven: string[];
  /** Was red in the baseline and is green now — a defect this release fixed. */
  resolvedBaselineDefects: string[];
  /** Red in the baseline and still red here. Not caused by this candidate. */
  inheritedDefects: string[];
  /** Green in the baseline and red here. THIS candidate broke it. */
  trueRegressions: string[];
  /** Red in the baseline and recorded as such, for historical honesty. */
  baselineKnownFailures: string[];
  /** Any other verdict improvement, e.g. UNPROVEN → PROVEN. */
  promoted: string[];
  /** Kept for callers that only need the old field name. */
  regressions: string[];
}

const isRed = (v: BenchVerdict | undefined) => v === 'CONTRADICTED' || v === 'BLOCKED';

export function compareManifests(previous: QualificationManifest | null, current: QualificationManifest): QualificationDelta {
  const empty: QualificationDelta = {
    newlyProven: [], resolvedBaselineDefects: [], inheritedDefects: [],
    trueRegressions: [], baselineKnownFailures: [], promoted: [], regressions: [],
  };
  if (!previous) {
    return { ...empty, newlyProven: current.claims.filter(c => c.verdict === 'PROVEN').map(c => c.id) };
  }
  const before = new Map(previous.claims.map(c => [c.id, c.verdict]));
  const d: QualificationDelta = { ...empty };
  d.baselineKnownFailures = previous.claims.filter(c => isRed(c.verdict)).map(c => c.id);

  for (const c of current.claims) {
    const was = before.get(c.id);
    if (c.verdict === 'PROVEN' && was === undefined) d.newlyProven.push(c.id);
    else if (c.verdict === 'PROVEN' && isRed(was)) d.resolvedBaselineDefects.push(`${was} → PROVEN: ${c.id}`);
    else if (c.verdict === 'PROVEN' && was !== 'PROVEN') d.promoted.push(`${was ?? 'NEW'} → PROVEN: ${c.id}`);
    else if (isRed(c.verdict) && isRed(was)) d.inheritedDefects.push(`${c.verdict} in both: ${c.id}`);
    else if (isRed(c.verdict) && was === 'PROVEN') d.trueRegressions.push(`PROVEN → ${c.verdict}: ${c.id}`);
    /* Red here and ABSENT from the baseline. Not inherited — there was nothing
       to inherit — so it is this candidate's, and it must not fall through
       into no category at all, which is how a new failure would go unreported. */
    else if (isRed(c.verdict) && was === undefined) d.trueRegressions.push(`NEW → ${c.verdict}: ${c.id}`);
  }
  /* Legacy field: only TRUE regressions belong here. An inherited defect is
     not something this candidate did, and counting it as a regression is what
     made the first run's summary misleading. */
  d.regressions = d.trueRegressions;
  return d;
}

// ── §20 — Markdown RENDERED from the manifest, never hand-maintained ───────

export function renderQualificationMarkdown(m: QualificationManifest, opts: { inputs?: BenchInputIdentity[]; delta?: QualificationDelta } = {}): string {
  const count = (v: BenchVerdict) => m.claims.filter(c => c.verdict === v).length;
  const gate = evaluateReleaseGate(m);
  const lines: string[] = [];
  lines.push(`# Qualification — ${m.candidate}`, '');
  lines.push(`**Generated ${m.generatedAt} from a Test Bench run. Not hand-authored.**`, '');
  lines.push(`\`${count('PROVEN')} Proven · ${count('CONTRADICTED')} Contradicted · ${count('UNPROVEN')} Unproven · ${m.ownerSmoke.length} Owner Smoke · ${m.liveCanaries.length} Live Canary\``, '');
  if (opts.delta) {
    const d = opts.delta;
    lines.push(`+${d.newlyProven.length} newly proven · ${d.trueRegressions.length} true regressions · ${d.resolvedBaselineDefects.length} baseline defects resolved · ${d.inheritedDefects.length} inherited`, '');
    if (d.trueRegressions.length) {
      lines.push('**Regressions introduced by this candidate:**', ...d.trueRegressions.map(r => `- ${r}`), '');
    }
    if (d.inheritedDefects.length) {
      lines.push('**Inherited from the baseline — red before this candidate:**', ...d.inheritedDefects.map(r => `- ${r}`), '');
    }
    if (d.resolvedBaselineDefects.length) {
      lines.push('**Baseline defects this candidate fixed:**', ...d.resolvedBaselineDefects.map(r => `- ${r}`), '');
    }
    if (d.baselineKnownFailures.length) {
      lines.push(`_Baseline historically red: ${d.baselineKnownFailures.join(', ')}. Recorded, not repaired retroactively._`, '');
    }
  }
  lines.push('## Inputs', '');
  lines.push('| Role | Identity | Size | SHA-256 |', '|---|---|---|---|');
  for (const i of opts.inputs ?? m.inputs ?? []) {
    const size = i.isDirectory ? 'working tree' : `${i.bytes} B`;
    lines.push(`| ${i.role} | ${i.present ? i.label : `${i.label} — **absent**`} | ${size} | \`${i.sha256.slice(0, 16) || '—'}\` |`);
  }
  lines.push('', '## Claims and evidence', '');
  lines.push('| Claim | Verdict | Strongest evidence |', '|---|---|---|');
  for (const c of m.claims) {
    const strongest = c.evidence[0];
    lines.push(`| ${c.title} | \`${c.verdict}\` | ${strongest ? `${strongest.kind}: \`${strongest.ref}\`${strongest.detail ? ` (${strongest.detail})` : ''}` : '—'} |`);
  }
  /* §22 — the SAME manifest drives Test Bench, this Markdown, and Releases.
     Plan claims are rendered from `planCoverage.claims`, which was graded from
     the frozen plan and the executed assertions, so no surface can compute a
     different number from a different list. */
  if (m.planCoverage?.claims?.length) {
    lines.push('', '## Release claims (frozen build plan)', '', 'Verdicts below describe deterministic implementation evidence. Owner visual acceptance remains PENDING until separately recorded by the owner.', '');
    lines.push(`Authority: \`${m.planCoverage.authority.label}\` · plan SHA \`${m.planCoverage.authority.sha256.slice(0, 16)}\` · claim manifest \`${(m.planCoverage.authority.claimManifestSha256 ?? '').slice(0, 16)}\` · parser \`${m.planCoverage.authority.parserVersion ?? '(pre-v6.6.6.1)'}\``, '');
    lines.push('| Claim | Required | Verdict | Evidence required | Evidence emitted |', '|---|---|---|---|---|');
    for (const c of m.planCoverage.claims) {
      lines.push(`| \`${c.id}\` | ${c.required ? 'yes' : 'no'} | \`${qualificationClaimLabel(c.id,c.verdict)}\` | ${(c.requiredEvidence ?? []).join(', ') || '—'} | ${(c.emittedEvidence ?? []).join(', ') || '—'} |`);
    }
    const unsettled = m.planCoverage.claims.filter(c => c.reasons?.length);
    if (unsettled.length) {
      lines.push('', '**Why claims are not settled:**', '');
      for (const c of unsettled) for (const r of c.reasons) lines.push(`- \`${c.id}\` — ${r}`);
    }
    if (m.planCoverage.integrity?.length) {
      lines.push('', '**Grader integrity failures — these block RELEASE:**', '');
      for (const i of m.planCoverage.integrity) lines.push(`- ${i}`);
    }
  }
  lines.push('', '## Gates', '');
  lines.push(`- Typecheck: \`${m.typecheck ?? 'not run'}\``);
  lines.push(`- Production build: \`${m.productionBuild ?? 'not run'}\``);
  lines.push(`- Qualification level: **${gate.level === 'release' ? 'RELEASE' : 'CHECKPOINT'}**`);
  lines.push(`- Release gate: **${gate.ok ? 'PASS' : 'FAIL'}**`);
  lines.push(`- Plan coverage: **${m.planCoverage.accounted}/${m.planCoverage.total} accounted · ${m.planCoverage.deferred} deferred**`);
  for (const r of gate.reasons) lines.push(`  - ${r}`);
  if (!gate.ok && gate.evidenceCollected) {
    /* A blocked gate is not an absence of evidence. Say what the lanes proved
       so a re-run is a choice rather than an obligation. */
    lines.push(`- Lanes still ran: ${gate.laneSummary?.proven ?? 0} proven, ${gate.laneSummary?.contradicted ?? 0} contradicted, ${gate.laneSummary?.unproven ?? 0} unproven.`);
  }
  if (m.deferments.length) {
    lines.push('', '## Explicit deferments', '');
    for (const d of m.deferments) lines.push(`- ${d}`);
  }
  if (gate.visible.length) {
    lines.push('', '## Needs a person', '');
    for (const v of gate.visible) lines.push(`- ${v}`);
  }
  lines.push('', '_Machine verdicts only. Owner smoke results are added separately and remain distinguishable._', '');
  return lines.join('\n');
}


// ── §22 — ONE SUMMARY, DERIVED FROM THE MANIFEST, EVERYWHERE ───────────────
//
// Test Bench, Releases, the generated Markdown, and the promotion step used to
// each count verdicts on their own: `bench-run.mjs` had an inline `counts()`,
// `render-qualification.mjs` had another, `Releases.tsx` read a serialized
// object produced by one of them, and `manifest.ts` had `qualificationCounts`.
// Four counters is four ways to disagree. This is the one that remains.
export interface QualificationSummary {
  version: string;
  runId: string;
  gate: 'PASS' | 'FAIL';
  level: 'checkpoint' | 'release';
  proven: number;
  supported: number;
  contradicted: number;
  unproven: number;
  /** Plan claims queued for a person / a live call — from the graded plan. */
  ownerSmoke: number;
  liveCanary: number;
  /** Plan-authorised deferments — from the graded plan. */
  deferred: number;
  /** Plan coverage: accounted / total required-or-not claims in the frozen plan. */
  planAccounted: number;
  planTotal: number;
  planUnaccounted: number;
  claimCount: number;
  typecheck?: 'pass' | 'fail' | 'blocked';
  productionBuild?: 'pass' | 'fail' | 'blocked';
  package?: 'source-candidate' | 'current' | 'blocked';
  buildPlanSha256: string;
  claimManifestSha256: string;
  /** Deep link to the immutable run record. */
  href: string;
}

export function qualificationSummaryFrom(m: QualificationManifest): QualificationSummary {
  const gate = evaluateReleaseGate(m);
  const v = (x: BenchVerdict) => m.claims.filter(c => c.verdict === x).length;
  const pc = m.planCoverage;
  return {
    version: `v${m.version}`,
    runId: m.runId,
    gate: gate.ok ? 'PASS' : 'FAIL',
    level: m.qualificationLevel,
    proven: v('PROVEN'), supported: v('SUPPORTED'), contradicted: v('CONTRADICTED'), unproven: v('UNPROVEN'),
    /* These three come from the GRADED PLAN, never re-derived from lane lists,
       so a deferment or an owner-smoke queue has exactly one count. */
    ownerSmoke: (pc?.claims ?? []).filter(c => c.verdict === 'OWNER_SMOKE').length,
    liveCanary: (pc?.claims ?? []).filter(c => c.verdict === 'LIVE_CANARY').length,
    deferred: pc?.deferred ?? 0,
    planAccounted: pc?.accounted ?? 0, planTotal: pc?.total ?? 0, planUnaccounted: pc?.unaccounted?.length ?? 0,
    claimCount: pc?.claims?.length ?? 0,
    typecheck: m.typecheck, productionBuild: m.productionBuild, package: m.package,
    /* Historical (v6.6.6) manifests predate the claim-manifest identity; a
       missing field renders as empty rather than throwing the Releases page. */
    buildPlanSha256: pc?.authority?.sha256 ?? '', claimManifestSha256: pc?.authority?.claimManifestSha256 ?? '',
    href: `docs/qualification/runs/${m.runId}.md`,
  };
}
