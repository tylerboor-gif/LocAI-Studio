// v6.8.7.3 D8 (Gate 6) — keeping objects, mounted in the production Desk Lab with the slots the host passes
// (KEPT_OBJECT_SLOTS), a stand-in LocAI Senses at the launcher transport, and the production kept-objects store in a
// temp folder behind its own route handler. The Keep button on the enlarged copy (TAI's name, or a plain default the
// owner can change), the "Kept objects" drawer (list with small pictures, put back, a full shelf said in one line,
// delete removes the files, "Clear all" behind a confirm), and the owner's spoken turns through the same responder
// wrapper the local conversations use: keep, keep by name, bare "keep" only while enlarged, recall with and without a
// match, forget (deletes a kept one, lets an unkept one go), "remember…" never an object action, nothing after Stop.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeskLab, setDeskCloseUp } from '../../src/components/DeskLab';
import { KEPT_OBJECT_SLOTS } from '../../src/components/desklab/KeptObjects';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { createObjectStore } from '../../scripts/tai-store/objects.mjs';
import { setDeskLabCamera } from '../../src/utils/tai/senses/deskLab';
import { __setCameraListerForTests, refreshCameraList } from '../../src/utils/tai/senses/cameraList';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { finishLook, lookProgress, resetLookForTests, takeLook } from '../../src/utils/tai/senses/look';
import type { ReplicaStage, ReplicaTai } from '../../src/utils/tai/senses/replicaStage';
import { keepObject, setKeptObjectsFetch } from '../../src/utils/tai/objects/keptObjects';
import { SHELF_FULL_LINE } from '../../src/utils/tai/objects/objectDesk';
import { withObjects } from '../../src/utils/tai/objects/objectTurns';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-callsite', 'production-behavior'] as const };
const realNow = Date.now;
type Store = ReturnType<typeof createObjectStore>;
/** The page's /launcher/tai/objects/* → the store's own HTTP handler, with the headers the browser sends. */
function launcher(store: Store) {
  return (async (url: string, init?: { method?: string; body?: string }) => {
    const u = new URL(String(url).replace('/launcher/', 'http://127.0.0.1:8890/')), method = init?.method ?? 'GET';
    const req = Object.assign(new EventEmitter(), { method, headers: { host: '127.0.0.1:8890', 'x-locai-client': 'locai-app' } });
    let out: { code: number; b: unknown } | undefined;
    const done = store.handle(u, req, (code: number, b: unknown) => { out = { code, b }; });
    if (method === 'POST') { req.emit('data', Buffer.from(init?.body ?? '')); req.emit('end'); }
    await done;
    return new Response(JSON.stringify(out!.b), { status: out!.code });
  }) as unknown as typeof fetch;
}
const reactProps = (el: Element) => (el as unknown as Record<string, { onChange?: (e: unknown) => void }>)[Object.keys(el).find(k => k.startsWith('__reactProps$'))!]!;

async function mount() {
  resetLookForTests(); Date.now = realNow;
  let clock = Date.parse('2026-11-13T12:00:00Z');
  const dir = mkdtempSync(join(tmpdir(), 'locai-kept-desk-')), store = createObjectStore({ dir, now: () => (clock += 1000) });
  setKeptObjectsFetch(launcher(store));
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const lifts = { made: 0, pngs: [] as Buffer[] };
  let stream: ReadableStreamDefaultController<Uint8Array> | null = null;
  const encoder = new TextEncoder(), line = (o: unknown) => new Response(JSON.stringify(o) + '\n');
  setNativeTransportForTests((async (url, init) => {
    const path = new URL(String(url), 'http://x').pathname, body = JSON.parse(String(init?.body ?? '{}'));
    if (path.endsWith('/consent/grant')) return Response.json({ ok: true, consentRef: 'grant' });
    if (path.endsWith('/tai/native/lift-look')) return Response.json({ imageRef: `img-${lifts.made}`, expiresAt: realNow() + 120_000, sha256: body.sha256, fixture: true });
    if (path.endsWith('/tai/local/status')) return Response.json({ state: 'ready', health: { identity: { fixture: true } }, vision: { check: { passed: true } } });   // the local model has passed its vision check
    if (path.endsWith('/vision/confirm')) return Response.json({ ok: true, confirmed: true });
    if (path.endsWith('/vision/discard')) return Response.json({ ok: true, discarded: true });
    if (!path.endsWith('/invoke')) return Response.json({ error: 'not here' }, { status: 404 });
    if (body.module === 'objectLift') {
      if (body.op !== 'lift') return line({ t: 'result', result: { released: true }, receipt: {} });
      const png = fixtureCutoutPng(48, 32, ++lifts.made); lifts.pngs.push(png);
      return line({ t: 'result', result: { found: true, cutout: png.toString('base64'), sha256: createHash('sha256').update(png).digest('hex'), width: 48, height: 32, bytes: png.length, box: { x: 0.1, y: 0.3, w: 0.2, h: 0.2 }, analyzeMs: 30, stillWidth: 1920, stillHeight: 1080, hands: 1, stillMs: 40, totalMs: 80, warm: false, camera: 'external' }, receipt: {} });
    }
    return new Response(new ReadableStream<Uint8Array>({ start(c) { stream = c; init?.signal?.addEventListener('abort', () => { c.enqueue(encoder.encode(JSON.stringify({ t: 'result', result: { stopped: 'stopped' } }) + '\n')); c.close(); }, { once: true }); } }));
  }) as typeof fetch);
  __setCameraListerForTests(async () => [{ id: 'desk', label: 'Desk webcam (fixture)', kind: 'external' }]);
  setDeskLabCamera({ id: 'desk', label: 'Desk webcam (fixture)' }); setDeskCloseUp(null);
  // The conversation: TAI can look only when the test says so; his answer names the object.
  const taiState = { available: true }; let answer: (() => void) | null = null;
  const tai: ReplicaTai = { unavailable: () => taiState.available ? null : 'Start a conversation with TAI and he’ll look at what you enlarge.', ask: text => { answer = () => { const look = takeLook(text)!; lookProgress('examining', look.operationId); finishLook('answered', { source: 'camera', outcome: 'answered', discarded: true } as never, null, { answer: 'This is a guitar capo. It clamps across the strings. Parts: a spring and a lever.', operationId: look.operationId }); }; } };
  // The owner's spoken turn: the same wrapper every local conversation has (host.ts), in front of a brain that records.
  const brain: string[] = [];
  const voice = withObjects({ source: 'fixture', label: 'stand-in brain', respond: async (t: string) => { brain.push(t); return 'brain'; } } as unknown as TaiResponder);
  const say = async (text: string) => { let reply = ''; await act(async () => { reply = await voice.respond(text, { turnIndex: 0, history: [] } as never); }); await settle(); return reply; };
  const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
  const click = async (el: Element | string) => { await act(async () => { (typeof el === 'string' ? host.querySelector(el) as HTMLElement : el as HTMLElement).click(); await new Promise(r => setTimeout(r, 0)); }); await settle(); };
  const frame = async () => { await act(async () => { stream!.enqueue(encoder.encode(JSON.stringify({ t: 'stream', chunk: { seq: 1, hands: [], w: 640, h: 480, sourceWidth: 640, sourceHeight: 480, analyzeMs: 10, captureToSendMs: 20, cpuPercent: 15, sentAt: realNow() - 5, receivedAt: realNow() } }) + '\n')); await new Promise(r => setTimeout(r, 0)); }); };
  await refreshCameraList();
  // The host's slots, as TaiAppHost passes them; the drawer's slot also hands the test the Desk Lab's stage.
  let stage: ReplicaStage | null = null, objects = 0;
  const slots = { ...KEPT_OBJECT_SLOTS, drawerSlot: (s: ReplicaStage, running: boolean) => { stage = s; return KEPT_OBJECT_SLOTS.drawerSlot(s, running); } };
  await act(async () => root.render(<DeskLab tai={tai} {...slots} />)); await settle();
  /** A copy of a desk object on the stage, the way the Desk Lab lifts one (its at-rest picture from LocAI Senses). */
  const lift = async () => { await act(async () => { await stage!.liftObject({ number: ++objects, pictureId: 100 + objects, box: { x: 0.1, y: 0.3, w: 0.2, h: 0.2 }, name: null }, 'button', { mirror: false }); }); await settle(); };
  /** Ty asks TAI what the enlarged copy is (the panel's button). */
  const ask = async () => { await click('[data-replica-ask="what"]'); };
  return { host, dir, store, lifts, taiState, brain, say, settle, click, frame, lift, ask,
    letTaiAnswer: async () => { await act(async () => { answer?.(); answer = null; await new Promise(r => setTimeout(r, 0)); }); await settle(); },
    folders: () => readdirSync(dir).filter(e => e.startsWith('obj-')),
    async start() { await click('[data-desk-start]'); await frame(); await settle(); },
    async close() { await act(async () => root.unmount()); host.remove(); setNativeTransportForTests(null); setKeptObjectsFetch(null); } };
}

await provesAsync({ ...C, id: 'v6873.kept_objects.keep_button_and_drawer', sourceRef: 'DeskLab keepSlot/drawerSlot (KEPT_OBJECT_SLOTS, as TaiAppHost passes them) → objectDesk → keptObjects.ts → /tai/objects/* → objects.mjs' }, async () => {
  const D = await mount();
  try {
    const { host } = D;
    assert.ok(host.querySelector('[data-kept-objects]')!.classList.contains('ui-surface'), 'the drawer is a shared Surface');
    assert.ok(host.querySelector('.ui-page-side [data-kept-objects]'), '“Kept objects” is in the side column');
    await D.start();
    await D.lift();
    assert.ok(host.querySelector('[data-replica-controls] [data-kept-keep-button]'), 'Keep sits beside the copy’s buttons as soon as a copy is on the stage');
    await D.click('[data-replica-enlarge]'); await D.ask(); await D.letTaiAnswer();
    const panel = () => host.querySelector('[data-replica-controls]')!   // Keep sits beside the copy's buttons (Owner Checkpoint B);
    assert.equal((panel().querySelector('[data-kept-name]') as HTMLInputElement).value, 'guitar capo', 'TAI’s name is the name it will be kept under');
    assert.ok(panel().querySelector('[data-kept-name]')!.classList.contains('ui-field'));
    assert.equal(D.folders().length, 0, 'nothing is kept until Ty says so');
    // The store's own words when it can't keep it, and no "Kept".
    setKeptObjectsFetch((async () => { throw new Error('connection refused'); }) as unknown as typeof fetch);
    await D.click(panel().querySelector('[data-kept-keep-button]')!);
    assert.match(panel().querySelector('[data-kept-error]')!.textContent!, /^Not kept: LocAI is not answering, so kept objects can't be reached/);
    assert.equal(panel().querySelector('[data-kept-state]'), null); assert.equal(D.folders().length, 0);
    setKeptObjectsFetch(launcher(D.store));
    await D.click(panel().querySelector('[data-kept-keep-button]')!);
    assert.equal(panel().querySelector('[data-kept-state]')!.textContent, 'Kept', '“Kept” once the store answered');
    const [kept] = D.store.list() as Array<{ id: string; name: string; notes: string }>;
    assert.equal(kept!.name, 'guitar capo'); assert.match(kept!.notes, /clamps across the strings/);
    assert.deepEqual(readFileSync(join(D.dir, kept!.id, 'front.png')), D.lifts.pngs[0], 'the cut-out is kept byte for byte');
    // The drawer lists it, with a small picture and the date.
    await D.click('[data-kept-drawer] .ui-disclosure-button'); await D.settle(60);
    const rows = () => [...host.querySelectorAll('[data-kept-object]')];
    assert.equal(rows().length, 1); assert.equal(rows()[0]!.querySelector('[data-kept-object-name]')!.textContent, 'guitar capo');
    assert.match(rows()[0]!.querySelector('img')!.getAttribute('src')!, /^data:image\/png;base64,/); assert.match(rows()[0]!.textContent!, /Kept \d+ \w+ \d{4}/);
    // Put on the stage: a copy comes back with its name and notes; the enlarged one moves to the shelf.
    await D.click(rows()[0]!.querySelector('[data-kept-put-back]')!);
    assert.equal(host.querySelector('[data-kept-line]')!.textContent, '“guitar capo” is on the stage.');
    assert.equal(host.querySelectorAll('[data-replica-docked]').length, 1); assert.equal(host.querySelector('[data-replica] img')!.getAttribute('alt'), 'guitar capo');
    await D.click('[data-replica-enlarge]');
    assert.match(panel().querySelector('[data-replica-notes]')!.textContent!, /clamps across the strings/, 'it comes back with the notes it was kept with');
    assert.equal(panel().querySelector('[data-kept-state]')!.textContent, 'Kept', 'and knows it is kept');
    await D.click('[data-replica-shrink]');
    // Fill the shelf: the next one is refused in one line.
    for (let i = 0; i < 3; i++) await D.click(rows()[0]!.querySelector('[data-kept-put-back]')!);
    assert.equal(host.querySelectorAll('[data-replica-docked]').length, 3);
    assert.equal(host.querySelector('[data-kept-line]')!.textContent, SHELF_FULL_LINE);
    // Delete: the store removes the files and the drawer says so.
    const before = D.folders().length; assert.equal(before, 1);
    await D.click(rows()[0]!.querySelector('[data-kept-delete]')!);
    assert.equal(host.querySelector('[data-kept-line]')!.textContent, 'Deleted “guitar capo” and its pictures.');
    assert.equal(D.folders().length, 0); assert.ok(!existsSync(join(D.dir, kept!.id)), 'its folder is gone from the Mac');
    assert.ok(host.querySelector('[data-kept-empty]'));
    // Clear all, behind a confirm built from the blocks.
    const blob = (b: Buffer) => new Blob([new Uint8Array(b)], { type: 'image/png' });
    await keepObject({ name: 'Tortoise pick', front: blob(D.lifts.pngs[0]!) }); await keepObject({ name: 'Brass slide', front: blob(D.lifts.pngs[0]!) });
    await D.click('[data-kept-drawer] .ui-disclosure-button'); await D.click('[data-kept-drawer] .ui-disclosure-button'); await D.settle(60);
    assert.deepEqual(rows().map(r => r.querySelector('[data-kept-object-name]')!.textContent), ['Brass slide', 'Tortoise pick'], 'newest first');
    await D.click('[data-kept-clear]');
    const confirm = host.querySelector('[data-kept-clear-confirm]')!;
    assert.ok(confirm.classList.contains('ui-surface')); assert.equal(confirm.getAttribute('role'), 'alertdialog'); assert.match(confirm.textContent!, /Delete all 2 kept objects\?.*can’t be undone/);
    await D.click('[data-kept-clear-no]');
    assert.equal(host.querySelector('[data-kept-clear-confirm]'), null); assert.equal(D.folders().length, 2, 'Cancel deletes nothing');
    await D.click('[data-kept-clear]'); await D.click('[data-kept-clear-yes]');
    assert.equal(host.querySelector('[data-kept-line]')!.textContent, 'Deleted 2 kept objects and their pictures.');
    assert.equal(D.folders().length, 0); assert.ok(host.querySelector('[data-kept-empty]'));
  } finally { await D.close(); }
});

await provesAsync({ ...C, id: 'v6873.kept_objects.spoken_turns_on_the_stage', sourceRef: 'withObjects (host.ts local chains) → the Desk Lab’s handler while running (KeptObjectsDrawer) → objectIntentOf → objectDesk → keptObjects.ts → objects.mjs' }, async () => {
  const D = await mount();
  try {
    const { host } = D;
    assert.equal(await D.say('keep this object'), 'brain', 'before a run, object words go on to the conversation');
    await D.start();
    // TAI can't look: the enlarged copy has no name, so it is kept under a plain default the owner can change.
    D.taiState.available = false;
    await D.lift();
    assert.equal(await D.say('keep'), 'brain', 'a bare “keep” means the object only while a copy is enlarged');
    await D.click('[data-replica-enlarge]');
    const reply = await D.say('save');
    // v6.8.8.8 s7 Gate S (rule 19): the default name says its day the one way she says a date (dateWords.ts).
    assert.match(reply, /^Kept, as “Object kept [A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}(?:, \d{4})?”\. You can change the name/);
    assert.equal(D.folders().length, 1); assert.match((D.store.list()[0] as { name: string }).name, /^Object kept [A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}(?:, \d{4})?$/);
    const field = host.querySelector('[data-replica-controls] [data-kept-name]')!;
    await act(async () => { reactProps(field).onChange!({ target: { value: 'Brass capo' } }); }); await D.settle();
    await D.click('[data-kept-rename]');
    assert.equal((D.store.list()[0] as { name: string }).name, 'Brass capo', 'the owner’s name replaces the default');
    assert.equal(await D.say('keep this object'), '“Brass capo” is already kept.');
    // "Remember…" is never an object action.
    assert.equal(await D.say('remember to keep this object'), 'brain'); assert.equal(D.folders().length, 1);
    // Keep by the name TAI gave it.
    await D.click('[data-replica-shrink]'); await D.click('[data-replica-dock]'); D.taiState.available = true;
    await D.lift(); await D.click('[data-replica-enlarge]'); await D.ask(); await D.letTaiAnswer(); await D.click('[data-replica-shrink]');
    assert.equal(await D.say('keep the guitar capo'), 'Kept “guitar capo”.');
    assert.deepEqual((D.store.list() as Array<{ name: string }>).map(o => o.name).sort(), ['Brass capo', 'guitar capo']);
    // Recall: only when a kept object matches; otherwise the turn goes on (Show Me keeps "show me my calendar").
    assert.equal(await D.say('show me my calendar'), 'brain');
    assert.equal(await D.say('show me my brass capo'), 'Here’s your Brass capo. It’s on the stage.');
    assert.equal(host.querySelector('[data-replica] img')!.getAttribute('alt'), 'Brass capo');
    assert.equal(await D.say('show me my brass capo'), 'Your Brass capo is already on the stage.');
    assert.equal(await D.say('show me the harmonica I kept'), 'I don’t have a kept object that matches “harmonica”.');
    // Forget: the kept object the copy came from is deleted, files and all.
    const id = (D.store.list() as Array<{ id: string; name: string }>).find(o => o.name === 'Brass capo')!.id;
    assert.equal(await D.say('forget this object'), 'Deleted “Brass capo” and its pictures. The copy is gone from the stage.');
    assert.ok(!existsSync(join(D.dir, id))); assert.deepEqual((D.store.list() as Array<{ name: string }>).map(o => o.name), ['guitar capo']);
    // A copy that was never kept is only let go.
    assert.equal(host.querySelector('[data-replica]'), null);
    await D.lift();
    assert.equal(await D.say('delete this object'), 'That copy isn’t kept, so I let it go. Nothing was deleted.');
    assert.equal(D.folders().length, 1);
    assert.ok(!D.brain.some(t => /forget|delete|keep the|show me my brass|harmonica|^save$/.test(t)), 'object turns never reached the brain');
    // Stop: object words go on to the conversation again.
    await D.click('[data-desk-stop]');
    assert.equal(await D.say('forget this object'), 'brain'); assert.equal(D.folders().length, 1);
  } finally { await D.close(); }
});

finishEvidenceSuite('v6.8.7.3 D8 — keeping objects in the Desk Lab: the Keep button, the drawer, and the spoken turns');
