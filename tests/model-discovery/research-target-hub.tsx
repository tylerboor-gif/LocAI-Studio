import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import {ResearchTargetPill} from '../../src/components/ResearchTargetPill';
import {HubWorkspace,currentComposerActions} from '../../src/components/HubWorkspace';
import {learnAndIntegrate,packetFor} from '../../src/utils/modelDiscovery';
import {researchDraft,snapshotResearch,researchHubSeed} from '../../src/utils/researchTarget';
import {requestHubJob,subscribeHubSeed,takePendingHubSeed,clearPendingHubSeed,type HubSeedRequest} from '../../src/utils/hubSeed';
import {ensureJobsLoaded,getJobs,setJobs} from '../../src/utils/hub';
import {ensureProjectsLoaded} from '../../src/utils/projectStore';
import {listJobFiles} from '../../src/utils/jobFiles';
import {scriptedEngine,connections} from '../support/fixtures';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const settle=async()=>{for(let i=0;i<6;i++)await act(async()=>{await new Promise(r=>setTimeout(r,20));});};
const packet=learnAndIntegrate({provider:'anthropic',model:'hub-unpublished-research-fixture',firstSeenAt:1});
const target=snapshotResearch(researchDraft(packet),'Owner research prompt',{surface:'projects',conversation:'unchanged'});
const result={text:'Proposed limit 123; contradicts an older source. Pricing remains Unknown. https://platform.claude.com/docs/overview',provider:'gpt',model:'gpt-6.1-sol',turnId:'result-1',incomplete:true};
await provesAsync({claim:'models.qualification_packet',id:'v6854.research.hub_real_composer_seed_and_durable_input_no_run',evidence:['production-mount','production-behavior'],sourceRef:'Real result pill → existing hubSeed bus → HubWorkspace Model Integration composer → explicit Create → canonical job input files'},async()=>{
 await ensureJobsLoaded();await ensureProjectsLoaded();setJobs([]);clearPendingHubSeed();const engine=scriptedEngine({});let root!:TestRenderer.ReactTestRenderer,pill!:TestRenderer.ReactTestRenderer;let seed:HubSeedRequest|null=null;
 const props={engine:engine.deps,catalogs:{gpt:[{id:'gpt-6.1-sol',label:'GPT'}],anthropic:[{id:'claude-sonnet-5-5',label:'Claude'}],kimi:[{id:'kimi-k3',label:'Kimi'}]} as never,connections};
 await act(async()=>{root=TestRenderer.create(<HubWorkspace {...props}/>);pill=TestRenderer.create(<ResearchTargetPill target={target} result={result}/>);});await settle();
 const off=subscribeHubSeed(incoming=>{seed=incoming;root.update(<HubWorkspace {...props} seed={incoming}/>);});
 try{
  await act(async()=>pill.root.findByProps({className:'research-target-pill'}).props.onClick());
  await act(async()=>pill.root.findAllByType('button').find(n=>n.children.join('')==='Send to Hub')!.props.onClick());await settle();
  assert.ok(seed);const composer=root.root.findAll(n=>typeof n.type==='function'&&n.type.name==='Composer')[0];assert.ok(composer);assert.equal(composer.props.seed.presetId,'model-integration');
  assert.ok(root.root.findAllByType('textarea').some(n=>String(n.props.value).includes('Proposed limit 123')));assert.equal(getJobs().length,0,'opening the draft creates no job');assert.equal(engine.calls.length,0);
  const seedFile=(seed as HubSeedRequest).files?.[0];assert.ok(seedFile&&typeof seedFile!=='string');const evidence=JSON.parse(seedFile.text);assert.deepEqual(evidence.target,target);assert.deepEqual(evidence.result.sources,['https://platform.claude.com/docs/overview']);assert.equal(evidence.result.status,'incomplete');assert.equal(evidence.canonicalFactsUnchanged,true);
  await act(async()=>currentComposerActions()!.create());await settle();assert.equal(getJobs().length,1);assert.equal(getJobs()[0].status,'draft');assert.equal(engine.calls.length,0,'no Plan or Run');
  const file=(await listJobFiles(getJobs()[0].id)).find(f=>f.name==='research-evidence.json');assert.ok(file,'immutable research evidence persists in the real job file store');assert.equal(file.role,'input');assert.equal(file.text,seedFile.text);assert.equal(packetFor(packet.provider,packet.model)!.state,'unqualified');
 }finally{off();await act(async()=>{root.unmount();pill.unmount();});clearPendingHubSeed();}
});
await provesAsync({claim:'models.qualification_packet',id:'v6854.research.pending_hub_seed_refused_without_replacement',evidence:'production-behavior',sourceRef:'Existing hubSeed pending handoff remains authoritative until explicit acceptance'},async()=>{
 clearPendingHubSeed();const old={name:'Owner unsent draft',goal:'Keep this',projectId:''};requestHubJob(old);assert.equal(requestHubJob(researchHubSeed(target,result)),false);assert.deepEqual(takePendingHubSeed(),old);clearPendingHubSeed();
 const off=subscribeHubSeed(()=>false);try{assert.equal(requestHubJob(researchHubSeed(target,result)),false);assert.equal(takePendingHubSeed(),null);}finally{off();}
 assert.ok(Object.isFrozen(target));assert.ok(Object.isFrozen(target.packet.facts));
});
finishEvidenceSuite('Research result → real Model Integration composer and durable input; no execution or spend');
