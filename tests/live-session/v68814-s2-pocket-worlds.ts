// v6.8.8.14 session 2 (Gates B1, B2): make, ask, the Gallery and the phone's camera, end to end over TIA Link.
// Real here: tia-link.mjs createTiaLink and remote-tai.mjs createRemoteTai on real 127.0.0.1 sockets (slots, tickets, daily limit); the phone's own
// pocket/{deviceKey,pairing,link,state,camera}.ts; LocAI's window end link/desktopLink.ts with its mind, composer contract and older relay; the desk
// link/{worlds,worldsDesk,worldsMake,worldsGallery,composerMath}.ts; api.ts and the inference broker; useStorage's useHistory filing into idb;
// conversationStore; galleryLock; remoteRelay.ts showPicture and senses/look.ts giveLook. Stand-ins: the provider (global `fetch` answers xAI's two image
// routes; `speak`, the one sender, is scripted), the launcher's PIN route and its three look routes, the window's session, a page's Image/canvas/FileReader, IndexedDB
// (fake-indexeddb), and, for a window that never answers, a scripted line. Made-up keys, words and pictures. No network, no model. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { createServer, request } from 'node:http';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createTiaLink } from '../../scripts/remote/tia-link.mjs';
import { createRemoteTai } from '../../scripts/remote/remote-tai.mjs';
import { LINK, canonicalJson, proofText } from '../../scripts/remote/tia-link-protocol.mjs';
import { ingressDecision } from '../../scripts/launcher-boundary.mjs';
import { guardRequest } from '../../scripts/locai-local-services.mjs';
import { CLOUD_PREFS_KEY, zeroEgressReader } from '../../scripts/zero-egress.mjs';
import { askHttp, OWNER, helloBody, openLine, phoneHeaders } from '../support/linkClient.mjs';
import { picture } from '../support/pocket-app/window.mjs';
import { beginPairing, finishPairing } from '../../src/pocket/pairing';
import { signText, type PocketDevice } from '../../src/pocket/deviceKey';
import { createPocketLink, type PocketLink } from '../../src/pocket/link';
import { withoutNotes } from '../../src/pocket/camera';
import { startDesktopLink, desktopLink, TAB_CAPABILITIES, type DesktopLinkDeps } from '../../src/utils/tai/link/desktopLink';
import { setWorldsDesk } from '../../src/utils/tai/link/worlds';
import { createWorldsDesk, type DeskDeps } from '../../src/utils/tai/link/worldsDesk';
import { composerPayload } from '../../src/utils/tai/link/composerContract';
import { fitValues, quoteAsk, quoteMake, withinLimits } from '../../src/utils/tai/link/composerMath';
import { useHistory } from '../../src/hooks/useStorage';
import { idbClear, idbGet, idbGetAll, idbPut } from '../../src/utils/idb';
import { conversationById, flushConversations } from '../../src/utils/conversationStore';
import { derivePinHash, galleryLockState, loadGalleryLock, lockGallery, resetGalleryLockForTests } from '../../src/utils/galleryLock';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { phoneBrain } from '../../scripts/remote/link-rules.mjs';
import { brainsNow } from '../../src/utils/tai/link/mindSide';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { lookFor } from '../../src/utils/tai/senses/look';
import { bindTurnOrigin, closeTurnOrigin } from '../../src/utils/tai/origin/turnOrigin';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const proof = (name: string, sourceRef: string, check: () => Promise<void>) => provesAsync({ claim: undefined as never, evidence: ['production-behavior', 'production-callsite'], id: `v68814.s2.worlds.${name}`, sourceRef }, check);
const until = async (f: () => unknown, what: string, ms = 8000) => { const end = Date.now() + ms; for (;;) { if (await f()) return; if (Date.now() > end) throw new Error(`never: ${what}`); await new Promise(r => setTimeout(r, 3)); } };
const ASLEEP = 'LocAI tab isn’t awake on your Mac';
const hashOf = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const bytesOf = (dataUri: string) => Buffer.from(dataUri.split(',')[1]!, 'base64');

/* ── what a page has and Node has not ── */
const g = globalThis as any;
g.IS_REACT_ACT_ENVIRONMENT = false;
g.Image = class { onload: any = null; onerror: any = null; width = 0; height = 0; naturalWidth = 0; naturalHeight = 0;
  set src(u: string) { const b = bytesOf(u); this.width = this.naturalWidth = b.length > 24 ? b.readUInt32BE(16) : 1; this.height = this.naturalHeight = b.length > 24 ? b.readUInt32BE(20) : 1; queueMicrotask(() => this.onload?.()); } };
const plainElement = document.createElement.bind(document);
document.createElement = ((tag: string, o?: any) => { const e = plainElement(tag, o) as any; if (tag === 'canvas') e.getContext = () => null; return e; }) as typeof document.createElement;
g.FileReader = class { result: unknown = null; onload: any = null; onerror: any = null;
  readAsDataURL(b: Blob) { void b.arrayBuffer().then(a => { this.result = `data:${b.type || 'application/octet-stream'};base64,${Buffer.from(a).toString('base64')}`; this.onload?.({ target: this }); }, e => this.onerror?.(e)); } };

/* ── the provider, and the launcher's PIN and look routes ── */
const given: any[] = [], confirmed: any[] = [];
/** A proof's own provider, asked first. */
let route: ((url: string, init: any) => Response | Promise<Response> | null) | null = null;
/** How many times a PIN was looked at, and a gate those looks wait at. */
let looked = 0, lookGate: Promise<void> | null = null;
const subtle = globalThis.crypto.subtle, plainDerive = subtle.deriveBits.bind(subtle);
(subtle as any).deriveBits = async (...a: any[]) => { looked++; await lookGate; return (plainDerive as any)(...a); };
const answerOf = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const MADE = picture(1.3, 64, 36), PIN = '2468';
const provider = { calls: [] as Array<{ url: string; body: any }>, mode: 'ok' as 'ok' | 'hang', ticks: 3e8 };
const stray: string[] = [];
const nativeFetch = globalThis.fetch;
const salt = new Uint8Array(16).fill(7), pinRecord = { configured: true, salt: Buffer.from(salt).toString('base64'), hash: await derivePinHash(PIN, salt, 1000), iterations: 1000 };
let pinSet = false;
g.fetch = (async (input: any, init?: any) => {
  const url = String(input);
  if (url.startsWith('data:')) return nativeFetch(input, init);
  const own = route?.(url, init); if (own) return own;
  if (url === '/launcher/tai/preferences/gallery-pin') return new Response(JSON.stringify(pinSet ? pinRecord : { configured: false }));
  if (url === '/v1/images/generations' || url === '/v1/images/edits') {
    provider.calls.push({ url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : null });
    if (provider.mode === 'hang') return new Promise<Response>((_ok, no) => { init.signal.addEventListener('abort', () => no(new DOMException('This operation was aborted', 'AbortError'))); });
    return new Response(JSON.stringify({ data: [{ b64_json: MADE.split(',')[1], mime_type: 'image/png' }], usage: { cost_in_usd_ticks: provider.ticks } }), { headers: { 'Content-Type': 'application/json' } });
  }
  const sent = () => JSON.parse(String(init?.body ?? '{}')), say = (b: unknown) => new Response(JSON.stringify(b));
  if (url.endsWith('/tai/native/consent/grant')) return say({ ok: true, consentRef: 'made-up-consent', expiresAt: Date.now() + 60_000 });
  if (url.endsWith('/tai/native/give-image')) { const b = sent(); given.push(b); const raw = bytesOf(b.dataUri); return say({ imageRef: 'made-up-ref', expiresAt: Date.now() + 60_000, sha256: hashOf(raw), bytes: raw.length }); }
  if (url.endsWith('/tai/local/vision/confirm')) { confirmed.push(sent()); return say({ ok: true, confirmed: true }); }
  stray.push(url); return new Response('{}', { status: 404 });
}) as typeof fetch;

/* ── the Gallery's filing: the app's own hook ── */
await idbClear();
const history = {} as { api: ReturnType<typeof useHistory> };
const Probe = () => { history.api = useHistory(); return null; };
const root = createRoot(document.createElement('div'));
await act(async () => root.render(React.createElement(Probe)));

/* ── the desk LocAI's page registers ── */
const spoken: any[] = [];
let speakHow: 'ok' | 'hang' | 'hang-known' | 'unknown-cost' | 'no-receipt' = 'ok';
const NO_KEYS = { xai: 'made-up-key', openai: 'made-up-key', gemini: '', zai: '', alibaba: null as any };
let makeKeys = NO_KEYS;
const books: Array<{ provider: string; model: string; usd: number | null }> = [], askedBooks: number[] = [];
const deskDeps: DeskDeps = {
  keys: () => makeKeys, openaiKey: () => '', hasKeyFor: s => s === 'xai' || s === 'gemini',
  speak: async a => {
    spoken.push(a);
    a.onChunk('A made-up ');
    if (speakHow === 'unknown-cost') { a.onCost?.(0, { confidence: 'unknown', source: 'made-up' } as never); return; }
    if (speakHow === 'no-receipt') { a.onCost?.(0); return; }
    if (speakHow !== 'ok') {
      await new Promise<void>(r => (a.signal.aborted ? r() : a.signal.addEventListener('abort', () => r(), { once: true })));
      const e = new DOMException('Aborted', 'AbortError') as any;
      e.inferenceUsage = speakHow === 'hang-known' ? { confidence: 'actual', source: 'made-up', usd: 0.004 } : { confidence: 'unknown', source: 'made-up' };
      throw e;
    }
    a.onChunk('answer about kettles.'); a.onUsage?.({ inputTokens: 10, outputTokens: 5 }); a.onCost?.(0.0021);
  },
  file: e => { history.api.addEntry(e); }, booked: (p, m, c) => { books.push({ provider: p, model: m, usd: c.usd }); }, asked: (_p, _m, usd) => { askedBooks.push(usd); },
};
let desk = createWorldsDesk(deskDeps);
setWorldsDesk(desk);
const freshDesk = () => { desk.close(); desk = createWorldsDesk(deskDeps); setWorldsDesk(desk); };

/* ── Home: the real link and Remote access, with a clock the test holds ── */
const START = Date.UTC(2031, 0, 5, 12), PAGE = 'http://localhost:5173';
const closers: Array<() => Promise<void> | void> = [], dirs: string[] = [];
const freePort = () => new Promise<number>(r => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => r(port)); }); });
async function rig({ tabAck = 1500, windowBack = 5000 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'pocket-worlds-')); dirs.push(dir);
  const R: any = { dir, t: START, prefs: {} as Record<string, string>, lines: [] as any[] };
  const now = () => R.t, egress = zeroEgressReader(() => R.prefs);
  let localPort = 0;
  R.link = createTiaLink({ dir, version: '1.0.0', now, egress, times: { pingEvery: 60_000, egressLook: 15, tabAck, settle: 5, lastWords: 100, windowBack } as any,
    guard: (req: any) => { const gate = ingressDecision(req, { port: localPort }); return gate.ok ? guardRequest(req) : gate; },
    setZeroEgress: async () => { R.zero(true); R.link.prefChanged(CLOUD_PREFS_KEY, R.prefs[CLOUD_PREFS_KEY]); } } as any);
  R.zero = (on: boolean) => { R.prefs[CLOUD_PREFS_KEY] = JSON.stringify({ zeroEgress: on }); };
  R.port = await freePort();
  R.remote = createRemoteTai({ dir, port: R.port, link: R.link, egress, now } as any);
  const sockets = new Set<any>();
  const server = createServer((req, res) => { const json = (c: number, b: unknown) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!R.link.handleLocal(new URL(req.url!, 'http://127.0.0.1'), req, json)) json(404, {}); });
  server.on('upgrade', (req, socket, head) => R.link.handleLocalUpgrade(req, socket, head));
  server.on('connection', s => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); localPort = R.localPort = (server.address() as { port: number }).port;
  R.mac = async (path: string, body?: unknown) => { let out: any; await R.remote.handleLocal(new URL(`http://127.0.0.1/tai/remote/${path}`), { method: body === undefined ? 'GET' : 'POST' }, (code: number, b: unknown) => { out = { code, body: b }; }, async () => ({ body })); return out; };
  R.ticket = () => new Promise<string>((ok, no) => { const r = request({ host: '127.0.0.1', port: R.localPort, path: '/tai/link/ticket', method: 'POST', headers: { Origin: PAGE, 'x-locai-client': 'locai-app' } }, res => { let b = ''; res.on('data', c => { b += c; }); res.on('end', () => ok(JSON.parse(b).ticket)); }); r.on('error', no); r.end(); });
  R.close = async () => { for (const l of R.lines) l.cut(); R.link.shutdown(); await R.remote.shutdown(); for (const s of sockets) s.destroy(); await new Promise<void>(r => server.close(() => r())); };
  closers.push(R.close);
  assert.equal((await R.mac('settings', { ownerLogin: OWNER, enabled: true })).code, 200);
  return R;
}

/** One HTTP request to the phone's door, with what Tailscale Serve adds. `more`: headers to change (null: leave out). */
const door = (R: any, path: string, { method = 'GET', body, headers = {} }: { method?: string; body?: Buffer | string; headers?: Record<string, string | null> } = {}): Promise<{ status: number; bytes: Buffer; json: any; type: string }> =>
  askHttp(R.port, path, { method, body, headers: phoneHeaders({ ...(body === undefined ? {} : { 'Content-Length': String(Buffer.byteLength(body)) }), ...headers } as any) }).then((r: any) => ({ status: r.status, bytes: r.buf, json: r.json, type: String(r.headers['content-type'] ?? '') }));

/* ── the phone: its fetch and its socket ── */
const fetchFor = (R: any): typeof fetch => ((input: any, init: any = {}) => (async () => {
  const body = init.body === undefined ? undefined : typeof init.body === 'string' ? init.body : Buffer.from(await (init.body as Blob).arrayBuffer());
  const r = await door(R, String(input), { method: init.method ?? 'GET', body, headers: { ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...(init.headers ?? {}) } });
  return new Response(new Uint8Array(r.bytes), { status: r.status });
})()) as typeof fetch;
interface Net { sent: any[]; got: any[]; incoming: ((m: any) => any) | null; /** false: what he sends is lost on the way */ outgoing?: (m: any) => boolean; lines?: any[] }
function socketFor(R: any, net: Net) {
  return class {
    readyState = 0; onopen: any = null; onmessage: any = null; onclose: any = null; onerror: any = null; private line: any = null; private gone = false;
    constructor(_url: string, protocols: string[]) {
      void openLine({ port: R.port, protocols, headers: phoneHeaders() }).then((line: any) => {
        if (line.status !== 101 || this.gone) { line.cut?.(); this.readyState = 3; this.onclose?.({ code: 1006, reason: '' }); return; }
        this.line = line; R.lines.push(line); (net.lines ??= []).push(line);
        const push = line.got.push.bind(line.got);
        line.got.push = (m: any) => { const n = push(m); const out = net.incoming ? net.incoming(structuredClone(m)) : m; if (out) { net.got.push(out); this.onmessage?.({ data: JSON.stringify(out) }); } return n; };
        void line.closed.then(({ code, reason }: any) => { this.readyState = 3; this.onclose?.({ code, reason }); });
        this.readyState = 1; this.onopen?.({});
      }, () => { this.readyState = 3; this.onclose?.({ code: 1006, reason: '' }); });
    }
    send(s: string) { const m = JSON.parse(s); if (net.outgoing && !net.outgoing(m)) return; net.sent.push(m); this.line.raw(s); }
    close(code = 1000) { this.gone = true; this.readyState = 3; if (this.line) void this.line.close(code); }
  };
}
async function pairPhone(R: any, name = 'iPhone'): Promise<PocketDevice> {
  const f = fetchFor(R), code = (await R.mac('pair/start', {})).body.code;
  const pending = await beginPairing(code, name, f);
  assert.equal((await R.mac('pair/confirm', { id: pending.id, match: true })).code, 200);
  return finishPairing(pending, { f, every: 5 });
}
/** A paired phone on a line of its own, opened by hand. */
async function handLine(R: any, device: PocketDevice, hello: Record<string, unknown> = {}) {
  const line: any = await openLine({ port: R.port, headers: phoneHeaders() });
  assert.equal(line.status, 101); R.lines.push(line);
  line.send('hello', helloBody({ device: device.id, ...hello }));
  const challenge = await line.until((m: any) => m.type === 'challenge', 'the challenge');
  line.send('proof', { signature: await signText(device.keys, proofText(challenge.body.nonce, device.id, challenge.epoch)) });
  line.welcome = await line.until((m: any) => m.type === 'welcome', 'the welcome');
  return line;
}

/* ── LocAI's own window: desktopLink, its session a stand-in ── */
let turns: any[] = [], mode = 'qwen-apple', n = 0;
const subs = new Set<() => void>(), changed = () => { for (const f of [...subs]) f(); };
const submitted: Array<{ text: string; origin: any }> = [];
let endWindow: (() => void) | null = null, windows = 0;
const windowSockets: any[] = [];
/** While set, the window's line does not come back. */
let windowGate: Promise<void> | null = null;
async function openWindow(R: any) {
  const deps: DesktopLinkDeps = {
    session: () => ({ sessionId: 'window-session', state: 'idle', mode, activeResponseId: null, turns: turns.map(t => ({ ...t })) }) as unknown as TaiSessionV1,
    subscribe: f => { subs.add(f); return () => { subs.delete(f); }; }, mode: () => mode, stop: async () => {},
    submit: async (text, origin) => {
      const k = ++n, turnId = `typed-${k}`; submitted.push({ text, origin }); bindTurnOrigin(turnId, origin);
      turns = [...turns, { id: turnId, role: 'user', source: 'typed', status: 'final', text, startedAt: Date.now(), updatedAt: Date.now(), from: origin?.deviceName }, { id: `a-${k}`, role: 'assistant', responseId: `resp-${k}`, generatedText: 'A made-up sight.', heardText: '', delivery: 'text-only', startedAt: Date.now(), textCompletedAt: Date.now() }];
      changed(); closeTurnOrigin(turnId);
      return { accepted: true as const, turnId, done: Promise.resolve() };
    },
    fetchImpl: (async (input: any, init?: any) => { const path = String(input); if (!path.startsWith('/launcher/tai/remote/')) return new Response('{}', { status: 404 }); const out = await R.mac(path.slice('/launcher/tai/remote/'.length), init?.body ? JSON.parse(init.body) : undefined); return new Response(JSON.stringify(out?.body ?? {}), { status: out?.code ?? 404 }); }) as typeof fetch,
    idleRetryMs: 200,
  };
  const Native = globalThis.WebSocket as any;
  function PageSocket(url: string, protocols: string[]) { const ws = new Native(url, { protocols, headers: { Origin: PAGE } }); windowSockets.push(ws); return ws; }
  endWindow = startDesktopLink(deps, { WebSocketImpl: PageSocket as never, times: { backFirst: 20, backMost: 80 }, where: async () => (await windowGate, { url: `ws://127.0.0.1:${R.localPort}${LINK.path.local}`, protocols: [LINK.subprotocol, `${LINK.ticketPrefix}${await R.ticket()}`] }) });
  windows++;
  await until(() => desktopLink().status.state === 'ready' && R.link.view().composer && R.link.view().windows === 1, `the window on the line (${desktopLink().status.why})`);
}
const closeWindow = async (R: any) => { endWindow?.(); endWindow = null; await until(() => R.link.view().windows === 0, 'the window to be gone'); };

async function connected(R: any, name = 'iPhone') {
  const device = await pairPhone(R, name), net: Net = { sent: [], got: [], incoming: null };
  const link: PocketLink = createPocketLink({ device, version: '1.0.0', host: 'mac.tailnet-1234.ts.net', secure: false, f: fetchFor(R), client: { WebSocketImpl: socketFor(R, net) as any, times: { backFirst: 20, backMost: 80 } } });
  closers.unshift(() => link.stop());
  link.start();
  await until(() => link.view().line.state === 'ready' && link.view().spend && link.view().composer, `the phone on the line (${link.view().line.why} ${link.view().door})`);
  return { device, link, net };
}
const spendNow = async (link: PocketLink) => (await link.send('spend', {})).result as { capUsd: number; spentUsd: number; heldUsd: number };
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} is not ${b}`);
let intents = 0;
const newId = () => `worlds-intent-${String(++intents).padStart(6, '0')}`;
const done = async (link: PocketLink, id: string) => { await until(() => link.view().works[id]?.done, `the end of ${id}`); return link.view().works[id]!; };

/* ── what is asked for, from the contract as it stands today ── */
const now = composerPayload();
const xaiImage = now.generate.models.find(m => m.provider === 'xai' && m.model === 'grok-imagine-image')!;
const unpricedMaker = now.generate.models.find(m => m.provider === 'openai' && m.controls && !m.quote)!;
const xaiChat = now.interact.models.find(m => m.provider === 'xai' && m.price)!;
const unpricedChat = now.interact.models.find(m => m.provider === 'gemini' && !m.price)!;
const VALUES = fitValues({ controls: xaiImage.controls! }, {}, 0);
const PRICE = quoteMake({ quote: xaiImage.quote ?? null }, VALUES, 0)!;
const makeBody = (contract: string, more: Record<string, unknown> = {}) => ({ contract, request: { provider: 'xai', model: xaiImage.model, prompt: 'a made-up blue kettle', values: VALUES as never, sources: [] as unknown[], ...more } });
const askBody = (contract: string, more: Record<string, unknown> = {}, surface: 'interact' | 'roundtable' = 'interact') => ({ surface, contract, request: { provider: 'xai', model: xaiChat.model, text: 'made-up question about kettles', values: {} as never, ...more } });

const H = await rig();
await openWindow(H);
const { device: phoneDevice, link: phone, net } = await connected(H);
const contract = () => phone.view().composer!.contract;

/* ── 1. make ── */
await proof('make_quoted_held_told_filed_and_settled', 'tia-link.mjs spending/workEnds; desktopLink.ts askWorlds; worldsDesk.ts make; worldsMake.ts runMake; useStorage addEntry', async () => {
  assert.ok(PRICE > 0, 'the contract prices this maker');
  const before = await spendNow(phone), id = newId(), calls = provider.calls.length;
  let release!: () => void; const gate = new Promise<void>(r => { release = r; });
  const real = g.fetch; g.fetch = (async (i: any, o: any) => { if (String(i) === '/v1/images/generations') await gate; return real(i, o); }) as typeof fetch;
  try {
    const a = await phone.send('make', makeBody(contract()), id);
    assert.equal(a.ok, true, JSON.stringify(a)); assert.equal(a.result!.makeId, id); near(a.result!.usd as number, PRICE, 'the quote');
    const held = await spendNow(phone); near(held.heldUsd, PRICE, 'exactly the estimate is held'); near(held.spentUsd, before.spentUsd, 'nothing is spent yet');
    await until(() => phone.view().works[id]?.line, 'progress');
    release();
  } finally { g.fetch = real; }
  const w = await done(phone, id);
  assert.equal(w.ok, true, w.line); assert.equal(w.line, 'In your Gallery on your Mac');
  assert.equal(provider.calls.length, calls + 1); assert.equal(provider.calls.at(-1)!.body.model, xaiImage.model); assert.equal(provider.calls.at(-1)!.body.prompt, 'a made-up blue kettle');
  assert.equal(w.pictures!.length, 1); assert.match(w.pictures![0]!.thumb!, /^data:image\//);
  near(w.spentUsd!, provider.ticks / 1e10, 'the cost the provider said');
  const picId = w.pictures![0]!.id;
  assert.equal(await idbGet(`out:${picId}`), MADE, 'the original is kept');
  const meta = JSON.parse(String(await idbGet(`meta:${picId}`)));
  assert.equal(meta.prompt, 'a made-up blue kettle'); assert.equal(meta.model, xaiImage.model); assert.equal(meta.originSurface, 'iphone');
  const after = await spendNow(phone); near(after.heldUsd, 0, 'nothing held'); near(after.spentUsd, before.spentUsd + 0.03, 'the day has the real cost');
  assert.deepEqual(books.at(-1), { provider: 'xai', model: xaiImage.model, usd: 0.03 });
});

/* ── 2. ask ── */
await proof('ask_streams_is_kept_and_a_second_goes_on_with_it', 'worldsDesk.ts ask; conversationStore; tia-link.mjs spending; pocket/state.ts ask.delta/ask.done', async () => {
  speakHow = 'ok';
  const before = await spendNow(phone), id = newId(), mark = net.got.length;
  const a = await phone.send('ask', askBody(contract()), id);
  assert.equal(a.ok, true, JSON.stringify(a));
  const conversation = a.result!.conversation as string; assert.ok(conversation);
  const w = await done(phone, id);
  assert.equal(w.ok, true, w.line); assert.equal(w.text, 'A made-up answer about kettles.'); assert.equal(w.conversation, conversation); near(w.spentUsd!, 0.0021, 'the cost');
  assert.ok(w.label!.startsWith(xaiChat.label), w.label);
  assert.equal(net.got.slice(mark).filter(m => m.type === 'ask.delta' && m.body.askId === id).map(m => m.body.text).join(''), w.text);
  await flushConversations();
  const c = conversationById(conversation)!;
  assert.deepEqual(c.messages.map(m => [m.role, m.content]), [['user', 'made-up question about kettles'], ['assistant', 'A made-up answer about kettles.']]);
  assert.equal(c.provider, 'xai'); assert.equal(c.surfaceKey, 'chat');
  assert.ok((await idbGetAll('')).some(x => typeof x.value === 'string' && x.value.includes('A made-up answer about kettles.')), 'written to the store');
  const id2 = newId(), b = await phone.send('ask', askBody(contract(), { conversation, text: 'and a second one' }), id2);
  assert.equal(b.result!.conversation, conversation);
  await done(phone, id2);
  assert.deepEqual(spoken.at(-1).messages.map((m: any) => m.content), ['made-up question about kettles', 'A made-up answer about kettles.', 'and a second one']);
  assert.equal(conversationById(conversation)!.messages.length, 4);
  near((await spendNow(phone)).spentUsd, before.spentUsd + 0.0042, 'both on the day'); near((await spendNow(phone)).heldUsd, 0, 'nothing held');
});

await proof('stop_ends_it_and_books_what_is_known', 'pocket/link.ts send stop; tia-link.mjs stop{make}; worldsDesk.ts stop/takeInterruptedUsage; link-rules.mjs settle', async () => {
  const run = async (how: 'hang' | 'hang-known') => {
    speakHow = how;
    const before = await spendNow(phone), id = newId(), est = (await phone.send('ask', askBody(contract()), id)).result!.usd as number;
    assert.ok(est > 0);
    await until(() => phone.view().works[id]?.text, 'the first words');
    near((await spendNow(phone)).heldUsd, est, 'held while it runs');
    const s = await phone.send('stop', { make: id });
    assert.equal(s.ok, true, JSON.stringify(s));
    const w = await done(phone, id);
    assert.equal(w.stopped, true); assert.equal(w.ok, false); assert.equal(w.line, 'Stopped'); assert.equal(w.text, 'A made-up ');
    const after = await spendNow(phone); near(after.heldUsd, 0, 'nothing held');
    assert.equal((await phone.send('stop', { make: id })).code, 'not-found');
    return { w, est, spent: after.spentUsd - before.spentUsd };
  };
  const known = await run('hang-known');
  near(known.w.spentUsd!, 0.004, 'the known part'); near(known.spent, 0.004, 'booked'); near(askedBooks.at(-1)!, 0.004, 'the app’s own book');
  const unknown = await run('hang');
  assert.equal(unknown.w.spentUsd, null, 'not said as a number'); near(unknown.spent, unknown.est, 'the day counts what was held, never $0');
  speakHow = 'ok';
  // A picture stopped after it left: nobody knows what it cost.
  provider.mode = 'hang';
  const before = await spendNow(phone), id = newId(), calls = provider.calls.length;
  assert.equal((await phone.send('make', makeBody(contract()), id)).ok, true);
  await until(() => provider.calls.length > calls, 'it to leave');
  assert.equal((await phone.send('stop', { make: id })).ok, true);
  const w = await done(phone, id); provider.mode = 'ok';
  assert.equal(w.stopped, true); assert.equal(w.ok, false); assert.equal(w.spentUsd, null); assert.deepEqual(w.pictures, []);
  const after = await spendNow(phone); near(after.spentUsd - before.spentUsd, PRICE, 'the held estimate'); near(after.heldUsd, 0, 'nothing held');
});

/* ── 3. a whole table ── */
const untouched = async () => ({ calls: provider.calls.length, spoken: spoken.length, ...(await spendNow(phone)) });
await proof('a_two_seat_table_ask_is_taken_and_answers', 'worldsDesk.ts ask → worldsTable.ts ask; roundtableRunner.ts (all of it: v69-s2-roundtable-and-distill.ts)', async () => {
  speakHow = 'ok';
  const seats = ['xai', 'gemini'].map(p => ({ provider: p, model: now.roundtable.seats.find(s => s.provider === p)!.models[0]!.model, values: {} })), id = newId(), from = spoken.length;
  const a = await phone.send('ask', { surface: 'roundtable', contract: contract(), request: { text: 'made-up question about kettles', seats, preset: now.roundtable.startPreset, rounds: 1, hard: true, target: 1 } as never }, id);
  assert.equal(a.ok, true, JSON.stringify(a));
  const w = await done(phone, id);
  assert.equal(w.ok, true, w.line); assert.equal(spoken.length, from + 2);
  assert.deepEqual(w.turns!.map(t => [t.speaker, t.status, t.text]), [['xai', 'completed', 'A made-up answer about kettles.'], ['gemini', 'completed', 'A made-up answer about kettles.']]);
  near(w.spentUsd!, 0.0042, 'the two'); near((await spendNow(phone)).heldUsd, 0, 'nothing held');
});

/* ── 4. stale ── */
await proof('a_stale_contract_reaches_nobody_and_the_phone_gets_todays', 'tia-link.mjs spending stale; pocket/state.ts composer', async () => {
  const real = contract(), old = 'a'.repeat(64);
  for (const type of ['make', 'ask'] as const) {
    let changedOne = false;
    net.incoming = m => { if (m.type === 'composer' && !changedOne) { changedOne = true; m.body.contract = old; } return m; };
    // The phone is told an old one once; what it holds then is what it sends.
    const first = await phone.send(type, (type === 'make' ? makeBody : askBody)('b'.repeat(64)) as never, newId());
    assert.equal(first.code, 'stale'); await until(() => phone.view().composer!.contract === old, 'the phone to hold an old contract');
    const before = await untouched(), a = await phone.send(type, (type === 'make' ? makeBody : askBody)(contract()) as never, newId());
    assert.equal(a.ok, false); assert.equal(a.code, 'stale', JSON.stringify(a));
    await until(() => phone.view().composer!.contract === real, 'the new contract');
    assert.deepEqual(await untouched(), before);
    net.incoming = null;
  }
});

/* ── 6. limits (on the line that is up) ── */
await proof('hard_stop_and_no_price_are_held_by_the_mac_itself', 'worldsDesk.ts admitMake/admitAsk limited; composerMath.ts withinLimits', async () => {
  const before = await untouched();
  for (const [type, body] of [['make', makeBody(contract(), { hardStopUsd: PRICE / 2 })], ['ask', askBody(contract(), { hardStopUsd: 0.000001 })]] as const) {
    const a = await phone.send(type, body as never, newId()); assert.equal(a.code, 'hard-stop', JSON.stringify(a)); assert.match(a.reason!, /Hard Stop/);
  }
  const bare = makeBody(contract(), { provider: 'openai', model: unpricedMaker.model, values: {}, hardStopUsd: 5 });
  assert.equal((await phone.send('make', bare as never, newId())).code, 'no-price');
  const chat = askBody(contract(), { provider: 'gemini', model: unpricedChat.model, hardStopUsd: 5 });
  assert.equal((await phone.send('ask', chat as never, newId())).code, 'no-price');
  assert.deepEqual(await untouched(), before);
  const id = newId(), ok = await phone.send('ask', askBody(contract(), { provider: 'gemini', model: unpricedChat.model, hardStopUsd: 5, unknownOk: true }) as never, id);
  assert.equal(ok.ok, true, JSON.stringify(ok)); await done(phone, id);
  assert.equal(spoken.at(-1).trace.budget.ceilingUsd, 5);
  assert.equal(quoteAsk(unpricedChat, {}, 10), null);
});

await proof('within_limits_on_the_phones_side', 'composerMath.ts withinLimits (pocket/composer.ts send)', async () => {
  const day = { capUsd: 5, spentUsd: 4, heldUsd: 0.5 }, by = (r: any) => (r.ok ? 'ok' : r.by);
  assert.equal(by(withinLimits(0.51, { hardStopUsd: 0.5, day: null })), 'hard-stop');
  assert.equal(by(withinLimits(0.5, { hardStopUsd: 0.5, day: null })), 'ok', 'exactly at the Hard Stop');
  assert.equal(by(withinLimits(null, { hardStopUsd: 0.5, day: null })), 'no-price');
  assert.equal(by(withinLimits(null, { hardStopUsd: 0.5, unknownOk: true, day: null })), 'ok');
  assert.equal(by(withinLimits(null, { hardStopUsd: null, day: null })), 'ok');
  assert.equal(by(withinLimits(0.51, { hardStopUsd: null, day })), 'day');
  assert.equal(by(withinLimits(0.5, { hardStopUsd: null, day })), 'ok', 'exactly at the day’s limit');
  assert.equal(by(withinLimits(99, { hardStopUsd: null, day: { capUsd: 0, spentUsd: 100, heldUsd: 0 } })), 'ok', 'no daily limit');
});

/* ── 8. the Gallery ── */
const DAY = 86_400_000, T0 = Date.UTC(2030, 5, 10, 12);
const rec = (id: string, at: number, more: Record<string, unknown> = {}) => ({ id, mode: 'text-to-image', provider: 'xai', model: xaiImage.model, prompt: `a made-up picture ${id}`, timestamp: at, ...more });
const OLD = picture(4, 40, 30);
async function put(r: ReturnType<typeof rec>) { await idbPut(`meta:${r.id}`, JSON.stringify(r)); await idbPut(`thumb:${r.id}`, OLD); await idbPut(`out:${r.id}`, OLD); }
await put(rec('old-1', T0 - 3 * DAY, { aspectRatio: '16:9' }));
await put(rec('old-2', T0, { aspectRatio: '1:1' }));
await put(rec('old-3', T0 - DAY, { model: 'a-retired-made-up-model', aspectRatio: '3:2' }));
const gal = <T extends 'gallery.days' | 'gallery.thumbs' | 'gallery.open' | 'gallery.redo' | 'gallery.find' | 'gallery.unlock'>(type: T, body: any) => phone.send(type, body);

await proof('gallery_days_thumbs_find_newest_first_and_only_what_was_asked', 'worldsGallery.ts days/thumbs/find; tia-link.mjs galleryWindow', async () => {
  let days: any[] = [];
  await until(async () => { const a = await gal('gallery.days', {}); assert.equal(a.ok, true, JSON.stringify(a)); days = a.result!.days as any[]; return days.flatMap(d => d.items).some((i: any) => i[0] === 'old-3'); }, 'the records');
  const names = days.map(d => d.day); assert.deepEqual(names, [...names].sort().reverse(), 'newest first');
  const ids = days.flatMap(d => d.items.map((i: any) => i[0]));
  assert.deepEqual(ids.filter((i: string) => i.startsWith('old-')), ['old-2', 'old-3', 'old-1']);
  const t = await gal('gallery.thumbs', { ids: ['old-1', 'no-such-picture'] });
  assert.deepEqual((t.result!.items as any[]).map(i => i.id), ['old-1']); assert.match((t.result!.items as any[])[0].thumb, /^data:image\//);
  assert.equal((await gal('gallery.thumbs', { ids: Array.from({ length: 41 }, () => 'old-1') })).ok, false, 'over 40 is refused');
  assert.equal((await gal('gallery.thumbs', { ids: Array.from({ length: 40 }, () => 'old-1') })).ok, true);
  const f = await gal('gallery.find', { query: 'picture old-1' });
  assert.equal(f.ok, true, JSON.stringify(f)); assert.ok((f.result!.ids as string[]).includes('old-1'));
});

await proof('gallery_open_is_a_ticket_for_this_phone_for_two_minutes', 'tia-link.mjs openPicture; link-tickets.mjs serve', async () => {
  const a = await gal('gallery.open', { id: 'old-1' });
  assert.equal(a.ok, true, JSON.stringify(a)); assert.equal(a.result!.dataUri, undefined, 'the bytes do not go over the line');
  const url = a.result!.url as string; assert.match(url, /^\/link\/v1\/file\/[A-Za-z0-9_-]{43}$/);
  const got = await door(H, url);
  assert.equal(got.status, 200); assert.equal(got.type, 'image/png'); assert.ok(got.bytes.equals(bytesOf(OLD)));
  // Made for one device where its line came from: another tailnet address, and another login, get nothing.
  assert.equal((await door(H, url, { headers: { 'X-Forwarded-For': '100.64.0.99' } })).status, 404);
  assert.equal((await door(H, url, { headers: { 'Tailscale-User-Login': 'other@example.com' } })).status, 403);
  H.t += LINK.ticketMs + 1;
  assert.equal((await door(H, url)).status, 404, 'after its two minutes');
  assert.equal((await gal('gallery.open', { id: 'nothing' })).code, 'not-found');
});

await proof('gallery_redo_says_retired_and_invents_nothing', 'worldsGallery.ts redoOf', async () => {
  const gone = await gal('gallery.redo', { id: 'old-3' });
  assert.equal(gone.ok, false); assert.equal(gone.code, 'retired'); assert.deepEqual(gone.result, { prompt: 'a made-up picture old-3', ratio: 1.5 });
  const ok = await gal('gallery.redo', { id: 'old-1' });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.result!.model, xaiImage.model); assert.equal(ok.result!.prompt, 'a made-up picture old-1');
  // Only what was kept is put back; everything else is the contract's own start.
  assert.deepEqual(ok.result!.values, fitValues({ controls: xaiImage.controls! }, { shape: '16:9' }));
});

await proof('gallery_locked_for_all_of_them_pin_counted_and_the_mac_stays_locked', 'worldsGallery.ts locked/unlock; galleryLock.ts checkGalleryPin', async () => {
  pinSet = true; resetGalleryLockForTests(); await loadGalleryLock(); assert.equal(galleryLockState().locked, true); freshDesk();
  const all: Array<[Parameters<typeof gal>[0], any]> = [['gallery.days', {}], ['gallery.thumbs', { ids: ['old-1'] }], ['gallery.open', { id: 'old-1' }], ['gallery.redo', { id: 'old-1' }], ['gallery.find', { query: 'picture' }]];
  for (const [type, body] of all) { const a = await gal(type, body); assert.equal(a.code, 'locked', `${type}: ${JSON.stringify(a)}`); assert.equal(a.result?.url, undefined); assert.equal((a.result as any)?.days, undefined); }
  for (let i = 1; i <= 4; i++) { const a = await gal('gallery.unlock', { pin: '1111' }); assert.equal(a.code, 'locked'); assert.equal(a.reason, 'That is not the PIN.', `try ${i}`); }
  const fifth = await gal('gallery.unlock', { pin: '1111' }); assert.match(fifth.reason!, /Too many tries/);
  const resting = await gal('gallery.unlock', { pin: PIN }); assert.equal(resting.ok, false, 'the right PIN waits too'); assert.match(resting.reason!, /Too many tries\. Wait/);
  assert.equal((await gal('gallery.days', {})).code, 'locked');
  freshDesk();   // the five minutes are the desk's own clock: a new one, as after they pass
  assert.equal((await gal('gallery.unlock', { pin: PIN })).ok, true);
  assert.equal((await gal('gallery.days', {})).ok, true);
  assert.equal(galleryLockState().locked, true, 'the Mac’s own wall stays locked');
  lockGallery('button');
  assert.equal((await gal('gallery.days', {})).code, 'locked', 'locked at the Mac: here too');
  pinSet = false; resetGalleryLockForTests(); freshDesk();
});

/* ── 9. look ── */
const jpegBytes = (extra: number[] = [], fill = 'made-up-jpeg-scan') => Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.from([0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46]), Buffer.from(extra), Buffer.from([0xff, 0xda, 0x00, 0x02]), Buffer.from(fill), Buffer.from([0xff, 0xd9])]);
const slotFor = async (bytes: Buffer, to: 'her' | 'composer' = 'composer', more: Record<string, unknown> = {}) => phone.send('look', { source: 'phone', for: to, sha256: hashOf(bytes), bytes: bytes.length, type: 'image/jpeg', width: 4, height: 3, ...more } as never);
const post = (url: string, body: Buffer, headers: Record<string, string | null> = {}) => door(H, url, { method: 'POST', body, headers: { 'Content-Type': 'image/jpeg', ...headers } });
const filesUnder = (dir: string): string[] => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? filesUnder(p) : [p]; });

await proof('look_takes_exactly_the_announced_picture_once', 'tia-link.mjs lookAt; link-look.mjs issue/waits/receive; remote-tai.mjs takePicture', async () => {
  const good = jpegBytes();
  const url = async () => { const a = await slotFor(good); assert.equal(a.ok, true, JSON.stringify(a)); return a.result!.url as string; };
  const u = await url(), first = await post(u, good);
  assert.equal(first.status, 202, JSON.stringify(first.json)); assert.ok(first.json.picture);
  assert.equal((await post(u, good)).status, 404, 'a second time');
  const wrong = Buffer.from(good); wrong[wrong.length - 4] ^= 1;
  const h = await url(); assert.equal((await post(h, wrong)).status, 422, 'another picture'); assert.equal((await post(h, good)).status, 404, 'and its address is over');
  assert.equal((await post(await url(), good.subarray(0, good.length - 3))).status, 422, 'short');
  assert.equal((await post(await url(), Buffer.concat([good, Buffer.from('more')]))).status, 422, 'long');
  assert.equal((await post(await url(), Buffer.alloc(6 * 1024 * 1024 + 1))).status, 413);
  assert.equal((await slotFor(good, 'composer', { bytes: 6 * 1024 * 1024 + 1 })).ok, false, 'not even announced');
  assert.equal((await post(await url(), good, { 'Content-Type': 'image/gif' })).status, 415);
  const gif = Buffer.from('GIF89a made-up'), g1 = await slotFor(gif); assert.equal((await post(g1.result!.url as string, gif)).status, 415, 'named JPEG, is not one');
  assert.equal((await phone.send('look', { source: 'phone', for: 'composer', sha256: hashOf(gif), bytes: gif.length, type: 'image/gif', width: 1, height: 1 } as never)).ok, false);
  const exif = jpegBytes([0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00]), e = await slotFor(exif);
  const refused = await post(e.result!.url as string, exif); assert.equal(refused.status, 422); assert.match(refused.json.error, /where it was taken/);
  const other = await url();
  assert.equal((await post(other, good, { 'X-Forwarded-For': '100.64.0.99' })).status, 404, 'another device’s address');
  assert.equal((await post(other, good, { 'Tailscale-User-Login': 'other@example.com' })).status, 403, 'another login');
  assert.equal((await post(other, good)).status, 202, 'still waiting for the right one');
  const late = await url(); H.t += LINK.ticketMs + 1;
  assert.equal((await post(late, good)).status, 404, 'after its time');
});

await proof('look_for_her_is_that_phones_message_and_is_written_nowhere', 'tia-link.mjs pictureCame; remote-tai.mjs say; remoteRelay.ts handle show', async () => {
  const pic = jpegBytes([], 'made-up-secret-scan-nobody-may-keep-this-on-a-disk'), a = await slotFor(pic, 'her', { text: 'what is this made-up thing' });
  assert.equal(a.ok, true, JSON.stringify(a));
  const before = submitted.length, r = await post(a.result!.url as string, pic);
  assert.equal(r.status, 202, JSON.stringify(r.json)); assert.ok(r.json.turn);
  await until(() => submitted.length > before, 'the mind to be handed it');
  // Armed for exactly this message, in the single-use look slot, before she was asked.
  const armed = lookFor('what is this made-up thing')!;
  assert.equal(armed.capture.sha256, hashOf(pic)); assert.equal(armed.capture.preview, `data:image/jpeg;base64,${pic.toString('base64')}`); assert.equal(lookFor('another message'), null);
  assert.equal(given.at(-1).dataUri, armed.capture.preview); assert.equal(confirmed.at(-1).sha256, hashOf(pic)); assert.equal(armed.retain, false);
  assert.equal(submitted.at(-1)!.text, 'what is this made-up thing'); assert.equal(submitted.at(-1)!.origin.deviceId, phoneDevice.id);
  await until(() => phone.view().turns.some(t => t.role === 'assistant' && t.text === 'A made-up sight.'), 'her words');
  const files = filesUnder(H.dir); assert.ok(files.length, 'the scan looks at something');
  for (const f of files) { const body = readFileSync(f); for (const [what, needle] of [['bytes', Buffer.from('nobody-may-keep-this')], ['base64', Buffer.from(pic.toString('base64').slice(8, 48))]] as const) assert.ok(!body.includes(needle), `${what} of the picture in ${f}`); }
});

await proof('look_for_the_composer_is_used_by_one_make_and_then_gone', 'tia-link.mjs spending looks.take; worldsMake.ts xai edit', async () => {
  const pic = jpegBytes([], 'made-up-source-picture'), a = await slotFor(pic);
  const r = await post(a.result!.url as string, pic); assert.equal(r.status, 202);
  const calls = provider.calls.length, id = newId(), body = () => makeBody(contract(), { sources: [{ picture: r.json.picture }], values: {} });
  const made = await phone.send('make', body() as never, id);
  assert.equal(made.ok, true, JSON.stringify(made)); const w = await done(phone, id); assert.equal(w.ok, true, w.line);
  assert.equal(provider.calls.length, calls + 1); assert.equal(provider.calls.at(-1)!.url, '/v1/images/edits');
  assert.ok(JSON.stringify(provider.calls.at(-1)!.body).includes(pic.toString('base64')), 'the maker got his picture');
  const before = await untouched(), again = await phone.send('make', body() as never, newId());
  assert.equal(again.code, 'gone', JSON.stringify(again)); assert.deepEqual(await untouched(), before);
});

await proof('look_refused_with_the_minds_own_words_when_she_cannot_see', 'tia-link.mjs lookAt sees.ready; mindSide.ts sees', async () => {
  mode = 'openai-live'; changed();
  await until(() => phone.view().brains?.sees?.ready === false, 'the mind to say she cannot');
  const why = phone.view().brains!.sees!.why!;
  const a = await slotFor(jpegBytes(), 'her');
  assert.equal(a.ok, false); assert.equal(a.code, 'refused'); assert.equal(a.reason, why);
  assert.equal((await slotFor(jpegBytes(), 'composer')).ok, true, 'a source for a make is not for her eyes');
  mode = 'qwen-apple'; changed();
  await until(() => phone.view().brains?.sees?.ready !== false, 'her sight back');
});

/* ── 6b. the phone's own day ── */
await proof('the_phones_daily_cap_is_held_at_the_mac', 'link-rules.mjs createPhoneSpend admit; tia-link.mjs spending', async () => {
  assert.equal((await phone.send('control.set', { control: 'phone-spend-cap', value: 0.01 })).ok, true);
  const before = await untouched(), a = await phone.send('make', makeBody(contract()), newId());
  assert.equal(a.code, 'spend-cap', JSON.stringify(a)); assert.match(a.reason!, /for today/);
  const b = await phone.send('ask', askBody(contract()), newId());
  assert.equal(b.code, 'spend-cap', JSON.stringify(b));
  assert.deepEqual(await untouched(), before);
});

/* ── 5. a tab that is not awake ── */
const intentsFor = (c: string): Array<[string, unknown]> => [['make', makeBody(c)], ['ask', askBody(c)], ['gallery.days', {}], ['gallery.thumbs', { ids: ['old-1'] }], ['gallery.open', { id: 'old-1' }], ['gallery.redo', { id: 'old-1' }], ['gallery.find', { query: 'picture' }], ['gallery.unlock', { pin: PIN }]];
await proof('no_window_every_intent_says_the_tab_is_not_awake', 'tia-link.mjs askWindow/spending TAB_ASLEEP', async () => {
  const c = contract();
  await closeWindow(H);
  const before = await untouched();
  for (const [type, body] of intentsFor(c)) { const a = await phone.send(type as never, body as never, newId()); assert.deepEqual([a.ok, a.code, a.reason], [false, 'tab-not-awake', ASLEEP], type); }
  assert.deepEqual(await untouched(), before);
});

await proof('a_window_that_never_answers_is_told_in_time_and_nothing_stays_held', 'tia-link.mjs askWindow ackTimer; spending workEnds', async () => {
  const R = await rig({ tabAck: 120 }), p = await connectedWithout(R);
  const w: any = await openLine({ port: R.localPort, path: LINK.path.local, protocols: [LINK.subprotocol, `${LINK.ticketPrefix}${await R.ticket()}`], headers: { Host: `127.0.0.1:${R.localPort}`, Origin: PAGE } });
  R.lines.push(w);
  const asked: string[] = [], answers: Record<string, any> = {};
  let at = 0;
  const look = () => { while (at < w.got.length) { const m = w.got[at++]; if (m.type !== 'tab.request') continue; const { requestId, kind } = m.body; asked.push(kind); if (answers[kind]) { w.send('tab.ack', { requestId }); w.send('tab.result', { requestId, ...answers[kind] }); } } };
  w.socket.on('data', () => queueMicrotask(look));
  w.send('hello', helloBody({ window: { id: 'window-asleep-0001', mind: true, visible: true, capabilities: [...TAB_CAPABILITIES] } }));
  await w.until((m: any) => m.type === 'welcome', 'welcome');
  const sync = async () => { const k = w.of('pong').length; w.send('ping'); await w.until(() => w.of('pong').length > k, 'pong'); };
  const rest = { schema: 'composer/1' }, c = createHash('sha256').update(canonicalJson(rest)).digest('hex');
  w.send('tab.publish', { type: 'composer', body: { contract: c, ...rest } }); await sync();
  const wake = async () => { w.send('tab.visible', { visible: true }); await sync(); };
  const spend = async () => { const s = await spendNow(p.link); return [s.spentUsd, s.heldUsd]; };
  for (const [type, body] of intentsFor(c)) {
    await wake(); const k = asked.length;
    const a = await p.link.send(type as never, body as never, newId());
    assert.deepEqual([a.ok, a.code, a.reason], [false, 'tab-not-awake', ASLEEP], type);
    assert.equal(asked.length, k + 1, `${type} did reach the window`);
    assert.deepEqual(await spend(), [0, 0]);
  }
  // It answers what the thing would cost, then freezes: what was held for it is let go.
  answers['work.quote'] = { ok: true, result: { usd: 0.2 } };
  for (const [type, body] of intentsFor(c).slice(0, 2)) {
    await wake(); const k = asked.length;
    const a = await p.link.send(type as never, body as never, newId());
    assert.deepEqual([a.ok, a.code, a.reason], [false, 'tab-not-awake', ASLEEP], `${type}, after the quote`);
    assert.deepEqual(asked.slice(k), ['work.quote', type]);
    assert.deepEqual(await spend(), [0, 0], 'nothing held');
  }
});
async function connectedWithout(R: any) {
  const device = await pairPhone(R), net: Net = { sent: [], got: [], incoming: null };
  const link = createPocketLink({ device, version: '1.0.0', host: 'mac.tailnet-1234.ts.net', secure: false, f: fetchFor(R), client: { WebSocketImpl: socketFor(R, net) as any, times: { backFirst: 20, backMost: 80 } } });
  closers.unshift(() => link.stop()); link.start();
  await until(() => link.view().line.state === 'ready', 'a phone on the line');
  return { device, link, net };
}

/* ── 6c. Zero-egress at the window itself ── */
await proof('the_windows_own_zero_egress_refuses_before_anything_is_sent', 'worldsDesk.ts shut zeroEgressBlocks', async () => {
  saveCloudPrefs({ zeroEgress: true });
  try {
    const calls = provider.calls.length, talks = spoken.length;
    for (const [type, b] of [['make', makeBody('x')], ['ask', askBody('x')]] as const) {
      const a = await desk.quote({ type, ...b }); assert.equal(a.code, 'zero-egress');
    }
    assert.equal((await desk.make(newId(), makeBody('x') as never, () => {})).code, 'zero-egress');
    assert.equal((await desk.ask(newId(), askBody('x') as never, () => {})).code, 'zero-egress');
    assert.deepEqual([provider.calls.length, spoken.length], [calls, talks]);
  } finally { saveCloudPrefs({ zeroEgress: false }); }
});

/* ── 7. Zero-egress at Home ── */
await proof('zero_egress_shuts_the_line_and_nothing_passes', 'tia-link.mjs enforceRemote/take; remote-tai.mjs authorize/takePicture', async () => {
  const R = await rig(), device = await pairPhone(R);
  const reached: string[] = [];
  const w: any = await openLine({ port: R.localPort, path: LINK.path.local, protocols: [LINK.subprotocol, `${LINK.ticketPrefix}${await R.ticket()}`], headers: { Host: `127.0.0.1:${R.localPort}`, Origin: PAGE } });
  R.lines.push(w);
  let at = 0;
  w.socket.on('data', () => queueMicrotask(() => { while (at < w.got.length) { const m = w.got[at++]; if (m.type !== 'tab.request') continue; const { requestId, kind } = m.body; reached.push(kind); w.send('tab.ack', { requestId }); w.send('tab.result', { requestId, ok: true, result: kind === 'gallery.open' ? { dataUri: OLD, name: 'x.png' } : { usd: 0.01 } }); } }));
  w.send('hello', helloBody({ window: { id: 'window-egress-0001', mind: true, visible: true, capabilities: [...TAB_CAPABILITIES] } }));
  await w.until((m: any) => m.type === 'welcome', 'welcome');
  const rest = { schema: 'composer/1' }, c = createHash('sha256').update(canonicalJson(rest)).digest('hex');
  w.send('tab.publish', { type: 'composer', body: { contract: c, ...rest } });
  const first = await handLine(R, device), pic = jpegBytes();
  const slot = await first.ask('look', { source: 'phone', for: 'composer', sha256: hashOf(pic), bytes: pic.length, type: 'image/jpeg', width: 4, height: 3 });
  const opened = await first.ask('gallery.open', { id: 'old-1' });
  assert.equal(slot.ok, true, JSON.stringify(slot)); assert.equal(opened.ok, true, JSON.stringify(opened));
  const tries: Array<[string, unknown]> = [['make', makeBody(c)], ['ask', askBody(c)], ['gallery.days', {}], ['look', { source: 'phone', for: 'composer', sha256: hashOf(pic), bytes: pic.length, type: 'image/jpeg', width: 4, height: 3 }]];
  const count = reached.length;
  let line = first;
  for (const [type, body] of tries) {
    R.zero(false); if (line.ended) line = await handLine(R, device);
    R.zero(true);   // nobody is told: the next message itself finds it
    const id = line.send(type, body);
    assert.equal((await line.closed).code, LINK.close.zeroEgress, type);
    assert.equal(line.of('ack').find((m: any) => m.body.id === id), undefined, `${type}: no answer`);
  }
  assert.equal(reached.length, count, 'the window heard none of it');
  await new Promise(r => setTimeout(r, 40));   // Home looks once more after the last line has ended (`egressLook`, 15 ms) and cuts whatever is open: a request made in that moment is reset, not answered
  assert.equal((await door(R, slot.result.url, { method: 'POST', body: pic, headers: { 'Content-Type': 'image/jpeg' } })).status, 503);
  assert.equal((await door(R, opened.result.url)).status, 503);
  const shut: any = await openLine({ port: R.port, headers: phoneHeaders() });
  assert.equal(shut.status, 503);
  R.zero(false);
  assert.equal((await door(R, slot.result.url, { method: 'POST', body: pic, headers: { 'Content-Type': 'image/jpeg' } })).status, 404, 'the old address does not come back');
  assert.equal((await door(R, opened.result.url)).status, 404);
});

/* ── 10. what a camera writes beside a picture ── */
await proof('without_notes_cuts_exif_iptc_and_comments_and_keeps_the_picture', 'pocket/camera.ts withoutNotes', async () => {
  const seg = (m: number, text: string) => { const b = Buffer.from(text); return Buffer.concat([Buffer.from([0xff, m, 0, b.length + 2]), b]); };
  const app0 = seg(0xe0, 'JFIF'), app1 = seg(0xe1, 'Exif-made-up-place'), app2 = seg(0xe2, 'ICC_PROFILE'), app13 = seg(0xed, 'Photoshop'), com = seg(0xfe, 'a note'), dqt = seg(0xdb, 'qq');
  const scan = Buffer.concat([seg(0xda, 'sh'), Buffer.from([1, 2, 0xff, 0x00, 0xff, 0xe1, 3, 0xff, 0xd9])]), soi = Buffer.from([0xff, 0xd8]);
  const out = Buffer.from(withoutNotes(new Uint8Array(Buffer.concat([soi, app0, app1, app2, app13, com, dqt, scan]))));
  assert.ok(out.equals(Buffer.concat([soi, app0, app2, dqt, scan])), out.toString('hex'));
  const png = new Uint8Array(bytesOf(OLD)); assert.ok(Buffer.from(withoutNotes(png)).equals(Buffer.from(png)), 'not a JPEG: as it was');
});

/* ── after the review of 625ff978 ── */
/** A paired phone whose answers are given up on soon, and whose way back can be held. */
async function phoneOn(R: any, name = 'iPhone') {
  const device = await pairPhone(R, name), net: Net = { sent: [], got: [], incoming: null }, back = { gate: null as Promise<void> | null }, plain = fetchFor(R);
  const f = (async (i: any, o: any) => { if (String(i) === LINK.path.remote) await back.gate; return plain(i, o); }) as typeof fetch;
  const link = createPocketLink({ device, version: '1.0.0', host: 'mac.tailnet-1234.ts.net', secure: false, f, client: { WebSocketImpl: socketFor(R, net) as any, times: { backFirst: 20, backMost: 60, answer: 250 } } });
  closers.unshift(() => link.stop()); link.start();
  await until(() => link.view().line.state === 'ready' && link.view().spend, 'a phone on the line');
  const away = async () => { let open!: () => void; back.gate = new Promise<void>(r => { open = r; }); await net.lines!.at(-1).cut(); await until(() => link.view().line.state !== 'ready', 'the line to drop'); return async () => { back.gate = null; open(); await until(() => link.view().line.state === 'ready', 'the line back'); }; };
  return { device, link, net, away, contract: () => link.view().composer!.contract };
}
/** A window written here: it answers what it is told to, and says what it is told to. */
async function scripted(R: any, answers: Record<string, unknown>, id = 'window-scripted-0001') {
  const line: any = await openLine({ port: R.localPort, path: LINK.path.local, protocols: [LINK.subprotocol, `${LINK.ticketPrefix}${await R.ticket()}`], headers: { Host: `127.0.0.1:${R.localPort}`, Origin: PAGE } });
  R.lines.push(line);
  let at = 0;
  line.socket.on('data', () => queueMicrotask(() => { while (at < line.got.length) { const m = line.got[at++]; if (m.type !== 'tab.request') continue; const { requestId, kind } = m.body; if (!answers[kind]) continue; line.send('tab.ack', { requestId }); line.send('tab.result', { requestId, ...(answers[kind] as object) }); } }));
  line.send('hello', helloBody({ window: { id, mind: true, visible: true, capabilities: [...TAB_CAPABILITIES] } }));
  await line.until((m: any) => m.type === 'welcome', 'welcome');
  line.publish = async (type: string, body: unknown) => { const k = line.of('pong').length; line.send('tab.publish', { type, body }); line.send('ping'); await line.until(() => line.of('pong').length > k, 'pong'); };
  return line;
}
const holdProvider = () => { let open!: () => void; const gate = new Promise<void>(r => { open = r; }); route = (url, init) => (url === '/v1/images/generations' ? gate.then(() => { route = null; return g.fetch(url, init); }) : null); return () => open(); };

const N = await rig();
await openWindow(N);
const A = await phoneOn(N, 'iPhone'), B = await phoneOn(N, 'Other iPhone');
const watcher = await handLine(N, await pairPhone(N, 'Watcher'));
const endedAtMac = (id: string) => watcher.until((m: any) => /\.done$/.test(m.type) && (m.body.makeId ?? m.body.askId) === id, `the Mac to end ${id}`);

await proof('a_lost_answer_is_unsure_until_home_says_and_is_never_a_second_charge', 'pocket/link.ts begin; state.ts asked/reconciled; client.ts works; tia-link.mjs worksOf', async () => {
  const P = A;
  // (a) Home took it; its answer was lost.
  let release = holdProvider(), id = newId();
  P.net.incoming = m => (m.type === 'ack' && m.body.id === id ? null : m);
  const calls = provider.calls.length;
  const a = await P.link.begin('make', makeBody(P.contract()), id);
  assert.equal(a.code, 'failed'); let w = P.link.view().works[id]!; assert.deepEqual([w.done, w.unsure, w.asking], [false, true, false]);
  let back = await P.away(); await back();
  assert.equal(P.net.got.filter(m => m.type === 'welcome').at(-1).body.works.find((x: any) => x.id === id).state, 'running');
  await until(() => !P.link.view().works[id]!.unsure, 'it to be known as running'); assert.equal(P.link.view().works[id]!.done, false);
  release(); w = await done(P.link, id); assert.equal(w.ok, true, w.line);
  // (b) It ended while he was away: the welcome alone ends it, with its pictures.
  release = holdProvider(); id = newId();
  P.net.incoming = m => (m.type === 'make.done' || (m.type === 'ack' && m.body.id === id) ? null : m);
  await P.link.begin('make', makeBody(P.contract()), id);
  back = await P.away(); release(); await endedAtMac(id); await back();
  w = await done(P.link, id); assert.equal(w.ok, true, w.line); assert.equal(w.pictures!.length, 1); assert.match(w.pictures![0]!.thumb!, /^data:image\//);
  assert.equal(provider.calls.length, calls + 2, 'each was made once');
  // (d) Another of his phones naming the same id learns nothing of it.
  const other = await handLine(N, await pairPhone(N, 'Third'), { works: [id] });
  assert.deepEqual(other.welcome.body.works, [{ id, state: 'unknown' }]); other.cut();
  // (c) It never got there.
  P.net.incoming = null; id = newId();
  P.net.outgoing = m => m.type !== 'make';
  const before = await untouched();
  assert.equal((await P.link.begin('make', makeBody(P.contract()), id)).code, 'failed'); assert.equal(P.link.view().works[id]!.unsure, true);
  back = await P.away(); P.net.outgoing = undefined; await back();
  w = await done(P.link, id); assert.deepEqual([w.ok, w.line], [false, 'It did not reach your Mac. Nothing was sent.']);
  assert.equal(provider.calls.length, before.calls);
});

await proof('stop_before_it_began_means_it_never_begins', 'tia-link.mjs stop/halted; pocket/link.ts halt', async () => {
  let open!: () => void, priced = 0; const gate = new Promise<void>(r => { open = r; });
  setWorldsDesk({ ...desk, quote: async b => { priced++; await gate; return desk.quote(b); } });
  try {
    const before = await untouched(), id = newId();
    const asking = A.link.send('make', makeBody(A.contract()), id);
    await until(() => priced, 'the quote to be asked');
    const s = await A.link.halt(id);
    assert.equal(s.ok, true, JSON.stringify(s)); assert.equal(s.result!.stopped, 'before it began');
    open(); const a = await asking;
    assert.deepEqual([a.ok, a.reason], [false, 'Stopped. Nothing was sent.']);
    assert.deepEqual(await untouched(), before);
  } finally { open(); setWorldsDesk(desk); }
  // One Home never began, while nobody knows whether it did: Stop ends it here.
  const id = newId(); A.net.outgoing = m => m.type !== 'make';
  await A.link.begin('make', makeBody(A.contract()), id); A.net.outgoing = undefined;
  assert.equal(A.link.view().works[id]!.unsure, true);
  assert.equal((await A.link.halt(id)).ok, true);
  const w = A.link.view().works[id]!; assert.deepEqual([w.done, w.stopped, w.line], [true, true, 'Stopped. Nothing was sent.']);
});

await proof('a_maker_that_had_it_and_failed_is_never_nothing', 'worldsMake.ts accepted (veo, wan); worldsDesk.ts make lost/booked', async () => {
  const veo = now.generate.models.find(m => m.provider === 'gemini' && m.model === 'veo-3.1-lite-generate-preview')!, wan = now.generate.models.find(m => m.model === 'wan2.7-t2v')!;
  makeKeys = { ...NO_KEYS, gemini: 'made-up-key', alibaba: { apiKey: 'made-up-key', config: {}, deployment: { region: 'ap-northeast-1', workspaceId: 'made-up', baseUrl: 'https://made-up.invalid' } } };
  const realTimeout = g.setTimeout; g.setTimeout = (f: any, ms?: number, ...a: any[]) => realTimeout(f, ms === 5000 ? 1 : ms, ...a);   // Veo's own pause between looks
  try {
    for (const m of [veo, wan]) for (const taken of [true, false]) {
      route = (url, init) => {
        const submit = /predictLongRunning|video-synthesis/.test(url);
        if (submit) return taken ? answerOf({ name: 'operations/made-up', output: { task_id: 'made-up-task' } }) : answerOf({ error: { message: 'made-up refusal' }, message: 'made-up refusal' }, 400);
        if (url.includes('/tasks/')) return answerOf({ message: 'made-up poll failure' }, 403);
        if (url.includes('operations/made-up')) return Promise.reject(new Error('made-up poll failure'));
        return null;
      };
      const booked = books.length, before = await spendNow(A.link), id = newId(), what = `${m.model}, ${taken ? 'taken' : 'refused at the door'}`;
      const a = await A.link.send('make', { contract: A.contract(), request: { provider: m.provider, model: m.model, prompt: 'a made-up clip', values: {} as never, sources: [] } }, id);
      assert.equal(a.ok, true, `${what}: ${JSON.stringify(a)}`);
      const w = await done(A.link, id), after = await spendNow(A.link);
      assert.equal(w.ok, false, what); near(after.heldUsd, 0, what);
      if (taken) {
        assert.equal(w.spentUsd, null, what);
        near(after.spentUsd - before.spentUsd, (a.result!.usd as number | undefined) ?? 0.25, `${what}: what was held`);
        assert.deepEqual(books.slice(booked), [{ provider: m.provider, model: m.model, usd: null }], what);
      } else { assert.equal(w.spentUsd, 0, what); near(after.spentUsd, before.spentUsd, what); assert.equal(books.length, booked, what); }
    }
  } finally { g.setTimeout = realTimeout; route = null; makeKeys = NO_KEYS; }
});

await proof('an_answer_nobody_can_price_settles_at_the_hold', 'worldsDesk.ts ask spend/known', async () => {
  try {
    for (const how of ['unknown-cost', 'no-receipt', 'ok'] as const) {
      speakHow = how;
      const before = await spendNow(A.link), id = newId(), a = await A.link.send('ask', askBody(A.contract()), id);
      assert.equal(a.ok, true, JSON.stringify(a));
      const w = await done(A.link, id), after = await spendNow(A.link); near(after.heldUsd, 0, how);
      if (how === 'ok') { near(w.spentUsd!, 0.0021, how); near(after.spentUsd - before.spentUsd, 0.0021, how); }
      else { assert.equal(w.spentUsd, null, how); near(after.spentUsd - before.spentUsd, a.result!.usd as number, `${how}: the hold, not 0`); }
    }
  } finally { speakHow = 'ok'; }
});

await proof('a_pin_is_counted_as_sent_opens_one_phone_and_pictures_go_to_one_phone', 'worldsGallery.ts phone/judging; tia-link.mjs asToldTo make.done', async () => {
  pinSet = true; resetGalleryLockForTests(); await loadGalleryLock(); freshDesk();
  let open!: () => void, reached = 0; lookGate = new Promise<void>(r => { open = r; }); looked = 0;
  const real = desk.gallery; setWorldsDesk({ ...desk, gallery: (k, b) => { if (k === 'unlock') reached++; return real(k, b); } });
  try {
    const all = Array.from({ length: 60 }, (_, i) => A.link.send('gallery.unlock', { pin: i === 30 ? PIN : String(1000 + i) }, newId()));
    await until(() => reached === 60, 'all sixty to reach the window');
    assert.ok(looked <= 5, `${looked} of 60 were looked at`);
    open(); const answers = await Promise.all(all);
    assert.equal(answers.filter(a => a.ok).length, 0, 'none opened it');
    assert.equal((await A.link.send('gallery.days', {})).code, 'locked');
  } finally { open(); lookGate = null; setWorldsDesk(desk); }
  freshDesk();
  assert.equal((await A.link.send('gallery.unlock', { pin: PIN })).ok, true);
  assert.equal((await A.link.send('gallery.days', {})).ok, true);
  assert.equal((await B.link.send('gallery.days', {})).code, 'locked', 'the other phone');
  assert.equal((await B.link.send('gallery.open', { id: 'old-1' })).code, 'locked');
  pinSet = false; resetGalleryLockForTests(); freshDesk();
  // What was made goes to the phone that asked: live, and when the other comes back for what it missed.
  for (const how of ['live', 'resumed'] as const) {
    const back = how === 'resumed' ? await B.away() : null, id = newId(), mark = B.net.got.length;
    await A.link.send('make', makeBody(A.contract()), id);
    assert.equal((await done(A.link, id)).pictures!.length, 1);
    await back?.();
    await until(() => B.net.got.slice(mark).some(m => m.type === 'make.done' && m.body.makeId === id), `the other phone to hear, ${how}`);
    if (back) assert.equal(B.link.view().line.resumed, 'delta');
    for (const m of B.net.got.slice(mark).filter(m => m.type === 'make.done' && m.body.makeId === id)) assert.deepEqual(m.body.pictures, [], how);
    assert.ok(!JSON.stringify(B.net.got.slice(mark)).includes('data:image/'), how);
  }
});

await proof('a_window_whose_line_breaks_keeps_its_work_and_the_end_counts_once', 'tia-link.mjs gone/welcome/noteEnd; desktopLink.ts ends', async () => {
  const drop = async () => { let open!: () => void; windowGate = new Promise<void>(r => { open = r; }); windowSockets.at(-1).close(); await until(() => N.link.view().windows === 0, 'the window’s line to drop'); return () => { windowGate = null; open(); }; };
  const release = holdProvider(), id = newId(), before = await spendNow(A.link), mark = A.net.got.length;
  const a = await A.link.send('make', makeBody(A.contract()), id); assert.equal(a.ok, true, JSON.stringify(a));
  const come = await drop();
  near((await spendNow(A.link)).heldUsd, PRICE, 'the hold stays'); assert.equal(A.link.view().works[id]?.done ?? false, false);
  const booked = books.length; release(); await until(() => books.length > booked, 'it to be made while the line is down');
  await idbGetAll('meta:'); await new Promise(r => setTimeout(r, 40));   // said while nobody hears
  near((await spendNow(A.link)).heldUsd, PRICE, 'still held');
  come(); await until(() => N.link.view().windows === 1, 'the window back');
  const w = await done(A.link, id); assert.equal(w.ok, true, w.line); near(w.spentUsd!, 0.03, 'the real cost');
  const again = await drop(); again(); await until(() => N.link.view().windows === 1 && desktopLink().status.state === 'ready', 'back once more');
  await A.link.send('spend', {});
  const after = await spendNow(A.link); near(after.heldUsd, 0, 'nothing held'); near(after.spentUsd - before.spentUsd, 0.03, 'once');
  assert.equal(A.net.got.slice(mark).filter(m => m.type === 'make.done' && m.body.makeId === id).length, 1, 'told once');
});

await proof('a_window_that_does_not_come_back_is_lost_after_the_wait', 'tia-link.mjs gone windowBack/workLost', async () => {
  const R = await rig({ windowBack: 400 }), rest = { schema: 'composer/1' }, c = createHash('sha256').update(canonicalJson(rest)).digest('hex');
  const w = await scripted(R, { 'work.quote': { ok: true, result: { usd: 0.2 } }, make: { ok: true } });
  await w.publish('composer', { contract: c, ...rest });
  const p = await phoneOn(R), id = newId();
  assert.equal((await p.link.send('make', makeBody(c), id)).ok, true);
  w.cut(); await until(() => R.link.view().windows === 0, 'the line to drop');
  near((await spendNow(p.link)).heldUsd, 0.2, 'waited for');
  const x = await done(p.link, id); assert.deepEqual([x.ok, x.spentUsd], [false, null]);
  const s = await spendNow(p.link); near(s.heldUsd, 0, 'nothing held'); near(s.spentUsd, 0.2, 'counted as held');
});

await proof('a_phones_own_brain_sees_as_the_macs_list_says_now', 'link-rules.mjs phoneBrain/brainsFor; mindSide.ts brainsNow', async () => {
  const id = 'paid:claude-made-up', old = { to: 'Made-up paid', ready: true }, moved = { to: 'nobody now', ready: false, why: 'Made-up reason.' };
  const raw = { id, name: 'Made-up paid', choice: { model: 'claude-made-up', level: 'high', maxOutput: 100 }, sees: old };
  assert.equal((phoneBrain(raw) as any).sees, undefined);
  const R = await rig();
  const list = (sees: unknown) => ({ chosen: { id: 'local', name: 'Local', paid: false }, sees: { to: 'Local', ready: true }, list: [{ id, name: 'Made-up paid', paid: true, sees }] });
  const w = await scripted(R, { 'brain.pick': { ok: true, result: { phone: raw } } });
  await w.publish('brains', list(old));
  const p = await phoneOn(R);
  const a = await p.link.send('brain.pick', { brain: id }); assert.equal(a.ok, true, JSON.stringify(a));
  await until(() => p.link.view().brains?.chosen.yours, 'its own brain'); assert.deepEqual(p.link.view().brains!.sees, old);
  await w.publish('brains', list(moved));
  await until(() => p.link.view().brains!.sees?.ready === false, `what the Mac says now: ${JSON.stringify(p.link.view().brains!.sees)}`);
  assert.deepEqual(p.link.view().brains!.sees, moved);
  setPaidBrainAllowed(true);
  const paid = brainsNow('qwen-apple').list.filter(b => b.paid);
  assert.ok(paid.length); assert.ok(paid.every(b => b.sees && typeof b.sees.to === 'string'), 'the mind says where each paid one would look');
});

await proof('sixteen_pictures_for_a_composer_48_mb_in_all_and_she_takes_one', 'link-look.mjs EACH/LOOK_HELD_BYTES; tia-link.mjs spending looks.take', async () => {
  const at = (bytes: Buffer, to: 'her' | 'composer', size = bytes.length) => A.link.send('look', { source: 'phone', for: to, sha256: hashOf(bytes), bytes: size, type: 'image/jpeg', width: 4, height: 3 });
  const send = (url: string, b: Buffer) => door(N, url, { method: 'POST', body: b, headers: { 'Content-Type': 'image/jpeg' } });
  const one = jpegBytes([], 'for-her-1'), two = jpegBytes([], 'for-her-2');
  const h1 = await at(one, 'her'), h2 = await at(two, 'her'); assert.equal(h1.ok && h2.ok, true);
  assert.equal((await send(h1.result!.url as string, one)).status, 404, 'she takes one');
  const pics = Array.from({ length: 16 }, (_, i) => jpegBytes([], `source-${i}`)), urls: string[] = [];
  for (const p of pics) { const a = await at(p, 'composer'); assert.equal(a.ok, true, JSON.stringify(a)); urls.push(a.result!.url as string); }
  const ids: string[] = [];
  for (let i = 0; i < 16; i++) { const r = await send(urls[i]!, pics[i]!); assert.equal(r.status, 202, `picture ${i}: ${JSON.stringify(r.json)}`); ids.push(r.json.picture); }
  const many = now.generate.models.find(m => m.controls && m.provider === 'openai' && m.sources!.max >= 16)!;
  let parts = 0;
  route = (url, init) => (url === '/openai/v1/images/edits' ? (parts = (init.body as FormData).getAll('image[]').length, answerOf({ data: [{ b64_json: MADE.split(',')[1] }] })) : null);
  try {
    const id = newId(), a = await A.link.send('make', { contract: A.contract(), request: { provider: many.provider, model: many.model, prompt: 'made-up', values: {} as never, sources: ids.map(picture => ({ picture })) } }, id);
    assert.equal(a.ok, true, JSON.stringify(a)); const w = await done(A.link, id); assert.equal(w.ok, true, w.line); assert.equal(parts, 16);
  } finally { route = null; }
  const big = 6 * 1024 * 1024;
  for (let i = 0; i < 8; i++) assert.equal((await B.link.send('look', { source: 'phone', for: 'composer', sha256: hashOf(pics[i]!), bytes: big, type: 'image/jpeg', width: 4, height: 3 })).ok, true, `${i + 1} of 6 MB`);
  const over = await B.link.send('look', { source: 'phone', for: 'composer', sha256: hashOf(pics[8]!), bytes: big, type: 'image/jpeg', width: 4, height: 3 });
  assert.equal(over.ok, false); assert.match(over.reason!, /too large together/);
});

/* Last: an original over the line's size. */
const HUGE = `data:image/png;base64,${bytesOf(OLD).toString('base64')}${'A'.repeat(LINK.maxLocalMessageBytes)}`;
await idbPut('meta:huge', JSON.stringify(rec('huge', T0 + DAY))); await idbPut('thumb:huge', OLD); await idbPut('out:huge', HUGE);
await proof('an_original_too_large_for_the_line_goes_smaller_and_says_so', 'worldsGallery.ts open large', async () => {
  await until(async () => ((await A.link.send('gallery.redo', { id: 'huge' })).ok), 'the record');
  const small = picture(2, 48, 32), plain = document.createElement;
  document.createElement = ((tag: string, o?: any) => (tag === 'canvas' ? { width: 0, height: 0, getContext: () => ({ drawImage() {} }), toDataURL: () => small } : plain(tag, o))) as typeof document.createElement;
  try {
    const a = await A.link.send('gallery.open', { id: 'huge', full: true });
    assert.equal(a.ok, true, JSON.stringify(a)); assert.equal(a.result!.whole, false);
    assert.ok((await door(N, a.result!.url as string)).bytes.equals(bytesOf(small)));
  } finally { document.createElement = plain; }
});
await proof('an_original_too_large_with_no_canvas_is_refused_in_words', 'worldsGallery.ts open large; idb.ts makeThumbnail fallback', async () => {
  let closed: number | null = null; windowSockets.at(-1).addEventListener('close', (e: any) => { closed = e.code; });
  const a = await A.link.send('gallery.open', { id: 'huge', full: true });
  await new Promise(r => setTimeout(r, 30));
  assert.equal(closed, null, `the window’s line was closed (${closed}) by a message too large for it; the phone heard ${a.code}`);
  assert.equal(a.ok, false); assert.equal(a.code, 'refused', `${a.code}: ${a.reason}`); assert.match(a.reason!, /too large/);
});
watcher.cut();

assert.deepEqual(stray.filter(u => !u.startsWith('/launcher/')), [], `no other request left: ${stray}`);
for (const c of closers) await c();
endWindow?.(); desk.close(); setWorldsDesk(null);
await act(async () => root.unmount());
for (const d of dirs) rmSync(d, { recursive: true, force: true });
finishEvidenceSuite();
process.exit(process.exitCode ?? 0);
