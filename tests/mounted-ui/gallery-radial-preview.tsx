// v6.8.3.3 Gate F — #19 Gallery entry-card radial PREVIEW (not promoted). $0: no provider, no navigation, no Gallery or
// conversation write. The preview composes the SAME RadialSendTo engine; production Gallery keeps its Send-To array.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { radialDestinations, radialDestinationsWithVisionChat, visionChatRoute, destinationHandler } from '../../src/components/RadialSendTo';
import { GalleryRadialPreview } from '../../src/components/GalleryRadialPreview';
import { resolveInteractCapabilities } from '../../src/utils/interactCapabilities';
import { governorContext } from '../support/governorFixtures';
import { idbGetAll } from '../../src/utils/idb';

let network = 0;
globalThis.fetch = (async () => { network++; throw new Error('no network'); }) as typeof fetch;
const g = governorContext as unknown as { catalogs: Record<string, Array<{ id: string }>>; connections: Array<{ id: string }> };
const ctx = g as never; // FIXTURE: OpenAI connected with gpt-6.1-sol; every other provider unconnected.
type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 40)); });

proves({ claim: ['v6833.radial.vision_chat_capability_checked', 'v6833.radial.no_new_sectors', 'v6833.radial.no_invented_routes'], id: 'v6833.f.vision_chat_routes', evidence: 'production-behavior', sourceRef: 'RadialSendTo.visionChatRoute ← resolveRoster(interact) × resolveInteractCapabilities.inputImage + Gallery onAttachToChat' }, () => {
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
  // ONE Send To control replaces the per-provider button groups.
  const sendTo = r.root.findAll(n => n.type === 'button' && n.props['data-radial-send-to'] !== undefined);
  assert.equal(sendTo.length, 1);
  assert.equal(r.root.findAll(n => n.type === 'button' && /Attach to Chat|GPT Edit|Quick Edit|Veo first frame/.test(textOf(n))).length, 0, 'no Send-To button array in the preview card');
  await act(async () => sendTo[0].props.onClick()); await settle();
  const openaiIndex = radialDestinationsWithVisionChat(ctx).findIndex(p => p.id === 'openai');
  await act(async () => r.root.findAll(n => n.type === 'button' && n.props['data-radial-provider'] === openaiIndex)[0].props.onClick()); await settle();
  const chat = r.root.findAll(n => n.type === 'button' && n.props['data-route'] === 'chat:openai')[0];
  assert.ok(chat, 'Chat · image input route is in the OpenAI sector');
  await act(async () => chat.props.onClick()); await settle();
  const receipt = r.root.find(n => n.props?.['data-rehearsal-receipt'] !== undefined);
  const t = textOf(receipt);
  assert.match(t, /Interact chat · image input \(draft only\)/); assert.match(t, /onAttachToChat\(image, 'gpt'\)/); assert.match(t, /gpt-6\.1-sol/);
  assert.match(textOf(receipt.find(n => n.props?.['data-receipt-egress'] !== undefined)), /None · \$0/);
  await act(async () => r.unmount());
  assert.equal(network, 0, 'nothing was sent');
  assert.equal((await idbGetAll('meta:')).length, before, 'nothing was written to the Gallery');
});

provesStatic({ claim: 'v6833.radial.promotion_lock', id: 'v6833.f.production_gallery_untouched', sourceRef: 'src/pages/Gallery.tsx' }, () => {
  const gallery = readFileSync('src/pages/Gallery.tsx', 'utf8');
  assert.doesNotMatch(gallery, /RadialSendTo|GalleryRadialPreview/, 'the radial is not mounted in the production Gallery');
  for (const label of ['💬 Attach to Chat', '✦ GPT Edit', '✦ Gemini Edit', '▶ Veo first frame']) assert.ok(gallery.includes(label), `production Send-To array still has ${label}`);
});
finishEvidenceSuite('v6.8.3.3 Gate F — Gallery entry radial preview (not promoted) · $0');
