// v6.8.7.4 D1.10 — "Try Apple on a picture" in the Workbench, mounted with a fake LocAI Senses bridge (the launcher's
// /tai/native/invoke transport). Behaviour only: nothing is asked until Ask; a built-in picture or a dropped one goes to
// `appleModel.respondImage` and nowhere else; the answer and its time show with the trial line; an older or unable Mac
// is told so in plain words.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ApplePictureTrial } from '../../src/components/insights/ApplePictureTrial';
import { InsightsWorkbench } from '../../src/components/insights/InsightsWorkbench';
import { BUILT_IN_PICTURES, BRIDGE_MAX_PICTURE_BYTES } from '../../src/utils/tai/bench/applePicture';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { fixtureRespondImage } from '../../scripts/tai-native/fixture-apple-picture.mjs';
import { pngOf } from '../../scripts/probe/probes/onit-a-apple-picture-pictures.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));

// The fake bridge answers respondImage like the fixture twin (or with a forced error code) and records every call.
type Sent = { url: string; body: { app: string; module: string; op: string; args: { prompt: string; image: { base64: string; mime: string } } } };
const sent: Sent[] = [];
let forced: string | null = null;
setNativeTransportForTests((async (url: string, init?: RequestInit) => {
  const body = JSON.parse(String(init?.body ?? '{}'));
  sent.push({ url: String(url), body });
  const o = forced ? { code: forced, message: 'x' } : fixtureRespondImage(body.args);
  const frame = 'result' in o && o.result ? { t: 'result', result: o.result } : { t: 'error', code: o.code, message: o.message };
  return new Response(JSON.stringify(frame) + '\n', { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
}) as typeof fetch);

const mount = async (node: React.ReactElement) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const text = (h: Element, sel: string) => q(h, sel)?.textContent ?? '';
const click = async (el: Element | null) => { assert.ok(el); await act(async () => { (el as HTMLElement).click(); await settle(40); }); };
const reactProps = (el: Element) => (el as unknown as Record<string, Record<string, ((e: unknown) => unknown) & string>>)[Object.keys(el).find(k => k.startsWith('__reactProps$'))!];
const typeInto = async (el: Element | null, value: string) => { assert.ok(el); await act(async () => { reactProps(el).onChange({ target: { value }, currentTarget: { value } }); await settle(); }); };
const pickFile = async (el: Element | null, file: Blob) => { assert.ok(el); await act(async () => { reactProps(el).onChange({ target: { files: [file] } }); await settle(60); }); };
// v6.8.8 K2 (item 8b): the picker is the shared segmented control (one choice per picture), never a caret dropdown.
const choose = async (host: Element, label: string, id: string) => {
  await click(host.querySelector(`[role="radiogroup"][aria-label="${label}"] [data-segment="${id}"]`));
};
const chosen = (host: Element, label: string) => host.querySelector(`[role="radiogroup"][aria-label="${label}"] [aria-checked="true"]`)?.getAttribute('data-segment') ?? null;

await provesAsync({ ...C, id: 'v6874.apple_picture.nothing_asked_until_ask_and_the_trial_is_said', sourceRef: 'src/components/insights/ApplePictureTrial.tsx' }, async () => {
  const m = await mount(<ApplePictureTrial />);
  try {
    assert.equal(sent.length, 0, 'nothing is asked on open');
    assert.equal(text(m.host, '[data-wb-picture-trial]'), "A trial. TAI's conversations still send pictures to Qwen.");
    assert.match(text(m.host, '[data-wb-picture-privacy]'), /stays on this Mac.*only to Apple's on-device model.*Nothing is saved or added to Activity/);
    assert.equal(m.host.querySelectorAll('input[type="checkbox"], select').length, 0, 'shared blocks only');
    assert.equal(m.host.querySelectorAll('.ui-select-button').length, 0, 'no caret dropdown: the picture is chosen on a segmented control');
    assert.deepEqual([...m.host.querySelectorAll('[data-wb-picture-choice] .ui-segmented.is-fill [data-segment]')].map(b => b.textContent), ['Circle', 'Square', 'Word', 'Triangles', 'Arrow']);
    assert.equal(chosen(m.host, 'Picture'), 'red-circle');
    assert.equal(reactProps(q(m.host, '[data-wb-picture-question]')!).value, 'What shape and colour is this?');
    assert.match(q(m.host, '[data-wb-picture-preview]')?.getAttribute('src') ?? '', /^data:image\/png;base64,/);
    assert.equal(BUILT_IN_PICTURES.length, 5);
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6874.apple_picture.a_built_in_picture_goes_to_respond_image_and_the_answer_shows', sourceRef: 'ApplePictureTrial → askApplePicture → nativeInvoke(senses, appleModel, respondImage)' }, async () => {
  const m = await mount(<ApplePictureTrial />);
  try {
    await choose(m.host, 'Picture', 'three-triangles');
    assert.equal(reactProps(q(m.host, '[data-wb-picture-question]')!).value, 'How many triangles are there?');
    await click(q(m.host, '[data-wb-picture-ask]'));
    assert.equal(sent.length, 1);
    const b = sent[0].body;
    assert.deepEqual([sent[0].url, b.app, b.module, b.op, b.args.prompt, b.args.image.mime], ['/launcher/tai/native/invoke', 'senses', 'appleModel', 'respondImage', 'How many triangles are there?', 'image/png']);
    assert.equal(b.args.image.base64, Buffer.from(pngOf('three-triangles')).toString('base64'), 'the same picture the probe uses');
    assert.equal(text(m.host, '[data-wb-picture-answer]'), 'There are three triangles.');
    assert.match(text(m.host, '[data-wb-picture-time]'), /0\.0\s*s/);
    assert.match(text(m.host, '[data-wb-picture-ttft]'), /Not measured/);
  } finally { await m.unmount(); sent.length = 0; }
});

await provesAsync({ ...C, id: 'v6874.apple_picture.unavailable_and_older_builds_are_said_plainly', sourceRef: 'applePicture.ts plainPictureError' }, async () => {
  const m = await mount(<ApplePictureTrial />);
  try {
    forced = 'unavailable';
    await click(q(m.host, '[data-wb-picture-ask]'));
    assert.match(text(m.host, '[data-wb-picture-error]'), /can't look at pictures on this Mac\. It needs macOS 27/);
    assert.equal(q(m.host, '[data-wb-picture-answer]'), null);
    forced = 'unknown-op';
    await click(q(m.host, '[data-wb-picture-ask]'));
    assert.match(text(m.host, '[data-wb-picture-error]'), /older and can't hand Apple a picture yet/);
  } finally { forced = null; await m.unmount(); sent.length = 0; }
});

await provesAsync({ ...C, id: 'v6874.apple_picture.a_dropped_picture_is_used_in_memory_and_bounded', sourceRef: 'ApplePictureTrial take → readDroppedPicture (PNG/JPEG, any size fitted to Apple\'s bound, arrayBuffer in memory)' }, async () => {
  const m = await mount(<ApplePictureTrial />);
  try {
    await pickFile(q(m.host, '[data-wb-picture-file]'), new Blob(['GIF89a'], { type: 'image/gif' }));
    assert.match(text(m.host, '[data-wb-picture-problem]'), /PNG or JPEG/);
    // v6.8.8 P0 (Ty, 2026-11-20): any size is taken now (v688-p0-workbench-today proves a 300 KB picture goes through the
    // exchange directory); a file that is not a readable picture is still refused plainly and never sent.
    await pickFile(q(m.host, '[data-wb-picture-file]'), new Blob([new Uint8Array(BRIDGE_MAX_PICTURE_BYTES + 1)], { type: 'image/png' }));
    assert.match(text(m.host, '[data-wb-picture-problem]'), /couldn't be read/);
    assert.equal(sent.length, 0, 'a refused picture is never sent');
    const mine = pngOf('arrow-left');
    await pickFile(q(m.host, '[data-wb-picture-file]'), new Blob([mine], { type: 'image/png' }));
    assert.equal(q(m.host, '[data-wb-picture-problem]'), null);
    assert.equal(chosen(m.host, 'Picture'), 'dropped', 'your picture is chosen');
    await typeInto(q(m.host, '[data-wb-picture-question]'), 'Which way does the arrow point?');
    await click(q(m.host, '[data-wb-picture-ask]'));
    assert.equal(sent.length, 1);
    assert.equal(sent[0].body.args.image.base64, Buffer.from(mine).toString('base64'));
    assert.equal(text(m.host, '[data-wb-picture-answer]'), 'It points to the left.');
  } finally { await m.unmount(); sent.length = 0; }
});

await provesAsync({ ...C, id: 'v6874.apple_picture.the_panel_is_in_the_workbench', sourceRef: 'src/components/insights/InsightsWorkbench.tsx mounts ApplePictureTrial' }, async () => {
  const m = await mount(<InsightsWorkbench summary={null} error={null} reload={() => undefined} model="both" range="7d" visible open={() => undefined} />);
  try {
    assert.ok(q(m.host, '[data-wb-picture]'));
    assert.match(text(m.host, '[data-wb-picture]'), /Try Apple on a picture/);
    assert.equal(sent.length, 0);
  } finally { await m.unmount(); setNativeTransportForTests(null); }
});

finishEvidenceSuite('v6874-apple-picture-trial');
