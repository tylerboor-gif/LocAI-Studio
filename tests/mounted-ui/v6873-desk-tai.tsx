// v6.8.7.3 Desk Lab rework (D11, D12) — the Desk Lab with TAI's desk sense, mounted against the real launcher routes and
// the fixture LocAI Senses twin (desk scenes ten times faster): Ty's switch "Let TAI see the desk while the Desk Lab is
// on" renders on, and off there is no desk fact during a run; selecting a numbered object makes it what Ty indicates and
// the name field names it; a look at an object (the turn code's path) reads TAI's answer into a "name?" suggestion on the
// tag, and a tap accepts it; a look at the whole desk answered by number outlines that object; Stop leaves no fact.
// The local model's slot, its hash confirmation and TAI Activity are stand-ins. $0, no camera, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeskLab } from '../../src/components/DeskLab';
import { setDeskLabCamera } from '../../src/utils/tai/senses/deskLab';
import { saveCorners } from '../../src/utils/tai/senses/deskGeometry';
import { FIX_CORNERS } from '../../scripts/tai-native/desk-fixtures.mjs';
import { setNativeTransportForTests, nativeInvoke } from '../../src/utils/tai/nativeClient';
import { __setCameraListerForTests, refreshCameraList } from '../../src/utils/tai/senses/cameraList';
import { finishLook, lookProgress, lookState, resetLookForTests, takeLook } from '../../src/utils/tai/senses/look';
import { deskSense, deskSeeAllowed, setDeskSeeAllowed, DESK_SEE_LABEL } from '../../src/utils/tai/senses/deskSense';
import { setActivityTransportForTests, type ActivityEntryInput } from '../../src/utils/tai/activity/client';
import type { DeskCorners } from '../../src/utils/tai/senses/deskProtocol';
import type { ReplicaTai } from '../../src/utils/tai/senses/replicaStage';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-callsite', 'production-behavior'] as Array<'production-mount' | 'production-callsite' | 'production-behavior'> };
const CAMERA = { id: 'fixture-camera-1', label: 'FaceTime HD Camera (fixture)' };
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const reactProps = (el: Element) => (el as unknown as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps$'))!]!;

async function mount() {
  resetLookForTests();
  const L = await ttsLauncher('all-downloaded', { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: 'desk-fast' });
  const seen = { held: [] as string[], confirmed: [] as string[], desk: [] as Array<Record<string, unknown>>, activity: [] as ActivityEntryInput[] };
  setNativeTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), 'http://x').pathname, body = JSON.parse(String(init?.body ?? '{}'));
    // The local vision model's slot and the page's hash confirmation (the model service's own routes).
    if (path.endsWith('/tai/native/lift-look')) { seen.held.push(body.sha256); return Response.json({ imageRef: `img-${seen.held.length}`, expiresAt: Date.now() + 120_000, sha256: body.sha256, fixture: true }); }
    // The model service's own status: the local model is up and has passed its vision check (the desk look runs that check first).
    if (path.endsWith('/tai/local/status')) return Response.json({ state: 'ready', health: { identity: { fixture: true } }, vision: { check: { passed: true } } });
    if (path.endsWith('/vision/confirm')) { seen.confirmed.push(body.sha256); return Response.json({ ok: true, confirmed: true }); }
    if (path.endsWith('/vision/discard')) return Response.json({ ok: true, discarded: true });
    if (path.endsWith('/tai/native/invoke') && body.module === 'handPose' && body.op === 'desk') seen.desk.push(body.args ?? {});
    return L.fetcher(input, init);
  }) as typeof fetch);
  setActivityTransportForTests((async (_u: RequestInfo | URL, init?: RequestInit) => { const b = JSON.parse(String(init?.body ?? '{}')); if (b.entry) seen.activity.push(b.entry); return Response.json({ entry: b.entry ?? null }); }) as typeof fetch);
  __setCameraListerForTests(async () => (await nativeInvoke<{ cameras: Array<{ id: string; label: string; kind: string }> }>('senses', 'imageSource', 'cameras', {})).result.cameras);
  setDeskLabCamera(CAMERA);
  const asked: string[] = [];
  const tai: ReplicaTai = { unavailable: () => null, ask: text => { asked.push(text); } };
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(<DeskLab tai={tai} />)); await act(async () => { await refreshCameraList(); }); await settle(100);
  const q = (s: string) => host.querySelector(s);
  const click = async (el: Element | string | null) => {
    const e = (typeof el === 'string' ? q(el) : el) as HTMLElement | null;
    assert.ok(e, `there is ${typeof el === 'string' ? el : 'the element'} to press`);
    await act(async () => { e.click(); await new Promise(r => setTimeout(r, 0)); }); await settle();
  };
  const poll = async (f: () => boolean, label: string, ms = 10_000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await settle(25); } };
  /** TAI's turn takes the armed look (as the Qwen responder does) and answers. */
  const answer = async (text: string, said: string) => { await act(async () => { const look = takeLook(text); assert.ok(look, `a look is armed for “${text}”`); lookProgress('examining', look.operationId); finishLook('answered', { source: 'camera', outcome: 'answered', discarded: true } as never, null, { answer: said, operationId: look.operationId }); }); await settle(); };
  const look = async (kind: 'object' | 'desk', text: string) => { let ok = false; await act(async () => { ok = await deskSense.look(kind, text, kind === 'desk' ? 'router' : 'demonstrative'); }); await settle(); return ok; };
  return { L, host, seen, asked, q, click, poll, answer, look,
    async close() { await act(async () => root.unmount()); host.remove(); setDeskLabCamera(null); setNativeTransportForTests(null); setActivityTransportForTests(null); __setCameraListerForTests(null); saveCorners(CAMERA.id, null); setDeskSeeAllowed(true); await L.close(); } };
}

await provesAsync({ ...C, id: 'v6873.desk_tai.switch_on_by_default_and_off_means_no_fact', sourceRef: 'DeskLab SettingRow DESK_SEE_LABEL Toggle data-desk-see → setDeskSeeAllowed; deskSense.setLive at Start/Stop → fact()' }, async () => {
  const D = await mount();
  try {
    const sw = () => D.q('[data-desk-see]') as HTMLButtonElement;
    assert.ok(sw(), 'the switch is on the page'); assert.equal(sw().getAttribute('aria-label'), DESK_SEE_LABEL);
    assert.equal(sw().getAttribute('aria-checked'), 'true', 'on by default'); assert.equal(deskSense.fact(), null, 'no run: no fact');
    assert.equal(saveCorners(CAMERA.id, FIX_CORNERS as DeskCorners), true);
    await D.click('[data-desk-start]');
    await D.poll(() => D.host.querySelectorAll('[data-desk-tag]').length === 3, 'three numbered objects', 15_000);
    await D.poll(() => deskSense.fact()?.objects.length === 3, 'the desk is a sense: three objects in the fact');
    await D.click(sw());
    assert.equal(sw().getAttribute('aria-checked'), 'false'); assert.equal(deskSeeAllowed(), false);
    assert.equal(deskSense.fact(), null, 'switch off during a run: TAI has no desk fact');
    assert.equal(await D.look('desk', 'Where do I start?'), false, 'and takes no look'); assert.deepEqual(D.seen.held, []);
    assert.equal(D.seen.desk.some(a => a.do === 'look'), false, 'LocAI Senses was not asked for a picture');
    await D.click(sw());
    assert.equal(sw().getAttribute('aria-checked'), 'true'); assert.ok(deskSense.fact());
    await D.click('[data-desk-stop]');
    await D.poll(() => D.q('[data-desk-camera-state="off"]') !== null, 'camera off');
    assert.equal(deskSense.fact(), null, 'Stop: no fact'); assert.equal(deskSense.running, false);
  } finally { await D.close(); }
});

await provesAsync({ ...C, id: 'v6873.desk_tai.name_field_suggestion_and_highlight', sourceRef: 'DeskLab: selectByTag → deskSense indicated; data-desk-name → watch.setName; deskSense.look(object) → DeskLooks → answer → DeskObjectsLayer data-desk-suggestion → acceptSuggestion; deskSense.look(desk) → "number N" → data-desk-highlighted' }, async () => {
  const D = await mount();
  try {
    saveCorners(CAMERA.id, FIX_CORNERS as DeskCorners);
    await D.click('[data-desk-start]');
    await D.poll(() => D.host.querySelectorAll('[data-desk-tag]').length === 3, 'three numbered objects', 15_000);
    const tagButton = (n: number) => D.q(`[data-desk-tag="${n}"] button`) as HTMLButtonElement;
    // Selecting object 3 makes it what Ty indicates; the name field names it.
    await D.click(tagButton(3));
    await D.poll(() => deskSense.fact()?.indicated?.number === 3, 'object 3 is indicated');
    assert.equal(deskSense.fact()!.indicated!.how, 'selected');
    const field = D.q('[data-desk-name]') as HTMLInputElement;
    assert.ok(field, 'a name field for the selected object'); assert.equal(field.value, '');
    await act(async () => { field.value = 'tape measure'; reactProps(field).onBlur!({ currentTarget: field, target: field }); }); await settle();
    assert.equal(tagButton(3).textContent, '3 · tape measure', 'the tag shows Ty’s name');
    assert.equal(deskSense.fact()!.objects.find(o => o.number === 3)!.name, 'tape measure');
    // Select object 1 and ask about it (the turn code's path): TAI's answer is shown as a suggestion on its tag.
    await D.click(tagButton(1));
    await D.poll(() => deskSense.fact()?.indicated?.number === 1, 'object 1 is indicated');
    assert.equal(await D.look('object', 'What is this?'), true, 'the look is armed');
    assert.equal(D.seen.held.length, 1); assert.deepEqual(D.seen.confirmed, D.seen.held, 'the page confirmed exactly the picture held');
    assert.equal(lookState().armed!.question, 'What is this?'); assert.match(lookState().armed!.note!, /object number 1/);
    await D.poll(() => D.host.querySelector('[data-desk-flash]') !== null || D.seen.activity.length > 0, 'the look flashed and was recorded');
    assert.equal(D.seen.activity.at(-1)!.capabilityId, 'sense.desk.look');
    await D.answer('What is this?', 'This is a Sharpie marker. It looks uncapped.');
    const suggestion = () => D.q('[data-desk-suggestion="1"]') as HTMLButtonElement | null;
    await D.poll(() => suggestion() !== null, 'the suggestion is on the tag');
    assert.equal(suggestion()!.textContent, 'Sharpie marker?'); assert.equal(tagButton(1).textContent, '1', 'not a name until accepted');
    await D.click(suggestion());
    assert.equal(suggestion(), null); assert.equal(tagButton(1).textContent, '1 · Sharpie marker', 'a tap accepts it');
    // A look at the whole desk, answered by number, outlines that object.
    assert.equal(await D.look('desk', 'Where do I start?'), true);
    const lookAsk = D.seen.desk.find(a => a.do === 'look')!;
    assert.deepEqual((lookAsk.tags as number[][]).map(t => t[0]), [1, 2, 3], 'LocAI Senses drew every number');
    assert.equal(lookState().armed!.subject, 'desk');
    assert.equal(D.q('[data-desk-highlighted]'), null);
    await D.answer('Where do I start?', 'Start with number 2. It is the base.');
    await D.poll(() => D.q('[data-desk-highlighted]') !== null, 'an outline is highlighted');
    assert.equal(D.q('[data-desk-highlighted]')!.getAttribute('data-desk-outline'), '2');
    await D.click('[data-desk-stop]');
    await D.poll(() => D.q('[data-desk-camera-state="off"]') !== null, 'camera off');
    assert.equal(deskSense.fact(), null); assert.equal(D.q('[data-desk-tag]'), null);
  } finally { await D.close(); }
});

finishEvidenceSuite('v6.8.7.3 Desk Lab rework — TAI and the Desk Lab: the switch, what is indicated, names, suggestions and highlights');
