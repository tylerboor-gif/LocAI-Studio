// v6.9 session 2, Gate A: Redo brings clips and source pictures back to his iPhone, `make` starts from them, and `gallery.add` files a picture of his own, end to end over TIA Link.
// Real here: tia-link.mjs createTiaLink (with link-look.mjs) and remote-tai.mjs createRemoteTai on real 127.0.0.1 sockets; the phone's own pocket/{deviceKey,pairing,link,state}.ts and
// camera.ts withoutNotes; LocAI's window end link/desktopLink.ts; the desk link/{worlds,worldsDesk,worldsMake,worldsGallery,composerMath}.ts; useStorage's useHistory filing into idb;
// galleryLock. Stand-ins: the provider (global `fetch` answers xAI's two image routes), the launcher's PIN route, the window's session, a page's Image and FileReader, a canvas that
// gives one small made-up JPEG (Node has none: so a small copy differs from its original), and IndexedDB (fake-indexeddb). Made-up keys, words and pictures. No network, no model. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { createServer, request } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createTiaLink } from '../../scripts/remote/tia-link.mjs';
import { createRemoteTai } from '../../scripts/remote/remote-tai.mjs';
import { createLookSlots } from '../../scripts/remote/link-look.mjs';
import { LINK } from '../../scripts/remote/tia-link-protocol.mjs';
import { ingressDecision } from '../../scripts/launcher-boundary.mjs';
import { guardRequest } from '../../scripts/locai-local-services.mjs';
import { zeroEgressReader } from '../../scripts/zero-egress.mjs';
import { askHttp, OWNER, phoneHeaders, openLine } from '../support/linkClient.mjs';
import { picture } from '../support/pocket-app/window.mjs';
import { beginPairing, finishPairing } from '../../src/pocket/pairing';
import type { PocketDevice } from '../../src/pocket/deviceKey';
import { createPocketLink, type PocketLink } from '../../src/pocket/link';
import { withoutNotes } from '../../src/pocket/camera';
import { startDesktopLink, desktopLink, type DesktopLinkDeps } from '../../src/utils/tai/link/desktopLink';
import { setWorldsDesk } from '../../src/utils/tai/link/worlds';
import { createWorldsDesk, type DeskDeps } from '../../src/utils/tai/link/worldsDesk';
import { redoOf } from '../../src/utils/tai/link/worldsGallery';
import { composerPayload } from '../../src/utils/tai/link/composerContract';
import { useHistory } from '../../src/hooks/useStorage';
import { idbClear, idbGet, idbGetAll, idbPut } from '../../src/utils/idb';
import { dayKey } from '../../src/utils/galleryIndex';
import { derivePinHash, galleryLockState, loadGalleryLock, resetGalleryLockForTests } from '../../src/utils/galleryLock';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const proof = (name: string, sourceRef: string, check: () => Promise<void>) => provesAsync({ claim: undefined as never, evidence: ['production-behavior', 'production-callsite'], id: `v69.s2.gen.${name}`, sourceRef }, check);
const until = async (f: () => unknown, what: string, ms = 8000) => { const end = Date.now() + ms; for (;;) { if (await f()) return; if (Date.now() > end) throw new Error(`never: ${what}`); await new Promise(r => setTimeout(r, 3)); } };
const hashOf = (b: Uint8Array | Buffer) => createHash('sha256').update(b).digest('hex');
const bytesOf = (dataUri: string) => Buffer.from(dataUri.split(',')[1]!, 'base64');

/* ── what a page has and Node has not ── */
const g = globalThis as any;
g.IS_REACT_ACT_ENVIRONMENT = false;
g.Image = class { onload: any = null; onerror: any = null; width = 0; height = 0; naturalWidth = 0; naturalHeight = 0;
  set src(u: string) { const b = bytesOf(u), png = b.length > 24 && b[0] === 0x89; this.width = this.naturalWidth = png ? b.readUInt32BE(16) : 1; this.height = this.naturalHeight = png ? b.readUInt32BE(20) : 1; const come = () => this.onload?.(); if (slow && u.startsWith('data:image/gif')) { slow.waiting++; void slow.gate.then(come); } else queueMicrotask(come); } };
/** While set, a GIF takes as long to be read as the proof likes. */
let slow: { gate: Promise<void>; waiting: number } | null = null;
/** Every small copy the page draws. */
const SMALL = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64')}`;
const plainElement = document.createElement.bind(document);
document.createElement = ((tag: string, o?: any) => (tag === 'canvas' ? { width: 0, height: 0, getContext: () => ({ drawImage() {} }), toDataURL: () => SMALL } : plainElement(tag, o))) as typeof document.createElement;
g.FileReader = class { result: unknown = null; onload: any = null; onerror: any = null;
  readAsDataURL(b: Blob) { void b.arrayBuffer().then(a => { this.result = `data:${b.type || 'application/octet-stream'};base64,${Buffer.from(a).toString('base64')}`; this.onload?.({ target: this }); }, e => this.onerror?.(e)); } };

/* ── the provider, and the launcher's PIN route ── */
const MADE = picture(1.3, 64, 36), PIN = '2468';
const provider: Array<{ url: string; body: any }> = [];
const stray: string[] = [];
const nativeFetch = globalThis.fetch;
const salt = new Uint8Array(16).fill(7), pinRecord = { configured: true, salt: Buffer.from(salt).toString('base64'), hash: await derivePinHash(PIN, salt, 1000), iterations: 1000 };
let pinSet = false;
g.fetch = (async (input: any, init?: any) => {
  const url = String(input);
  if (url.startsWith('data:')) return nativeFetch(input, init);
  if (url === '/launcher/tai/preferences/gallery-pin') return new Response(JSON.stringify(pinSet ? pinRecord : { configured: false }));
  if (url === '/v1/images/generations' || url === '/v1/images/edits') {
    provider.push({ url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : null });
    return new Response(JSON.stringify({ data: [{ b64_json: MADE.split(',')[1], mime_type: 'image/png' }], usage: { cost_in_usd_ticks: 3e8 } }), { headers: { 'Content-Type': 'application/json' } });
  }
  stray.push(url); return new Response('{}', { status: 404 });
}) as typeof fetch;

/* ── what is in his Gallery before the phone looks ── */
await idbClear();
const now = composerPayload();
const makerOf = (model: RegExp) => now.generate.models.find(m => model.test(m.model))!;
const xaiImage = makerOf(/^grok-imagine-image$/), xaiVideo = makerOf(/^grok-imagine-video$/), veo = makerOf(/^veo-3\.1-lite/), cog = makerOf(/^cogvideox-3$/);
assert.equal(xaiImage.sources!.max, 3); assert.equal(xaiVideo.sources!.max, 1);
const DAY = 86_400_000, T0 = Date.now() - 5 * DAY;
let order = 0;
const rec = (id: string, more: Record<string, unknown>) => ({ id, prompt: `made-up words of ${id}`, timestamp: T0 - ++order * 1000, provider: 'xai', ...more });
const THUMB = picture(4, 40, 30);
/** The originals: large enough that any of them in an answer would show. Widths over heights: 1.333, 0.6, 1.778, 1.25, 1. */
const A = picture(0.3, 640, 480), B = picture(1.1, 300, 500), C = picture(2.2, 800, 450), D = picture(3.1, 500, 400), E = picture(5.2, 400, 400);
const ORIGINALS = [A, B, C, D, E];
const records = new Map<string, Record<string, unknown>>();
async function put(r: ReturnType<typeof rec>, kept: Record<string, string> = {}) {
  records.set(r.id, r);
  await idbPut(`meta:${r.id}`, JSON.stringify(r)); await idbPut(`thumb:${r.id}`, THUMB);
  for (const [k, v] of Object.entries(kept)) await idbPut(k, v);
}
const clip = (id: string, more: Record<string, unknown> = {}) => rec(id, { mode: 'text-to-video', model: xaiVideo.model, ...more });
const edit = (id: string, more: Record<string, unknown> = {}) => rec(id, { mode: 'image-to-image', model: xaiImage.model, inputCount: 1, ...more });
await put(clip('clip-grok', { duration: 9, resolution: '720p', aspectRatio: '9:16' }));
await put(clip('clip-veo', { provider: 'gemini', model: veo.model, duration: 6, resolution: '720p', aspectRatio: '16:9', negativePrompt: 'a made-up fog' }));
await put(clip('clip-gone', { mode: 'image-to-video', model: 'a-retired-made-up-video-model', aspectRatio: '16:9', inputCount: 1 }), { 'in:clip-gone': A });
for (const mode of ['video-edit', 'video-extend', 'video-capture', 'reference-to-video']) await put(clip(`mac-${mode}`, { mode, aspectRatio: '16:9', inputCount: 1 }), { [`in:mac-${mode}`]: A, [`prev-in:mac-${mode}`]: B });
await put(edit('one-in'), { 'in:one-in': A });
await put(edit('one-prev'), { 'prev-in:one-prev': B });
const multi = (id: string, n = 3) => edit(id, { mode: 'multi-image-edit', inputCount: n });
await put(multi('three'), { 'in:three:0': A, 'in:three:1': B, 'in:three:2': C, 'in:three:-1': D, 'in:three:1.5': D, 'in:three:99': D });
await put(multi('evicted'), { 'in:evicted:0': A, 'prev-in:evicted:1': D, 'in:evicted:2': C });
await put(multi('holed'), { 'in:holed:0': A, 'in:holed:2': C });
await put(multi('five', 5), { 'in:five:0': A, 'in:five:1': B, 'in:five:2': C, 'in:five:3': D, 'in:five:4': E });
await put(clip('i2v', { mode: 'image-to-video', duration: 9, resolution: '720p', aspectRatio: '9:16', inputCount: 1 }), { 'in:i2v': C });
await put(clip('i2v-two', { mode: 'image-to-video', duration: 9, resolution: '720p', inputCount: 2 }), { 'in:i2v-two:0': C, 'in:i2v-two:1': A });
await put(edit('own-bare', { provider: 'local', model: undefined, inputCount: 0, prompt: 'Added from your iPhone', resolution: '400x300' }));
await put(edit('own-noted', { provider: 'local', model: undefined, inputCount: 0, prompt: 'a made-up note', resolution: '300x500' }));
await put(rec('words-only', { mode: 'text-to-image', model: xaiImage.model }), { 'in:words-only': A });

await put(edit('gif-src'), { 'in:gif-src': 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' });

/* ── the Gallery's filing: the app's own hook ── */
const history = {} as { api: ReturnType<typeof useHistory> };
const Probe = () => { history.api = useHistory(); return null; };
const root = createRoot(document.createElement('div'));
await act(async () => root.render(React.createElement(Probe)));

/* ── the desk LocAI's page registers ── */
const NO_KEYS = { xai: 'made-up-key', openai: 'made-up-key', gemini: 'made-up-key', zai: '', alibaba: null as any };
let books = 0;
const deskDeps: DeskDeps = {
  keys: () => NO_KEYS, openaiKey: () => '', hasKeyFor: () => true, speak: async () => {},
  file: e => { history.api.addEntry(e); }, booked: () => { books++; }, asked: () => {},
};
let desk = createWorldsDesk(deskDeps);
setWorldsDesk(desk);
const freshDesk = (more: Partial<DeskDeps> = {}) => { desk.close(); desk = createWorldsDesk({ ...deskDeps, ...more }); setWorldsDesk(desk); };

/* ── Home: the real link and Remote access ── */
const START = Date.UTC(2031, 0, 5, 12), PAGE = 'http://localhost:5173';
const closers: Array<() => Promise<void> | void> = [], dirs: string[] = [];
const freePort = () => new Promise<number>(r => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => r(port)); }); });
async function rig() {
  const dir = mkdtempSync(join(tmpdir(), 'pocket-gen-')); dirs.push(dir);
  const R: any = { dir, lines: [] as any[] };
  const clock = () => START, egress = zeroEgressReader(() => ({}));
  let localPort = 0;
  R.link = createTiaLink({ dir, version: '1.0.0', now: clock, egress, times: { pingEvery: 60_000, egressLook: 15, tabAck: 1500, settle: 5, lastWords: 100, windowBack: 5000 } as any,
    guard: (req: any) => { const gate = ingressDecision(req, { port: localPort }); return gate.ok ? guardRequest(req) : gate; }, setZeroEgress: async () => {} } as any);
  R.port = await freePort();
  R.remote = createRemoteTai({ dir, port: R.port, link: R.link, egress, now: clock } as any);
  const sockets = new Set<any>();
  const server = createServer((req, res) => { const json = (c: number, b: unknown) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!R.link.handleLocal(new URL(req.url!, 'http://127.0.0.1'), req, json)) json(404, {}); });
  server.on('upgrade', (req, socket, head) => R.link.handleLocalUpgrade(req, socket, head));
  server.on('connection', s => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); localPort = R.localPort = (server.address() as { port: number }).port;
  R.mac = async (path: string, body?: unknown) => { let out: any; await R.remote.handleLocal(new URL(`http://127.0.0.1/tai/remote/${path}`), { method: body === undefined ? 'GET' : 'POST' }, (code: number, b: unknown) => { out = { code, body: b }; }, async () => ({ body })); return out; };
  R.ticket = () => new Promise<string>((ok, no) => { const r = request({ host: '127.0.0.1', port: R.localPort, path: '/tai/link/ticket', method: 'POST', headers: { Origin: PAGE, 'x-locai-client': 'locai-app' } }, res => { let b = ''; res.on('data', c => { b += c; }); res.on('end', () => ok(JSON.parse(b).ticket)); }); r.on('error', no); r.end(); });
  closers.push(async () => { for (const l of R.lines) l.cut(); R.link.shutdown(); await R.remote.shutdown(); for (const s of sockets) s.destroy(); await new Promise<void>(r => server.close(() => r())); });
  assert.equal((await R.mac('settings', { ownerLogin: OWNER, enabled: true })).code, 200);
  return R;
}
const door = (R: any, path: string, { method = 'GET', body, headers = {} }: { method?: string; body?: Buffer | string; headers?: Record<string, string | null> } = {}): Promise<{ status: number; bytes: Buffer; json: any }> =>
  askHttp(R.port, path, { method, body, headers: phoneHeaders({ ...(body === undefined ? {} : { 'Content-Length': String(Buffer.byteLength(body)) }), ...headers } as any) }).then((r: any) => ({ status: r.status, bytes: r.buf, json: r.json }));

/* ── the phone: its fetch and its socket ── */
const fetchFor = (R: any): typeof fetch => ((input: any, init: any = {}) => (async () => {
  const body = init.body === undefined ? undefined : typeof init.body === 'string' ? init.body : Buffer.from(await (init.body as Blob).arrayBuffer());
  const r = await door(R, String(input), { method: init.method ?? 'GET', body, headers: { ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...(init.headers ?? {}) } });
  return new Response(new Uint8Array(r.bytes), { status: r.status });
})()) as typeof fetch;
function socketFor(R: any) {
  return class {
    readyState = 0; onopen: any = null; onmessage: any = null; onclose: any = null; onerror: any = null; private line: any = null; private gone = false;
    constructor(_url: string, protocols: string[]) {
      void openLine({ port: R.port, protocols, headers: phoneHeaders() }).then((line: any) => {
        if (line.status !== 101 || this.gone) { line.cut?.(); this.readyState = 3; this.onclose?.({ code: 1006, reason: '' }); return; }
        this.line = line; R.lines.push(line);
        const push = line.got.push.bind(line.got);
        line.got.push = (m: any) => { const n = push(m); this.onmessage?.({ data: JSON.stringify(m) }); return n; };
        void line.closed.then(({ code, reason }: any) => { this.readyState = 3; this.onclose?.({ code, reason }); });
        this.readyState = 1; this.onopen?.({});
      }, () => { this.readyState = 3; this.onclose?.({ code: 1006, reason: '' }); });
    }
    send(s: string) { this.line.raw(s); }
    close(code = 1000) { this.gone = true; this.readyState = 3; if (this.line) void this.line.close(code); }
  };
}
async function connected(R: any, name = 'iPhone') {
  const f = fetchFor(R), code = (await R.mac('pair/start', {})).body.code;
  const pending = await beginPairing(code, name, f);
  assert.equal((await R.mac('pair/confirm', { id: pending.id, match: true })).code, 200);
  const device: PocketDevice = await finishPairing(pending, { f, every: 5 });
  const link: PocketLink = createPocketLink({ device, version: '1.0.0', host: 'mac.tailnet-1234.ts.net', secure: false, f, client: { WebSocketImpl: socketFor(R) as any, times: { backFirst: 20, backMost: 80 } } });
  closers.unshift(() => link.stop());
  link.start();
  await until(() => link.view().line.state === 'ready' && link.view().spend && link.view().composer, `the phone on the line (${link.view().line.why} ${link.view().door})`);
  return link;
}

/* ── LocAI's own window: desktopLink, its session a stand-in ── */
let endWindow: (() => void) | null = null;
async function openWindow(R: any) {
  const deps: DesktopLinkDeps = {
    session: () => ({ sessionId: 'window-session', state: 'idle', mode: 'qwen-apple', activeResponseId: null, turns: [] }) as unknown as TaiSessionV1,
    subscribe: () => () => {}, mode: () => 'qwen-apple', stop: async () => {},
    submit: async () => ({ accepted: false as const, reason: 'not here' }) as never,
    fetchImpl: (async (input: any, init?: any) => { const path = String(input); if (!path.startsWith('/launcher/tai/remote/')) return new Response('{}', { status: 404 }); const out = await R.mac(path.slice('/launcher/tai/remote/'.length), init?.body ? JSON.parse(init.body) : undefined); return new Response(JSON.stringify(out?.body ?? {}), { status: out?.code ?? 404 }); }) as typeof fetch,
    idleRetryMs: 200,
  };
  const Native = globalThis.WebSocket as any;
  function PageSocket(url: string, protocols: string[]) { return new Native(url, { protocols, headers: { Origin: PAGE } }); }
  endWindow = startDesktopLink(deps, { WebSocketImpl: PageSocket as never, times: { backFirst: 20, backMost: 80 }, where: async () => ({ url: `ws://127.0.0.1:${R.localPort}${LINK.path.local}`, protocols: [LINK.subprotocol, `${LINK.ticketPrefix}${await R.ticket()}`] }) });
  await until(() => desktopLink().status.state === 'ready' && R.link.view().composer && R.link.view().windows === 1, `the window on the line (${desktopLink().status.why})`);
}

const H = await rig();
await openWindow(H);
const phone = await connected(H);
const contract = () => phone.view().composer!.contract;
const redo = (id: string) => phone.send('gallery.redo', { id });
let intents = 0;
const newId = () => `gen-intent-${String(++intents).padStart(6, '0')}`;
const done = async (id: string) => { await until(() => phone.view().works[id]?.done, `the end of ${id}`); return phone.view().works[id]!; };
const nearRatio = (a: unknown, b: number, what: string) => assert.ok(typeof a === 'number' && Math.abs(a - b) < 0.02, `${what}: ${a} is not ${b}`);
/** No original, and no part of one, is in an answer. */
const noOriginals = (answer: unknown, what: string) => {
  const text = JSON.stringify(answer);
  for (const o of ORIGINALS) assert.ok(!text.includes(o.split(',')[1]!.slice(200, 264)), `${what}: an original’s bytes are in the answer`);
  assert.ok(text.length < 3000 && text.length < Math.min(...ORIGINALS.map(o => o.length)), `${what}: ${text.length} characters`);
};
/** The sources of an answer: which picture each names, and how wide over high; each with a small copy. */
const sourcesAre = (a: any, id: string, want: Array<[number, number]>) => {
  const s = a.result.sources as any[];
  assert.deepEqual(s.map(x => x.gallerySource), want.map(([index]) => ({ id, index })), id);
  want.forEach(([, ratio], i) => { nearRatio(s[i].ratio, ratio, `${id} ${i}`); assert.equal(s[i].thumb, SMALL, `${id}: the small copy`); assert.equal(s[i].dataUri, undefined); });
  noOriginals(a, id);
};

/* ── 1. a clip comes back ── */
await proof('a_clip_comes_back_with_its_maker_and_values', 'worldsGallery.ts redo/redoOf/recipeOf; composerMath.ts fitValues', async () => {
  const a: any = await redo('clip-grok');
  assert.equal(a.ok, true, JSON.stringify(a));
  assert.deepEqual([a.result.provider, a.result.model, a.result.label, a.result.prompt], ['xai', 'grok-imagine-video', xaiVideo.label, 'made-up words of clip-grok']);
  assert.deepEqual(a.result.values, { shape: '9:16', duration: 9, resolution: '720p' });
  assert.equal(a.result.sources, undefined, 'made from words only');
  const v: any = await redo('clip-veo');
  assert.equal(v.ok, true, JSON.stringify(v));
  assert.deepEqual([v.result.provider, v.result.model, v.result.prompt], ['gemini', veo.model, 'made-up words of clip-veo']);
  assert.deepEqual(v.result.values, { shape: '16:9', duration: 6, resolution: '720p', negative: 'a made-up fog' });
});

await proof('a_desktop_veo_and_a_cogvideo_record_are_read_by_their_own_names', 'worldsGallery.ts recipeOf (settings Aspect, providerRecipe)', async () => {
  const desktop: any = redoOf({ id: 'd', mode: 'text-to-video', provider: 'gemini', model: veo.model, prompt: 'made-up', timestamp: T0, duration: 8, resolution: '720p', settings: 'Veo: 8s · 720p · Aspect: 9:16 · audio' } as never, now.generate.models);
  assert.equal(desktop.ok, true, JSON.stringify(desktop)); assert.equal(desktop.result.values.shape, '9:16'); assert.equal(desktop.result.values.duration, 8);
  const c: any = redoOf({ id: 'c', mode: 'text-to-video', provider: 'zai', model: cog.model, prompt: 'made-up', timestamp: T0, duration: 10, providerRecipe: { kind: 'cogvideo', size: '1080x1920', fps: 60, audio: true, quality: 'quality' } } as never, now.generate.models);
  assert.equal(c.ok, true, JSON.stringify(c));
  assert.deepEqual(c.result.values, { shape: '1080x1920', duration: 10, mode: 'quality', fps: 60, audio: true });
});

/* ── 2, 3. what cannot be made from here ── */
await proof('a_clip_whose_model_is_gone_keeps_its_words_and_pictures', 'worldsGallery.ts redoOf retired', async () => {
  const a: any = await redo('clip-gone');
  assert.equal(a.ok, false); assert.equal(a.code, 'retired', JSON.stringify(a));
  assert.equal(a.result.prompt, 'made-up words of clip-gone'); assert.equal(a.result.video, true);
  sourcesAre(a, 'clip-gone', [[0, 4 / 3]]);
});

await proof('clips_only_the_mac_can_make_say_so_and_bring_no_pictures', 'worldsGallery.ts ON_THE_MAC', async () => {
  for (const mode of ['video-edit', 'video-extend', 'video-capture', 'reference-to-video']) {
    const a: any = await redo(`mac-${mode}`);
    assert.equal(a.ok, false); assert.equal(a.code, 'retired', `${mode}: ${JSON.stringify(a)}`);
    assert.match(a.reason, /LocAI does on your Mac/, mode);
    assert.deepEqual(a.result, { prompt: `made-up words of mac-${mode}`, ratio: 1.778, video: true }, mode);
  }
});

/* ── 4. source pictures ── */
await proof('source_pictures_are_named_from_the_original_or_its_smaller_copy', 'worldsGallery.ts inputOf/sourcesOf; useStorage in:/prev-in:', async () => {
  const one: any = await redo('one-in'); assert.equal(one.ok, true, JSON.stringify(one)); sourcesAre(one, 'one-in', [[0, 4 / 3]]); assert.equal(one.result.note, undefined);
  const prev: any = await redo('one-prev'); assert.equal(prev.ok, true, JSON.stringify(prev)); sourcesAre(prev, 'one-prev', [[0, 0.6]]); assert.equal(prev.result.note, undefined);
  const three: any = await redo('three'); assert.equal(three.ok, true, JSON.stringify(three)); sourcesAre(three, 'three', [[0, 4 / 3], [1, 0.6], [2, 16 / 9]]); assert.equal(three.result.note, undefined);
  const evicted: any = await redo('evicted'); assert.equal(evicted.ok, true, JSON.stringify(evicted)); sourcesAre(evicted, 'evicted', [[0, 4 / 3], [1, 1.25], [2, 16 / 9]]); assert.equal(evicted.result.note, undefined);
  const holed: any = await redo('holed'); assert.equal(holed.ok, true, JSON.stringify(holed)); sourcesAre(holed, 'holed', [[0, 4 / 3], [2, 16 / 9]]); assert.equal(holed.result.note, 'One of its pictures is not kept any more.');
  const words: any = await redo('words-only'); assert.equal(words.ok, true); assert.equal(words.result.sources, undefined, 'a thing made from words has no source');
});

await proof('a_clip_from_a_picture_is_fitted_with_that_picture', 'composerMath.ts fitValues only:without-source', async () => {
  const a: any = await redo('i2v');
  assert.equal(a.ok, true, JSON.stringify(a)); assert.equal(a.result.model, 'grok-imagine-video');
  assert.deepEqual(a.result.values, { duration: 9, resolution: '720p' }, 'no shape once there is a picture');
  sourcesAre(a, 'i2v', [[0, 16 / 9]]);
});

/* ── 5, 6. ── */
await proof('more_pictures_than_the_maker_takes_are_left_out_and_said', 'worldsGallery.ts redoOf left', async () => {
  const a: any = await redo('five');
  assert.equal(a.ok, true, JSON.stringify(a)); sourcesAre(a, 'five', [[0, 4 / 3], [1, 0.6], [2, 16 / 9]]);
  assert.equal(a.result.note, `2 of its pictures were left out: ${xaiImage.label} takes at most 3.`);
  const v: any = await redo('i2v-two');
  assert.equal(v.ok, true, JSON.stringify(v)); sourcesAre(v, 'i2v-two', [[0, 16 / 9]]);
  assert.equal(v.result.note, `One of its pictures was left out: ${xaiVideo.label} takes at most 1.`);
});

await proof('his_own_picture_is_retired_with_itself_as_the_source', 'worldsGallery.ts isOwn', async () => {
  for (const [id, prompt, ratio] of [['own-bare', '', 1.333], ['own-noted', 'a made-up note', 0.6]] as const) {
    const a: any = await redo(id);
    assert.equal(a.ok, false); assert.equal(a.code, 'retired', JSON.stringify(a));
    assert.deepEqual(a.result, { prompt, ratio, sources: [{ gallery: id, thumb: THUMB, ratio }] });
  }
});

/* ── 7. make from them ── */
const ref = (id: unknown, index: unknown) => ({ gallerySource: { id, index } });
const makeBody = (sources: unknown[]) => ({ contract: contract(), request: { provider: 'xai', model: xaiImage.model, prompt: 'a made-up change', values: {} as never, sources: sources as never } });
/** The pictures in what was sent to the provider, in their order. */
const sentPictures = (body: unknown) => [...JSON.stringify(body).matchAll(/data:image\/[a-z]+;base64,([A-Za-z0-9+/=]+)/g)].map(m => hashOf(Buffer.from(m[1]!, 'base64')));
const spent = async () => ((await phone.send('spend', {})).result as { spentUsd: number; heldUsd: number });

await proof('make_sends_the_originals_from_the_mac_in_order', 'worldsDesk.ts make sources; worldsGallery.ts source', async () => {
  for (const [sources, want] of [[[ref('one-in', 0)], [A]], [[ref('three', 2), ref('three', 1)], [C, B]]] as const) {
    const calls = provider.length, id = newId(), a = await phone.send('make', makeBody([...sources]), id);
    assert.equal(a.ok, true, JSON.stringify(a));
    const w = await done(id); assert.equal(w.ok, true, w.line);
    assert.equal(provider.length, calls + 1); assert.equal(provider.at(-1)!.url, '/v1/images/edits');
    assert.deepEqual(sentPictures(provider.at(-1)!.body), want.map(u => hashOf(bytesOf(u))));
  }
});

await proof('a_source_that_is_not_kept_or_is_made_up_sends_nothing', 'worldsGallery.ts source index checks', async () => {
  const calls = provider.length, before = await spent();
  const bad: Array<[unknown, unknown]> = [['holed', 1], ['three', -1], ['three', 1.5], ['three', 99], ['three', '0'], ['clip-grok', 0], ['no-such-record', 0], [undefined, 0]];
  for (const [id, index] of bad) {
    const a = await phone.send('make', makeBody([ref(id, index)]), newId());
    assert.equal(a.ok, false, `${id} ${index}`); assert.equal(a.code, 'not-found', `${id} ${String(index)}: ${JSON.stringify(a)}`);
  }
  const second = await phone.send('make', makeBody([ref('holed', 0), ref('holed', 1)]), newId());
  assert.equal(second.code, 'not-found', 'one good and one gone');
  assert.equal(provider.length, calls); assert.deepEqual(await spent(), before);
});

const lockUp = async () => { pinSet = true; resetGalleryLockForTests(); await loadGalleryLock(); assert.equal(galleryLockState().locked, true); freshDesk(); };
const unlockAll = () => { pinSet = false; resetGalleryLockForTests(); freshDesk(); };

await proof('a_locked_gallery_gives_no_source', 'worldsGallery.ts source locked', async () => {
  await lockUp();
  try {
    const calls = provider.length, a = await phone.send('make', makeBody([ref('one-in', 0)]), newId());
    assert.equal(a.ok, false); assert.equal(a.code, 'locked', JSON.stringify(a)); assert.equal(provider.length, calls);
  } finally { unlockAll(); }
});

await proof('stop_while_the_source_pictures_are_read_makes_and_books_nothing', 'worldsDesk.ts make running/stop before runMake', async () => {
  let open!: () => void; slow = { gate: new Promise<void>(r => { open = r; }), waiting: 0 };
  try {
    const calls = provider.length, booked = books, before = await spent(), id = newId();
    const asking = phone.send('make', makeBody([ref('gif-src', 0)]), id);
    await until(() => slow!.waiting, 'the source to be read');
    const s = await phone.send('stop', { make: id });
    assert.equal(s.ok, true, JSON.stringify(s));
    open(); const a = await asking;
    assert.equal(a.ok, false, JSON.stringify(a)); assert.equal(a.code, 'refused'); assert.equal(a.reason, 'Stopped. Nothing was sent.');
    assert.deepEqual([provider.length, books], [calls, booked]); assert.deepEqual(await spent(), before);
  } finally { open(); slow = null; }
  const calls = provider.length, id = newId();
  assert.equal((await phone.send('make', makeBody([ref('gif-src', 0)]), id)).ok, true); assert.equal((await done(id)).ok, true); assert.equal(provider.length, calls + 1, 'unstopped, it is made');
});

/* ── gallery.add ── */
const records_ = async () => (await idbGetAll('meta:')).length;
interface Pic { uri: string; bytes: Buffer; ready: { blob: Blob; sha256: string; width: number; height: number } }
const picOf = (uri: string, width: number, height: number, type = 'image/png'): Pic => { const bytes = bytesOf(uri); return { uri, bytes, ready: { blob: new Blob([new Uint8Array(bytes)], { type }), sha256: hashOf(bytes), width, height } }; };
const HIS = picOf(picture(0.7, 400, 300), 400, 300), HIS2 = picOf(picture(2.7, 300, 500), 300, 500);
const give = async (p: Pic, to: 'composer' | 'gallery' = 'gallery', from = phone) => { const r = await from.give(p.ready, to); assert.equal(r.ok, true, JSON.stringify(r)); return (r as { picture: string }).picture; };
const add = (picture: string, prompt?: string, from = phone) => from.send('gallery.add', { picture, ...(prompt === undefined ? {} : { prompt }) });

await proof('a_picture_of_his_lands_in_the_gallery_and_is_first_today', 'pocket/link.ts give; tia-link.mjs lookAt/addPicture; worldsGallery.ts add; useStorage addEntry', async () => {
  const before = await records_(), picture = await give(HIS);
  assert.equal(await records_(), before, 'sending it files nothing');
  const a: any = await add(picture, '  a made-up kettle of mine  ');
  assert.equal(a.ok, true, JSON.stringify(a));
  assert.deepEqual(Object.keys(a.result).sort(), ['day', 'id', 'ratio']); assert.equal(a.result.ratio, 1.333);
  const meta = JSON.parse(String(await idbGet(`meta:${a.result.id}`)));
  assert.deepEqual([meta.provider, meta.mode, meta.prompt, meta.estimatedCost, meta.originSurface, meta.resolution, meta.model], ['local', 'image-to-image', 'a made-up kettle of mine', 0, 'iphone', '400x300', undefined]);
  assert.equal(await idbGet(`out:${a.result.id}`), HIS.uri, 'byte for byte what was sent');
  assert.equal(a.result.day, dayKey(meta.timestamp)); assert.ok(Math.abs(Date.now() - meta.timestamp) < 60_000, 'filed now');
  assert.equal(await records_(), before + 1);
  const days: any = await phone.send('gallery.days', {});
  assert.equal(days.result.days[0].day, a.result.day); assert.equal(days.result.days[0].items[0][0], a.result.id);
});

await proof('without_a_note_it_is_added_from_your_iphone', 'worldsGallery.ts UNNAMED', async () => {
  const a: any = await add(await give(HIS2));
  assert.equal(a.ok, true, JSON.stringify(a)); assert.equal(a.result.ratio, 0.6);
  assert.equal(JSON.parse(String(await idbGet(`meta:${a.result.id}`))).prompt, 'Added from your iPhone');
});

/* ── 10. the lane's checks ── */
const announce = async (bytes: Buffer, type: string, more: Record<string, unknown> = {}) => phone.send('look', { source: 'phone', for: 'gallery', sha256: hashOf(bytes), bytes: bytes.length, type, width: 4, height: 3, ...more } as never);
const post = (url: string, body: Buffer, type: string) => door(H, url, { method: 'POST', body, headers: { 'Content-Type': type } });
const chunk = (t: string, d: Buffer) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)) >>> 0, 8 + d.length); return b; };
/** A PNG's signature, and its chunks as they stand. */
const chunksOf = (png: Buffer) => { const list: Buffer[] = []; for (let i = 8; i + 12 <= png.length;) { const n = png.readUInt32BE(i); list.push(png.subarray(i, i + 12 + n)); i += 12 + n; } return { sig: png.subarray(0, 8), list }; };
const refusedAndGone = async (body: Buffer, type: string, status: number, what: string, sentAs = body) => {
  const before = await records_(), a: any = await announce(body, type);
  assert.equal(a.ok, true, `${what}: ${JSON.stringify(a)}`);
  const r = await post(a.result.url, sentAs, type);
  assert.equal(r.status, status, `${what}: ${JSON.stringify(r.json)}`);
  const b = await add(a.result.id); assert.equal(b.ok, false, what); assert.equal(b.code, 'gone', `${what}: ${JSON.stringify(b)}`);
  assert.equal(await records_(), before, `${what}: nothing filed`);
  return r;
};

await proof('another_picture_than_was_announced_is_refused', 'link-look.mjs receive sha256', async () => {
  const other = Buffer.from(HIS.bytes); other[other.length - 20] ^= 1;
  await refusedAndGone(HIS.bytes, 'image/png', 422, 'one byte changed', other);
});

await proof('a_picture_that_still_carries_notes_is_refused_wherever_they_stand', 'link-look.mjs carriesExif', async () => {
  const { sig, list } = chunksOf(HIS.bytes), [ihdr, idat, iend] = list as [Buffer, Buffer, Buffer];
  for (const kind of ['eXIf', 'tEXt']) for (const where of ['before', 'after']) {
    const note = chunk(kind, Buffer.from('made-up\0place')), body = Buffer.concat(where === 'before' ? [sig, ihdr, note, idat, iend] : [sig, ihdr, idat, note, iend]);
    const r = await refusedAndGone(body, 'image/png', 422, `${kind} ${where} IDAT`);
    assert.match(r.json.error, /where it was taken/);
  }
  const seg = (m: number, text: string) => Buffer.concat([Buffer.from([0xff, m, 0, text.length + 2]), Buffer.from(text)]);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, 'JFIF'), seg(0xe1, 'Exif\0\0made-up'), seg(0xda, 'sh'), Buffer.from('made-up-scan'), Buffer.from([0xff, 0xd9])]);
  const r = await refusedAndGone(jpeg, 'image/jpeg', 422, 'a JPEG with EXIF'); assert.match(r.json.error, /where it was taken/);
});

await proof('over_six_megabytes_is_refused', 'link-look.mjs LOOK_MAX_BYTES; remote-tai.mjs takePicture', async () => {
  const before = await records_(), big = 6 * 1024 * 1024 + 1;
  const a = await announce(HIS.bytes, 'image/png', { bytes: big }); assert.equal(a.ok, false, 'not even announced');
  const b: any = await announce(HIS.bytes, 'image/png'); assert.equal(b.ok, true);
  const body = Buffer.alloc(big); HIS.bytes.copy(body);
  assert.equal((await post(b.result.url, body, 'image/png')).status, 413);
  assert.equal(await records_(), before);
});

await proof('a_picture_goes_only_where_it_was_given_for_once_and_by_its_phone', 'link-look.mjs take(id, device, to)', async () => {
  const other = await connected(H, 'Other iPhone'), before = await records_(), calls = provider.length;
  const forComposer = await give(HIS, 'composer');
  const a = await add(forComposer); assert.equal(a.code, 'gone', `a composer’s picture into the Gallery: ${JSON.stringify(a)}`);
  const forGallery = await give(HIS);
  const m = await phone.send('make', makeBody([{ picture: forGallery }]), newId()); assert.equal(m.code, 'gone', `a Gallery picture into a make: ${JSON.stringify(m)}`);
  assert.equal(provider.length, calls); assert.equal(await records_(), before);
  const theirs = await add(forGallery, undefined, other); assert.equal(theirs.code, 'gone', `another phone: ${JSON.stringify(theirs)}`);
  assert.equal(await records_(), before);
  const mine = await add(forGallery); assert.equal(mine.ok, true, JSON.stringify(mine));
  const twice = await add(forGallery); assert.equal(twice.code, 'gone', JSON.stringify(twice));
  assert.equal(await records_(), before + 1);
});

/* ── 11. the lock ── */
await proof('a_locked_gallery_takes_nothing_and_the_picture_waits_for_the_pin', 'tia-link.mjs addPicture gallery.may; worldsGallery.ts locked', async () => {
  const picture = await give(HIS), before = await records_();
  await lockUp();
  try {
    const a = await add(picture, 'behind the lock');
    assert.equal(a.ok, false); assert.equal(a.code, 'locked', JSON.stringify(a)); assert.equal(await records_(), before);
    assert.equal((await phone.send('gallery.unlock', { pin: PIN })).ok, true);
    const b: any = await add(picture, 'after the PIN');
    assert.equal(b.ok, true, `the same picture, not sent again: ${JSON.stringify(b)}`);
    assert.equal(await idbGet(`out:${b.result.id}`), HIS.uri); assert.equal(await records_(), before + 1);
  } finally { unlockAll(); }
});

/* ── 13. never confirmed ── */
await proof('a_record_the_store_never_confirms_is_not_said_to_be_there', 'worldsGallery.ts add filed; worldsDesk.ts filed', async () => {
  const picture = await give(HIS), before = await records_(), filed: unknown[] = [];
  freshDesk({ filedWithinMs: 40, file: e => { filed.push(e); } });
  try {
    const a = await add(picture);
    assert.equal(a.ok, false); assert.equal(a.code, 'failed', JSON.stringify(a)); assert.match(a.reason!, /has not said that it is there/); assert.equal(a.result?.id, undefined);
    assert.equal(filed.length, 1); assert.equal(await records_(), before);
  } finally { freshDesk(); }
});

/* ── 15. eight ── */
await proof('the_gallery_holds_eight_pictures_of_one_phone', 'link-look.mjs EACH.gallery', async () => {
  const ids: string[] = [];
  for (let i = 0; i < 9; i++) ids.push(await give(HIS));
  const first = await add(ids[0]!); assert.equal(first.code, 'gone', `the ninth pushed out the oldest: ${JSON.stringify(first)}`);
  for (const i of [1, 8]) assert.equal((await add(ids[i]!)).ok, true, `number ${i + 1} is still here`);
  const slots = createLookSlots({ random: (() => { let n = 0; return (size: number) => Buffer.alloc(size, ++n); })() });
  const issue = () => (slots.issue({ deviceId: 'd', address: '', sha256: 'x', bytes: 10, type: 'image/png', width: 1, height: 1, to: 'gallery' }) as { id: string }).id;
  const own = Array.from({ length: 8 }, issue); assert.equal(slots.size(), 8); assert.ok(slots.waits(own[0]!, ''));
  issue(); assert.equal(slots.size(), 8); assert.equal(slots.waits(own[0]!, ''), null); assert.ok(slots.waits(own[1]!, ''));
  slots.stop();
});

/* ── 14. what is written beside a picture ── */
await proof('without_notes_cuts_a_pngs_notes_and_keeps_the_picture', 'pocket/camera.ts withoutNotes', async () => {
  const { sig, list } = chunksOf(HIS.bytes), [ihdr, idat, iend] = list as [Buffer, Buffer, Buffer];
  const icc = chunk('iCCP', Buffer.from('made-up profile')), note = (k: string) => chunk(k, Buffer.from(`made-up ${k}`));
  const dirty = Buffer.concat([sig, ihdr, icc, note('eXIf'), note('tEXt'), note('tIME'), idat, note('iTXt'), note('zTXt'), note('eXIf'), note('tIME'), iend]);
  const out = Buffer.from(withoutNotes(new Uint8Array(dirty)));
  assert.ok(out.equals(Buffer.concat([sig, ihdr, icc, idat, iend])), out.toString('latin1').replace(/[^ -~]/g, '.').slice(0, 200));
  const soi = Buffer.from([0xff, 0xd8]), seg = (m: number, text: string) => Buffer.concat([Buffer.from([0xff, m, 0, text.length + 2]), Buffer.from(text)]);
  const app0 = seg(0xe0, 'JFIF'), app2 = seg(0xe2, 'ICC_PROFILE'), scan = Buffer.concat([seg(0xda, 'sh'), Buffer.from([1, 0xff, 0x00, 0xff, 0xd9])]);
  const jpeg = Buffer.from(withoutNotes(new Uint8Array(Buffer.concat([soi, app0, seg(0xe1, 'Exif'), app2, seg(0xed, 'Photoshop'), seg(0xfe, 'a note'), scan]))));
  assert.ok(jpeg.equals(Buffer.concat([soi, app0, app2, scan])), jpeg.toString('hex'));
});

/* ── 12. no window (last: it takes the window away) ── */
await proof('with_no_locai_window_nothing_is_asked_for_or_added', 'tia-link.mjs lookAt/addPicture galleryWindow', async () => {
  const picture = await give(HIS), before = await records_();
  endWindow!(); endWindow = null; await until(() => H.link.view().windows === 0, 'the window to be gone');
  const look = await announce(HIS.bytes, 'image/png');
  assert.equal(look.ok, false); assert.equal(look.code, 'tab-not-awake', JSON.stringify(look));
  const a = await add(picture);
  assert.equal(a.ok, false); assert.equal(a.code, 'tab-not-awake', JSON.stringify(a));
  assert.equal(await records_(), before);
});

assert.deepEqual(stray.filter(u => !u.startsWith('/launcher/')), [], `no other request left: ${stray}`);
for (const c of closers) await c();
endWindow?.(); desk.close(); setWorldsDesk(null);
await act(async () => root.unmount());
for (const d of dirs) rmSync(d, { recursive: true, force: true });
finishEvidenceSuite('v6.9 s2 · Redo, source pictures and gallery.add from his iPhone · $0');
process.exit(process.exitCode ?? 0);
