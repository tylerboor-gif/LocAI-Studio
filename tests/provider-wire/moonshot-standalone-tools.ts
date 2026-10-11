import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendChatMessage } from '../../src/utils/api';
import { executeServiceTool, authorizedServiceTools } from '../../src/utils/serviceToolExecution';
import { toolsFor } from '../../src/utils/toolCapabilities';
import { servicePrice, serviceCost } from '../../src/utils/servicePricing';
import { budgetSnapshot, flushBudgetWrites } from '../../src/utils/inferenceBroker';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { idbAtomicUpdate } from '../../src/utils/idb';
import { hubToolTruth } from '../../src/utils/hubToolPolicy';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const original=globalThis.fetch;
const meta=()=>({actionId:crypto.randomUUID(),surface:'roundtable',provider:'kimi',model:'kimi-k3',budget:{id:crypto.randomUUID(),ceilingUsd:1}});
const invoke=(name='moonshot_search',args:Record<string,unknown>={text_query:'current'},extra:Record<string,unknown>={})=>({provider:'kimi' as const,model:'kimi-k3',name,callId:crypto.randomUUID(),args,enabled:{webSearch:true,webSearchPro:true,urlContext:true},apiKey:'fixture',apiBase:'/kimi',meta:meta(),...extra});
const prove=(id:string,run:()=>Promise<void>)=>provesAsync({claim:'tools.kimi_native_search',id:`v6821c3.${id}`,evidence:['production-behavior','wire-request'],sourceRef:'sendChatMessage → canonical toolsFor/servicePrice → executeServiceTool → inferenceFetch → durable budgets and receipts'},run);
const sse=(d:unknown[],usage:unknown={prompt_tokens:100,completion_tokens:30})=>new Response([...d,{choices:[],usage},'[DONE]'].map(e=>`data: ${typeof e==='string'?e:JSON.stringify(e)}\n\n`).join(''));
try {
await prove('all_three_canonical_adapters',async()=>{
 const entries=toolsFor('kimi','kimi-k3');assert.deepEqual(entries.map(t=>t.canonicalId),['kimi.search','kimi.search_pro','kimi.fetch']);
 assert.ok(hubToolTruth('kimi','kimi-k3').every(t=>t.hubEnabled));
 for(const [name,id,args,result] of [
 ['moonshot_search','kimi.search',{text_query:'current',include_content:true},{search_results:[{title:'Result',url:'https://example.com',text:'Actual content'}]}],
 ['moonshot_search_pro','kimi.search_pro',{text_query:'current',sites:['example.com'],time_window:{start:'2026-10',end:'2026-10-09'}},{search_results:[{title:'Result',chunks:[{text:'Actual content',score:.8}]}]}],
 ['moonshot_fetch','kimi.fetch',{url:'https://example.com'},{url:'https://example.com',title:'Page',markdown:'Actual content'}],
 ] as const) {
  const input=invoke(name,{...args});let dispatched=0;
  globalThis.fetch=async(url,init)=>{dispatched++;assert.equal(String(url),`/kimi/v1/tools/${id==='kimi.fetch'?'fetch':id==='kimi.search_pro'?'search_pro':'search'}`);const body=JSON.parse(String(init?.body));for(const k of Object.keys(args))assert.deepEqual(body[k],(args as any)[k]);assert.equal(budgetSnapshot(input.meta.budget).activeReservationUsd,serviceCost(id,1));return Response.json(result);};
  const r=await executeServiceTool(input);await flushBudgetWrites();assert.equal(dispatched,1);assert.equal(r.outcome,'success');assert.equal(r.receipt!.usd,serviceCost(id,1));assert.equal(r.receipt!.billing!.modelUsd,0);assert.equal(r.receipt!.billing!.services![0].source,servicePrice(id)!.source);assert.equal(r.receipt!.billing!.services![0].invocationCount,1);assert.equal(budgetSnapshot(input.meta.budget).settledKnownUsd,serviceCost(id,1));assert.equal(JSON.parse(r.content).markdown??JSON.parse(r.content).search_results.length,id==='kimi.fetch'?'Actual content':1);
 }
});
await prove('permission_and_budget_denial',async()=>{
 globalThis.fetch=async()=>{throw new Error('Must never dispatch');};
 assert.equal((await executeServiceTool(invoke('moonshot_search',{text_query:'x'},{enabled:{}}))).outcome,'withheld');
 const m=meta();m.budget.ceilingUsd=.001;assert.equal((await authorizedServiceTools('kimi','kimi-k3',{webSearch:true},m)).length,0);
 const r=await executeServiceTool(invoke('moonshot_search',{text_query:'x'},{meta:m}));assert.equal(r.outcome,'withheld');assert.equal(budgetSnapshot(m.budget).committedUsd,0);
 const multi=meta();const role={id:crypto.randomUUID(),ceilingUsd:.001};assert.equal((await executeServiceTool(invoke('moonshot_fetch',{url:'https://example.com'},{meta:{...multi,budget:[multi.budget,role]}}))).outcome,'withheld');
 assert.equal((await executeServiceTool(invoke('moonshot_fetch',{url:'file:///secret'}))).outcome,'withheld');
});
await prove('empty_errors_and_ambiguous_billing',async()=>{
 for(const [response,outcome,usd] of [[Response.json({search_results:[]}),'empty',0],[new Response('error',{status:503}),'failed',0],[Response.json({unexpected:'missing'}),'unknown',undefined]] as const) {
  const input=invoke();globalThis.fetch=async()=>response;const r=await executeServiceTool(input);await flushBudgetWrites();assert.equal(r.outcome,outcome);assert.equal(r.receipt!.usd,usd);const b=budgetSnapshot(input.meta.budget);assert.equal(b.activeReservationUsd,0);if(outcome==='unknown'){assert.equal(b.boundedExposureUsd,.002);assert.equal(b.blockingUnresolvedCount,0);}else assert.equal(b.unresolvedCount,0);
 }
 const input=invoke('moonshot_fetch',{url:'https://example.com'});globalThis.fetch=async()=>Response.json({markdown:'   ',url:'https://example.com',title:'Empty'});assert.equal((await executeServiceTool(input)).receipt!.usd,0);
 const dropped=invoke();globalThis.fetch=async()=>{throw new TypeError('Socket lost after send');};const r=await executeServiceTool(dropped);await flushBudgetWrites();assert.equal(r.outcome,'unknown');assert.equal(r.receipt!.confidence,'unknown');assert.equal(budgetSnapshot(dropped.meta.budget).boundedExposureUsd,.002);
});
await prove('duplicate_concurrent_retry_and_resume',async()=>{
 let calls=0;globalThis.fetch=async()=>{calls++;return Response.json({search_results:[{title:'real'}]});};const input=invoke();const [a,b]=await Promise.all([executeServiceTool(input),executeServiceTool({...input,callId:'another'})]);assert.equal(calls,1);assert.equal(Number(!!a.reused)+Number(!!b.reused),1);
 assert.equal((await executeServiceTool({...input,callId:'resume'})).reused,true);assert.equal(calls,1);
 assert.equal((await executeServiceTool({...input,args:{text_query:'different'}})).outcome,'withheld');assert.equal(calls,1);
 const dropped=invoke();globalThis.fetch=async()=>{calls++;throw new TypeError('lost');};await executeServiceTool(dropped);const count=calls;assert.equal((await executeServiceTool(dropped)).reused,true);assert.equal(calls,count);
 const crash=invoke();await idbAtomicUpdate([`service-tool-call:${crash.meta.actionId}:kimi:kimi-k3:${crash.callId}`],()=>({[`service-tool-call:${crash.meta.actionId}:kimi:kimi-k3:${crash.callId}`]:JSON.stringify({state:'claimed'})}));assert.equal((await executeServiceTool(crash)).outcome,'unknown');assert.equal(calls,count);
});
await prove('mixed_batch_reasoning_streamed_arguments_substantive_answer',async()=>{
 const bodies:any[]=[],events:any[]=[],receipts:any[]=[];let appCalls=0,services=0;
 globalThis.fetch=async(url,init)=>{
  const body=JSON.parse(String(init?.body));
  if(String(url).includes('/tools/')){services++;return Response.json(String(url).endsWith('fetch')?{url:'https://example.com',markdown:'The actual page',title:'Page'}:{search_results:[{title:'Actual results',url:'https://example.com',snippet:'The documented answer is 42'}]});}
  bodies.push(body);
  if(bodies.length===1) return sse([{choices:[{delta:{role:'assistant',reasoning_content:'Must verify ',content:'I will check. '}}]},{choices:[{delta:{reasoning_content:'with evidence.',tool_calls:[{index:1,id:'app',type:'function',function:{name:'read_file',arguments:'{"path":'}},{index:0,id:'web',type:'function',function:{name:'moonshot_search',arguments:'{"text_'}}]}}]},{choices:[{delta:{tool_calls:[{index:0,function:{arguments:'query":"current"}'}},{index:1,function:{arguments:'"scope.txt"}'}},{index:2,id:'pro',type:'function',function:{name:'moonshot_search_pro',arguments:'{"text_query":"verify","sites":["example.com"]}'}},{index:3,id:'fetch',type:'function',function:{name:'moonshot_fetch',arguments:'{"url":"https://example.com"}'}}]},finish_reason:'tool_calls'}]}]);
  const assistant=body.messages.find((m:any)=>m.tool_calls);assert.equal(assistant.reasoning_content,'Must verify with evidence.');assert.equal(assistant.content,'I will check. ');assert.equal(assistant.tool_calls.length,4);
  const results=body.messages.filter((m:any)=>m.role==='tool');assert.deepEqual(results.map((r:any)=>r.tool_call_id),['web','app','pro','fetch']);assert.match(results[0].content,/documented answer is 42/);assert.equal(results[1].content,'Scoped file');assert.match(results[3].content,/actual page/);
  return sse([{choices:[{delta:{content:'Verified against the search results and fetched page: the answer is 42.'},finish_reason:'stop'}]}]);
 };
 let text='';await sendChatMessage('fixture',[{role:'user',content:'Search then verify with Pro and fetch'}],{model:'kimi-k3',apiBase:'/kimi',systemPrompt:'',temperature:1,maxTokens:100,webSearch:true,webSearchPro:true,urlContext:true,reasoningEffort:'high',appTools:[{type:'function',name:'read_file',parameters:{type:'object'}}],onClientTool:async(name,args)=>{assert.equal(name,'read_file');assert.equal(args.path,'scope.txt');appCalls++;return 'Scoped file';},onToolEvent:e=>events.push(e),trace:meta()},d=>text+=d,()=>{},u=>receipts.push(u.receipt));
 assert.equal(bodies.length,2);assert.equal(services,3);assert.equal(appCalls,1);assert.match(text,/answer is 42/);assert.equal(bodies[0].reasoning_effort,'high');assert.ok(bodies[0].tools.every((t:any)=>t.type==='function'));assert.doesNotMatch(JSON.stringify(bodies),/\$web_search/);assert.equal(receipts.filter(r=>r.billing?.services).reduce((n,r)=>n+r.usd,0),.007);assert.equal(events.filter(e=>/Web used/.test(e.title)).length,3);
});
await prove('unauthorized_web_and_bounded_loop',async()=>{
 let requests=0,paid=0;const events:any[]=[];
 globalThis.fetch=async(url,init)=>{if(String(url).includes('/tools/')){paid++;throw new Error('Unauthorized');}requests++;const body=JSON.parse(String(init?.body));assert.doesNotMatch(JSON.stringify(body.tools??[]),/moonshot_search/);if(requests===1)return sse([{choices:[{delta:{reasoning_content:'Web requested.',tool_calls:[{index:0,id:'denied',function:{name:'moonshot_search',arguments:'{"text_query":"current"}'}}]},finish_reason:'tool_calls'}]}]);assert.match(body.messages.filter((m:any)=>m.role==='tool')[0].content,/withheld/);return sse([{choices:[{delta:{content:'Web was not authorized; no search was performed.'},finish_reason:'stop'}]}]);};
 let text='';await sendChatMessage('fixture',[{role:'user',content:'Search the Web'}],{model:'kimi-k3',apiBase:'/kimi',systemPrompt:'',temperature:1,maxTokens:100,webSearch:false,trace:meta(),onToolEvent:e=>events.push(e)},d=>text+=d,()=>{},()=>{});assert.equal(paid,0);assert.match(text,/no search was performed/);assert.ok(events.some(e=>/Web withheld/.test(e.title)));assert.ok(events.some(e=>/not authorized/.test(e.title)));
 let loops=0;globalThis.fetch=async()=>{loops++;return sse([{choices:[{delta:{tool_calls:[{index:0,id:`bad-${loops}`,function:{name:'unavailable',arguments:'{}'}}]},finish_reason:'tool_calls'}]}]);};await assert.rejects(sendChatMessage('fixture',[{role:'user',content:'Finish'}],{model:'kimi-k3',apiBase:'/kimi',systemPrompt:'',temperature:1,maxTokens:100,webSearch:false,maxToolRounds:2,trace:meta()},()=>{},()=>{},()=>{}),/round limit/);assert.equal(loops,3);
});
await prove('network_chunk_reconstruction_and_complete_continuation_fields',async()=>{
 let hop=0,paid=0;
 globalThis.fetch=async(url,init)=>{
  if(String(url).includes('/tools/')){paid++;assert.deepEqual(JSON.parse(String(init?.body)),{text_query:'fragmented query',limit:5,timeout_seconds:30});return Response.json({search_results:[]});}
  const body=JSON.parse(String(init?.body));if(hop++) {const assistant=body.messages.find((m:any)=>m.tool_calls);assert.equal(assistant.reasoning_content,'Think fully');assert.equal(assistant.content,'Preamble');assert.equal(assistant.continuation_token,'signed-continuation');return sse([{choices:[{delta:{content:'No results; search was executed but empty.'},finish_reason:'stop'}]}]);}
  const bytes=new TextEncoder().encode('data: '+JSON.stringify({choices:[{delta:{role:'assistant',content:'Preamble',reasoning_content:'Think fully',continuation_token:'signed-continuation',tool_calls:[{index:0,id:'fragments',function:{name:'moonshot_search',arguments:'{"text_query":"fragmented query"}'}}]},finish_reason:'tool_calls'}],usage:{prompt_tokens:10,completion_tokens:2}}));
  let i=0;return new Response(new ReadableStream({pull(controller){if(i>=bytes.length){controller.close();return;}controller.enqueue(bytes.slice(i,i+7));i+=7;}}));
 };
 let text='';await sendChatMessage('fixture',[{role:'user',content:'Search'}],{model:'kimi-k3',apiBase:'/kimi',systemPrompt:'',temperature:1,maxTokens:100,webSearch:true,trace:meta()},d=>text+=d,()=>{},()=>{});assert.equal(paid,1);assert.match(text,/search was executed but empty/);
});
await prove('persistent_call_count_bound',async()=>{
 let calls=0;globalThis.fetch=async()=>{calls++;return Response.json({search_results:[]});};const m=meta();
 for(let i=0;i<10;i++) {const r=await executeServiceTool(invoke('moonshot_search',{text_query:`query ${i}`},{meta:m}));assert.equal(r.outcome,i<8?'empty':'withheld');}assert.equal(calls,8);
});
}finally{globalThis.fetch=original;}
finishEvidenceSuite('Moonshot standalone tools, canonical prices, real production broker · simulated transport · $0');
