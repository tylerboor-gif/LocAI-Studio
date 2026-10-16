// v6.8.0 Lane A — Hub structured-protocol boundary, host-owned verifier identity, one bounded
// repair per stage, repair spend as its own canonical economic requests, preserved failing turns,
// and a REAL mounted Retry planning action. Provider replies are scripted at the transport edge
// (actual Gemini sender → inference broker → durable budget → ledger). $0 — no provider, no network.
import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {role,connections,until} from '../support/fixtures';
import {ensureJobsLoaded,newJob,setJobs,getJobs,patchJob,planJob,revisePlanWithIntent,isJobBusy,rememberHubCatalogs,type HubEngineDeps} from '../../src/utils/hub';
import {HubWorkspace,PlanFailurePanel} from '../../src/components/HubWorkspace';
import {ensureProjectsLoaded,setProjects} from '../../src/utils/projectStore';
import {makeRunRoundtableSpeaker} from '../../src/utils/senders';
import {getLedger} from '../../src/utils/ledger';
import {economicSnapshot} from '../../src/utils/durableBudget';
import type {DurableBudget} from '../../src/utils/durableBudget';
import {exportHubDiagnostics} from '../../src/utils/hubDiagnostics';
import {normalizeStructuredJson,StructuredProtocolError} from '../../src/utils/hubStructuredProtocol';
import {recoverPlanJson} from '../../src/utils/hubPlanContract';
import {bindBlindScripts,validateAcceptanceCriteria,verifierOrderContract,hostScriptCriteria,VerifierOrderError,type AcceptanceContract} from '../../src/utils/artifactAcceptance';
import {proves,provesAsync,finishEvidenceSuite} from '../support/evidence';

Object.getPrototypeOf(document.createElement('div')).scrollIntoView=()=>{};
const by={provider:'gemini',model:'gemini-3.5-flash',at:1,artifactSeen:false as const};
const C=(id:string,mechanism:'host-script'|'reviewer'|'owner',extra:Record<string,unknown>={})=>({id,statement:`The ${{'AC-1':'first','AC-2':'second','AC-3':'third'}[id]??'other'} requested outcome holds (${mechanism}).`,evidenceKind:mechanism==='host-script'?'behavioral':'quality',verification:`Exercise the ${mechanism} check.`,required:true,mechanism,...(mechanism==='owner'?{ownerDisclosure:'Needs a human eye.'}:{}),...extra});
const STEPS=(tag:string)=>[{op:'click',selector:'#go'},{op:'assert',selector:'#out',property:'text',expected:tag}];
const PAYLOAD={scripts:[{steps:STEPS('one')}]};

// ── 1. Normalization: conservative, never inventive ─────────────────────────
proves({claim:'hub.protocol.structured_boundary',id:'lanea.normalize.matrix',evidence:'production-behavior',sourceRef:'hubStructuredProtocol.normalizeStructuredJson — shared by planner, verifier, reviewer and closing review'},()=>{
  const json=JSON.stringify(PAYLOAD);
  const ok=(t:string,n:string)=>{const r=normalizeStructuredJson(t);assert.equal(r.ok,true,t);assert.equal(r.ok&&r.normalization,n);assert.deepEqual(r.ok&&r.value,PAYLOAD);};
  ok(json,'raw');
  ok(`\n  ${json}  \n`,'raw');
  ok('```json\n'+json+'\n```','fenced');
  // ⚠️ Owner-smoke Failure B, exactly: a correct fenced payload with one trailing sentence.
  ok('```json\n'+json+'\n```\nThese scripts cover every host criterion.','fenced');
  ok(`Here's the verifier output you asked for: ${json} Let me know if you'd like changes.`,'embedded');
  const bad=(t:string,phase:string)=>{const r=normalizeStructuredJson(t);assert.equal(r.ok,false,t);assert.equal(!r.ok&&r.phase,phase,t);};
  bad('','empty');
  bad('No JSON here at all.','no-json');
  bad('```json\n{"scripts":[{"steps":[}\n```','malformed');
  bad('{"scripts": [ {"steps": [] }','malformed'); // never invents a closing brace
  bad('First: {"scripts":[{"steps":[]}]} or maybe {"scripts":[{"steps":[{"op":"reload"}]}]}','ambiguous');
  bad('```json\n{"scripts":[]}\n```\n```json\n{"scripts":[{"steps":[]}]}\n```','ambiguous');
  // The same payload repeated is not a competing payload.
  ok('```json\n'+json+'\n```\nAgain: '+json,'fenced');
  // Wrong schema: parsed, but not this stage's payload.
  const wrong=normalizeStructuredJson('{"tasks":[]}',{accept:v=>Array.isArray(v.scripts)});assert.equal(wrong.ok,false);
  // Planner recovery shares the scanners and also refuses two different plans.
  assert.equal(recoverPlanJson('```json\n{"tasks":[{"title":"a"}]}\n```\n```json\n{"tasks":[{"title":"b"}]}\n```').ok,false);
  assert.equal(recoverPlanJson("Here's the plan: {\"tasks\":[{\"title\":\"a\"}]}").ok,true,'an apostrophe in prose no longer hides the payload');
});

// ── 2. Host-owned verifier identity ─────────────────────────────────────────
proves({claim:'hub.verifier.host_owned_identity',id:'lanea.binding.host_order',evidence:'production-behavior',sourceRef:'artifactAcceptance.bindBlindScripts / hostScriptCriteria'},()=>{
  const contract:AcceptanceContract={schema:1,goal:'g',generatedBy:by,criteria:validateAcceptanceCriteria([C('AC-a','host-script'),C('AC-r','reviewer'),C('AC-b','host-script'),C('AC-o','owner')])};
  // The model echoes WRONG ids; LocAI ignores them and binds by host order.
  const bound=bindBlindScripts(contract,{scripts:[{criterionId:'AC-zzz',steps:STEPS('first')},{criterionId:'AC-a',steps:STEPS('second')}]},by);
  const get=(id:string)=>bound.criteria.find(c=>c.id===id)!;
  assert.equal((get('AC-a').script![1] as {expected:string}).expected,'first');
  assert.equal((get('AC-b').script![1] as {expected:string}).expected,'second');
  assert.equal(get('AC-r').script,undefined,'reviewer criterion never receives a host script');
  assert.equal(get('AC-o').script,undefined,'owner criterion never receives a host script');
  const err=(raw:unknown,re:RegExp,phase:string)=>{try{bindBlindScripts(contract,raw,by);assert.fail('expected rejection');}catch(e){assert.ok(e instanceof StructuredProtocolError,String(e));assert.equal(e.phase,phase);assert.match(e.message,re);}};
  err({scripts:[{steps:STEPS('x')}]},/1 script for 2 host-script criteria/,'binding');
  err({scripts:[{steps:STEPS('x')},{steps:STEPS('y')},{steps:STEPS('z')}]},/3 scripts for 2/,'binding');
  err({scripts:[{steps:[{op:'eval',code:'1'}]},{steps:STEPS('y')}]},/script 1 \(AC-a\): unsupported/,'binding');
  err({scripts:[{steps:[{op:'click',selector:'#go'}]},{steps:STEPS('y')}]},/script 1 \(AC-a\).*assert/,'binding');
  err({nope:true},/scripts array/,'schema');
});

proves({claim:'hub.verifier.host_owned_identity',id:'lanea.binding.frozen_order_contract',evidence:'production-behavior',sourceRef:'artifactAcceptance.verifierOrderContract → bindBlindScripts(order)'},()=>{
  const contract:AcceptanceContract={schema:1,goal:'g',generatedBy:by,criteria:validateAcceptanceCriteria([C('AC-a','host-script'),C('AC-r','reviewer'),C('AC-b','host-script')])};
  const order=verifierOrderContract(hostScriptCriteria(contract));
  assert.equal(order.count,2);assert.deepEqual(order.ids,['AC-a','AC-b']);assert.match(order.fingerprint,/^[0-9a-f]{16}$/);
  const bound=bindBlindScripts(contract,{scripts:[{steps:STEPS('1')},{steps:STEPS('2')}]},by,order);
  assert.deepEqual(bound.scriptProvenance?.verifierOrder,{count:2,fingerprint:order.fingerprint},'the bound contract records the order it was bound against');
  // The host reorders (or edits) the criteria between prompt and binding: fail closed, as a HOST invariant.
  const reordered:AcceptanceContract={...contract,criteria:[contract.criteria[2],contract.criteria[1],contract.criteria[0]]};
  assert.throws(()=>bindBlindScripts(reordered,{scripts:[{steps:STEPS('1')},{steps:STEPS('2')}]},by,order),(e:unknown)=>e instanceof VerifierOrderError&&!(e instanceof StructuredProtocolError));
  const edited:AcceptanceContract={...contract,criteria:contract.criteria.map(c=>c.id==='AC-b'?{...c,statement:'changed'}:c)};
  assert.throws(()=>bindBlindScripts(edited,{scripts:[{steps:STEPS('1')},{steps:STEPS('2')}]},by,order),VerifierOrderError);
});

// ── 3–6. Production planJob through the actual sender, broker and ledger ────
type Mode={plan:string[];verifier:string[]};
const PLAN=(goal?:string)=>JSON.stringify({...(goal?{goal}:{}),tasks:[{title:'Build widget',detail:'Write index.html with #go and #out.',role:'worker',dependsOn:[],verify:{interactiveWeb:true,entry:'index.html'}}],acceptanceCriteria:[C('AC-1','host-script'),C('AC-2','reviewer'),C('AC-3','host-script')]});
const SCRIPTS2=JSON.stringify({scripts:[{steps:STEPS('one')},{steps:STEPS('two')}]});
let mode:Mode={plan:[],verifier:[]};const seen:Array<{kind:string;body:string}>=[];
const sse=(text:string,hop:number)=>{const events=[{event_type:'interaction.created',interaction:{id:`fx-${hop}`,status:'in_progress',model:'gemini-3.5-flash'}},{event_type:'step.start',index:0,step:{type:'model_output'}},{event_type:'step.delta',index:0,delta:{type:'text',text}},{event_type:'step.stop',index:0},{event_type:'interaction.completed',interaction:{id:`fx-${hop}`,status:'completed',usage:{total_input_tokens:1000,total_output_tokens:400}}}];return new Response(events.map(e=>`data: ${JSON.stringify(e)}\n\n`).join(''),{headers:{'content-type':'text/event-stream','x-goog-request-id':`goog-${hop}`}});};
let hop=0;
globalThis.fetch=async(input,init)=>{
  assert.match(String(input),/\/gemini\/v1\/interactions/);hop++;const body=String(init?.body);
  const kind=/source-blind acceptance verifier/.test(body)?'verifier':'plan';const repair=/PROTOCOL REPAIR/.test(body);
  seen.push({kind:`${kind}${repair?'-repair':''}`,body});
  const queue=kind==='verifier'?mode.verifier:mode.plan;const text=queue.shift();if(text===undefined)throw new Error(`unscripted ${kind} turn`);
  return sse(text,hop);
};
const sender=makeRunRoundtableSpeaker({geminiKey:'fixture',mcpServers:[],pendingToolCalls:{current:[]},xaiPriceFor:()=>null} as never);
const deps={runTurn:sender,getConnections:()=>connections,onSpend:()=>{}} as unknown as HubEngineDeps;
const J=(id:string)=>getJobs().find(j=>j.id===id)!;
await ensureJobsLoaded();await ensureProjectsLoaded();setProjects([]);setJobs([]);
rememberHubCatalogs({gemini:[{id:'gemini-3.5-flash'}]} as never);
const freshJob=(name:string)=>{const j=newJob(name,'','Build a widget whose Go button writes a result.',{output:'job',jobCeilingUsd:5,allowUnknownSpend:false,reviewPolicy:'off',compactAtEnd:false,maxRepairs:0,maxParallel:1} as never);j.roles=[role('lead','gemini','gemini-3.5-flash',{kind:'lead',canWrite:false,brief:'Plan',ceilingUsd:2}),role('worker','gemini','gemini-3.5-flash',{brief:'Build',ceilingUsd:2})];setJobs([...getJobs(),j]);return j;};
const stages=(jobId:string)=>economicSnapshot({id:`hub:${jobId}:job`,ceilingUsd:5}).requests.sort((a,b)=>a.createdAt-b.createdAt).map(r=>r.operation);

await provesAsync({claim:['hub.protocol.structured_boundary','hub.verifier.host_owned_identity'],id:'lanea.failure_b_fenced_verifier_reaches_approvable',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'planJob → actual Gemini sender → verifier reply fenced + trailing prose → shared boundary → host binding → planned'},async()=>{
  const j=freshJob('Failure B');seen.length=0;
  mode={plan:[PLAN()],verifier:['```json\n'+SCRIPTS2+'\n```\nThese two scripts cover the host criteria in order.']};
  await planJob(deps,j.id);const cur=J(j.id);
  assert.equal(cur.status,'planned',JSON.stringify({f:cur.planFailure,log:cur.log.slice(-3).map(l=>l.text)}));
  assert.deepEqual(seen.map(s=>s.kind),['plan','verifier'],'no repair needed for harmless fencing');
  const verifierBody=seen[1].body;
  assert.doesNotMatch(verifierBody,/AC-1|AC-2|AC-3/,'criterion ids never reach the verifier');
  assert.doesNotMatch(verifierBody,/second requested outcome/,'reviewer criteria are not sent to the verifier');
  const crit=cur.acceptanceContract!.criteria;
  assert.equal((crit.find(c=>c.id==='AC-1')!.script![1] as {expected:string}).expected,'one');
  assert.equal((crit.find(c=>c.id==='AC-3')!.script![1] as {expected:string}).expected,'two');
  assert.equal(crit.find(c=>c.id==='AC-2')!.script,undefined);
  assert.deepEqual(cur.protocolAttempts!.map(a=>`${a.stage}:${a.attempt}:${a.outcome}:${a.normalization}`),['plan:initial:accepted:direct','verifier:initial:accepted:fenced']);
  const order=verifierOrderContract(hostScriptCriteria(cur.acceptanceContract!));
  assert.deepEqual(cur.protocolAttempts!.find(a=>a.stage==='verifier')!.verifierOrder,{count:2,fingerprint:order.fingerprint},'the verifier turn was prompted from the same ordered array that bound it');
  assert.deepEqual(cur.acceptanceContract!.scriptProvenance!.verifierOrder,{count:2,fingerprint:order.fingerprint});
});

await provesAsync({claim:['hub.planning.bounded_format_repair','hub.protocol.structured_boundary'],id:'lanea.repair_is_its_own_canonical_spend',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'planJob one bounded repair per stage → runHubWorkerTurn operation → broker EconomicRequest.stage → recordLedger operation/parentOperation'},async()=>{
  const j=freshJob('Repair');seen.length=0;
  mode={plan:['I think the plan should be: build the widget, then check it.',PLAN()],verifier:['{"scripts":[{"steps":[{"op":"click","selector":"#go"},{"op":"assert","selector":"#out","property":"text","expected":"one"}]}]}',SCRIPTS2]};
  await planJob(deps,j.id);const cur=J(j.id);
  assert.equal(cur.status,'planned',JSON.stringify({f:cur.planFailure,log:cur.log.slice(-4).map(l=>l.text)}));
  assert.deepEqual(seen.map(s=>s.kind),['plan','plan-repair','verifier','verifier-repair'],'exactly one repair per stage, never more');
  assert.match(seen[1].body,/Validation error: .*no JSON object/,'repair carries the exact validation error');
  assert.match(seen[3].body,/1 script for 2 host-script criteria/,'verifier repair carries the binding error');
  // Every paid repair call is its own canonical economic request, with its own provenance.

  // Capture completion truth BEFORE the diagnostic flush: draining writes later must
  // not turn an incomplete protocol return into a passing four-operation receipt.
  const returnedOperations=stages(j.id);
  assert.deepEqual(returnedOperations,['planning','planning-repair','verifier','verifier-repair'],'four durable-wallet operations are published BEFORE any diagnostic flush');
  const {flushBudgetWrites,hydrateBudgets,forgetBudgetProjection}=await import('../../src/utils/durableBudget');
  const {flushLedgerProjections}=await import('../../src/utils/ledger');
  const {idbGetStrict}=await import('../../src/utils/idb');
  await flushBudgetWrites();await flushLedgerProjections();
  const walletId=`hub:${j.id}:job`;
  const durable=JSON.parse(String(await idbGetStrict(`budget:${walletId}`))) as DurableBudget;
  const durableRequests=Object.values(durable.requests).sort((a,b)=>a.createdAt-b.createdAt);
  assert.deepEqual(returnedOperations,['planning','planning-repair','verifier','verifier-repair'],JSON.stringify({atReturn:returnedOperations,afterFlush:stages(j.id),durableOperations:durableRequests.map(r=>r.operation),durableIds:durableRequests.map(r=>r.id),protocolIds:cur.protocolAttempts!.map(a=>a.economicRequestIds)}));
  assert.deepEqual(durableRequests.map(r=>r.operation),returnedOperations);
  const rows=getLedger().filter(r=>r.jobId===j.id);
  assert.deepEqual(rows.map(r=>r.operation),['planning','planning-repair','verifier','verifier-repair']);
  for(const r of rows.filter(r=>r.operation!=='planning')){assert.equal(r.parentOperation,'planning','grouped under the parent planning operation');assert.ok(r.usd>0,'repair cost is visible, not buried');assert.equal(r.provider,'gemini');assert.equal(r.model,'gemini-3.5-flash');assert.ok((r.inputTokens??0)>0||(r.outputTokens??0)>0||r.billing,'usage recorded on the row');}
  assert.match(rows[1].operationReason??'',/normalize/,'the reason the repair occurred is retained');
  assert.match(rows[1].note??'',/bounded protocol repair/);
  const econ=economicSnapshot({id:`hub:${j.id}:job`,ceilingUsd:5});
  assert.equal(econ.settledKnownUsd.toFixed(8),rows.reduce((s,r)=>s+r.usd,0).toFixed(8),'job total = sum of every canonical row, repairs included');
  assert.ok(econ.requests.every(r=>r.state==='settled'));
  assert.equal(cur.protocolAttempts!.filter(a=>a.attempt==='repair').length,2);
  const pa=cur.protocolAttempts!;assert.deepEqual(pa.map(a=>`${a.stage}:${a.attempt}:${a.outcome}`),['plan:initial:rejected','plan:repair:accepted','verifier:initial:rejected','verifier:repair:accepted'],'original failed and repaired turns stay distinct records');
  assert.notEqual(pa[0].economicRequestIds![0],pa[1].economicRequestIds![0]);assert.ok(pa[0].rawResponse.includes('I think the plan'),'the original failed reply is kept, not overwritten by the repair');
  assert.ok(cur.protocolAttempts!.every(a=>(a.economicRequestIds?.length??0)===1),'each protocol turn links its own economic request');
  const ids=durableRequests.map(r=>r.id);
  assert.equal(new Set(ids).size,4,'four distinct admissions, never a fabricated/reused repair receipt');
  assert.deepEqual(pa.map(a=>a.economicRequestIds![0]),ids,'protocol attempts correlate to the exact durable requests');
  assert.deepEqual(rows.map(r=>r.economicRequestId),ids,'one canonical Ledger row for each durable request');
  for(const request of durableRequests){
    assert.equal(request.state,'settled');
    const row=rows.find(r=>r.economicRequestId===request.id)!;
    assert.equal(row.id,`economic-${request.id}`);assert.equal(row.usd,request.knownUsd);
    assert.deepEqual(pa[ids.indexOf(request.id)].providerRequestIds,[request.providerRequestId]);
    assert.equal(JSON.parse(String(await idbGetStrict(`ledger:${row.id}`))).economicRequestId,request.id);
  }
  const originalWallet=String(await idbGetStrict(`budget:${walletId}`));
  const originalReceipts=await Promise.all(rows.map(r=>idbGetStrict(`ledger:${r.id}`)));
  forgetBudgetProjection(walletId);await hydrateBudgets([{id:walletId,ceilingUsd:5}]);await flushLedgerProjections();
  assert.deepEqual(stages(j.id),returnedOperations,'reload preserves all four request identities');
  assert.equal(String(await idbGetStrict(`budget:${walletId}`)),originalWallet,'readonly hydration leaves wallet bytes intact');
  assert.deepEqual(await Promise.all(rows.map(r=>idbGetStrict(`ledger:${r.id}`))),originalReceipts,'reprojection does not rewrite historical receipts or charge twice');
  assert.equal(getLedger().filter(r=>r.jobId===j.id).length,4);
});

await provesAsync({claim:['hub.planning.bounded_format_repair','hub.verifier.host_owned_identity'],id:'lanea.failed_repair_no_partial_commit_and_diagnostics',evidence:['production-callsite','production-behavior'],sourceRef:'planJob verifier repair rejected → failPlanning → draft with planFailure; exportHubDiagnostics planning.protocolTurns'},async()=>{
  const j=freshJob('Verifier fails');seen.length=0;
  const wrongCount=JSON.stringify({scripts:[{steps:STEPS('only')}]});
  mode={plan:[PLAN()],verifier:[wrongCount,'```json\n'+wrongCount+'\n```']};
  await planJob(deps,j.id);const cur=J(j.id);
  assert.equal(cur.status,'draft');assert.equal(cur.tasks.length,0,'no partial plan committed');assert.equal(cur.acceptanceContract,undefined,'no partial Acceptance Contract committed');
  assert.equal(cur.planFailure?.stage,'verifier-invalid');assert.equal(cur.planFailure?.repair?.attempted,true);assert.equal(cur.planFailure?.repair?.result,'rejected');
  assert.ok(cur.planFailure!.verifierResponse!.includes('only'),'the verifier reply that actually failed is kept');
  assert.ok(cur.planFailure!.rawResponse.includes('Build widget'),'the Lead plan reply is kept too');
  assert.ok(cur.planFailure!.usd>0);assert.equal(cur.planFailure!.retryable,true);
  assert.equal(seen.length,3,'plan + verifier + ONE verifier repair; no loop');
  const safe=JSON.parse(exportHubDiagnostics(j.id));
  const turns=safe.job.planning.protocolTurns;
  assert.deepEqual(turns.map((t:{stage:string;attempt:string;outcome:string})=>`${t.stage}:${t.attempt}:${t.outcome}`),['plan:initial:accepted','verifier:initial:rejected','verifier:repair:rejected']);
  assert.ok(turns.every((t:{economics:Array<{operation:string;providerRequestId?:string}>})=>t.economics.length===1&&!!t.economics[0].providerRequestId),'economic provenance and provider request id exported');
  assert.equal(turns[2].economics[0].operation,'verifier-repair');assert.equal(turns[1].phase,'binding');
  assert.equal(turns.some((t:{rawResponse?:string})=>t.rawResponse!==undefined),false,'safe export omits reply bodies');
  assert.equal(safe.job.planning.failure.rawResponse,undefined);
  const full=JSON.parse(exportHubDiagnostics(j.id,{includeContent:true}));
  assert.ok(full.job.planning.protocolTurns[2].rawResponse.includes('only'),'content export retains the failing verifier turn');
  assert.ok(full.job.planning.failure.verifierResponse.includes('only'));
});

// ── 7. The REAL mounted Retry planning seam ────────────────────────────────
// ⚠️ OWNER-REQUIRED PROOF LEVEL (v6.8). These proofs MUST stay mounted: they click the real
// [data-retry-planning] control inside HubWorkspace and assert on the job store afterwards —
// no second draft, same crew/settings, prior spend preserved, the same revision instruction
// retried. Do not refactor them into helper-level planJob()/revisePlanWithIntent() calls.
await provesAsync({claim:'hub.planning.retry_action_real',id:'lanea.mounted_retry_planning',evidence:['production-mount','production-callsite','production-behavior'],sourceRef:'HubWorkspace → PlanFailurePanel [data-retry-planning] click → planJob on the same job'},async()=>{
  const failed=getJobs().find(j=>j.name==='Verifier fails')!;setJobs([failed]);
  const before=J(failed.id);const rolesBefore=JSON.stringify(before.roles),settingsBefore=JSON.stringify(before.settings),totalBefore=before.totalUsd;
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  await act(async()=>root.render(<HubWorkspace engine={deps} catalogs={{gemini:[{id:'gemini-3.5-flash'}]} as never} connections={connections}/>));await act(async()=>{await new Promise(r=>setTimeout(r,30));});
  const button=document.querySelector('[data-retry-planning]') as HTMLButtonElement|null;
  assert.ok(button,'Retry planning is visible after an eligible verifier failure');assert.equal(button!.dataset.retryPlanning,'plan');assert.equal(button!.disabled,false);
  assert.match(button!.textContent??'',/Retry planning · est/);
  seen.length=0;mode={plan:[PLAN()],verifier:[SCRIPTS2]};
  await act(async()=>button!.click());await act(async()=>until(()=>(J(failed.id).planAttempts??0)>(before.planAttempts??0)&&!isJobBusy(failed.id)&&J(failed.id).status!=='planning','retry settled',15000));
  const after=J(failed.id);
  assert.equal(getJobs().length,1,'no second draft was created');
  assert.equal(after.id,failed.id);assert.equal(after.status,'planned');assert.equal(after.planFailure,undefined);
  assert.equal(JSON.stringify(after.roles),rolesBefore,'same crew');assert.equal(JSON.stringify(after.settings),settingsBefore,'same settings');
  assert.equal(after.planAttempts,(before.planAttempts??0)+1,'a new planning attempt on the same job');
  assert.ok(after.totalUsd>totalBefore,'prior spend kept; the retry adds to it');
  assert.deepEqual(seen.map(s=>s.kind),['plan','verifier'],'a fresh planning attempt, not a revision');
  assert.doesNotMatch(seen[0].body,/OWNER REVISION REQUEST/);
  assert.equal(document.querySelector('[data-retry-planning]'),null,'the control disappears once planning succeeds');
  await act(async()=>root.unmount());host.remove();
});

await provesAsync({claim:'hub.planning.retry_action_real',id:'lanea.mounted_retry_revision',evidence:['production-mount','production-callsite','production-behavior'],sourceRef:'revisePlanWithIntent failure → preserved revisionInstruction → mounted Retry revision → same revision transaction'},async()=>{
  const j=getJobs()[0];const plannedSnapshot=JSON.stringify({tasks:J(j.id).tasks,goal:J(j.id).goal});
  const instruction='Also show a reset button that clears the result.';
  seen.length=0;const wrong=JSON.stringify({scripts:[]});mode={plan:[PLAN(`${J(j.id).goal} Reset clears the result.`)],verifier:[wrong,wrong]};
  const r=await revisePlanWithIntent(deps,j.id,instruction);assert.equal(r.ok,false);
  const kept=J(j.id);assert.equal(JSON.stringify({tasks:kept.tasks,goal:kept.goal}),plannedSnapshot,'previous plan unchanged after the failed revision');
  assert.equal(kept.planFailure?.revisionInstruction,instruction,'the revision instruction is preserved for retry');
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  await act(async()=>root.render(<HubWorkspace engine={deps} catalogs={{gemini:[{id:'gemini-3.5-flash'}]} as never} connections={connections}/>));await act(async()=>{await new Promise(r=>setTimeout(r,30));});
  const button=document.querySelector('[data-retry-planning]') as HTMLButtonElement|null;
  assert.ok(button);assert.equal(button!.dataset.retryPlanning,'revision');assert.match(button!.textContent??'',/Retry revision/);
  seen.length=0;mode={plan:[PLAN(`${J(j.id).goal} Reset clears the result.`)],verifier:[SCRIPTS2]};
  const attemptsBefore=J(j.id).planAttempts??0;await act(async()=>button!.click());await act(async()=>until(()=>(J(j.id).planAttempts??0)>attemptsBefore&&!isJobBusy(j.id)&&J(j.id).status!=='planning'&&!J(j.id).pendingPlanRevision,'revision retry settled',15000));
  assert.equal(seen[0].kind,'plan');assert.ok(seen[0].body.includes('OWNER REVISION REQUEST')&&seen[0].body.includes(instruction),'the SAME revision instruction was retried');
  const done=J(j.id);assert.equal(done.status,'planned');assert.equal(done.planFailure,undefined);assert.match(done.goal,/Reset clears the result/);
  assert.equal(getJobs().length,1);
  await act(async()=>root.unmount());host.remove();
});

await provesAsync({claim:'hub.planning.retry_action_real',id:'lanea.non_retryable_is_truthful',evidence:['production-mount','production-behavior'],sourceRef:'PlanFailurePanel retryable=false → no button, stated reason'},async()=>{
  const j=getJobs()[0];
  patchJob(j.id,{status:'draft',planFailure:{at:Date.now(),stage:'turn-failed',problems:['Stale Hub execution owner.'],rawResponse:'',rawChars:0,usd:0,provider:'gemini',model:'gemini-3.5-flash',roleId:'lead',strategy:'native-schema',retryEstimate:{low:0.01,high:0.02},retryable:false,nonRetryableReason:'another LocAI window now owns this job.'}});
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  await act(async()=>root.render(<PlanFailurePanel job={J(j.id)} failure={J(j.id).planFailure!} busy={false} onRetry={()=>assert.fail('must not be callable')}/>));
  assert.equal(host.querySelector('[data-retry-planning]'),null,'no button that would not work');
  assert.match(host.querySelector('[data-retry-unavailable]')?.textContent??'',/another LocAI window now owns this job/);
  await act(async()=>root.unmount());host.remove();
});

finishEvidenceSuite('v6.8 Lane A · Hub structured-protocol boundary, host-owned verifier identity, bounded repair, mounted Retry · provider-shaped transport, $0');
