// v6.8.6.6 corrective: opening the voice picker must never take TAI's hearing away.
// Real loopback launcher + fixture helper (same IPC, no audio). $0, nothing leaves 127.0.0.1.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createAppleSpeechAdapter, launcherSpeechBridge, CONTINUATION_MS } from '../../src/utils/tai/appleSpeechAdapter';

const realFetch = globalThis.fetch;
const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1' } as Record<string, string>)[k] });
const server = createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const json = (code: number, body: unknown) => { res.statusCode = code; res.end(JSON.stringify(body)); };
  if (!(await services.handle(url, req, json, res))) json(404, { error: 'unknown' });
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
const H = { 'X-LocAI-Client': 'locai-app' };
const loopbackFetch = ((input: string, init?: RequestInit) => realFetch(`http://127.0.0.1:${port}${String(input).slice('/launcher'.length)}`, init)) as typeof fetch;
const until = async (cond: () => boolean, what: string, ms = 5000) => { const t0 = Date.now(); while (!cond()) { if (Date.now() - t0 > ms) throw new Error(`timed out: ${what}`); await new Promise((r) => setTimeout(r, 15)); } };

await provesAsync({ claim: ['v6866.voice_picker'], id: 'v6866.picker.launcher_subscriber', evidence: ['production-behavior'], sourceRef: 'locai-tai-services /tai/speech/events + /tai/speech/voices' }, async () => {
  const raw = (path: string, init: RequestInit = {}) => realFetch(`http://127.0.0.1:${port}${path}`, { ...init, headers: { ...H, 'Content-Type': 'application/json' } });
  assert.equal((await raw('/tai/speech/launch', { method: 'POST', body: '{}' })).status, 202);
  const live = new AbortController(), second = new AbortController();
  const got: string[] = [];
  const first = await realFetch(`http://127.0.0.1:${port}/tai/speech/events`, { headers: H, signal: live.signal });
  assert.equal(first.status, 200);
  void (async () => { const r = first.body!.getReader(); for (;;) { const { value, done } = await r.read().catch(() => ({ value: undefined, done: true })); if (done) return; got.push(Buffer.from(value!).toString()); } })();
  // A second connection is refused, never silently replacing the live one.
  const refused = await realFetch(`http://127.0.0.1:${port}/tai/speech/events`, { headers: H, signal: second.signal });
  assert.equal(refused.status, 409);
  assert.equal((await refused.json()).code, 'subscriber-active');
  assert.equal(services.tai!.status().subscribed, true, 'the live subscriber is still attached');
  // Voice discovery is request and response: it lists voices and leaves the stream alone.
  const v = await raw('/tai/speech/voices');
  assert.equal(v.status, 200);
  const roster = (await v.json()).voices as Array<{ id: string }>;
  assert.ok(roster.length > 0 && roster[0].id);
  await raw('/tai/speech/command', { method: 'POST', body: JSON.stringify({ cmd: 'hello' }) });
  await until(() => got.join('').includes('"type":"ready"'), 'the live stream still receives events after discovery');
  assert.equal(live.signal.aborted, false);
  live.abort();
  await until(() => services.tai!.status().subscribed === false, 'closed subscriber released');
  // An explicit takeover is still possible, and says so.
  const a = new AbortController(); const t = await realFetch(`http://127.0.0.1:${port}/tai/speech/events?takeover=1`, { headers: H, signal: a.signal });
  assert.equal(t.status, 200); a.abort();
  await raw('/tai/speech/stop', { method: 'POST', body: '{}' });
});

await provesAsync({ claim: ['v6866.voice_picker'], id: 'v6866.picker.hears_next_turn', evidence: ['production-behavior'], sourceRef: 'appleSpeechAdapter.voices() while a session is listening' }, async () => {
  const bridge = launcherSpeechBridge(loopbackFetch);
  const controller = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge }) } });
  const roster = await createAppleSpeechAdapter({ bridge }).voices();
  await controller.start('apple-local', { voiceId: roster[0].id });
  await until(() => controller.getSnapshot().state === 'listening', 'listening');
  const simulate = (text: string) => bridge.post('/tai/speech/command', { cmd: 'simulate', text });
  await simulate('what is running in the hub right now');
  await until(() => controller.getSnapshot().turns.some((t) => t.role === 'assistant'), 'first reply');
  // Open and close the picker (discovery builds its own temporary adapter and disposes it).
  for (let i = 0; i < 2; i++) { const d = createAppleSpeechAdapter({ bridge }); await d.voices(); d.dispose(); }
  assert.equal(services.tai!.status().subscribed, true, 'the live session is still subscribed');
  const before = controller.getSnapshot().turns.filter((t) => t.role === 'user').length;
  // v6.8.8.4 A3: words that begin while her reply has sounded < CONTINUATION_MS join that turn, so let her first reply
  // be audible past the window: the next sentence is then a turn of its own (proves hearing, not a join).
  await new Promise((r) => setTimeout(r, CONTINUATION_MS + 300));
  await simulate('and what about my projects');
  await until(() => controller.getSnapshot().turns.filter((t) => t.role === 'user').length > before, 'TAI heard another spoken turn without restarting');
  await controller.stop();
  await until(() => !services.tai?.status().owned, 'helper stopped');
});

finishEvidenceSuite('v6.8.6.6 corrective: voice picker never steals TAI hearing');
server.close();
setTimeout(() => process.exit(process.exitCode ?? 0), 1500).unref();
