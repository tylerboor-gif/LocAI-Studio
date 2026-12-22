// v6.7.9.1 §0B.3–§0B.7 — Runtime II provider path faked ONLY at the external network.
// artifact (reference chess) → production Runtime II host → actual Hub acceptance invokeModel →
// runHubWorkerTurn → broker / pricing / reservation → actual Kimi chat adapter + serializer →
// TEST SUBSTITUTE: globalThis.fetch → actual SSE parser → broker reconciliation / ledger →
// Runtime II receipt → artifact behaviour → independent host observer + chess oracle.
// $0, no live provider, emulated DOM (never labelled as a real browser or a live call).
import '../support/setup';
import {strict as assert} from 'node:assert';
import {role,connections,until} from '../support/fixtures';
import {ensureJobsLoaded,newJob,setJobs,getJobs,approvePlanRevision,runJob,isJobBusy,rememberHubCatalogs,type HubTask} from '../../src/utils/hub';
import {ensureProjectsLoaded,setProjects} from '../../src/utils/projectStore';
import {makeRunRoundtableSpeaker} from '../../src/utils/senders';
import {setRuntimeSandboxRunner} from '../../src/utils/runtimeContract';
import {vmRuntimeRunner} from '../support/runtimeSandbox';
import {installEmulatedBrowser} from '../support/emulatedBrowser';
import {bindBlindScripts,type AcceptanceContract} from '../../src/utils/artifactAcceptance';
import {CHESS_ARTIFACT_FILES} from '../../src/data/chessArtifact';
import {initialState,applyMove,isLegalMove} from '../../src/utils/chessValidator';
import {economicSnapshot} from '../../src/utils/durableBudget';
import {getLedger} from '../../src/utils/ledger';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import AdmZip from 'adm-zip';
import {JobOutputs} from '../../src/components/HubWorkspace';
import {listJobFiles} from '../../src/utils/jobFiles';
import {jobArtifactRecords,acceptArtifact} from '../../src/utils/hub';
import {tick} from '../support/fixtures';

const MODEL='kimi-k3';
type Mode='success'|'wrong'|'429'|'502'|'timeout'|'malformed'|'wrongschema'|'budget'|'credential'|'invalidkey';
// Same reference artifact bytes; only the opponent model id, a click trigger the emulated DOM can fire,
// and (per mode) a budget manifest or a deliberately wrong move application differ.
const chessFiles=(mode:Mode,broken:boolean)=>CHESS_ARTIFACT_FILES.map(f=>{
  let text=f.text.split('grok-4.7').join(MODEL);
  if(f.name==='locai.runtime.json'&&mode==='budget')text=text.replace('"maxSpendUsd": 0.5','"maxSpendUsd": 0.0000001');
  if(f.name==='index.html')text=text.replace('<button id="go" type="submit">','<button id="go" type="button">');
  if(f.name==='chess.js'){
    text=text.replace("form.addEventListener('submit', async function(e){ e.preventDefault();","el('go').addEventListener('click', async function(e){");
    if(broken)text=text.replace("apply(m); await save(); render(); status('Grok played '","apply({ from: m.from, to: m.to.replace('5','6') }); await save(); render(); status('Grok played '");
  }
  return {name:f.name,content:text,why:'Implement approved chess artifact'};
});
const by={provider:'fixture',model:'fixed-test-input',at:1,artifactSeen:false as const};
const contract:AcceptanceContract=bindBlindScripts({schema:1,goal:'Build a chess board where White moves and the opponent model replies through LocAI',generatedBy:by,criteria:[{id:'AC-move',statement:'After White plays e2-e4 the opponent replies through LocAI and the move list records both moves.',evidenceKind:'runtime',verification:'Click Move with e2/e4 and read the move list.',required:true,mechanism:'host-script'}]},{scripts:[{criterionId:'AC-move',steps:[{op:'wait',ms:40},{op:'click',selector:'#go'},{op:'wait',ms:300},{op:'assert',selector:'#history',property:'text',expected:'e2e4 e7e5'}]}]},by);
const REPLY={from:'e7',to:'e5',promotion:null};
const chat=(content:string)=>new Response(`data: ${JSON.stringify({choices:[{delta:{content},finish_reason:'stop'}],usage:{prompt_tokens:120,completion_tokens:12}})}\n\ndata: [DONE]\n\n`,{headers:{'content-type':'text/event-stream'}});
const providerReply=(mode:Mode):Response=>{
  if(mode==='429')return new Response(JSON.stringify({error:{message:'Rate limit reached',type:'rate_limit_error'}}),{status:429,headers:{'content-type':'application/json','retry-after':'1'}});
  if(mode==='502')return new Response(JSON.stringify({error:{message:'Bad gateway',type:'upstream_error'}}),{status:502,headers:{'content-type':'application/json'}});
  if(mode==='invalidkey')return new Response(JSON.stringify({error:{message:'Invalid API key provided',type:'authentication_error'}}),{status:401,headers:{'content-type':'application/json'}});
  if(mode==='timeout')throw new DOMException('The operation timed out.','TimeoutError');
  if(mode==='malformed')return new Response('data: {"choices":[{"delta":{"content":\n\n',{headers:{'content-type':'text/event-stream'}});
  if(mode==='wrongschema')return new Response(`data: ${JSON.stringify({result:{message:'unexpected envelope'}})}\n\ndata: [DONE]\n\n`,{headers:{'content-type':'text/event-stream'}});
  return chat(JSON.stringify(REPLY));
};
// The production typed class each raw external condition must reach (asserted from the
// receipt the production host wrote — no parallel test-only classification table).
const EXPECTED:Partial<Record<Mode,{failureClass:string;code:string;dispatches:number}>>={
  '429':{failureClass:'usage-limit',code:'provider-failed',dispatches:1},
  '502':{failureClass:'transport',code:'provider-failed',dispatches:1},
  timeout:{failureClass:'timeout',code:'timeout',dispatches:1},
  malformed:{failureClass:'provider-response',code:'provider-failed',dispatches:1},
  wrongschema:{failureClass:'provider-contract',code:'provider-failed',dispatches:1},
  budget:{failureClass:'spend-policy',code:'spend-policy',dispatches:0},
  credential:{failureClass:'credential-required',code:'model-unavailable',dispatches:0},
  invalidkey:{failureClass:'credential-required',code:'provider-failed',dispatches:1},
};

// A faster clock for the job run only: every timer and Date.now move together, so each wait keeps its full length on
// this clock (the observer still gives the page 1.5 s before FAIL) and the order of deadlines is unchanged.
const RATE=5;let ahead=0;const realNow=Date.now.bind(Date);Date.now=()=>realNow()+ahead;
async function onFastClock<T>(run:()=>Promise<T>):Promise<T>{
  const real={now:Date.now,timeout:globalThis.setTimeout,interval:globalThis.setInterval},start=realNow(),base=ahead;
  Date.now=()=>start+base+(realNow()-start)*RATE;
  globalThis.setTimeout=((fn:()=>void,ms=0,...rest:unknown[])=>real.timeout(fn,ms/RATE,...rest)) as typeof setTimeout;
  globalThis.setInterval=((fn:()=>void,ms=0,...rest:unknown[])=>real.interval(fn,ms/RATE,...rest)) as typeof setInterval;
  // Time never steps back afterwards.
  try{return await run();}finally{ahead=base+(realNow()-start)*(RATE-1);Date.now=real.now;globalThis.setTimeout=real.timeout;globalThis.setInterval=real.interval;}
}

async function runCase(mode:Mode){
  const j=newJob('Chess '+mode,'',contract.goal,{output:'job',jobCeilingUsd:5,allowUnknownSpend:false,reviewPolicy:'final-output',compactAtEnd:false,maxRepairs:mode==='wrong'?1:0,maxParallel:1} as never);
  j.roles=[role('lead','gemini','gemini-3.5-flash',{kind:'lead',canWrite:false,brief:'Plan and review',ceilingUsd:2}),role('worker','gemini','gemini-3.5-flash',{brief:'Implement the chess artifact',ceilingUsd:2}),role('opponent','kimi',MODEL,{canWrite:false,brief:'Runtime II chess opponent seat',ceilingUsd:1})];
  const task:HubTask={id:'build-chess',title:'Build chess artifact',detail:'Write index.html, chess.js, styles.css and locai.runtime.json implementing the approved chess artifact.',roleId:'worker',status:'todo',dependsOn:[],createdBy:'you',order:0,spendUsd:0,artifactExpectation:'interactive-web',checks:[{kind:'interactive-web',entry:'index.html'},{kind:'acceptance'}]};
  j.tasks=[task];j.acceptanceContract=structuredClone(contract);j.status='planned';setJobs([...getJobs(),j]);
  rememberHubCatalogs({gemini:[{id:'gemini-3.5-flash'}],kimi:[{id:MODEL}]} as never);
  assert.equal(approvePlanRevision(j.id),true);
  const runtimeWires:Array<{url:string;method:string;body:any}>=[];let hop=0;
  const old=globalThis.fetch;
  globalThis.fetch=async(input,init)=>{
    const url=String(input),body=typeof init?.body==='string'?JSON.parse(init.body):undefined;
    if(url.endsWith('/chat/completions')){runtimeWires.push({url,method:init?.method??'GET',body});return providerReply(mode);}
    assert.match(url,/\/gemini\/v1\/interactions/,'only the external provider transport is substituted');
    hop++;const s=JSON.stringify(body);let text='Artifact written.';let toolSteps:any[]|undefined;
    const continuation=/function_result|tool_result|"type":"function_call_output"/.test(s);
    if(s.includes('The crew finished'))text=JSON.stringify({outcome:'achieved',summary:'Chess complete',defects:[],checks:['Approved criteria']});
    else if(!continuation&&s.includes('Verifier repair'))toolSteps=chessFiles(mode,false).map((f,i)=>({type:'function_call',id:`repair-${i}`,name:'write_file',arguments:f}));
    else if(!continuation&&s.includes('Build chess artifact'))toolSteps=chessFiles(mode,mode==='wrong').map((f,i)=>({type:'function_call',id:`write-${i}`,name:'write_file',arguments:f}));
    const events:any[]=[{event_type:'interaction.created',interaction:{id:`fx-${mode}-${hop}`,status:'in_progress',model:'gemini-3.5-flash'}}];
    if(toolSteps)toolSteps.forEach((step,index)=>events.push({event_type:'step.start',index,step},{event_type:'step.stop',index}));
    else events.push({event_type:'step.start',index:0,step:{type:'model_output'}},{event_type:'step.delta',index:0,delta:{type:'text',text}},{event_type:'step.stop',index:0});
    events.push({event_type:'interaction.completed',interaction:{id:`fx-${mode}-${hop}`,status:toolSteps?'requires_action':'completed',usage:{total_input_tokens:100,total_output_tokens:50}}});
    return new Response(events.map(e=>`data: ${JSON.stringify(e)}\n\n`).join(''),{headers:{'content-type':'text/event-stream'}});
  };
  const conns=mode==='credential'?(connections as unknown as Array<{id:string;credentialPresent:boolean}>).map(c=>c.id==='kimi'?{...c,credentialPresent:false}:c):connections;
  const sender=makeRunRoundtableSpeaker({geminiKey:'fixture-gemini-secret',kimiKey:'fixture-kimi-secret',mcpServers:[],pendingToolCalls:{current:[]},xaiPriceFor:()=>null} as never);
  const env=installEmulatedBrowser();setRuntimeSandboxRunner(vmRuntimeRunner);
  try{
    await onFastClock(()=>runJob({runTurn:sender,getConnections:()=>conns as never,onSpend:()=>{}},j.id));
    await until(()=>!isJobBusy(j.id),'chess job settled · '+mode,40000);
  }finally{env.restore();setRuntimeSandboxRunner(null);globalThis.fetch=old;}
  return {done:getJobs().find(x=>x.id===j.id)!,runtimeWires};
}

await ensureJobsLoaded();await ensureProjectsLoaded();setProjects([]);setJobs([]);

await provesAsync({claim:['runtime.provider.network_edge_replay','runtime.provider.production_request_and_parser','runtime.provider.production_broker_and_receipt','artifact.semantic_acceptance_behavior','hub.acceptance.verifier_uses_approved_contract','qualification.deterministic_vs_live_evidence_separate','qualification.production_seam_no_proxy'],id:'runtime_edge.chess_success',evidence:['production-callsite','wire-request','production-behavior','artifact'],sourceRef:'approved runJob → acceptance → production Runtime II host → runHubWorkerTurn → broker → Kimi chat adapter/serializer → [fetch replay] → SSE parser → reconciliation/ledger → receipt → chess artifact → host observer + chess oracle'},async()=>{
  const {done,runtimeWires}=await runCase('success');
  // request truth
  assert.equal(runtimeWires.length,1,'one real serialized runtime request');const w=runtimeWires[0];
  assert.equal(w.method,'POST');assert.match(w.url,/\/chat\/completions$/);assert.equal(w.body.model,MODEL,'exact selected model id');
  assert.ok(JSON.stringify(w.body.messages).includes('You play Black'),'artifact prompt reached the provider body');
  const cap=w.body.max_tokens??w.body.max_completion_tokens;assert.equal(cap,120,`Runtime II output authority serialized: ${JSON.stringify(Object.keys(w.body))}`);
  // response truth: parsed through the production adapter, schema-valid at the host
  const ac=done.acceptanceEvidence!.filter(r=>r.criterionId==='AC-move');assert.equal(ac.length,1);assert.equal(ac[0].status,'PASS');
  const rec=ac[0].runtimeReceipts!.find(r=>r.capability==='model.invoke')!;assert.equal(rec.states.at(-1)!.state,'completed');assert.equal(rec.schemaStatus,'valid');assert.ok(rec.dispatched);assert.ok((rec.spendUsd??0)>0,'actual priced usage reached the receipt');
  // artifact truth: independent oracle agrees the applied reply is legal from the observed position
  assert.ok(isLegalMove(applyMove(initialState(),{from:'e2',to:'e4'}),REPLY),'chess oracle: replayed reply is legal');
  assert.equal(done.tasks[0].verification,'passed');
  // economic truth: canonical reservation released, one settlement, views agree, no Unknown left
  const econ=economicSnapshot({id:`hub:${done.id}:job`,ceilingUsd:5});assert.equal(econ.activeReservationUsd,0);assert.equal(econ.unresolvedCount,0);assert.equal(econ.settledKnownUsd,done.totalUsd);
  const rows=getLedger().filter(r=>r.jobId===done.id);assert.ok(Math.abs(rows.reduce((s,r)=>s+r.usd,0)-done.totalUsd)<1e-9,'ledger agrees with the job');assert.equal(rows.filter(r=>r.model===MODEL).length,1,'runtime call settled exactly once');
  // secrets never leave the transport layer
  const evidence=JSON.stringify({done,rows});assert.ok(!evidence.includes('fixture-kimi-secret')&&!evidence.includes('fixture-gemini-secret'),'no key in job, receipts or ledger');
  // deterministic replay is never labelled live
  assert.match(ac[0].boundary,/emulated DOM/);assert.doesNotMatch(ac[0].boundary,/live/i);
});

await provesAsync({claim:['artifact.provider_success_does_not_imply_artifact_success','hub.acceptance.failed_criterion_drives_repair','artifact.semantic_acceptance_behavior','hub.artifact.final_revision_verification_handoff'],id:'runtime_edge.provider_pass_artifact_fail_repairs',evidence:['production-callsite','wire-request','production-behavior','artifact','production-mount'],sourceRef:'valid provider reply → broken artifact application → AC FAIL (provider PASS) → bounded repair with criterion evidence → reverify PASS on new bytes'},async()=>{
  const {done,runtimeWires}=await runCase('wrong');
  const ac=done.acceptanceEvidence!.filter(r=>r.criterionId==='AC-move');assert.equal(ac.length,2,'original verdict preserved, repair re-verified');
  assert.equal(ac[0].status,'FAIL');assert.match(ac[0].detail,/Provider call\(s\) completed/);const first=ac[0].runtimeReceipts!.find(r=>r.capability==='model.invoke')!;assert.equal(first.states.at(-1)!.state,'completed');assert.equal(first.schemaStatus,'valid','provider call PASS while the artifact criterion FAILs');
  assert.notEqual(ac[0].artifactFingerprint,ac[1].artifactFingerprint,'repair changed the verified bytes');assert.equal(ac[1].status,'PASS');
  const repair=done.tasks.find(t=>t.repairOfTaskId==='build-chess')!;assert.ok(repair,'repair queued');assert.match(repair.detail,/AC-move FAIL/,'repair receives the exact failed criterion id and evidence');assert.equal(repair.verification,'passed');
  assert.equal(runtimeWires.length,2,'each verification made its own real runtime request');
  // Final-revision handoff: the revision acceptance PASSED is the one recorded, shown, opened and packaged.
  const records=jobArtifactRecords(done);const finalRecord=records.at(-1)!;assert.ok(finalRecord,'artifact record');
  const verified=ac[1].artifactRevisions!.find(r=>r.id===finalRecord.id)!;assert.ok(verified,'PASS evidence names the handed-off artifact');assert.equal(verified.revision,finalRecord.revision,'verified revision is the current revision');assert.equal(verified.contentHash,finalRecord.contentHash,'verified bytes are the handed-off bytes');
  assert.notEqual(ac[0].artifactRevisions!.find(r=>r.id===finalRecord.id)?.contentHash,finalRecord.contentHash,'the failed revision is not what is handed off');
  const repaired=chessFiles('wrong',false).find(f=>f.name==='chess.js')!.content;const outputs=await listJobFiles(done.id);assert.equal(outputs.find(f=>f.name==='chess.js')?.text,repaired,'current output is the repaired source');
  let view!:TestRenderer.ReactTestRenderer;let opened:string|undefined;let packaged:Blob|undefined;const oldUrl=URL.createObjectURL;URL.createObjectURL=((b:Blob)=>{packaged=b;return 'blob:fixture';}) as never;
  const doc=globalThis.document as any;const restoreDoc=!doc;if(!doc)(globalThis as any).document={createElement:()=>({click(){},remove(){}}),body:{append(){},appendChild(){}}};
  try{
   await act(async()=>{view=TestRenderer.create(<JobOutputs job={done} onOpenPreview={id=>{opened=id;}}/>);});await until(()=>view.root.findAll(n=>n.props?.['data-job-package']!==undefined&&n.type==='button').length>0,'outputs mounted');await tick(50);
   const open=view.root.findAll(n=>n.type==='button'&&n.props['data-open-preview']===finalRecord.id)[0];assert.ok(open,'Open/Preview offered for the verified record');await act(async()=>open.props.onClick());assert.equal(opened,finalRecord.id);
   const pkg=view.root.findAll(n=>n.type==='button'&&n.props['data-job-package']!==undefined)[0];await act(async()=>pkg.props.onClick());await until(()=>!!packaged,'job package built');
   const zip=new AdmZip(Buffer.from(await packaged!.arrayBuffer()));assert.equal(zip.getEntry('chess.js')?.getData().toString('utf8'),repaired,'Download package carries the verified final bytes');assert.ok(zip.getEntry('locai.job.json'));
   assert.equal(acceptArtifact(done.id,finalRecord.id).ok,true,'owner acceptance of the verified revision');
  }finally{URL.createObjectURL=oldUrl;if(restoreDoc)delete (globalThis as any).document;await act(async()=>view?.unmount());}
});

for(const mode of Object.keys(EXPECTED) as Mode[])await provesAsync({claim:['runtime.provider.failure_matrix_typed'],id:`runtime_edge.fault_${mode}`,evidence:['production-callsite','wire-request','production-behavior'],sourceRef:`raw external condition (${mode}) at fetch → production adapter/broker/classifier → typed Runtime II receipt → acceptance BLOCKED, never artifact FAIL or blind repair`},async()=>{
  const exp=EXPECTED[mode]!;const {done,runtimeWires}=await runCase(mode);
  assert.equal(runtimeWires.length,exp.dispatches,`${mode}: dispatches`);
  const ac=done.acceptanceEvidence!.filter(r=>r.criterionId==='AC-move');assert.equal(ac.length,1);assert.equal(ac[0].status,'BLOCKED',`${mode}: provider-side failure is not an artifact verdict: ${ac[0].detail}`);
  const rec=ac[0].runtimeReceipts!.find(r=>r.capability==='model.invoke')!;assert.equal(rec.error?.failureClass,exp.failureClass,`${mode}: typed class`);assert.equal(rec.error?.code,exp.code,`${mode}: guest code`);
  assert.equal(rec.error?.sentToProvider,exp.dispatches>0);assert.match(ac[0].detail,new RegExp(exp.failureClass));
  assert.ok(!done.tasks.some(t=>t.repairOfTaskId),`${mode}: no blind repair`);assert.notEqual(done.tasks[0].verification,'failed');
  const econ=economicSnapshot({id:`hub:${done.id}:job`,ceilingUsd:5});assert.equal(econ.activeReservationUsd,0,`${mode}: no leaked reservation`);
  if(exp.dispatches===0)assert.equal(getLedger().filter(r=>r.jobId===done.id&&r.model===MODEL).length,0,`${mode}: nothing billed before dispatch`);
});
finishEvidenceSuite('Runtime II network-edge chess · production host/broker/adapter/parser, replay transport, typed fault matrix, repair · $0, emulated DOM');
