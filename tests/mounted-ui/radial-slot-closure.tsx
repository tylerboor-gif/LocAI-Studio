import '../support/setup';
import {strict as assert} from 'node:assert';
import React,{act} from 'react';
import TestRenderer from 'react-test-renderer';
import {RadialSendTo,radialDestinations} from '../../src/components/RadialSendTo';
import {IMAGE_MODELS,VIDEO_MODELS} from '../../src/types';
import {governorContext} from '../support/governorFixtures';
import {idbGetAll} from '../../src/utils/idb';
import {subscribeTestLabEvents} from '../../src/utils/testLab/events';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const context={catalogs:{...governorContext.catalogs,xai:[...IMAGE_MODELS,...VIDEO_MODELS].map(m=>({id:m.id}))},connections:[...governorContext.connections,{...governorContext.connections[0],id:'xai'}]} as never;
const inventory=radialDestinations(context),xai=inventory.findIndex(p=>p.id==='xai');
await provesAsync({claim:'v6821.radial.source_slot_third_level',id:'v6823.drop_opens_visible_slot_hierarchy_rehearsal_only',evidence:['production-mount','production-behavior'],sourceRef:'RadialSendTo drop → route click/hover/focus → rendered slot / keyboard / list receipt'},async()=>{
const originalReader=globalThis.FileReader,originalFetch=globalThis.fetch;let paid=0;globalThis.fetch=async()=>{paid++;throw new Error('No provider transport permitted');};
class Reader{result='data:image/png;base64,iVBORw0KGgo=';onload?:()=>void;readAsDataURL(){this.onload?.();}}
globalThis.FileReader=Reader as never;let r!:TestRenderer.ReactTestRenderer;const events:string[]=[];const off=subscribeTestLabEvents(e=>events.push(e.event.type));const before=JSON.stringify(await idbGetAll('meta:'));
try{
await act(async()=>{r=TestRenderer.create(<RadialSendTo context={context}/>);});const host=r.root.findByProps({'aria-label':'Radial Send To'});
await act(async()=>host.props.onDrop({preventDefault(){},dataTransfer:{files:[{name:'not-image.txt',type:'text/plain',size:4}]}}));assert.ok(r.root.findByProps({role:'alert'}));assert.equal(r.root.findAllByProps({'data-rehearsal-card':true}).length,0);
await act(async()=>host.props.onDrop({preventDefault(){},dataTransfer:{files:[{name:'source.png',type:'image/png',size:9}]}}));assert.equal(r.root.findByProps({'data-radial-send-to':true}).props['aria-expanded'],true);
await act(async()=>r.root.findByProps({'data-radial-provider':xai}).props.onClick());assert.equal(r.root.findAll(n=>n.type==='button'&&n.props['data-route']).length,10);
for(const [route,slot] of [['multi-image-edit','1'],['reference-to-video','2'],['video-composer','end']] as const){
 const b=r.root.findAll(n=>n.type==='button'&&n.props['data-route']===route)[0];assert.ok(b);assert.ok(b.props['aria-label'].includes(' — '));await act(async()=>b.props.onClick());assert.ok(r.root.findByProps({'data-visible-slot-level':true}));assert.equal(r.root.findAll(n=>n.type==='button'&&n.props['data-route']).length,0,'slot level replaces the fan, no destination duplication');
 const chosen=r.root.findByProps({'data-slot-id':slot});await act(async()=>chosen.props.onFocus());await act(async()=>chosen.props.onClick());assert.ok(r.root.findByProps({'data-rehearsal-receipt':true}));const menu=r.root.findByProps({'aria-label':'Send to'});await act(async()=>menu.props.onKeyDown({key:'Escape',preventDefault(){}}));assert.equal(r.root.findAllByProps({'data-visible-slot-level':true}).length,0);
}
const hover=r.root.findAll(n=>n.type==='button'&&n.props['data-route']==='multi-image-edit')[0];await act(async()=>hover.props.onMouseEnter());await act(async()=>{await new Promise(res=>setTimeout(res,220));});assert.ok(r.root.findByProps({'data-visible-slot-level':true}));
await act(async()=>r.root.findByProps({'aria-label':'Use linear destination list'}).props.onClick());assert.equal(r.root.findByProps({'aria-label':'Radial Send To'}).props['data-layout'],'list');assert.ok(r.root.findByProps({'data-slot-id':'1'}));assert.equal(JSON.stringify(await idbGetAll('meta:')),before);assert.equal(paid,0);for(const e of ['radial.source-selected','radial.slot-chosen','radial.simulated-transfer','radial.error'])assert.ok(events.includes(e));
}finally{if(r)await act(async()=>r.unmount());off();globalThis.FileReader=originalReader;globalThis.fetch=originalFetch;}
});
finishEvidenceSuite('Radial slot closure; mounted interactions, real device geometry remains owner-pending');
