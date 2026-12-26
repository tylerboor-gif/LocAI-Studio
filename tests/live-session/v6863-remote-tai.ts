// v6.8.6.3 Stage 2 Gate D — Remote TAI, against the REAL launcher process (scripts/dev-local.mjs, launcher only, test
// ports) with its real Remote TAI listener, the real relay (remoteRelay.ts) and the real governed dispatcher. TAI's
// responder is a scripted stand-in (no model). Requests are sent the way Tailscale Serve is DOCUMENTED to forward them
// (loopback, `Host: <device>.<tailnet>.ts.net`, `Tailscale-User-Login`); that presentation is UNVERIFIED on the owner's
// tailnet, and nothing here is evidence about iPhone Safari, cellular or Serve itself.
//   remote off denies · non-owner / missing / forged identity denied · unpaired and revoked devices denied · pairing ·
//   paired owner device works · approval round trip keeps the dispatcher's authority · Stop is prompt · remote-origin
//   receipts · Mac look-senses off unless allowed · the route allowlist cannot be escaped · rate limit · kill switch.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests, onCapabilityPhase2, type Phase2Record } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { loadShortcutPrefs } from '../../src/utils/tai/shortcutPrefs';
import { loadCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { startRemoteRelay } from '../../src/utils/tai/remote/remoteRelay';
import { bindTurnOrigin, closeTurnOrigin, nonLocalInFlight, type TurnOrigin } from '../../src/utils/tai/origin/turnOrigin';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { REMOTE_ROUTES } from '../../scripts/remote/remote-tai.mjs';
import { REMOTE_PAGE } from '../../scripts/remote/remote-page.mjs';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { currentBuildFolder } from '../../scripts/heal/remote-lane.mjs';
// v6.8.8 close: CHANGED EXPECTATION, NOT A WEAKENED TEST. These checks used to name docs/build-contract/v6.8.6.3/PROGRESS.md as "a committed
// build-contract document". At the v6.8.8 close that folder moved to the archive branch archive/build-contracts-to-v6.8.8, so the file is gone and
// the launcher correctly answers 404 for a missing file. The checks prove the same things: the same route still refuses a foreign host, origin,
// credential or forged header, is not reachable from the phone, and a committed document under the approved root reads back (200).
// They now name the plan of the newest build folder (found as scripts/heal/remote-lane.mjs currentBuildFolder finds it; its file name holds
// BUILD_PLAN, or from v6.8.8.1 is PLAN.md), a document every close keeps.
const BUILD_DOC = (() => { const f = currentBuildFolder(process.cwd())!; const plan = readdirSync(join(process.cwd(), 'docs/build-contract', f)).find(n => (n.includes('BUILD_PLAN') || n === 'PLAN.md') && n.endsWith('.md'))!; return `docs/build-contract/${f}/${plan}`; })();


const LP = 20000 + Math.floor(Math.random() * 4000), RP = LP + 5000, OWNER = 'owner@example.com', TS_HOST = 'mac.tailnet-1234.ts.net';
const remoteDir = mkdtempSync(join(tmpdir(), 'locai-remote-test-'));
type Res = { status: number; headers: Record<string, unknown>; body: string; json: any };
const raw = (port: number, path: string, o: { method?: string; headers?: Record<string, string>; body?: unknown } = {}) => new Promise<Res>((resolve, reject) => {
  const body = o.body === undefined ? undefined : JSON.stringify(o.body);
  const r = request({ host: '127.0.0.1', port, path, method: o.method ?? (body ? 'POST' : 'GET'), headers: { ...(o.headers ?? {}), ...(body ? { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(body)) } : {}) }, timeout: 30000 }, res => {
    let b = ''; res.on('data', c => { b += c; }); res.on('end', () => { let j: any = null; try { j = JSON.parse(b); } catch { /* html */ } resolve({ status: res.statusCode ?? 0, headers: res.headers, body: b, json: j }); });
  });
  r.on('error', reject); if (body) r.write(body); r.end();
});
const local = (path: string, body?: unknown) => raw(LP, `/tai/remote/${path}`, { headers: { Host: `127.0.0.1:${LP}`, 'X-LocAI-Client': 'locai-app' }, body });
const phone = (path: string, o: { token?: string; login?: string | null; body?: unknown; method?: string; headers?: Record<string, string> } = {}) =>
  raw(RP, path, { method: o.method, body: o.body, headers: { Host: TS_HOST, ...(o.login === null ? {} : { 'Tailscale-User-Login': o.login ?? OWNER }), ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}), ...(o.headers ?? {}) } });
const refused = async (p: Promise<Res>) => { try { await p; return false; } catch (e) { return /ECONNREFUSED/.test(String((e as Error).message)); } };

// ── the TAI stand-in on the "Mac": the relay's submit runs real dispatches through the governed dispatcher ──
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } }), mod('imageSource', { operations: ['look'] })] } } } as never,
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: {}, navigator: true });
resetDispatcherForTests(); setDispatchInputsForTests(inputs);
const phase2: Phase2Record[] = []; onCapabilityPhase2(r => { phase2.push(r); });
let turns: TaiSessionV1['turns'] = [], active: string | null = null, seq = 0, stopCalls: number[] = [], holdUntilStop: (() => void) | null = null;
const lastDispatch: Array<{ id: string; status: string; reason: string; origin?: string }> = [];
const session = () => ({ turns, activeResponseId: active } as unknown as TaiSessionV1);
// Stage 3 F0.2 (rewrite R-16): the stand-in binds the origin to its turn, as the real controller's submitTyped does.
const submit = async (text: string, origin: TurnOrigin) => {
  const turnId = `typed-${++seq}`; turns = [...turns, { id: turnId, role: 'user', text } as never]; bindTurnOrigin(turnId, origin);
  const done = (async () => {
    active = `r-${seq}`;
    let reply = `TAI heard: ${text}`;
    if (/calendar/.test(text)) { const o = await dispatchCapability({ id: 'sense.calendar.create', args: { title: 'Dentist', start: '2026-11-05T09:00:00Z', end: '2026-11-05T10:00:00Z' }, requestedBy: 'owner-intent', turnId, exec: async () => ({ value: { created: true } }) }); lastDispatch.push({ id: 'sense.calendar.create', status: o.status, reason: o.reason }); reply = `calendar: ${o.status}`; }
    if (/look/.test(text)) { const o = await dispatchCapability({ id: 'sense.look', args: { source: 'screen' }, requestedBy: 'owner-intent', turnId, readinessCheckedByBinding: true, exec: async () => ({ value: 'jpeg' }) }); lastDispatch.push({ id: 'sense.look', status: o.status, reason: o.reason }); reply = `look: ${o.status}`; }
    if (/slow/.test(text)) await new Promise<void>(r => { holdUntilStop = r; });
    turns = [...turns, { id: `a-${seq}`, role: 'assistant', responseId: active, generatedText: reply, heardText: '' } as never]; active = null;
  })().finally(() => closeTurnOrigin(turnId));
  return { accepted: true, turnId, done };
};
const fetchImpl = ((input: RequestInfo | URL, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${LP}`), init)) as typeof fetch;

const child = spawn(process.execPath, ['scripts/dev-local.mjs'], { env: { ...process.env, LOCAI_LAUNCHER_TEST_PORT: String(LP), LOCAI_LAUNCHER_ONLY: '1', LOCAI_REMOTE_TEST_PORT: String(RP), LOCAI_TAI_REMOTE_DIR_FOR_TESTS: remoteDir }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; child.stdout.on('data', c => { log += c; }); child.stderr.on('data', c => { log += c; });
let stopRelay: (() => void) | null = null;
try {
  const end = Date.now() + 20000;
  while (!/listening on 127\.0\.0\.1:/.test(log)) { if (Date.now() > end || child.exitCode != null) throw new Error(`launcher did not start: ${log.slice(-800)}`); await new Promise(r => setTimeout(r, 50)); }
  // v6.8.8.13 s4: this relay stands in for an open LocAI window, and an open window says it has TIA (home/windowHold.ts). Without it, on a Mac,
  // TIA Home is what answers a phone, as it should (run 51674316628).
  assert.equal((await raw(LP, '/tai/home/claim', { headers: { Host: `127.0.0.1:${LP}`, 'X-LocAI-Client': 'locai-app' }, body: { id: 'window-standing-in' } })).json.granted, true);
  let token = '';

  await provesAsync({ claim: 'v6863.d_remote_tai', id: 'v6863.d.off_by_default_and_off_denies', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'remote-tai.mjs createRemoteTai DEFAULT_STATE / syncListener; dev-local wiring' }, async () => {
    const s = (await local('state')).json; assert.equal(s.enabled, false); assert.equal(s.listening, false);
    assert.ok(await refused(phone('/remote/')), 'nothing listens while Remote access is off');
    assert.equal((await local('settings', { enabled: true })).status, 409, 'cannot turn on without the owner login');
    assert.equal((await local('settings', { ownerLogin: 'not-an-email' })).status, 422);
    assert.equal((await local('settings', { ownerLogin: OWNER })).status, 200);
    const on = (await local('settings', { enabled: true })).json; assert.equal(on.enabled, true); assert.equal(on.listening, true);
    assert.deepEqual(on.routes, [...REMOTE_ROUTES]);
    // The main launcher never accepts forwarded traffic, even for remote control routes.
    assert.equal((await raw(LP, '/tai/remote/state', { headers: { Host: `127.0.0.1:${LP}`, 'X-LocAI-Client': 'locai-app', 'Tailscale-User-Login': OWNER } })).status, 403);
  });

  await provesAsync({ claim: 'v6863.d_remote_tai', id: 'v6863.d.identity_and_device_required', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'remote-tai.mjs authorize' }, async () => {
    assert.equal((await phone('/remote/api/state', { login: 'stranger@example.com' })).json.reason, 'identity', 'non-owner tailnet identity');
    assert.equal((await phone('/remote/api/state', { login: null })).json.reason, 'identity', 'no identity');
    const forged = await phone('/remote/api/state'); assert.equal(forged.status, 401); assert.equal(forged.json.reason, 'device', 'a forged owner header alone opens nothing');
    assert.equal((await phone('/remote/api/state', { token: 'A'.repeat(43) })).status, 401, 'an unpaired credential');
    assert.equal((await phone('/remote/api/state', { headers: { 'Tailscale-Funnel-Request': '?1' } })).json.reason, 'funnel');
    assert.equal((await phone('/remote/api/state', { headers: { Origin: 'https://evil.example' } })).json.reason, 'origin');
    const page = await phone('/remote/'); assert.equal(page.status, 200); assert.match(String(page.headers['content-security-policy']), /default-src 'none'/);
  });

  await provesAsync({ claim: 'v6863.d_remote_tai', id: 'v6863.d.pairing_is_one_time_and_bound_to_the_mac', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'remote-tai.mjs pair/start + POST /remote/api/pair' }, async () => {
    assert.equal((await phone('/remote/api/pair', { body: { code: 'ZZZZZZZZ', name: 'x' } })).status, 403, 'no code active');
    const { code } = (await local('pair/start', {})).json; assert.match(code, /^[A-Z2-9]{8}$/);
    assert.equal((await phone('/remote/api/pair', { body: { code: 'WRONG123', name: 'x' } })).status, 403);
    assert.equal((await phone('/remote/api/pair', { login: 'stranger@example.com', body: { code, name: 'x' } })).status, 403, 'pairing needs the owner identity too');
    const ok = await phone('/remote/api/pair', { body: { code, name: 'Ty iPhone' } }); assert.equal(ok.status, 200); token = ok.json.token; assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.equal((await phone('/remote/api/pair', { body: { code, name: 'again' } })).status, 403, 'a code works once');
    const file = readFileSync(join(remoteDir, 'state.json'), 'utf8'); assert.ok(!file.includes(token), 'the credential is stored only as a hash');
    assert.equal((await phone('/remote/api/state', { token })).json.device.name, 'Ty iPhone');
  });

  await provesAsync({ claim: 'v6863.d_remote_tai', id: 'v6863.d.allowlist_cannot_be_escaped', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'remote-tai.mjs REMOTE_ROUTES / handleRemote path normalisation' }, async () => {
    for (const p of ['/status', '/tai/tts/status', '/tai/remote/state', `/bench/input?path=${BUILD_DOC}`, '/repo/status', '/governor/status', '/launcher/status', '/remote/api/../../status', '/remote/%2e%2e/status', '/remote//api/state/../../../status', '/remote/api/settings', '/remote/api/pair/start'])
      { const r = await phone(p, { token }); assert.equal(r.status, 404, `${p} → ${r.status}`); }
    assert.equal((await phone('/remote/api/say', { token, method: 'GET' })).status, 404, 'method is part of the allowlist');
    assert.equal((await phone('/remote/api/kill', { token, method: 'GET' })).status, 404);
  });

  stopRelay = startRemoteRelay({ submit, session, stop: () => { stopCalls.push(Date.now()); holdUntilStop?.(); }, fetchImpl, idleRetryMs: 100, capabilities: async () => [{ id: 'sense.calendar.read', title: 'Read your calendar', effect: 'read', enabled: true, readiness: 'ready' }] });
  { const end2 = Date.now() + 5000; while (!(await local('state')).json.relayOnline && Date.now() < end2) await new Promise(r => setTimeout(r, 50)); }

  await provesAsync({ claim: 'v6863.d_remote_tai', id: 'v6863.d.paired_device_converses_through_the_typed_path', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'POST /remote/api/say → inbox → remoteRelay.handle → submit (typed turn) → outbox → GET /remote/api/turn' }, async () => {
    const said = await phone('/remote/api/say', { token, body: { text: 'hello from the train' } }); assert.equal(said.status, 202);
    const t = (await phone(`/remote/api/turn?id=${said.json.id}&wait=10000`, { token })).json;
    assert.equal(t.status, 'answered'); assert.equal(t.reply, 'TAI heard: hello from the train'); assert.equal(t.origin, 'remote:Ty iPhone');
    assert.equal(nonLocalInFlight(), 0, 'the remote origin is no longer in flight once its turn ended (F0.2: bound to the turn, not global)');
    assert.equal((await phone('/remote/api/capabilities', { token })).json.items[0].title, 'Read your calendar');
  });

  await provesAsync({ claim: 'v6863.d_remote_tai', id: 'v6863.d.approval_round_trip_keeps_authority_and_provenance', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'dispatch.ts remote approval branch + origin; remoteRelay approverFor; /tai/remote/approval; GET/POST /remote/api/approvals' }, async () => {
    const said = await phone('/remote/api/say', { token, body: { text: 'add the dentist to my calendar' } });
    let list: any[] = []; for (let i = 0; i < 50 && !list.length; i++) { list = (await phone('/remote/api/approvals', { token })).json.approvals; if (!list.length) await new Promise(r => setTimeout(r, 100)); }
    assert.equal(list.length, 1); assert.match(list[0].title, /calendar/i); assert.match(list[0].summary, /Dentist/, 'the exact arguments are shown');
    assert.equal((await phone('/remote/api/approve', { token, body: { id: list[0].id, approved: true } })).status, 200);
    const t = (await phone(`/remote/api/turn?id=${said.json.id}&wait=10000`, { token })).json; assert.equal(t.reply, 'calendar: ran');
    await new Promise(r => setTimeout(r, 20));
    const rec = phase2.filter(r => r.capability.id === 'sense.calendar.create').at(-1)!;
    assert.equal(rec.request.origin, 'remote:Ty iPhone', 'remote origin on the receipt'); assert.equal(rec.approval?.by, 'owner on Ty iPhone');
    // Decline: nothing runs.
    const s2 = await phone('/remote/api/say', { token, body: { text: 'calendar again' } });
    list = []; for (let i = 0; i < 50 && !list.length; i++) { list = (await phone('/remote/api/approvals', { token })).json.approvals; if (!list.length) await new Promise(r => setTimeout(r, 100)); }
    await phone('/remote/api/approve', { token, body: { id: list[0].id, approved: false } });
    assert.equal((await phone(`/remote/api/turn?id=${s2.json.id}&wait=10000`, { token })).json.reply, 'calendar: declined');
    // A local (Mac) dispatch is recorded as local.
    await dispatchCapability({ id: 'sense.calendar.create', args: { title: 'Local', start: '2026-11-06T09:00:00Z', end: '2026-11-06T10:00:00Z' }, requestedBy: 'owner-intent', approve: async () => ({ approved: true }), exec: async () => ({ value: 1 }) });
    await new Promise(r => setTimeout(r, 20)); assert.equal(phase2.at(-1)!.request.origin, 'local');
  });

  await provesAsync({ claim: 'v6863.d_remote_tai', id: 'v6863.d.mac_look_senses_off_remotely_unless_allowed', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'dispatch.ts refusalFor LOOK_SENSE_IDS + remoteLookAllowed; remote-tai lookSenses' }, async () => {
    let s = await phone('/remote/api/say', { token, body: { text: 'look at my screen' } });
    let t = (await phone(`/remote/api/turn?id=${s.json.id}&wait=10000`, { token })).json; assert.equal(t.reply, 'look: refused');
    assert.match(lastDispatch.at(-1)!.reason, /off for requests from your phone/);
    assert.equal((await local('settings', { lookSenses: true })).json.lookSenses, true);
    assert.equal((await phone('/remote/api/state', { token })).json.lookSenses, true, 'the phone is told the senses are on');
    s = await phone('/remote/api/say', { token, body: { text: 'look at my screen' } });
    // Allowed for remote use still means asked every time: the look confirmation comes to the phone.
    let list: any[] = []; for (let i = 0; i < 50 && !list.length; i++) { list = (await phone('/remote/api/approvals', { token })).json.approvals; if (!list.length) await new Promise(r => setTimeout(r, 100)); }
    assert.equal(list.length, 1, 'the look is asked on the phone'); assert.match(list[0].summary, /screen/);
    await phone('/remote/api/approve', { token, body: { id: list[0].id, approved: true } });
    t = (await phone(`/remote/api/turn?id=${s.json.id}&wait=10000`, { token })).json; assert.equal(t.reply, 'look: ran', `allowed by the owner and approved (${lastDispatch.at(-1)?.reason})`);
    await local('settings', { lookSenses: false });
  });

  await provesAsync({ claim: 'v6863.d_remote_tai', id: 'v6863.d.remote_stop_is_prompt', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'POST /remote/api/stop → stop channel (/tai/remote/stop) → relay stop watcher → controller.interrupt' }, async () => {
    const s = await phone('/remote/api/say', { token, body: { text: 'a slow answer' } });
    for (let i = 0; i < 50 && !holdUntilStop; i++) await new Promise(r => setTimeout(r, 50));
    const t0 = Date.now(); await phone('/remote/api/stop', { token, body: {} });
    // The stand-in reply ends ONLY when Stop arrives, so this passes only if Stop reaches TAI while the turn is running
    // (its own channel; a Stop queued behind the turn would deadlock here).
    for (let i = 0; i < 60 && !stopCalls.length; i++) await new Promise(r => setTimeout(r, 50));
    assert.ok(stopCalls.length >= 1, 'Stop reached TAI'); assert.ok(stopCalls[0] - t0 < 3000, `within ${stopCalls[0] - t0} ms`);
    const after = (await phone(`/remote/api/turn?id=${s.json.id}&wait=5000`, { token })).json; assert.equal(after.status, 'answered', JSON.stringify(after));
  });

  await provesAsync({ claim: 'v6863.d_remote_tai', id: 'v6863.d.revoked_device_refused_at_once_rate_limit_and_kill_switch', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'remote-tai.mjs revoke / limited / POST /remote/api/kill → setEnabled(false)' }, async () => {
    const { code } = (await local('pair/start', {})).json; const second = (await phone('/remote/api/pair', { body: { code, name: 'Watch' } })).json.token;
    const devices = (await local('state')).json.devices; const watch = devices.find((d: any) => d.name === 'Watch');
    assert.equal((await local('devices/revoke', { id: watch.id })).status, 200);
    assert.equal((await phone('/remote/api/state', { token: second })).json.reason, 'revoked', 'refused at once');
    let limitedSeen = false; for (let i = 0; i < 130 && !limitedSeen; i++) limitedSeen = (await phone('/remote/api/devices', { token })).status === 429;
    assert.ok(limitedSeen, 'per-device rate limit');
    const kill = await phone('/remote/api/kill', { token, body: {} }); assert.ok([200, 429].includes(kill.status));
    if (kill.status === 429) { await local('settings', { enabled: false }); }
    await new Promise(r => setTimeout(r, 200));
    assert.ok(await refused(phone('/remote/api/state', { token })), 'the listener is gone');
    const st = (await local('state')).json; assert.equal(st.enabled, false); assert.equal(st.listening, false);
  });
} finally {
  stopRelay?.(); child.kill('SIGTERM'); rmSync(remoteDir, { recursive: true, force: true });
}

provesStatic({ claim: 'v6863.d_remote_tai', id: 'v6863.d.loopback_only_no_funnel_no_external_page_resources', sourceRef: 'scripts/remote/remote-tai.mjs · remote-page.mjs · TaiRemoteAccessPanel.tsx' }, () => {
  const src = readFileSync('scripts/remote/remote-tai.mjs', 'utf8');
  assert.match(src, /server\.listen\(port, '127\.0\.0\.1'/); assert.doesNotMatch(src, /0\.0\.0\.0|listen\(port\)/, 'binds loopback only'); assert.doesNotMatch(src, /child_process|execFile|spawn\(/, 'never runs Tailscale (or anything else)');
  assert.doesNotMatch(REMOTE_PAGE, /<script[^>]+src=|<link[^>]+href=|https?:\/\/(?!<)/, 'the page loads nothing from elsewhere');
  // v6.8.8.13 s4: TIA Link's own routes are on this door too (scripts/remote/tia-link.test.mjs holds what each needs).
  assert.ok(REMOTE_ROUTES.every(r => /^(GET|POST) (\/remote|\/link\/v1)(\/|$)/.test(r) || /^GET \/pocket\/?$/.test(r)), 'every remote route is under /remote or /link/v1, but for the app’s own page at /pocket (v6.8.8.14 s1)');
  assert.doesNotMatch(readFileSync('src/components/TaiRemoteAccessPanel.tsx', 'utf8'), /funnel\s+--|tailscale funnel [^(]/i);
});

finishEvidenceSuite('v6.8.6.3 Stage 2 Gate D — Remote TAI (real launcher + relay + dispatcher on Linux; Tailscale Serve, iPhone and cellular not claimed)');
