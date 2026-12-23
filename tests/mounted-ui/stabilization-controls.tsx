import '../support/setup';
import {strict as assert} from 'node:assert';
import React,{act} from 'react';
import TestRenderer from 'react-test-renderer';
import {Composer} from '../../src/components/HubWorkspace';
import {WorkspaceParentNav} from '../../src/components/WorkspaceParentNav';
import {artifactStageHeight} from '../../src/components/ArtifactViewer';
import {newJob,ensureJobsLoaded} from '../../src/utils/hub';
import {provesAsync,proves,finishEvidenceSuite} from '../support/evidence';
await ensureJobsLoaded();console.warn=()=>{};
const text=(n:any):string=>typeof n==='string'?n:(n.children??[]).map(text).join('');
await provesAsync({claim:'ui.button_honesty',id:'v6823.run_setup_visible_fresh_and_legacy_authority_preserved',evidence:'production-mount',sourceRef:'Composer Run setup → fresh / saved / approved legacy fixtures'},async()=>{
for(const legacy of [false,'saved','approved']){const draft=legacy?newJob('Old draft','','Keep',{output:'job',jobCeilingUsd:1,spendPosture:{mode:'hard',targetUsd:1,provenance:'inherited'}} as never):undefined;if(draft&&legacy==='approved'){draft.consentAt=1;draft.approvedRevision=1;}
let r!:TestRenderer.ReactTestRenderer;await act(async()=>{r=TestRenderer.create(<Composer projects={[]} presets={[]} rolePresets={[]} catalogs={{}} connections={[]} jobs={draft?[draft]:[]} draft={draft} seed={undefined} onCreate={()=>{}}/>);});
const controls=r.root.findByProps({'data-normal-run-setup':true});assert.match(text(controls),/Output.*Workers at once.*You review.*Target \$/s);assert.equal(controls.parent?.type,'section');assert.equal(r.root.findAllByType('summary').some(n=>text(n)==='Advanced run settings'),false);
/* v6.8.8.12 s1: both postures are on screen as choices, so the one in force is read from the spend line. */assert.equal(r.root.findByProps({'data-spend-line':true}).props['data-hub-posture'],legacy?'hard':'advisory');if(draft){assert.equal(draft.settings.spendPosture?.mode,'hard');assert.equal(draft.consentAt,legacy==='approved'?1:undefined);}await act(async()=>r.unmount());}
});
await provesAsync({claim:'ui.button_honesty',id:'v6823.room_creation_keyboard_and_accessible_icon_actions',evidence:'production-mount',sourceRef:'WorkspaceParentNav create/Cancel controls'},async()=>{
let name='',created=0,r!:TestRenderer.ReactTestRenderer;const props={items:[],selectedParent:'',selectedChild:'',kind:'Roundtable' as const,newName:'Room',onNewName:(v:string)=>name=v,onCreate:()=>created++,canCreate:true,childLimit:10,onSelect:()=>{},onNewChild:()=>{}};
await act(async()=>{r=TestRenderer.create(<WorkspaceParentNav {...props}/>);});await act(async()=>r.root.findAllByType('button').find(n=>text(n).includes('New Roundtable'))!.props.onClick());assert.equal(text(r.root.findByProps({'aria-label':'Create Roundtable'})),'✓');assert.equal(text(r.root.findByProps({'aria-label':'Cancel creation'})),'×');await act(async()=>r.root.findByType('input').props.onKeyDown({key:'Enter'}));assert.equal(created,1);await act(async()=>r.root.findAllByType('button').find(n=>text(n).includes('New Roundtable'))!.props.onClick());await act(async()=>r.root.findByType('input').props.onKeyDown({key:'Escape'}));assert.equal(r.root.findAllByType('input').length,0);assert.equal(name,'');await act(async()=>r.unmount());
});
proves({claim:'ui.button_honesty',id:'v6823.measured_stage_expands_and_restores_height_formula',evidence:'production-behavior',sourceRef:'artifactStageHeight measured available area; formula proof only, real browser geometry owner-pending'},()=>{
for(const availableH of [280,440,700]){const small=artifactStageHeight({contentH:1000,viewportH:900,expanded:false,availableH});const large=artifactStageHeight({contentH:1000,viewportH:900,expanded:true,availableH});assert.ok(large.height>=small.height*1.7);assert.equal(large.height,availableH);assert.deepEqual(artifactStageHeight({contentH:1000,viewportH:900,expanded:false,availableH}),small);}
});
finishEvidenceSuite('Stabilization control closure (mounted and formula checks; owner geometry pending)');
