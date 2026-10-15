import { GeminiChatConfigPanel } from '../../src/components/GeminiChatConfigPanel';
import '../support/setup';
import {strict as assert} from 'node:assert';
import {act,useState} from 'react';
import TestRenderer from 'react-test-renderer';
import {ChatPage} from '../../src/pages/Chat';
import {InterleavedTurn} from '../../src/components/TurnBody';
import {ConversationEvidence} from '../../src/components/ConversationEvidence';
import {makeGeminiSender,makeGeminiProjectSender,makeRunRoundtableSpeaker} from '../../src/utils/senders';
import {runCompareGemini} from '../../src/utils/compareGemini';
import {createConversation,conversationById,flushConversations,__resetConversationsForTests,ensureConversationsLoaded} from '../../src/utils/conversationStore';
import {exportMessageFrom} from '../../src/utils/conversationExport';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const M='gemini-4-argon',large='Argon code fixture '+ 'x'.repeat(2600),oldFetch=globalThis.fetch;
let failed=false;const sent:any[]=[];
const sse=(events:any[])=>events.map(e=>`event: ${e.event_type}\ndata: ${JSON.stringify(e)}\n\n`).join('')+'event: done\ndata: [DONE]\n\n';
globalThis.fetch=async(u,init)=>{
  const body=JSON.parse(String(init?.body));sent.push({url:String(u),body});assert.equal(body.model,M);assert.ok(String(u).startsWith('/gemini/v1beta/interactions'));assert.equal(body.generation_config.temperature,undefined);assert.ok(body.tools?.some((t:any)=>t.type==='code_execution'));
  const steps=[{type:'thought',signature:'argon-signed-fixture',summary:[]},{type:'code_execution_call',id:'code-call',arguments:{code:'print("fixture")'}},{type:'code_execution_result',call_id:'code-call',signature:'code-result',result:failed?'Fixture tool failure':large,is_error:failed}];
  const events:any[]=[{event_type:'interaction.created',interaction:{id:'argon-surface-'+sent.length,status:'in_progress',model:M}},...steps.flatMap((step,index)=>[{event_type:'step.start',index,step},{event_type:'step.stop',index}]),{event_type:'step.start',index:3,step:{type:'model_output'}},{event_type:'step.delta',index:3,delta:{type:'text',text:'Argon **fixture answer**.'}},{event_type:'step.stop',index:3},{event_type:'interaction.completed',interaction:{id:'argon-surface-'+sent.length,status:'completed',usage:{total_input_tokens:20,total_output_tokens:5,total_thought_tokens:3}}}];
  if(!body.stream)return Response.json({id:'argon-compare-fixture',status:'completed',model:M,steps:[...steps,{type:'model_output',content:[{type:'text',text:'Argon fixture answer.'}]}],usage:{total_input_tokens:20,total_output_tokens:5,total_thought_tokens:3}});
  return new Response(sse(events),{headers:{'content-type':'text/event-stream'}});
};
const txt=(n:any):string=>typeof n==='string'?n:Array.isArray(n)?n.map(txt).join(''):n?txt(n.children):'';
await provesAsync({claim:['conversation.tools.shared_disclosure','gemini.surface.interact','v6841.argon_presentation','v6841.argon_surfaces'],id:'argon.interact_real_sender_own_bubble_tool_receipt_reload',evidence:['production-mount','wire-request','production-callsite'],sourceRef:'Actual Gemini sender → Interactions SSE → actual ChatPage assistant bubble → shared ToolDisclosure → durable reload/export'},async()=>{
  let r!:TestRenderer.ReactTestRenderer,history:any[]=[];const cfg={model:M,temperature:.7,maxTokens:512,systemPrompt:'',codeExecution:true};
  const sender=makeGeminiSender({geminiChatConfig:cfg,runAppToolRef:{current:null}});
  function Host({initial=[]}:{initial?:any[]}){const[messages,setMessages]=useState<any[]>(initial),[input,setInput]=useState('Run the approved fixture');history=messages;return <ChatPage sessionKey="argon-shared-bubble" provider="gemini" apiKey="paid-fixture" apiBase="/gemini" config={{...cfg,codeInterpreter:true} as any} messages={messages} setMessages={setMessages} input={input} setInput={setInput} onSpend={()=>{}} costPer1M={[2,10]} sendFn={sender}/>;}
  const inspect=async()=>{const bubble=r.root.findAll(n=>n.type==='div'&&n.props.className==='chat-bubble assistant').at(-1)!;assert.equal(bubble.findAllByType(InterleavedTurn).length,1);assert.equal(bubble.findAllByType(ConversationEvidence).length,1);const row=bubble.findByProps({className:'tool-disclosure'});assert.match(txt(row),/Code execution completed/);await act(async()=>row.findByProps({className:'tool-disclosure-head'}).props.onClick());assert.match(txt(row),/Status · executed/);assert.match(txt(row),/Argon code fixture/);assert.ok(row.findByProps({'data-tool-full-evidence':true}));};
  try{
    await act(async()=>{r=TestRenderer.create(<Host/>);});await act(async()=>{await new Promise(r=>setTimeout(r,60));});const send=r.root.findAllByType('button').find(b=>b.props.onClick?.name==='handleSend')!;assert.ok(send&&!send.props.disabled);await act(async()=>send.props.onClick());await inspect();
    const assistant=history.find(m=>m.role==='assistant');assert.equal(assistant.effectiveModel,M);assert.equal(assistant.toolEvents.length,1);assert.equal(assistant.toolEvents[0].status,'executed');assert.equal(assistant.toolEvents[0].output,large);
    const saved=createConversation('gemini-chat','gemini',{messages:history});await flushConversations();await act(async()=>r.unmount());__resetConversationsForTests();await ensureConversationsLoaded();const back=conversationById(saved.id)!;assert.equal(exportMessageFrom(back.messages.find(m=>m.role==='assistant')!).toolEvents![0].output,large);await act(async()=>{r=TestRenderer.create(<Host initial={back.messages}/>);});await inspect();
  }finally{await act(async()=>r.unmount());}
});
await provesAsync({claim:['gemini.surface.projects','conversation.tools.shared_disclosure','v6841.argon_presentation','v6841.argon_surfaces'],id:'argon.project_real_sender_failed_tool_shared_disclosure',evidence:['production-callsite','production-mount','wire-request'],sourceRef:'Actual Project sender → failed native code step → existing shared turn/evidence components'},async()=>{
  failed=true;const events:any[]=[];let content='',r!:TestRenderer.ReactTestRenderer;
  try{
    await makeGeminiProjectSender({geminiKey:'paid-fixture'})({model:M,system:'Fixture only',messages:[{role:'user',content:'Fixture'}],maxTokens:512,reasoningEffort:'medium',codeExecution:true,onChunk:t=>content+=t,onToolEvent:e=>events.push(e),signal:new AbortController().signal} as any);
    assert.equal(events.length,1);assert.equal(events[0].status,'failed');await act(async()=>{r=TestRenderer.create(<div className="chat-bubble assistant"><InterleavedTurn turn="argon-project" content={content}/><ConversationEvidence message={{toolEvents:events}}/></div>);});const row=r.root.findByProps({className:'tool-disclosure'});assert.match(txt(row),/Code execution failed/);await act(async()=>row.findByProps({className:'tool-disclosure-head'}).props.onClick());assert.match(txt(row),/Status · failed/);assert.match(txt(row),/Fixture tool failure/);
  }finally{failed=false;await act(async()=>r?.unmount());}
});
await provesAsync({claim:['gemini.surface.roundtable','gemini.surface.hub','gemini.surface.compare_preserved','v6841.argon_surfaces'],id:'argon_roundtable_hub_compare_existing_pipeline_parity',evidence:['wire-request','production-callsite'],sourceRef:'Existing speaker and Compare facades → same exact model/transport/canonical usage'},async()=>{
  const run=makeRunRoundtableSpeaker({geminiKey:'paid-fixture',mcpServers:[],pendingToolCalls:{current:[]},xaiPriceFor:()=>null} as any);
  for(const surface of ['roundtable','hub']){let text='',receipt:any;const events:any[]=[];await run({speaker:'gemini',model:M,system:'Fixture',messages:[{role:'user',content:'Fixture'}],maxTokens:512,effort:'low',temperature:.7,tools:{codeExecution:true},onChunk:t=>text+=t,onCost:(_n,u)=>receipt=u,onToolEvent:e=>events.push(e),signal:new AbortController().signal,trace:{actionId:'argon-'+surface,surface}} as any);assert.match(text,/fixture answer/);assert.equal(events[0].status,'executed');assert.ok(receipt.usd>0);assert.equal(sent.at(-1).body.generation_config.thinking_level,'low');}
  const r=await runCompareGemini({key:'paid-fixture',model:M,prompt:'Fixture',xaiTemp:.7,tools:{codeInterpreter:true}});assert.equal(r.transport.model,M);assert.equal(r.transport.apiVersion,'v1beta');assert.ok(r.costUsd!>0);assert.match(r.text,/fixture answer/);
});
await provesAsync({claim:'v6841.argon_surfaces',id:'argon.model_information_inside_model_settings',evidence:'production-mount',sourceRef:'Actual Gemini rail; model information retains eligibility and limitations'},async()=>{
  let r!:TestRenderer.ReactTestRenderer;
  try{
    await act(async()=>{r=TestRenderer.create(<GeminiChatConfigPanel models={[{id:M,label:'Gemini 4 Argon',role:'Chat'} as any]} config={{model:M,systemPrompt:'',temperature:.7,maxTokens:512}} onChange={()=>{}} onNewConversation={()=>{}}/>);});
    const info=r.root.findByProps({'data-gemini-argon-contract':true});assert.equal(info.type,'details');
    const copy=info.findAll(n=>typeof n.type==='string'&&n.type==='dd').map(n=>n.children.join(' ')).join(' ');
    for(const fragment of ['Medium','1,048,576','65,536','Implicit cache','Background long decode','Live','native image generation','Unknown'])assert.ok(copy.includes(fragment),fragment);
    assert.match(info.findByType('summary').children.join(' '),/Paid API only/);
  }finally{await act(async()=>r.unmount());}
});
globalThis.fetch=oldFetch;
finishEvidenceSuite('Deterministic exact-model eligible-surface and shared in-turn evidence parity; no live provider call or owner acceptance claimed');
