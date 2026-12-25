import '../support/setup';
import '../support/viteGlob';
import App from '../../src/App';
import {strict as assert} from 'node:assert';
import React,{act} from 'react';
import TestRenderer from 'react-test-renderer';
import {AboutLocai} from '../../src/pages/AboutLocai';
import {BannerSlot} from '../../src/components/TipsSlot';
import {WelcomeLauncher} from '../../src/components/WelcomeLauncher';
import {loadLab,getLabState,updateLab} from '../../src/utils/governor/store';
import {materializeEvidence,seedCases} from '../../src/utils/governor/evidence';
import {previewAudition} from '../../src/utils/governor/audition';
import {GLOBAL_DESTINATIONS,canonicalNavigation} from '../../src/globalNavigation';
import {SPACE_ORDER,SPACES} from '../../src/spaces';
import {governorContext} from '../support/governorFixtures';
import {readFileSync,existsSync} from 'node:fs';
import {provesAsync,provesStatic,finishEvidenceSuite} from '../support/evidence';
let r!:TestRenderer.ReactTestRenderer;
const settle=()=>act(async()=>{await new Promise(r=>setTimeout(r,35));});
const text=(n:TestRenderer.ReactTestInstance|string):string=>typeof n==='string'?n:n.children.map(text).join('');
let calls=0;globalThis.fetch=async()=>{calls++;throw new Error('No provider calls in About/preferences');};
await provesAsync({claim:'about_locai.owner_crash_course',id:'v680.about.content_and_home_link',evidence:'production-mount',sourceRef:'actual Home About button and AboutLocai explanatory content'},async()=>{
 let opened=0;await act(async()=>{r=TestRenderer.create(<WelcomeLauncher {...{onLaunch(){},onOpenDestination(){},unavailable:{},gpuHolder:null,onExit(){},onOpenGallery(){},recents:[],onOpenRecent(){},onRedoRecent(){},onOpenAbout(){opened++;}} as never}/>);});
 const button=r.root.findAll(n=>n.type==='button'&&text(n).includes('How LocAI Works'))[0];assert.ok(button);await act(async()=>button.props.onClick());assert.equal(opened,1);assert.ok(!r.root.findAll(n=>n.type==='button').some(n=>/Local GPU|unComfy|Forge/.test(text(n))));await act(async()=>r.unmount());
 await act(async()=>{r=TestRenderer.create(<><BannerSlot/><AboutLocai/></>);});await settle();
 let guide='';for(const label of ['Overview','Spaces','How LocAI chooses','Files & privacy','Spend & authority','Road to TAI']){await act(async()=>r.root.findAll(n=>n.type==='button'&&text(n)===label)[0].props.onClick());guide+=text(r.root);}
 for(const phrase of ['Generate','Interact','Projects','Roundtable','Hub','Gallery','Accounts','Lead','Implementer','Reviewer','Write authority','Provider Files APIs','retention','audition-only','unresolved exposure','not a hard guarantee','Test Lab','TAI'])assert.ok(guide.includes(phrase),phrase);
 assert.ok(!/\bCompare\b/.test(guide),'the guide no longer offers the retired Compare space');assert.equal(calls,0);await act(async()=>r.unmount());
});
await provesAsync({claim:['governor.preferences','plan.35.14'],id:'v680.about.local_preferences_hard_enforcement',evidence:'production-mount',sourceRef:'mounted policy controls → canonical local store → eligibility projection and admission preview'},async()=>{
 await loadLab(true);await act(async()=>{r=TestRenderer.create(<><BannerSlot/><AboutLocai/></>);});await settle();
 await act(async()=>r.root.findAll(n=>n.type==='button'&&text(n)==='Preferences')[0].props.onClick());
 // Grid modernization (2026-11-17): v6.8.7.2 (178de9ce) moved these switches to the shared Toggle (a role="switch" button
 // that flips on click) from checkboxes; a switch is now clicked when it is not already in the wanted state.
 const change=async(label:string,value:string|boolean)=>{const node=r.root.findByProps({'aria-label':label});await act(async()=>{if(node.props.role==='switch'){if(node.props['aria-checked']!==value)node.props.onClick();}else node.props.onChange({target:typeof value==='boolean'?{checked:value}:{value}});});await settle();};
 await change('Block openai',true);await change('Prefer openai',true);await act(async()=>r.root.findAll(n=>n.type==='button'&&text(n)==='Cost conscious')[0].props.onClick());await settle();await act(async()=>r.root.findAll(n=>n.props?.role==='radio'&&text(n)==='Several when helpful')[0].props.onClick());await settle();await change('Maximum policy spend target','0.');assert.equal(r.root.findByProps({'aria-label':'Maximum policy spend target'}).props.value,'0.');assert.notEqual(getLabState().preferences.policy.maxAutomaticSpendUsd,0);await change('Maximum policy spend target','0.1');await act(async()=>r.root.findByProps({'aria-label':'Maximum policy spend target'}).props.onBlur());await settle();await act(async()=>r.root.findAll(n=>n.props?.role==='radio'&&text(n)==='Compact')[0].props.onClick());await settle();
 assert.ok(getLabState().preferences.policy.blockedProviders.includes('openai'));
 let snapshot=materializeEvidence(seedCases()[0],{...governorContext,policy:getLabState().preferences.policy});assert.ok(snapshot.eligibleModels.every(m=>m.provider!=='openai'));assert.equal(snapshot.policy.objective,'cost');assert.equal(snapshot.policy.collaborationPreference,'disagreement');assert.equal(previewAudition([seedCases()[0]],governorContext).ceilingUsd,0.1);
 await change('Keep client/project files local',true);snapshot=materializeEvidence(seedCases()[0],{...governorContext,policy:getLabState().preferences.policy});assert.ok(snapshot.eligibleModels.every(m=>m.location==='local'));
 await change('Maximum policy spend target','-1');await act(async()=>r.root.findByProps({'aria-label':'Maximum policy spend target'}).props.onBlur());await settle();assert.equal(getLabState().preferences.policy.maxAutomaticSpendUsd,0.1);assert.ok(r.root.findByProps({role:'alert'}));await act(async()=>r.unmount());
 await act(async()=>{r=TestRenderer.create(<><BannerSlot/><AboutLocai/></>);});await settle();await act(async()=>r.root.findAll(n=>n.type==='button'&&text(n)==='Preferences')[0].props.onClick());assert.equal(r.root.findAll(n=>n.props?.role==='radio'&&text(n)==='Compact')[0].props['aria-checked'],true,'Guide detail persisted as a pill choice');assert.equal(r.root.findByProps({'aria-label':'Block openai'}).props['aria-checked'],true);assert.equal(calls,0);await act(async()=>r.unmount());
 await updateLab(s=>{s.preferences.policy={...s.preferences.policy,localOnly:false,blockedProviders:[],spendCeilingUsd:0.25,maxAutomaticSpendUsd:0.25};});
});
provesStatic({claim:'navigation.retired_forge_uncomfy',id:'v680.retirement.safe_saved_routes',sourceRef:'global/topbar/Home membership and preserved local adapters/data paths'},()=>{
 assert.ok(GLOBAL_DESTINATIONS.every(d=>!['forge','comfy'].includes(d.id)));assert.ok(!SPACE_ORDER.some(s=>s==='forge'||s==='comfy'));assert.equal(SPACES.forge.retired,true);assert.equal(SPACES.comfy.retired,true);
 for(const space of ['forge','comfy'])assert.deepEqual(canonicalNavigation({space,page:`${space}-txt2img`}),{space:'hub',page:'retired-local'});
 assert.ok(GLOBAL_DESTINATIONS.every(d=>String(d.id)!=='compare'));assert.ok(!SPACE_ORDER.includes('compare'));assert.equal(SPACES.compare.retired,true);assert.equal(SPACES.compare.replacedBy,'roundtable');
 for(const page of ['compare','compare-account'])assert.deepEqual(canonicalNavigation({space:'compare',page}),{space:'roundtable',page:'roundtable'});
 assert.ok(existsSync('src/pages/ComfyImage.tsx'));for(const path of ['src/pages/ForgeImage.tsx','src/utils/forge.ts','src/pages/Compare.tsx','src/pages/CompareVideo.tsx'])assert.ok(!existsSync(path),path);
});
await provesAsync({claim:'ux.v68_light_dark_shared_primitives',id:'v680.about.shared_composition',evidence:'production-mount',sourceRef:'mounted App top bar utility order and names, scope tokens and responsive stylesheet (owner aesthetics pending)'},async()=>{
 document.cookie='';console.warn=()=>{};sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'connections',space:'xai',welcome:false}));
 await act(async()=>{r=TestRenderer.create(<App/>);});await settle();
 try{
  const header=r.root.findAll(n=>n.type==='header'&&n.props.className==='topbar')[0];
  const buttons=header.findByProps({className:'topbar-right'}).findAll(n=>n.type==='button');
  const about=buttons.findIndex(n=>n.props['aria-label']==='About LocAI'),archive=buttons.findIndex(n=>/^Archive /.test(n.props['aria-label']??'')),out=buttons.findIndex(n=>text(n)==='Log out');
  assert.ok(about>=0&&about<archive&&archive<out,`About, then the backup, then Log out (${about}, ${archive}, ${out})`);
  /* Where the bar is short of room the words are hidden (.bar-label), so each button is named without them. */
  for(const n of [buttons[about],buttons[archive]]){const words=n.findByProps({className:'bar-label'});assert.ok(text(words).length>0&&n.props['aria-label']===text(words),text(words));}
  await act(async()=>buttons[about].props.onClick());await settle();assert.equal(r.root.findAllByType(AboutLocai).length,1,'About opens the guide');
 }finally{await act(async()=>r.unmount());}
});
provesStatic({claim:'ux.v68_light_dark_shared_primitives',id:'v680.about.scoped_tokens_and_narrow_window',sourceRef:'styles/50-v680-about.css'},()=>{
 const css=readFileSync('src/styles/50-v680-about.css','utf8');assert.match(css,/var\(--text\)/);assert.match(css,/max-width:650px/);
});
finishEvidenceSuite('mounted-ui');
