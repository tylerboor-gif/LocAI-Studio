import {execFileSync} from 'node:child_process';
import '../support/setup';
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync} from 'node:fs';
import {APP_VERSION} from '../../src/types';
import {parseBuildPlanClaims,verifyParserCompleteness} from '../../src/utils/bench/planClaims';
import {releaseManifest,PERMANENT_SUITES} from '../../src/utils/bench/suites';
import {SUITE_INTENT} from '../../src/utils/bench/planIntent';
import {proves,finishEvidenceSuite} from '../support/evidence';
proves({claim:'v6842.engineering_handoff',id:'v6842.handoff.baseline_authority_registration_and_candidate_truth',evidence:'artifact',mechanism:'artifact',sourceRef:'Frozen owner contract + verified parent receipts + current version manifest + unchanged authority hashes'},()=>{
 const HISTORICAL_VERSION='6.8.4.2';assert.equal(APP_VERSION,'6.8.4.3');assert.equal(JSON.parse(readFileSync('package.json','utf8')).version,APP_VERSION);
 const lock=JSON.parse(readFileSync('package-lock.json','utf8'));assert.equal(lock.version,APP_VERSION);assert.equal(lock.packages[''].version,APP_VERSION);
 const binding=JSON.parse(readFileSync('docs/build-contract/v6.8.4.2/gate-a/BASELINE_BINDING.json','utf8'));
 assert.equal(binding.baseline_qualified_source_sha,'c856114b522517e9fb75e5ab96e066ea7be484b5');assert.equal(binding.baseline_qualified_tree_sha,'9a6908905f7991457a183034a4670bee8b6cc7e5');assert.equal(binding.baseline_grid_result.executed,248);assert.equal(binding.baseline_grid_result.passed,248);
 assert.equal(createHash('sha256').update(readFileSync(binding.baseline_qualification_report_path)).digest('hex'),binding.baseline_qualification_report_sha256);
 const preserved=JSON.parse(readFileSync('docs/build-contract/v6.8.4.2/PRESERVED_AUTHORITY_HASHES.json','utf8'));
 for(const [path,sha]of Object.entries(preserved)){
  const r1Path='docs/build-contract/v6.8.4.2/r1/HYDRATION_SOURCE_BINDING.json';
  if(path==='src/utils/durableBudget.ts'&&existsSync(r1Path)){
   const binding=JSON.parse(readFileSync(r1Path,'utf8'));assert.equal(binding.parent,'2f0bd88db559c416f338e82704b077284c0820a6');assert.equal(binding.previousSha256,sha);assert.equal(binding.authorizedFile,path);assert.equal(createHash('sha256').update(readFileSync(binding.contract)).digest('hex'),binding.contractSha256);assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'),binding.correctedSha256,'R1 exact hydration correction');
  }else assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'),sha,'preserve frozen contract and authority '+path);
 }
 const text=readFileSync('docs/build-contract/V6_8_4_2_QUALIFICATION_CLAIM_DELTA.md','utf8'),claims=parseBuildPlanClaims(text);assert.equal(claims.release,HISTORICAL_VERSION);assert.equal(claims.claims.length,11);assert.ok(claims.claims.every(c=>c.required));assert.deepEqual(verifyParserCompleteness(text,claims),[]);
 const declared=new Set(Object.values(SUITE_INTENT).flat());for(const c of claims.claims)assert.ok(declared.has(c.id),'permanent suite declares '+c.id);
 const manifest=releaseManifest(HISTORICAL_VERSION)!;assert.ok(manifest);assert.equal(manifest.releaseBlocking.length,17);assert.deepEqual([...manifest.releaseBlocking].sort(),PERMANENT_SUITES.map(s=>s.id).sort());for(const path of manifest.newRegressions)assert.ok(existsSync(path),path);
 assert.deepEqual([...releaseManifest(APP_VERSION)!.releaseBlocking].sort(),PERMANENT_SUITES.map(s=>s.id).sort(),'current candidate retains all permanent blockers');
 for(const name of ['BUILD_STATE.md','RESUME.md']){const live=readFileSync(name,'utf8');const frozen=execFileSync('git',['show',`3eabef2ffdb08d1f19dcefb2d210961e829a6ead:${name}`],{encoding:'utf8'});assert.ok(live.endsWith(frozen),'complete R2 checkpoint retained verbatim');assert.match(live.split('\n# ')[0],/6\.8\.4\.3/);const current=frozen.split('\n# ')[0];assert.match(current,/6\.8\.4\.2/);assert.match(current,/CORRECTIVE REISSUE R2/);assert.match(current,/OWNER REVIEW PENDING/);assert.match(current,/R1 QUALIFICATION FAILED permanently/);assert.match(current,/INDEPENDENT QUALIFICATION PENDING/);assert.match(current,/NOT OFFICIALLY RELEASED/);}
 assert.match(readFileSync('docs/build-contract/v6.8.4.2/gate-f/CHECKPOINT.md','utf8'),/ARCHIVE MIGRATION NOT AUTHORIZED/);
});
finishEvidenceSuite('Engineering candidate contract only; independent qualification and owner visuals remain pending');
