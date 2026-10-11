import '../support/setup';
import {strict as assert} from 'node:assert';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
import {installEmulatedBrowser} from '../support/emulatedBrowser';
import {createStubRuntimeDeps} from '../../src/utils/runtimeDeps';
import {validateAcceptanceCriteria,bindBlindScripts,verifyArtifactAcceptance,acceptanceSatisfied,type AcceptanceContract} from '../../src/utils/artifactAcceptance';

// Generic unseen list/counter fixture; no chess, benchmark or subject-specific
// verifier. The same approved script is applied to working and broken artifacts.
const by={provider:'openai',model:'gpt-6.1-sol',at:1,artifactSeen:false as const};
const criteria=validateAcceptanceCriteria([{id:'AC-1',statement:'Increment updates the count and persists across reopening.',evidenceKind:'persistence',required:true,verification:'Click Increment and reopen the artifact; count remains 1.',mechanism:'host-script'}]);
const contract:AcceptanceContract=bindBlindScripts({schema:1,goal:'Build a persistent counter',criteria,generatedBy:by},{scripts:[{criterionId:'AC-1',steps:[{op:'wait',ms:20},{op:'click',selector:'#increment'},{op:'wait',ms:20},{op:'assert',selector:'#count',property:'text',expected:'1'},{op:'reload'},{op:'wait',ms:20},{op:'assert',selector:'#count',property:'text',expected:'1'}]}]},by);
const files=(broken:boolean)=>[{name:'index.html',text:`<!doctype html><html><head></head><body><output id="count">0</output><button id="increment">Increment</button><script>
let n=0;window.locaiSelfTest=()=>true;window.locai.ready.then(async()=>{n=(await window.locai.state.read())||0;document.getElementById('count').textContent=String(n);});
document.getElementById('increment').onclick=async()=>{${broken?'n=0':'n++'};document.getElementById('count').textContent=String(n);await window.locai.state.write(n);};
</script></body></html>`},{name:'locai.runtime.json',text:JSON.stringify({capabilities:['state.read','state.write']})}];

await provesAsync({claim:['hub.acceptance.generic_unseen_fixture','artifact.semantic_acceptance_behavior'],id:'acceptance.generic_observer_rejects_self_asserted_success',evidence:['production-callsite','production-behavior','artifact'],sourceRef:'verifyArtifactAcceptance → production isolated iframe observer code → real MessageChannel state host; DOM emulated, no browser'},async()=>{
 const frozen=JSON.stringify(contract);const env=installEmulatedBrowser();try{
  const good=await verifyArtifactAcceptance({contract,files:files(false),entry:'index.html',artifactFingerprint:'good-bytes',deps:createStubRuntimeDeps().deps});
  assert.equal(good[0].status,'PASS',JSON.stringify(good));assert.equal(acceptanceSatisfied(contract,good,'good-bytes'),true);assert.equal(acceptanceSatisfied(contract,good,'changed-bytes'),false);
  const bad=await verifyArtifactAcceptance({contract,files:files(true),entry:'index.html',artifactFingerprint:'bad-bytes',deps:createStubRuntimeDeps().deps});
  assert.equal(bad[0].status,'FAIL');assert.equal(bad[0].observations?.[0].observed,'0');assert.equal(acceptanceSatisfied(contract,bad,'bad-bytes'),false);
  assert.ok(env.frames>=3,'working persistence check reloads the actual artifact code');
  assert.equal(contract.scriptProvenance?.artifactSeen,false);assert.equal(JSON.stringify(contract),frozen);
 }finally{env.restore();}
});
await provesAsync({claim:'hub.acceptance.blind_executable_checks',id:'acceptance.freeze_and_bounds',evidence:'helper-unit',sourceRef:'bounded script schema and approval immutability guard; planning integration is separate'},async()=>{
 assert.throws(()=>bindBlindScripts({...contract,approvedAt:1},{scripts:[]},by),/immutable/);
 assert.throws(()=>bindBlindScripts({...contract,approvedAt:undefined},{scripts:[{criterionId:'AC-1',steps:[{op:'eval',code:'return true'}]}]},by),/unsupported/);
});
await provesAsync({claim:'hub.acceptance.goal_criteria',id:'acceptance.exact_contract_and_revision_reuse',evidence:'production-behavior',sourceRef:'verifyArtifactAcceptance caches terminal verdicts only for identical frozen contract and artifact fingerprint'},async()=>{
 const reviewContract:AcceptanceContract={schema:1,goal:'Review a fixed output',generatedBy:by,approvedAt:1,criteria:validateAcceptanceCriteria([{id:'review',statement:'The output addresses the brief.',evidenceKind:'content',verification:'Review output.',required:true,mechanism:'reviewer'}])};
 let paid=0;const review=async()=>{paid++;return {status:'PASS' as const,detail:'Observed requested content'};};const base={contract:reviewContract,files:[{name:'output.txt',text:'Requested content'}],entry:'output.txt',artifactFingerprint:'revision-1',contractFingerprint:'contract-1',deps:createStubRuntimeDeps().deps,review};
 const first=await verifyArtifactAcceptance(base);assert.equal(paid,1);
 const replay=await verifyArtifactAcceptance({...base,previousResults:first});assert.equal(paid,1);assert.deepEqual(replay,first,'original verdict and provenance preserved');
 await verifyArtifactAcceptance({...base,previousResults:first,artifactFingerprint:'revision-2'});assert.equal(paid,2,'changed bytes require new review');
 await verifyArtifactAcceptance({...base,previousResults:first,contractFingerprint:'contract-2'});assert.equal(paid,3,'changed authority cannot reuse prior verdict');
 const stopped=new AbortController();stopped.abort();const interrupted=await verifyArtifactAcceptance({...base,previousResults:first,signal:stopped.signal});assert.equal(interrupted[0].status,'BLOCKED');assert.equal(paid,3);
});
finishEvidenceSuite('Independent source-blind artifact observer · emulated DOM');
