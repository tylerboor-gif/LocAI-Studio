// v6.8.6.3 Stage 3 Gate F — the Ask TAI endpoint for the owner's iPhone Shortcut, against the REAL launcher process
// (scripts/dev-local.mjs, launcher only, test ports) with its real Remote TAI listener, the real relay (remoteRelay.ts),
// the real governed dispatcher and the real calendar host rule (calendarIntent.ts). TAI's brain is a scripted stand-in;
// the calendar WRITE is a recording stand-in. Requests are shaped the way Tailscale Serve is documented to forward them.
// Nothing here is evidence about iPhone Shortcuts, Siri, the Action button, the Watch, cellular or Serve itself.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setDispatchInputsForTests, resetDispatcherForTests, onCapabilityPhase2, registerCapabilityExecutor, type Phase2Record } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { loadShortcutPrefs } from '../../src/utils/tai/shortcutPrefs';
import { loadCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import '../../src/utils/tai/senses/calendar';
import { withCalendarRequests, addEventFromWords } from '../../src/utils/tai/senses/calendarIntent';
import { startRemoteRelay } from '../../src/utils/tai/remote/remoteRelay';
import { bindTurnOrigin, closeTurnOrigin, type TurnOrigin } from '../../src/utils/tai/origin/turnOrigin';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { REMOTE_ROUTES } from '../../scripts/remote/remote-tai.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const LP = 24000 + Math.floor(Math.random() * 4000), RP = LP + 5000, OWNER = 'owner@example.com', TS_HOST = 'mac.tailnet-1234.ts.net';
type Res = { status: number; body: string; json: any };
const raw = (port: number, path: string, o: { method?: string; headers?: Record<string, string>; body?: unknown } = {}) => new Promise<Res>((resolve, reject) => {
  const body = o.body === undefined ? undefined : JSON.stringify(o.body);
  const r = request({ host: '127.0.0.1', port, path, method: o.method ?? (body ? 'POST' : 'GET'), headers: { ...(o.headers ?? {}), ...(body ? { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(body)) } : {}) }, timeout: 40000 }, res => {
    let b = ''; res.on('data', c => { b += c; }); res.on('end', () => { let j: any = null; try { j = JSON.parse(b); } catch { /* html */ } resolve({ status: res.statusCode ?? 0, body: b, json: j }); });
  });
  r.on('error', reject); if (body) r.write(body); r.end();
});
const local = (path: string, body?: unknown) => raw(LP, `/tai/remote/${path}`, { headers: { Host: `127.0.0.1:${LP}`, 'X-LocAI-Client': 'locai-app' }, body });
const remote = (path: string, o: { token?: string; login?: string | null; body?: unknown; method?: string } = {}) =>
  raw(RP, path, { method: o.method, body: o.body, headers: { Host: TS_HOST, ...(o.login === null ? {} : { 'Tailscale-User-Login': o.login ?? OWNER }), ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}) } });
const ask = (token: string, body: unknown) => remote('/remote/api/ask', { token, body });

// ── the "Mac": dispatcher fixture inputs, the calendar host rule over a stand-in brain, a recording calendar write ──
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } })] } } } as never,
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: {}, navigator: true });
resetDispatcherForTests(); setDispatchInputsForTests(inputs);
const phase2: Phase2Record[] = []; onCapabilityPhase2(r => { phase2.push(r); });
const writes: Array<Record<string, unknown>> = [];
registerCapabilityExecutor('sense.calendar.create', async (args) => { writes.push({ ...args }); return { value: { created: true, calendar: 'Home', eventId: `ev-${writes.length}` } }; });
const LONG = 'The mix sits well. '.repeat(40).trim();
const brain = { source: 'qwen-local', model: { requested: 'stand-in', resolved: 'stand-in' }, streaming: false, availability: async () => ({ available: true }),
  // v6.8.8.8 s7B Gate L: no word rule takes "add … to my calendar" any more; the on-device read (kind calendar_event) and the deep
  // brain's add_event tool both reach addEventFromWords, so the stand-in brain does what they do for that sentence.
  respond: async (text: string, ctx: TaiResponderContext) => {
    if (/to my calendar/.test(text)) { const r = await addEventFromWords(text, ctx, { verifyWaitMs: 10 }); ctx.onText?.(r.text); return r.text; }
    return /long/.test(text) ? LONG : `TAI heard: ${text}`;
  } } as unknown as TaiResponder;
const tai = withCalendarRequests(brain, { verifyWaitMs: 10 });
let turns: TaiSessionV1['turns'] = [], submits = 0, seq = 0;
const session = () => ({ turns, activeResponseId: null } as unknown as TaiSessionV1);
const submit = async (text: string, origin: TurnOrigin) => {
  submits++; const turnId = `typed-${++seq}`; turns = [...turns, { id: turnId, role: 'user', text } as never]; bindTurnOrigin(turnId, origin);
  const done = (async () => { const reply = await tai.respond(text, { turnIndex: seq, origin: 'typed', currentTurnId: turnId, sessionId: 's' } as TaiResponderContext);
    turns = [...turns, { id: `a-${seq}`, role: 'assistant', responseId: `r-${seq}`, generatedText: reply, heardText: '' } as never]; })().finally(() => closeTurnOrigin(turnId));
  return { accepted: true, turnId, done };
};
const fetchImpl = ((input: RequestInfo | URL, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${LP}`), init)) as typeof fetch;

const child = spawn(process.execPath, ['scripts/dev-local.mjs'], { env: { ...process.env, LOCAI_LAUNCHER_TEST_PORT: String(LP), LOCAI_LAUNCHER_ONLY: '1', LOCAI_REMOTE_TEST_PORT: String(RP), LOCAI_TAI_REMOTE_DIR_FOR_TESTS: mkdtempSync(join(tmpdir(), 'locai-ask-test-')) }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; child.stdout.on('data', c => { log += c; }); child.stderr.on('data', c => { log += c; });
let stopRelay: (() => void) | null = null;
try {
  const end = Date.now() + 20000;
  while (!/listening on 127\.0\.0\.1:/.test(log)) { if (Date.now() > end || child.exitCode != null) throw new Error(`launcher did not start: ${log.slice(-800)}`); await new Promise(r => setTimeout(r, 50)); }
  // v6.8.8.13 s4: this relay stands in for an open LocAI window, and an open window says it has TIA (home/windowHold.ts). Without it, on a Mac,
  // TIA Home is what answers a phone, as it should (run 51674316628).
  assert.equal((await raw(LP, '/tai/home/claim', { headers: { Host: `127.0.0.1:${LP}`, 'X-LocAI-Client': 'locai-app' }, body: { id: 'window-standing-in' } })).json.granted, true);
  await local('settings', { ownerLogin: OWNER }); await local('settings', { enabled: true });
  const pair = async (name: string) => { const { code } = (await local('pair/start', {})).json; return (await remote('/remote/api/pair', { body: { code, name } })).json.token as string; };
  const page = await pair('Ty iPhone'), shortcut = await pair('Ask TAI shortcut');
  stopRelay = startRemoteRelay({ submit, session, stop: () => {}, fetchImpl, idleRetryMs: 100 });
  { const e2 = Date.now() + 5000; while (!(await local('state')).json.relayOnline && Date.now() < e2) await new Promise(r => setTimeout(r, 50)); }

  await provesAsync({ claim: 'v6863.f_ask_tai', id: 'v6863.f.ask_is_allowlisted_and_needs_identity_and_credential', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'remote-tai.mjs REMOTE_ROUTES + authorize (POST /remote/api/ask)' }, async () => {
    assert.ok(REMOTE_ROUTES.includes('POST /remote/api/ask'));
    assert.equal((await remote('/remote/api/ask', { body: { text: 'hi' } })).json.reason, 'device', 'owner identity without a credential opens nothing');
    assert.equal((await remote('/remote/api/ask', { login: 'stranger@example.com', token: shortcut, body: { text: 'hi' } })).json.reason, 'identity', 'a stolen credential without the owner identity');
    assert.equal((await remote('/remote/api/ask', { login: null, token: shortcut, body: { text: 'hi' } })).status, 403);
    assert.equal((await remote('/remote/api/ask', { token: shortcut, method: 'GET' })).status, 404, 'POST only');
    assert.equal(submits, 0, 'nothing reached TAI');
  });

  await provesAsync({ claim: 'v6863.f_ask_tai', id: 'v6863.f.test_ping_is_shown_on_the_mac', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'POST /remote/api/ask {ping} → view().askPing → TaiRemoteAccessPanel' }, async () => {
    const r = await ask(shortcut, { ping: true }); assert.equal(r.status, 200); assert.equal(r.json.status, 'ping'); assert.match(r.json.reply, /reached your Mac/);
    const s = (await local('state')).json; assert.equal(s.askPing.device, 'Ask TAI shortcut'); assert.ok(Date.now() - s.askPing.at < 10000);
    assert.equal(submits, 0, 'a ping runs no turn');
  });

  await provesAsync({ claim: 'v6863.f_ask_tai', id: 'v6863.f.short_reply_link_and_origin', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'ask → queueTurn(via ask) → relay → typed turn → outbox → shortReply / linkFor' }, async () => {
    const r = await ask(shortcut, { text: 'What is on the mixing desk?' });
    assert.equal(r.json.status, 'answered'); assert.equal(r.json.reply, 'TAI heard: What is on the mixing desk?');
    assert.match(r.json.link, /^https:\/\/mac\.tailnet-1234\.ts\.net\/remote\/#turn=rt-[a-f0-9]{12}$/);
    const long = await ask(shortcut, { text: 'tell me the long version' });
    assert.equal(long.json.full, true); assert.ok(long.json.reply.length < 480); assert.match(long.json.reply, /\(The full answer is in the link\.\)$/);
    // The owner's page (another paired device) can open the linked Ask TAI turn, with its question.
    const id = long.json.link.split('#turn=')[1];
    const t = (await remote(`/remote/api/turn?id=${id}`, { token: page })).json; assert.equal(t.via, 'ask'); assert.equal(t.text, 'tell me the long version'); assert.equal(t.reply, LONG);
    assert.equal(t.origin, 'remote:Ask TAI shortcut');
    // A page turn stays private to its device.
    const said = (await remote('/remote/api/say', { token: page, body: { text: 'page only' } })).json;
    await remote(`/remote/api/turn?id=${said.id}&wait=5000`, { token: page });
    assert.equal((await remote(`/remote/api/turn?id=${said.id}`, { token: shortcut })).status, 404);
  });

  await provesAsync({ claim: 'v6863.f_ask_tai', id: 'v6863.f.replay_key_never_runs_twice', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'remote-tai.mjs ask nonces (requestId)' }, async () => {
    const before = submits;
    const a = await ask(shortcut, { text: 'one time only', requestId: 'abc12345-xyz' });
    const b = await ask(shortcut, { text: 'one time only', requestId: 'abc12345-xyz' });
    assert.equal(a.json.link, b.json.link, 'the same turn'); assert.equal(submits, before + 1, 'run once');
    await ask(shortcut, { text: 'one time only', requestId: 'zzz98765-xyz' }); assert.equal(submits, before + 2);
  });

  // Relative to the run date (a fixed date expired on 2026-12-02): "Month D, YYYY" in local time, N days ahead, so 3 PM is always in the future.
  const futureDay = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.toLocaleString('en-US', { month: 'long' })} ${d.getDate()}, ${d.getFullYear()}`; };
  await provesAsync({ claim: 'v6863.f_ask_tai', id: 'v6863.f.approval_is_pending_never_auto_approved_then_answered_on_the_page', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'ask → calendarIntent → dispatcher remote approval (turnId, anyDevice) → GET/POST /remote/api/approvals on the page device' }, async () => {
    const r = await ask(shortcut, { text: `Add Dentist to my calendar on ${futureDay(30)} at 3 PM for 30 minutes` });
    // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
    assert.equal(r.json.status, 'waiting-approval'); assert.match(r.json.reply, /^Waiting for your approval in TIA: Add a calendar event/); assert.match(r.json.approval.summary, /Dentist/);
    assert.equal(writes.length, 0, 'nothing written by asking');
    const list = (await remote('/remote/api/approvals', { token: page })).json.approvals; assert.equal(list.length, 1); assert.equal(list[0].fromThisDevice, false);
    assert.deepEqual(list[0].fields.map((f: { label: string }) => f.label), ['Title', 'Starts', 'Ends']); assert.equal(list[0].fields[0].value, 'Dentist');
    assert.equal((await remote('/remote/api/approve', { token: page, body: { id: list[0].id, approved: true } })).status, 200);
    const id = r.json.link.split('#turn=')[1];
    const t = (await remote(`/remote/api/turn?id=${id}&wait=10000`, { token: page })).json; assert.match(t.reply, /^Added “Dentist” in Home/);
    assert.equal(writes.length, 1); assert.equal(writes[0].title, 'Dentist');
    await new Promise(res => setTimeout(res, 20));
    const rec = phase2.filter(p => p.capability.id === 'sense.calendar.create').at(-1)!;
    assert.equal(rec.request.origin, 'remote:Ask TAI shortcut'); assert.equal(rec.approval?.by, 'owner on Ty iPhone', 'approved on the page device, recorded as such');
    // A declined one writes nothing.
    const r2 = await ask(shortcut, { text: `Add Dentist to my calendar on ${futureDay(31)} at 3 PM` });
    const l2 = (await remote('/remote/api/approvals', { token: page })).json.approvals; await remote('/remote/api/approve', { token: page, body: { id: l2[0].id, approved: false } });
    assert.match((await remote(`/remote/api/turn?id=${r2.json.link.split('#turn=')[1]}&wait=10000`, { token: page })).json.reply, /didn’t add/); assert.equal(writes.length, 1);
  });

  await provesAsync({ claim: 'v6863.f_ask_tai', id: 'v6863.f.rate_limit_revocation_and_off', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'remote-tai.mjs limited(ask) / revoke / setEnabled' }, async () => {
    let limitedAt = 0; for (let i = 0; i < 25 && !limitedAt; i++) if ((await ask(shortcut, { ping: true })).status === 429) limitedAt = i;
    assert.ok(limitedAt > 0, 'Ask TAI has its own rate limit');
    const dev = (await local('state')).json.devices.find((d: { name: string }) => d.name === 'Ask TAI shortcut');
    await local('devices/revoke', { id: dev.id });
    assert.equal((await ask(shortcut, { text: 'still there?' })).json.reason, 'revoked', 'removed on the Mac: refused at once');
    assert.equal((await remote('/remote/api/state', { token: page })).status, 200, 'other devices unaffected');
    await local('settings', { enabled: false });
    let closed = false; try { await ask(page, { text: 'x' }); } catch { closed = true; } assert.ok(closed, 'Remote access off: nothing listens');
  });
} finally {
  stopRelay?.(); child.kill('SIGTERM'); setDispatchInputsForTests(null);
}
finishEvidenceSuite('v6.8.6.3 Stage 3 Gate F — Ask TAI endpoint (real launcher + relay + dispatcher + calendar host rule on Linux; Shortcuts, Siri, the Action button, the Watch and cellular not claimed): all production assertions passed. $0 — no provider, no network.');
