// ── tests/v6661-releases.ts (v6.6.6.1 §22) — ONE MANIFEST DRIVES EVERY SURFACE ─
//
// Same run, same counts. Test Bench, Releases, the generated Markdown and the
// promotion step all derive their numbers from the promoted immutable manifest
// through ONE function. There is no second recalculation path, and this suite
// proves both halves: the function is the only counter, and every surface
// calls it.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { proves, finishEvidenceSuite } from './support/evidence';
import { qualificationSummaryFrom, renderQualificationMarkdown, evaluateReleaseGate } from '../src/utils/bench/report';
import { QUALIFICATION_MANIFEST } from '../src/data/qualificationSummary';
import type { QualificationManifest } from '../src/utils/bench/types';

const m = QUALIFICATION_MANIFEST as unknown as QualificationManifest;

proves({
  claim: 'releases.single_authority',
  id: 'releases.one_summary_function_is_the_only_counter',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/bench/report.ts qualificationSummaryFrom; Releases.tsx, bench-run.mjs, render-qualification.mjs',
}, () => {
  const releases = readFileSync('src/pages/Releases.tsx', 'utf8');
  assert.match(releases, /const QUALIFICATION_SUMMARY = qualificationSummaryFrom\(QUALIFICATION_MANIFEST as never\);/, 'Releases must derive, not import, its summary');
  assert.doesNotMatch(releases, /import \{ QUALIFICATION_SUMMARY/, 'no serialized summary import');
  assert.match(readFileSync('scripts/render-qualification.mjs', 'utf8'), /bench\.qualificationSummaryFrom\(manifest\)/);
  assert.doesNotMatch(readFileSync('scripts/render-qualification.mjs', 'utf8'), /function counts\(manifest\) \{\n  const v/, 'renderer has its own counter again');
  const cli = readFileSync('scripts/bench-run.mjs', 'utf8');
  assert.doesNotMatch(cli, /const counts = verdict =>/, 'promotion must not count verdicts inline');
  assert.match(cli, /the promoted file carries the MANIFEST ONLY/);
  assert.doesNotMatch(readFileSync('src/utils/bench/manifest.ts', 'utf8'), /export function qualificationCounts/, 'the fourth counter must stay retired');
  /* The Test Bench page reads the manifest directly; its numbers are the same fields. */
  const bench = readFileSync('src/pages/TestBench.tsx', 'utf8');
  assert.match(bench, /current\.planCoverage\.accounted\}\/\$\{current\.planCoverage\.total\}/);
});

proves({
  claim: 'releases.single_authority',
  id: 'releases.identical_values_across_bench_markdown_and_releases',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/bench/report.ts qualificationSummaryFrom + renderQualificationMarkdown',
}, () => {
  const s = qualificationSummaryFrom(m);
  const gate = evaluateReleaseGate(m);
  /* Releases shows exactly what the function returns; the Markdown renders the
     same manifest; the gate is the same gate. */
  assert.equal(s.gate, gate.ok ? 'PASS' : 'FAIL');
  assert.equal(s.level, m.qualificationLevel);
  assert.equal(s.planAccounted, m.planCoverage.accounted);
  assert.equal(s.planTotal, m.planCoverage.total);
  assert.equal(s.deferred, m.planCoverage.deferred);
  assert.equal(s.ownerSmoke, m.planCoverage.claims.filter(c => c.verdict === 'OWNER_SMOKE').length);
  assert.equal(s.liveCanary, m.planCoverage.claims.filter(c => c.verdict === 'LIVE_CANARY').length);
  assert.equal(s.claimCount, m.planCoverage.claims.length);
  assert.equal(s.runId, m.runId);
  assert.equal(s.href, `docs/qualification/runs/${m.runId}.md`);
  const md = renderQualificationMarkdown(m, { inputs: m.inputs });
  assert.ok(md.includes(`${m.planCoverage.accounted}/${m.planCoverage.total} accounted · ${m.planCoverage.deferred} deferred`), 'the Markdown must print the same coverage numbers');
  assert.ok(md.includes(gate.ok ? 'Release gate: **PASS**' : 'Release gate: **FAIL**'));
  /* Deferments are not calculated differently anywhere: the count equals the
     plan-authorised rows and nothing else. */
  assert.equal(s.deferred, m.planCoverage.claims.filter(c => c.verdict === 'DEFERRED').length);
});

finishEvidenceSuite('v6.6.6.1 releases single authority');
