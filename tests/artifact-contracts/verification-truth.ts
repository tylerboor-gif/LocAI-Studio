import '../support/setup';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {validateAcceptanceScript,acceptanceApprovalProblems,verifyArtifactAcceptance,bindBlindScripts,verifierOrderContract,hostScriptCriteria,type AcceptanceContract} from '../../src/utils/artifactAcceptance';
import {checkInteractiveWeb,checkScriptSyntax} from '../../src/utils/artifactChecks';
import {composeSrcdoc,contentHashOf} from '../../src/utils/interactiveArtifact';
import {installEmulatedBrowser} from '../support/emulatedBrowser';
import {proves,provesAsync,finishEvidenceSuite} from '../support/evidence';
const by={provider:'fixture',model:'independent-verifier',at:1,artifactSeen:false as const};
const contract=(script:any[],statement='One count readout exists'):AcceptanceContract=>({schema:1,goal:'Native offline artifact',generatedBy:by,scriptProvenance:by,criteria:[{id:'count',statement,verification:'Observe DOM state',evidenceKind:'structural',required:true,mechanism:'host-script',script}]});
const files=['index.html','style.css','app.js'].map(name=>({name,text:readFileSync('tests/support/fixtures/tesseract-owner/'+name,'utf8')}));
const exported=JSON.parse(readFileSync('tests/support/fixtures/tesseract-owner/locai.job.json','utf8'));
proves({claim:'artifact.expectation_contract',id:'VV-T1.typed_preapproval',evidence:'production-behavior',sourceRef:'validateAcceptanceScript → acceptanceApprovalProblems → bindBlindScripts'},()=>{
 for(const [property,expected] of [['count','1'],['count',-1],['count',1.2],['count',Infinity],['checked','true'],['text',1],['value',false],['attribute',true]])assert.throws(()=>validateAcceptanceScript([{op:'assert',selector:'#counts',property,expected,attribute:'width'}],'bad'));
 for(const [property,expected] of [['count',1],['count',0],['checked',true],['text','1'],['value','x'],['attribute','600']])assert.equal(validateAcceptanceScript([{op:'assert',selector:'#counts',property,expected,attribute:'width'}],'good').length,1);
 assert.ok(acceptanceApprovalProblems(exported.acceptance.contract).some(p=>/count expects/.test(p)),'real exported approved string counts are rejected for new approval');
 const c=contract([{op:'assert',selector:'#counts',property:'count',expected:1}]);const order=verifierOrderContract(hostScriptCriteria(c));const bound=bindBlindScripts({...c,criteria:c.criteria.map(({script,...rest})=>rest)},{scripts:[{steps:c.criteria[0].script}]},by,order);assert.equal(bound.criteria[0].id,'count');assert.equal(bound.scriptProvenance?.verifierOrder?.fingerprint,order.fingerprint);
});
proves({claim:'artifact.expectation_contract',id:'VV-T2.original_and_repaired_file_contract',evidence:'production-behavior',sourceRef:'checkInteractiveWeb + composeSrcdoc on exact captured revision 3 + documented head-placement fixture'},()=>{
 const before=contentHashOf(files);// Revision 2 bytes were not exported. This variant tests the documented head placement only.
 const original=files.map(f=>f.name==='index.html'?{...f,text:f.text.replace('  <link rel="stylesheet" href="style.css">\n','').replace('</head>','  <link rel="stylesheet" href="style.css">\n</head>')}:f);
 for(const revision of [original,files]){assert.ok(checkInteractiveWeb({files:revision}).every(r=>r.passed));const preview=composeSrcdoc(revision);assert.match(preview,/style data-locai-inline="style.css"/);assert.doesNotMatch(preview,/<link[^>]*href="style.css"/);assert.match(preview,/script data-locai-inline="app.js"/);}
 assert.ok(checkInteractiveWeb({files:files.filter(f=>f.name!=='style.css')}).some(r=>!r.passed&&r.target==='style.css'));
 const broken=files.map(f=>f.name==='index.html'?{...f,text:f.text.replace('href="style.css"','href="missing.css"')}:f);assert.ok(checkInteractiveWeb({files:broken}).some(r=>!r.passed&&r.target==='missing.css'));
 assert.equal(contentHashOf(files),before,'oracle checks never edit original bytes');
});
await provesAsync({claim:'artifact.expectation_contract',id:'VV-T1.real_observer_mismatch_and_invalid',evidence:'production-behavior',sourceRef:'verifyArtifactAcceptance → actual production observer, emulated DOM; no live browser claim'},async()=>{
 const browser=installEmulatedBrowser();try{
  const run=(c:AcceptanceContract)=>verifyArtifactAcceptance({contract:c,files,entry:'index.html',artifactFingerprint:contentHashOf(files),contractFingerprint:'typed-fixture',deps:{} as never});
  assert.equal((await run(contract([{op:'assert',selector:'#counts',property:'count',expected:1}])))[0].status,'PASS');
  const failed=(await run(contract([{op:'assert',selector:'#counts',property:'count',expected:2}])))[0];assert.equal(failed.status,'FAIL');assert.equal(failed.observations?.[0].observed,1);
  assert.equal((await run(contract([{op:'assert',selector:'#counts',property:'count',expected:'1'}])))[0].status,'INVALID');
  assert.equal((await run(contract([{op:'assert',selector:"link[href='style.css']",property:'count',expected:1}])))[0].status,'INVALID');
  assert.equal((await run(contract([{op:'assert',selector:"style[data-locai-inline='style.css']",property:'count',expected:1}])))[0].status,'PASS');
  assert.equal((await run(contract([{op:'assert',selector:'[',property:'count',expected:0}])))[0].status,'INVALID');
 }finally{browser.restore();}
});
await provesAsync({claim:'artifact.expectation_contract',id:'VV-T3.motion_never_label_pass',evidence:'production-behavior',sourceRef:'verifyArtifactAcceptance observability preflight; no DOM-label proxy for motion'},async()=>{
 const c=contract([{op:'assert',selector:'#playPause',property:'text',expected:'Pause'}],'Canvas rotation continues until Pause freezes pixels');
 const r=(await verifyArtifactAcceptance({contract:c,files,entry:'index.html',artifactFingerprint:contentHashOf(files),deps:{} as never}))[0];assert.equal(r.status,'UNVERIFIED');assert.match(r.detail,/Labels|pixels|movement/);assert.equal(r.observations,undefined);
});
proves({claim:'artifact.expectation_contract',id:'VV-T3.real_parser_no_execution',evidence:'production-behavior',sourceRef:'checkScriptSyntax → Acorn pure parser; valid module, broken source, never executes'},()=>{
 (globalThis as any).__parserExecuted=false;assert.equal(checkScriptSyntax('globalThis.__parserExecuted=true;','x.js').passed,true);assert.equal((globalThis as any).__parserExecuted,false);
 assert.equal(checkScriptSyntax('const x = ;','broken.js').passed,false);assert.equal(checkScriptSyntax('import x from "./x.js"; export default await x;','module.mjs').passed,true);assert.equal(checkScriptSyntax('return 1;','classic.js').passed,false,'top-level return is invalid in a real script');
});
finishEvidenceSuite('Typed host verification, captured Tesseract assembly and observability limits · zero paid calls');
