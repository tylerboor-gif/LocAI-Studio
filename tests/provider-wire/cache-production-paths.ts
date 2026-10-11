import '../support/setup';
import { strict as assert } from 'node:assert';
import { makeOpenAiCompatSenderFactory, makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { newJob, ensureJobsLoaded, setJobs, runHubWorkerTurn } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { connections, role } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const originalFetch=globalThis.fetch;
const bodies:Array<Record<string,unknown>>=[];
/* v6.7.9.1 — the fixture answers in the wire format of the endpoint actually called: a
   Responses-shaped body sent to chat/completions is a contract violation the adapter now
   reports (it used to parse as an empty answer, which this identity-only test never read). */
globalThis.fetch=async(_url,init)=>{bodies.push(JSON.parse(String(init?.body)));if(String(_url).endsWith('/chat/completions'))return new Response('data: {"choices":[{"delta":{"content":"Done"},"finish_reason":"stop"}],"usage":{"prompt_tokens":20,"completion_tokens":3}}\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});return new Response('data: {"type":"response.output_text.delta","delta":"Done"}\n\ndata: {"type":"response.completed","response":{"id":"fixture","usage":{"input_tokens":20,"output_tokens":3}}}\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});};
const pendingToolCalls={current:[]};
const deps={apiKey:'fixture',deepseekKey:'',zaiKey:'',alibabaKey:'',alibabaApiBase:'',claudeKey:'',geminiKey:'',kimiKey:'',mcpServers:[],openaiKey:'fixture',pendingToolCalls,xaiPriceFor:()=>null};
const signal=new AbortController().signal;
const common={model:'gpt-6-sol',system:'Stable semantic instructions. '.repeat(500),messages:[{role:'user' as const,content:'Produce the requested output.'}],onChunk:()=>{},signal,reasoningEffort:'low' as const,maxTokens:100};
const keys=()=>bodies.map(b=>b.prompt_cache_key);
try {
 await provesAsync({claim:'cache.production_identity',id:'v672.cache.actual_project_sender',evidence:'wire-request',sourceRef:'makeOpenAiCompatSenderFactory → sendChatMessage → Responses'},async()=>{
  bodies.length=0;const sender=makeOpenAiCompatSenderFactory({mcpServers:[],pendingToolCalls})('fixture','/openai');
  for(const [index,conversationKey] of ['project:p:chat:a','project:p:chat:a','project:p:chat:b'].entries())await sender({...common,identity:{conversationKey},actionId:`action-${index}`});
  assert.equal(bodies.length,3);assert.ok(keys()[0]);assert.equal(keys()[0],keys()[1]);assert.notEqual(keys()[1],keys()[2]);
 });
 await provesAsync({claim:'cache.production_identity',id:'v672.cache.actual_roundtable_seat_sender',evidence:'wire-request',sourceRef:'makeRunRoundtableSpeaker → sendChatMessage → Responses'},async()=>{
  bodies.length=0;const sender=makeRunRoundtableSpeaker(deps);
  for(const [index,conversationKey] of ['table:t:session:a','table:t:session:a','table:t:session:b'].entries())await sender({...common,speaker:'gpt',effort:'low',identity:{conversationKey},onCost:()=>{},trace:{actionId:`seat-${index}`,surface:'roundtable'}});
  assert.equal(bodies.length,3);assert.ok(keys()[0]);assert.equal(keys()[0],keys()[1]);assert.notEqual(keys()[1],keys()[2]);
 });
 await provesAsync({claim:'cache.production_identity',id:'v672.cache.actual_hub_lead_worker',evidence:'wire-request',sourceRef:'runHubWorkerTurn → shared production sender → Responses'},async()=>{
  await ensureJobsLoaded();await ensureProjectsLoaded();setProjects([]);setJobs([]);bodies.length=0;
  const job=newJob('Cache fixture','','Scoped goal',{output:'job',jobCeilingUsd:0,compactAtEnd:false,reviewPolicy:'off'} as never);
  const worker=role('worker','gpt','gpt-6-sol',{canWrite:false,requestedModelConfig:{effort:'low'}});job.roles=[worker];
  const task={id:'task-a',title:'Task',detail:'Produce output',roleId:worker.id,status:'todo' as const,dependsOn:[],createdBy:'you' as const,order:0,spendUsd:0};job.tasks=[task];setJobs([job]);
  const engine={runTurn:makeRunRoundtableSpeaker(deps),onSpend:()=>{},getConnections:()=>connections};
  await runHubWorkerTurn(engine,job,worker,task,common.system,'Produce output',signal);
  await runHubWorkerTurn(engine,job,worker,task,common.system,'Produce output',signal);
  await runHubWorkerTurn(engine,job,worker,{...task,id:'task-b'},common.system,'Produce output',signal);
  assert.equal(bodies.length,3);assert.ok(keys()[0]);assert.equal(keys()[0],keys()[1]);assert.notEqual(keys()[1],keys()[2]);
  bodies.length=0;await runHubWorkerTurn(engine,job,{...worker,kind:'lead'},null,common.system,'Plan',signal,'planning');await runHubWorkerTurn(engine,job,{...worker,kind:'lead'},null,common.system,'Plan',signal,'planning');assert.equal(keys()[0],keys()[1]);
 });
 await provesAsync({claim:'cache.production_identity',id:'v672.cache.reasoning_update_preserves_base',evidence:'wire-request',sourceRef:'actual Project sender → GPT-6 Responses configuration_update'},async()=>{
  bodies.length=0;const sender=makeOpenAiCompatSenderFactory({mcpServers:[],pendingToolCalls})('fixture','/openai');
  const first={...common,identity:{conversationKey:'reasoning-update-fixture'},fileTools:[{type:'function',name:'read_fixture',parameters:{type:'object',properties:{}}}] as never,reasoningEffort:'low' as const};await sender(first);
  await sender({...first,reasoningEffort:'high',messages:[...first.messages,{role:'assistant',content:'First answer'},{role:'user',content:'Continue'}]});
  assert.deepEqual(bodies[0].reasoning,bodies[1].reasoning);assert.equal((bodies[1].reasoning as any).effort,'low');assert.equal(keys()[0],keys()[1]);
  const input=bodies[1].input as any[];const update=input.findIndex(i=>i.type==='configuration_update');assert.ok(update>0);assert.deepEqual(input[update].reasoning,{effort:'high'});assert.equal(input[update+1].role,'user');
 });
} finally {globalThis.fetch=originalFetch;}
finishEvidenceSuite('Stable cache identity through production surfaces · $0');
