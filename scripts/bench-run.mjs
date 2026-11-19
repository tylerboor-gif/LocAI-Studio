/**
 * scripts/bench-run.mjs (v6.6.6 §40) — run the Test Bench, write the artifact.
 *
 * §40 says the release must dogfood its own Test Bench and that there must be
 * "no manually authored 'everything passed' manifest". So this is the ONLY way
 * the v6.6.6 qualification files get written: JSON and Markdown are both
 * rendered from one `BenchRun`, and if a lane fails the artifact says so.
 *
 * It is deliberately a thin CLI over `src/utils/bench/*`. The UI calls the same
 * functions; there is one authority and two front doors.
 *
 *   node scripts/bench-run.mjs --baseline <zip> --candidate <dir|zip> \
 *        --plan <md> --profile full-release [--lanes core,hub] [--cases version,typecheck]
 *
 * v6.8.7.5 Gate 10 — every lane runs IN the candidate's folder (an archive is unpacked under .locai/bench-candidates/).
 * `--cases` runs only those case ids of the selected lanes.
 *
 * $0: every lane is a local deterministic command. Nothing here can reach a
 * provider, and Live Canary is not implemented as an automatic step at all.
 */
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
/* v6.8.7.5 Gate 10 (F11/C3) — lanes run in the candidate's folder, not the live one (bench-candidate.mjs). */
import { candidateFolder, loadBench } from './bench-candidate.mjs';
function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
}

const baseline = arg('baseline', '');
const candidate = arg('candidate', process.cwd());
const plan = arg('plan', '');
/* v6.6.6.8 TB-04 — ordered corrective addenda (repeatable `--addendum <md>`). */
const addenda = process.argv.flatMap((a, i) => (a === '--addendum' && process.argv[i + 1] ? [process.argv[i + 1]] : []));
const profile = arg('profile', 'full-release');
const defaultLanes = profile === 'full-release' ? 'core,hub,interact,wire,plan,ui,artifact' : 'core';
const lanes = (arg('lanes', defaultLanes) || '').split(',').map(s => s.trim()).filter(Boolean);
const onlyCases = (arg('cases', '') || '').split(',').map(s => s.trim()).filter(Boolean);
const outJson = arg('out-json', '');
const outMd = arg('out-md', '');

const bench = await loadBench();

const inputs = [
  bench.identifyInput('baseline', baseline),
  bench.identifyInput('candidate', candidate),
  bench.identifyInput('build-plan', plan),
  ...addenda.map((p, i) => ({ ...bench.identifyInput('build-plan-addendum', p), order: i + 1 })),
];

console.log(`Test Bench · profile ${profile} · lanes ${lanes.join(', ')}`);
for (const i of inputs) {
  console.log(`  ${i.role.padEnd(11)} ${i.present ? `${i.label} · ${i.bytes} B · ${i.sha256.slice(0, 12)}` : '(absent)'}`);
}
const laneHome = await candidateFolder(candidate);
console.log(`  lanes run in the candidate's folder (${laneHome.kind}${laneHome.linkedDependencies ? ', dependencies linked from the live tree' : ''}): ${laneHome.folder}`);
if (onlyCases.length) console.log(`  cases       ${onlyCases.join(', ')} only`);
console.log('  $0 deterministic · network off · live canary disarmed · AI review off\n');

/* ── §3.2/§3.3 — FREEZE THE PLAN BEFORE ANYTHING RUNS ────────────────────
   The build plan is the claim authority (§3). It is read, hashed, parsed and
   frozen into a receipt BEFORE a single lane executes, so the claims this run
   is graded against cannot be anything other than the claims in the file whose
   SHA is printed below. A missing or unparsable plan does not silently degrade
   into "no claims, therefore nothing failed": it is recorded as an integrity
   failure and the gate refuses RELEASE. */
let planReceipt = null;
let planManifest = null;
let planMarkdown = '';
let planParseError = '';
let buildContract = null;
let planDocuments = null;
if (plan && existsSync(plan)) {
  planMarkdown = readFileSync(plan, 'utf8');
  try {
    planManifest = bench.parseBuildPlanClaims(planMarkdown);
    planReceipt = await bench.freezePlanReceipt({
      path: plan,
      markdownBytes: Buffer.byteLength(planMarkdown),
      markdownSha256: inputs[2].sha256,
      manifest: planManifest,
    });
    const omissions = bench.verifyParserCompleteness(planMarkdown, planManifest);
    if (omissions.length) {
      console.error('\n  Refusing to run: the claim parser did not read the whole plan.');
      for (const o of omissions) console.error(`    - ${o}`);
      process.exit(2);
    }
    console.log(`  build plan  ${planReceipt.release} · ${planManifest.claims.length} claims · plan SHA ${planReceipt.sha256.slice(0, 12)} · claim manifest ${planReceipt.claimManifestSha256.slice(0, 12)}`);
    console.log(`              ${planManifest.claims.filter(c => c.required && !c.deferredBy).length} required · ${planManifest.claims.filter(c => c.deferredBy).length} plan-authorized deferments\n`);
    /* v6.6.6.8 TB-04 — compose primary + addenda into ONE contract; grade against it. */
    if (addenda.length) {
      const parts = [{ doc: { role: 'primary', order: 0, name: inputs[2].label, sha256: inputs[2].sha256, path: plan }, manifest: planManifest }];
      planDocuments = [{ name: inputs[2].label, markdown: planMarkdown, manifest: planManifest }];
      addenda.forEach((p, i) => {
        const md = readFileSync(p, 'utf8');
        const inp = inputs[3 + i];
        const addManifest = bench.parseBuildPlanClaims(md);
        /* Completeness is verified PER DOCUMENT; texts are never concatenated
           (a merged body would have two claim appendices). */
        const missed = bench.verifyParserCompleteness(md, addManifest);
        if (missed.length) {
          console.error(`\n  Refusing to run: the claim parser did not read the whole of addendum ${i + 1} (${inp.label}).`);
          for (const o of missed) console.error(`    - ${o}`);
          process.exit(2);
        }
        parts.push({ doc: { role: 'addendum', order: i + 1, name: inp.label, sha256: inp.sha256, path: p }, manifest: addManifest });
        planDocuments.push({ name: inp.label, markdown: md, manifest: addManifest });
      });
      buildContract = bench.composeBuildContract(parts);
      planManifest = buildContract.manifest;
      console.log(`  contract    primary + ${addenda.length} addend${addenda.length === 1 ? 'um' : 'a'} · ${buildContract.overrides.length} override(s) · ${planManifest.claims.length} effective claims\n`);
    }
  } catch (error) {
    planParseError = error?.message ?? String(error);
    console.error(`\n  Build plan claim appendix could not be parsed: ${planParseError}`);
    console.error('  The run will proceed and record this as an integrity failure; it cannot be a RELEASE.\n');
  }
} else {
  console.error('\n  No build plan supplied. This run cannot be a RELEASE qualification.\n');
}

const run = bench.runLanes(
  {
    baselineVersion: inputs[0].label,
    candidateVersion: inputs[1].label,
    baselineHash: inputs[0].sha256,
    candidateHash: inputs[1].sha256,
    buildPlan: inputs[2].label,
    buildPlanHash: inputs[2].sha256,
    profile,
  },
  lanes,
  {
    cwd: laneHome.folder,
    ...(onlyCases.length ? { only: onlyCases } : {}),
    onProgress: (caseId, i, total) => process.stdout.write(`  [${i + 1}/${total}] ${caseId} … `),
  },
);

for (const r of run.results) {
  console.log(`\n  ${r.caseId}: ${r.verdict}${typeof r.exitCode === 'number' ? ` (exit ${r.exitCode})` : ''}`);
}

const version = JSON.parse(readFileSync(join(laneHome.folder, 'package.json'), 'utf8')).version;   // the candidate's version
/* Owner process checkboxes are artifact obligations, not UI behavior. Bind
   them to commands and an actually archived candidate through the existing
   identity/package authority. This does not mint behavioral evidence. */
let finalizationAssertions=[];
const processRows=planManifest?.claims.filter(c=>(c.ownerSection&&/^Qualification\s*(?:\/|and)/i.test(c.ownerSection))||c.id==='owner.24.57'||c.id==='owner.24.58')??[];
if(processRows.length){
  const {writeCandidateArchive,zipCandidateIdentity}=await import('./release-package.mjs');
  const AdmZip=(await import('adm-zip')).default;
  const {rmSync}=await import('node:fs');
  const same=bench.identifyInput('candidate',candidate).sha256===inputs[1].sha256;
  const blocking=bench.releaseManifest(version)?.releaseBlocking??[];
  const suiteResults=run.results.filter(r=>r.caseId.startsWith('suite:'));
  const suitesPass=blocking.length===16&&blocking.every(id=>suiteResults.some(r=>r.caseId===`suite:${id}`&&r.verdict==='PROVEN'&&r.assertions?.length));
  const corePassed=id=>run.results.some(r=>r.caseId===id&&r.verdict==='PROVEN'&&r.exitCode===0);
  const auditPath=arg('development-audit','docs/qualification/development-audit.json');
  let audit=null;try{audit=JSON.parse(readFileSync(auditPath,'utf8'));}catch{}
  const targetedPass=!!audit?.targetedChecks?.length&&audit.targetedChecks.every(c=>c.exitCode===0&&existsSync(c.log));
  mkdirSync('.locai',{recursive:true});const archivePath='.locai/candidate-identity-check.zip';
  let archiveMatch=false,clean=false,archiveIdentity=null;
  try{writeCandidateArchive(laneHome.folder,archivePath);archiveIdentity=zipCandidateIdentity(archivePath);archiveMatch=same&&archiveIdentity.sha256===inputs[1].sha256&&archiveIdentity.fileCount===inputs[1].fileCount;
    clean=new AdmZip(archivePath).getEntries().every(e=>!/(^|\/)(?:\.git|node_modules|\.locai|\.cache|\.DS_Store)(?:\/|$)|(?:^|\/)\.env(?:\.|$)|\.tsbuildinfo$/.test(e.entryName))&&existsSync(join(laneHome.folder,'dist/index.html'));
  }finally{rmSync(archivePath,{force:true});}
  const predicates=[
    [/targeted permanent regressions pass/i,targetedPass,'Recorded targeted command receipts; corrected development failures remain in the audit.'],
    [/final typecheck passes/i,same&&corePassed('typecheck'),'Actual final typecheck command exit and unchanged candidate identity.'],
    [/(?:final full test suite passes|all 16 permanent suites pass)/i,same&&suitesPass,'All 16 populated permanent suites executed and passed on this candidate.'],
    [/production build passes/i,same&&corePassed('build')&&existsSync('dist/index.html'),'Actual production build command and dist/index.html.'],
    [/Full Release Bench promoted exact final source tree/i,process.argv.includes('--promote')&&profile==='full-release'&&same&&suitesPass&&corePassed('typecheck')&&corePassed('build'),'This Full Release --promote operation binds every executed lane to the exact source identity; alias writing remains release-gated.'],
    [/package fingerprint matches promoted candidate/i,archiveMatch,'Candidate archive recomputed with the shared package authority matches this run’s frozen candidate. Final release packaging repeats the check against the promoted alias.'],
    [/package is clean/i,clean,'Actual archive entries contain no dependencies, VCS, private workspaces, secrets or caches; built app is present.'],
    [/owner paid\/browser canaries remain explicitly pending/i,audit?.builderPaidProviderCalls===0&&audit?.browserOrDevServerStarted===false,'No paid/provider/browser smoke by builder; owner visual/live promotion and Self-Build remain pending.'],
  ];
  finalizationAssertions=processRows.map(c=>{const check=predicates.find(([pattern])=>pattern.test(c.ownerText));return{claimId:c.id,id:`release.process.${c.id}`,caseId:'build',passed:!!check?.[1],evidenceKind:'artifact',mechanism:'artifact',sourceRef:check?`actual Bench command receipts + ${auditPath} + candidate archive recomputation`:'Unrecognized process obligation',detail:check?.[2]??'No artifact check binds this owner obligation.'};});
  const build=run.results.find(r=>r.caseId==='build');if(build)build.assertions=[...(build.assertions??[]),...finalizationAssertions];
  run.finalizationArtifacts={candidateUnchanged:same,archiveIdentity,archiveMatch,clean,developmentAudit:audit};
}

/* §3/§4 — claims, deferments, owner smokes and canaries all come from the
   PARSED PLAN. There is no hand-maintained second list here any more; a claim
   the plan requires cannot be missing from qualification because nobody typed
   it into this file. */
const manifest = bench.manifestFromRun(run, {
  version,
  inputs,
  declaredCases:bench.BENCH_CASES.map(c=>({id:c.id,intendsClaims:c.id==='build'?[...(c.intendsClaims??[]),...finalizationAssertions.map(a=>a.claimId)]:c.intendsClaims})),
  planReceipt,
  planManifest,
  /* With a composed contract every document was completeness-checked on its
     own above; the effective manifest has no single source text. */
  planMarkdown: buildContract ? undefined : planMarkdown,
  planDocuments: buildContract ? planDocuments : undefined,
  ownerSmoke: ['Owner visual/live promotion pending; Self-Build remains UNEARNED.'],
  liveCanaries: [
    'Provider-facing behaviour: no paid call was made by the builder.',
  ],
  deferments: planParseError ? [] : undefined,
});

/* §14 — delta against the previous release's artifact, when one exists. */
let previous = null;
const prevPath = 'docs/qualification/v6.6.5.3-qualification.json';
if (existsSync(prevPath)) {
  try { previous = JSON.parse(readFileSync(prevPath, 'utf8')); } catch { previous = null; }
}
const delta = bench.compareManifests(previous, manifest);
/* §21 — score the build plan, not only the lanes that were written. The
   coverage now lives ON the manifest, graded from the frozen plan. */
const coverage = manifest.planCoverage;
const level = { level: manifest.qualificationLevel };
const gate = bench.evaluateReleaseGate(manifest);

/* ── RUNS ARE IMMUTABLE AND RUN-ADDRESSED ─────────────────────────────────
   The primary storage identity is the RUN, not the version. Every run writes
   `docs/qualification/runs/<runId>.json`, which is never overwritten — a
   qualification result is evidence about one execution at one moment, and a
   store keyed by version silently replaces history every time the same version
   is re-run. An unguarded earlier build did exactly that to v6.6.5.3's
   accepted artifact.

   The version-named file is a PROMOTED ALIAS: a copy taken when a run is
   chosen as the release's evidence, written only with --promote. Releases
   therefore point at a specific run rather than at whatever ran last. */
const runId = run.id;
const runDir = 'docs/qualification/runs';
const runJson = `${runDir}/${runId}.json`;
const runMd = `${runDir}/${runId}.md`;
const promote = process.argv.includes('--promote');
const aliasJson = outJson || `docs/qualification/v${version}-qualification.json`;
const aliasMd = outMd || `docs/qualification/v${version}-qualification.md`;
mkdirSync(runDir, { recursive: true });
if (existsSync(runJson)) {
  console.error(`\n  Refusing to rewrite ${runJson} — a run record is immutable.`);
  process.exit(2);
}
/* v6.6.6.8 TB-04 — the report names every contract document, its hash and
   order, and every claim override (source → overridden source). */
const manifestWithRun = buildContract
  ? { ...manifest, buildContract: { docs: buildContract.docs, overrides: buildContract.overrides, claimSources: buildContract.claimSources, contractId: buildContract.contractId } }
  : manifest;
if(run.finalizationArtifacts)manifestWithRun.finalizationArtifacts=run.finalizationArtifacts;
manifestWithRun.laneFolder={kind:laneHome.kind,linkedDependencies:laneHome.linkedDependencies};   // v6.8.7.5 Gate 10
writeFileSync(runJson, `${JSON.stringify(manifestWithRun, null, 2)}\n`);
writeFileSync(runMd, bench.renderQualificationMarkdown(manifestWithRun, { inputs, delta }) + (buildContract ? `\n\n${bench.contractReportLines(buildContract).join('\n')}\n` : ''));

console.log(`\n  ${manifest.claims.filter(c => c.verdict === 'PROVEN').length} Proven · ${manifest.claims.filter(c => c.verdict === 'CONTRADICTED').length} Contradicted · ${manifest.ownerSmoke.length} Owner Smoke · ${manifest.liveCanaries.length} Live Canary`);
console.log(`  +${delta.newlyProven.length} newly proven · ${delta.regressions.length} regressions`);
console.log(`  Plan coverage: ${coverage.accounted}/${coverage.total} accounted · ${coverage.deferred} permitted deferments · ${coverage.unaccounted.length} unaccounted`);
if (coverage.integrity?.length) {
  console.log(`  Grader integrity: ${coverage.integrity.length} failure(s) — these block RELEASE`);
  for (const i of coverage.integrity.slice(0, 8)) console.log(`    ! ${i}`);
}
console.log(`  Qualification level: ${level.level.toUpperCase()}`);
console.log(`  Release gate: ${gate.ok ? 'PASS' : 'FAIL'}`);
for (const r of gate.reasons.slice(0, 12)) console.log(`    - ${r}`);
if (gate.reasons.length > 12) console.log(`    … and ${gate.reasons.length - 12} more`);
console.log(`\n  wrote ${runJson}`);
console.log(`  wrote ${runMd}`);

if (promote) {
  /* Promotion is deliberate and only ever copies a run that PASSED its gate:
     an alias pointing at a failed run would read as release evidence. */
  if (!gate.ok) {
    console.error('  Refusing to promote: this run did not pass its release gate.');
    if (level.level === 'checkpoint') {
      console.error('  This is a CHECKPOINT qualification — real lanes, real evidence, stored immutably.');
      console.error('  Release-level promotion needs every required plan claim accounted for.');
    }
    process.exit(1);
  }
  mkdirSync(dirname(aliasJson), { recursive: true });
  writeFileSync(aliasJson, `${JSON.stringify(manifestWithRun, null, 2)}\n`);
  writeFileSync(aliasMd, bench.renderQualificationMarkdown(manifestWithRun, { inputs, delta }));
  /* §22 — the promoted file carries the MANIFEST ONLY. Every surface derives
     its summary from it with `qualificationSummaryFrom`; nothing is counted
     here a second time. */
  const summarySource = `/* Generated by scripts/bench-run.mjs from ${aliasJson}; do not hand-edit. */\nexport const QUALIFICATION_MANIFEST = ${JSON.stringify(manifestWithRun, null, 2)} as const;\n`;
  writeFileSync('src/data/qualificationSummary.ts', summarySource);
  console.log(`  promoted → ${aliasJson}`);
  console.log(`  promoted → ${aliasMd}`);
  console.log('  promoted → src/data/qualificationSummary.ts');
  mkdirSync('dist/qualification',{recursive:true});writeFileSync(`dist/qualification/v${version}-qualification.json`,`${JSON.stringify(manifestWithRun,null,2)}\n`);
} else {
  console.log(`  (not promoted — pass --promote to make this run v${version}'s release evidence)`);
}

/* The gate decides the exit code, so packaging cannot proceed past a failure
   by ignoring output nobody read. */
process.exit(gate.ok ? 0 : 1);
