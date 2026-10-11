import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { sendChatMessage } from '../../src/utils/api';
import { makeGeminiSender, makeDeepSeekSender } from '../../src/utils/senders';
import { setActiveTurn, persistedTurnActivity } from '../../src/utils/workLog';
import { sendClaudeMessage } from '../../src/utils/anthropic';
import { ChatPage } from '../../src/pages/Chat';
import { ProjectWorkspace } from '../../src/components/ProjectWorkspace';
import { RoundtableWorkspace } from '../../src/components/RoundtableWorkspace';
import { ConversationEvidence } from '../../src/components/ConversationEvidence';
import { InterleavedTurn } from '../../src/components/TurnBody';
import { newProject, saveProjects } from '../../src/utils/projectChat';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { connections } from '../support/fixtures';
import type { ChatToolEvent } from '../../src/types';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const messages:any[]=[];
const sse=(events:unknown[],fail=false)=>{let i=0;return new Response(new ReadableStream({pull(c){if(i<events.length)c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(events[i++])}\n\n`));else if(fail)c.error(new Error('fixture connection lost'));else c.close();}}));};
async function capture(speaker:string,model:string,events:unknown[],extra:Record<string,unknown>={},fail=false){
 const tools:ChatToolEvent[]=[],receipts:any[]=[];let text='';globalThis.fetch=async()=>sse(events,fail);
 let failure=false;try{await sendChatMessage('fixture',[{role:'user',content:'Check sources'}],{model,apiBase:speaker==='gpt'?'/openai':speaker==='grok'?undefined:speaker==='alibaba'?'/alibaba-api/fixture':`/${speaker}`,systemPrompt:'',temperature:1,maxTokens:100,webSearch:true,...extra,onToolEvent:e=>tools.push(e)},d=>text+=d,()=>{},u=>receipts.push(u.receipt));}catch(e){if(!fail)throw e;failure=true;}
 assert.equal(failure,fail);const id=`wire-${messages.length}`;messages.push({id,turnId:id,role:'assistant',ts:1,speaker:speaker==='grok'?'xai':speaker,provider:speaker==='gpt'?'openai':speaker==='grok'?'xai':speaker,model,content:text||'Provider execution evidence',toolEvents:tools,receipt:receipts.at(-1)});return {tools,receipts};
}
await provesAsync({claim:'tools.current_native_wires',id:'v6832.d.responses_search_evidence',evidence:['wire-request','production-behavior'],sourceRef:'sendChatMessage real Responses events → request-local hostedToolEvidence'},async()=>{
 const item={id:'web1',type:'web_search_call'};
 for(const citations of [false,true]){
  const r=await capture('gpt','gpt-6-sol',[{type:'response.output_item.done',item},...(citations?[{type:'response.output_text.annotation.added',annotation:{type:'url_citation',url:'https://example.com/openai'}}]:[]),{type:'response.output_text.delta',delta:'Verified answer'},{type:'response.completed',response:{output:[item],usage:{input_tokens:100,output_tokens:10}}}]);
  assert.equal(r.tools.length,1,'done + terminal summary is one execution');assert.equal(r.tools[0].tool,'web_search');assert.equal(r.tools[0].links?.length ?? 0,citations?1:0);if(!citations)assert.equal(r.tools[0].title,'Search executed · no citations returned');assert.equal(r.receipts[0].serviceUnits.webSearchCalls,1);
 }
 const mixed=await capture('grok','grok-4.7',[{type:'response.output_text.delta',delta:'Two searches'},{type:'response.completed',response:{usage:{input_tokens:20,output_tokens:5,server_side_tool_usage_details:{web_search_calls:1,x_search_calls:1}}}}],{xSearch:true});
 assert.deepEqual(mixed.tools.map(x=>x.tool).sort(),['web_search','x_search']);assert.ok(mixed.tools.every(x=>!x.links?.length));
 const interrupted=await capture('grok','grok-4.7',[{type:'response.output_item.done',item:{id:'x1',type:'x_search_call'}},{type:'response.output_text.delta',delta:'Partial answer'}],{xSearch:true},true);
 assert.equal(interrupted.tools[0].tool,'x_search');
 const distinct=await capture('gpt','gpt-6-sol',[{type:'response.output_item.done',item:{id:'f1',type:'file_search_call'}},{type:'response.output_item.done',item:{id:'c1',type:'code_interpreter_call',code:'1+1',outputs:[{logs:'2'}]}},{type:'response.output_text.delta',delta:'Local document and code'},{type:'response.completed',response:{usage:{input_tokens:20,output_tokens:5}}}],{fileSearch:true,vectorStoreIds:'vs_fixture',codeInterpreter:true});
 assert.deepEqual(distinct.tools.map(x=>x.tool),['file_search','code_interpreter']);
});
await provesAsync({claim:'tools.current_native_wires',id:'v6832.d.anthropic_search_fetch',evidence:['wire-request','production-behavior'],sourceRef:'sendClaudeMessage native result blocks and usage → ChatToolEvent'},async()=>{
 for(const kind of ['web_search','web_fetch'])for(const state of ['success','empty','error']){
  const tools:ChatToolEvent[]=[],receipts:any[]=[];const id=`claude-${kind}-${state}`;
  const content=state==='success'?[{type:kind==='web_search'?'web_search_result':'web_fetch_result',url:`https://example.com/${id}`,title:'Observed source'}]:state==='empty'?[]:{type:`${kind}_tool_result_error`,error_code:'unavailable'};
  globalThis.fetch=async()=>sse([{type:'message_start',message:{usage:{input_tokens:30}}},{type:'content_block_start',index:0,content_block:{type:'server_tool_use',id,name:kind}},{type:'content_block_stop',index:0},{type:'content_block_start',index:1,content_block:{type:`${kind}_tool_result`,tool_use_id:id,content}},{type:'content_block_stop',index:1},{type:'content_block_start',index:2,content_block:{type:'text',text:'Answer'}},{type:'content_block_delta',index:2,delta:{type:'text_delta',text:'Supported answer'}},{type:'content_block_stop',index:2},{type:'message_delta',delta:{stop_reason:'end_turn'},usage:{output_tokens:5,server_tool_use:{web_search_requests:kind==='web_search'&&state==='success'?1:0}}},{type:'message_stop'}]);
  await sendClaudeMessage('fixture',[{role:'user',content:'Check'}],{model:'claude-sonnet-5-5',systemPrompt:'',maxTokens:100,temperature:1,webSearch:true,urlContext:true,onToolEvent:e=>tools.push(e)},()=>{},()=>{},u=>receipts.push(u.receipt));
  assert.equal(tools.length,1);assert.equal(tools[0].status,state==='error'?'failed':'executed');assert.equal(tools[0].links?.length ?? 0,state==='success'?1:0);
  if(kind==='web_search'&&state==='empty')assert.equal(tools[0].title,'Search executed · no citations returned');
  messages.push({id,turnId:id,role:'assistant',ts:1,speaker:'anthropic',provider:'anthropic',model:'claude-sonnet-5-5',content:'Claude answer',toolEvents:tools,receipt:receipts.at(-1)});
 }
});
await provesAsync({claim:'tools.current_native_wires',id:'v6832.d.compat_metadata_only',evidence:['wire-request','production-behavior'],sourceRef:'sendChatMessage native Qwen/GLM response metadata; DeepSeek exclusion'},async()=>{
 for(const [provider,model,metadata] of [['zai','glm-5.3-flash',{web_search:[{link:'https://example.com/glm'}]}],['alibaba','qwen3.8-flash',{search_info:{search_results:[{url:'https://example.com/qwen'}]}}]] as const){
  const chunk={choices:[{delta:{content:'Native search answer'},finish_reason:'stop'}],usage:{prompt_tokens:20,completion_tokens:5}};
  const yes=await capture(provider,model,[{...chunk,...metadata}],{webSearch:provider!=='alibaba'});assert.equal(yes.tools.length,1);assert.equal(yes.receipts.at(-1).confidence,'unknown','native fee not silently invented');
  const no=await capture(provider,model,[chunk],{webSearch:provider!=='alibaba'});assert.equal(no.tools.length,0,'enabled does not mean executed');
 }
 const deep=await capture('deepseek','deepseek-v4.1-flash',[{web_search:[{link:'https://example.com/not-deepseek'}],choices:[{delta:{content:'No hosted tools'},finish_reason:'stop'}],usage:{prompt_tokens:20,completion_tokens:5}}]);assert.equal(deep.tools.length,0);
});
await provesAsync({claim:'tools.current_native_wires',id:'v6832.d.kimi_all_outcomes',evidence:['wire-request','production-behavior'],sourceRef:'Kimi standalone services → normalized events, receipts and chronological work log'},async()=>{
 for(const name of ['moonshot_search','moonshot_search_pro','moonshot_fetch'])for(const state of ['success','empty','failed','withheld']){
  const tools:ChatToolEvent[]=[],receipts:any[]=[];let hop=0,services=0;const id=`kimi-${name}-${state}`;setActiveTurn(id);
  globalThis.fetch=async(url)=>{
   if(String(url).includes('/tools/')){services++;return state==='failed'?new Response('failed',{status:503}):Response.json(name==='moonshot_fetch'?{url:'https://example.com/kimi',markdown:state==='empty'?'':'Observed page'}:{search_results:state==='empty'?[]:[{url:'https://example.com/kimi',title:'Observed source'}]});}
   return sse([{choices:[hop++===0?{delta:{tool_calls:[{index:0,id,name, function:{name,arguments:JSON.stringify(name==='moonshot_fetch'?{url:'https://example.com/kimi'}:{text_query:'fixture'})}}]},finish_reason:'tool_calls'}:{delta:{content:'Outcome acknowledged'},finish_reason:'stop'}]},{choices:[],usage:{prompt_tokens:20,completion_tokens:5}}]);
  };
  await sendChatMessage('fixture',[{role:'user',content:'Check the web'}],{model:'kimi-k3',apiBase:'/kimi',systemPrompt:'',temperature:1,maxTokens:100,webSearch:state!=='withheld',webSearchPro:state!=='withheld',urlContext:state!=='withheld',onToolEvent:e=>tools.push(e)},()=>{},()=>{},u=>receipts.push(u.receipt));
  assert.equal(services,state==='withheld'?0:1);assert.ok(tools.some(e=>e.status===(state==='withheld'?'unavailable':state==='failed'?'failed':'executed')));
  const workLog=persistedTurnActivity(id);if(state!=='withheld')assert.ok(workLog.some(w=>w.evidenceId===id),'chronology links exact execution');
  messages.push({id,turnId:id,role:'assistant',ts:1,speaker:'kimi',provider:'kimi',model:'kimi-k3',content:'Kimi outcome',toolEvents:tools,workLog,receipt:receipts.at(-1)});
 }
 setActiveTurn(undefined);
});
await provesAsync({claim:'tools.current_native_wires',id:'v6832.d.gemini_and_deepseek',evidence:['wire-request','production-behavior'],sourceRef:'Gemini streaming adapter and DeepSeek function-only adapter'},async()=>{
 for(let n=0;n<2;n++){
  const id=`gemini-stream-${n}`,tools:ChatToolEvent[]=[];const receipts:any[]=[];
  const steps=[{type:'google_search_call',id:'g1',signature:'S1',arguments:{queries:['fixture']}},{type:'google_search_result',call_id:'g1',signature:'S2',result:[{search_suggestions:'<div>Google Search suggestions</div>'}]},{type:'model_output',content:[{type:'text',text:'Grounded answer',...(n?{annotations:[{type:'url_citation',url:'https://example.com/gemini'}]}:{})}]}];
  const events:any[]=[{event_type:'interaction.created',interaction:{id,status:'in_progress',model:'gemini-3.8-flash'}}];
  steps.forEach((st:any,index)=>{events.push({event_type:'step.start',index,step:{type:st.type,id:st.id,call_id:st.call_id}});if(st.content){events.push({event_type:'step.delta',index,delta:{type:'text',text:st.content[0].text}});if(st.content[0].annotations)events.push({event_type:'step.delta',index,delta:{type:'text_annotation',annotations:st.content[0].annotations}});}else events.push({event_type:'step.delta',index,delta:st});events.push({event_type:'step.stop',index});});events.push({event_type:'interaction.completed',interaction:{id,status:'completed',usage:{total_input_tokens:20,total_output_tokens:5}}});
  globalThis.fetch=async()=>new Response(events.map(e=>`event: ${e.event_type}\ndata: ${JSON.stringify(e)}\n\n`).join('')+'event: done\ndata: [DONE]\n\n');
  await makeGeminiSender({geminiChatConfig:{model:'gemini-3.8-flash',googleSearch:true},runAppToolRef:{current:null}} as never)('fixture',[{role:'user',content:'Check'}],{model:'gemini-3.8-flash',systemPrompt:'',temperature:1,maxTokens:100,onToolEvent:e=>tools.push(e)},()=>{},()=>{},u=>receipts.push(u.receipt));
  assert.equal(tools.length,1);assert.equal(tools[0].links?.length ?? 0,n);if(!n)assert.equal(tools[0].title,'Search executed · no citations returned');assert.equal(tools[0].suggestionsHtml?.length,1);
  messages.push({id,turnId:id,role:'assistant',ts:1,speaker:'gemini',provider:'gemini',model:'gemini-3.8-flash',content:'Gemini grounded answer',toolEvents:tools,receipt:receipts.at(-1)});
 }
 let hops=0,ran=0;const tools:ChatToolEvent[]=[];
 globalThis.fetch=async()=>Response.json({output:hops++===0?[{type:'function_call',call_id:'actual-file',name:'read_file',arguments:'{}'}]:[{type:'message',content:[{type:'output_text',text:'Read the actual file.'}]}],usage:{input_tokens:10,output_tokens:4}});
 await makeDeepSeekSender()('fixture',[{role:'user',content:'Read'}],{model:'deepseek-v4-pro',maxTokens:100,appTools:[{type:'function',name:'read_file',parameters:{}}],onClientTool:async()=>{ran++;return 'Actual fixture bytes';},onToolEvent:e=>tools.push(e)} as never,()=>{},()=>{},()=>{});
 assert.equal(ran,1);assert.equal(tools.length,1);assert.equal(tools[0].tool,'function_call');assert.equal(tools[0].output,'Actual fixture bytes');
 messages.push({id:'deepseek-function',turnId:'deepseek-function',role:'assistant',ts:1,speaker:'deepseek',provider:'deepseek',model:'deepseek-v4-pro',content:'Function tool answer',toolEvents:tools});
});
function check(root:TestRenderer.ReactTestInstance,label:string){
 const bodies=root.findAllByType(InterleavedTurn),evidence=root.findAllByType(ConversationEvidence);assert.equal(evidence.length,messages.length,`${label}: all turns own evidence`);
 for(const e of evidence){const original=messages.find(m=>m.toolEvents===e.props.message.toolEvents||m.id===e.props.message.id||m.turnId===e.props.message.turnId);assert.ok(original,`${label}: owner identity retained`);assert.deepEqual(e.props.message.toolEvents,original.toolEvents);assert.equal(JSON.stringify(e.props.message.receipt),JSON.stringify(original.receipt));assert.equal(new Set((original.toolEvents as ChatToolEvent[]).map(x=>x.id)).size,original.toolEvents.length,'no duplicate events');let parent=e.parent;let owner=false;while(parent){if(bodies.some(b=>b.parent===parent&&b.props.turn===original.id))owner=true;parent=parent.parent;}assert.ok(owner,`${label}: evidence inside its own bubble`);}
}
await provesAsync({claim:'tools.current_native_wires',id:'v6832.d.real_adapter_outputs_in_all_hosts',evidence:'production-mount',sourceRef:'production adapter outputs → Interact + Projects + mixed Roundtable live/replay'},async()=>{
 assert.ok(messages.length>=15);await ensureProjectsLoaded();
 const mount=async(element:React.ReactElement,label:string)=>{let r!:TestRenderer.ReactTestRenderer;await act(async()=>{r=TestRenderer.create(element);});await act(async()=>{await new Promise(resolve=>setTimeout(resolve,50));});check(r.root,label);await act(async()=>r.unmount());};
 await mount(<ChatPage sessionKey="d-parity" provider="gpt" apiKey="" config={{model:'gpt-6-sol',systemPrompt:'',temperature:1,maxTokens:100} as never} messages={messages.map((m,i)=>({...m,isStreaming:i===messages.length-1}))} setMessages={()=>{}} onSpend={()=>{}} input="" setInput={()=>{}}/>, 'Interact stream');
 const p=newProject('D provider wire evidence');p.chats[0].provider='gpt' as never;p.chats[0].messages=JSON.parse(JSON.stringify(messages));setProjects([p]);
 const project=<ProjectWorkspace provider={'gpt' as never} accent="#888" models={[{id:'gpt-6-sol',label:'Sol'}]} onSend={async()=>{throw new Error('No paid calls');}}/>;await mount(project,'Projects');await mount(project,'Projects reload');
 p.roundtable={participants:['gpt','xai','anthropic','zai','alibaba','deepseek','gemini','kimi'],models:{gpt:'gpt-6-sol',xai:'grok-4.7',anthropic:'claude-sonnet-5-5',zai:'glm-5.3-flash',alibaba:'qwen3.8-flash',deepseek:'deepseek-v4.1-flash'},rounds:1,spendCeiling:5,locaiSource:'off'} as never;await saveProjects('compare',[p]);
 const roundtable=<RoundtableWorkspace connections={connections} available={['gpt','xai','anthropic','zai','alibaba','deepseek','gemini','kimi']} models={{}} runSpeaker={async()=>{throw new Error('No paid calls');}}/>;await mount(roundtable,'Mixed Roundtable');await mount(roundtable,'Roundtable reload');
});
finishEvidenceSuite('Gate D real provider-shaped evidence → shared turn hosts · $0');
