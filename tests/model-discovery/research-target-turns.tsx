import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import {ChatPage} from '../../src/pages/Chat';
import {ProjectWorkspace} from '../../src/components/ProjectWorkspace';
import {RoundtableWorkspace} from '../../src/components/RoundtableWorkspace';
import {ResearchTargetPill} from '../../src/components/ResearchTargetPill';
import {learnAndIntegrate,packetBrief,packetFor,PACKET_FIELDS} from '../../src/utils/modelDiscovery';
import {exportMessageFrom} from '../../src/utils/conversationExport';
import {ensureConversationsLoaded,createConversation,flushConversations,__resetConversationsForTests} from '../../src/utils/conversationStore';
import {useInteractConversation} from '../../src/hooks/useInteractConversation';
import {newProject,saveProjects,loadProjects} from '../../src/utils/projectChat';
import {ensureProjectsLoaded,setProjects,getProjects} from '../../src/utils/projectStore';
import {connections} from '../support/fixtures';
import type {ChatMessage} from '../../src/types';
import type {QualificationInsertion} from '../../src/components/QualificationDraftPanel';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const packet=learnAndIntegrate({provider:'anthropic',model:'unpublished-research-target-6854',firstSeenAt:1});
const request=(id:string):QualificationInsertion=>({id,text:packetBrief(packet),packet,targetPage:'gpt-chat'});
const settle=async()=>{for(let i=0;i<5;i++)await act(async()=>{await new Promise(r=>setTimeout(r,15));});};
const click=async(root:TestRenderer.ReactTestRenderer,label:string)=>{const button=root.root.findAllByType('button').find(n=>n.children.join('')===label);assert.ok(button,label);await act(async()=>{await button.props.onClick();});await settle();};
const textField=(root:TestRenderer.ReactTestRenderer,match:string)=>root.root.findAllByType('textarea').find(n=>String(n.props.placeholder).startsWith(match))!;
const assertPair=(messages:Array<{role:string;content:string;researchTarget?:ChatMessage['researchTarget']}>)=>{
 const user=messages.find(m=>m.role==='user')!,reply=messages.find(m=>m.role==='assistant')!;
 assert.ok(user.researchTarget);assert.equal(reply.researchTarget?.requestId,user.researchTarget.requestId);
 assert.equal(user.researchTarget.submittedPrompt,user.content);assert.equal(user.researchTarget.packet.model,packet.model);
 assert.deepEqual(exportMessageFrom(user).researchTarget,user.researchTarget);
 assert.deepEqual(exportMessageFrom(reply).researchTarget,reply.researchTarget);
 assert.ok(PACKET_FIELDS.every(f=>user.researchTarget!.packet.facts[f].status==='unknown'));
 return user.researchTarget;
};

await provesAsync({claim:'models.qualification_packet',id:'v6854.research.interact_normal_send_conflict_and_snapshot',evidence:['production-mount','production-behavior'],sourceRef:'Real ChatPage normal Send, canonical QualificationInsertion, editable prompt and immutable message snapshot'},async()=>{
 await ensureConversationsLoaded();const owner=createConversation('gpt-chat','openai',{input:'Owner draft',config:{model:'gpt-6.1-sol',systemPrompt:'',temperature:.7,maxTokens:1000,memory:false}});
 let messages:ChatMessage[]=[],wire:unknown;let root!:TestRenderer.ReactTestRenderer;
 function Host({insertion}:{insertion:QualificationInsertion|null}){
  const session=useInteractConversation('gpt-chat','openai',{model:'gpt-6.1-sol',systemPrompt:'',temperature:.7,maxTokens:1000,memory:false});const {input,setInput,messages:items,setMessages:setItems}=session;messages=items;
  return <ChatPage sessionKey="gpt-chat" scopeKey={session.scopeKey} provider="gpt" apiKey="fixture" apiBase="/openai" config={{model:'gpt-6.1-sol',systemPrompt:'',temperature:.7,maxTokens:1000,memory:false}} messages={items} setMessages={setItems} input={input} setInput={setInput} onSpend={()=>{throw Error('No paid usage');}} qualificationInsertion={insertion} sendFn={async(_key,history,_opts,onChunk)=>{wire=history;onChunk('Candidate: verify official documentation https://platform.openai.com/docs/overview . Contradiction remains unresolved.');}}/>;
 }
 await act(async()=>{root=TestRenderer.create(<Host insertion={null}/>);});await settle();
 try{
  await act(async()=>root.update(<Host insertion={request('cancel')}/>));await settle();assert.equal(textField(root,'Send a message').props.value,'Owner draft');await click(root,'Cancel');assert.equal(textField(root,'Send a message').props.value,'Owner draft');
  await act(async()=>root.update(<Host insertion={request('append')}/>));await settle();await click(root,'Append research');
  assert.ok(textField(root,'Send a message').props.value.startsWith('Owner draft\n\n'));assert.equal(root.root.findAllByType(ResearchTargetPill).length,1);
  await flushConversations();await act(async()=>root.unmount());await act(async()=>{root=TestRenderer.create(<Host insertion={null}/>);});await settle();assert.equal(root.root.findAllByType(ResearchTargetPill).length,1,'draft attachment recovers with actual conversation');
  await act(async()=>textField(root,'Send a message').props.onChange({target:{value:'Owner edited request: inspect target only'}}));
  const send=root.root.findAllByType('button').find(n=>n.props.title==='Send (Enter)')!;assert.ok(send);await act(async()=>send.props.onClick());await settle();
  const snapshot=assertPair(messages);assert.equal(snapshot.submittedPrompt,'Owner edited request: inspect target only');
  assert.ok(!JSON.stringify(wire).includes('researchTarget'));assert.ok(!JSON.stringify(wire).includes(packet.id),'metadata adds no hidden research prompt to wire');
  assert.equal(root.root.findAllByType(ResearchTargetPill).length,2);assert.equal(packetFor(packet.provider,packet.model)!.state,'unqualified');
  await flushConversations();await act(async()=>root.unmount());__resetConversationsForTests();await ensureConversationsLoaded();await act(async()=>{root=TestRenderer.create(<Host insertion={null}/>);});await settle();assert.equal(root.root.findAllByType(ResearchTargetPill).length,2,'sent pair reloads from canonical conversation store');assert.equal(assertPair(messages).requestId,snapshot.requestId);assert.ok(root.root.findByType(ChatPage).props.scopeKey.includes(owner.id));
 }finally{await act(async()=>root.unmount());}
});

await provesAsync({claim:'models.qualification_packet',id:'v6854.research.projects_real_send_reload',evidence:['production-mount','production-behavior'],sourceRef:'ProjectWorkspace actual composer → onSend edge fixture → persisted ProjectMessage → replay'},async()=>{
 await ensureProjectsLoaded();const project=newProject('Research fixture project');setProjects([project]);let root!:TestRenderer.ReactTestRenderer,wire:unknown;
 const props={provider:'gpt' as const,accent:'#888',models:[{id:'gpt-6.1-sol',label:'Qualified researcher'}],onSend:async(a:import('../../src/components/ProjectWorkspace').SendArgs)=>{wire=a.messages;a.onChunk('Proposed findings: https://platform.openai.com/docs/overview . Limits Unknown.');}};
 await act(async()=>{root=TestRenderer.create(<ProjectWorkspace {...props}/>);});await settle();
 try{
  await act(async()=>root.update(<ProjectWorkspace {...props} qualificationInsertion={request('project')}/>));await settle();
  assert.ok(textField(root,'Message ').props.value.includes(packet.id));assert.equal(root.root.findAllByType(ResearchTargetPill).length,1);
  await act(async()=>textField(root,'Message ').props.onChange({target:{value:'Owner project research question'}}));await click(root,'Send');
  const saved=getProjects().find(p=>p.id===project.id)!;assert.equal(saved.chats[0].id,project.chats[0].id);const target=assertPair(saved.chats[0].messages);
  assert.ok(!JSON.stringify(wire).includes('researchTarget'));assert.ok(!JSON.stringify(wire).includes(packet.id));
  await act(async()=>root.unmount());await act(async()=>{root=TestRenderer.create(<ProjectWorkspace {...props}/>);});await settle();assert.equal(root.root.findAllByType(ResearchTargetPill).length,2);assert.equal(root.root.findAllByType(ResearchTargetPill)[1].props.target.requestId,target.requestId);
 }finally{await act(async()=>root.unmount());}
});

await provesAsync({claim:'models.qualification_packet',id:'v6854.research.roundtable_distinct_seats_and_reload',evidence:['production-mount','production-behavior'],sourceRef:'RoundtableWorkspace normal Ask → two fixture seats → distinct persisted research replies and shared request association'},async()=>{
 const project=newProject('Research fixture room');project.roundtable={participants:['gpt','kimi'],models:{gpt:'gpt-6.1-sol',kimi:'kimi-k3'},rounds:1,spendCeiling:5,spendPosture:{schema:1,mode:'advisory',targetUsd:5,origin:'user-selection',confirmedAt:1},locaiSource:'off'} as never;await saveProjects('compare',[project]);let root!:TestRenderer.ReactTestRenderer;const wires:unknown[]=[];
 const props={connections,available:['gpt','kimi'] as const,models:{gpt:[{id:'gpt-6.1-sol',label:'GPT'}],kimi:[{id:'kimi-k3',label:'Kimi'}]},runSpeaker:async(a:import('../../src/components/RoundtableWorkspace').SpeakerRunArgs)=>{wires.push(a.messages);a.onChunk(`${a.speaker} candidate findings; https://platform.openai.com/docs/overview . Discrepancy not resolved.`);}};
 await act(async()=>{root=TestRenderer.create(<RoundtableWorkspace {...props} available={['gpt','kimi']}/>);});await settle();
 try{
  await act(async()=>root.update(<RoundtableWorkspace {...props} available={['gpt','kimi']} qualificationInsertion={request('room')}/>));await settle();assert.ok(textField(root,'Put a question').props.value.includes(packet.id));
  await act(async()=>textField(root,'Put a question').props.onChange({target:{value:'Owner room research question'}}));await click(root,'Ask the room');
  const saved=(await loadProjects('compare'))[0];const target=assertPair(saved.chats[0].messages);const replies=saved.chats[0].messages.filter(m=>m.role==='assistant');assert.equal(replies.length,2);assert.ok(replies.every(m=>m.researchTarget?.requestId===target.requestId));assert.notEqual(replies[0].content,replies[1].content);assert.ok(!JSON.stringify(wires).includes('researchTarget'));
  await act(async()=>root.unmount());await act(async()=>{root=TestRenderer.create(<RoundtableWorkspace {...props} available={['gpt','kimi']}/>);});await settle();assert.equal(root.root.findAllByType(ResearchTargetPill).length,3);
 }finally{await act(async()=>root.unmount());}
});
finishEvidenceSuite('Research Target actual turn ownership across all three real surfaces; fixture sends only');
