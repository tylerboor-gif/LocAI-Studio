// v6.8.3.3 Gate F — #19 Gallery entry-card radial PREVIEW (not promoted). $0: no provider, no navigation, no Gallery or
// conversation write. The preview composes the SAME RadialSendTo engine; production Gallery keeps its Send-To array.
import '../support/setup';
import { strict as assert } from 'node:assert';
import {qualifiedBaselineSource} from '../support/qualifiedBaselineSource';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { radialDestinations, radialDestinationsWithVisionChat, visionChatRoute, destinationHandler } from '../../src/components/RadialSendTo';
import { GalleryRadialPreview,latestGalleryImage } from '../../src/components/GalleryRadialPreview';
import { resolveInteractCapabilities } from '../../src/utils/interactCapabilities';
import { governorContext } from '../support/governorFixtures';
import { idbGetAll,idbPut,idbDelete } from '../../src/utils/idb';

let network = 0;
globalThis.fetch = (async () => { network++; throw new Error('no network'); }) as typeof fetch;
const g = governorContext as unknown as { catalogs: Record<string, Array<{ id: string }>>; connections: Array<{ id: string }> };
const ctx = g as never; // FIXTURE: OpenAI connected with gpt-6.1-sol; every other provider unconnected.
type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 40)); });

proves({ claim: ['v6833.radial.vision_chat_capability_checked', 'v6833.radial.registered_provider_sectors', 'v6833.radial.no_invented_routes'], id: 'v6833.f.vision_chat_routes', evidence: 'production-behavior', sourceRef: 'RadialSendTo.visionChatRoute ← resolveRoster(interact) × resolveInteractCapabilities.inputImage + Gallery onAttachToChat' }, () => {
  const base = radialDestinations(ctx), withChat = radialDestinationsWithVisionChat(ctx);
  assert.deepEqual(withChat.map(p => p.id), base.map(p => p.id), 'chat joins EXISTING provider sectors only');
  for (const [i, p] of withChat.entries()) {
    assert.deepEqual(p.items.slice(0, -1).map(d => d.page), base[i].items.map(d => d.page), `${p.id}: Generate routes unchanged and first`);
    assert.equal(p.items.at(-1)!.page, `chat:${p.id}`);
  }
  const openai = withChat.find(p => p.id === 'openai')!.items.at(-1)!;
  assert.equal(openai.eligible, true); assert.ok(openai.models!.length > 0);
  for (const m of openai.models!) assert.equal(resolveInteractCapabilities('openai', m).inputImage.uiExposes, true, `${m} really accepts images in LocAI's transport`);
  assert.equal(destinationHandler('chat:openai'), "onAttachToChat(image, 'gpt')", 'the existing Gallery handler, not a new route');
  for (const id of ['zai', 'alibaba']) { const d = withChat.find(p => p.id === id)!.items.at(-1)!; assert.equal(d.eligible, false); assert.match(d.reason, /No Gallery → .* Chat handler exists/); }
  const kimiContext={catalogs:{kimi:[{id:'kimi-k3'}]},connections:[{...g.connections[0],id:'kimi'}]} as never;
  const kimi=radialDestinationsWithVisionChat(kimiContext).find(p=>p.id==='kimi');assert.ok(kimi,'eligible registered Kimi image-chat route is reachable');assert.equal(kimi.items[0].page,'chat:kimi');assert.equal(destinationHandler('chat:kimi'),"onAttachToChat(image, 'kimi')");
  const xai = withChat.find(p => p.id === 'xai')!.items.at(-1)!; assert.equal(xai.eligible, false, 'unconnected provider is unavailable'); assert.match(xai.reason, /not connected|no eligible/i);
  // A connected provider whose models do NOT accept images through LocAI's transport stays disabled.
  const noVision = visionChatRoute({ id: 'openai', name: 'OpenAI' }, { ...g, catalogs: { openai: [{ id: 'not-a-vision-model' }] } } as never);
  assert.equal(noVision.eligible, false);
});

await provesAsync({ claim: ['v6833.radial.gallery_entry_preview', 'v6833.radial.draft_only_receipt', 'v6833.radial.no_write_no_send', 'v6833.radial.fixture_labelled'], id: 'v6833.f.preview_mounted', evidence: ['production-mount', 'production-behavior'], sourceRef: 'GalleryRadialPreview → RadialSendTo(host) → receipt' }, async () => {
  const before = (await idbGetAll('meta:')).length;
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<GalleryRadialPreview context={ctx} />); }); await settle(); await settle();
  const root = r.root.find(n => n.props?.['data-preview-status'] !== undefined);
  assert.equal(root.props['data-preview-status'], 'not-promoted');
  assert.equal(root.props['data-preview-source'], 'fixture', 'no Gallery image in this environment → labelled FIXTURE');
  assert.match(textOf(root), /PREVIEW · NOT PROMOTED/); assert.match(textOf(root), /FIXTURE/);
  // The radial is already inside the entry card; there is no detached launcher.
  const card=r.root.find(n=>n.props?.['data-gallery-entry-preview']!==undefined);
  assert.equal((card.children[0] as N).type,'img','full artwork is the first card element');
  const body=card.find(n=>n.props.className==='grp-body');
  const bodyClasses=body.children.filter(n=>typeof n!=='string').map(n=>(n as N).props.className);
  assert.ok(bodyClasses.indexOf('grp-inline-radial')>bodyClasses.indexOf('grp-facts'));
  assert.ok(bodyClasses.indexOf('grp-actions')>bodyClasses.indexOf('grp-inline-radial'));
  const routing=card.find(n=>n.props?.['data-gallery-inline-radial']!==undefined);assert.equal(routing.findAll(n=>n.type==='img').length,0,'Gallery routing hub never condenses the artwork');
  assert.match(textOf(card),/Generation settings/);assert.match(textOf(card),/Download/);
  assert.equal(card.find(n=>n.props?.['aria-label']==='Send image to a destination').type,'span');
  assert.equal(card.findAll(n=>n.props?.role==='menu'&&n.props?.['aria-label']==='Send to').length,1);
  assert.equal(r.root.findAll(n=>n.type==='button'&&n.props['data-radial-send-to']!==undefined).length,0);
  const section=r.root.find(n=>n.props?.className==='radial-send-to');
  const dropped=new File(['different'],'different.png',{type:'image/png'});
  await act(async()=>section.props.onDrop({preventDefault(){},dataTransfer:{files:[dropped]}}));
  const openaiIndex = radialDestinationsWithVisionChat(ctx).findIndex(p => p.id === 'openai');
  await act(async () => r.root.findAll(n => n.type === 'button' && n.props['data-radial-provider'] === openaiIndex)[0].props.onClick()); await settle();
  const chat = r.root.findAll(n => n.type === 'button' && n.props['data-route'] === 'chat:openai')[0];
  assert.ok(chat, 'Chat · image input route is in the OpenAI sector');
  await act(async () => chat.props.onClick()); await settle();
  const receipt = r.root.find(n => n.props?.['data-rehearsal-receipt'] !== undefined);
  const t = textOf(receipt);
  const image=card.findAll(n=>n.type==='img')[0];
  assert.equal(receipt.find(n=>n.props?.['data-attachment-draft']!==undefined).findByType('img').props.src,image.props.src,'card, radial and attachment draft have identical image bytes');
  assert.match(t,/FIXTURE — evening ridge study/,'host source cannot be replaced by a drop');
  assert.match(t, /Interact chat · image input \(draft only\)/); assert.match(t, /onAttachToChat\(image, 'gpt'\)/); assert.match(t, /gpt-6\.1-sol/);
  assert.match(textOf(receipt.find(n => n.props?.['data-receipt-egress'] !== undefined)), /None · \$0/);
  await act(async () => r.unmount());
  assert.equal(network, 0, 'nothing was sent');
  assert.equal((await idbGetAll('meta:')).length, before, 'nothing was written to the Gallery');
});

await provesAsync({claim:'v6833.radial.gallery_entry_preview',id:'v6833.corrective_gallery_source_states',evidence:'production-behavior',sourceRef:'latestGalleryImage traverses all candidates and discloses data failures'},async()=>{
 assert.equal((await latestGalleryImage()).status,'empty');
 await idbPut('meta:broken','not JSON');assert.equal((await latestGalleryImage()).status,'unreadable');await idbDelete('meta:broken');
 await idbPut('meta:video',JSON.stringify({id:'video',mode:'video'}));assert.equal((await latestGalleryImage()).status,'unavailable');await idbDelete('meta:video');
 const oldImage=globalThis.Image;
 globalThis.Image=class {onload?:()=>void;onerror?:()=>void;naturalWidth=1;naturalHeight=1;set src(_:string){queueMicrotask(()=>this.onload?.());}} as never;
 try {
  for(let i=0;i<25;i++)await idbPut(`meta:newer${i}`,JSON.stringify({id:`newer${i}`,timestamp:100+i,mode:'image'}));
  await idbPut('meta:oldImage',JSON.stringify({id:'oldImage',timestamp:1,mode:'image',prompt:'Actual older image'}));await idbPut('out:oldImage','data:image/png;base64,aW1hZ2U=');
  const found=await latestGalleryImage();assert.equal(found.status,'gallery');assert.equal(found.entry!.source.galleryId,'oldImage','valid image beyond 24 rows is found');
 } finally {globalThis.Image=oldImage;for(let i=0;i<25;i++)await idbDelete(`meta:newer${i}`);await idbDelete('meta:oldImage');await idbDelete('out:oldImage');}
});
provesStatic({ claim: 'v6833.radial.promotion_lock', id: 'v6833.f.production_gallery_untouched', sourceRef: '94815e9:src/pages/Gallery.tsx (frozen qualified v6.8.3.3; Gate C separately proves graduation)' }, () => {
  const gallery = qualifiedBaselineSource('src/pages/Gallery.tsx');
  assert.doesNotMatch(gallery, /RadialSendTo|GalleryRadialPreview/, 'the radial is not mounted in the production Gallery');
  for (const label of ['💬 Attach to Chat', '✦ GPT Edit', '✦ Gemini Edit', '▶ Veo first frame']) assert.ok(gallery.includes(label), `production Send-To array still has ${label}`);
});
finishEvidenceSuite('v6.8.3.3 Gate F — Gallery entry radial preview (not promoted) · $0');
