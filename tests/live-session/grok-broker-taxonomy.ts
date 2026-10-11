// v6.8.3.1 A-02 — Grok credential path keeps launcher / broker / transport / upstream / malformed failures distinct.
// $0: xAI is a scripted fake; no socket is opened; no paid session starts.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { launcherSecretMinter, launcherBrokerStatus, createXaiRealtimeAdapter, TaiBrokerError, type RealtimeAudioIO } from '../../src/utils/tai/xaiRealtimeAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';

const res = (status: number, body: unknown, json = true) => new Response(json ? JSON.stringify(body) : String(body), { status, headers: { 'Content-Type': json ? 'application/json' : 'text/html' } });

await provesAsync({ claim: ['v6831.grok.broker_classes', 'v6831.grok.key_never_exposed'], id: 'v6831.a.broker_classes', evidence: ['production-behavior', 'provider-request-shape'], sourceRef: 'locai-tai-services.mintSecret kinds' }, async () => {
  let clock = 1_000_000; const logs: string[] = [];
  let upstream: () => Promise<Response> = async () => res(200, { value: 'eph', expires_at: 99 });
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: () => undefined, log: (m: string) => logs.push(m), now: () => clock, fetchImpl: (() => upstream()) as never });
  const mint = async (body: Record<string, unknown>) => { clock += 5000; return tai.mintSecret(body); };
  const K = { purpose: 'tai-live-session', apiKey: 'xai-LONGLIVED-SECRET' };
  assert.equal((await mint({ apiKey: 'x' })).body.kind, 'broker');
  const noKey = await mint({ purpose: 'tai-live-session' }); assert.equal(noKey.code, 412); assert.equal(noKey.body.kind, 'broker');
  upstream = async () => { throw new TypeError('fetch failed'); };
  const tr = await mint(K); assert.equal(tr.body.kind, 'transport'); assert.match(tr.body.error, /could not reach xAI/);
  upstream = async () => res(500, { code: 'internal' });
  const up = await mint(K); assert.equal(up.body.kind, 'upstream'); assert.equal(up.body.upstreamStatus, 500);
  upstream = async () => res(401, { code: 'invalid_api_key' });
  const auth = await mint(K); assert.equal(auth.code, 401); assert.equal(auth.body.kind, 'upstream');
  upstream = async () => res(200, { surprising: true });
  assert.equal((await mint(K)).body.kind, 'malformed');
  upstream = async () => res(200, { value: 'eph-1', expires_at: 1791650000 });
  const ok = await mint(K); assert.equal(ok.body.kind, 'ok');
  assert.equal((await tai.mintSecret(K)).body.kind, 'broker', 'rate limit is a broker refusal');
  assert.doesNotMatch(JSON.stringify([noKey, tr, up, auth, ok]) + logs.join('\n'), /LONGLIVED/, 'the long-lived key never appears in any answer or log');
});

await provesAsync({ claim: ['v6831.grok.launcher_not_xai', 'v6831.grok.client_classification', 'v6831.grok.retryability'], id: 'v6831.a.client_mapping', evidence: ['production-behavior'], sourceRef: 'xaiRealtimeAdapter.launcherSecretMinter → TaiBrokerError' }, async () => {
  const minter = (f: () => Promise<Response>) => launcherSecretMinter(() => 'k', (() => f()) as typeof fetch);
  const fail = async (f: () => Promise<Response>) => { try { await minter(f)(); } catch (e) { return e as TaiBrokerError; } throw new Error('expected failure'); };
  const dead = await fail(async () => { throw new TypeError('Failed to fetch'); });
  assert.equal(dead.kind, 'launcher'); assert.match(dead.message, /nothing was sent to xAI/); assert.equal(dead.retryable, true);
  const proxy = await fail(async () => res(502, '<html>Bad Gateway</html>', false));
  assert.equal(proxy.kind, 'launcher', 'a classless proxy 502 is the launcher, never xAI');
  const key = await fail(async () => res(412, { kind: 'broker', error: 'No xAI key available.' }));
  assert.equal(key.kind, 'broker'); assert.equal(key.retryable, false, 'a missing key needs owner action');
  const up = await fail(async () => res(502, { kind: 'upstream', upstreamStatus: 500, error: 'xAI refused the client secret (HTTP 500).' }));
  assert.equal(up.kind, 'upstream'); assert.equal(up.retryable, true);
  const denied = await fail(async () => res(403, { kind: 'upstream', upstreamStatus: 403, error: 'xAI refused the client secret (HTTP 403).' }));
  assert.equal(denied.retryable, false, 'an entitlement refusal is not presented as try-again');
  assert.equal((await fail(async () => res(502, { kind: 'transport', error: 'LocAI could not reach xAI' }))).kind, 'transport');
  assert.deepEqual(await minter(async () => res(200, { kind: 'ok', value: 'eph', expiresAt: 5 }))(), { value: 'eph', expiresAt: 5 });
});

await provesAsync({ claim: ['v6831.grok.preflight_readonly', 'v6831.grok.readiness_states'], id: 'v6831.a.preflight', evidence: ['production-behavior'], sourceRef: 'HTTP /tai/xai/broker-status (guarded) → launcherBrokerStatus → adapter.availability' }, async () => {
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: () => undefined });
  const server = createServer(async (req, r) => { r.setHeader('Content-Type', 'application/json'); const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { r.statusCode = c; r.end(JSON.stringify(b)); }; if (!(await services.handle(url, req, json, r))) json(404, {}); });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', () => ok()));
  const port = (server.address() as { port: number }).port;
  const loop = ((u: string, i?: RequestInit) => fetch(`http://127.0.0.1:${port}${u.replace(/^\/launcher/, '')}`, { ...i, signal: AbortSignal.timeout(4000) })) as typeof fetch;
  try {
    assert.deepEqual(await launcherBrokerStatus(() => false, loop)(), { state: 'credential-missing', reason: 'Connect xAI in LocAI or set XAI_API_KEY in .env. Nothing was sent.' });
    assert.deepEqual(await launcherBrokerStatus(() => true, loop)(), { state: 'ready' });
    assert.equal((await fetch(`http://127.0.0.1:${port}/tai/xai/broker-status`)).status, 403, 'the preflight keeps the launcher guard');
  } finally { services.shutdown(); server.closeAllConnections(); await new Promise((ok) => server.close(ok)); }
  assert.equal((await launcherBrokerStatus(() => true, (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch)()).state, 'launcher-offline');
  let sockets = 0, mints = 0;
  const audio = {} as RealtimeAudioIO; audio.onPlayback = () => {};
  const offline = createXaiRealtimeAdapter({ mintSecret: async () => { mints++; return { value: 'x', expiresAt: 0 }; }, brokerStatus: async () => ({ state: 'launcher-offline', reason: 'down' }), socket: () => { sockets++; throw new Error('no'); }, audio });
  assert.deepEqual(await offline.availability(), { available: false, state: 'launcher-offline', reason: 'down' });
  assert.equal(mints + sockets, 0, 'readiness never mints a secret or opens a socket');
});

await provesAsync({ claim: ['v6831.grok.failed_mint_no_socket_no_retry'], id: 'v6831.a.session_mint_failure', evidence: ['production-behavior'], sourceRef: 'TaiSessionController.start → adapter.connect → launcherSecretMinter failure' }, async () => {
  let sockets = 0, mintCalls = 0;
  const audio = {} as RealtimeAudioIO; audio.onPlayback = () => {}; audio.stopCapture = () => {}; audio.clear = () => 0; audio.dispose = () => {};
  const mint = launcherSecretMinter(() => 'k', (async () => { mintCalls++; return res(502, '<html>Bad Gateway</html>', false); }) as typeof fetch);
  const c = new TaiSessionController({ adapters: { 'xai-realtime': () => createXaiRealtimeAdapter({ mintSecret: mint, socket: () => { sockets++; throw new Error('no'); }, audio }) }, timers: { setInterval: () => 0, clearInterval: () => {} } });
  await c.start('xai-realtime', { consent: { acknowledgedRatePerMinuteUsd: 0.08, capMs: 60_000, tools: [] } });
  const s = c.getSnapshot();
  assert.equal(s.state, 'stopped'); assert.match(s.turns.length ? '' : (s.error?.reason ?? ''), /launcher did not answer/);
  assert.equal(s.error?.retryable, true);
  assert.equal(mintCalls, 1, 'no automatic retry'); assert.equal(sockets, 0, 'no socket without a secret — nothing billed');
});

finishEvidenceSuite('v6.8.3.1 Gate A — Grok credential taxonomy (no paid call; O-08 owner-live pending)');
