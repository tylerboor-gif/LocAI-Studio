import '../support/setup';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {parseBuildPlanClaims,verifyParserCompleteness} from '../../src/utils/bench/planClaims';
import {releaseManifest,PERMANENT_SUITES} from '../../src/utils/bench/suites';
import {SUITE_INTENT} from '../../src/utils/bench/planIntent';
import {APP_VERSION} from '../../src/types';
import {proves,finishEvidenceSuite} from '../support/evidence';
const lifecycle=(top:string)=>{const status=top.match(/^\*\*([^*]+)\*\*/m)?.[1]??top;const matches=[...status.matchAll(/QUALIFICATION (IN PROGRESS|BLOCKED|PASS)/gi)].map(m=>m[1].toUpperCase());assert.equal(matches.length,1,'current status declaration has exactly one lifecycle state');return matches[0];};
const assertLifecycle=(top:string,report:string)=>{const state=lifecycle(top);assert.ok(top.includes(APP_VERSION),'current heading identifies this version');assert.match(top,/NOT RELEASED/i,'current heading does not claim release');assert.doesNotMatch(top,/(?<!NOT )\bRELEASED\b/i,'positive RELEASE claims are forbidden');if(state==='PASS'){assert.match(report,/324 executed, 324 passed, 0 failed/i);assert.match(report,/OWNER ACCEPTED/i);}return state;};
assert.equal(lifecycle('QUALIFICATION IN PROGRESS'),'IN PROGRESS');assert.equal(lifecycle('QUALIFICATION BLOCKED'),'BLOCKED');assert.throws(()=>lifecycle('QUALIFICATION IN PROGRESS and QUALIFICATION BLOCKED'));assert.throws(()=>assertLifecycle('v6.8.5.3 QUALIFICATION BLOCKED / RELEASED','failed'));assert.throws(()=>assertLifecycle('v6.8.5.3 QUALIFICATION PASS / NOT RELEASED','324 executed, 322 passed, 2 failed'));
proves({claim:'v6842.r1.engineering_handoff',id:'r1.handoff.additive_claims_authorized_hydration_and_owner_truth',evidence:'artifact',mechanism:'artifact',sourceRef:'Frozen owner R1 contract → exact hydration source binding / permanent registration / current candidate record'},()=>{
 const HISTORICAL_VERSION='6.8.4.2';assert.equal(APP_VERSION,JSON.parse(readFileSync('package.json','utf8')).version,'current application version follows package authority');const lock=JSON.parse(readFileSync('package-lock.json','utf8'));assert.equal(lock.version,APP_VERSION);assert.equal(lock.packages[''].version,APP_VERSION);const currentManifest=releaseManifest(APP_VERSION);assert.ok(currentManifest,'current application version has a release manifest');assert.equal(currentManifest.version,APP_VERSION);const binding=JSON.parse(readFileSync('docs/build-contract/v6.8.4.2/r1/HYDRATION_SOURCE_BINDING.json','utf8'));assert.equal(binding.authorizedFile,'src/utils/durableBudget.ts');assert.equal(binding.parent,'2f0bd88db559c416f338e82704b077284c0820a6');assert.equal(createHash('sha256').update(readFileSync(binding.authorizedFile)).digest('hex'),binding.correctedSha256);assert.equal(createHash('sha256').update(readFileSync(binding.contract)).digest('hex'),binding.contractSha256);
 const owner=readFileSync(binding.contract,'utf8');assert.match(owner,/read-only fast path/);assert.match(owner,/Do not run the complete 17-suite release grid/);
 const frozen=JSON.parse(readFileSync('docs/build-contract/v6.8.4.2/PRESERVED_AUTHORITY_HASHES.json','utf8'));for(const [path,sha]of Object.entries(frozen))if(path!==binding.authorizedFile){const original=execFileSync('git',['show',`${binding.parent}:${path}`]);assert.equal(createHash('sha256').update(original).digest('hex'),sha,'preserve exact pre-R1 source and authority '+path);}
 const original=parseBuildPlanClaims(readFileSync('docs/build-contract/V6_8_4_2_QUALIFICATION_CLAIM_DELTA.md','utf8'));assert.equal(original.claims.length,11);
 const text=readFileSync('docs/build-contract/V6_8_4_2_R1_QUALIFICATION_CLAIM_DELTA.md','utf8'),r1=parseBuildPlanClaims(text);assert.equal(r1.release,HISTORICAL_VERSION);assert.equal(r1.claims.length,5);assert.ok(r1.claims.every(c=>c.required));assert.deepEqual(verifyParserCompleteness(text,r1),[]);for(const c of r1.claims)assert.ok(Object.values(SUITE_INTENT).flat().includes(c.id));
 assert.deepEqual([...releaseManifest(HISTORICAL_VERSION)!.releaseBlocking].sort(),PERMANENT_SUITES.map(s=>s.id).sort());
 for(const path of ['BUILD_STATE.md','RESUME.md']){
  const text=readFileSync(path,'utf8');
  const original=execFileSync('git',['show',`7efae6d7dd05f9db1b0d46768499a12fe7c7ba3d:${path}`],{encoding:'utf8'});
  assert.ok(text.endsWith(original),'the complete R1 checkpoint remains verbatim historical evidence');
  const r1=original.split('\n# ')[0];assert.match(r1,/CORRECTIVE REISSUE R1/);assert.match(r1,/OWNER ACCEPTANCE PENDING/);assert.match(r1,/INDEPENDENT QUALIFICATION PENDING/);assert.match(r1,/NOT OFFICIALLY RELEASED/);
  const r2=execFileSync('git',['show',`3eabef2ffdb08d1f19dcefb2d210961e829a6ead:${path}`],{encoding:'utf8'});assert.ok(text.endsWith(r2),'complete R2 checkpoint retained verbatim');const currentTop=text.split('\n# ')[0];assertLifecycle(currentTop,readFileSync('docs/qualification/v6.8.5.3/gate-f/RECOVERY-REPORT.md','utf8'));const current=r2.split('\n# ')[0];assert.match(current,/CORRECTIVE REISSUE R2/);assert.match(current,/ENGINEERING CANDIDATE/);assert.match(current,/OWNER REVIEW PENDING/);assert.match(current,/INDEPENDENT QUALIFICATION PENDING/);assert.match(current,/NOT OFFICIALLY RELEASED/);assert.match(current,/R1 QUALIFICATION FAILED permanently/);
 }
});
finishEvidenceSuite('R1 engineering authority only; no qualification promotion');
