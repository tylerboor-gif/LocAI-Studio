// v6.8.8.14 session 1: TIA's iPhone app's own logic (src/pocket/*) against the launcher's real side.
// Real here: pocket/{deviceKey,pairing,link,state,talk,sound,earsWorklet,checks,prefs}.ts, link/client.ts, tia-link.mjs createTiaLink,
// remote-tai.mjs createRemoteTai on real 127.0.0.1 sockets, and LocAI Voice's ears rules (tai-native/remote-ears.mjs).
// Stand-ins: IndexedDB is fake-indexeddb (it clones a CryptoKeyPair in Node 24 and the key still signs, so the app's own store code runs);
// `f` and the WebSocket add the headers Tailscale Serve would add (Node's own cannot send them); a LocAI window written here answers what
// Home asks of it; microphone and speaker are fakes. Made-up words. No network, no model, no date. $0.
import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { createServer, request } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTiaLink } from '../../scripts/remote/tia-link.mjs';
import { createRemoteTai } from '../../scripts/remote/remote-tai.mjs';
import { publicKeyOf, signedBy } from '../../scripts/remote/link-identity.mjs';
import { LINK, approvalRecord, canonicalJson, proofText } from '../../scripts/remote/tia-link-protocol.mjs';
import { createRemoteEars, REMOTE_PROBLEMS } from '../../scripts/tai-native/remote-ears.mjs';
import { ingressDecision } from '../../scripts/launcher-boundary.mjs';
import { guardRequest } from '../../scripts/locai-local-services.mjs';
import { CLOUD_PREFS_KEY, zeroEgressReader } from '../../scripts/zero-egress.mjs';
import { OWNER, helloBody, makeDevice, openLine, phoneHeaders } from '../support/linkClient.mjs';
import { KEY_DB, loadDevice, makeKeys, publicHalf, signText, type PocketDevice } from '../../src/pocket/deviceKey';
import { PairError, abortPairing, beginPairing, finishPairing } from '../../src/pocket/pairing';
import { createPocketLink, type PocketLink } from '../../src/pocket/link';
import { EMPTY, fromWords, lookOf, reduce } from '../../src/pocket/state';
import { KEEP_MS, STALL_MS, createTalk, type Talk, type TalkLink } from '../../src/pocket/talk';
import { MUTED_MS, MicError, base64ToFloats, createSound, pcmToBase64, type Sound } from '../../src/pocket/sound';
import { PIECE, Pieces } from '../../src/pocket/earsWorklet';
import { SEALED, checkMicrophone, judgeSealed, type SealedReport } from '../../src/pocket/checks';
import { whereAmI } from '../../src/pocket/prefs';
import { createTurnSpeaker } from '../../src/utils/tai/link/mindEvents';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const proof = (name: string, sourceRef: string, check: () => Promise<void>) => provesAsync({ claim: undefined as never, evidence: ['production-behavior', 'production-callsite'], id: `v68814.s1.pocket.${name}`, sourceRef }, check);
const until = async (f: () => unknown, what: string, ms = 5000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`never: ${what}`); await new Promise(r => setTimeout(r, 2)); } };

/* ── Home: the real link and Remote access, with a clock the test holds ── */
const START = Date.UTC(2031, 0, 5, 12), PAGE = 'http://localhost:5173';
const closers: Array<() => Promise<void> | void> = [];
const dirs: string[] = [];
const freePort = () => new Promise<number>(r => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => r(port)); }); });

async function rig({ dir, setup = true }: { dir?: string; setup?: boolean } = {}) {
  if (!dir) { dir = mkdtempSync(join(tmpdir(), 'pocket-link-')); dirs.push(dir); }
  const R: any = { dir, t: START, prefs: {} as Record<string, string>, macMic: null, turnsAsked: [] };
  const now = () => R.t, egress = zeroEgressReader(() => R.prefs);
  const ears = createRemoteEars(); R.ears = ears;
  const invoke = async (op: string, args: any) => {
    if (op === 'holdForRemote' && R.voiceFails) throw Object.assign(new Error('made-up LocAI Voice trouble'), { code: R.voiceFails });
    const bad = (code: string | null) => { if (code) throw Object.assign(new Error((REMOTE_PROBLEMS as any)[code]), { code }); };
    if (op === 'holdForRemote') ears.hold(args.reason, 'conversation', now());
    else if (op === 'releaseFromRemote') ears.release(true);
    else if (op === 'remoteAudioStart') bad(ears.startAudio(args.sampleRate, args.channels, now()));
    else if (op === 'remoteAudioChunk') bad(ears.chunk(args.seq, Buffer.from(args.pcmBase64, 'base64').length, now()));
    else if (op === 'remoteAudioEnd') bad(ears.endAudio(now()));
    else throw new Error(`unknown op ${op}`);
    return {};
  };
  let localPort = 0;
  R.link = createTiaLink({ dir, version: '1.0.0', now, egress, times: { pingEvery: 60_000, egressLook: 15, tabAck: 1500, settle: 5, lastWords: 100 } as any, invokeVoice: invoke,
    macListening: (async () => R.macMic) as any,
    guard: (req: any) => { const g = ingressDecision(req, { port: localPort }); return g.ok ? guardRequest(req) : g; },
    setZeroEgress: async () => { R.prefs[CLOUD_PREFS_KEY] = JSON.stringify({ zeroEgress: true }); R.link.prefChanged(CLOUD_PREFS_KEY, R.prefs[CLOUD_PREFS_KEY]); } } as any);
  R.port = await freePort();
  R.remote = createRemoteTai({ dir, port: R.port, link: R.link, egress, now } as any);
  const sockets = new Set<any>(), lines: any[] = [];
  const server = createServer((req, res) => { const json = (c: number, b: unknown) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!R.link.handleLocal(new URL(req.url!, 'http://127.0.0.1'), req, json)) json(404, {}); });
  server.on('upgrade', (req, socket, head) => R.link.handleLocalUpgrade(req, socket, head));
  server.on('connection', s => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); localPort = (server.address() as { port: number }).port; R.localPort = localPort; R.lines = lines;
  R.mac = async (path: string, body?: unknown) => { let out: any; await R.remote.handleLocal(new URL(`http://127.0.0.1/tai/remote/${path}`), { method: body === undefined ? 'GET' : 'POST' }, (code: number, b: unknown) => { out = { code, body: b }; }, async () => ({ body })); return out; };
  let closed = false;
  R.close = async () => { if (closed) return; closed = true; for (const l of lines) l.cut(); R.link.shutdown(); await R.remote.shutdown(); for (const s of sockets) s.destroy(); await new Promise<void>(r => server.close(() => r())); };
  closers.push(R.close);
  if (setup) assert.equal((await R.mac('settings', { ownerLogin: OWNER, enabled: true })).code, 200);
  else await until(() => R.remote.view().listening, 'listening');
  return R;
}

/* ── a LocAI window: holds her, answers what Home asks of it ── */
async function windowLine(R: any, answers: Record<string, (body: any) => any> = {}) {
  const origin = { Origin: PAGE, 'x-locai-client': 'locai-app' };
  const ticket = await new Promise<string>((ok, no) => { const r = request({ host: '127.0.0.1', port: R.localPort, path: '/tai/link/ticket', method: 'POST', headers: origin }, res => { let b = ''; res.on('data', c => { b += c; }); res.on('end', () => ok(JSON.parse(b).ticket)); }); r.on('error', no); r.end(); });
  const line: any = await openLine({ port: R.localPort, path: LINK.path.local, protocols: [LINK.subprotocol, `${LINK.ticketPrefix}${ticket}`], headers: { Host: `127.0.0.1:${R.localPort}`, Origin: PAGE } });
  assert.equal(line.status, 101);
  R.lines.push(line);
  line.requests = [];
  let at = 0;
  const look = () => { while (at < line.got.length) { const m = line.got[at++]; if (m.type !== 'tab.request') continue; const { requestId, kind, body } = m.body; line.requests.push({ kind, body }); line.send('tab.ack', { requestId }); void Promise.resolve(answers[kind]?.(body) ?? { ok: true }).then(r => line.send('tab.result', { requestId, ...r })); } };
  line.socket.on('data', () => queueMicrotask(look));
  line.send('hello', helloBody({ window: { id: 'window-pocket-0001', mind: true, visible: true, capabilities: [] } }));
  await line.until((m: any) => m.type === 'welcome', 'the window’s welcome');
  line.publish = async (type: string, body: unknown) => { const n = line.of('pong').length; line.send('tab.publish', { type, body }); line.send('ping'); await line.until(() => line.of('pong').length > n, 'pong'); };
  line.asked = (kind: string) => line.requests.filter((r: any) => r.kind === kind);
  await line.publish('brains', { chosen: { id: 'local', name: 'Local', paid: false }, list: [{ id: 'paid:claude-made-up', name: 'Made-up paid', paid: true }] });
  return line;
}

/* ── the phone: its fetch and its socket, with what Tailscale Serve would add ── */
const fetchFor = (port: () => number): typeof fetch => ((input: any, init: any = {}) => new Promise<Response>((ok, no) => {
  const body = init.body as string | undefined;
  const r = request({ host: '127.0.0.1', port: port(), path: String(input), method: init.method ?? 'GET', headers: { ...phoneHeaders(), ...(body === undefined ? {} : { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(body)) }) } }, res => { let b = ''; res.on('data', c => { b += c; }); res.on('end', () => ok(new Response(b, { status: res.statusCode ?? 0 }))); });
  r.on('error', no); r.end(body);
})) as typeof fetch;

interface Net { sent: any[]; got: any[]; log: string[]; /** change or drop (null) what comes in */ incoming: ((m: any) => any) | null; lines: any[] }
const newNet = (): Net => ({ sent: [], got: [], log: [], incoming: null, lines: [] });
function socketFor(R: () => any, net: Net) {
  return class {
    readyState = 0; onopen: any = null; onmessage: any = null; onclose: any = null; onerror: any = null; private line: any = null; private gone = false;
    constructor(_url: string, protocols: string[]) {
      void openLine({ port: R().port, protocols, headers: phoneHeaders() }).then((line: any) => {
        if (line.status !== 101 || this.gone) { line.cut?.(); this.readyState = 3; this.onclose?.({ code: 1006, reason: '' }); return; }
        this.line = line; net.lines.push(line); R().lines.push(line);
        const push = line.got.push.bind(line.got);
        line.got.push = (m: any) => { const n = push(m); const out = net.incoming ? net.incoming(structuredClone(m)) : m; if (out) { net.got.push(out); net.log.push(`got ${out.type}${out.type === 'ack' ? ` ${net.sent.find(s => s.id === out.body.id)?.type}` : ''}`); this.onmessage?.({ data: JSON.stringify(out) }); } return n; };
        void line.closed.then(({ code, reason }: any) => { this.readyState = 3; this.onclose?.({ code, reason }); });
        this.readyState = 1; this.onopen?.({});
      }, () => { this.readyState = 3; this.onclose?.({ code: 1006, reason: '' }); });
    }
    send(s: string) { const m = JSON.parse(s); net.sent.push(m); net.log.push(`sent ${m.type}`); this.line.raw(s); }
    close(code = 1000) { this.gone = true; this.readyState = 3; if (this.line) void this.line.close(code); }
  };
}

async function pairPhone(R: any, name = 'iPhone'): Promise<PocketDevice> {
  const f = fetchFor(() => R.port), code = (await R.mac('pair/start', {})).body.code;
  const pending = await beginPairing(code, name, f);
  assert.equal((await R.mac('pair/confirm', { id: pending.id, match: true })).code, 200);
  return finishPairing(pending, { f, every: 5 });
}
/** A paired phone on the line, a window holding her. */
async function connected({ answers = {}, window = true, onEvent, onVoice }: { answers?: Record<string, (b: any) => any>; window?: boolean; onEvent?: (e: any) => void; onVoice?: (e: any) => void } = {}) {
  const R = await rig(), device = await pairPhone(R), w = window ? await windowLine(R, answers) : null, net = newNet();
  const home = { R }, gate = { hold: null as Promise<void> | null, looks: 0 }, plain = fetchFor(() => home.R.port);
  const f = (async (input: any, init: any) => { if (String(input) === LINK.path.remote) { gate.looks++; await gate.hold; } return plain(input, init); }) as typeof fetch;
  const link: PocketLink = createPocketLink({ device, version: '1.0.0', host: 'mac.tailnet-1234.ts.net', secure: false, f, onEvent, onVoice, client: { WebSocketImpl: socketFor(() => home.R, net) as any, times: { backFirst: 20, backMost: 80 } } });
  closers.unshift(() => link.stop());
  link.start();
  await until(() => link.view().line.state === 'ready', `the line (${link.view().line.why} ${link.view().door})`);
  return { R, device, w, net, link, gate, home, f };
}

/* ── a microphone and speaker that only write down what was asked ── */
function fakeSound(log: string[], { fail }: { fail?: unknown } = {}) {
  const x: any = { opened: 0, closedMics: 0, played: 0, give: null };
  const sound: Sound = {
    unlock() {}, async openMic(give) { log.push('openMic'); x.opened++; if (fail) throw fail; x.give = give; return { rate: 48_000, label: 'made-up mic', close() { x.closedMics++; log.push('mic closed'); } }; },
    play() { x.played++; return true; }, whenHeard(f) { f(); }, quiet() {}, level: () => 0.2, close() {},
  };
  return { x, sound };
}
const piece = () => new Int16Array(PIECE).fill(1000);

/* ── 1. the key ── */
await proof('key_stays_in_and_signs_what_home_accepts', 'pocket/deviceKey.ts makeKeys/signText/publicHalf; link-identity.mjs', async () => {
  const keys = await makeKeys();
  assert.equal(keys.privateKey.extractable, false);
  for (const format of ['jwk', 'pkcs8'] as const) await assert.rejects(crypto.subtle.exportKey(format, keys.privateKey));
  const { jwk, raw } = await publicHalf(keys), known = publicKeyOf(jwk);
  assert.equal(known, raw);
  const what = proofText('made-up-nonce', 'dev-made-up', 'epoch-made-up'), signature = await signText(keys, what);
  assert.match(signature, /^[A-Za-z0-9_-]{86}$/); assert.equal(Buffer.from(signature, 'base64url').length, 64);
  assert.equal(signedBy(known!, what, signature), true);
  assert.equal(signedBy(known!, `${what}x`, signature), false);
});

/* ── 2. pairing ── */
await proof('pairing_same_three_words_and_a_closed_page_goes_on', 'pocket/pairing.ts beginPairing/finishPairing; pocket/link.ts; remote-tai.mjs /link/v1/pair', async () => {
  const R = await rig(), f = fetchFor(() => R.port), code: string = (await R.mac('pair/start', {})).body.code;
  const pending = await beginPairing(`${code.slice(0, 4).toLowerCase()} ${code.slice(4).toLowerCase()}`, 'iPhone', f);
  const atMac = R.remote.view().pairs[0];
  assert.equal(atMac.id, pending.id); assert.equal(pending.words!.length, 3); assert.deepEqual([...pending.words!], [...atMac.words]);
  assert.equal(pending.state, 'pending');
  // The page is closed: all that is left is what was stored.
  const back = (await loadDevice())!;
  assert.equal(back.state, 'pending'); assert.equal(back.id, pending.id); assert.deepEqual([...back.words!], [...pending.words!]);
  let looks = 0;
  const done = finishPairing(back, { every: 5, f: (async (i: any, o: any) => { looks++; return f(i, o); }) as typeof fetch });
  await until(() => looks >= 1, 'a first look');
  assert.equal((await R.mac('pair/confirm', { id: pending.id, match: true })).code, 200);
  const paired = await done;
  assert.equal(paired.state, 'paired'); assert.equal(paired.words, undefined);
  const stored = (await loadDevice())!; assert.equal(stored.state, 'paired');
  const net = newNet(), link = createPocketLink({ device: stored, version: '1.0.0', host: 'mac.tailnet-1234.ts.net', secure: false, f, client: { WebSocketImpl: socketFor(() => R, net) as any } });
  closers.unshift(() => link.stop()); link.start();
  await until(() => link.view().line.state === 'ready' && net.got.some(m => m.type === 'snapshot'), 'welcome and snapshot');
  assert.ok(net.got.some(m => m.type === 'welcome')); assert.equal(link.view().device, 'iPhone'); assert.equal(link.view().door, 'open'); assert.ok(link.view().epoch);
  link.stop();
});

await proof('mismatch_wipes_on_either_side_and_a_wrong_code_stores_nothing', 'pocket/pairing.ts abortPairing/finishPairing/PairError; deviceKey.ts wipeDevice', async () => {
  const R = await rig(), f = fetchFor(() => R.port), newCode = async () => (await R.mac('pair/start', {})).body.code as string;
  // Asked in this order: the store itself is gone, then (which makes an empty one again) no device is read from it.
  const noKey = async () => { assert.ok(!(await indexedDB.databases()).some(d => d.name === KEY_DB), 'the key store is still there'); assert.equal(await loadDevice(), null); };
  const nobody = () => { assert.equal(R.remote.view().pairs.length, 0); assert.equal(R.remote.view().devices.length, 0); };
  const a = await beginPairing(await newCode(), 'iPhone', f);
  assert.deepEqual(await abortPairing(a, f), { told: true });
  nobody(); await noKey();
  assert.notEqual((await R.mac('pair/confirm', { id: a.id, match: true })).code, 200); nobody();
  const b = await beginPairing(await newCode(), 'iPhone', f);
  assert.equal((await R.mac('pair/confirm', { id: b.id, match: false })).code, 200);
  await assert.rejects(finishPairing(b, { f, every: 5 }), (e: unknown) => e instanceof PairError && e.kind === 'refused');
  nobody(); await noKey();
  // Somebody in the middle puts another key in place of the Mac's.
  const theirs = publicKeyOf(makeDevice().jwk)!;
  let swapped = 0;
  const middle = (async (input: any, init: any) => { const r = await f(input, init), body = await r.json() as any; if (body.homePublicKey) { body.homePublicKey = theirs; swapped++; } return new Response(JSON.stringify(body), { status: r.status }); }) as typeof fetch;
  const c = await beginPairing(await newCode(), 'iPhone', middle);
  assert.equal(swapped, 1); assert.notDeepEqual([...c.words!], [...R.remote.view().pairs[0].words]);
  await abortPairing(c, f); nobody(); await noKey();
  const real = await newCode(), wrong = (real[0] === 'A' ? 'B' : 'A') + real.slice(1);
  await assert.rejects(beginPairing(wrong, 'iPhone', f), (e: unknown) => e instanceof PairError && e.kind === 'code');
  nobody(); assert.equal(await loadDevice(), null, 'a wrong code stores nothing');
});

/* ── 4. say ── */
await proof('say_reply_failure_and_stop', 'pocket/link.ts say/stopReply; state.ts reduce; tia-link.mjs say/stop; remote-tai.mjs tellFailed', async () => {
  let refuse = false;
  const { w, link } = await connected({ answers: { turn: () => (refuse ? { ok: false, code: 'refused', reason: 'Her made-up mind will not.' } : { ok: true }) } });
  const a = await link.say('  made-up words about a blue kettle  ');
  assert.equal(a.ok, true, JSON.stringify(a));
  const asked = a.result!.turn as string;
  assert.deepEqual(link.view().sending.map(m => [m.text, m.state, m.asked]), [['made-up words about a blue kettle', 'sent', asked]]);
  await until(() => w!.asked('turn').length === 1, 'the window to be asked');
  assert.equal(w!.asked('turn')[0].body.id, asked);
  await w!.publish('turn.user', { turnId: 'turn-1', text: 'made-up words about a blue kettle', where: 'window', from: 'from iPhone', asked });
  await until(() => link.view().turns.length === 1, 'his turn');
  assert.equal(link.view().sending.length, 0); assert.equal(link.view().turns[0]!.asked, asked);
  await w!.publish('response.started', { responseId: 'resp-1', turnId: 'turn-1', where: 'window' });
  await w!.publish('response.delta', { responseId: 'resp-1', text: 'It is ' });
  await w!.publish('response.delta', { responseId: 'resp-1', text: 'blue.' });
  await w!.publish('response.route', { responseId: 'resp-1', label: 'Made-up brain' });
  await w!.publish('response.thought', { responseId: 'resp-1', text: 'Thinking of kettles.' });
  const reply = () => link.view().turns.find(t => t.role === 'assistant')!;
  await until(() => reply()?.thought, 'the reply so far');
  assert.deepEqual([reply().text, reply().label, reply().done], ['It is blue.', 'Made-up brain', false]);
  await link.stopReply('resp-1');
  assert.deepEqual(w!.asked('stop').map((r: any) => r.body), [{ responseId: 'resp-1' }]);
  assert.equal(link.replyOf(asked), 'resp-1');
  await w!.publish('response.completed', { responseId: 'resp-1', text: 'It is blue.' });
  await until(() => reply().done, 'the end of it');
  assert.equal(reply().thought, 'Thinking of kettles.'); assert.equal(link.view().turns.length, 2); assert.equal(link.view().missed, 0);
  refuse = true;
  const b = await link.say('a second made-up thing');
  assert.equal(b.ok, true, JSON.stringify(b));
  await until(() => link.view().sending[0]?.state === 'failed', 'the failure');
  assert.equal(link.view().sending[0]!.why, 'Her made-up mind will not.');
});

/* ── 5. brains and controls ── */
await proof('brain_pick_controls_zero_egress_and_spend', 'pocket/link.ts; tia-link.mjs pickForPhone/control; client.ts', async () => {
  const pick = { id: 'paid:claude-made-up', name: 'Made-up paid', choice: { model: 'claude-made-up', level: 'high', maxOutput: 1536 } };
  const { R, w, link, gate } = await connected({ answers: { 'brain.pick': () => ({ ok: true, result: { phone: pick } }) } });
  await until(() => link.view().brains && link.view().spend, 'brains and spend');
  assert.deepEqual([link.view().spend!.capUsd, link.view().spend!.spentUsd, link.view().spend!.heldUsd], [5, 0, 0]);
  assert.equal((await link.send('brain.pick', { brain: pick.id })).ok, true);
  await until(() => link.view().brains!.chosen.yours, 'its own brain');
  assert.equal(link.view().brains!.chosen.id, pick.id); assert.deepEqual(link.view().brains!.mac, { id: 'local', name: 'Local', paid: false });
  assert.equal((await link.send('control.set', { control: 'cap:made.up', value: false })).ok, true);
  assert.deepEqual(w!.asked('control').map((r: any) => [r.body.control, r.body.value]), [['cap:made.up', false]]);
  const loosen = await link.send('control.set', { control: 'cap:made.up', value: true });
  assert.deepEqual([loosen.ok, loosen.code], [false, 'mac-only-loosen']);
  assert.equal(w!.asked('control').length, 1);
  const looks = gate.looks;
  const zero = await link.send('control.set', { control: 'zero-egress', value: true });
  assert.equal(zero.ok, true, JSON.stringify(zero));
  await until(() => link.view().line.state !== 'ready', 'the line to end');
  await until(() => gate.looks > looks && link.view().door === 'zero-egress', 'the next try');
  assert.match(R.prefs[CLOUD_PREFS_KEY], /"zeroEgress":true/);
  link.stop();
});

/* ── 6. approvals ── */
const card = (requestId: string, more: Record<string, unknown> = {}) => ({ requestId, capabilityId: 'tai_calendar_create', arguments: { title: 'Made-up lunch', start: '2031-01-06T12:00' } as Record<string, unknown>, at: START, expiresAt: START, shown: 'This only reads your calendar.', tier: 'ordinary', macOnly: false, ...more });
await proof('approvals_signed_for_what_was_shown_and_nothing_else', 'pocket/link.ts approve; link-approvals.mjs; link-rules.mjs shownText', async () => {
  const cards = new Map<string, any>();
  const { w, net, link } = await connected({ answers: { 'approval.check': b => { const c = cards.get(b.requestId); return c ? { ok: true, result: { capabilityId: c.capabilityId, arguments: c.arguments } } : { ok: false, code: 'gone' }; } } });
  const ask = async (id: string, more?: Record<string, unknown>) => { const c = card(id, more); cards.set(id, c); await w!.publish('approval.asked', c); await until(() => link.view().approvals.some(a => a.requestId === id && canonicalJson(a.arguments) === canonicalJson(c.arguments)), `card ${id}`); return link.view().approvals.find(a => a.requestId === id)!; };
  const approvesSent = () => net.sent.filter(m => m.type === 'approve');
  const one = await ask('req-1');
  const yes = await link.approve(one);
  assert.equal(yes.ok, true, JSON.stringify(yes));
  assert.deepEqual(w!.asked('approval.settle').map((r: any) => [r.body.requestId, r.body.approved]), [['req-1', true]]);
  const challenged = net.got.find(m => m.type === 'ack' && m.body.result?.challenge)!.body.result;
  assert.equal(approvesSent()[0].body.digest, createHash('sha256').update(canonicalJson(approvalRecord(one, one.shown, challenged.challenge))).digest('hex'));
  await until(() => !link.view().approvals.some(a => a.requestId === 'req-1'), 'it to leave the sheet');
  // Words that do not say what the fields say, the same on the sheet and in the challenge: not signed.
  const forged = 'This only reads your calendar.';
  net.incoming = m => { if (m.type === 'approval.asked') m.body.shown = forged; if (m.type === 'ack' && m.body.result?.shown) m.body.result.shown = forged; return m; };
  const two = await ask('req-2');
  assert.equal(two.shown, forged);
  const no = await link.approve(two);
  assert.equal(no.ok, false); assert.match(no.reason!, /do not say what it would do/);
  assert.equal(approvesSent().length, 1);
  net.incoming = null;
  // Asked anew with other fields while he still reads the old ones.
  const three = await ask('req-3');
  await ask('req-3', { arguments: { title: 'Made-up dinner' } });
  const changed = await link.approve(three);
  assert.equal(changed.ok, false); assert.match(changed.reason!, /changed while you were looking/);
  // The mind's action changed and nobody said so.
  const four = await ask('req-4');
  cards.set('req-4', { ...cards.get('req-4'), arguments: { title: 'Something else' } });
  const stale = await link.approve(four);
  assert.deepEqual([stale.ok, stale.code], [false, 'stale']);
  const send = await ask('req-5', { capabilityId: 'mail.send' });
  const mac = await link.approve(send);
  assert.deepEqual([mac.ok, mac.code], [false, 'mac-only']);
  assert.equal(approvesSent().length, 1); assert.equal(w!.asked('approval.settle').length, 1);
  link.stop();
});

/* ── 7. resume ── */
await proof('resume_by_delta_once_each_and_a_new_epoch_by_snapshot', 'pocket/link.ts; client.ts place; state.ts missed; tia-link.mjs welcome', async () => {
  const seen: Array<[string, number]> = [];
  const notice = (n: number) => ({ id: `notice-${n}`, text: `note ${n}`, at: START });
  const { R, w, net, link, gate, home } = await connected({ onEvent: e => { if (e.type === 'notice') seen.push([e.body.id, e.seq]); } });
  await w!.publish('notice', notice(1));
  await until(() => seen.length === 1, 'the first note');
  const epoch = link.view().epoch;
  let release!: () => void; gate.hold = new Promise<void>(r => { release = r; });
  await net.lines.at(-1).cut();
  await until(() => link.view().line.state !== 'ready', 'the cut');
  for (const n of [2, 3, 4]) await w!.publish('notice', notice(n));
  const before = net.got.length; gate.hold = null; release();
  await until(() => link.view().line.state === 'ready' && seen.length >= 4, 'the three missed');
  await link.send('spend', {});
  assert.equal(link.view().line.resumed, 'delta');
  assert.deepEqual(seen.map(s => s[0]), ['notice-1', 'notice-2', 'notice-3', 'notice-4']);
  assert.ok(!net.got.slice(before).some(m => m.type === 'snapshot'));
  assert.equal(link.view().missed, 0); assert.equal(link.view().epoch, epoch); assert.equal(link.view().notices.length, 4);
  // LocAI starts again: another Home, the same paired phone.
  gate.hold = new Promise<void>(r => { release = r; });
  await R.close();
  await until(() => link.view().line.state !== 'ready', 'the old Home to go');
  const next = await rig({ dir: R.dir, setup: false }); home.R = next;
  const w2 = await windowLine(next);
  await w2.publish('notice', notice(9));
  gate.hold = null; release();
  await until(() => link.view().line.state === 'ready' && link.view().epoch !== epoch && link.view().notices.some(n => n.id === 'notice-9'), 'the new picture');
  assert.equal(link.view().line.resumed, 'snapshot');
  assert.deepEqual(link.view().notices.map(n => n.id), ['notice-9']); assert.equal(link.view().missed, 0);
  link.stop();
});

/* ── 8. talk ── */
await proof('talk_one_pair_of_ears', 'pocket/talk.ts createTalk; link-voice.mjs; remote-ears.mjs', async () => {
  let talk: Talk;
  const { R, net, link } = await connected({ onVoice: e => talk.voice(e) });
  let clock = 1_000_000, tick: (() => void) | null = null, made = fakeSound(net.log);
  const acks: number[] = [];
  // The real line; only the name of the reply to the hand-made message below is answered here.
  talk = createTalk({ link: { ...link, replyOf: (a: string) => (a === 'rt-made-up' ? 'resp-1' : link.replyOf(a)) }, sound: () => made.sound, onChange: () => {}, onAck: s => acks.push(s), now: () => clock, every: f => { tick = f; return 1; }, stopEvery: () => { tick = null; } });
  const count = (type: string) => net.sent.filter(m => m.type === type).length;
  const barrier = () => link.send('spend', {});
  // The Mac is listening: nothing is opened here.
  R.macMic = { ambient: false };
  R.link.voiceEvent({ type: 'micStarted', input: { name: 'Made-up desk mic' } });
  await talk.start();
  assert.equal(talk.state().phase, 'busy'); assert.equal(talk.state().busy!.input, 'Made-up desk mic');
  assert.equal(made.x.opened, 0); assert.equal(R.ears.held, false);
  // Talk here instead: opened only after Home said yes.
  net.log.length = 0;
  await talk.start({ take: true });
  assert.equal(talk.state().phase, 'listening'); assert.equal(talk.state().open, true);
  const answered = net.log.indexOf('got ack voice.start'), opened = net.log.indexOf('openMic');
  assert.ok(answered >= 0 && opened > answered, `order: ${net.log.join(', ')}`);
  made.x.give(piece(), 0.1); made.x.give(piece(), 0.1); made.x.give(piece(), 0.1);
  await until(() => acks.length === 3, 'three acknowledgments');
  assert.deepEqual(net.sent.filter(m => m.type === 'voice.sound').map(m => m.body.seq), [1, 2, 3]); assert.deepEqual(acks, [1, 2, 3]);
  clock += STALL_MS + 1; made.x.give(piece(), 0.1);
  await until(() => acks.length === 4, 'the fourth acknowledgment');
  tick!(); assert.equal(talk.state().phase, 'listening', 'all acknowledged: nothing stalls');
  // Mute closes the microphone and keeps her ears.
  const oldGive = made.x.give, keeps = count('voice.keepalive');
  await talk.mute(true);
  assert.equal(made.x.closedMics, 1); assert.equal(talk.state().open, false); assert.equal(talk.state().muted, true);
  const atMute = count('voice.keepalive');
  assert.ok(atMute >= keeps);
  oldGive(piece(), 0.1);
  clock += KEEP_MS - 1; tick!(); assert.equal(count('voice.keepalive'), atMute);
  clock += 1; tick!(); assert.equal(count('voice.keepalive'), atMute + 1);
  assert.equal(count('voice.sound'), 4);
  await talk.mute(false);
  assert.equal(made.x.opened, 2); assert.equal(talk.state().open, true); assert.equal(talk.state().muted, false);
  // Nothing of her is played while he is only listened to.
  talk.voice({ type: 'voice.said', body: { responseId: 'resp-1', index: 0, sampleRate: 24_000, pcm: pcmToBase64(piece()) } } as any);
  assert.equal(made.x.played, 0);
  // While she speaks, what the microphone hears is not sent.
  talk.voice({ type: 'voice.heard', body: { text: 'made-up words', final: true, turn: 'rt-made-up' } } as any);
  talk.voice({ type: 'voice.said', body: { responseId: 'resp-1', index: 0, sampleRate: 24_000, pcm: pcmToBase64(piece()) } } as any);
  assert.equal(talk.state().phase, 'speaking'); assert.equal(made.x.played, 1);
  made.x.give(piece(), 0.1); await barrier();
  assert.equal(count('voice.sound'), 4);
  // Locked.
  talk.hidden();
  assert.equal(talk.state().phase, 'lost'); assert.equal(made.x.closedMics, 2); assert.equal(talk.state().open, false);
  await until(() => count('voice.end') === 1 && !R.ears.held, 'her ears given back');
  talk.voice({ type: 'voice.said', body: { responseId: 'resp-1', index: 1, sampleRate: 24_000, pcm: pcmToBase64(piece()) } } as any);
  assert.equal(made.x.played, 1);
  // No acknowledgment for STALL_MS.
  R.macMic = null;
  net.incoming = m => (m.type === 'voice.ack' ? null : m);
  made = fakeSound(net.log);
  await talk.start();
  assert.equal(talk.state().phase, 'listening');
  made.x.give(piece(), 0.1);
  // The microphone goes on giving; only Home's answers are missing.
  clock += STALL_MS - 1; made.x.give(piece(), 0.1); tick!(); assert.equal(talk.state().phase, 'listening');
  clock += 2; tick!();
  assert.equal(talk.state().phase, 'lost'); assert.equal(made.x.closedMics, 1); assert.match(talk.state().why!, /stopped answering/);
  await until(() => count('voice.end') === 2 && !R.ears.held, 'voice.end after the stall');
  net.incoming = null;
  // A microphone that fails.
  made = fakeSound(net.log, { fail: Object.assign(new Error('made up'), { name: 'NotAllowedError' }) });
  await talk.start();
  assert.equal(talk.state().phase, 'blocked'); assert.equal(talk.state().mic, 'denied');
  await until(() => count('voice.end') === 3 && !R.ears.held, 'voice.end after the failure');
  link.stop();
});

/* ── 9. sound ── */
await proof('sound_mute_stops_the_track_and_hidden_plays_nothing', 'pocket/sound.ts createSound/micError', async () => {
  const made: any = { tracks: [], ctx: null };
  class Ctx {
    state = 'running'; sampleRate = 48_000; currentTime = 0; destination = {}; audioWorklet = { addModule: async () => {} };
    constructor() { made.ctx = this; }
    createAnalyser() { return { fftSize: 0, connect() {}, getByteTimeDomainData() {} }; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createGain() { return { gain: { value: 1 }, connect: (x: unknown) => x }; }
    createBuffer(_c: number, n: number, rate: number) { return { duration: n / rate, copyToChannel() {} }; }
    createBufferSource() { return { buffer: null, onended: null, connect() {}, start() {}, stop() {} }; }
    async resume() {} async close() { this.state = 'closed'; }
  }
  class Node { port = { onmessage: null, close() {} }; connect(x: unknown) { return x; } disconnect() {} }
  let denied = false, hidden = false;
  const media = { getUserMedia: async () => { if (denied) throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); const t = { label: 'made-up mic', enabled: true, onended: null, stopped: 0, stop() { this.stopped++; } }; made.tracks.push(t); return { getAudioTracks: () => [t] } as any; } };
  const sound = createSound({ AudioContext: Ctx as any, AudioWorkletNode: Node as any, media, hidden: () => hidden, worklet: '/made-up.js' });
  const mic = await sound.openMic(() => {}, () => {});
  assert.equal(made.tracks[0].stopped, 0);
  mic.close();
  assert.equal(made.tracks[0].stopped, 1);
  denied = true;
  await assert.rejects(sound.openMic(() => {}, () => {}), (e: unknown) => e instanceof MicError && e.kind === 'denied');
  const pcm = pcmToBase64(piece());
  assert.equal(sound.play(pcm, 24_000), true);
  hidden = true; assert.equal(sound.play(pcm, 24_000), false);
  hidden = false; made.ctx.state = 'suspended'; assert.equal(sound.play(pcm, 24_000), false);
  sound.close();
});

/* ── 10. the worklet's pieces ── */
await proof('pieces_are_16k_int16_and_the_tone_keeps', 'pocket/earsWorklet.ts Pieces; sound.ts pcmToBase64/base64ToFloats', async () => {
  for (const rate of [48_000, 44_100]) {
    const run = (amp: number) => {
      const out: Array<{ pcm: Int16Array; level: number }> = [];
      const p = new Pieces(rate, (pcm, level) => out.push({ pcm, level }));
      const total = Math.round(rate * 1.15);
      for (let at = 0; at < total; at += 128) { const block = new Float32Array(Math.min(128, total - at)); for (let i = 0; i < block.length; i++) block[i] = amp * Math.sin(2 * Math.PI * 440 * (at + i) / rate + 0.1); p.push(block); }
      return out;
    };
    const tone = run(0.5);
    assert.equal(tone.length, 11, `${rate}: ${tone.length} pieces from 1.15 s`);
    assert.ok(tone.every(x => x.pcm instanceof Int16Array && x.pcm.length === 1600 && x.level > 0.2 && x.level < 0.5), `${rate}`);
    const second = tone.slice(0, 10).flatMap(x => [...x.pcm]);
    let crossings = 0; for (let i = 1; i < second.length; i++) if ((second[i - 1]! < 0) !== (second[i]! < 0)) crossings++;
    assert.ok(Math.abs(crossings - 880) <= 2, `${rate}: ${crossings} crossings in a second`);
    assert.ok(run(0).every(x => x.level === 0 && x.pcm.every(v => v === 0)));
  }
  const pcm = Int16Array.from([0, 1, -1, 32767, -32768, ...Array.from({ length: 9000 }, (_, i) => (i % 200) - 100)]);
  const floats = base64ToFloats(pcmToBase64(pcm));
  assert.equal(floats.length, pcm.length); assert.deepEqual([...floats].map(v => v * 32768), [...pcm]);
});

/* ── 11. state and prefs ── */
await proof('state_counts_missed_and_says_where_from', 'pocket/state.ts reduce/fromWords/lookOf; prefs.ts whereAmI', async () => {
  const at = (seq: number, type: string, body: unknown) => ({ v: 1, seq, epoch: 'e1', type, at: START, body }) as any;
  let s = reduce(EMPTY, at(5, 'welcome', { protocol: 1, home: { version: '1' }, features: [], resume: 'snapshot', device: 'iPhone' }));
  const note = (n: number) => ({ id: `n${n}`, text: 'x', at: START });
  s = reduce(s, at(6, 'notice', note(6))); assert.equal(s.missed, 0);
  s = reduce(s, at(9, 'notice', note(9))); assert.equal(s.missed, 2); assert.equal(s.seq, 9);
  const turn = (more: object) => ({ id: 't', role: 'user', text: 'x', at: 0, where: 'window', ...more }) as any;
  assert.deepEqual(fromWords(turn({ from: 'from iPhone' }), 'iPhone'), { place: 'phone', words: 'From this iPhone' });
  assert.deepEqual(fromWords(turn({ from: 'from Other', asked: 'rt-1' }), 'iPhone'), { place: 'phone', words: 'From this iPhone' });
  assert.deepEqual(fromWords(turn({ from: 'from Other' }), 'iPhone'), { place: 'phone', words: 'From Other' });
  assert.deepEqual(fromWords(turn({}), 'iPhone'), { place: 'mac', words: 'From your Mac' });
  assert.equal(lookOf(s, 'none', true), 'alone'); assert.equal(lookOf(s, 'ready', false), 'rest');
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';
  const media = (matches: boolean) => () => ({ matches });
  assert.deepEqual(whereAmI({ navigator: { userAgent: iphone, standalone: false, maxTouchPoints: 5 }, matchMedia: media(false) }), { standalone: false, ios: true });
  assert.deepEqual(whereAmI({ navigator: { userAgent: iphone, standalone: true, maxTouchPoints: 5 }, matchMedia: media(true) }), { standalone: true, ios: true });
  assert.deepEqual(whereAmI({ navigator: { userAgent: mac, maxTouchPoints: 5 } }), { standalone: false, ios: true });
  assert.deepEqual(whereAmI({ navigator: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140 Safari/537.36', maxTouchPoints: 0 }, matchMedia: media(false) }), { standalone: false, ios: false });
});

/* ── 12. the checks ── */
await proof('sealed_preview_verdicts', 'pocket/checks.ts judgeSealed', async () => {
  const all = (): SealedReport => Object.fromEntries(SEALED.map(([k]) => [k, { state: 'pass', detail: '' }]));
  assert.equal(judgeSealed(all(), true).verdict, 'pass');
  const bad = judgeSealed({ ...all(), fetch: { state: 'fail', detail: 'got an answer' } }, true);
  assert.equal(bad.verdict, 'fail'); assert.match(bad.line, /reached the network/);
  const missing = all(); delete missing.script;
  assert.equal(judgeSealed(missing, true).verdict, 'fail');
  assert.equal(judgeSealed({ ...all(), webrtc: { state: 'unknown', detail: '' } }, true).verdict, 'unknown');
  const inside = judgeSealed({ ...all(), frames: { state: 'fail', detail: 'a frame held one' } }, true);
  assert.equal(inside.verdict, 'fail'); assert.match(inside.line, /a page made inside it/);
});

await proof('microphone_check_passes_and_no_sound_becomes_a_message', 'pocket/checks.ts checkMicrophone; talk.ts check; link-ears.mjs check', async () => {
  let voice: Talk['voice'] | null = null;
  const { R, w, net, link } = await connected({ onVoice: e => voice?.(e) });
  let pieces = 0, taken: boolean | null = null, timer: ReturnType<typeof setInterval> | undefined;
  const made = fakeSound(net.log);
  const sound: Sound = { ...made.sound, async openMic(give, lost) { const m = await made.sound.openMic(give, lost); timer = setInterval(() => { give(piece(), 0.05); if (++pieces === 3) taken = R.link.voiceEvent({ type: 'final', turnId: 'u-1', text: 'made-up words said into the check' }); }, 15); return { ...m, close() { clearInterval(timer); m.close(); } }; } };
  const r = await checkMicrophone({ link, floor: () => link.view().floor.holder, sound: () => sound, runMs: 200, bind: v => { voice = v; } });
  clearInterval(timer);
  assert.equal(r.verdict, 'pass', `${r.line} ${JSON.stringify(r.facts)}`);
  const facts = Object.fromEntries(r.facts);
  assert.match(facts['Pieces of sound']!, /^\d+, \d+ with sound/); assert.match(facts['Answered by LocAI Voice']!, /^[1-9]\d* of /); assert.match(facts['Your Mac’s microphone']!, /^given back/);
  assert.equal(taken, true, 'the sentence was the phone’s');
  assert.ok(net.got.some(m => m.type === 'voice.heard' && m.body.code === 'check' && !m.body.turn));
  await link.send('spend', {});
  assert.equal(w!.asked('turn').length, 0); assert.equal(link.view().sending.length, 0); assert.equal(R.ears.held, false);
  link.stop();
});

/* ── talk, by hand: Home and the microphone answer only when told to ── */
function byHand() {
  const starts: Array<(a: any) => void> = [], mics: Array<{ closed: number; arrive: () => void; give: (p: Int16Array, l: number) => void }> = [];
  const x = { ends: 0, stopReply: [] as string[], stopAsked: [] as string[], played: 0, heardAsked: 0, replies: new Map<string, string>(), clock: 1_000_000, tick: null as (() => void) | null, starts, mics };
  const ok = { id: 'x', ok: true } as any;
  const link: TalkLink = {
    send: (type) => (type === 'voice.start' ? new Promise(r => { starts.push(r); }) : (x.ends++, Promise.resolve(ok))),
    tell: () => true, spoken() {}, stopReply: async id => { x.stopReply.push(id); return ok; }, stopAsked: async a => { x.stopAsked.push(a); return ok; }, replyOf: a => x.replies.get(a) ?? null,
  };
  const sound: Sound = {
    unlock() {}, openMic(give) { return new Promise(res => { const m = { closed: 0, give, arrive: () => res({ rate: 48_000, label: 'made-up mic', close() { m.closed++; } }) }; mics.push(m); }); },
    play() { x.played++; return true; }, whenHeard(f) { x.heardAsked++; f(); }, quiet() {}, level: () => 0, close() {},
  };
  const talk = createTalk({ link, sound: () => sound, onChange: () => {}, now: () => x.clock, every: f => { x.tick = f; return 1; }, stopEvery: () => { x.tick = null; } });
  const yes = async (i = starts.length - 1) => { starts[i]!(ok); await new Promise(r => setImmediate(r)); };
  const arrive = async (i = mics.length - 1) => { mics[i]!.arrive(); await new Promise(r => setImmediate(r)); };
  const listening = async () => { void talk.start(); await yes(); await arrive(); assert.equal(talk.state().phase, 'listening'); };
  const open = () => mics.filter(m => !m.closed).length;
  return { x, talk, yes, arrive, listening, open };
}

await proof('two_quick_unmutes_open_once_and_end_closes_every_microphone', 'pocket/talk.ts mute/openMic/shutMic', async () => {
  const h = byHand(); await h.listening();
  await h.talk.mute(true); assert.equal(h.open(), 0);
  void h.talk.mute(false); void h.talk.mute(false);
  assert.equal(h.x.mics.length, 2, 'one more opening, not two');
  await h.arrive(); assert.equal(h.talk.state().open, true); assert.equal(h.open(), 1);
  await h.talk.mute(true); await h.talk.end();
  assert.equal(h.talk.state().phase, 'off'); assert.equal(h.x.mics.length, 2); assert.equal(h.open(), 0);
});

await proof('mute_while_opening_or_unanswered_keeps_the_microphone_shut', 'pocket/talk.ts start/mute', async () => {
  const a = byHand(); void a.talk.start(); await a.yes();
  assert.equal(a.x.mics.length, 1);
  await a.talk.mute(true); await a.arrive();
  assert.equal(a.open(), 0);
  assert.deepEqual([a.talk.state().phase, a.talk.state().muted, a.talk.state().open], ['listening', true, false]);
  const b = byHand(); void b.talk.start();
  assert.equal(b.talk.state().phase, 'asking');
  await b.talk.mute(true); await b.yes();
  assert.equal(b.x.mics.length, 0, 'never opened');
  assert.deepEqual([b.talk.state().phase, b.talk.state().muted, b.talk.state().open], ['listening', true, false]);
});

await proof('a_microphone_that_arrives_late_is_closed', 'pocket/talk.ts openMic', async () => {
  const a = byHand(); void a.talk.start(); await a.yes();
  await a.talk.end(); await a.arrive();
  assert.equal(a.open(), 0); assert.equal(a.talk.state().phase, 'off');
  const b = byHand(); void b.talk.start(); await b.yes();
  await b.talk.end(); void b.talk.start(); await b.yes();
  assert.equal(b.x.mics.length, 2);
  await b.arrive(0); assert.equal(b.x.mics[0]!.closed, 1); assert.equal(b.talk.state().open, false);
  await b.arrive(1); assert.equal(b.x.mics[1]!.closed, 0); assert.equal(b.talk.state().open, true); assert.equal(b.talk.state().phase, 'listening');
  await b.talk.end(); assert.equal(b.open(), 0);
});

await proof('an_open_microphone_that_gives_nothing_is_lost', 'pocket/talk.ts look', async () => {
  const h = byHand(); await h.listening();
  h.x.clock += STALL_MS; h.x.tick!(); assert.equal(h.talk.state().phase, 'listening');
  h.x.clock += 1; h.x.tick!();
  assert.equal(h.talk.state().phase, 'lost'); assert.equal(h.talk.state().open, false); assert.equal(h.open(), 0); assert.equal(h.x.ends, 1);
});

await proof('a_track_that_stays_muted_is_lost_once_and_stopped', 'pocket/sound.ts openMic onmute/MUTED_MS', async () => {
  const tracks: any[] = [];
  class Ctx {
    state = 'running'; sampleRate = 48_000; destination = {}; audioWorklet = { addModule: async () => {} };
    createAnalyser() { return { fftSize: 0, connect() {} }; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createGain() { return { gain: { value: 1 }, connect: (x: unknown) => x }; }
    async close() {}
  }
  class Node { port = { onmessage: null, close() {} }; connect(x: unknown) { return x; } disconnect() {} }
  const media = { getUserMedia: async () => { const t = { label: 'made-up mic', muted: false, onended: null as any, onmute: null as any, stopped: 0, stop() { this.stopped++; } }; tracks.push(t); return { getAudioTracks: () => [t] } as any; } };
  const make = () => createSound({ AudioContext: Ctx as any, AudioWorkletNode: Node as any, media, hidden: () => false, worklet: '/made-up.js' });
  let kept = 0, lost = 0;
  const a = await make().openMic(() => {}, () => { kept++; });
  await make().openMic(() => {}, () => { lost++; });
  const [back, gone] = tracks;
  back.muted = true; back.onmute(); back.muted = false;
  gone.muted = true; const began = Date.now(); gone.onmute(); gone.onmute();   // set after the first, so the first's time is over by then
  await until(() => lost > 0, 'the muted track to be given up');
  assert.ok(Date.now() - began >= MUTED_MS - 50);
  await new Promise(r => setImmediate(r));
  assert.deepEqual([lost, gone.stopped, kept, back.stopped], [1, 1, 0, 0]);
  a.close();
});

await proof('a_late_first_answer_never_ends_the_newer_talk', 'pocket/talk.ts start', async () => {
  for (const newerAnswered of [false, true]) {
    const h = byHand(); void h.talk.start(); await h.talk.end(); void h.talk.start();
    assert.equal(h.x.starts.length, 2);
    if (newerAnswered) { await h.yes(1); await h.arrive(); }
    await h.yes(0);
    assert.equal(h.x.ends, 0, `newer ${newerAnswered ? 'held' : 'pending'}`);
    assert.equal(h.talk.state().phase, newerAnswered ? 'listening' : 'asking');
  }
  const h = byHand(); void h.talk.start(); await h.talk.end(); assert.equal(h.x.ends, 0);
  await h.yes(0);
  assert.equal(h.x.ends, 1); assert.equal(h.talk.state().phase, 'off'); assert.equal(h.x.mics.length, 0);
});

await proof('cut_stops_the_right_thing_and_an_older_reply_is_ignored', 'pocket/talk.ts cut/voice.said', async () => {
  const h = byHand(); await h.listening();
  const heard = (turn: string) => h.talk.voice({ type: 'voice.heard', body: { text: 'made-up words', final: true, turn } } as any);
  const said = (responseId: string, more: object = { sampleRate: 24_000, pcm: pcmToBase64(piece()) }) => h.talk.voice({ type: 'voice.said', body: { responseId, index: 0, ...more } } as any);
  heard('rt-1'); assert.equal(h.talk.state().phase, 'thinking');
  h.talk.cut();
  assert.deepEqual([h.x.stopAsked, h.x.stopReply, h.talk.state().phase], [['rt-1'], [], 'listening']);
  heard('rt-2'); h.x.replies.set('rt-2', 'resp-2'); said('resp-2'); assert.equal(h.talk.state().phase, 'speaking');
  h.talk.cut();
  assert.deepEqual([h.x.stopAsked, h.x.stopReply, h.talk.state().phase], [['rt-1'], ['resp-2'], 'listening']);
  heard('rt-3'); const played = h.x.played;
  said('resp-2'); said('resp-2', { over: true });   // before she began the new one
  h.x.replies.set('rt-3', 'resp-3');
  said('resp-2'); said('resp-2', { over: true });
  assert.deepEqual([h.talk.state().phase, h.talk.state().asked, h.x.played, h.x.heardAsked], ['thinking', 'rt-3', played, 0]);
  said('resp-3'); assert.equal(h.talk.state().phase, 'speaking'); assert.equal(h.x.played, played + 1);
  await h.talk.end();
});

await proof('who_has_her_ears_and_a_start_that_failed', 'pocket/talk.ts busy.kind; link-voice.mjs start', async () => {
  let talk: Talk, other: Talk | null = null;
  const { R, link } = await connected({ window: false, onVoice: e => talk.voice(e) });
  talk = createTalk({ link, sound: () => fakeSound([]).sound, onChange: () => {} });
  const busy = async (kind: string) => { await talk.start(); assert.equal(talk.state().phase, 'busy', `${kind}: ${talk.state().phase} ${talk.state().why}`); assert.equal(talk.state().busy!.kind, kind); };
  R.macMic = { ambient: false }; await busy('mac');
  R.macMic = { ambient: true }; await busy('ambient');
  R.macMic = null; R.voiceFails = 'scribing'; await busy('minutes');
  R.voiceFails = 'unavailable';
  await talk.start();
  assert.equal(talk.state().phase, 'blocked'); assert.equal(talk.state().busy, null); assert.match(talk.state().why!, /could not listen: made-up LocAI Voice trouble/);
  R.voiceFails = null;
  // Another phone has them.
  const second = await pairPhone(R, 'Other'), net = newNet();
  const link2 = createPocketLink({ device: second, version: '1.0.0', host: 'mac.tailnet-1234.ts.net', secure: false, f: fetchFor(() => R.port), onVoice: e => other?.voice(e), client: { WebSocketImpl: socketFor(() => R, net) as any } });
  closers.unshift(() => link2.stop()); link2.start();
  await until(() => link2.view().line.state === 'ready', 'the second line');
  other = createTalk({ link: link2, sound: () => fakeSound([]).sound, onChange: () => {} });
  await other.start(); assert.equal(other.state().phase, 'listening');
  await busy('phone'); assert.equal(talk.state().busy!.owner, 'Other');
  await other.end(); link.stop(); link2.stop();
});

await proof('pairing_left_mid_answer_undone_after_yes_and_patient_offline', 'pocket/pairing.ts finishPairing/abortPairing; remote-tai.mjs cancel after yes', async () => {
  const R = await rig(), f = fetchFor(() => R.port), begin = async () => beginPairing((await R.mac('pair/start', {})).body.code, 'iPhone', f);
  const live = () => R.remote.view().devices.filter((d: any) => !d.revokedAt).map((d: any) => d.id);
  const a = await begin();
  assert.equal((await R.mac('pair/confirm', { id: a.id, match: true })).code, 200);
  const leave = new AbortController();
  let status = '';
  const late = (async (i: any, o: any) => { const r = await f(i, o); status = (await r.clone().json() as any).status; leave.abort(); return r; }) as typeof fetch;
  await assert.rejects(finishPairing(a, { f: late, every: 5, signal: leave.signal }), { name: 'AbortError' });
  assert.equal(status, 'paired'); assert.equal((await loadDevice())!.state, 'pending');
  assert.deepEqual(live(), [a.id]);
  assert.deepEqual(await abortPairing(a, f), { told: true });
  assert.deepEqual(live(), []);
  assert.ok(!(await indexedDB.databases()).some(d => d.name === KEY_DB), 'the key store is still there');
  // Offline, long after the code's time: nothing is given up.
  const b = await begin();
  let down = true, tries = 0, over = false;
  const done = finishPairing(b, { every: 5, now: () => b.until! + 10 * 60_000, f: (async (i: any, o: any) => { tries++; if (down) throw new TypeError('no network'); return f(i, o); }) as typeof fetch });
  void done.then(() => { over = true; }, () => { over = true; });
  R.t = b.until! + 10 * 60_000;
  await until(() => tries >= 4 || over, 'a few tries');
  assert.equal(over, false); assert.equal((await loadDevice())!.id, b.id);
  R.t = START;
  assert.equal((await R.mac('pair/confirm', { id: b.id, match: true })).code, 200);
  down = false;
  assert.equal((await done).state, 'paired'); assert.deepEqual(live(), [b.id]);
});

await proof('microphone_check_left_midway_closes_the_microphone', 'pocket/checks.ts checkMicrophone signal', async () => {
  let voice: Talk['voice'] | null = null;
  const { R, net, link } = await connected({ window: false, onVoice: e => voice?.(e) });
  const leave = new AbortController(), made = fakeSound(net.log);
  let pieces = 0, timer: ReturnType<typeof setInterval> | undefined, closedAtLeave = -1;
  const sound: Sound = { ...made.sound, async openMic(give, lost) { const m = await made.sound.openMic(give, lost); timer = setInterval(() => { give(piece(), 0.05); if (++pieces === 3) { leave.abort(); closedAtLeave = made.x.closedMics; } }, 15); return { ...m, close() { clearInterval(timer); m.close(); } }; } };
  const r = await checkMicrophone({ link, floor: () => link.view().floor.holder, sound: () => sound, runMs: 100, signal: leave.signal, bind: v => { voice = v; } });
  clearInterval(timer);
  assert.equal(closedAtLeave, 1, 'closed as he left'); assert.equal(made.x.opened, 1); assert.notEqual(r.verdict, 'pass');
  await until(() => !R.ears.held, 'her ears given back');
  assert.equal(net.sent.filter(m => m.type === 'voice.end').length, 1);
  link.stop();
});

await proof('stop_by_the_message_reaches_her_mind', 'pocket/link.ts stopAsked; tia-link.mjs stop asked; remote-tai.mjs owns/cancelQueued', async () => {
  const { w, link } = await connected();
  const a = await link.say('a made-up thing to stop');
  const asked = a.result!.turn as string;
  await until(() => w!.asked('turn').length === 1, 'the window to be asked');
  const r = await link.stopAsked(asked);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(w!.asked('stop').map((x: any) => x.body), [{ remoteTurn: asked }]);
  const none = await link.stopAsked('rt-nobodys');
  assert.deepEqual([none.ok, none.code], [false, 'not-found']); assert.equal(w!.asked('stop').length, 1);
  link.stop();
});

for (const close of closers) await close();
for (const d of dirs) rmSync(d, { recursive: true, force: true });
await proof('a_phones_reply_is_said_in_finished_sentences_and_no_other_reply_is', 'link/mindEvents.ts aloud; speechSegments.ts; speakable.ts', async () => {
  const said: Array<[string, any]> = [], turns: any[] = [], s: any = { turns, sessionId: 's', state: 'responding', activeResponseId: null, mode: 'qwen-apple' };
  const speaker = createTurnSpeaker(((type: string, body: unknown) => { said.push([type, body]); }) as never, 'home', { askedOf: id => (id === 'u-phone' ? 'rt-1' : undefined), voice: () => 'pocket:paul' });
  const ask = (id: string) => turns.push({ role: 'user', id, status: 'final', text: 'made-up', source: 'typed', startedAt: 1 }), reply = (id: string) => { const t: any = { role: 'assistant', responseId: id, generatedText: '', delivery: 'generated', startedAt: 2 }; turns.push(t); s.activeResponseId = id; return t; };
  const sentences = (id: string) => said.filter(([t, b]) => t === 'response.sentence' && b.responseId === id).map(([, b]) => [b.index, b.text, b.voice]);
  ask('u-phone'); const a = reply('r-phone'); speaker.look(s);
  assert.equal(said.find(([t]) => t === 'turn.user')![1].asked, 'rt-1');
  a.generatedText = 'The kettle is on'; speaker.look(s); assert.deepEqual(sentences('r-phone'), [], 'not before it is finished');
  a.generatedText = 'The kettle is on the stove. It is **blue**'; speaker.look(s); assert.equal(sentences('r-phone').length, 1);
  speaker.again(s); speaker.look(s); assert.equal(sentences('r-phone').length, 1, 'said again after a broken line, never aloud twice');
  a.generatedText = 'The kettle is on the stove. It is **blue** and loud'; a.textCompletedAt = 3; speaker.look(s);
  assert.deepEqual(sentences('r-phone').map(([i, t, v]) => [i, String(t).trim(), v]), [[0, 'The kettle is on the stove.', 'pocket:paul'], [1, 'It is blue and loud', 'pocket:paul']]);
  const order = said.map(([t]) => t); assert.ok(order.lastIndexOf('response.sentence') < order.indexOf('response.completed'), 'the last one before the end of the reply');
  ask('u-mac'); const b = reply('r-mac'); b.generatedText = 'Asked at the Mac. Said there.'; b.textCompletedAt = 4; speaker.look(s);
  assert.deepEqual(sentences('r-mac'), []); assert.equal(said.find(([t, b]) => t === 'turn.user' && b.turnId === 'u-mac')![1].asked, undefined);
});

finishEvidenceSuite();
