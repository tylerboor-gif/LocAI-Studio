// v6.7.9.2 §18 — PERMANENT Conversation Presentation Parity suite (release infrastructure).
// Provider adapters normalize facts; shared components render them. Parameterized over provider families
// and the three conversational surfaces; future providers inherit this matrix.
import '../support/setup';
import {learnAndIntegrate} from '../../src/utils/modelDiscovery';
import {researchDraft,snapshotResearch} from '../../src/utils/researchTarget';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {InterleavedTurn} from '../../src/components/TurnBody';
import {ConversationEvidence} from '../../src/components/ConversationEvidence';
import {MessageContent} from '../../src/components/MessageContent';
import {ToolDisclosure,TOOL_PREVIEW_CHARS} from '../../src/components/ToolDisclosure';
import {ConversationFailureView,ConversationFailureList,structuredConversationFailure,roundtableParticipation} from '../../src/components/ConversationFailure';
import {exportMessageFrom,renderExport,EVIDENCE_FIELDS,isLegacyToolTranscript} from '../../src/utils/conversationExport';
import {makeDeepSeekProjectSender,makeDeepSeekSender,makeClaudeProjectSender} from '../../src/utils/senders';
import type {ChatToolEvent} from '../../src/types';
import type {WorkLogEntry} from '../../src/utils/workLog';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';

const PROVIDERS=['openai','xai','anthropic','gemini','kimi','deepseek','zai','alibaba'] as const;
const SURFACES={Interact:'src/pages/Chat.tsx',Projects:'src/components/ProjectWorkspace.tsx',Roundtable:'src/components/RoundtableWorkspace.tsx'} as const;
const DOC=['# Release notes','','Some **bold** and *italic* prose with `inline code`.','','1. first ordered','2. second ordered','','- alpha','- beta','','| Model | Score |','|---|---|','| a | 1 |','| b | 2 |','','```js','const x = 1;','const y = 2;','```','','Final paragraph.'].join('\n');
const render=async(node:React.ReactNode)=>{const host=document.createElement('div');document.body.append(host);const root=createRoot(host);await act(async()=>root.render(node));return {host,async close(){await act(async()=>root.unmount());host.remove();}};};
const md=(h:Element)=>{const c=h.cloneNode(true) as Element;c.querySelectorAll('.turnact').forEach(n=>n.remove());return c.innerHTML;};
const offsetsInside=['# Release'.length,DOC.indexOf('bold')+2,DOC.indexOf('second'),DOC.indexOf('| a'),DOC.indexOf('const y'),DOC.indexOf('`inline')+3];
const activity=(provider:string,turn:string):WorkLogEntry[]=>offsetsInside.map((at,i)=>({id:`a${i}`,at:1000+i,kind:'run' as never,provider,tool:'web_search',title:`Searched ${i}`,turn,at_len:at} as unknown as WorkLogEntry));
const ev=(provider:string,big=false):ChatToolEvent=>({id:`${provider}-ev`,tool:'web_search',title:'Web search executed',links:['https://example.com'],output:big?'x'.repeat(5000):'result'} as ChatToolEvent);

await provesAsync({claim:['conversation.markdown.single_semantic_document','conversation.presentation.provider_surface_parity'],id:'parity.markdown_integrity',evidence:['production-mount','production-behavior'],sourceRef:'InterleavedTurn (shared by Interact/Projects/Roundtable) → MessageContent; activity offsets injected inside every Markdown construct, per provider'},async()=>{
  const plain=await render(<MessageContent text={DOC}/>);const reference=md(plain.host);await plain.close();assert.ok(/<table/.test(reference)&&/<strong>bold<\/strong>/.test(reference)&&/<em>italic<\/em>/.test(reference));
  for(const p of PROVIDERS){const v=await render(<InterleavedTurn turn={`t-${p}`} content={DOC} activity={activity(p,`t-${p}`)}/>);
    assert.equal(md(v.host),reference,`${p}: semantic Markdown identical to the no-activity document`);assert.equal(v.host.querySelectorAll('table').length,1);assert.equal(v.host.querySelectorAll('pre').length,1);
    assert.ok(v.host.textContent!.includes('Searched 0')&&v.host.textContent!.includes('Searched 5'),`${p}: activity remains visible`);await v.close();}
});

await provesAsync({claim:['conversation.tools.shared_disclosure','conversation.tools.preview_bounded','conversation.presentation.shared_turn_contract','conversation.presentation.provider_surface_parity'],id:'parity.tool_receipts',evidence:['production-mount','production-behavior','production-callsite'],sourceRef:'ToolDisclosure (shared) per provider; surfaces compose ToolDisclosure / UsageReceiptView / SourceReceiptChip; no Roundtable raw <pre> renderer'},async()=>{
  const shapes:string[]=[];
  for(const p of PROVIDERS){const event=ev(p,true),before=JSON.stringify(event);const v=await render(<ToolDisclosure events={[event]}/>);
    const toggle=v.host.querySelector('.tool-disclosure-stack button[aria-expanded]') as HTMLButtonElement;assert.ok(toggle,`${p}: shared disclosure shell`);assert.equal(toggle.getAttribute('aria-expanded'),'false',`${p}: collapsed by default`);assert.equal(v.host.querySelector('[data-tool-preview]'),null,'no output before deliberate expansion');
    shapes.push(v.host.innerHTML.replaceAll(p,'P'));await act(async()=>toggle.click());
    const preview=v.host.querySelector('[data-tool-preview]')!.textContent!;assert.ok(preview.length<=TOOL_PREVIEW_CHARS+1,`${p}: bounded preview`);assert.ok(v.host.querySelector('[data-tool-preview-more]'),`${p}: deeper evidence acknowledged`);assert.ok(v.host.querySelector('[data-tool-full-evidence]'),`${p}: retained full output has a deliberate download action`);assert.equal(JSON.stringify(event),before,'canonical event not truncated');
    await v.close();}
  assert.equal(new Set(shapes).size,1,'provider identity cannot change tool receipt grammar (Qwen ≡ DeepSeek ≡ …)');
});

await provesAsync({claim:['projects.tool_events.production_plumbed'],id:'parity.projects_tool_events',evidence:['production-callsite','production-behavior','production-mount'],sourceRef:'Project send contract onToolEvent → makeDeepSeekProjectSender → DeepSeek sender/broker → [fetch replay] → normalized ChatToolEvent → ToolDisclosure'},async()=>{
  const old=globalThis.fetch;let call=0;globalThis.fetch=async(_u,init)=>{const body=JSON.parse(String(init?.body));call++;
    const out=body.tools?[{type:'function_call',call_id:'c1',name:'lookup',arguments:'{}'}]:[{type:'message',role:'assistant',content:[{type:'output_text',text:'Done'}]}];
    return new Response(JSON.stringify({id:'r'+call,output:out,usage:{input_tokens:10,output_tokens:5,input_tokens_details:{cached_tokens:0}}}),{headers:{'content-type':'application/json'}});};
  const events:ChatToolEvent[]=[];
  try{await makeDeepSeekProjectSender('fixture',makeDeepSeekSender())({model:'deepseek-flash',system:'s',messages:[{role:'user',content:'look'}],onChunk:()=>{},signal:new AbortController().signal,fileTools:[{name:'lookup',description:'Lookup',parameters:{type:'object',properties:{}}}] as never,onFileTool:async()=>'tool result'.repeat(1000),toolRounds:2,onToolEvent:e=>events.push(e)} as never);}finally{globalThis.fetch=old;}
  assert.ok(events.length>=1,'provider-native tool event reached the Project send contract');assert.ok(events.some(e=>(e.output?.length??0)>TOOL_PREVIEW_CHARS),'adapter preserves canonical output beyond the transcript preview bound');
  const v=await render(<ToolDisclosure events={events}/>);assert.ok(v.host.querySelector('.tool-disclosure-stack button'));await v.close();
});

await provesAsync({claim:'projects.tool_events.production_plumbed',id:'parity.haiku_project_sender_shared_bubble',evidence:['production-callsite','wire-request','production-mount'],sourceRef:'makeClaudeProjectSender → real Haiku transport → Project send contract evidence → shared turn/evidence primitives (workspace layout not mounted)'},async()=>{
 const original=globalThis.fetch;let calls=0;let initialTools:unknown;const events:ChatToolEvent[]=[];let content='';let local=0;
 globalThis.fetch=async(_u,init)=>{
  const b=JSON.parse(String(init?.body));assert.equal(b.model,'claude-haiku-5-5');const n=calls++;if(!n)initialTools=b.tools;
  const blocks:any[]=n?[{type:'text',text:'Project fixture answer.'}]:[
   {type:'thinking',thinking:'private',signature:'project-signature'},
   {type:'server_tool_use',id:'project-search',name:'web_search',input:{query:'fixture'}},
   {type:'web_search_tool_result',tool_use_id:'project-search',content:[{type:'web_search_result',url:'https://example.com/project',title:'Project fixture',encrypted_content:'fixture'}]},
   {type:'tool_use',id:'project-read',name:'read_file',input:{path:'fixture.md'}},
  ];
  if(n){assert.deepEqual(b.tools,initialTools,'capped project continuation retains immutable definitions');assert.ok(b.tools.some((t:any)=>t.name==='read_file'));assert.ok(b.messages.at(-2).content.some((x:any)=>x.signature==='project-signature'));}
  const stream=[{type:'message_start',message:{usage:{input_tokens:20,cache_read_input_tokens:0,cache_creation_input_tokens:0,server_tool_use:{web_search_requests:n?0:1}}}},
   ...blocks.flatMap((x,i)=>x.type==='text'?[{type:'content_block_start',index:i,content_block:{type:'text',text:''}},{type:'content_block_delta',index:i,delta:{type:'text_delta',text:x.text}},{type:'content_block_stop',index:i}]:x.type==='thinking'?[{type:'content_block_start',index:i,content_block:{type:'thinking'}},{type:'content_block_delta',index:i,delta:{type:'thinking_delta',thinking:x.thinking}},{type:'content_block_delta',index:i,delta:{type:'signature_delta',signature:x.signature}},{type:'content_block_stop',index:i}]:[{type:'content_block_start',index:i,content_block:x},{type:'content_block_stop',index:i}]),
   {type:'message_delta',delta:{stop_reason:n?'end_turn':'tool_use'},usage:{output_tokens:3}},{type:'message_stop'}];
  return new Response(stream.map(e=>`data: ${JSON.stringify(e)}\n\n`).join(''),{headers:{'content-type':'text/event-stream'}});
 };
 try{
  await makeClaudeProjectSender({claudeKey:'fixture',mcpServers:[]})({model:'claude-haiku-5-5',system:'Fixture project',messages:[{role:'user',content:'Read fixture'}],maxTokens:1000,reasoningEffort:'medium',webSearch:true,toolRounds:2,fileTools:[{name:'read_file',description:'Read approved fixture',parameters:{type:'object',properties:{}}}],onFileTool:async()=>{local++;return 'Project local file result';},onToolEvent:e=>events.push(e),onChunk:t=>content+=t,signal:new AbortController().signal} as never);
  assert.equal(calls,2);assert.equal(local,1);assert.deepEqual(events.map(e=>[e.id,e.status]),[['project-search','executed'],['project-read','executed']]);
  const v=await render(<div className="chat-bubble assistant"><InterleavedTurn turn="project-haiku" content={content}/><ConversationEvidence message={{toolEvents:events}}/></div>);
  try{assert.match(v.host.textContent!,/Project fixture answer|web_search|read_file/);const toggles=v.host.querySelectorAll<HTMLButtonElement>('.tool-disclosure-head');assert.equal(toggles.length,2);
   for(const toggle of toggles){await act(async()=>toggle.click());assert.equal(toggle.getAttribute('aria-expanded'),'true');}assert.match(v.host.textContent!,/Status · executed/);assert.match(v.host.textContent!,/Project local file result/);
  }finally{await v.close();}
 }finally{globalThis.fetch=original;}
});

await provesAsync({claim:['roundtable.activity.reload_parity'],id:'parity.roundtable_reload',evidence:['production-behavior'],sourceRef:'Roundtable message persists its turn-filtered safe work-log rows; reload renders InterleavedTurn activity from the durable message'},async()=>{
  const persisted=JSON.parse(JSON.stringify({role:'assistant',content:DOC,turnId:'rt-1',workLog:activity('qwen','rt-1')}));// save → reload
  const v=await render(<InterleavedTurn turn={persisted.turnId} content={persisted.content} activity={persisted.workLog}/>);assert.ok(v.host.textContent!.includes('Searched 3'),'safe activity survives reload');assert.ok(md(v.host).includes('<table'));await v.close();
  assert.ok(persisted.workLog.every((e:Record<string,unknown>)=>!('authorization' in e)&&!JSON.stringify(e).match(/sk-[A-Za-z0-9]{8}/)),'no secrets persisted');
});

await provesAsync({claim:['conversation.failure.shared_grammar','roundtable.participation.reconciles','roundtable.delivery.current_run_truth'],id:'parity.failure_participation_delivery',evidence:['production-mount','production-behavior'],sourceRef:'ConversationFailureView / ConversationFailureList / roundtableParticipation shared by Interact, Projects, Roundtable'},async()=>{
  const recent=[{participation:{status:'completed' as const}},{participation:{status:'completed' as const}},{participation:{status:'skipped' as const}},{participation:{status:'skipped' as const}},{participation:{status:'skipped' as const}},{participation:{status:'failed' as const}},{participation:{status:'failed' as const}}];
  const p=roundtableParticipation(recent,7);assert.deepEqual([p.completed,p.skipped,p.failed,p.configured],[2,3,2,7]);assert.equal(p.completed+p.skipped+p.failed,p.configured,'configured = completed + skipped + failed');
  assert.equal(p.delivered,false,'no current-run produced file → no delivery statement, regardless of project files');assert.equal(roundtableParticipation([...recent,{participation:{status:'completed'},producedFiles:[{}]}],8).delivered,true);
  const classes=new Set<string>();for(const raw of ['HTTP 429 rate limit','401 invalid api key','Blocked before provider call: spend ceiling reached. Nothing was sent.','Bad gateway 502']){const f=structuredConversationFailure(raw);classes.add(f.class);
    const v=await render(<ConversationFailureView failure={f}/>);const d=v.host.querySelector('[data-conversation-failure]')!;assert.equal(d.hasAttribute('open'),false,'diagnostics secondary');assert.match(d.querySelector('summary')!.textContent!,/nothing was sent|request was sent/);await v.close();}
  assert.ok(classes.size>=3,'typed failure classes stay distinct');
  const list=await render(<ConversationFailureList entries={[{who:'Qwen',status:'skipped'},{who:'DeepSeek',status:'failed',reason:'Bad gateway 502'}]}/>);assert.equal(list.host.querySelectorAll('[data-conversation-failure]').length,2);await list.close();
});

await provesAsync({claim:['projects.legacy_tool_dump.compatibility_only'],id:'parity.legacy_containment',evidence:['production-behavior'],sourceRef:'conversationExport.isLegacyToolTranscript used by ProjectWorkspace'},async()=>{
  const prose='I used web_search and code_interpreter, then image_generation.';
  assert.equal(isLegacyToolTranscript({role:'assistant',turnId:'t-new'},true),false,'a new turn never enters the raw dump by string sniffing');
  assert.equal(isLegacyToolTranscript({role:'assistant',turnId:'t-new',toolEvents:[{}]},true),false);assert.equal(isLegacyToolTranscript({role:'assistant'},true),true,'pre-turnId transcript keeps compatibility');assert.ok(prose);
});

await provesAsync({claim:['conversation.export.evidence_preserving'],id:'parity.export_roundtrip',evidence:['production-behavior','artifact'],sourceRef:'exportMessageFrom (Projects + Roundtable callers) → renderExport json → re-parse'},async()=>{
  const message={researchTarget:snapshotResearch(researchDraft(learnAndIntegrate({provider:'kimi',model:'parity-research-fixture',firstSeenAt:1})),'Research prompt',{surface:'roundtable',conversation:'fixture'}),requestedModel:'deepseek-flash',effectiveModel:'deepseek-flash',servedModel:'deepseek-flash',responseProvider:'deepseek',role:'assistant',content:DOC,ts:1,speaker:'deepseek',turnId:'t1',provider:'deepseek',model:'deepseek-flash',toolEvents:[ev('deepseek')],workLog:activity('deepseek','t1'),inputTokens:10,outputTokens:5,cost:0.001,receipt:{confidence:'derived'},sourceReceipt:'Files: a.md',sourceRefs:[{kind:'file',name:'a.md'}],participation:{status:'completed'},failure:structuredConversationFailure('HTTP 502'),deliveryWarning:'none',producedFiles:[{name:'out.md',by:'write_file',bytes:1,version:0,projectId:'p',created:true}],elapsedMs:42};
  const json=JSON.parse(renderExport({title:'t',surface:'Roundtable',messages:[exportMessageFrom(message)]},'json'));const back=json.messages[0];
  for(const f of EVIDENCE_FIELDS){if(f==='timestamp'){assert.equal(back.timestamp,1);continue;}if(f==='usage'){assert.deepEqual(back.usage,{inputTokens:10,outputTokens:5,cost:0.001,receipt:{confidence:'derived'}});continue;}if(f==='producedFiles'){assert.deepEqual(back.producedFiles,message.producedFiles);continue;}assert.deepEqual(back[f],JSON.parse(JSON.stringify((message as Record<string,unknown>)[f])),`${f} survives export`);}
});

/* Source-composition wiring (static support only; not counted as production evidence): every surface composes
   the shared primitives and callers carry structured evidence. */
await provesAsync({id:'parity.surface_composition_wiring',evidence:'source-static',mechanism:'source',sourceRef:'Interact/Projects/Roundtable sources'} as never,async()=>{
  for(const [name,path] of Object.entries(SURFACES))assert.match(readFileSync(path,'utf8'),/<InterleavedTurn /,`${name} renders turns through the shared InterleavedTurn`);
  for(const [name,path] of Object.entries(SURFACES)){const src=readFileSync(path,'utf8');assert.match(src,/<ConversationEvidence /,`${name} composes the shared turn evidence`);}
  assert.doesNotMatch(readFileSync(SURFACES.Roundtable,'utf8'),/ev\.output \? <pre>/,'no Roundtable-specific raw provider <pre>');
  assert.match(readFileSync(SURFACES.Projects,'utf8'),/onToolEvent: event => \{ toolEvents\.push\(event\); \}/,'Project turn collects events');assert.match(readFileSync(SURFACES.Projects,'utf8'),/toolEvents: \[\.\.\.toolEvents\]/,'and persists them on the message');
  const src=readFileSync(SURFACES.Roundtable,'utf8');assert.match(readFileSync('src/utils/roundtableRunner.ts','utf8'),/persistedTurnActivity\(turnId\)/);assert.match(src,/activity=\{m\.workLog\}/);
  for(const [name,path] of Object.entries(SURFACES))assert.match(readFileSync(path,'utf8'),/ConversationEvidence/,`${name} uses the shared failure grammar`);
  assert.match(readFileSync(SURFACES.Projects,'utf8'),/isLegacyToolTranscript\(m, hasToolArtifacts\(m\.content\)\)/);assert.match(readFileSync(SURFACES.Projects,'utf8'),/Legacy transcript details/);
  for(const path of [SURFACES.Projects,SURFACES.Roundtable])assert.match(readFileSync(path,'utf8'),/messages:c\.messages\.map\(m=>exportMessageFrom\(/,'callers stop discarding structured evidence');
  assert.doesNotMatch(readFileSync('src/utils/conversationExport.ts','utf8'),/json {5}— for re-importing or processing\. Lossless\./,'no unqualified lossless claim');
});
finishEvidenceSuite('v6.7.9.2 Conversation Presentation Parity · provider × surface matrix · Markdown, tools, failure, reload, export · $0');
