import '../support/setup';
import {strict as assert} from 'node:assert';
import {readFileSync,mkdtempSync,copyFileSync,writeFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {parseBuildPlanClaims,verifyParserCompleteness,PLAN_CLAIM_PARSER_VERSION} from '../../src/utils/bench/planClaims';
import {composeBuildContract} from '../../src/utils/bench/buildContract';
import {proves,finishEvidenceSuite} from '../support/evidence';

const plan='docs/build-contract/LocAI_v6_7_9_1_HUB_ECONOMIC_RECOVERY_PRODUCT_POLISH_CORRECTIVE_BUILD_PLAN_AMENDED_2026-10-06.md',supplement='docs/build-contract/LocAI_v6_7_9_1_OWNER_VERIFICATION_SUPPLEMENT_2026-10-06.md';
const primary=readFileSync(plan,'utf8'),addendum=readFileSync(supplement,'utf8'),sha=(text:string)=>createHash('sha256').update(text).digest('hex');
proves({claim:'bench.parser_completeness',id:'amended.frozen_55_plus_4_no_omission',evidence:['production-behavior','artifact'],sourceRef:'exact frozen amended plan → production strict authoring-list normalization/parser → independent original-fence recount → ordered build contract'},()=>{
 assert.equal(sha(primary),'e97bfb6555db92290e9cc4f2d277d1ba99ed47cf578b75d0afbaea0bb3ac07e8');assert.equal(sha(addendum),'f517ac03aab50ecc94cca450b0df00d17433670fc305e4f58b72799fa88e5044');
 const manifest=parseBuildPlanClaims(primary);assert.equal(manifest.release,'6.7.9.1');assert.equal(manifest.claims.length,55);assert.ok(manifest.claims.every(c=>c.required));assert.equal(manifest.parserVersion,PLAN_CLAIM_PARSER_VERSION);assert.deepEqual(verifyParserCompleteness(primary,manifest),[]);
 const raw=[...primary.matchAll(/^\s*- id: ([\w.]+)$/gm)].map(m=>m[1]);assert.deepEqual(manifest.claims.map(c=>c.id),raw,'all 11 + 30 + 14 declarations retain source order');for(const c of manifest.claims)assert.equal(primary.split('\n')[c.line-1].trim(),'- id: '+c.id);
 const contract=composeBuildContract([{doc:{role:'primary',order:0,name:basename(plan),sha256:sha(primary)},manifest},{doc:{role:'addendum',order:1,name:basename(supplement),sha256:sha(addendum)},manifest:parseBuildPlanClaims(addendum)}]);assert.equal(contract.manifest.claims.length,59);assert.equal(contract.overrides.length,0);assert.deepEqual(contract.docs.map(d=>d.sha256),[sha(primary),sha(addendum)]);
 const dropped={...manifest,claims:manifest.claims.slice(1)};assert.ok(verifyParserCompleteness(primary,dropped).some(s=>s.includes('omitted')||s.includes('not parsed')));
 const weakened={...manifest,claims:manifest.claims.map((c,i)=>i===0?{...c,required:false}:c)};assert.ok(verifyParserCompleteness(primary,weakened).some(s=>s.includes('must remain required')));
});
proves({claim:'bench.parser_completeness',id:'amended.authoring_ambiguity_and_weakening_rejected',evidence:'production-behavior',sourceRef:'production parser refuses additional YAML authorities, duplicate IDs and unsupported authoring grammar'},()=>{
 const fence=(body:string)=>'```yaml\n'+body+'\n```';const normal='release: "1.2.3"\nschema: "locai-build-claims-v1"\nclaims:\n  - id: fixture.primary\n    required: true\n    evidence: [artifact]';const authored='additional_required_claims:\n  - id: fixture.additional\n    evidence: [production-behavior]';
 const good=fence(authored)+'\n'+fence(normal);assert.deepEqual(parseBuildPlanClaims(good).claims.map(c=>c.id),['fixture.additional','fixture.primary']);
 assert.throws(()=>parseBuildPlanClaims(fence(normal)+'\n'+fence(normal)),/Exactly one/);
 assert.throws(()=>parseBuildPlanClaims(fence(authored)),/Exactly one/);
 assert.throws(()=>parseBuildPlanClaims(good+'\n'+fence('unrelated: true')),/Exactly one/);
 assert.throws(()=>parseBuildPlanClaims(good.replace('fixture.additional','fixture.primary')),/duplicate claim/);
 for(const extra of ['    required: false','    required: true','    resolution: OWNER_SMOKE','    deferred_by: "skip"','    unexpected: value','\tmalformed: true'])assert.throws(()=>parseBuildPlanClaims(fence(normal)+'\n'+fence(authored+'\n'+extra)),/only id and evidence|tabs/);
 assert.throws(()=>parseBuildPlanClaims(fence(normal)+'\n'+fence(authored.replace('production-behavior','invented-kind'))),/not a known evidence kind/);
 assert.throws(()=>parseBuildPlanClaims(fence(normal)+'\n```yaml\n'+authored),/never closed/);
 assert.throws(()=>parseBuildPlanClaims(fence(normal+'\n    required: false')),/duplicate claim key/);
 assert.throws(()=>parseBuildPlanClaims(fence(normal)+'\n'+fence(authored+'\n    evidence: [artifact]')),/duplicate claim key/);
 assert.throws(()=>parseBuildPlanClaims(fence(normal)+'\n'+fence(' '+authored)),/top-level authoring list/);
});
proves({claim:'bench.build_contract',id:'amended.cli_grades_exact_59_claim_contract',evidence:'artifact',sourceRef:'actual bench-run CLI on exact frozen primary/addendum bytes → targeted no-lane UNQUALIFIED report, ordered SHA inputs; never promotion'},()=>{
 const dir=mkdtempSync(join(tmpdir(),'locai-amended-contract-'));
 try{
  writeFileSync(join(dir,'package.json'),JSON.stringify({name:'amended-contract-fixture',version:'6.7.9.1'}));copyFileSync(plan,join(dir,'primary.md'));copyFileSync(supplement,join(dir,'supplement.md'));
  const run=spawnSync(process.execPath,[resolve('scripts/bench-run.mjs'),'--plan','primary.md','--addendum','supplement.md','--profile','targeted','--lanes','none','--candidate','.'],{cwd:dir,encoding:'utf8',timeout:60000});
  assert.match(run.stdout,/59 effective claims/,run.stdout+'\n'+run.stderr);assert.doesNotMatch(run.stdout+run.stderr,/could not be parsed|parser did not read the whole/);assert.notEqual(run.status,0,'no-lane probe cannot qualify or promote the release');
  const runs=join(dir,'docs/qualification/runs'),report=JSON.parse(readFileSync(join(runs,readdirSync(runs).find(f=>f.endsWith('.json'))!),'utf8'));
  assert.equal(report.planCoverage.claims.length,59);assert.deepEqual(report.buildContract.docs.map((d:any)=>d.sha256),[sha(primary),sha(addendum)]);assert.equal(report.planCoverage.authority.parserVersion,PLAN_CLAIM_PARSER_VERSION);
  assert.ok(report.inputs.some((i:any)=>i.role==='build-plan-addendum'&&i.order===1&&i.sha256===sha(addendum)));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
finishEvidenceSuite('Frozen amended claim normalization · original 55 + supplemental 4, no omitted or weakened authority');
