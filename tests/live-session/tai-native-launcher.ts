// v6.8.5 M1 — launcher routes for the native broker over real loopback HTTP, the Voice.app speech path behind
// the unchanged /tai/speech/* API, the browser nativeClient, and the native check, all against the fixture broker.
// $0: no provider, no network beyond 127.0.0.1.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer, request, type Server } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { runNativeCheck } from '../../scripts/tai-native/native-check.mjs';
import { createNativeServices } from '../../scripts/tai-native/services.mjs';
import { nativeInvoke, nativeStatus, nativeCapabilities, setNativeTransportForTests, NativeCallError } from '../../src/utils/tai/nativeClient';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const env = (vars: Record<string, string>) => (k: string) => vars[k];
async function serve(tai: ReturnType<typeof createTaiServices>) {
  const server: Server = createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const json = (code: number, body: unknown) => { if (!res.headersSent) res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (!(await tai.handle(url, req, json, res))) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  return { port, close: () => new Promise<void>(r => server.close(() => r())) };
}
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
const call = (port: number, path: string, body?: unknown, headers: Record<string, string> = H) => fetch(`http://127.0.0.1:${port}${path}`, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
const lines = async (r: Response) => (await r.text()).trim().split('\n').filter(Boolean).map(l => JSON.parse(l));

await provesAsync({ claim: ['v685.broker_protocol', 'v685.native_client_trace'], id: 'v685.m1.native_routes_stream_guard_and_cancel', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'createTaiServices → /tai/native/* (services.mjs) → supervisor → fixture broker; request close cancels the call in the app' }, async () => {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: env({ LOCAI_TAI_NATIVE_FIXTURE: '1' }), platform: 'linux' });
  const srv = await serve(tai);
  try {
    assert.equal((await call(srv.port, '/tai/native/status', undefined, {})).status, 403, 'the launcher guard applies');
    assert.equal((await call(srv.port, '/tai/native/invoke', { app: 'senses', module: 'system', op: 'ping' }, { 'Content-Type': 'application/json' })).status, 403);
    const st = await (await call(srv.port, '/tai/native/status')).json(); assert.equal(st.mode, 'fixture'); assert.equal(st.apps.senses.state, 'stopped');
    const caps = await (await call(srv.port, '/tai/native/capabilities?ensure=1')).json();
    assert.equal(caps.apps.voice.state, 'ready'); assert.equal(caps.apps.senses.state, 'ready'); assert.ok(caps.apps.voice.modules.some((m: any) => m.id === 'voice'));
    const frames = await lines(await call(srv.port, '/tai/native/invoke', { app: 'senses', module: 'system', op: 'ping', consentRef: 'c-1' }));
    assert.equal(frames.at(-1).t, 'result'); assert.equal(frames.at(-1).receipt.consentRef, 'c-1');
    assert.equal((await call(srv.port, '/tai/native/invoke', { app: 'senses', module: 'camera', op: 'still' })).status, 403, 'a module the app does not have is refused by policy before any call');
    assert.equal((await call(srv.port, '/tai/native/invoke', { app: 'shell', module: 'system', op: 'ping' })).status, 422);
    // v6.8.8.13 s1: a page never reaches the keys, and never puts sound in her ears (what comes in there is heard as him)
    assert.equal((await call(srv.port, '/tai/native/invoke', { app: 'vault', module: 'vault', op: 'status' })).status, 422);
    for (const op of ['holdForRemote', 'releaseFromRemote', 'remoteAudioStart', 'remoteAudioChunk', 'remoteAudioEnd']) { const r = await call(srv.port, '/tai/native/invoke', { app: 'voice', module: 'voice', op }); assert.equal(r.status, 403, op); assert.match(await r.text(), /Only a paired phone may take her ears/, op); }
    // Closing the request is the browser's abort path: the launcher cancels the call in the app.
    await new Promise<void>((resolve) => {
      const req = request({ host: '127.0.0.1', port: srv.port, path: '/tai/native/invoke', method: 'POST', headers: H }, (res) => { res.once('data', () => {}); setTimeout(() => { req.destroy(); resolve(); }, 20); });
      req.end(JSON.stringify({ app: 'senses', module: 'system', op: 'wait', args: { ms: 3000 } }));
    });
    const end = Date.now() + 2000; let cancelled = false;
    while (Date.now() < end && !cancelled) { await new Promise(r => setTimeout(r, 30)); cancelled = tai.native.supervisor.receipts().some((r: any) => r.op === 'wait' && r.resultClass === 'cancelled'); }
    assert.ok(cancelled, 'closing the HTTP request cancelled the native call and left a receipt');
    const restart = await (await call(srv.port, '/tai/native/smoke-restart', { app: 'senses' })).json();
    assert.equal(restart.ok, true); assert.notEqual(restart.newPid, restart.oldPid);
  } finally { await tai.native.shutdown(); await srv.close(); }
});

await provesAsync({ claim: ['v685.voice_app_speech_path'], id: 'v685.m1.speech_api_served_by_voice_app_path', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'LOCAI_TAI_VOICE_PATH=broker: /tai/speech/launch|command|events|stop served by the Voice app through the broker with the v6.8.3 event vocabulary' }, async () => {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: env({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker' }), platform: 'linux' });
  const srv = await serve(tai);
  try {
    assert.equal(tai.voicePath, 'broker');
    assert.equal((await (await call(srv.port, '/tai/speech/status')).json()).path, 'broker');
    const launched = await call(srv.port, '/tai/speech/launch', {}); assert.equal(launched.status, 202);
    const events: any[] = []; const ac = new AbortController();
    void fetch(`http://127.0.0.1:${srv.port}/tai/speech/events`, { headers: H, signal: ac.signal }).then(async (r) => { const reader = r.body!.getReader(); let buf = ''; for (;;) { const { value, done } = await reader.read(); if (done) break; buf += Buffer.from(value).toString(); let nl; while ((nl = buf.indexOf('\n')) !== -1) { events.push(JSON.parse(buf.slice(0, nl))); buf = buf.slice(nl + 1); } } }).catch(() => {});
    for (const cmd of [{ cmd: 'hello' }, { cmd: 'start', locale: 'en-US' }, { cmd: 'speak', utteranceId: 'u1', text: 'one two three' }, { cmd: 'simulate', text: 'hello there friend' }]) assert.equal((await call(srv.port, '/tai/speech/command', cmd)).status, 202, JSON.stringify(cmd));
    const end = Date.now() + 3000; while (Date.now() < end && !events.some(e => e.type === 'final')) await new Promise(r => setTimeout(r, 20));
    const types = events.map(e => e.type);
    for (const t of ['ready', 'micStarted', 'ttsStarted', 'speechStarted', 'bargeIn', 'final']) assert.ok(types.includes(t), `event ${t} arrived through the broker`);
    assert.equal(events.find(e => e.type === 'ready').identity, 'local.locai.voice');
    assert.equal((await call(srv.port, '/tai/speech/command', { cmd: 'rm -rf' })).status, 422, 'unknown verbs are still refused');
    assert.equal((await call(srv.port, '/tai/speech/command', { cmd: 'speak', utteranceId: 'bad id!', text: 'x' })).status, 422, 'field validation unchanged');
    const stopped = await (await call(srv.port, '/tai/speech/stop', {})).json(); assert.equal(stopped.stopped, true);
    ac.abort();
  } finally { await tai.native.shutdown(); await srv.close(); }
  const legacy = createTaiServices({ selfRoot: process.cwd(), envValue: env({ LOCAI_TAI_VOICE_PATH: 'legacy' }), platform: 'darwin' });
  assert.equal(legacy.voicePath, 'legacy', 'the old helper path stays behind a switch');
  const dflt = createTaiServices({ selfRoot: process.cwd(), envValue: env({}), platform: 'darwin' });
  assert.equal(dflt.voicePath, 'broker', 'on the Mac, LocAI Voice is the default speech path');
  assert.equal(dflt.status().identity, 'local.locai.voice');
});

await provesAsync({ claim: ['v685.native_client_trace'], id: 'v685.m1.browser_native_client_and_trace', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'nativeClient.ts → launcher HTTP → broker; streamed NDJSON; abort cancels; receipts join request-trace as local-zero' }, async () => {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: env({ LOCAI_TAI_NATIVE_FIXTURE: '1' }), platform: 'linux' });
  const srv = await serve(tai);
  setNativeTransportForTests(((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${srv.port}`), init)) as typeof fetch);
  try {
    const caps = await nativeCapabilities(true); assert.equal(caps.apps.senses.state, 'ready');
    const r = await nativeInvoke('senses', 'system', 'echo', { value: 'hi' }, { consentRef: 'c-2' });
    assert.equal((r.result as any).echo, 'hi'); assert.equal(r.receipt.consentRef, 'c-2');
    const row = getRequestTrace().at(-1)!; assert.equal(row.provider, 'local-native'); assert.equal(row.usage?.confidence, 'local-zero'); assert.equal(row.usage?.usd, 0); assert.equal(row.status, 'ok');
    const ac = new AbortController(); const p = nativeInvoke('senses', 'system', 'wait', { ms: 3000 }, { signal: ac.signal }); setTimeout(() => ac.abort(), 50);
    await assert.rejects(() => p, (e: any) => e instanceof NativeCallError && e.code === 'cancelled');
    // an unknown operation is refused by the launcher's ledger (v6.8.8.8 s4 W2), before the twin is asked: "system has no governed operation nope."
    await assert.rejects(() => nativeInvoke('senses', 'system', 'nope'), (e: any) => e.code === 'policy');
    const st = await nativeStatus(); assert.equal(st.mode, 'fixture'); assert.equal(st.apps.senses.state, 'ready');
  } finally { setNativeTransportForTests(null); await tai.native.shutdown(); await srv.close(); }
});

await provesAsync({ claim: ['v685.broker_supervision'], id: 'v685.m1.native_check_report', evidence: ['production-behavior', 'artifact'], sourceRef: 'runNativeCheck (fixture) → .locai/native/report.json check section; no token in the report' }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'locai-native-check-'));
  mkdirSync(join(root, 'scripts'), { recursive: true }); cpSync(join(process.cwd(), 'scripts', 'tai-native'), join(root, 'scripts', 'tai-native'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '6.8.5' }));
  cpSync(join(process.cwd(), 'scripts', 'alibaba-mediation.mjs'), join(root, 'scripts', 'alibaba-mediation.mjs'));   // v6.8.8.13 s1: the stand-ins' operations list reads it (vault-rules.mjs)
  const r = await runNativeCheck({ selfRoot: root, fixture: true });
  assert.match(r.verdict, /^PASS/); assert.ok(r.restart.restartedInMs >= 0); assert.equal(r.apps.voice.identity.microphone, 'granted'); assert.equal(r.appleModel.state, 'available', 'loop B: Apple model readiness is in the report');
  // v6.8.8.13 s1 (A1): LocAI Vault starts on its own pipes; a made-up key is saved and removed
  assert.equal(r.apps.vault.launch.bundle, 'local.locai.vault'); assert.deepEqual(r.apps.vault.keychain, { signingMode: 'self-signed', saved: 0, tried: true });
  assert.doesNotMatch(JSON.stringify(r), /made-up-[0-9a-f]{24}/, 'the made-up key is not in the report');
  const raw = readFileSync(join(root, '.locai', 'native', 'report.json'), 'utf8'); const saved = JSON.parse(raw);
  assert.equal(saved.schema, 'locai-native-report/1'); assert.equal(saved.locaiVersion, '6.8.5'); assert.match(saved.check.verdict, /^PASS/);
  assert.doesNotMatch(raw, /"token"|[0-9a-f]{64}/, 'no launch token in the report');
});

await provesAsync({ claim: ['v685.native_build_signing'], id: 'v685.loopa.signing_read_from_saved_build', evidence: 'production-behavior', sourceRef: 'services.mjs status() reads the build section written by npm run tai:native-check (loop A observation 3)' }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'locai-native-signing-'));
  const svc = createNativeServices({ selfRoot: root, platform: 'darwin' });
  assert.equal(svc.status().lastBuild, null, 'no build anywhere: honestly absent');
  mkdirSync(join(root, '.locai', 'native'), { recursive: true });
  writeFileSync(join(root, '.locai', 'native', 'report.json'), JSON.stringify({ build: { at: '2026-10-17T16:40:00.000Z', ok: true, toolchain: { signing: { identity: 'LocAI Local Code Signing', mode: 'self-signed', note: 'n' } }, apps: { voice: { built: true, skipped: false, ms: 900 } } } }));
  const st = svc.status();
  assert.equal(st.lastBuild?.signing?.identity, 'LocAI Local Code Signing', 'a build made by the native check is visible to the launcher (and the acceptance report)');
  assert.equal(st.lastBuild?.apps.voice.built, true);
  await svc.shutdown();
});

finishEvidenceSuite('v6.8.5 M1 native launcher routes, Voice.app speech path and browser client (fixture broker)');
