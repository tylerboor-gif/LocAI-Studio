// ── tests/v6661-grader.ts (v6.6.6.1 §3/§4) — CAN THE GRADER BE FOOLED? ──────
//
// Every test here is an attempt to get a green RELEASE out of a run that does
// not deserve one. If any of them succeeds, the grader is lying and the release
// that trusts it is worthless.
//
// $0. No provider, no network, no browser.

import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  parseBuildPlanClaims, parseClaimAppendix, locateClaimAppendix,
  verifyParserCompleteness, PlanClaimParseError, PLAN_CLAIM_PARSER_VERSION,
} from '../src/utils/bench/planClaims';
import { freezePlanReceipt, createBuildInputReceipt, buildInputDrift, planStaleness, sha256Hex, canonicalClaimText } from '../src/utils/bench/receipts';
import { decodeAssertions, evidenceKindsFor } from '../src/utils/bench/assertions';
import { gradePlan } from '../src/utils/bench/planGrading';
import { manifestFromRun, evaluateReleaseGate } from '../src/utils/bench/report';
import type { BenchRun, QualificationInputIdentity } from '../src/utils/bench/types';
import type { RecordedAssertion } from '../src/utils/bench/assertions';
import { proves, evidenceFailureCount } from './support/evidence';

const tests: Array<[string, () => void | Promise<void>]> = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const PLAN_PATH = 'docs/LocAI_v6_6_6_1_BOOTSTRAP_CLOSURE_BUILD_PLAN.md';
const planMarkdown = readFileSync(PLAN_PATH, 'utf8');

const throws = (fn: () => unknown, match: RegExp) => {
  try { fn(); } catch (error) {
    assert.ok(error instanceof PlanClaimParseError, `expected a PlanClaimParseError, got ${error}`);
    assert.match((error as Error).message, match);
    return;
  }
  assert.fail('expected the parser to refuse, but it accepted the input');
};

const appendix = (body: string) => `# Plan\n\n\`\`\`yaml\n${body}\n\`\`\`\n`;
const MINIMAL = 'release: "6.6.6.1"\nschema: "locai-build-claims-v1"\n\nclaims:\n  - id: a.b\n    required: true\n    evidence: [production-behavior]';

// ── §3.2 — the parser ──────────────────────────────────────────────────────

test('§3.2 the real frozen plan parses, and every claim is accounted for twice over', () => {
  const m = parseBuildPlanClaims(planMarkdown);
  assert.equal(m.release, '6.6.6.1');
  assert.equal(m.schema, 'locai-build-claims-v1');
  assert.equal(m.parserVersion, PLAN_CLAIM_PARSER_VERSION);
  assert.ok(m.claims.length >= 30, `expected the v6.6.6.1 appendix, found ${m.claims.length} claims`);
  assert.deepEqual(verifyParserCompleteness(planMarkdown, m), []);
  /* The two owner amendments must be in the parsed authority, or the grader is
     grading the plan we did not mean. */
  const guard = m.claims.find(c => c.id === 'openai.gpt_audio_responses_guard')!;
  assert.deepEqual(guard.evidence, ['production-callsite', 'production-behavior'], '§A1 amendment missing');
  const codec = m.claims.find(c => c.id === 'audio.browser_codec_decode')!;
  assert.equal(codec.resolution, 'OWNER_SMOKE', '§A2 amendment missing');
  assert.equal(codec.required, true);
});

test('§3.2 the parser is deterministic — same bytes, same claim manifest hash', async () => {
  const a = parseBuildPlanClaims(planMarkdown);
  const b = parseBuildPlanClaims(planMarkdown);
  assert.equal(await sha256Hex(canonicalClaimText(a)), await sha256Hex(canonicalClaimText(b)));
});

test('§A6 unsupported syntax is REFUSED, not half-understood', () => {
  throws(() => parseBuildPlanClaims(appendix('release: "1"\nschema: "locai-build-claims-v1"\nclaims:\n  - id: a.b\n    anchors: &x')), /unsupported claim key `anchors`/);
  throws(() => parseBuildPlanClaims(appendix('release: "1"\nvendor: "x"')), /unsupported top-level key `vendor`/);
  throws(() => parseBuildPlanClaims(appendix('release: "1"\nschema: "locai-build-claims-v1"\nclaims:\n\t- id: a.b')), /tabs are not permitted/);
  throws(() => parseBuildPlanClaims(appendix('release: "1"\nschema: "locai-build-claims-v1"\nclaims:\n  - id: a.b\n    required: yes')), /must be exactly true or false/);
  throws(() => parseBuildPlanClaims(appendix('release: "1"\nschema: "locai-build-claims-v1"\nclaims:\n  - id: a.b\n    required: true\n    evidence: production-behavior')), /must be a flow sequence/);
  throws(() => parseBuildPlanClaims(appendix('release: "1"\nschema: "wrong-schema"\nclaims:\n  - id: a.b\n    required: true\n    evidence: [artifact]')), /unsupported appendix schema/);
});

test('§3.2 an unknown evidence kind is refused, because it could never be emitted', () => {
  throws(
    () => parseBuildPlanClaims(appendix('release: "1"\nschema: "locai-build-claims-v1"\nclaims:\n  - id: a.b\n    required: true\n    evidence: [vibes]')),
    /`vibes` is not a known evidence kind/,
  );
});

test('§3.2 a required claim with no evidence, resolution or deferment is refused', () => {
  throws(
    () => parseBuildPlanClaims(appendix('release: "1"\nschema: "locai-build-claims-v1"\nclaims:\n  - id: a.b\n    required: true')),
    /names no evidence kind, no resolution and no deferment/,
  );
});

test('§3.2 duplicate claim ids are refused — two rows, one id, one silent loser', () => {
  throws(
    () => parseBuildPlanClaims(appendix('release: "1"\nschema: "locai-build-claims-v1"\nclaims:\n  - id: a.b\n    required: true\n    evidence: [artifact]\n  - id: a.b\n    required: false\n    evidence: [artifact]')),
    /duplicate claim id/,
  );
});

test('§3.2 exactly one appendix fence, so there is no question which one was read', () => {
  throws(() => locateClaimAppendix(`${appendix(MINIMAL)}\n${appendix(MINIMAL)}`), /Exactly one machine-readable claim appendix/);
  throws(() => locateClaimAppendix('# Plan\n\nno appendix here\n'), /no yaml-fenced claim appendix/);
});

test('§4.3 a parser that drops a claim is caught by an INDEPENDENT recount', () => {
  const body = 'release: "1"\nschema: "locai-build-claims-v1"\nclaims:\n  - id: a.b\n    required: true\n    evidence: [artifact]\n  - id: c.d\n    required: true\n    evidence: [artifact]';
  const md = appendix(body);
  const full = parseClaimAppendix(body);
  assert.deepEqual(verifyParserCompleteness(md, full), []);
  /* Simulate the bug this gate exists for: the parser returns fewer claims than
     the plan contains. Counting `- id:` lines is a different method reaching a
     different answer, and the disagreement stops the release. */
  const dropped = { ...full, claims: full.claims.slice(0, 1) };
  const problems = verifyParserCompleteness(md, dropped);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /2 `- id:` lines but the parser produced 1/);
  assert.match(problems[1], /`c.d` appears in the plan but was not parsed/);
});

// ── §3.3/§3.4 — receipts ───────────────────────────────────────────────────

const freshReceipt = async () => freezePlanReceipt({
  path: PLAN_PATH,
  markdownBytes: Buffer.byteLength(planMarkdown),
  markdownSha256: await sha256Hex(planMarkdown),
  manifest: parseBuildPlanClaims(planMarkdown),
  now: 1,
});

test('§3.3 a changed plan after planning is "Plan stale — replan required"', async () => {
  const receipt = await freshReceipt();
  assert.deepEqual(planStaleness(receipt, { sha256: receipt.sha256 }), { stale: false });
  const stale = planStaleness(receipt, { sha256: 'f'.repeat(64) });
  assert.equal(stale.stale, true);
  assert.match((stale as { reason: string }).reason, /Plan stale — replan required/);
  const gone = planStaleness(receipt, null);
  assert.equal(gone.stale, true);
});

test('§3.3 changing one claim changes the claim-manifest hash', async () => {
  const receipt = await freshReceipt();
  const manifest = parseBuildPlanClaims(planMarkdown);
  const tampered = {
    ...manifest,
    claims: manifest.claims.map(c => (c.id === 'planner.structured_output' ? { ...c, required: false } : c)),
  };
  const other = await sha256Hex(canonicalClaimText(tampered));
  assert.notEqual(other, receipt.claimManifestSha256, 'downgrading a required claim must change the manifest identity');
});

test('§3.4 source or plan changing after approval stops execution', async () => {
  const receipt = await createBuildInputReceipt({
    sourceFingerprint: 'aaaa1111',
    sourceLabel: 'LocAI-studio (v6.6.6)',
    startingVersion: '6.6.6',
    planReceipt: await freshReceipt(),
    now: 2,
  });
  assert.deepEqual(buildInputDrift(receipt, {
    sourceFingerprint: 'aaaa1111',
    buildPlanSha256: receipt.buildPlanSha256,
    claimManifestSha256: receipt.claimManifestSha256,
  }), []);
  const moved = buildInputDrift(receipt, { sourceFingerprint: 'bbbb2222', buildPlanSha256: receipt.buildPlanSha256 });
  assert.equal(moved.length, 1);
  assert.match(moved[0], /source changed after approval/);
  const replanned = buildInputDrift(receipt, { sourceFingerprint: 'aaaa1111', buildPlanSha256: 'c'.repeat(64) });
  assert.match(replanned[0], /Plan stale — replan required/);
  const unidentifiable = buildInputDrift(receipt, {});
  assert.equal(unidentifiable.length, 2);
});

// ── §4.2 — evidence comes from assertions ──────────────────────────────────

test('§4.2 only PASSED assertions establish evidence', () => {
  const a: RecordedAssertion[] = [
    { id: 'x.mount', claimId: 'audio.source_ui', passed: true, evidenceKind: 'production-mount' },
    { id: 'x.behavior', claimId: 'audio.source_ui', passed: false, evidenceKind: 'production-behavior' },
    { id: 'x.silent', claimId: 'audio.source_ui', passed: true },
  ];
  assert.deepEqual(evidenceKindsFor(a, 'audio.source_ui'), ['production-mount']);
});

test('§4.2 a malformed evidence packet is reported, never silently dropped', () => {
  const { assertions, problems } = decodeAssertions([
    JSON.stringify({ id: 'ok', passed: true, evidenceKind: 'artifact' }),
    '{not json',
    JSON.stringify({ id: 'no-verdict' }),
    JSON.stringify({ id: 'bad-kind', passed: true, evidenceKind: 'production-vibes' }),
  ].join('\n'));
  assert.equal(assertions.length, 1);
  assert.equal(problems.length, 3);
  assert.match(problems[0], /not valid JSON/);
  assert.match(problems[1], /did not record whether it passed/);
  assert.match(problems[2], /unknown evidence kind/);
});

// ── §4.3/§4.4 — the integrity gates ────────────────────────────────────────

const PLAN_SHA = 'e'.repeat(64);
const smallPlanMd = appendix([
  'release: "6.6.6.1"',
  'schema: "locai-build-claims-v1"',
  '',
  'claims:',
  '  - id: alpha.production',
  '    required: true',
  '    evidence: [production-mount, production-behavior]',
  '',
  '  - id: beta.smoke',
  '    required: true',
  '    resolution: OWNER_SMOKE',
  '    evidence: [production-mount]',
  '',
  '  - id: gamma.optional',
  '    required: false',
  '    resolution: LIVE_CANARY',
].join('\n'));

const smallPlan = () => parseBuildPlanClaims(smallPlanMd);
const smallReceipt = async () => freezePlanReceipt({
  path: 'plan.md', markdownBytes: smallPlanMd.length, markdownSha256: PLAN_SHA, manifest: smallPlan(), now: 3,
});

const inputs = (over: Partial<Record<'candidate' | 'plan', Partial<QualificationInputIdentity>>> = {}): QualificationInputIdentity[] => ([
  { role: 'baseline', label: 'v6.6.6.zip', bytes: 1, sha256: 'b'.repeat(64), source: 'baseline.zip', present: true },
  { role: 'candidate', label: 'v6.6.6.1 tree', bytes: 0, sha256: 'c'.repeat(64), source: '.', present: true, ...over.candidate },
  { role: 'build-plan', label: 'plan.md', bytes: 3, sha256: PLAN_SHA, source: 'plan.md', present: true, ...over.plan },
]);

const fullyProven: RecordedAssertion[] = [
  { id: 'alpha.mount', claimId: 'alpha.production', passed: true, evidenceKind: 'production-mount', sourceRef: 'X.tsx:1', caseId: 'alpha' },
  { id: 'alpha.behavior', claimId: 'alpha.production', passed: true, evidenceKind: 'production-behavior', sourceRef: 'x.ts:2', caseId: 'alpha' },
  { id: 'beta.mount', claimId: 'beta.smoke', passed: true, evidenceKind: 'production-mount', sourceRef: 'Y.tsx:3', caseId: 'beta' },
];

const grade = async (assertions: RecordedAssertion[], over: Parameters<typeof gradePlan>[0] | null = null) => gradePlan({
  planReceipt: await smallReceipt(),
  manifest: smallPlan(),
  planMarkdown: smallPlanMd,
  assertions,
  ranCaseIds: ['alpha', 'beta'],
  declaredCases: [{ id: 'alpha', intendsClaims: ['alpha.production'] }, { id: 'beta', intendsClaims: ['beta.smoke'] }],
  inputs: inputs(),
  ...(over ?? {}),
});

test('§4.4 a clean run reaches RELEASE and queues only what a person owns', async () => {
  const g = await grade(fullyProven);
  assert.deepEqual(g.coverage.integrity, []);
  assert.deepEqual(g.coverage.unaccounted, []);
  assert.equal(g.level, 'release');
  assert.deepEqual(g.ownerSmoke, ['beta.smoke']);
  assert.deepEqual(g.liveCanaries, ['gamma.optional']);
  assert.equal(g.coverage.claims.find(c => c.id === 'alpha.production')!.verdict, 'PROVEN');
});

test('§4.2 a case that exits 0 but emitted no assertion proves NOTHING', async () => {
  const g = await grade([]);
  assert.equal(g.level, 'checkpoint');
  const alpha = g.coverage.claims.find(c => c.id === 'alpha.production')!;
  assert.equal(alpha.verdict, 'UNPROVEN');
  assert.match(alpha.reasons.join(' '), /no passed assertion emitted them/);
  assert.match(alpha.reasons.join(' '), /nothing attempted to prove it/);
});

test('§4.3 an expected evidence kind that was not emitted keeps the claim UNPROVEN', async () => {
  const g = await grade(fullyProven.filter(a => a.id !== 'alpha.behavior'));
  const alpha = g.coverage.claims.find(c => c.id === 'alpha.production')!;
  assert.equal(alpha.verdict, 'UNPROVEN');
  assert.deepEqual(alpha.emittedEvidence, ['production-mount']);
  assert.match(alpha.reasons[0], /requires production-behavior/);
  assert.equal(g.level, 'checkpoint');
});

test('§4.4 OWNER_SMOKE does not excuse the deterministic evidence the same row demands', async () => {
  /* beta.smoke is `resolution: OWNER_SMOKE` AND `evidence: [production-mount]`.
     The owner judges how it LOOKS; the machine still proves it EXISTS. */
  const g = await grade(fullyProven.filter(a => a.id !== 'beta.mount'));
  const beta = g.coverage.claims.find(c => c.id === 'beta.smoke')!;
  assert.equal(beta.verdict, 'UNPROVEN', 'an owner-smoke resolution must not grant an unproven mount');
  assert.equal(g.level, 'checkpoint');
});

test('§4.2 a failed assertion CONTRADICTS its claim and carries the real reason forward', async () => {
  const g = await grade([
    ...fullyProven,
    { id: 'alpha.regression', claimId: 'alpha.production', passed: false, detail: 'expected 3 handles, found 0', caseId: 'alpha' },
  ]);
  const alpha = g.coverage.claims.find(c => c.id === 'alpha.production')!;
  assert.equal(alpha.verdict, 'CONTRADICTED');
  assert.match(alpha.reasons[0], /expected 3 handles, found 0/);
});

test('§4.3 a claim addressed only by a case that did not run cannot pass by omission', async () => {
  const g = await grade(fullyProven, {
    planReceipt: await smallReceipt(), manifest: smallPlan(), planMarkdown: smallPlanMd,
    assertions: fullyProven, ranCaseIds: ['beta'],
    declaredCases: [{ id: 'alpha', intendsClaims: ['alpha.production'] }, { id: 'beta', intendsClaims: ['beta.smoke'] }],
    inputs: inputs(),
  });
  assert.match(g.coverage.integrity.join(' '), /did not run in this profile/);
  assert.equal(g.level, 'checkpoint');
});

test('THE FULL RELEASE INVARIANT: a narrower profile stays a checkpoint even when all green', async () => {
  /* A targeted profile is a useful thing to run. It is not a release. Here
     every case that ran passed and every claim it touched is proven — and the
     run is still refused, because a claim owner was left out. "Everything I
     chose to run passed" and "the release is done" are different sentences. */
  const declared = [
    { id: 'alpha', intendsClaims: ['alpha.production'] },
    { id: 'alpha-extra', intendsClaims: ['alpha.production'] },
    { id: 'beta', intendsClaims: ['beta.smoke'] },
  ];
  const base = {
    planReceipt: await smallReceipt(), manifest: smallPlan(), planMarkdown: smallPlanMd,
    assertions: fullyProven, declaredCases: declared, inputs: inputs(),
  };
  /* All three owners ran: release. */
  const full = gradePlan({ ...base, ranCaseIds: ['alpha', 'alpha-extra', 'beta'] });
  assert.deepEqual(full.coverage.integrity, []);
  assert.equal(full.level, 'release');

  /* One of `alpha.production`'s two owners skipped. Every assertion that ran
     still passed and the claim is still PROVEN — and the run is a checkpoint. */
  const partial = gradePlan({ ...base, ranCaseIds: ['alpha', 'beta'] });
  assert.equal(partial.coverage.claims.find(c => c.id === 'alpha.production')!.verdict, 'PROVEN');
  assert.deepEqual(partial.coverage.unaccounted, []);
  assert.match(partial.coverage.integrity.join(' '), /Partial profile/);
  assert.match(partial.coverage.integrity.join(' '), /`alpha-extra` did not run/);
  assert.equal(partial.level, 'checkpoint', 'a partial profile must never earn RELEASE');
});

test('§4.3 a required claim no bench case declares at all is named as such', async () => {
  const g = gradePlan({
    planReceipt: await smallReceipt(), manifest: smallPlan(), planMarkdown: smallPlanMd,
    assertions: [], ranCaseIds: ['beta'],
    declaredCases: [{ id: 'beta', intendsClaims: ['beta.smoke'] }],
    inputs: inputs(),
  });
  assert.match(g.coverage.integrity.join(' '), /`alpha.production`.*is declared by no bench case at all/);
  assert.match(g.coverage.integrity.join(' '), /Nothing in this run was capable of proving it/);
  assert.equal(g.level, 'checkpoint');
});

test('§4.3 a case or assertion naming a claim the plan does not contain is an integrity failure', async () => {
  const g = await grade([
    ...fullyProven,
    { id: 'ghost', claimId: 'delta.invented', passed: true, evidenceKind: 'artifact', caseId: 'alpha' },
  ], {
    planReceipt: await smallReceipt(), manifest: smallPlan(), planMarkdown: smallPlanMd,
    assertions: [...fullyProven, { id: 'ghost', claimId: 'delta.invented', passed: true, evidenceKind: 'artifact', caseId: 'alpha' }],
    ranCaseIds: ['alpha', 'beta'],
    declaredCases: [
      { id: 'alpha', intendsClaims: ['alpha.production'] },
      { id: 'beta', intendsClaims: ['beta.smoke'] },
      { id: 'phantom', intendsClaims: ['nowhere.in_plan'] },
    ],
    inputs: inputs(),
  });
  const text = g.coverage.integrity.join(' ');
  assert.match(text, /`delta.invented`, which is not a claim in the frozen plan/);
  assert.match(text, /`nowhere.in_plan`, which is not a claim in the frozen plan/);
});

test('§4.3 a run whose plan input does not match the frozen receipt is stale, not green', async () => {
  const g = await grade(fullyProven, {
    planReceipt: await smallReceipt(), manifest: smallPlan(), planMarkdown: smallPlanMd,
    assertions: fullyProven, ranCaseIds: ['alpha', 'beta'],
    declaredCases: [{ id: 'alpha', intendsClaims: ['alpha.production'] }, { id: 'beta', intendsClaims: ['beta.smoke'] }],
    inputs: inputs({ plan: { sha256: 'd'.repeat(64) } }),
  });
  assert.match(g.coverage.integrity.join(' '), /Plan stale — replan required/);
});

test('§4.3 a run with no candidate identity has qualified nothing', async () => {
  const g = await grade(fullyProven, {
    planReceipt: await smallReceipt(), manifest: smallPlan(), planMarkdown: smallPlanMd,
    assertions: fullyProven, ranCaseIds: ['alpha', 'beta'],
    declaredCases: [{ id: 'alpha', intendsClaims: ['alpha.production'] }, { id: 'beta', intendsClaims: ['beta.smoke'] }],
    inputs: inputs({ candidate: { present: false, sha256: '' } }),
  });
  assert.match(g.coverage.integrity.join(' '), /Candidate identity is absent/);
});

test('§4.3 without the frozen plan text, parser completeness is unverified and blocks RELEASE', async () => {
  const g = await grade(fullyProven, {
    planReceipt: await smallReceipt(), manifest: smallPlan(), planMarkdown: undefined,
    assertions: fullyProven, ranCaseIds: ['alpha', 'beta'],
    declaredCases: [{ id: 'alpha', intendsClaims: ['alpha.production'] }, { id: 'beta', intendsClaims: ['beta.smoke'] }],
    inputs: inputs(),
  });
  assert.match(g.coverage.integrity.join(' '), /parser completeness is unverified/);
});

// ── end to end through the manifest and the gate ───────────────────────────

const runWith = (results: BenchRun['results']): BenchRun => ({
  id: 'bench_test', input: { baselineVersion: 'b', candidateVersion: 'c', profile: 'full-release' }, results, finishedAt: 1,
});
const passing = (caseId: string, assertions: RecordedAssertion[] = []) =>
  ({ caseId, verdict: 'PROVEN' as const, assertions, evidence: [{ kind: 'command' as const, ref: caseId }], exitCode: 0 });

test('§4.3 a build plan that was never supplied cannot produce a RELEASE', () => {
  const m = manifestFromRun(
    runWith([passing('typecheck'), passing('build'), passing('alpha', fullyProven)]),
    { version: '6.6.6.1', inputs: inputs() },
  );
  assert.equal(m.qualificationLevel, 'checkpoint');
  const gate = evaluateReleaseGate(m);
  assert.equal(gate.ok, false);
  assert.match(gate.reasons.join(' '), /No frozen build plan receipt/);
});

test('§22 one manifest drives every surface: counts come from the graded plan', async () => {
  const m = manifestFromRun(
    runWith([passing('typecheck'), passing('build'), passing('alpha', fullyProven.filter(a => a.caseId === 'alpha')), passing('beta', fullyProven.filter(a => a.caseId === 'beta'))]),
    {
      version: '6.6.6.1', inputs: inputs(),
      planReceipt: await smallReceipt(), planManifest: smallPlan(), planMarkdown: smallPlanMd,
      declaredCases: [{ id: 'alpha', intendsClaims: ['alpha.production'] }, { id: 'beta', intendsClaims: ['beta.smoke'] }],
    },
  );
  assert.equal(m.planCoverage.total, 3);
  assert.equal(m.planCoverage.accounted, 3);
  assert.deepEqual(m.planCoverage.unaccounted, []);
  assert.equal(m.planCoverage.authority.sha256, PLAN_SHA);
  assert.ok(m.planCoverage.authority.claimManifestSha256.length === 64);
  assert.equal(m.qualificationLevel, 'release');
  assert.deepEqual(m.ownerSmoke, ['beta.smoke']);
  assert.deepEqual(m.liveCanaries.slice(0, 1), ['gamma.optional']);
  assert.equal(evaluateReleaseGate(m).ok, true);
});

test('§4.3 a malformed evidence packet blocks RELEASE even when every lane is green', async () => {
  const results = [passing('typecheck'), passing('build'), passing('alpha', fullyProven.filter(a => a.caseId === 'alpha')), passing('beta', fullyProven.filter(a => a.caseId === 'beta'))];
  results[2] = { ...results[2], evidenceProblems: ['evidence line 4 is not valid JSON and was not counted.'] };
  const m = manifestFromRun(runWith(results), {
    version: '6.6.6.1', inputs: inputs(),
    planReceipt: await smallReceipt(), planManifest: smallPlan(), planMarkdown: smallPlanMd,
    declaredCases: [{ id: 'alpha', intendsClaims: ['alpha.production'] }, { id: 'beta', intendsClaims: ['beta.smoke'] }],
  });
  assert.equal(m.qualificationLevel, 'checkpoint');
  assert.equal(evaluateReleaseGate(m).ok, false);
  assert.match(evaluateReleaseGate(m).reasons.join(' '), /not valid JSON/);
});

test('§4.2 the retired declared-evidence mechanism is gone from lanes.ts', () => {
  /* A source-shape regression, deliberately. This one is ABOUT source shape:
     the defect was a line of code that minted evidence, and its absence is the
     fix. It supplements the behavioural tests above; it does not stand in for
     them (§A8). */
  const lanes = readFileSync('src/utils/bench/lanes.ts', 'utf8');
  /* Comments are stripped first: the tombstone comment in lanes.ts quotes the
     deleted line on purpose, and a test that cannot tell an explanation from an
     implementation is not a test. */
  const code = lanes.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /productionRefs/, 'lanes.ts is minting evidence from case metadata again');
  assert.match(lanes, /THE LINE THAT USED TO BE HERE IS GONE/, 'the tombstone explaining the removal must stay');
  const types = readFileSync('src/utils/bench/types.ts', 'utf8');
  assert.doesNotMatch(types, /productionRefs/, 'BenchCase still carries the declared-evidence field');
});

// ── §30 release-claim evidence ─────────────────────────────────────────────
//
// The regressions above are the engineering. THESE are the production-path
// assertions that speak to the frozen plan's claims, and the only way those
// claims reach PROVEN. Each one exercises the real production path and emits
// the evidence kind the plan demands — never a label attached to a green exit.

async function emitReleaseEvidence(): Promise<void> {
  proves({
    claim: 'plan.machine_authority',
    id: 'plan.authority.frozen_before_any_lane_runs',
    evidence: 'production-callsite',
    sourceRef: 'scripts/bench-run.mjs → parseBuildPlanClaims + freezePlanReceipt',
  }, () => {
    const cli = readFileSync('scripts/bench-run.mjs', 'utf8');
    const freezeAt = cli.indexOf('bench.parseBuildPlanClaims(planMarkdown)');
    const runAt = cli.indexOf('bench.runLanes(');
    assert.ok(freezeAt > 0, 'the CLI must parse the plan');
    assert.ok(runAt > freezeAt, 'the plan must be frozen BEFORE any lane executes');
    assert.match(cli, /bench\.freezePlanReceipt\(/, 'the CLI must freeze a plan receipt');
    assert.match(cli, /verifyParserCompleteness\(planMarkdown, planManifest\)/,
      'the CLI must refuse to run when the parser read less than the plan contains');
    assert.match(cli, /planReceipt,\n\s*planManifest,\n\s*planMarkdown,/,
      'the frozen plan must be what the manifest is graded against');
    /* The retired hand-maintained list must not be reachable from the CLI. */
    assert.doesNotMatch(cli, /REQUIRED_PLAN_CLAIMS/,
      'the CLI still references the retired hand-maintained claim list');
    const entry = readFileSync('scripts/bench-entry.mjs', 'utf8');
    assert.doesNotMatch(entry, /export \* from '\.\.\/src\/utils\/bench\/planCoverage'/,
      'planCoverage must not be re-exported into the active bench bundle');
  });

  proves({
    claim: 'plan.machine_authority',
    id: 'plan.authority.graded_claims_are_exactly_the_plan_claims',
    evidence: 'production-behavior',
    sourceRef: 'src/utils/bench/planGrading.ts gradePlan',
  }, async () => {
    /* The claim set graded is the claim set in the file — not a superset, not a
       subset, and not a list anyone maintains by hand. Remove a claim from the
       plan text and it disappears from grading; add one and it appears and is
       UNPROVEN until something proves it. */
    const manifest = parseBuildPlanClaims(planMarkdown);
    const receipt = await freshReceipt();
    const graded = gradePlan({
      planReceipt: receipt, manifest, planMarkdown,
      assertions: [], ranCaseIds: [], declaredCases: [],
      inputs: [
        { role: 'baseline', label: 'b', bytes: 1, sha256: 'b'.repeat(64), source: 'b.zip', present: true },
        { role: 'candidate', label: 'c', bytes: 0, sha256: 'c'.repeat(64), source: '.', present: true },
        { role: 'build-plan', label: 'plan.md', bytes: 1, sha256: receipt.sha256, source: 'plan.md', present: true },
      ],
    });
    assert.equal(graded.coverage.total, manifest.claims.length);
    assert.deepEqual(
      graded.coverage.claims.map(c => c.id).sort(),
      manifest.claims.map(c => c.id).sort(),
      'the graded claim set must be exactly the plan claim set',
    );
    /* With no assertions, every required non-deferred claim is unaccounted. A
       grader that reported anything else would be inventing evidence. */
    const required = manifest.claims.filter(c => c.required && !c.deferredBy);
    assert.equal(graded.coverage.unaccounted.length, required.length);
    assert.equal(graded.level, 'checkpoint');
  });

  proves({
    claim: 'bench.assertion_derived_evidence',
    id: 'bench.evidence.exit_code_alone_proves_nothing',
    evidence: 'production-behavior',
    sourceRef: 'src/utils/bench/runner.ts + planGrading.ts',
  }, async () => {
    const receipt = await smallReceipt();
    const base = {
      planReceipt: receipt, manifest: smallPlan(), planMarkdown: smallPlanMd,
      ranCaseIds: ['alpha', 'beta'],
      declaredCases: [{ id: 'alpha', intendsClaims: ['alpha.production'] }, { id: 'beta', intendsClaims: ['beta.smoke'] }],
      inputs: inputs(),
    };
    /* A case that ran, exited 0, declared intent for a claim — and emitted no
       assertion. Before v6.6.6.1 this produced `production-mount` evidence. */
    const green = gradePlan({ ...base, assertions: [] });
    assert.equal(green.coverage.claims.find(c => c.id === 'alpha.production')!.verdict, 'UNPROVEN');
    assert.deepEqual(green.coverage.claims.find(c => c.id === 'alpha.production')!.emittedEvidence, []);
    assert.equal(green.level, 'checkpoint');

    /* The same case, with assertions that actually established the kinds. */
    const earned = gradePlan({ ...base, assertions: fullyProven });
    assert.equal(earned.coverage.claims.find(c => c.id === 'alpha.production')!.verdict, 'PROVEN');
    assert.deepEqual(
      earned.coverage.claims.find(c => c.id === 'alpha.production')!.emittedEvidence.sort(),
      ['production-behavior', 'production-mount'],
    );
    assert.equal(earned.level, 'release');
  });

  proves({
    claim: 'bench.assertion_derived_evidence',
    id: 'bench.evidence.channel_carries_real_packets_end_to_end',
    evidence: 'production-callsite',
    sourceRef: 'src/utils/bench/runner.ts runBenchCommand → LOCAI_EVIDENCE_FILE',
  }, () => {
    const runner = readFileSync('src/utils/bench/runner.ts', 'utf8');
    assert.match(runner, /\[EVIDENCE_FILE_ENV\]: evidenceFile/, 'the runner must hand each case an evidence file');
    assert.match(runner, /decodeAssertions\(raw\)/, 'the runner must read back what the case emitted');
    assert.match(runner, /failedAssertions\.length\s*$/m, 'a green exit with a red assertion must not be PROVEN');
    assert.match(runner, /assertions: assertions\.map/, 'the case result must carry the real packets');
    /* This very suite is writing packets through that channel right now: the
       file the runner would read is the one this process is appending to. */
    const target = process.env.LOCAI_EVIDENCE_FILE;
    if (target) {
      const written = readFileSync(target, 'utf8');
      assert.ok(written.includes('plan.machine_authority'),
        'this suite\'s own packets must be reaching the evidence channel');
    }
  });
}

(async () => {
  let failed = 0;
  for (const [name, run] of tests) {
    try { await run(); console.log(`PASS ${name}`); }
    catch (error) { failed++; console.error(`FAIL ${name}\n  ${error instanceof Error ? error.message : error}`); }
  }
  await emitReleaseEvidence();
  failed += evidenceFailureCount();
  console.log(`\nv6.6.6.1 grader authority: ${tests.length - failed}/${tests.length} regressions passed, ${evidenceFailureCount()} release assertions failed. $0 — no provider, no network, no browser.`);
  process.exit(failed ? 1 : 0);
})();
