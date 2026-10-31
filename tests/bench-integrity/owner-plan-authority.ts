import {historicalBytes} from '../../scripts/historical-evidence.mjs';
import '../support/setup';
import { APP_VERSION } from '../../src/types';
import {strict as assert} from 'node:assert';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseBuildPlanClaims,verifyParserCompleteness} from '../../src/utils/bench/planClaims';
import {ownerAcceptanceRows} from '../../src/utils/bench/ownerChecklist';
import {freezePlanReceipt,canonicalClaimText} from '../../src/utils/bench/receipts';
import {PERMANENT_SUITES,releaseManifest} from '../../src/utils/bench/suites';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const path='docs/build-contract/LocAI_v6_7_4_COST_AUTHORITY_EXECUTION_SOURCE_NAVIGATION_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-02.md';
const owner=readFileSync(path,'utf8');
await provesAsync({claim:['owner.10.01','owner.10.02'],id:'bench.frozen_owner_requirements_not_builder_changelog',evidence:['production-behavior','artifact'],sourceRef:'parseBuildPlanClaims owner acceptance parser → independent completeness → frozen receipt hashes'},async()=>{
 const parsed=parseBuildPlanClaims(owner),rows=ownerAcceptanceRows(owner);assert.equal(parsed.release,'6.7.4');assert.equal(parsed.claims.length,rows.length);assert.equal(parsed.claims.length,77);assert.equal(parsed.claims.filter(c=>c.required).length,77);assert.deepEqual(verifyParserCompleteness(owner,parsed),[]);assert.equal(parsed.claims[0].ownerText,rows[0].text);
 const omitted={...parsed,claims:parsed.claims.filter(c=>c.id!=='owner.03.04')};assert.ok(verifyParserCompleteness(owner,omitted).length);const optional={...parsed,claims:parsed.claims.map(c=>c.id==='owner.03.04'?{...c,required:false}:c)};assert.ok(verifyParserCompleteness(owner,optional).length);
 const changelog='# Builder summary\nOmitted execution retry from the release notes.';assert.throws(()=>parseBuildPlanClaims(changelog));assert.equal(parseBuildPlanClaims(owner+'\n'+changelog).claims.length,77);
 const indented=owner.replace('## Canonical pricing / hard ceiling','## Canonical pricing / hard ceiling\n  - [ ] Additional indented owner obligation.');assert.throws(()=>parseBuildPlanClaims(indented),/Malformed owner acceptance checkbox/,'unhandled owner checkbox syntax fails closed');
 const altered=owner.replace('Retry import does not rerun paid provider work.','Retry import may rerun provider work.');assert.notEqual(canonicalClaimText(parseBuildPlanClaims(altered)),canonicalClaimText(parsed));const receipt=await freezePlanReceipt({path,markdownBytes:Buffer.byteLength(owner),markdownSha256:'a'.repeat(64),manifest:parsed});assert.equal(receipt.parserVersion,'locai-owner-acceptance-parser-1');assert.equal(receipt.claims.length,77);assert.equal(receipt.claims[18].ownerText,parsed.claims[18].ownerText);
});
const currentPath='docs/build-contract/LocAI_v6_7_8_HUB_RELIABILITY_ALIBABA_PROVIDER_ACCOUNTS_CORRECTIVE_CLOSURE_BUILD_PLAN_2026-10-04.md';
await provesAsync({claim:undefined as never,id:'bench.historical_v678_owner_checklist_complete',evidence:'artifact',mechanism:'artifact',sourceRef:'Frozen v6.7.8 owner checklist → parser + independent completeness'},async()=>{
 const text=readFileSync(currentPath,'utf8'),parsed=parseBuildPlanClaims(text),rows=ownerAcceptanceRows(text);assert.equal(parsed.release,'6.7.8');assert.equal(rows.length,58);assert.equal(parsed.claims.length,58);assert.equal(parsed.claims.filter(c=>c.required).length,58);assert.deepEqual(verifyParserCompleteness(text,parsed),[]);assert.equal(parsed.claims.filter(c=>c.evidence.includes('artifact')).length,2);
 assert.ok(verifyParserCompleteness(text,{...parsed,claims:parsed.claims.filter(c=>c.id!=='owner.24.03')}).length);assert.ok(verifyParserCompleteness(text,{...parsed,claims:parsed.claims.map(c=>c.id==='owner.24.03'?{...c,required:false}:c)}).length);
});
await provesAsync({claim:undefined as never,id:'bench.current_v679_frozen_plan_complete',evidence:'artifact',mechanism:'artifact',sourceRef:'Frozen v6.7.9 bytes → canonical parser → all 29 required claims'},async()=>{
 const bytes=readFileSync('docs/build-contract/LocAI_v6_7_9_HUB_PRODUCT_TRUTH_STERLING_CLOSURE_BUILD_PLAN_2026-10-05.md');const parsed=parseBuildPlanClaims(bytes.toString());assert.equal(createHash('sha256').update(bytes).digest('hex'),'fa9f9f166c85bb3fa08cb930fe0867db66a030cddaf4d97b4e14d16236504901');assert.equal(parsed.release,'6.7.9');assert.equal(parsed.claims.length,29);assert.equal(parsed.claims.filter(c=>c.required).length,29);assert.equal(new Set(parsed.claims.map(c=>c.id)).size,29);assert.deepEqual(verifyParserCompleteness(bytes.toString(),parsed),[]);
});
const packageVersion=JSON.parse(readFileSync('package.json','utf8')).version;
const currentVersionTag=APP_VERSION.replaceAll('.','_');
const currentChangelog=`docs/V${currentVersionTag}_CHANGELOG.md`;
const currentReleaseDocs=[
 'BUILD_STATE.md','RESUME.md','docs/LocAI_START_HERE.md',
 currentChangelog,`docs/V${currentVersionTag}_ISSUE_STATUS.md`,
 // Current handoff is authoritative; new qualification output stays external to the frozen historical vault.
 `docs/build-contract/v${APP_VERSION}/HANDOFF.md`,
 ...(existsSync(`docs/qualification/v${APP_VERSION}/r1.1/README.md`)?[`docs/qualification/v${APP_VERSION}/r1.1/README.md`]:[]),
].map(path=>({path,text:readFileSync(path,'utf8')}));
const historicalReleaseDocs=[
 ['docs/V6_8_3_3_CHANGELOG.md','6.8.3.3'],
 ['docs/V6_8_3_3_ISSUE_STATUS.md','6.8.3.3'],
 ['docs/V6_8_3_3_OWNER_SMOKE.md','6.8.3.3'],
 ['docs/V6_8_3_4_CHANGELOG.md','6.8.3.4'],
 ['docs/V6_8_3_4_ISSUE_STATUS.md','6.8.3.4'],
 ['docs/V6_8_3_4_OWNER_SMOKE.md','6.8.3.4'],
 ...(['docs/V6_8_3_5_CHANGELOG.md','docs/V6_8_3_5_ISSUE_STATUS.md','docs/qualification/v6.8.3.5/r1.1/README.md'].map(path=>[path,'6.8.3.5'])),
].map(([path,version])=>({path,version,text:readFileSync(path,'utf8')}));
const supportingMasterDocs=['docs/LocAI_HISTORY.md','docs/LocAI_ARCHITECTURE.md','docs/LocAI_CONTRACTS.md','docs/LocAI_CODEMAP.md'].map(path=>({path,text:readFileSync(path,'utf8')}));
await provesAsync({claim:['owner.10.09','owner.10.10','release.build_state_truth'],id:'release.master_docs_and_version_artifacts',evidence:'artifact',mechanism:'artifact',sourceRef:'master project docs + package.json + APP_VERSION + current release manifest + frozen historical owner/version authority + BUILD_STATE release truth'},async()=>{
 assert.equal(packageVersion,APP_VERSION,'package version must match source version authority');
 const currentManifest=releaseManifest(APP_VERSION);assert.ok(currentManifest,'current source version has a release manifest');assert.equal(currentManifest.version,APP_VERSION);
 assert.deepEqual([...currentManifest.releaseBlocking].sort(),PERMANENT_SUITES.map(s=>s.id).sort(),'current release blocks on every permanent suite');
 const frozen=readFileSync('docs/build-contract/LocAI_v6_8_2_3_FINAL_STABILIZATION_RADIAL_DISCOVERY_BUILD_PLAN_2026-10-09.md');assert.equal(createHash('sha256').update(frozen).digest('hex'),'09e055542401192cb00a096046882d562df0712f4c5ccc3c91861fd46aa6abe7');
 const currentPlan=readFileSync('docs/build-contract/LocAI_v6_8_3_2_SOURCE_ANNOTATED_EFFICIENCY_ECONOMICS_EVIDENCE_AND_TAI_STAGE_BUILD_PLAN_2026-10-11.md');assert.equal(createHash('sha256').update(currentPlan).digest('hex'),'9a56c3f443212dbdc8b95eaf51d5db4f8d0c5c0a857da958009691e703a844ae');
 const v6833Plan=readFileSync('docs/build-contract/LocAI_v6.8.3.3_GITHUB_NATIVE_DEBT_CLOSURE_GOVERNOR_RESET_RADIAL_PREVIEW_SOURCE_AUDITED_BUILD_PLAN_2026-10-12.md');assert.equal(createHash('sha256').update(v6833Plan).digest('hex'),'5daa2cc347ae74ed89d0df8aa18c372487aa2309b20823a0f70d8348e43bc829');
 const state=currentReleaseDocs.find(d=>d.path==='BUILD_STATE.md')!.text;const nextHeading=state.indexOf('\n# ',1);const currentState=nextHeading<0?state:state.slice(0,nextHeading);const historicalState=historicalBytes('BUILD_STATE.md').toString('utf8');
 assert.ok(currentState.includes(APP_VERSION),'current BUILD_STATE section names the source version');
 assert.match(currentState,/(?:GATE [A-F] REVIEW HOLD|SOURCE READY FOR QUALIFICATION|SOURCE QUALIFIED|READY FOR BASELINE INTEGRATION|INTEGRATED DEVELOPMENT BASELINE|QUALIFICATION FAILED|QUALIFICATION IN PROGRESS|QUALIFICATION BLOCKED)/i,'current BUILD_STATE records the explicit candidate/qualification disposition');
 if(/SOURCE QUALIFIED|FULL DETERMINISTIC QUALIFICATION PASS/i.test(currentState))assert.match(currentState,/OWNER ACCEPTED/i,'qualified source requires explicit owner acceptance');
 else assert.match(currentState,/OWNER.*(?:PENDING|ACCEPTED)/i,'pre-qualification owner state remains explicit');
 assert.match(currentState,/NOT (?:OFFICIALLY )?RELEASED/i,'current source is not described as an official release');
 assert.match(historicalState,/OWNER ACCEPTED/,'preserve independent historical owner-acceptance evidence at its pinned source');
 assert.doesNotMatch(state,/A0 (?:PASS|passed)|Self-Build (?:PASS|passed|complete)|live smoke passed/i,'no unearned production or live-smoke claim');
 assert.match(historicalState,/212 passed, 4 failed/i,'preserve historical v6.8.3.3 qualification result outside the current release record');
 const truthful=(text:string)=>{assert.doesNotMatch(text,/production (?:version )?(?:still |remains? )6\.7\.9(?:\.1)?(?![\d.])|promotion\/package (?:remain |remains )?unearned|CURRENT NEXT:/i);};truthful(currentState);
 for(const contradiction of ['Production remains 6.7.9','promotion/package remain unearned','CURRENT NEXT: builder implementation work'])assert.throws(()=>truthful(currentState+'\n## Later current state\n'+contradiction));
 assert.match(readFileSync('docs/archive/BUILD_STATE_v6.7.9.1_pre_corrective_closure.md','utf8'),/^# HISTORICAL CHECKPOINT LOG/);
 for(const d of currentReleaseDocs)assert.ok(d.text.includes(APP_VERSION),`${d.path} names the current release version`);
 for(const d of historicalReleaseDocs)assert.ok(d.text.includes(d.version),`${d.path} retains its own historical version identity`);
 assert.ok(supportingMasterDocs.every(d=>d.text.length>0),'supporting master documents remain present');
 const approved634=readFileSync('docs/build-contract/LocAI_v6.8.3.4_CAPABILITY_TAI_RADIAL_HUB_BUILD_PLAN_2026-10-12.md');assert.equal(createHash('sha256').update(approved634).digest('hex'),'c59a04cafb4cf5cdc9db7768ff149a0156a1cd41a520bc7d596937dd948e8ed3');
 const changelog=currentReleaseDocs.find(d=>d.path===currentChangelog)!.text;assert.match(changelog,/candidate|qualified|qualification pass/i,'current changelog records release disposition');
});
await provesAsync({claim:'bench.parser_completeness',id:'v6792.frozen_scope_complete',evidence:['production-behavior','artifact'],sourceRef:'exact frozen REV2 bytes → existing strict claim parser; all 21 named corrective claims retain required/evidence semantics'},async()=>{
 const bytes=readFileSync('docs/build-contract/LocAI_v6_7_9_2_HUB_OWNER_FLOW_CONVERSATIONAL_PARITY_BUILD_PLAN_FROZEN_2026-10-07.md');assert.equal(createHash('sha256').update(bytes).digest('hex'),'32d3db06a7ccd4e73b9069fa387d90148d733177f3af123e4d178deed0e5cda1');
 const manifest=parseBuildPlanClaims(bytes.toString());assert.equal(manifest.release,'6.7.9.2');assert.equal(manifest.claims.length,21);assert.ok(manifest.claims.every(c=>c.required));assert.deepEqual(verifyParserCompleteness(bytes.toString(),manifest),[]);
 const omitted={...manifest,claims:manifest.claims.filter(c=>c.id!=='roundtable.overview.projects_visual_sibling')};assert.ok(verifyParserCompleteness(bytes.toString(),omitted).length,'Phase 8 cannot vanish from the release contract');
});
finishEvidenceSuite('Frozen owner plan qualification authority');
