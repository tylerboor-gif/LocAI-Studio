// v6.6.6 §41 — CHECKPOINT TWO: Test Bench engine contracts.
//
// The bench qualifies releases, so its own invariants have to hold first.
import { strict as assert } from 'node:assert';
import { readFileSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { identifyInput, runLanes } from '../src/utils/bench/lanes';
import {
  manifestFromRun, evaluateReleaseGate, compareManifests, renderQualificationMarkdown,
  isQualificationOutput, BENCH_CASES, casesForLanes, BENCH_LANES,
} from '../src/utils/bench/report';
import { mergeJudgeVerdict } from '../src/utils/bench/judge';
import {
  REQUIRED_PLAN_CLAIMS, evaluatePlanCoverage, qualificationLevel,
} from '../src/utils/bench/planCoverage';
import {
  requestDependency, validateDependencyRequest, approveDependency, mayAcquire,
  describeDependencyRequest, receiptFor, offlineBlocker, APPROVED_REGISTRIES,
} from '../src/utils/dependencyAccess';
import type { BenchRun } from '../src/utils/bench/types';

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1400) : e}`); }
};
const src = (p: string) => readFileSync(p, 'utf8');

// ── The node/browser boundary is a REGRESSION TEST, not a convention ───────
await test('§8: bench/index.ts stays browser-safe; node-only modules are not re-exported', () => {
  const index = src('src/utils/bench/index.ts');
  assert.doesNotMatch(index, /export \* from '\.\/lanes'/,
    'lanes.ts imports node:fs/crypto/child_process — re-exporting it pulls Node built-ins into the Vite bundle');
  assert.doesNotMatch(index, /export \* from '\.\/runner'/);
  assert.match(index, /export \* from '\.\/report'/, 'the UI needs the report authority');

  /* Anything the UI can reach through index.ts must be free of Node built-ins. */
  for (const mod of ['report', 'types', 'verdicts', 'profiles', 'judge', 'manifest']) {
    const code = src(`src/utils/bench/${mod}.ts`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /from 'node:/, `${mod}.ts must stay browser-safe`);
  }
  /* And the node-only half really is the half that needs Node. */
  assert.match(src('src/utils/bench/lanes.ts'), /from 'node:/);
});

await test('§8: the Test Bench UI imports only the browser-safe authority', () => {
  const ui = 'src/pages/TestBench.tsx';
  if (!existsSync(ui)) return; // built later in this checkpoint
  const code = src(ui);
  assert.doesNotMatch(code, /from '\.\.\/utils\/bench\/lanes'/, 'the UI must not import the node-only half');
  assert.doesNotMatch(code, /from '\.\.\/utils\/bench\/runner'/);
  assert.doesNotMatch(code, /from 'node:/);
});

// ── Qualification output must not perturb candidate identity ──────────────
await test('§9: writing a run artifact does NOT change the candidate fingerprint', () => {
  assert.equal(isQualificationOutput('docs/qualification/runs/bench_x.json'), true);
  assert.equal(isQualificationOutput('docs/qualification/v6.6.6-qualification.md'), true);
  assert.equal(isQualificationOutput('src/utils/bench/report.ts'), false);
  assert.equal(isQualificationOutput('docs/LocAI_CODEMAP.md'), false, 'only qualification output is excluded');

  const before = identifyInput('candidate', '.');
  assert.equal(before.identityBasis, 'tree-fingerprint', 'a working tree is identified by its source');
  assert.ok(before.sha256, 'and that fingerprint is real');

  const dir = 'docs/qualification/runs';
  const probe = `${dir}/__fingerprint_probe.json`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(probe, '{"probe":true}');
  try {
    const after = identifyInput('candidate', '.');
    /* Measured, not assumed: before this exclusion, one probe file moved both
       the fingerprint and the file count, so qualifying a candidate changed
       the candidate. */
    assert.equal(after.sha256, before.sha256, 'qualifying a candidate must not change its identity');
    assert.equal(after.fileCount, before.fileCount);
  } finally {
    rmSync(probe, { force: true });
  }
});

await test('§9: identity distinguishes candidates that version alone cannot', () => {
  /* The rejected scheme was version + lockfile. Two trees can share both and
     differ in source — the normal case during development, and precisely what
     a qualification run exists to tell apart. */
  const a = identifyInput('candidate', '.');
  const marker = 'src/utils/bench/__identity_probe.ts';
  writeFileSync(marker, 'export const probe = 1;\n');
  try {
    const b = identifyInput('candidate', '.');
    assert.notEqual(b.sha256, a.sha256, 'changed source must change candidate identity');
    assert.equal(b.declaredVersion, a.declaredVersion, 'even with the version unchanged');
  } finally {
    rmSync(marker, { force: true });
  }
  const restored = identifyInput('candidate', '.');
  assert.equal(restored.sha256, a.sha256, 'and identity returns when the source does');
});

await test('§9: an absent input is reported absent, never as empty', () => {
  const missing = identifyInput('baseline', 'does/not/exist.zip');
  assert.equal(missing.present, false);
  assert.equal(missing.identityBasis, 'absent');
  assert.equal(missing.sha256, '');
  const none = identifyInput('build-plan', '');
  assert.equal(none.label, '(none)');
});

// ── §21 — the gate, and what survives it ──────────────────────────────────
const runWith = (results: BenchRun['results']): BenchRun => ({
  id: 'bench_test', input: { baselineVersion: 'b', candidateVersion: 'c', profile: 'full-release' },
  results, finishedAt: 1,
});
const ok = (caseId: string) => ({ caseId, verdict: 'PROVEN' as const, assertions: [], evidence: [{ kind: 'command' as const, ref: caseId }], exitCode: 0 });

await test('§21: a missing baseline blocks the gate but PRESERVES lane evidence', () => {
  const run = runWith([ok('typecheck'), ok('build'), ok('intake'), ok('wire-truth')]);
  const m = manifestFromRun(run, {
    version: '6.6.6',
    inputs: [
      { role: 'baseline', label: '(none)', bytes: 0, sha256: '', source: '', present: false, identityBasis: 'absent' },
      { role: 'candidate', label: 'c', bytes: 0, sha256: 'abc', source: '.', present: true, identityBasis: 'tree-fingerprint' },
      { role: 'build-plan', label: 'plan.md', bytes: 10, sha256: 'def', source: 'plan.md', present: true },
    ],
  });
  assert.equal(m.claims.length, 4, 'every lane result is kept');
  assert.equal(m.claims.filter(c => c.verdict === 'PROVEN').length, 4);
  assert.ok(m.blockers.some(b => /baseline input missing/.test(b)));

  const gate = evaluateReleaseGate(m);
  assert.equal(gate.ok, false, 'Full Release stays blocked');
  assert.equal(gate.evidenceCollected, true, 'but the work is not thrown away');
  assert.equal(gate.laneSummary?.proven, 4);
  const md = renderQualificationMarkdown(m);
  assert.match(md, /Lanes still ran: 4 proven/, 'the report says both facts');
});

await test('§21: a contradicted claim or failed typecheck refuses the gate', () => {
  const bad = manifestFromRun(runWith([
    { caseId: 'typecheck', verdict: 'CONTRADICTED', assertions: [], evidence: [], exitCode: 1 },
    ok('build'),
  ]), { version: '6.6.6', inputs: [] });
  const gate = evaluateReleaseGate(bad);
  assert.equal(gate.ok, false);
  assert.ok(gate.reasons.some(r => /Typecheck is fail/.test(r)));
  assert.ok(gate.reasons.some(r => /Contradicted/.test(r)));

  const good = manifestFromRun(runWith([ok('typecheck'), ok('build')]), {
    version: '6.6.6',
    inputs: [
      { role: 'baseline', label: 'b.zip', bytes: 1, sha256: 'x', source: 'b.zip', present: true },
      { role: 'candidate', label: 'c', bytes: 0, sha256: 'y', source: '.', present: true },
    ],
  });
  assert.equal(evaluateReleaseGate(good).ok, true, 'a complete, passing run may be promoted');
});

await test('§21: owner smoke and live canary are visible but never block', () => {
  const m = manifestFromRun(runWith([ok('typecheck'), ok('build')]), {
    version: '6.6.6',
    inputs: [
      { role: 'baseline', label: 'b.zip', bytes: 1, sha256: 'x', source: 'b.zip', present: true },
      { role: 'candidate', label: 'c', bytes: 0, sha256: 'y', source: '.', present: true },
    ],
    ownerSmoke: ['Smoke A — live self-heal'],
    liveCanaries: ['No paid provider call was made'],
  });
  const gate = evaluateReleaseGate(m);
  assert.equal(gate.ok, true, 'human checks do not block packaging');
  assert.ok(gate.visible.some(v => /Owner smoke/.test(v)), 'but they are surfaced');
  assert.ok(gate.visible.some(v => /Live canary/.test(v)));
});

// ── §18 — the judge may downgrade, never promote ──────────────────────────
await test('§18: a semantic judge cannot promote deterministic failure', () => {
  assert.equal(mergeJudgeVerdict('CONTRADICTED', []), 'CONTRADICTED');
  assert.equal(mergeJudgeVerdict('CONTRADICTED', [{ verdict: 'SUPPORTED', detail: 'looks fine to me' }]), 'CONTRADICTED');
  assert.equal(mergeJudgeVerdict('BLOCKED', [{ verdict: 'SUPPORTED', detail: 'x' }]), 'BLOCKED');
  assert.equal(mergeJudgeVerdict('PROVEN', [{ verdict: 'CONTRADICTED', detail: 'source contradicts the doc' }]), 'CONTRADICTED',
    'a judge may downgrade');
});

// ── §14 — regression delta ────────────────────────────────────────────────
await test('§14: the delta separates inherited defects from true regressions', () => {
  /* The first Full Release run of v6.6.6 reported "3 Contradicted" — all three
     already red in the baseline. A number alone cannot tell the owner whether
     the candidate broke something or inherited it, and those are opposite
     facts. */
  const baseline = manifestFromRun(runWith([
    ok('typecheck'),
    { caseId: 'wire-truth', verdict: 'CONTRADICTED', assertions: [], evidence: [] },
    { caseId: 'interact-nav', verdict: 'CONTRADICTED', assertions: [], evidence: [] },
  ]), { version: '6.6.5.3', inputs: [] });

  const candidate = manifestFromRun(runWith([
    ok('typecheck'),
    ok('wire-truth'),                                                                   // fixed here
    { caseId: 'interact-nav', verdict: 'CONTRADICTED', assertions: [], evidence: [] },   // inherited
    { caseId: 'build', verdict: 'CONTRADICTED', assertions: [], evidence: [] },          // NEW break
    ok('intake'),                                                                        // brand new
  ]), { version: '6.6.6', inputs: [] });

  const d = compareManifests(baseline, candidate);
  assert.deepEqual(d.newlyProven, ['intake']);
  assert.ok(d.resolvedBaselineDefects.some(x => /wire-truth/.test(x)), 'a fixed baseline defect is credited');
  assert.ok(d.inheritedDefects.some(x => /interact-nav/.test(x)), 'an inherited defect is named as inherited');
  assert.ok(d.trueRegressions.some(x => /build/.test(x)), 'only a green→red change is a regression');
  assert.equal(d.trueRegressions.length, 1, 'an inherited defect is NOT a regression');
  assert.deepEqual(d.regressions, d.trueRegressions, 'the legacy field counts only true regressions');
  assert.deepEqual(d.baselineKnownFailures.sort(), ['interact-nav', 'wire-truth']);

  const md = renderQualificationMarkdown(candidate, { delta: d });
  assert.match(md, /1 true regressions/);
  assert.match(md, /Inherited from the baseline/);
  assert.match(md, /Baseline defects this candidate fixed/);
  assert.match(md, /Recorded, not repaired retroactively/);
});

await test('§14: the delta names newly proven, promoted and regressed claims', () => {
  const prev = manifestFromRun(runWith([ok('typecheck'), { caseId: 'build', verdict: 'UNPROVEN', assertions: [], evidence: [] }]), { version: '1', inputs: [] });
  const next = manifestFromRun(runWith([ok('typecheck'), ok('build'), ok('intake')]), { version: '2', inputs: [] });
  const d = compareManifests(prev, next);
  assert.deepEqual(d.newlyProven, ['intake']);
  assert.ok(d.promoted.some(p => /UNPROVEN → PROVEN: build/.test(p)));
  assert.equal(d.regressions.length, 0);

  const regressed = manifestFromRun(runWith([{ caseId: 'typecheck', verdict: 'CONTRADICTED', assertions: [], evidence: [] }]), { version: '3', inputs: [] });
  assert.ok(compareManifests(next, regressed).regressions.some(r => /PROVEN → CONTRADICTED: typecheck/.test(r)));
});

// ── §12 — lanes are adapters over real suites, not a second framework ─────
await test('§12: every case runs a real command and every lane has cases', () => {
  for (const c of BENCH_CASES) {
    assert.ok(c.command?.length, `${c.id} must have a deterministic command`);
    assert.ok(c.title.length > 8, `${c.id} needs a readable claim title`);
    /* $0 by construction: a lane may not reach a provider. */
    assert.doesNotMatch(c.command!.join(' '), /curl|http|api\./i);
  }
  for (const lane of ['core', 'hub', 'interact', 'wire']) {
    assert.ok(casesForLanes([lane]).length > 0, `${lane} has no cases`);
    assert.ok(BENCH_LANES.some(l => l.id === lane));
  }
  assert.equal(casesForLanes([]).length, 0);
});

await test('§20: Markdown is RENDERED from the manifest, not maintained beside it', () => {
  const m = manifestFromRun(runWith([ok('typecheck')]), { version: '6.6.6', inputs: [], deferments: ['Gemini migration'] });
  const md = renderQualificationMarkdown(m);
  assert.match(md, /Not hand-authored/);
  assert.match(md, /TypeScript typecheck passes/, 'claims come from the manifest');
  assert.match(md, /Gemini migration/, 'so do deferments');
  /* Checked against CODE: the runner's own comment quotes the plan's phrase
     about hand-authored manifests, which is the opposite of a violation. */
  const runner = src('scripts/bench-run.mjs').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.match(runner, /renderQualificationMarkdown/, 'the CLI renders, it does not author');
  assert.doesNotMatch(runner, /writeFileSync\([^)]*'#/, 'no Markdown is authored inline');
});

await test('§20: run artifacts are immutable and version files are promoted aliases', () => {
  const runner = src('scripts/bench-run.mjs');
  assert.match(runner, /docs\/qualification\/runs/, 'primary storage is run-addressed');
  assert.match(runner, /Refusing to rewrite/, 'a run record is immutable');
  assert.match(runner, /--promote/, 'the version file is an alias, written deliberately');
  assert.match(runner, /Refusing to promote/, 'and never from a failed gate');
});


// ── §6 — Controlled Dependency Access ─────────────────────────────────────
const goodReq = {
  ecosystem: 'npm' as const, name: 'ffmpeg-static', version: '5.2.0',
  registry: 'registry.npmjs.org', reason: 'Materialize the selected audio clip as a contained WAV.',
  requestedBy: 'Audio Clip materialization', scope: 'one-time' as const,
};

await test('§6: offline refuses everything, including an approved request', () => {
  const { request } = requestDependency(goodReq);
  const approval = approveDependency(request!);
  const gate = mayAcquire('offline', request!, approval);
  assert.equal(gate.ok, false, 'the mode is the outer boundary');
  assert.match(gate.reason!, /runs offline/);
  assert.match(gate.reason!, /blockers rather than downloaded/);
  /* And an offline blocker says what would authorise it. */
  const blocker = offlineBlocker('ffmpeg-static', 'Audio Clip materialization');
  assert.match(blocker, /nothing was downloaded/);
  assert.match(blocker, /Approve Controlled Dependency Access/);
});

await test('§6: a URL can never pass as a dependency', () => {
  for (const name of ['https://evil.example/pkg.tgz', 'http://x/y', '../../etc/passwd']) {
    const problems = validateDependencyRequest({ ...goodReq, name });
    assert.ok(problems.length, `"${name}" must be refused`);
  }
  assert.ok(validateDependencyRequest({ ...goodReq, name: 'file:///tmp/x' }).length);
  /* A scoped npm package is a name, not a path, and must still work. */
  assert.deepEqual(validateDependencyRequest({ ...goodReq, name: '@ffmpeg/core' }), []);
});

await test('§6: an unapproved registry and an unpinned version are refused', () => {
  assert.ok(validateDependencyRequest({ ...goodReq, registry: 'evil.example' }).length);
  assert.match(validateDependencyRequest({ ...goodReq, registry: 'evil.example' })[0], /not an approved/);
  assert.match(validateDependencyRequest({ ...goodReq, version: 'latest' })[0], /not reproducible/);
  assert.ok(validateDependencyRequest({ ...goodReq, reason: 'need' }).length, 'a stated reason is required');
  assert.ok(validateDependencyRequest({ ...goodReq, requestedBy: '' }).length, 'the requester must be named');
  /* System packages have no approved registry in this release, so they cannot
     be acquired at all rather than falling back to something broad. */
  assert.equal(APPROVED_REGISTRIES.system.length, 0);
  assert.ok(validateDependencyRequest({ ...goodReq, ecosystem: 'system', registry: 'apt' }).length);
});

await test('§6: approval is separate from request, and belongs to that request', () => {
  const a = requestDependency(goodReq).request!;
  const b = requestDependency({ ...goodReq, name: 'other-pkg' }).request!;
  assert.equal(mayAcquire('controlled', a, null).ok, false, 'no approval, no acquisition');
  assert.equal(mayAcquire('controlled', a, approveDependency(b)).ok, false, "another request's approval is not this one's");
  assert.equal(mayAcquire('controlled', a, approveDependency(a)).ok, true);
  /* There is no single call that both asks and proceeds. */
  const source = src('src/utils/dependencyAccess.ts').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(source, /fetch\(|https?:\/\/[a-z]/i, 'this module states policy; it does not download');
});

await test('§6: the owner sees what they are approving, and a receipt records it', () => {
  const req = requestDependency(goodReq).request!;
  const shown = describeDependencyRequest(req).join('\n');
  for (const needed of ['ffmpeg-static@5.2.0', 'registry.npmjs.org', 'Audio Clip materialization', 'Why:', 'package retrieval only']) {
    assert.ok(shown.includes(needed), `the approval card must show ${needed}`);
  }
  const receipt = receiptFor(req, { ok: true, resolvedVersion: '5.2.0', bytes: 1234, sha256: 'abc' });
  assert.equal(receipt.name, 'ffmpeg-static');
  assert.equal(receipt.resolvedVersion, '5.2.0');
  assert.equal(receipt.requestedBy, 'Audio Clip materialization');
  assert.ok(receipt.at > 0);
  const failed = receiptFor(req, { ok: false, error: 'registry unreachable' });
  assert.equal(failed.ok, false, 'a failure is recorded, not discarded');
  assert.equal(failed.error, 'registry unreachable');
});


// ── §21 — a release must account for its PLAN, not only its lanes ─────────
await test('§21: unimplemented required plan scope keeps Full Release blocked', () => {
  /* The mistake this encodes: v6.6.6's first green run was promoted as Full
     Release with ten lanes proven, while Projects navigation, Audio Clip Source
     and telemetry did not exist. Every lane that existed passed, so the gate
     passed — it was measuring the tests that were written, not the release
     that was promised. */
  const allLanesGreen = manifestFromRun(runWith([
    ok('typecheck'), ok('build'), ok('intake'), ok('hub-durability'),
  ]), {
    version: '6.6.6',
    inputs: [
      { role: 'baseline', label: 'b.zip', bytes: 1, sha256: 'x', source: 'b.zip', present: true },
      { role: 'candidate', label: 'c', bytes: 0, sha256: 'y', source: '.', present: true },
    ],
  });
  /* Without plan coverage this passes — which is exactly the hole. */
  assert.equal(evaluateReleaseGate(allLanesGreen).ok, true);

  const coverage = evaluatePlanCoverage(allLanesGreen);
  assert.ok(coverage.unaccounted.length > 0, 'unbuilt required scope must be visible');
  assert.ok(coverage.unaccounted.some(c => c.section === '§22'), 'Projects navigation is required');
  assert.ok(coverage.unaccounted.some(c => c.section === '§25'), 'Audio Clip Source is required');
  assert.ok(coverage.unaccounted.some(c => c.section === '§34'), 'telemetry is required');

  const gated = evaluateReleaseGate(allLanesGreen, { planCoverage: coverage });
  assert.equal(gated.ok, false, 'Full Release must stay blocked');
  assert.equal(gated.level, 'checkpoint', 'but it is still a valid checkpoint qualification');
  assert.ok(gated.reasons.some(r => /Unimplemented required claim: §22/.test(r)));
  /* Lane evidence is preserved, not discarded. */
  assert.equal(gated.evidenceCollected, true);
  assert.equal(gated.laneSummary?.proven, 4);
  assert.equal(qualificationLevel(coverage).level, 'checkpoint');
});

await test('§21: a permitted deferment accounts for a claim; silence does not', () => {
  const folder = REQUIRED_PLAN_CLAIMS.find(c => c.id === 'plan.intake.folder')!;
  assert.ok(folder.deferredBy, 'folder intake is deferred by an explicit, written reason');
  assert.match(folder.deferredBy!, /duplicate the archive\/traversal rules/);
  /* Every unbuilt Checkpoint 3/4/5 claim has NO deferredBy — the plan does not
     permit deferring them, so they cannot be waved through. */
  for (const id of ['plan.projects.nav', 'plan.audio.source', 'plan.telemetry.bridge']) {
    assert.equal(REQUIRED_PLAN_CLAIMS.find(c => c.id === id)?.deferredBy, undefined,
      `${id} must not be silently deferred`);
  }
});

await test('§21: full coverage yields a RELEASE-level qualification', () => {
  /* Simulate every required claim accounted for: deferments stand, and each
     remaining claim is proven by its case. */
  /* `typecheck` proves no single plan claim, but §21 requires it regardless —
     the gate refused this run when the simulation left it out, which is the
     gate working. Plan coverage and the core gates are both required; neither
     substitutes for the other. */
  const proven = [...new Set([...REQUIRED_PLAN_CLAIMS.filter(c => c.provenBy).map(c => c.provenBy!), 'typecheck'])];
  const unbuilt = REQUIRED_PLAN_CLAIMS.filter(c => !c.provenBy && !c.deferredBy);
  const m = manifestFromRun(runWith(proven.map(ok)), {
    version: '6.6.6',
    inputs: [
      { role: 'baseline', label: 'b.zip', bytes: 1, sha256: 'x', source: 'b.zip', present: true },
      { role: 'candidate', label: 'c', bytes: 0, sha256: 'y', source: '.', present: true },
    ],
    /* The claims with no case are named as owner smoke, which is a legitimate
       way to account for something the machine cannot settle. */
    ownerSmoke: unbuilt.map(c => c.title),
  });
  const coverage = evaluatePlanCoverage(m);
  assert.equal(coverage.unaccounted.length, 0, `still unaccounted: ${coverage.unaccounted.map(c => c.section).join(', ')}`);
  assert.equal(qualificationLevel(coverage).level, 'release');
  assert.equal(evaluateReleaseGate(m, { planCoverage: coverage }).ok, true);
});

await test('§21: the runner refuses release promotion from a checkpoint run', () => {
  const runner = src('scripts/bench-run.mjs');
  assert.match(runner, /evaluatePlanCoverage\(manifest\)/, 'the CLI must score the plan, not only the lanes');
  assert.match(runner, /planCoverage: coverage/, 'and feed it to the gate');
  assert.match(runner, /CHECKPOINT qualification/, 'a blocked run is still named as what it is');
  assert.match(runner, /qualificationLevel: level\.level/, 'the level is recorded in the immutable run');
});

console.log(`v6.6.6 checkpoint two: ${passed} passed, ${failed} failed. $0 — no provider, no network.`);
process.exit(failed ? 1 : 0);
