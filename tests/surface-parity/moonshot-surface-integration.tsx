import '../support/fixtures';
import { connections, role } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { createRoot } from 'react-dom/client';
import { ToolsSection } from '../../src/components/ChatConfigPanel';
import { ComparePage } from '../../src/pages/Compare';
import { makeOpenAiCompatSenderFactory, makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { ensureJobsLoaded, newJob, setJobs, runHubWorkerTurn } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { queryModelCapabilities } from '../../src/utils/capabilityQuery';
import { roundtableSeatEconomics, roundtableEconomicsSummary } from '../../src/utils/roundtableAdmission';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const original=globalThis.fetch;
const deps={apiKey:'',deepseekKey:'',zaiKey:'',alibabaKey:'',alibabaApiBase:'',claudeKey:'',geminiKey:'',kimiKey:'fixture',mcpServers:[],openaiKey:'',pendingToolCalls:{current:[]},xaiPriceFor:()=>null};
const sent:any[]=[];
const response=(delta:unknown,finish_reason:string)=>new Response(`data: ${JSON.stringify({choices:[{delta,finish_reason}],usage:{prompt_tokens:20,completion_tokens:4}})}\n\ndata: [DONE]\n\n`);
const proof=(id:string,run:()=>Promise<void>)=>provesAsync({claim:['tools.kimi_native_search','v6821.roundtable.unknown_spend_separation'],id:`v6821c3.${id}`,evidence:['production-mount','production-callsite','wire-request','production-behavior'],sourceRef:'canonical capability query + ToolsSection + ComparePage + Projects sender + runHubWorkerTurn → shared service broker'},run);
globalThis.fetch=async(url,init)=>{
 const body=JSON.parse(String(init?.body));sent.push({url:String(url),body});
 if(String(url).includes('/tools/'))return Response.json(String(url).endsWith('fetch')?{url:'https://example.com',markdown:'Verified source',title:'Source'}:{search_results:[{title:'Verified result',snippet:'Answer 42'}]});
 if(body.messages.some((m:any)=>m.role==='tool'))return response({content:'Verified result: answer 42.'},'stop');
 const tool=body.tools?.find((t:any)=>t.function?.name?.startsWith('moonshot_'));
 return tool?response({reasoning_content:'Need evidence.',tool_calls:[{index:0,id:crypto.randomUUID(),function:{name:tool.function.name,arguments:JSON.stringify(tool.function.name==='moonshot_fetch'?{url:'https://example.com'}:{text_query:'answer 42'})}}]},'tool_calls'):response({content:'No Web authorized.'},'stop');
};
try {
await proof('discovery_controls_and_economics',async()=>{
 const query=queryModelCapabilities({surface:'interact'},{connections:connections as never,candidates:[{provider:'kimi',id:'kimi-k3'}]});assert.deepEqual(query[0].serviceCapabilities.map(t=>t.canonicalId),['kimi.search','kimi.search_pro','kimi.fetch']);
 const econ=roundtableSeatEconomics([{speaker:'kimi',model:'kimi-k3',outputAllowance:100,tools:{webSearch:true,webSearchPro:true,urlContext:true}}],'Question');const summary=roundtableEconomicsSummary(econ,{ceilingUsd:1,allowUnknown:false,allowTools:false});assert.equal(econ.hostedToolSeats,0);assert.match(summary,/Search Basic: \$0.002\/call/);assert.match(summary,/Search Pro: \$0.003\/call/);assert.doesNotMatch(summary,/withheld|unpriced/);
 let root!:TestRenderer.ReactTestRenderer;const toggles:any[]=[];
 await act(async()=>{root=TestRenderer.create(<ToolsSection provider="kimi" model="kimi-k3" enabled={{webSearch:true}} onToggle={(id,on)=>toggles.push([id,on])}/>);});
 assert.equal(root.root.findAll(n=>n.props.role==='switch').length,3);for(const n of root.root.findAll(n=>n.props.role==='switch'))await act(async()=>n.props.onClick());assert.deepEqual(toggles,[['webSearch',false],['webSearchPro',true],['urlContext',true]]);await act(async()=>root.unmount());
});
await proof('projects_and_hub_real_senders',async()=>{
 for(const service of ['webSearch','webSearchPro','urlContext']) {
  const sender=makeOpenAiCompatSenderFactory({mcpServers:[],pendingToolCalls:{current:[]}})('fixture','/kimi');let text='';const receipts:any[]=[];
  await sender({model:'kimi-k3',system:'Answer from evidence.',messages:[{role:'user',content:'Find 42'}],maxTokens:100,onChunk:d=>text+=d,signal:new AbortController().signal,actionId:crypto.randomUUID(),turnCeiling:1,[service]:true,onUsage:u=>receipts.push(u.receipt)} as never);
  assert.match(text,/answer 42/);assert.equal(receipts.filter(r=>r.billing?.services).length,1);
 }
 await ensureJobsLoaded();await ensureProjectsLoaded();setProjects([]);setJobs([]);
 const job=newJob('Moonshot worker','','Find evidence',{output:'job',jobCeilingUsd:1,compactAtEnd:false,reviewPolicy:'off'} as never);
 const worker=role('worker','kimi','kimi-k3',{canWrite:false,tools:{webSearchPro:true,urlContext:true},ceilingUsd:.5});job.roles=[worker];
 const task={id:'task-a',title:'Search evidence',detail:'Find 42',roleId:worker.id,status:'todo' as const,dependsOn:[],createdBy:'you' as const,order:0,spendUsd:0};job.tasks=[task];setJobs([job]);
 await runHubWorkerTurn({runTurn:makeRunRoundtableSpeaker(deps),onSpend:()=>{},getConnections:()=>connections},job,worker,task,'Answer with evidence.','Find 42',new AbortController().signal);
 const row=getRequestTrace().findLast(r=>r.surface==='hub'&&/tools\//.test(r.endpoint??''))!;assert.equal(row.usage?.billing?.services?.[0].authorityId,'kimi.search_pro');assert.equal(row.budgets?.length,2,'job and role holds');assert.equal(row.usage?.provenance?.jobId,job.id);assert.equal(row.usage?.provenance?.logicalRoleId,worker.id);
});
await proof('compare_real_mount_search_accounting_and_busy_lifecycle',async()=>{
 const host=document.createElement('div'),rail=document.createElement('div');document.body.append(host,rail);const root=createRoot(host);const charges:number[]=[];
 try {
  await act(async()=>{root.render(<ComparePage apiKey="" openaiKey="" kimiKey="fixture" mode="chat" injectedPrompt="Search for 42" onPromptConsumed={()=>{}} settingsRailEl={rail} onGenerated={()=>{}} onSavePrompt={()=>{}} onSpend={(usd)=>charges.push(usd)}/>);await new Promise(r=>setTimeout(r,30));});
  const toggle=Array.from(rail.querySelectorAll('button')).find(n=>String(n.getAttribute('aria-label')).startsWith('Search Basic:'))!;assert.ok(toggle,'Kimi tool choice is in the real settings rail');await act(async()=>toggle.click());
  const button=Array.from(host.querySelectorAll('button')).find(n=>String(n.title).startsWith('Send this prompt to all'))!;assert.ok(button);assert.equal(button.disabled,false,'Kimi-only Compare can execute');
  await act(async()=>{button.click();await new Promise(r=>setTimeout(r,150));});
  assert.match(host.textContent??'',/Web used: Search Basic · \$0.002/);assert.match(host.textContent??'',/answer 42/);assert.equal(charges.length,3,'both inference hops plus service');assert.equal(charges[1],.002);
 }finally{await act(async()=>root.unmount());host.remove();rail.remove();}
});

} finally {globalThis.fetch=original;}
finishEvidenceSuite('Moonshot discovery, controls, Compare, Projects and approved Hub execution · $0');
