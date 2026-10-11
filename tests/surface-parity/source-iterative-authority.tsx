import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act, useState } from 'react';
import TestRenderer from 'react-test-renderer';
import { createLocaiSourceAuthority, SOURCE_TOOL_NAMES } from '../../src/utils/locaiSourceAuthority';
import { setRepoTransport } from '../../src/utils/repoIntel';
import { buildLocaiSourceContext } from '../../src/utils/locaiSourceContext';
import { ProjectWorkspace, LocaiSourceCard } from '../../src/components/ProjectWorkspace';
import { RoundtableWorkspace } from '../../src/components/RoundtableWorkspace';
import { ChatPage } from '../../src/pages/Chat';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newProject, saveProjects } from '../../src/utils/projectChat';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const settle=()=>act(async()=>{await new Promise(r=>setTimeout(r,30));});
let calls:string[]=[],fail=false;
setRepoTransport({status:async()=>({snapshot:'current',files:2,indexedAt:1,readOnly:true,operations:['search','list','read']}),search:async q=>{calls.push('search:'+q);if(fail)throw new Error('fixture unavailable');return{snapshot:'current',indexedAt:1,query:q,files:1,lines:1,readOnly:true,hits:[{path:'src/utils/pricing.ts',hash:'h1',startLine:1,endLine:1,text:'export const currentPrice = 7;',reason:'symbol'}]};},list:async()=>{calls.push('list');return{snapshot:'current',paths:['src/utils/pricing.ts'],readOnly:true};},read:async(path,start=1,end=80)=>{calls.push('read:'+path);if(fail)throw new Error('fixture unavailable');return{snapshot:'current',path,hash:'h1',startLine:start,endLine:end,text:'export const currentPrice = 7;',readOnly:true};}});
async function chain(tools:any[],run:(name:string,args:any)=>Promise<string>,enabled=true){
 assert.deepEqual(tools.filter(t=>SOURCE_TOOL_NAMES.has(t.name)).map(t=>t.name).sort(),enabled?[...SOURCE_TOOL_NAMES].sort():[]);
 if(!enabled)return;
 const s=JSON.parse(await run('locai_source_search',{query:'pricing'}));const l=JSON.parse(await run('locai_source_list',{path:'src/utils'}));const r=JSON.parse(await run('locai_source_read',{path:l.result.paths[0],start:1,end:1000}));const again=JSON.parse(await run('locai_source_search',{query:'currentPrice'}));
 assert.equal(s.currentTree,true);assert.equal(r.currentTree,true);assert.equal(again.snapshot,'current');assert.equal(r.result.endLine,120);assert.match(r.authority,/Memory is historical/);assert.ok(!tools.some(t=>/workspace_write|source_write|source_run/.test(t.name)));
}
await provesAsync({claim:'source.iterative_authority',id:'v673.source.modes_failures_precedence',evidence:'production-behavior',sourceRef:'createLocaiSourceAuthority + buildLocaiSourceContext → read-only current indexed source'},async()=>{
 for(const [prompt,mode,enabled]of [['LocAI pricing registry','auto',true],['unrelated question','auto',false],['LocAI looks great','auto',false],['thanks','armed',true],['LocAI pricing registry','off',false]] as const){calls=[];const authority=createLocaiSourceAuthority(prompt,mode);await chain(authority.tools,authority.run,enabled);if(!enabled)assert.equal(calls.length,0);}
 const events:string[]=[];fail=true;const a=createLocaiSourceAuthority('LocAI code','auto',receipt=>events.push(receipt));const result=JSON.parse(await a.run('locai_source_search',{query:'pricing'}));assert.equal(result.currentTree,false);assert.match(result.instruction,/Do not treat Memory as current/);assert.match(events[0],/unavailable/);
 const context=await buildLocaiSourceContext('LocAI pricing registry',{mode:'auto'});assert.match(context!.context,/current repo retrieval failed/);assert.match(context!.receipt,/unavailable/);assert.ok(context!.refs.length===0);fail=false;
});
const cases=[{mode:'auto',prompt:'LocAI pricing registry',enabled:true,memory:false},{mode:'auto',prompt:'What is two plus two?',enabled:false,memory:false},{mode:'armed',prompt:'thanks',enabled:true,memory:false},{mode:'off',prompt:'LocAI pricing registry',enabled:false,memory:false},{mode:'armed',prompt:'LocAI pricing registry',enabled:true,memory:true,fail:true}] as const;
const config={model:'gpt-6-sol',systemPrompt:'',temperature:1,maxTokens:1000,webSearch:false,codeInterpreter:false,xSearch:false,memory:false} as any;
await provesAsync({claim:['release.locai_source_regression_preserved','source.surface_composition','owner.04.01','owner.04.04','owner.04.05'],id:'v673.source.interact_gpt_anthropic_memory_independent',evidence:['production-mount','production-callsite','production-behavior'],sourceRef:'ChatPage real send → source appTools + onClientTool, Memory off'},async()=>{
 for(const [provider,model,base]of [['gpt','gpt-6-sol','/openai/v1'],['anthropic','claude-sonnet-5-5','/anthropic/v1']] as const){
 for(const scenario of cases){fail='fail'in scenario&&scenario.fail;calls=[];let sent=0;let root!:TestRenderer.ReactTestRenderer;
 const sender=async(_key:any,_messages:any,opts:any,onChunk:any,_search:any,onDone:any)=>{sent++;if(fail){const denied=JSON.parse(await opts.onClientTool('locai_source_search',{query:'pricing'}));assert.equal(denied.currentTree,false);assert.match(denied.instruction,/Do not treat Memory/);}else await chain(opts.appTools??[],opts.onClientTool,scenario.enabled);onChunk('Current implementation is confirmed.');onDone({inputTokens:10,outputTokens:5,cost:0});};
 function Fixture(){const [messages,setMessages]=useState<any[]>([]),[input,setInput]=useState(scenario.prompt);return <ChatPage sessionKey={`source-${provider}`} apiKey="fixture" config={{...config,model,memory:scenario.memory}} messages={messages} setMessages={setMessages} input={input} setInput={setInput} apiBase={base} provider={provider} onSpend={()=>{}} onRunAppTool={undefined} sendFn={sender as never}/>;}
 await act(async()=>{root=TestRenderer.create(<Fixture/>);});await settle();await act(async()=>root.root.findByProps({'data-locai-mode':scenario.mode}).props.onClick());await act(async()=>{await root.root.findAll(n=>n.type==='button'&&n.props.title==='Send (Enter)')[0].props.onClick();});await settle();assert.equal(sent,1,JSON.stringify(root.toJSON()).slice(-5000));assert.equal(root.root.findAll(n=>typeof n.type==='string'&&n.props['data-source-receipt']!==undefined).length>0,scenario.enabled);if(fail)assert.match(JSON.stringify(root.toJSON()),/unavailable/);if(!scenario.enabled)assert.equal(calls.length,0,'Surface '+provider+' '+scenario.mode+': '+JSON.stringify(calls));await act(async()=>root.unmount());}
 fail=false;
 }
});
await provesAsync({claim:['release.locai_source_regression_preserved','source.surface_composition','owner.04.01','owner.04.04','owner.04.05'],id:'v673.source.projects_roundtable_gpt_anthropic',evidence:['production-mount','production-callsite','production-behavior'],sourceRef:'ProjectWorkspace.onSend and RoundtableWorkspace.runSpeaker actual iterative source authority'},async()=>{
 await ensureProjectsLoaded();
 for(const [provider,model]of [['gpt','gpt-6-sol'],['anthropic','claude-sonnet-5-5']] as const){
  for(const scenario of cases){fail='fail'in scenario&&scenario.fail;calls=[];const p=newProject('Source project');p.locaiSource={mode:scenario.mode};p.tools={memory:scenario.memory};p.chats[0].model=model;setProjects([p]);let sent=0;let root!:TestRenderer.ReactTestRenderer;
  await act(async()=>{root=TestRenderer.create(<ProjectWorkspace provider={provider==='anthropic'?'claude':provider} accent="#888" models={[{id:model,label:model}]} onSend={async a=>{sent++;if(fail){const denied=JSON.parse(await a.onFileTool!('locai_source_search',{query:'pricing'}));assert.equal(denied.currentTree,false);assert.match(denied.instruction,/Do not treat Memory/);}else await chain(a.fileTools??[],a.onFileTool!,scenario.enabled);a.onChunk('Current source checked.');}}/>);});
  const input=root.root.findAll(n=>n.type==='textarea'&&n.props.placeholder?.includes('message'))[0]??root.root.findAll(n=>n.type==='textarea'&&n.props.rows===1)[0];assert.ok(input);await act(async()=>input.props.onChange({target:{value:scenario.prompt}}));await act(async()=>{await root.root.findAll(n=>n.type==='button'&&n.children.includes('Send'))[0].props.onClick();});await settle();assert.equal(sent,1);if(!scenario.enabled)assert.equal(calls.length,0,'Project '+provider+' '+scenario.mode+': '+JSON.stringify(calls));await act(async()=>root.unmount());calls=[];
  const t=newProject('Source table');t.roundtable={participants:[provider],models:{[provider]:model},builder:null,rounds:1,locaiSource:scenario.mode,tools:{[provider]:{memory:scenario.memory}}} as never;await saveProjects('compare',[t]);sent=0;
  await act(async()=>{root=TestRenderer.create(<RoundtableWorkspace connections={[]} available={[provider]} models={{[provider]:[{id:model,label:model}]}} runSpeaker={async a=>{sent++;if(fail){const denied=JSON.parse(await a.onFileTool!('locai_source_search',{query:'pricing'}));assert.equal(denied.currentTree,false);assert.match(denied.instruction,/Do not treat Memory/);}else await chain(a.fileTools??[],a.onFileTool!,scenario.enabled);a.onChunk('Current source checked.');a.onFinishReason?.('stop');}}/>);});
  await settle();const composer=root.root.findAll(n=>n.type==='textarea'&&n.props.placeholder?.startsWith('Put a question'))[0];assert.ok(composer);await act(async()=>composer.props.onChange({target:{value:scenario.prompt}}));await act(async()=>{await root.root.findAll(n=>n.type==='button'&&n.children.includes('Ask the room'))[0]?.props.onClick();});await settle();assert.equal(sent,1);if(fail)assert.match(JSON.stringify(root.toJSON()),/unavailable/);if(!scenario.enabled)assert.equal(calls.length,0,'Surface '+provider+' '+scenario.mode+': '+JSON.stringify(calls));await act(async()=>root.unmount());}
 fail=false;
 }
 setRepoTransport(null);
});
await provesAsync({claim:'ui.corrective_controls',id:'v673.projects.deep_work_compact_topic',evidence:['production-mount','production-behavior'],sourceRef:'LocaiSourceCard single-line topic → Prepare map → shared bounded repo search'},async()=>{
 fail=false;setRepoTransport({search:async()=>({snapshot:'current',indexedAt:1,query:'pricing',files:1,lines:1,readOnly:true,hits:[{path:'src/utils/pricing.ts',hash:'h',startLine:1,endLine:1,text:'current',reason:'symbol'}]}),read:async()=>{throw new Error('not needed');}});
 let root!:TestRenderer.ReactTestRenderer,changed:any;await act(async()=>{root=TestRenderer.create(<LocaiSourceCard project={newProject('Map')} onPatch={n=>changed=n}/>);});const input=root.root.findByProps({'aria-label':'Subsystem to map'});assert.equal(input.type,'input');assert.equal(input.props.placeholder,'pricing registry');assert.equal(root.root.findAllByType('textarea').length,0);await act(async()=>input.props.onChange({target:{value:'pricing registry'}}));await act(async()=>root.root.findByProps({'data-locai-digest':true}).props.onClick());assert.equal(changed.digest.snapshot,'current');assert.equal(changed.digest.topic,'pricing registry');await act(async()=>root.unmount());setRepoTransport(null);
});
finishEvidenceSuite('Iterative LocAI Source across shared surfaces · $0');
