import '../support/setup';
import { strict as assert } from 'node:assert';
import { act, useState } from 'react';
import TestRenderer from 'react-test-renderer';
import { __clearConversationsForTests, ensureConversationsLoaded, createConversation, archiveConversation, conversationById, meaningfulActiveConversation } from '../../src/utils/conversationStore';
import { activeConversationCountForProvider, activeConversationCountForSurface, ConversationNavSiblings } from '../../src/components/ConversationNavSiblings';
import { StudioPageHeader } from '../../src/components/StudioRail';
import { ConversationRail } from '../../src/components/ConversationRail';
import {ChatPage} from '../../src/pages/Chat';
import {exportMessageFrom} from '../../src/utils/conversationExport';
import {provesAsync, finishEvidenceSuite } from '../support/evidence';
/* v6.8.8.13 s3: what is waited for is the page's own state, not a number of milliseconds: a fixed 80 ms lost to other lane processes on the
   CI Mac (run 51660801347). What must be true is still asserted after it. */
const sendButton=(root:TestRenderer.ReactTestRenderer)=>root.root.findAllByType('button').find(b=>b.props.onClick?.name==='handleSend');
const until=async(ok:()=>unknown)=>{for(const end=Date.now()+10_000;!ok()&&Date.now()<end;)await act(async()=>{await new Promise(r=>setTimeout(r,10));});};
await provesAsync({ claim:'interact.navigation', id:'nav.meaningful_count_and_header_actions', evidence:['production-mount','production-behavior'], sourceRef:'conversationStore → ConversationNavSiblings / ConversationRail' }, async () => {
  await __clearConversationsForTests(); await ensureConversationsLoaded();
  createConversation('gpt-chat','openai',{title:'New chat'});
  createConversation('gpt-chat','openai',{title:'Chat'});
  const named = createConversation('gpt-chat','openai',{title:'A meaningful named conversation',mode:'coding'});
  const archived = createConversation('gpt-chat','openai',{title:'Archive me'}); archiveConversation(archived.id);
  const actual = createConversation('gpt-chat','openai',{title:'New chat',messages:[{id:'m',role:'user',content:'Hi'}] as never});
  assert.equal(activeConversationCountForProvider('openai'),1); assert.equal(activeConversationCountForSurface('gpt-chat'),1);
  let nav!:TestRenderer.ReactTestRenderer; let header!:TestRenderer.ReactTestRenderer;
  await act(async()=> { nav=TestRenderer.create(<ConversationNavSiblings surfaceKey="gpt-chat" onSelect={()=>{}}/>); header=TestRenderer.create(<StudioPageHeader surfaceKey="gpt-chat" page="Interact" space="GPT"/>); });
  assert.equal(nav.root.findAll(n=> n.type==='button' && /^(Rename|Archive|Delete)/.test(n.props['aria-label']??'')).length,0);
  assert.equal(nav.root.findAll(n=>n.type==='button' && n.props['aria-current']==='page').length,1);
  assert.match(nav.root.findAll(n=>n.type==='button' && n.props['aria-current']==='page')[0].props.className,/nav-item/);
  assert.match(nav.root.findAll(n=>n.type==='button' && n.props['aria-current']==='page')[0].props.className,/nav-row/);
  assert.equal(nav.root.findAll(n=>n.type==='button'&& n.props.title?.startsWith('Start another conversation')).length,1);
  assert.equal(header.root.findAllByProps({className:'conv-active-header'}).length,0);
  assert.ok(header.root.findByProps({className:'studio-pagehead-row'}));
  assert.ok(header.root.findByProps({'data-active-conversation':actual.id}));
  const rename = header.root.findAll(n=>n.type==='button'&&n.props['aria-label']===`Rename ${actual.title}`)[0];
  await act(async()=>rename.props.onClick());
  await act(async()=>header.root.findByProps({'aria-label':'Conversation name'}).props.onChange({target:{value:'Renamed'}}));
  await act(async()=>header.root.findByProps({'aria-label':'Conversation name'}).props.onKeyDown({key:'Enter'}));
  assert.equal(conversationById(actual.id)?.title,'Renamed'); assert.equal(conversationById(named.id)?.mode,'coding');
  await act(async()=>{nav.unmount();header.unmount();});
});
await provesAsync({claim:'interact.navigation',id:'v672.interact.empty_metadata_not_work',evidence:'production-behavior',sourceRef:'conversationStore meaningfulActiveConversation canonical predicate'},async()=>{
  const base={title:'Renamed empty',titleLocked:true,messages:[],input:'',archived:false};
  assert.equal(meaningfulActiveConversation(base),false);
  assert.equal(meaningfulActiveConversation({...base,title:'Migrated legacy session'}),false);
  assert.equal(meaningfulActiveConversation({...base,input:'A draft'}),true);
  assert.equal(meaningfulActiveConversation({...base,messages:[{id:'u',role:'user',content:'Actual work'}]}),true);
  assert.equal(meaningfulActiveConversation({...base,input:'Work',archived:true}),false);
});
await provesAsync({claim:['release.interact_prospective_new_chat_preserved','ui.corrective_controls','nav.interact.prospective_new_chat'],id:'nav.interact.prospective_direct_create',evidence:['production-mount','production-behavior'],sourceRef:'ConversationNavSiblings mounted store subscription → fixed child creation/selection/archive'},async()=>{
 await __clearConversationsForTests();await ensureConversationsLoaded();
 const first=createConversation('gpt-chat','openai',{title:'First',input:'draft'}),second=createConversation('gpt-chat','openai',{title:'Second',input:'draft'});
 createConversation('claude-chat','anthropic',{title:'Other provider',input:'draft'});
 let root!:TestRenderer.ReactTestRenderer;await act(async()=>{root=TestRenderer.create(<ConversationNavSiblings surfaceKey="gpt-chat" onSelect={()=>{}}/>);});
 const rows=()=>root.root.findAll(n=>typeof n.type==='string'&&n.props['data-conversation']);assert.equal(rows().length,2,'initial two meaningful children');assert.equal(root.root.findAllByType('select').length,0);
 const prospective=root.root.findAll(n=>n.type==='button'&&n.props.title==='Start another conversation with this provider')[0];assert.ok(prospective.props.className.includes('nav-sibling-new'));await act(async()=>prospective.props.onClick());assert.equal(rows().length,3);assert.equal(root.root.findAll(n=>n.props['data-new-chat-state']).length,0);
 const current=root.root.findAll(n=>n.type==='button'&&n.props['aria-current']==='page')[0];assert.equal(current.props.title,'New chat');
 await act(async()=>root.root.findAll(n=>n.type==='button'&&n.props.title===first.title)[0].props.onClick());assert.equal(root.root.findAll(n=>n.type==='button'&&n.props['aria-current']==='page')[0].props.title,'First');
 await act(async()=>archiveConversation(second.id));assert.equal(rows().length,2,'archived child gone; explicitly created empty sibling stays fixed');assert.ok(!JSON.stringify(root.toJSON()).includes('Other provider'));
 await act(async()=>root.unmount());
});
await provesAsync({claim:'interact.navigation',id:'v6834.corrective.immutable_response_attribution',evidence:['production-mount','production-behavior'],sourceRef:'actual ChatPage headers / existing conversation store / evidence export'},async()=>{
 const saved=[{id:'old',role:'assistant' as const,content:'Opus answer',effectiveModel:'claude-opus-5-5',requestedModel:'claude-opus-5-5',responseProvider:'claude'},{id:'new',role:'assistant' as const,content:'Haiku answer',effectiveModel:'claude-haiku-5-5',requestedModel:'claude-haiku-5-5'},{id:'legacy',role:'assistant' as const,content:'Old answer'}];
 const config={model:'claude-haiku-5-5',temperature:.7,maxTokens:1000,systemPrompt:'',webSearch:false};
 const props={sessionKey:'attribution',apiKey:'fixture',provider:'anthropic' as const,apiBase:'/anthropic',config:config as any,messages:saved,setMessages:()=>{},onSpend:()=>{},input:'',setInput:()=>{},costPer1M:[.1,.5] as [number,number]};let root!:TestRenderer.ReactTestRenderer;
 await act(async()=>{root=TestRenderer.create(<ChatPage {...props}/>);});const txt=(n:any):string=>typeof n==='string'?n:Array.isArray(n)?n.map(txt).join(''):n?txt(n.children):'';
 const headers=()=>root.root.findAll(n=>n.type==='span'&&n.props.style?.fontSize===10.5&&n.props.style?.color==='var(--text-dimmer)').map(n=>txt(n.children));
 assert.ok(txt(root.toJSON()).includes('Legacy · model unverified'));const before=headers();assert.ok(before.includes('claude-opus-5-5'));assert.ok(before.includes('claude-haiku-5-5'));await act(async()=>root.update(<ChatPage {...props} config={{...config,model:'claude-opus-5-5'} as any}/>));assert.deepEqual(headers(),before);
 const c=createConversation('claude-chat','anthropic',{messages:saved});assert.equal(conversationById(c.id)!.messages[0].effectiveModel,'claude-opus-5-5');assert.equal(exportMessageFrom(saved[0]).effectiveModel,'claude-opus-5-5');assert.equal(exportMessageFrom(saved[2]).effectiveModel,undefined);await act(async()=>root.unmount());
});
await provesAsync({claim:'interact.navigation',id:'v6834.corrective.dispatch_model_persists_after_switch',evidence:['production-mount','production-callsite'],sourceRef:'ChatPage handleSend → effective dispatch → existing message state'},async()=>{
 let history:any[]=[];let selected='claude-haiku-5-5',wireModel='';let root!:TestRenderer.ReactTestRenderer;
 const sendFn=async(_key:any,_messages:any,opts:any,onChunk:any,_search:any,onDone:any)=>{wireModel=opts.model;onChunk('Fixture response');onDone({inputTokens:1,outputTokens:1,cost:0,receipt:{confidence:'derived',usd:0}});};
 function Harness(){const [messages,setMessages]=useState<any[]>([]),[input,setInput]=useState('Hello fixture');history=messages;return <ChatPage sessionKey="model-dispatch" apiKey="fixture" provider="anthropic" apiBase="/anthropic" config={{model:selected,temperature:.7,maxTokens:1000,systemPrompt:'',webSearch:false} as any} messages={messages} setMessages={setMessages} input={input} setInput={setInput} onSpend={()=>{}} costPer1M={[.1,.5]} sendFn={sendFn as any}/>;}
 await act(async()=>{root=TestRenderer.create(<Harness/>);});await until(()=>sendButton(root)?.props.disabled===false);const send=root.root.findAllByType('button').find(b=>b.props.onClick?.name==='handleSend');assert.ok(send);assert.equal(send.props.disabled,false);await act(async()=>send.props.onClick());assert.equal(wireModel,'claude-haiku-5-5');assert.equal(history.find(m=>m.role==='assistant').effectiveModel,wireModel);
 selected='claude-opus-5-5';await act(async()=>root.update(<Harness/>));assert.equal(history.find(m=>m.role==='assistant').effectiveModel,'claude-haiku-5-5');await act(async()=>root.unmount());
});
await provesAsync({claim:'conversation.tools.shared_disclosure',id:'v6834.corrective.haiku_tools_in_own_bubble_and_reload',evidence:['production-mount','production-callsite','wire-request'],sourceRef:'ChatPage actual send → Haiku SSE / tool loop → assistant message → shared ToolDisclosure / InterleavedTurn → durable conversation reload'},async()=>{
 const {sendClaudeMessage}=await import('../../src/utils/anthropic');
 const {claudeChatCap}=await import('../../src/utils/modelContract');   // v6.8.8.13 s2: the page leaves Claude's cap to the sender this stands in for
 const {InterleavedTurn}=await import('../../src/components/TurnBody');
 const {ConversationEvidence}=await import('../../src/components/ConversationEvidence');
 const {TOOL_PREVIEW_CHARS}=await import('../../src/components/ToolDisclosure');
 const {flushConversations,__resetConversationsForTests}=await import('../../src/utils/conversationStore');
 const {clearWorkLog}=await import('../../src/utils/workLog');clearWorkLog();
 const original=globalThis.fetch;let round=0;let executed=0;let history:any[]=[];let root!:TestRenderer.ReactTestRenderer;
 let releaseFinal!:()=>void;const finalGate=new Promise<void>(resolve=>{releaseFinal=resolve;});
 const large='code output '+ 'x'.repeat(2500);
 const hosted=[
  {type:'server_tool_use',id:'search',name:'web_search',input:{query:'fixture'}},
  {type:'web_search_tool_result',tool_use_id:'search',content:[{type:'web_search_result',url:'https://example.com/result',title:'Fixture search',encrypted_content:'fixture'}]},
  {type:'server_tool_use',id:'fetch',name:'web_fetch',input:{url:'https://example.com/document'}},
  {type:'web_fetch_tool_result',tool_use_id:'fetch',content:{type:'web_fetch_result',url:'https://example.com/document',content:{type:'document',source:{type:'text',media_type:'text/plain',data:'Fetched fixture'}}}},
  {type:'server_tool_use',id:'code',name:'code_execution',input:{code:'print("fixture")'}},
  {type:'code_execution_tool_result',tool_use_id:'code',content:{type:'code_execution_result',stdout:large,stderr:'',return_code:0}},
  {type:'server_tool_use',id:'fetch-denied',name:'web_fetch',input:{url:'https://example.com/denied'}},
  {type:'web_fetch_tool_result',tool_use_id:'fetch-denied',is_error:true,content:{type:'web_fetch_tool_result_error',error_code:'url_not_accessible'}},
 ];
 globalThis.fetch=(async(_u,init)=>{
  const body=JSON.parse(String(init?.body));assert.equal(body.model,'claude-haiku-5-5');const n=round++;if(n===2)await finalGate;
  const blocks:any[]=[{type:'thinking',thinking:'private',signature:`sig-${n}`}];
  if(!n)blocks.push(...hosted);
  blocks.push({type:'text',text:n===2?'Final fixture answer.':`Fixture paragraph ${n}. `});
  if(n<2)blocks.push({type:'tool_use',id:`local-${n}`,name:n?'fixture_denied':'fixture_read',input:{}});
  const events=[{type:'message_start',message:{usage:{input_tokens:20,cache_read_input_tokens:0,cache_creation_input_tokens:0,server_tool_use:{web_search_requests:n?0:1}}}},
   ...blocks.flatMap((b,i)=>b.type==='text'?[{type:'content_block_start',index:i,content_block:{type:'text',text:''}},{type:'content_block_delta',index:i,delta:{type:'text_delta',text:b.text}},{type:'content_block_stop',index:i}]:b.type==='thinking'?[{type:'content_block_start',index:i,content_block:{type:'thinking'}},{type:'content_block_delta',index:i,delta:{type:'thinking_delta',thinking:b.thinking}},{type:'content_block_delta',index:i,delta:{type:'signature_delta',signature:b.signature}},{type:'content_block_stop',index:i}]:[{type:'content_block_start',index:i,content_block:b},{type:'content_block_stop',index:i}]),
   {type:'message_delta',delta:{stop_reason:n<2?'tool_use':'end_turn'},usage:{output_tokens:5}},{type:'message_stop'}];
  return new Response(events.map(e=>`data: ${JSON.stringify(e)}\n\n`).join(''),{headers:{'content-type':'text/event-stream'}});
 }) as typeof fetch;
 // Only the resource edge is substituted: approved fixture read vs explicit
 // denied fixture. ChatPage and the real Haiku normalization/loop are mounted.
 const sendFn=async(key:any,msgs:any,opts:any,chunk:any,search:any,done:any,signal:any)=>sendClaudeMessage(key,msgs,{...opts,maxTokens:opts.maxTokens??claudeChatCap(opts.model,'medium'),effort:'medium',thinkingBudget:0,maxToolRounds:4,webSearch:true,urlContext:true,codeInterpreter:true,clientTools:['fixture_read','fixture_denied'].map(name=>({name,description:'Fixture-only tool',parameters:{type:'object',properties:{}}})),onClientTool:async name=>{if(name==='fixture_denied')throw new Error('Owner denied fixture tool; nothing executed');executed++;return 'Approved local fixture result';}},chunk,search,done,signal);
 const old={id:'prior-assistant',role:'assistant',content:'Prior reply without tools',effectiveModel:'claude-opus-5-5'};
 const config={model:'claude-haiku-5-5',temperature:.7,maxTokens:1000,systemPrompt:'Fixture system',webSearch:true,urlContext:true,codeInterpreter:true,memory:false};
 function Harness({initial=[old]}:{initial?:any[]}){const [messages,setMessages]=useState<any[]>(initial),[input,setInput]=useState('Inspect the authorized fixtures');history=messages;return <ChatPage sessionKey="haiku-tool-bubble" apiKey="fixture" provider="anthropic" apiBase="/anthropic" config={config as any} messages={messages} setMessages={setMessages} input={input} setInput={setInput} onSpend={()=>{}} costPer1M={[.1,.5]} sendFn={sendFn as any}/>;}
 const text=(n:any):string=>typeof n==='string'?n:Array.isArray(n)?n.map(text).join(''):n?text(n.children):'';
 const bubbles=()=>root.root.findAll(n=>n.type==='div'&&n.props.className==='chat-bubble assistant');
 async function inspectBubble(b:any){
  assert.equal(b.findAllByType(InterleavedTurn).length,1,'existing shared turn renderer');
  assert.equal(b.findAllByType(ConversationEvidence).length,1,'existing shared evidence renderer');
  const rows=b.findAll(n=>n.type==='div'&&n.props.className==='tool-disclosure');assert.equal(rows.length,6,'each normalized event appears exactly once in its own response');
  assert.deepEqual(rows.map((n:any)=>text(n.findByProps({className:'tool-disclosure-title'}))),['web_search','web_fetch','code_execution','web_fetch','fixture_read','fixture_denied']);
  for(const [i,row] of rows.entries()){
   const toggle=row.findByProps({className:'tool-disclosure-head'});assert.equal(toggle.props['aria-expanded'],false);
   await act(async()=>toggle.props.onClick());assert.equal(row.findByProps({className:'tool-disclosure-head'}).props['aria-expanded'],true);
   assert.ok(text(row).includes(`Status · ${i===3||i===5?'failed':'executed'}`),'visible actual status');
   const output=row.findAll(n=>n.props['data-tool-preview']!==undefined);assert.equal(output.length,1);assert.ok(text(output[0]).length<=TOOL_PREVIEW_CHARS+1);
  }
  assert.ok(rows[2].findByProps({'data-tool-full-evidence':true}),'large output retained behind deliberate download');
  assert.match(text(rows[5]),/Owner denied fixture tool/);
  for(const row of rows)await act(async()=>row.findByProps({className:'tool-disclosure-head'}).props.onClick());
 }
 try{
  await act(async()=>{root=TestRenderer.create(<Harness/>);});await until(()=>sendButton(root)?.props.disabled===false);
  const send=root.root.findAllByType('button').find(b=>b.props.onClick?.name==='handleSend');assert.ok(send&&!send.props.disabled);let pending!:Promise<void>;
  await act(async()=>{pending=send.props.onClick();});await until(()=>round===3&&history.at(-1)?.toolEvents?.length===6);
  assert.equal(round,3);assert.equal(history.at(-1).isStreaming,true,'tool evidence visible before final prose completes');await inspectBubble(bubbles().at(-1));
  await act(async()=>{releaseFinal();await pending;});
  assert.equal(round,3);assert.equal(executed,1,'denied tool not executed');const response=history.filter(m=>m.role==='assistant').at(-1)!;
  assert.equal(response.effectiveModel,'claude-haiku-5-5');assert.deepEqual(response.toolEvents.map((e:any)=>e.id),['search','fetch','code','fetch-denied','local-0','local-1']);
  assert.ok(response.workLog?.some((e:any)=>e.model==='claude-haiku-5-5'&&e.turn===response.id),'safe activity belongs to this exact response');
  assert.equal(bubbles()[0].findAllByProps({className:'tool-disclosure'}).length,0,'prior bubble never receives current tool events');await inspectBubble(bubbles().at(-1));
  assert.doesNotMatch(response.content,/Approved local fixture result|code output|url_not_accessible/,'tool output is structured evidence, not prose');
  assert.equal(exportMessageFrom(response).toolEvents?.length,6);assert.equal(response.toolEvents[2].output.includes(large),true,'canonical output not truncated');
  const saved=createConversation('claude-chat','anthropic',{messages:history});await flushConversations();await act(async()=>root.unmount());
  __resetConversationsForTests();await ensureConversationsLoaded();const back=conversationById(saved.id)!;assert.deepEqual(back.messages.at(-1)!.toolEvents,response.toolEvents);assert.deepEqual(back.messages.at(-1)!.workLog,JSON.parse(JSON.stringify(response.workLog)),'all JSON-durable activity fields survive reload');
  await act(async()=>{root=TestRenderer.create(<Harness initial={back.messages}/>);});await inspectBubble(bubbles().at(-1));assert.equal(round,3,'reload never resends');
 }finally{releaseFinal();if(root)await act(async()=>root.unmount());globalThis.fetch=original;}
});
finishEvidenceSuite('Interact navigation');
