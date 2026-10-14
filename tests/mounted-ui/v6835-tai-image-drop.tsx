import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import {TaiImageDrop,taiImageRadialPlacement} from '../../src/components/tai/TaiImageDrop';
import {RadialSendTo,type RadialSource,type RehearsalReceipt} from '../../src/components/RadialSendTo';
import {taiImageType,readTaiLocalImage,TAI_IMAGE_MAX_BYTES} from '../../src/utils/tai/localImage';
import {taiImageDestinations,prepareTaiImageDraft} from '../../src/utils/tai/imageDraft';
import {governorContext} from '../support/governorFixtures';
import {proves,provesAsync,finishEvidenceSuite} from '../support/evidence';
const uri='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF9kAAAAASUVORK5CYII=';
const source:RadialSource={uri,name:'actual.png',type:'image/png',origin:'local-file',bytes:68};
const receipt=(route='chat:openai'):RehearsalReceipt=>({provider:'GPT',route,routeLabel:'Chat',source:{...source},prefill:true,reason:'fixture',handler:'fixture',at:1,attachmentDraft:{uri:'data:image/png;base64,WRONG',model:'gpt-6.1-sol'}});
const settle=async(ms=20)=>act(async()=>{await new Promise(r=>setTimeout(r,ms));});
await provesAsync({claim:undefined as never,id:'v6835.image.actual_file_validation',evidence:'deterministic-behavior',sourceRef:'localImage signature + local decode + size/cancellation'},async()=>{
 assert.equal(taiImageType(new Uint8Array([137,80,78,71,13,10,26,10])),'image/png');
 assert.equal(taiImageType(new Uint8Array([255,216,255,0])),'image/jpeg');
 assert.equal(taiImageType(new TextEncoder().encode('RIFF1234WEBP')),'image/webp');
 assert.throws(()=>taiImageType(new TextEncoder().encode('not an image')),/valid PNG/);
 const prior=globalThis.FileReader;
 (globalThis as any).FileReader=class {result:any;onload:any;onerror:any;onabort:any;async readAsArrayBuffer(f:Blob){this.result=await f.arrayBuffer();this.onload?.();}abort(){this.onabort?.();}};
 try{
  const file=new File([Uint8Array.from(atob(uri.split(',')[1]),c=>c.charCodeAt(0))],'actual.png',{type:'text/plain'});
  const actual=await readTaiLocalImage(file,new AbortController().signal,async()=>({width:1,height:1}));assert.equal(actual.uri,uri,'exact bytes, with sniffed MIME');
  await assert.rejects(()=>readTaiLocalImage({size:TAI_IMAGE_MAX_BYTES+1} as File,new AbortController().signal),/32 MB/);
  await assert.rejects(()=>readTaiLocalImage(new File(['bad'],'fake.png',{type:'image/png'}),new AbortController().signal),/valid PNG/);
  await assert.rejects(()=>readTaiLocalImage(file,new AbortController().signal,async()=>{throw new Error('damaged decode');}),/damaged decode/);
  await assert.rejects(()=>readTaiLocalImage(file,new AbortController().signal,async()=>({width:100000,height:100000})),/dimensions/);
  const abort=new AbortController();abort.abort();await assert.rejects(()=>readTaiLocalImage(file,abort.signal),/cancelled/);
 }finally{globalThis.FileReader=prior;}
});
await provesAsync({claim:undefined as never,id:'v6835.image.stage_replace_cancel_shared_routes',evidence:'production-mount',sourceRef:'TaiImageDrop → existing RadialSendTo host bound source; pending cancellation and source replacement'},async()=>{
 let root!:TestRenderer.ReactTestRenderer,opened:any[]=[];let finish!: (s:RadialSource)=>void;
 const read=async(f:File)=>f.name==='slow'?new Promise<RadialSource>(r=>finish=r):f.name==='bad'?Promise.reject(new Error('invalid image')):{...source,name:f.name};
 await act(async()=>{root=TestRenderer.create(<TaiImageDrop enabled context={governorContext} readImage={read as any} onOpenDraft={(r,s)=>{opened.push([r,s]);}}><div>existing TAI</div></TaiImageDrop>);});
 const input=()=>root.root.findByType('input');const choose=async(name:string)=>act(async()=>{await input().props.onChange({target:{files:[{name}],value:'x'}});});
 await choose('first');await settle();assert.equal(root.root.findByType(RadialSendTo).props.host.source.name,'first');
 const stale=root.root.findByType(RadialSendTo).props.host.onOpenDraft;
 await choose('second');await settle();assert.equal(root.root.findByType(RadialSendTo).props.host.source.name,'second');
 await assert.rejects(()=>stale(receipt()),/selection changed/);assert.equal(opened.length,0);
 await act(async()=>root.root.findByProps({'data-radial-provider':1}).props.onClick());
 await act(async()=>root.root.findByProps({'data-route':'chat:openai'}).props.onClick());await settle();assert.equal(opened[0][1].uri,uri);assert.equal(opened[0][0].source.name,'second','same-byte second file resets shared engine metadata');
 await choose('slow');await act(async()=>{root.root.findByProps({'data-tai-image-drop':'ready'}).props.onKeyDown({key:'Escape',preventDefault(){},stopPropagation(){}});finish(source);});await settle();assert.equal(root.root.findAllByType(RadialSendTo).length,0,'late read cannot resurrect cancelled image');
 await choose('bad');await settle();assert.ok(root.root.findByProps({role:'alert'}));assert.equal(root.root.findAllByType(RadialSendTo).length,0);
 await act(async()=>root.unmount());
});
await provesAsync({claim:undefined as never,id:'v6835.image.host_eligibility_and_slot_binding',evidence:'deterministic-behavior',sourceRef:'shared radial capabilities → existing Gallery draft callbacks, source slots and model revalidation'},async()=>{
 let calls:any[]=[];const host:any=Object.fromEntries(['onAttachToChat','onSendToI2I','onSendToI2V','onSendToMulti','onSendToR2V','onSendToVideoComposer','onSendToVeo','onSendToGptEdit','onSendToGeminiEdit','onSendToGenerate'].map(k=>[k,(...v:any[])=>calls.push([k,...v])]));
 const r=receipt();r.provider=taiImageDestinations(governorContext).find(p=>p.id==='openai')!.name;
 prepareTaiImageDraft(governorContext,r,source,host);assert.deepEqual(calls,[['onAttachToChat',uri,'gpt','gpt-6.1-sol']],'receipt URI never substitutes for bound file');
 assert.throws(()=>prepareTaiImageDraft({catalogs:{},connections:[]},r,source,host),/no longer eligible/);
 assert.throws(()=>prepareTaiImageDraft(governorContext,{...r,attachmentDraft:{uri,model:'unknown'}},source,host),/model/);
 assert.ok(taiImageDestinations(governorContext).every(p=>p.items.every(d=>!d.eligible||d.prefill)));
 const xai={catalogs:{xai:[{id:'grok-imagine-image'},{id:'grok-imagine-video'}]},connections:[{...governorContext.connections[0],id:'xai' as const}]};
 for(const [route,slot,handler,want] of [['multi-image-edit','2','onSendToMulti',2],['reference-to-video','next','onSendToR2V',undefined],['video-composer','end','onSendToVideoComposer','end']] as const){
  const provider=taiImageDestinations(xai).find(p=>p.id==='xai')!;calls=[];const draft={...r,provider:provider.name,route,slotId:slot};prepareTaiImageDraft(xai,draft,source,host);assert.deepEqual(calls[0],[handler,uri,want]);
  assert.throws(()=>prepareTaiImageDraft(xai,{...draft,slotId:'999'},source,host),/slot/);
 }
});
proves({claim:undefined as never,id:'v6835.r11.radial_real_neural_anchor_and_complete_fit',evidence:'deterministic-behavior',sourceRef:'TaiImageDrop placement → shared radialLayout with actual neural/stage/viewport/composer bounds'},()=>{
 const rect=(left:number,top:number,width:number,height:number)=>({left,top,width,height,right:left+width,bottom:top+height}) as DOMRect;
 const p=taiImageRadialPlacement(rect(500,200,600,620),rect(500,200,600,620),{width:1440,height:1000},5,840);
 assert.equal(p.x,800);assert.equal(p.y,510);assert.equal(p.compact,false);assert.ok(p.x-p.side/2>=500&&p.x+p.side/2<=1100&&p.y-p.side/2>=200&&p.y+p.side/2<=820);
 const narrow=taiImageRadialPlacement(rect(300,200,180,200),rect(300,200,180,200),{width:420,height:900},5,430);
 assert.equal(narrow.compact,true);assert.ok(narrow.width<=404&&narrow.left+narrow.width<=412,'fallback stays within real viewport');assert.ok(900-narrow.bottom-narrow.maxHeight>=64,'fallback height includes its real composer clearance');
 const low=taiImageRadialPlacement(rect(500,200,600,200),rect(500,200,600,200),{width:1440,height:500},5,390);assert.equal(low.compact,true,'insufficient space for complete source-slot geometry cannot be presented as a wheel');
 const accent=taiImageDestinations({catalogs:{},connections:[]});assert.equal(accent.find(p=>p.id==='zai')?.accent,'#7c6cff');assert.equal(accent.find(p=>p.id==='alibaba')?.accent,'#ff6a00');
});
finishEvidenceSuite('v6.8.3.5 TAI image drop / real unsent image draft');
