// v6.6.6.9 reissue L1 — SAME-VERSION corrective reissue, end to end, through the
// real CLIs (bench-run + release-package) in a scratch tree ($0, nothing executes):
//   original contract → run 1 · change source · original + corrective addendum → run 2
//   → new candidate fingerprint · new immutable run · run 1 untouched
//   → packaging against STALE run 1 is refused; against run 2 it MATCHES.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, mkdirSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { proves, finishEvidenceSuite } from '../support/evidence';

const sha = (t: string | Buffer) => createHash('sha256').update(t).digest('hex');
proves({ claim: 'bench.reissue_flow', id: 'reissue.l.same_version_corrective_flow', evidence: 'artifact', sourceRef: 'scripts/bench-run.mjs (+ --addendum) → docs/qualification/runs → scripts/release-package.mjs packageRelease' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-reissue-'));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'reissue-fixture', version: '9.9.9.9' }));
  mkdirSync(join(dir, 'src')); mkdirSync(join(dir, 'dist'));
  writeFileSync(join(dir, 'src/a.ts'), 'export const a = 1;\n');
  writeFileSync(join(dir, 'dist/index.html'), '<!doctype html><title>x</title>');
  copyFileSync('tests/bench-integrity/fixtures/contract/primary-plan.md', join(dir, 'primary-plan.md'));
  copyFileSync('tests/bench-integrity/fixtures/contract/corrective-addendum-1.md', join(dir, 'corrective-addendum-1.md'));
  const bench = (extra: string[]) => spawnSync(process.execPath, [resolve('scripts/bench-run.mjs'), '--plan', 'primary-plan.md', ...extra, '--profile', 'targeted', '--lanes', 'none', '--candidate', '.'], { cwd: dir, encoding: 'utf8', timeout: 120_000 });
  const runsDir = join(dir, 'docs/qualification/runs');
  const jsonRuns = () => readdirSync(runsDir).filter(f => f.endsWith('.json')).sort();
  bench([]);
  const [run1File] = jsonRuns();
  const run1Bytes = readFileSync(join(runsDir, run1File));
  const run1 = JSON.parse(run1Bytes.toString());
  // The corrective change to the SAME version.
  writeFileSync(join(dir, 'src/a.ts'), 'export const a = 2; // corrective fix\n');
  bench(['--addendum', 'corrective-addendum-1.md']);
  const files = jsonRuns();
  assert.equal(files.length, 2, 'a NEW immutable run record — the original is not overwritten');
  const run2 = JSON.parse(readFileSync(join(runsDir, files.find(f => f !== run1File)!), 'utf8'));
  assert.notEqual(run2.runId, run1.runId);
  assert.equal(sha(readFileSync(join(runsDir, run1File))), sha(run1Bytes), 'run 1 is byte-identical afterwards (history is never rewritten)');
  const cand = (m: { inputs: Array<{ role: string; sha256: string }> }) => m.inputs.find(i => i.role === 'candidate')!.sha256;
  assert.notEqual(cand(run2), cand(run1), 'the changed tree has a NEW candidate fingerprint');
  assert.equal(run2.buildContract.docs.length, 2, 'run 2 is graded against the original contract + the corrective addendum');
  assert.equal(run2.buildContract.docs[0].sha256, run1.inputs.find((i: { role: string }) => i.role === 'build-plan').sha256, 'the ORIGINAL contract document is preserved as #0');
  // Packaging: stale evidence is refused; the new run's exact tree matches.
  const pack = (manifestFile: string, out: string) => JSON.parse(spawnSync(process.execPath, ['--input-type=module', '-e', `import { packageRelease } from ${JSON.stringify(resolve('scripts/release-package.mjs'))}; const r = packageRelease({ dir: ${JSON.stringify(dir)}, out: ${JSON.stringify(out)}, promotedManifestPath: ${JSON.stringify(manifestFile)} }); process.stdout.write(JSON.stringify({ ok: r.ok, rec: r.expected.sha256, pkg: r.packaged.sha256 }));`], { encoding: 'utf8', timeout: 60_000 }).stdout);
  const outDir = mkdtempSync(join(tmpdir(), 'locai-reissue-out-'));   // packages never land inside the candidate
  const stale = pack(join(runsDir, run1File), join(outDir, 'stale.zip'));
  assert.equal(stale.ok, false, 'a changed tree is NEVER packaged against the stale qualification');
  const fresh = pack(join(runsDir, files.find(f => f !== run1File)!), join(outDir, 'fresh.zip'));
  assert.equal(fresh.ok, true, `the newly qualified tree packages exactly (recorded ${fresh.rec} vs packaged ${fresh.pkg})`);
});

proves({claim:undefined as never,id:'release.process_artifacts_do_not_substitute_for_commands',evidence:'artifact',sourceRef:'actual bench-run --promote with unexecuted lanes → no release alias'},()=>{
 const dir=mkdtempSync(join(tmpdir(),'locai-process-artifacts-'));writeFileSync(join(dir,'package.json'),JSON.stringify({name:'release-process-fixture',version:'9.9.9.9'}));mkdirSync(join(dir,'src'));mkdirSync(join(dir,'dist'));writeFileSync(join(dir,'src/a.ts'),'export const a=1;');writeFileSync(join(dir,'dist/index.html'),'<!doctype html><title>fixture</title>');
 const obligations=['targeted permanent regressions pass','final typecheck passes','final full test suite passes','production build passes','Full Release Bench promoted exact final source tree','package fingerprint matches promoted candidate','package is clean','owner paid/browser canaries remain explicitly pending'];
 writeFileSync(join(dir,'plan.md'),'**Target release:** `9.9.9.9`\n\n# 20. ACCEPTANCE CHECKLIST — CLOUD-SOL MUST REPORT EACH ITEM\n\n## Qualification/package\n'+obligations.map(t=>'- [ ] '+t+'.').join('\n'));
 const result=spawnSync(process.execPath,[resolve('scripts/bench-run.mjs'),'--plan','plan.md','--profile','targeted','--lanes','none','--candidate','.','--promote'],{cwd:dir,encoding:'utf8',timeout:120_000});assert.equal(result.status,1,result.stdout+result.stderr);assert.match(result.stderr,/Refusing to promote/);
 const runs=readdirSync(join(dir,'docs/qualification/runs')).filter(p=>p.endsWith('.json'));assert.equal(runs.length,1);const run=JSON.parse(readFileSync(join(dir,'docs/qualification/runs',runs[0]),'utf8'));assert.equal(run.finalizationArtifacts.archiveMatch,true,'an actual matching archive cannot replace missing commands');assert.equal(run.finalizationArtifacts.developmentAudit,null);assert.notEqual(run.qualificationLevel,'RELEASE');assert.equal(run.planCoverage.unaccounted.length,8);
});

finishEvidenceSuite('v6.6.6.9 reissue — same-version corrective qualification flow');
