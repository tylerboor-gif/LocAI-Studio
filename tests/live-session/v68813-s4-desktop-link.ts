// v6.8.8.13 session 4 (Gates B2, C1, C2) — LocAI's own window on TIA Link, against the REAL launcher process.
// Real: scripts/dev-local.mjs (launcher only, free 127.0.0.1 ports, temporary record folders), TIA Link and its two WebSocket doors, the
// TIA Home process (with its disclosed rehearsal brain), link/desktopLink.ts with its client, mind, composer contract and the older relay,
// the needs list and the card broker; a phone with a real P-256 key. Stand-ins: the window's session (scripted turns, no model), Vite's
// `/launcher` proxy, the page's Origin on the socket, Web Locks, and, for the client's own rules, a scripted WebSocket. Made-up words.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { request } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { makeDevice, pairDevice, phoneHeaders, phoneLine, OWNER } from '../support/linkClient.mjs';
import { dismissAway, desktopLink, startDesktopLink, TAB_CAPABILITIES, TAB_LOCK, type DesktopLinkDeps } from '../../src/utils/tai/link/desktopLink';
import { createTiaLinkClient, type LinkStatus } from '../../src/utils/tai/link/client';
import { canonicalJson, eventOf, intentOf, EVENTS, INTENTS, LINK, type LinkEvent, type LinkTurn } from '../../src/utils/tai/link/protocol';
import { installLauncherBase } from '../../src/utils/launcherBase';
import { bindTurnOrigin, closeTurnOrigin } from '../../src/utils/tai/origin/turnOrigin';
import { getPendingApprovals, requestToolApproval, settleApproval } from '../../src/utils/toolApproval';
import { clearNeed, emitNeed } from '../../src/utils/needsTy';
import { createLinkMind } from '../../src/utils/tai/link/mindSide';
import { createRemoteRunner } from '../../src/utils/tai/remote/remoteRelay';
import { noteSpend } from '../../src/utils/tai/brains/paidSpend';
import { setPaidKeysForTests } from '../../src/utils/tai/brains/paidBrain';
import { paidChoice, paidModels, paidToolOffers, setPaidChoice } from '../../src/utils/tai/brains/paidChoice';
import { paidBrainAllowed, setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { paidBrainId, PCC_ID } from '../../src/utils/tai/brains/brainList';
import { CLOUD_PREFS_KEY } from '../../scripts/zero-egress.mjs';
import type { RemoteTurnContext } from '../../src/utils/tai/remote/remoteContext';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function until<T>(what: string, f: () => T | Promise<T>, ms = 8000): Promise<NonNullable<T>> {
  for (const end = Date.now() + ms; ;) { const v = await f(); if (v) return v as NonNullable<T>; assert.ok(Date.now() < end, `waited ${ms} ms for ${what}`); await sleep(15); }
}
const freePort = () => new Promise<number>(r => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => r(port)); }); });
const proof = (id: string, sourceRef: string, check: () => Promise<void>) => provesAsync({ claim: undefined as never, id: `v68813.s4.link_${id}`, evidence: ['production-callsite', 'production-behavior'], sourceRef }, check);
// Read before any check runs: a check's evidence is what it does, not this file list.
const FIXTURES = 'contracts/tia-link/fixtures';
const fixtures = (existsSync(FIXTURES) ? readdirSync(FIXTURES) : []).map(name => ({ name, text: readFileSync(join(FIXTURES, name), 'utf8') }));

/* ── the launcher, as home.test.mjs starts it ── */
const root = mkdtempSync(join(tmpdir(), 'locai-desktop-link-'));
const sub = (n: string) => join(root, n);
mkdirSync(sub('store'), { recursive: true });
writeFileSync(join(sub('store'), 'import.json'), JSON.stringify({ verified: true, sets: { minutes: { verified: true }, analyst: { verified: true }, choices: { verified: true } } }));
const PORT = await freePort(), REMOTE = await freePort(), URL0 = `http://127.0.0.1:${PORT}`;
const env: NodeJS.ProcessEnv = { ...process.env, LOCAI_LAUNCHER_TEST_PORT: String(PORT), LOCAI_REMOTE_TEST_PORT: String(REMOTE), LOCAI_LAUNCHER_ONLY: '1', LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_WORKER_FAKE: '1',
  LOCAI_TAI_HOME: 'on', LOCAI_HOME_STANDIN: '1', LOCAI_TAI_STORE_DIR: sub('store'), LOCAI_TAI_HOME_DIR: sub('home'), LOCAI_TAI_ACTIVITY_DIR: sub('act'), LOCAI_TAI_MEMORY_DIR: sub('mem'), LOCAI_TAI_TELEMETRY_DIR: sub('tel'), LOCAI_TAI_USE_DIR: sub('use'),
  LOCAI_TAI_TRIGGERS_DIR_FOR_TESTS: sub('trig'), LOCAI_TAI_SLEEP_DIR: sub('sleep'), LOCAI_TAI_SHELF_DIR_FOR_TESTS: sub('shelf'), LOCAI_TAI_REMOTE_DIR_FOR_TESTS: sub('remote'), LOCAI_TAI_VOICE_PREVIEWS_DIR: sub('voices') };
delete env.NODE_TEST_CONTEXT;
const child = spawn(process.execPath, ['scripts/dev-local.mjs'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
const exited = new Promise(r => child.once('exit', r));
let log = ''; child.stdout.on('data', c => { log += c; }); child.stderr.on('data', c => { log += c; });
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
installLauncherBase(URL0);   // what Vite does for the page: `/launcher/…` is the launcher's
const call = async (path: string, body?: unknown) => { const r = await fetch(`${URL0}${path}`, body === undefined ? { headers: H } : { method: 'POST', headers: H, body: JSON.stringify(body) }); return { code: r.status, body: await r.json() as any }; };

/* ── the window: its session (a stand-in shaped as sessionProtocol says), its socket, its fetch ── */
let turns: any[] = [], active: string | null = null, state = 'idle', n = 0;
const subs = new Set<() => void>(), changed = () => { for (const f of [...subs]) f(); };
const session = () => ({ sessionId: 'window-session', state, mode: 'fixture', activeResponseId: active, turns: turns.map(t => ({ ...t })) }) as unknown as TaiSessionV1;
interface Asked { text: string; origin: RemoteTurnContext; turnId: string; responseId: string; begin(): void; say(text: string): void; finish(): void; cut(): void }
const asked: Asked[] = []; let stops = 0;
const submit = async (text: string, origin: RemoteTurnContext) => {
  const k = ++n, turnId = `typed-${k}`, responseId = `resp-${k}`; let over!: () => void; const done = new Promise<void>(r => { over = r; });
  const patch = (p: object) => { turns = turns.map(t => (t.responseId === responseId ? { ...t, ...p } : t)); changed(); };
  const end = (p: object) => { active = null; state = 'idle'; patch(p); closeTurnOrigin(turnId); over(); };
  bindTurnOrigin(turnId, origin);
  turns = [...turns, { id: turnId, role: 'user', source: 'typed', status: 'final', text, startedAt: Date.now(), updatedAt: Date.now(), from: origin?.deviceName }]; changed();
  asked.push({ text, origin, turnId, responseId,
    begin: () => { active = responseId; state = 'thinking'; turns = [...turns, { id: `a-${k}`, role: 'assistant', responseId, generatedText: '', heardText: '', delivery: 'generating', startedAt: Date.now() }]; changed(); },
    say: t => patch({ generatedText: t }), finish: () => end({ delivery: 'text-only', textCompletedAt: Date.now() }), cut: () => end({ delivery: 'interrupted', endedBy: 'stop-control' }) });
  return { accepted: true as const, turnId, done };
};
const stop = async () => { stops++; asked.find(a => a.responseId === active)?.cut(); };
/** Each window's own count: a long poll an earlier window of this process left open answers to that one. */
const windowStops: number[] = [];

let cut = false; const polls = { inbox: 0, stop: 0 };
const windowFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = String(input);
  if (path.startsWith('/launcher/tai/remote/inbox')) polls.inbox++; else if (path.startsWith('/launcher/tai/remote/stop')) polls.stop++;
  if (cut && path === '/launcher/tai/link/ticket') return new Response('{}', { status: 404 });
  return fetch(input, init);
}) as typeof fetch;
const sockets: Array<{ ws: WebSocket; sent: string[] }> = [];
const Native = globalThis.WebSocket;
/** The page's socket: Vite's proxy takes `/launcher` off, and a browser sends its page's Origin. */
function PageSocket(url: string, protocols: string[]) {
  const ws = new (Native as any)(url.replace('/launcher/', '/'), { protocols, headers: { Origin: 'http://localhost:5173' } }) as WebSocket;
  const entry = { ws, sent: [] as string[] }, send = ws.send.bind(ws);
  ws.send = (d: any) => { entry.sent.push(JSON.parse(d).type); send(d); };
  sockets.push(entry); return ws;
}
Object.defineProperty(globalThis, 'location', { value: { protocol: 'http:', host: `127.0.0.1:${PORT}` }, configurable: true });
const locks: Array<{ name: string; mode?: string; released: boolean }> = [];
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', onLine: true, locks: { request: (name: string, o: { mode?: string }, f: () => Promise<void>) => { const l = { name, mode: o.mode, released: false }; locks.push(l); return f().then(() => { l.released = true; }); } } } });

const deps: DesktopLinkDeps = { session, subscribe: f => { subs.add(f); return () => { subs.delete(f); }; }, submit, stop, fetchImpl: windowFetch, idleRetryMs: 200 };
let endWindow: (() => void) | null = null;
let WINDOW_ID = '', windows = 0;
async function openWindow() {
  WINDOW_ID = `window-desktop-link-${++windows}`;   // one that let go is done with its name (windowHold.ts)
  assert.equal((await call('/tai/home/claim', { id: WINDOW_ID })).body.granted, true);
  const k = windows - 1; windowStops[k] = 0;
  endWindow = startDesktopLink({ ...deps, stop: async () => { windowStops[k]!++; await stop(); } }, { WebSocketImpl: PageSocket as never, times: { pingEvery: 200, backFirst: 50, backMost: 200 } });
  await until('the window to be on the line', () => desktopLink().status.state === 'ready');
}
/** As a page closing does: the line ends and the claim is let go. */
const closeWindow = async () => { if (!endWindow) return; endWindow(); endWindow = null; assert.equal((await call('/tai/home/release', { id: WINDOW_ID })).code, 200); };

/* ── the phone ── */
const phone = makeDevice('iPhone');
let line: any = null;
const post = (path: string, body: unknown, more: Record<string, string> = {}) => new Promise<{ status: number; body: any }>((resolve, reject) => {
  const text = JSON.stringify(body), r = request({ host: '127.0.0.1', port: REMOTE, path, method: 'POST', headers: { ...phoneHeaders(more), 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(text)) }, timeout: 10_000 }, res => {
    let b = ''; res.on('data', c => { b += c; }); res.on('end', () => resolve({ status: res.statusCode ?? 0, body: JSON.parse(b || 'null') }));
  });
  r.on('error', reject); r.end(text);
});
const got = (type: string, f: (b: any) => boolean = () => true, what = type, ms = 8000) => line.until((m: any) => m.type === type && f(m.body), what, ms) as Promise<any>;
const linkStatus = async () => (await call('/tai/link/status')).body;

try {
  await until('the launcher to listen', () => { assert.equal(child.exitCode, null, log.slice(-1500)); return /listening on/.test(log); }, 20_000);

  await proof('window_connects_local_with_remote_off_and_zero_egress', 'desktopLink.ts startDesktopLink; client.ts; tia-link.mjs handleLocalUpgrade/status/composer', async () => {
    assert.equal((await call('/tai/remote/state')).body.enabled, false);
    await openWindow();
    assert.ok(locks.some(l => l.name === TAB_LOCK));
    const s = await until('the composer to be told', async () => { const v = await linkStatus(); return v.composer && v.holder === 'window' ? v : null; });
    assert.equal(s.chrome.awake, true); assert.deepEqual(s.chrome.capabilities, [...TAB_CAPABILITIES].sort()); assert.equal(s.windows, 1);
    const c = await call('/tai/link/composer'); assert.equal(c.code, 200);
    const { contract, ...rest } = c.body;
    assert.equal(createHash('sha256').update(canonicalJson(rest)).digest('hex'), contract); assert.equal(contract, s.composer);
    await until('the window to know it is awake', () => desktopLink().chrome?.awake === true);
    await closeWindow();
    assert.equal((await call('/tai/store/prefs/set', { key: CLOUD_PREFS_KEY, value: JSON.stringify({ zeroEgress: true }) })).code, 200);
    await openWindow();
    assert.equal((await linkStatus()).holder, 'window');
    assert.equal((await call('/tai/store/prefs/set', { key: CLOUD_PREFS_KEY, value: JSON.stringify({ zeroEgress: false }) })).code, 200);
  });

  await proof('needs_reach_the_phone', 'mindSide.ts needs; tia-link.mjs tellNeeds', async () => {
    assert.equal((await call('/tai/remote/settings', { ownerLogin: OWNER, enabled: true })).code, 200);
    const start = await call('/tai/remote/pair/start', {}); assert.equal(start.code, 200);
    const p = await pairDevice(async (path: string, body: unknown) => (await post(path, body)).body, phone, start.body.code); assert.ok(p.id, JSON.stringify(p));
    assert.equal((await call('/tai/remote/pair/confirm', { id: phone.id, match: true })).code, 200);
    line = await phoneLine(REMOTE, phone); assert.equal(line.status, 101);
    emitNeed({ id: 'test:kettle', kind: 'approval', urgency: 'now', line: 'A made-up kettle waits for you.', target: { space: 'tia', view: 'today', id: 'kettle' } });
    await got('needs', b => b.needs.some((x: any) => x.id === 'test:kettle'));
    clearNeed('test:kettle');
    await got('needs.cleared', b => b.ids.includes('test:kettle'));
  });

  const card = (name: string, effect: string, args: Record<string, unknown>) => requestToolApproval({ name, args, providerLabel: 'TIA', effect });
  const EVENT = { title: 'Made-up dentist', start: '2031-03-04T09:00:00Z', end: '2031-03-04T10:00:00Z' };

  await proof('card_is_answered_by_the_phones_signed_yes', 'mindSide.ts cards/answerCard; link-approvals.mjs', async () => {
    const answer = card('tai_calendar_create', 'create', EVENT), id = getPendingApprovals()[0]!.id;
    const a = (await got('approval.asked', b => b.requestId === id)).body;
    assert.equal(a.macOnly, false); assert.match(a.shown, /Made-up dentist/); assert.match(a.shown, /calendar/i);
    const ch = await line.ask('approval.challenge', { requestId: id }); assert.equal(ch.ok, true, JSON.stringify(ch));
    assert.equal(ch.result.shown, a.shown);
    const yes = await line.ask('approve', phone.yes(ch.result)); assert.equal(yes.ok, true, JSON.stringify(yes));
    const out = await answer; assert.equal(out.approved, true); assert.equal(out.by, `owner on ${phone.name}`); assert.deepEqual(out.args, EVENT);
    assert.equal(getPendingApprovals().length, 0);
  });

  await proof('card_answered_at_the_mac_is_told_and_a_later_yes_is_too_late', 'mindSide.ts onApprovalSettled; link-approvals.mjs settled/approve', async () => {
    const answer = card('tai_calendar_create', 'create', EVENT), id = getPendingApprovals()[0]!.id;
    await got('approval.asked', b => b.requestId === id);
    const ch = await line.ask('approval.challenge', { requestId: id }); assert.equal(ch.ok, true, JSON.stringify(ch));
    settleApproval(id, { approved: true, args: EVENT });
    assert.equal((await answer).approved, true);
    const s = (await got('approval.settled', b => b.requestId === id)).body; assert.equal(s.outcome, 'approved'); assert.equal(s.by, 'owner on this Mac');
    const late = await line.ask('approve', phone.yes(ch.result)); assert.equal(late.ok, false); assert.equal(late.code, 'already-settled');
  });

  await proof('send_and_delete_are_answered_at_the_mac_only', 'link-rules.mjs approvalTier; link-approvals.mjs challenge', async () => {
    for (const [name, effect] of [['made.up.send', 'send'], ['made.up.delete', 'delete']] as const) {
      const answer = card(name, effect, { to: 'nobody' }), id = getPendingApprovals()[0]!.id;
      const a = (await got('approval.asked', b => b.requestId === id)).body; assert.equal(a.macOnly, true); assert.equal(a.tier, effect);
      const ch = await line.ask('approval.challenge', { requestId: id }); assert.equal(ch.ok, false); assert.equal(ch.code, 'mac-only');
      assert.equal(getPendingApprovals().length, 1, 'still waiting at the Mac');
      settleApproval(id, { approved: false, args: {} }); await answer;
    }
  });

  await proof('phones_say_runs_in_the_window_and_streams', 'desktopLink.ts tab.request; mindSide.ts turn; remoteRelay.ts createRemoteRunner; mindEvents.ts', async () => {
    const said = await line.ask('say', { text: 'made-up words about a blue kettle' }); assert.equal(said.ok, true, JSON.stringify(said));
    const q = await until('the window to submit it', () => asked[0]);
    assert.equal(q.text, 'made-up words about a blue kettle');
    assert.equal(q.origin.kind, 'remote'); assert.equal(q.origin.via, 'link'); assert.equal(q.origin.deviceName, phone.name); assert.equal(q.origin.deviceId, phone.id);
    await q.origin.validate!();
    const u = (await got('turn.user', b => b.turnId === q.turnId)).body; assert.equal(u.where, 'window'); assert.equal(u.from, phone.name);
    q.begin(); await got('response.started', b => b.responseId === q.responseId);
    q.say('A blue '); await got('response.delta', b => b.responseId === q.responseId);
    q.say('A blue kettle.'); await got('response.delta', b => b.responseId === q.responseId && b.text === 'kettle.');
    q.finish(); const done = (await got('response.completed', b => b.responseId === q.responseId)).body; assert.equal(done.text, 'A blue kettle.');
    const order = line.got.filter((m: any) => m.body?.turnId === q.turnId && m.type === 'turn.user' || (m.body?.responseId === q.responseId && m.type.startsWith('response.'))).map((m: any) => m.type);
    assert.deepEqual(order, ['turn.user', 'response.started', 'response.delta', 'response.delta', 'response.sentence', 'response.completed']);   // v6.8.8.14 s1: the phone asked, so its finished sentence is said too, ready for her voice
  });

  await proof('stop_stops_that_reply_once_and_no_other', 'mindSide.ts stop', async () => {
    assert.equal((await line.ask('say', { text: 'a long made-up story' })).ok, true);
    const q = await until('the window to submit it', () => asked[1]);
    q.begin(); q.say('Once'); await got('response.delta', b => b.responseId === q.responseId);
    const wrong = await line.ask('stop', { responseId: asked[0]!.responseId }); assert.equal(wrong.ok, false); assert.equal(wrong.code, 'not-that-reply'); assert.equal(stops, 0);
    const right = await line.ask('stop', { responseId: q.responseId }); assert.equal(right.ok, true, JSON.stringify(right)); assert.equal(stops, 1);
    await got('response.cancelled', b => b.responseId === q.responseId);
  });

  await proof('stop_sent_before_her_reply_began_stops_it_as_it_begins', 'tia-link.mjs act stop {say}; mindSide.ts stop; remoteRelay.ts stopAsItBegins/replyFor', async () => {
    const at = asked.length, was = stops, said = line.send('say', { text: 'a made-up thing he takes back' });
    await got('ack', b => b.id === said, 'the say answered');
    const q = await until('the window to submit it', () => asked[at]);
    const r = await line.ask('stop', { say: said }); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(stops, was, 'nothing of hers to stop yet');
    q.begin();
    await got('response.cancelled', b => b.responseId === q.responseId, 'it stopped as it began', 3000);
    assert.equal(stops, was + 1);
  });

  await proof('long_polls_rest_while_the_line_is_up_and_return_when_it_is_cut', 'desktopLink.ts startRemoteRelay resting; remoteRelay.ts rest', async () => {
    const pings = () => sockets.at(-1)!.sent.filter(t => t === 'ping').length;
    const p0 = pings(); await until('the line to have pinged a while', () => pings() >= p0 + 3);
    const before = { ...polls }, p1 = pings();
    await until('a quiet stretch longer than the rest loop', () => pings() >= p1 + 7);
    assert.deepEqual(polls, before, 'nothing is polled while the line is up');
    cut = true; sockets.at(-1)!.ws.close();
    await until('the polls to come back', () => polls.inbox > before.inbox && polls.stop > before.stop);
    cut = false;
    await until('the line to come back', () => desktopLink().status.state === 'ready');
  });

  await proof('a_reply_finished_while_the_line_was_down_reaches_the_phone', 'desktopLink.ts publish (client.tell); mindEvents.ts createTurnSpeaker', async () => {
    const at = asked.length;
    assert.equal((await line.ask('say', { text: 'one more made-up thing' })).ok, true);
    const q = await until('the window to submit it', () => asked[at]);
    q.begin(); q.say('Half'); await got('response.delta', b => b.responseId === q.responseId);
    cut = true; sockets.at(-1)!.ws.close();
    await until('the line to be down', () => desktopLink().status.state !== 'ready');
    q.say('Half and the rest.'); q.finish();
    await sleep(200);   // longer than the mind's 40 ms telling: it speaks while the line is down
    cut = false;
    await until('the line to come back', () => desktopLink().status.state === 'ready');
    const done = (await got('response.completed', b => b.responseId === q.responseId, 'the reply finished while the line was down', 3000)).body;
    assert.equal(done.text, 'Half and the rest.');
  });
  cut = false;

  let older = '';
  const olderStop = async () => assert.equal((await post('/remote/api/stop', {}, { Authorization: `Bearer ${older}` })).status, 202);
  const freshWindow = async () => { await closeWindow(); const n0 = polls.stop; await openWindow(); await until('its first Stop look', () => polls.stop > n0);
    const pings = () => sockets.at(-1)!.sent.filter(t => t === 'ping').length;
    await until('its long polls to be resting (they are 400 ms after that look)', () => pings() >= 4); return windows - 1; };
  await proof('a_stop_that_came_over_the_link_is_not_done_again_by_the_polls', 'remote-tai.mjs signalStop seq; mindSide.ts stop everything; remoteRelay.ts noteStopSeen', async () => {
    const start = await call('/tai/remote/pair/start', {}), p = await post('/remote/api/pair', { code: start.body.code, name: 'Older page' });
    assert.equal(p.status, 200, JSON.stringify(p.body)); older = p.body.token;
    const k = await freshWindow();
    await olderStop(); await until('the Stop over the link', () => windowStops[k] === 1);
    const n0 = polls.stop; cut = true; sockets.at(-1)!.ws.close();
    await until('the polls to return', () => polls.stop > n0);
    await sleep(500);   // a poll that took it for a new one would be answered at once
    assert.equal(windowStops[k], 1);
    cut = false;
  });
  await proof('a_stop_just_after_the_line_broke_still_stops_her', 'remoteRelay.ts startRemoteRelay seen/rest; remote-tai.mjs POST /remote/api/stop', async () => {
    cut = false; const k = await freshWindow();
    cut = true; sockets.at(-1)!.ws.close();
    await until('Home to have lost the window', async () => (await linkStatus()).windows === 0);
    await olderStop();
    await until('the Stop by the older poll', () => windowStops[k] === 1, 4000);
    cut = false;
    await until('the line to come back', () => desktopLink().status.state === 'ready');
  });
  cut = false;

  await proof('chrome_status_follows_the_window_and_the_lock_is_let_go', 'tia-link.mjs chromeIs/spending; desktopLink.ts TAB_LOCK', async () => {
    const held = locks.filter(l => !l.released); assert.equal(held.length, 1); assert.equal(held[0]!.name, TAB_LOCK); assert.equal(held[0]!.mode, 'shared');
    let mark = line.got.length;
    const fresh = (awake: boolean) => line.until((m: any) => line.got.indexOf(m) >= mark && m.type === 'chrome.status' && m.body.awake === awake, `chrome.status awake ${awake}`);
    await closeWindow();
    const off = (await fresh(false)).body; assert.match(off.why, /awake on your Mac/);
    await until('the lock to be let go', () => locks.every(l => l.released));
    const make = await line.ask('make', { contract: '0'.repeat(64), request: {} });
    assert.equal(make.ok, false); assert.equal(make.code, 'tab-not-awake'); assert.equal(make.reason, 'LocAI tab isn’t awake on your Mac');
    mark = line.got.length;
    await openWindow();
    assert.deepEqual((await fresh(true)).body.capabilities, [...TAB_CAPABILITIES].sort());
  });

  const texts = (t: LinkTurn[]) => t.map(x => [x.role, x.where, x.text, x.done]);
  await proof('handoff_to_tia_home_and_back_by_delta_and_snapshot', 'service.mjs claim/release/turn; homeMind.ts; desktopLink.ts gatherAway/dismissAway; tia-link.mjs welcome', async () => {
    dismissAway();
    const busy = await call('/tai/home/turn', { text: 'while the window has her' });
    assert.equal(busy.code, 409); assert.equal(busy.body.code, 'WINDOW_HAS_HER');
    let s = (await call('/tai/home/status')).body; assert.equal(s.holder, 'window'); assert.equal(s.home.state, 'off'); assert.equal(s.home.pid, null); assert.equal(s.lock, null);
    await closeWindow();
    await until('the line to be gone', async () => (await linkStatus()).windows === 0);

    const typed = await call('/tai/home/turn', { text: 'a made-up typed question' }); assert.equal(typed.code, 200, JSON.stringify(typed.body));
    s = (await call('/tai/home/status')).body; assert.equal(s.holder, 'home'); const pid = s.home.pid; assert.ok(pid);
    assert.equal((await linkStatus()).holder, 'home');
    await got('response.completed', b => b.text === typed.body.reply, 'the typed reply');
    assert.equal((await line.ask('say', { text: 'a made-up question from the phone' })).ok, true);
    const u = (await got('turn.user', b => b.where === 'home' && b.text === 'a made-up question from the phone')).body;
    const started = (await got('response.started', b => b.turnId === u.turnId)).body;
    const phoneReply = (await got('response.completed', b => b.responseId === started.responseId)).body.text;
    const expected = [['user', 'home', 'a made-up typed question', true], ['assistant', 'home', typed.body.reply, true], ['user', 'home', 'a made-up question from the phone', true], ['assistant', 'home', phoneReply, true]];

    await openWindow();
    assert.equal(desktopLink().status.resumed, 'delta');
    s = (await call('/tai/home/status')).body; assert.equal(s.holder, 'window'); assert.equal(s.home.state, 'off'); assert.equal(s.home.pid, null);
    assert.throws(() => { process.kill(pid, 0); if (!/\) Z /.test(readFileSync(`/proc/${pid}/stat`, 'utf8'))) return; throw new Error('gone'); });
    await until('what happened while closed', () => desktopLink().away.length >= 4 && desktopLink().away.every(t => t.done));
    assert.deepEqual(texts(desktopLink().away), expected, 'delta');

    // A reload before "Got it": the place kept is still the one from before, so it all comes again, once each.
    let shown = desktopLink().away;
    await closeWindow(); await openWindow();
    assert.equal(desktopLink().status.resumed, 'delta');
    await until('it all again', () => desktopLink().away !== shown && desktopLink().away.length >= 4 && desktopLink().away.every(t => t.done));
    assert.deepEqual(texts(desktopLink().away), expected, 'reload before "Got it"');

    shown = desktopLink().away;
    await closeWindow(); localStorage.removeItem('locai:tia-link:place:v1');
    await openWindow();
    assert.equal(desktopLink().status.resumed, 'snapshot');
    await until('the snapshot', () => desktopLink().away !== shown && desktopLink().away.length >= 4);
    assert.deepEqual(texts(desktopLink().away), expected, 'snapshot');

    dismissAway(); assert.deepEqual(desktopLink().away, []);
    for (const how of ['delta', 'snapshot']) {
      await closeWindow(); if (how === 'snapshot') localStorage.removeItem('locai:tia-link:place:v1');
      await openWindow();
      emitNeed({ id: `test:after-${how}`, kind: 'approval', urgency: 'soon', line: 'A made-up marker.', target: { space: 'tia', view: 'today', id: how } });
      await got('needs', b => b.needs.some((x: any) => x.id === `test:after-${how}`));
      assert.deepEqual(desktopLink().away, [], `dismissed turns do not come back (${how})`);
      clearNeed(`test:after-${how}`);
    }
  });
} finally {
  await closeWindow().catch(() => undefined);
  if (line?.status === 101) await line.close();
  if (child.exitCode === null) { child.kill('SIGTERM'); await exited; }
  rmSync(root, { recursive: true, force: true });
}

/* ── the client's own rules, over a scripted socket ── */
const realDocument = globalThis.document;
const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
(globalThis as any).document = page;
function scripted(times: Record<string, number>, answer: { pong: boolean } = { pong: true }) {
  const lines: any[] = [], statuses: LinkStatus[] = [], events: LinkEvent[] = [];
  let kept: string | null = null;
  class Fake {
    readyState = 0; sent: any[] = []; onopen: any = null; onmessage: any = null; onclose: any = null; onerror: any = null;
    constructor() { lines.push(this); queueMicrotask(() => { this.readyState = 1; this.onopen?.({}); }); }
    send(text: string) { const m = JSON.parse(text); this.sent.push(m); if (m.type === 'hello') queueMicrotask(() => this.say('welcome', { protocol: LINK.version, home: { version: 't', epoch: 'e1' }, features: [], resume: m.body.lastSeq === null ? 'snapshot' : 'delta' }, 1)); if (m.type === 'ping' && answer.pong) queueMicrotask(() => this.say('pong', {}, 1)); }
    say(type: string, body: unknown, seq: number) { this.onmessage?.({ data: JSON.stringify({ v: LINK.version, seq, epoch: 'e1', type, at: 1, body }) }); }
    end(code: number) { this.readyState = 3; this.onclose?.({ code, reason: '' }); }
    close() { this.readyState = 3; }
  }
  const client = createTiaLinkClient({ where: async () => ({ url: 'ws://x', protocols: [] }), app: { name: 't', version: '1' }, device: 'mac', tz: () => 'UTC', times, WebSocketImpl: Fake as never,
    kept: { get: () => kept, set: v => { kept = v; } }, onEvent: e => events.push(e), onStatus: s => statuses.push(s) });
  return { client, lines, statuses, events, ready: () => until('ready', () => client.status().state === 'ready') };
}
const FAST = { pingEvery: 30, pongWithin: 60, openWithin: 1000, backFirst: 10, backMost: 200, answer: 5000 };

await proof('client_drops_a_silent_line_and_resends_under_the_same_id', 'client.ts ping/drop/send', async () => {
  const answer = { pong: true }, t = scripted(FAST, answer);
  try {
    t.client.start(); await t.ready();
    await until('some pings', () => t.lines[0].sent.filter((m: any) => m.type === 'ping').length >= 2); assert.equal(t.lines.length, 1, 'an answered line is kept');
    const ack = t.client.send('say', { text: 'made-up' }, 'intent-0000000000001');
    assert.ok(t.lines[0].sent.some((m: any) => m.id === 'intent-0000000000001'));
    answer.pong = false; await until('a new line', () => t.lines.length === 2); answer.pong = true;
    await until('it sent again', () => t.lines[1].sent.some((m: any) => m.type === 'say' && m.id === 'intent-0000000000001'));
    t.lines[1].say('ack', { id: 'intent-0000000000001', ok: true }, 1); assert.equal((await ack).ok, true);
    t.lines[1].end(1006); await until('a third line', () => t.lines.length === 3); await t.ready();
    assert.equal(t.lines[2].sent.some((m: any) => m.type === 'say'), false, 'an answered one is not sent again');
  } finally { t.client.stop(); }
});

await proof('client_shows_a_refusal_and_does_not_hammer_but_tries_when_he_looks', 'client.ts SETTLED/again/wake', async () => {
  for (const code of [4003, 4004]) {
    const t = scripted({ ...FAST, pingEvery: 10_000, backMost: 60_000 });
    try {
      t.client.start(); await t.ready();
      t.lines[0].end(code);
      assert.equal(t.client.status().state, 'refused'); assert.equal(t.client.status().why, LINK.closeReasons[String(code)]); assert.ok(t.client.status().why);
      await sleep(150); assert.equal(t.lines.length, 1, 'not tried again at once');
      page.visibilityState = 'hidden'; page.dispatchEvent(new Event('visibilitychange')); await sleep(20); assert.equal(t.lines.length, 1);
      page.visibilityState = 'visible'; page.dispatchEvent(new Event('visibilitychange'));
      await until('a new line at once', () => t.lines.length === 2, 1000); await t.ready();
    } finally { t.client.stop(); }
  }
});

await proof('client_last_seq_never_goes_back', 'client.ts take/keep', async () => {
  const t = scripted({ ...FAST, pingEvery: 10_000 });
  try {
    t.client.start(); await t.ready();
    t.lines[0].say('visual', { state: 'idle' }, 10); assert.equal(t.client.lastSeq(), 10);
    t.lines[0].say('visual', { state: 'thinking' }, 4); assert.equal(t.client.lastSeq(), 10);
    t.lines[0].end(1006); await until('a new line', () => t.lines.length === 2); await t.ready();
    const hello = t.lines[1].sent.find((m: any) => m.type === 'hello'); assert.equal(hello.body.lastSeq, 10); assert.equal(hello.body.epoch, 'e1');
    assert.equal(t.client.lastSeq(), 10);
  } finally { t.client.stop(); }
});

await proof('client_replaced_waits_until_he_looks', 'client.ts YIELDED/again', async () => {
  const t = scripted({ ...FAST, pingEvery: 10_000 });
  try {
    t.client.start(); await t.ready();
    t.lines[0].end(4008);
    assert.equal(t.client.status().state, 'refused'); assert.equal(t.client.status().why, LINK.closeReasons['4008']);
    await sleep(400); assert.equal(t.lines.length, 1, 'twice the longest pause, and it did not come back by itself');
    page.visibilityState = 'visible'; page.dispatchEvent(new Event('visibilitychange'));
    await until('a new line when he looks', () => t.lines.length === 2, 1000); await t.ready();
  } finally { t.client.stop(); }
});

await proof('client_voice_start_on_a_broken_line_is_gone_and_a_say_is_sent_again', 'client.ts again NOT_QUEUED', async () => {
  const t = scripted({ ...FAST, pingEvery: 10_000 });
  try {
    t.client.start(); await t.ready();
    const voice = t.client.send('voice.start', { sampleRate: 16000, channels: 1 }), say = t.client.send('say', { text: 'made-up' }, 'intent-0000000000002');
    t.lines[0].end(1006);
    const v = await voice; assert.equal(v.ok, false); assert.equal(v.code, 'gone');
    await until('a new line', () => t.lines.length === 2); await t.ready();
    await until('the say sent again', () => t.lines[1].sent.some((m: any) => m.id === 'intent-0000000000002'));
    assert.equal(t.lines[1].sent.some((m: any) => m.type === 'voice.start'), false);
    t.lines[1].say('ack', { id: 'intent-0000000000002', ok: true }, 2); assert.equal((await say).ok, true);
  } finally { t.client.stop(); }
});

/* A window over a scripted socket. */
async function scriptedWindow(check: (w: { say(type: string, body: unknown): void; sent: any[]; submitted: string[] }) => Promise<void>) {
  const lines: any[] = [], submitted: string[] = []; let seq = 0;
  class Fake {
    readyState = 0; sent: any[] = []; onopen: any = null; onmessage: any = null; onclose: any = null; onerror: any = null;
    constructor() { lines.push(this); queueMicrotask(() => { this.readyState = 1; this.onopen?.({}); }); }
    send(text: string) { const m = JSON.parse(text); this.sent.push(m); if (m.type === 'hello') queueMicrotask(() => this.say('welcome', { protocol: LINK.version, home: { version: 't', epoch: 'e-window' }, features: [], resume: 'delta' })); }
    say(type: string, body: unknown) { this.onmessage?.({ data: JSON.stringify({ v: LINK.version, seq: ++seq, epoch: 'e-window', type, at: 1, body }) }); }
    close() { this.readyState = 3; }
  }
  const end = startDesktopLink({ session, subscribe: () => () => {}, stop: async () => {}, idleRetryMs: 60_000, fetchImpl: (async () => new Response('{}', { status: 503 })) as typeof fetch,
    submit: async (text: string) => { submitted.push(text); return { accepted: false as const, code: 'NO', reason: 'made-up refusal' } as never; } },
    { where: async () => ({ url: 'ws://x', protocols: [] }), WebSocketImpl: Fake as never, composer: false, times: { pingEvery: 10_000 } });
  try {
    await until('ready', () => desktopLink().status.state === 'ready');
    await check({ say: (type, body) => lines[0].say(type, body), sent: lines[0].sent, submitted });
  } finally { end(); }
}

await proof('a_tab_request_past_its_time_is_neither_acknowledged_nor_done', 'desktopLink.ts heard tab.request until', () => scriptedWindow(async w => {
  w.say('tab.request', { requestId: 'ask-late', kind: 'say', body: { text: 'too late' }, until: Date.now() - 1 });
  w.say('tab.request', { requestId: 'ask-now', kind: 'say', body: { text: 'in time' }, until: Date.now() + 60_000 });
  await until('the one in time answered', () => w.sent.some(m => m.type === 'tab.result' && m.body.requestId === 'ask-now'));
  assert.deepEqual(w.sent.filter(m => m.type === 'tab.ack').map(m => m.body.requestId), ['ask-now']);
  assert.equal(w.sent.some(m => m.body?.requestId === 'ask-late'), false);
  assert.deepEqual(w.submitted, ['in time']);
}));

await proof('a_dismissed_away_turn_does_not_come_back_on_a_later_event', 'desktopLink.ts dismissAway/heard/gatherAway', () => scriptedWindow(async w => {
  dismissAway(); const at = Date.now() + 1;
  w.say('turn.user', { turnId: 'h1', text: 'made-up, while closed', where: 'home', startedAt: at });
  w.say('response.started', { responseId: 'hr1', where: 'home', startedAt: at });
  await until('two away turns', () => desktopLink().away.length === 2);
  dismissAway(); assert.deepEqual(desktopLink().away, []);
  w.say('response.completed', { responseId: 'hr1', text: 'late words' });
  assert.deepEqual(desktopLink().away, []);
  w.say('turn.user', { turnId: 'h2', text: 'a newer made-up one', where: 'home', startedAt: at + 1000 });
  await until('the newer one', () => desktopLink().away.length > 0);
  assert.deepEqual(desktopLink().away.map(t => t.id), ['h2']);
  dismissAway();
}));

/* v6.8.8.13 s5, Ty's ruling of 24 December (rule 19, was a_phone_never_starts_paying_nor_adds_a_tool_or_fast): a phone may choose a paid
   brain for its own messages; it still never makes or changes the Mac's paid brain, nor adds a tool or a faster price. */
await proof('a_phones_paid_pick_is_its_own_and_adds_no_tool_or_fast', 'mindSide.ts pickBrain', async () => {
  const mind = createLinkMind({ where: 'window', publish: () => {}, session, subscribe: () => () => {}, submit, stop });
  const pick = (brain: string, settings: object = {}) => mind.handle('brain.pick', { brain, settings, remote: true });
  const models = paidModels(), tooled = models.find(m => paidToolOffers(m).length > 0)!, other = models.find(m => m.id !== tooled.id)!, tool = paidToolOffers(tooled)[0]!.id;
  const allowedWas = paidBrainAllowed(), phones = (r: { result?: unknown }) => (r.result as { phone?: { id: string; choice: { model: string; tools: string[] } } } | undefined)?.phone;
  setPaidBrainAllowed(true); setPaidChoice(null); setPaidKeysForTests(() => 'made-up-key');
  try {
    assert.equal((await pick(PCC_ID)).ok, true);
    const first = await pick(paidBrainId(other.id)); assert.equal(first.ok, true, JSON.stringify(first));
    assert.equal(phones(first)?.id, paidBrainId(other.id)); assert.equal(phones(first)?.choice.model, other.id); assert.equal(paidChoice(), null, 'the Mac’s choice is not made');
    setPaidChoice({ model: other.id, level: other.defaultLevel, maxOutput: 1024, tools: [] });   // chosen at the Mac
    const swap = await pick(paidBrainId(tooled.id)); assert.equal(swap.ok, true, JSON.stringify(swap)); assert.equal(phones(swap)?.choice.model, tooled.id); assert.equal(paidChoice()?.model, other.id, 'nor changed');
    assert.equal((await pick(paidBrainId(tooled.id), { tools: [tool] })).code, 'mac-only-loosen'); assert.deepEqual(paidChoice()?.tools, []);
    assert.equal((await pick(paidBrainId(tooled.id), { fast: true })).code, 'mac-only-loosen'); assert.ok(!paidChoice()?.fast);
    setPaidChoice({ ...paidChoice()!, model: tooled.id, level: tooled.defaultLevel, tools: [tool] });
    const kept = await pick(paidBrainId(tooled.id), { tools: [tool] }); assert.equal(kept.ok, true, `a tool already on may go with it: ${JSON.stringify(kept)}`); assert.deepEqual(phones(kept)?.choice.tools, [tool]);
    assert.equal((await pick(PCC_ID)).ok, true); assert.equal(paidChoice(), null);
  } finally { setPaidChoice(null); setPaidBrainAllowed(allowedWas); setPaidKeysForTests(null); mind.stop(); }
});

await proof('a_phones_turn_posts_what_it_was_billed', 'remoteRelay.ts spentOfReply/spentSince/handle', async () => {
  const run = async (conversation: string, mode: string, route: object | undefined, rows: Array<[number | null, string?]>) => {
    let list: any[] = []; const posted: any[] = [];
    const runner = createRemoteRunner({ session: () => ({ sessionId: conversation, mode, activeResponseId: null, turns: list }) as unknown as TaiSessionV1,
      fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).endsWith('/outbox')) posted.push(JSON.parse(String(init?.body))); return new Response('{}'); }) as typeof fetch,
      submit: async () => {
        for (const [usd, where] of rows) noteSpend(usd, { conversation: where ?? conversation, model: 'made-up-model', what: 'answer' });
        list = [{ id: 'u', role: 'user', text: 'x' }, { id: 'a', role: 'assistant', responseId: 'r', generatedText: 'made-up reply', heardText: '', delivery: 'text-only', textCompletedAt: 1, ...(route ? { route } : {}) }];
        return { accepted: true as const, turnId: 'u', done: Promise.resolve() };
      } });
    await runner.handle({ kind: 'turn', id: `rt-${conversation}`, text: 'x', deviceId: 'd', deviceName: 'iPhone', lookSenses: false, via: 'link' });
    runner.stop(); assert.equal(posted.length, 1); assert.equal(posted[0].status, 'answered', JSON.stringify(posted[0])); return posted[0];
  };
  const voice = await run('c-voice', 'xai-realtime', undefined, []); assert.ok('spentUsd' in voice); assert.equal(voice.spentUsd, null);
  const paid = await run('c-paid', 'apple-intelligence', { paidSpend: { costUsd: 0.02 } }, [[0.02], [0.005], [9, 'another conversation']]);
  assert.ok(Math.abs(paid.spentUsd - 0.025) < 1e-9, `posted ${paid.spentUsd}`); assert.equal(paid.unpriced, 0);
  const free = await run('c-free', 'apple-intelligence', undefined, []); assert.equal('spentUsd' in free, false);
});

/* The recorded fixtures: every message in them is one the contract knows, and the client takes what Home says without an error. */
if (!fixtures.length) console.log('SKIP v68813.s4.link_fixtures_are_taken_by_the_client — no fixture is recorded yet');
else await proof('fixtures_are_taken_by_the_client', 'contracts/tia-link/fixtures; client.ts take; protocol.ts eventOf/intentOf', async () => {
  const errors: unknown[] = [], onError = (e: unknown) => { errors.push(e); };
  process.on('unhandledRejection', onError);
  const t = scripted({ ...FAST, pingEvery: 10_000 });
  try {
    t.client.start(); await t.ready();
    for (const { name, text } of fixtures) {
      const messages: any[] = [], find = (v: any) => { if (!v || typeof v !== 'object') return; if (typeof v.type === 'string' && 'v' in v && 'body' in v) { messages.push(v); return; } for (const x of Object.values(v)) find(x); };
      find(JSON.parse(text));
      assert.ok(messages.length, `${name} holds no message`);
      for (const m of messages) {
        if (!('seq' in m)) { assert.ok(intentOf(m), `${name}: the intent ${m.type} is not the contract's`); continue; }
        assert.ok(eventOf(m), `${name}: the event ${m.type} is not the contract's`);
        if (m.type === 'challenge' || m.type === 'welcome') continue;   // a handshake's, which would end a line already open
        const before = t.events.length;
        t.lines[0].onmessage?.({ data: JSON.stringify(m) });
        if (!['ping', 'pong', 'ack'].includes(m.type)) assert.equal(t.events.length, before + 1, `${name}: the client did not take ${m.type}`);
      }
    }
    await sleep(20); assert.deepEqual(errors, []); assert.equal(t.client.status().state, 'ready');
  } finally { t.client.stop(); process.off('unhandledRejection', onError); }
});
(globalThis as any).document = realDocument;

/* protocol.ts's two lists against the contract's, read with the compiler's own parser. */
provesStatic({ claim: undefined as never, id: 'v68813.s4.link_types_name_exactly_the_contract', sourceRef: 'link/protocol.ts EventBodies/IntentBodies; contracts/tia-link/schema.json' }, () => {
  const ts = createRequire(join(process.cwd(), 'package.json'))('typescript') as typeof import('typescript');
  const src = ts.createSourceFile('protocol.ts', readFileSync('src/utils/tai/link/protocol.ts', 'utf8'), ts.ScriptTarget.Latest, true);
  const names = (iface: string) => { let out: string[] = []; src.forEachChild(n => { if (ts.isInterfaceDeclaration(n) && n.name.text === iface) out = n.members.map(m => (m.name as import('typescript').Identifier | import('typescript').StringLiteral).text); }); return out.sort(); };
  assert.deepEqual(names('EventBodies'), [...EVENTS].sort());
  assert.deepEqual(names('IntentBodies'), [...INTENTS].sort());
});

finishEvidenceSuite('v68813-s4-desktop-link');
