import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import {GalleryPage} from '../../src/pages/Gallery';
import {RadialSendTo} from '../../src/components/RadialSendTo';
import {idbPut,idbGet,idbDelete} from '../../src/utils/idb';
import {saveCollection} from '../../src/utils/collections';
import {listStarredIds,FAVORITES_COLL_ID} from '../../src/utils/stars';
import {buildRowModel,galleryDisplayTimestamp,applyFilters,EMPTY_FILTERS} from '../../src/utils/galleryIndex';
import {governorContext} from '../support/governorFixtures';
import {proves,provesAsync,finishEvidenceSuite} from '../support/evidence';
let calls=0;globalThis.fetch=(async()=>{calls++;throw new Error('no provider/network');}) as typeof fetch;
const id='gate-c-fixture',timestamp=1791806400000,uri='data:image/svg+xml;base64,PHN2Zy8+';
const text=(v:any):string=>typeof v==='string'?v:Array.isArray(v)?v.map(text).join(''):v&&typeof v==='object'?text(v.children):'';
const settle=()=>act(async()=>{await new Promise(r=>setTimeout(r,80));});
await idbPut(`meta:${id}`,JSON.stringify({id,mode:'text-to-image',prompt:'Original mountain study',model:'fixture',timestamp,settings:'Quality: medium',negativePrompt:'no blur',collections:[],provider:'xai'}));await idbPut(`out:${id}`,uri);await idbPut(`thumb:${id}`,uri);
for(const coll of ['gate-c-a','gate-c-b'])await saveCollection({id:coll,name:coll,createdAt:1});
let draft:any;let notes:string[]=[];const props={onUsePrompt:()=>{},loadFull:async()=>uri,focusId:id,onFocusConsumed:()=>{},radialContext:governorContext,onAttachToChat:(...args:any[])=>draft=args,onEntryNote:(_id:string,t:string)=>notes.push(t),entryNote:()=> 'Fixture note'};
let root!:TestRenderer.ReactTestRenderer;
try{
 await provesAsync({claim:'v6834.c.gallery',id:'v6834.c.production_artwork_metadata_radial_and_real_footer',evidence:['production-mount','production-behavior'],sourceRef:'GalleryPage actual saved entry → shared RadialSendTo → existing handler'},async()=>{
  await act(async()=>{root=TestRenderer.create(<GalleryPage {...props}/>);});await settle();await settle();
  const card=root.root.findByProps({'data-gallery-entry-card':true});assert.equal((card.children[0] as any).type,'img');assert.equal((card.children[0] as any).props.src,uri);
  const body=card.children[1] as TestRenderer.ReactTestInstance;const order=body.children.filter(n=>typeof n!=='string') as TestRenderer.ReactTestInstance[];
  assert.ok(order.findIndex(n=>n.props['data-gallery-metadata']!==undefined)<order.findIndex(n=>n.props['data-gallery-inline-radial']!==undefined));
  assert.ok(order.findIndex(n=>n.props['data-gallery-management']!==undefined)<order.findIndex(n=>n.props['data-gallery-inline-radial']!==undefined));
  assert.equal(card.findAll(n=>n.props.className==='radial-anchor').flatMap(n=>n.findAllByType('img')).length,0);
  assert.match(text(card.toJSON?.()??card.children),/Generation settings/);for(const label of ['Use prompt','Copy prompt','View full','Download'])assert.ok(text(card.children).toLowerCase().includes(label.toLowerCase()),label);
  assert.equal(card.findAll(n=>n.type==='button'&&text(n.children)==='✦ GPT Edit').length,0,'provider array replaced');
  const radial=card.findByType(RadialSendTo);assert.equal(radial.props.host.source.metadata.timestamp,timestamp);assert.equal(radial.props.host.source.metadata.settings,'Quality: medium');
  const before=await idbGet(`meta:${id}`);await act(async()=>card.findByProps({'data-radial-provider':1}).props.onClick());await act(async()=>root.root.findByProps({'data-route':'chat:openai'}).props.onClick());
  assert.ok(draft,'explicit destination selection opens the real unsent draft immediately');assert.equal(await idbGet(`meta:${id}`),before);
  assert.equal(draft[0],uri);assert.equal(draft[1],'gpt');assert.equal(draft[2].sourceId,id);assert.equal(draft[2].prompt,'Original mountain study');assert.equal(draft[2].settings,'Quality: medium');assert.ok(draft[2].model);
  assert.equal(await idbGet(`meta:${id}`),before);assert.equal(calls,0);
 });
 await act(async()=>root.unmount());
 await provesAsync({claim:'v6834.c.persistence',id:'v6834.c.real_collection_favorite_and_prompt_date_editor',evidence:['production-mount','production-behavior'],sourceRef:'Gallery inline editor / toggleCollection / existing favorites store'},async()=>{
  await act(async()=>{root=TestRenderer.create(<GalleryPage {...props}/>);});await settle();await settle();
  for(const coll of ['gate-c-a','gate-c-b']){const b=root.root.findAllByType('button').find(n=>n.props.title===`Add to "${coll}"`)!;assert.ok(b);await act(async()=>b.props.onClick());await settle();}
  let stored=JSON.parse(await idbGet(`meta:${id}`) as string);assert.ok(stored.collections.includes('gate-c-a'));assert.ok(stored.collections.includes('gate-c-b'));assert.equal(stored.collections.includes(FAVORITES_COLL_ID),false);
  assert.equal((await listStarredIds()).has(id),false);
  await act(async()=>root.root.findAllByType('button').find(b=>b.props.title==='Favorite — shows in reference pickers')!.props.onClick());await settle();assert.equal((await listStarredIds()).has(id),true);
  await act(async()=>root.root.findAllByType('button').find(b=>b.props.title===`Remove from "gate-c-a"`)!.props.onClick());await settle();stored=JSON.parse(await idbGet(`meta:${id}`) as string);assert.ok(stored.collections.includes('gate-c-b'));assert.equal((await listStarredIds()).has(id),true,'collection removal does not unfavorite');
  await act(async()=>root.root.findAllByType('button').find(b=>b.props.title==="Edit this entry's prompt & date")!.props.onClick());
  await act(async()=>{root.root.findAllByType('textarea').find(t=>t.props.value!==undefined)!.props.onChange({target:{value:'Organized prompt'}});root.root.findByProps({type:'datetime-local'}).props.onChange({target:{value:'2026-10-14T12:00'}});});
  await act(async()=>root.root.findAllByType('button').find(b=>text(b.children)==='✓ Save prompt')!.props.onClick());await settle();stored=JSON.parse(await idbGet(`meta:${id}`) as string);
  assert.equal(stored.prompt,'Organized prompt');assert.equal(stored.timestamp,timestamp);assert.equal(stored.displayTimestamp,new Date('2026-10-14T12:00').getTime());assert.equal(stored.model,'fixture');assert.equal(stored.settings,'Quality: medium');assert.equal(await idbGet(`out:${id}`),uri);
  await act(async()=>root.root.findAllByType('textarea').find(t=>t.props.className==='entry-note-body')!.props.onBlur({target:{value:'Owner note'}}));assert.deepEqual(notes,['Owner note']);assert.equal(calls,0);
 });
 await act(async()=>root.unmount());
 await provesAsync({claim:'v6834.c.gallery',id:'v6834.corrective.legacy_action_parity_without_provider_calls',evidence:['production-mount','production-callsite'],sourceRef:'production Gallery legacy routes → existing real handler seams'},async()=>{
  const calls:any[]=[];const extra={onStartEditSession:(u:string)=>calls.push(['session',u]),onOpenEditSession:(i:string)=>calls.push(['open',i]),onRedo:(e:any)=>calls.push(['redo',e]),onRedoGpt:(e:any)=>calls.push(['gpt',e]),onSendToCapture:(u:string)=>calls.push(['capture',u]),onSendToContinue:(u:string,i:string)=>calls.push(['continue',u,i])};
  for(const route of ['gallery:edit-session','gallery:reference-set','gallery:redo','gallery:redo-gpt']){
   await act(async()=>{root=TestRenderer.create(<GalleryPage {...props} {...extra}/>);});await settle();await settle();const radial=root.root.findByType(RadialSendTo);const destinations=radial.props.destinations(governorContext).flatMap((p:any)=>p.items);assert.ok(destinations.find((d:any)=>d.page===route)?.eligible,route);
   assert.equal(root.root.findAllByType('button').filter(b=>/unComfy|Forge i2i|Forge inpaint/.test(text(b.children))).length,0);
   await act(async()=>radial.props.host.onOpenDraft({route,source:{galleryId:id}}));if(route==='gallery:reference-set')assert.match(text(root.toJSON()),/Add to Reference Set/);await act(async()=>root.unmount());
  }
  assert.equal(calls[0][0],'session');assert.equal(calls[0][1],uri);assert.equal(calls[1][0],'redo');assert.equal(calls[1][1].id,id);assert.equal(calls[2][0],'gpt');
  await idbPut(`meta:${id}`,JSON.stringify({id,mode:'text-to-video',prompt:'Clip source',model:'grok-imagine-video-1.5',timestamp,collections:[],provider:'xai'}));
  for(const route of ['gallery:capture','gallery:continue']){
   await act(async()=>{root=TestRenderer.create(<GalleryPage {...props} {...extra}/>);});await settle();await settle();const radial=root.root.findByType(RadialSendTo);assert.ok(radial.props.destinations(governorContext).flatMap((p:any)=>p.items).find((d:any)=>d.page===route)?.eligible);
   await act(async()=>radial.props.host.onOpenDraft({route,source:{galleryId:id}}));await act(async()=>root.unmount());
  }
  assert.equal(calls[3][0],'capture');assert.equal(calls[4][0],'continue');assert.equal(calls[4][2],id);
 });
}finally{await act(async()=>root.unmount());for(const key of [`meta:${id}`,`out:${id}`,`thumb:${id}`,'coll:gate-c-a','coll:gate-c-b'])await idbDelete(key);}
proves({claim:'v6834.c.display_date',id:'v6834.c.display_override_drives_order_without_provenance_rewrite',evidence:'production-behavior',sourceRef:'galleryIndex display timestamp projection'},()=>{
 const a={id:'a',mode:'text-to-image',timestamp,displayTimestamp:new Date('2026-10-14T12:00').getTime()},b={id:'b',mode:'text-to-image',timestamp:timestamp+1000};
 const ordered=applyFilters([a,b],EMPTY_FILTERS);assert.equal(ordered[0].id,'a');assert.equal(a.timestamp,timestamp);assert.ok(galleryDisplayTimestamp(a)>b.timestamp);assert.equal(galleryDisplayTimestamp({...a,displayTimestamp:NaN}),timestamp);
 const row=buildRowModel(ordered,{width:560,cell:200});assert.ok(row.rows.length>0);
});
finishEvidenceSuite('v6.8.3.4 production Gallery graduation / actual persisted controls / unsent drafts · $0');
