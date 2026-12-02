// v6.8.3 Gate B — Apple local speech path, end to end over REAL loopback HTTP to the launcher's guarded
// /tai/speech/* routes and a real child helper process (the disclosed FIXTURE helper: same IPC, no audio).
// $0: no provider, no network beyond 127.0.0.1. Real SpeechAnalyzer/AVSpeechSynthesizer is owner-live only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createAppleSpeechAdapter, launcherSpeechBridge, CONTINUATION_MS } from '../../src/utils/tai/appleSpeechAdapter';
import type { TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';
import fs, { writeFileSync as namedWriteFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';

const realFetch = globalThis.fetch;
let foreign = 0;
/* v6.8.7.3 D15 probe-first: a foreign request is refused AND named by its host (host:port only; never a path, query or
   body). A relative URL is the browser's same-origin proxy: `launcher-proxy` for /launcher/*, else `same-origin`. */
const foreignHosts = new Map<string, number>();
const hostOf = (input: unknown): string => {
  const s = String(input instanceof Request ? input.url : input instanceof URL ? input.href : input ?? '');
  if (s.startsWith('/')) return s.startsWith('/launcher/') ? 'launcher-proxy' : 'same-origin';
  try { return new URL(s).host.slice(0, 80) || 'no-host'; } catch { return 'unparsed'; }
};
const refuseForeign = (input: unknown, why: string): never => { const h = hostOf(input); foreign++; foreignHosts.set(h, (foreignHosts.get(h) ?? 0) + 1); throw new Error(`${why}: foreign request refused (${h})`); };
const foreignSummary = () => `foreign requests ${foreign}${foreignHosts.size ? ` [${[...foreignHosts].map(([h, n]) => `${h} x${n}`).join(', ')}]` : ''}`;
/* The first error event the session saw, as a fixed class (never its words): what stopped the turn, receipt-safe. */
const errorClassOf = (reason: string): string => {
  const r = String(reason ?? '');
  if (/generated audio|Qwen3-TTS voices need LocAI Voice|needs LocAI Voice/i.test(r)) return 'GENERATED_VOICE_NEEDS_LOCAI_VOICE';
  if (/speech helper exited/i.test(r)) return 'HELPER_EXITED';
  if (/Speech events lost/i.test(r)) return 'EVENTS_LOST';
  if (/did not finish within its deadline/i.test(r)) return 'SPEECH_DEADLINE';
  if (/did not answer/i.test(r)) return 'HELPER_NO_ANSWER';
  if (/not installed|not available/i.test(r)) return 'VOICE_OR_TRANSCRIBER_UNAVAILABLE';
  if (/foreign request refused|no network|unexpected network/i.test(r)) return 'FOREIGN_REQUEST_REFUSED';
  const http = /HTTP (\d{3})/.exec(r);
  return http ? `HTTP_${http[1]}` : 'OTHER';
};
let firstError: string | null = null;
/* v6.8.7.3 Gate 0: the services run in a temp root like their siblings, never on the checkout. On the owner's Mac the
   checkout's `.locai` holds his live stores and settings while LocAI and LocAI Voice are running. The temp root sees the
   repository's scripts (the fixture helper and broker) through a link; everything the services keep goes under it. */
const REAL_ROOT = process.cwd();
const ROOT = fs.mkdtempSync(join(tmpdir(), 'locai-apple-bridge-'));
fs.symlinkSync(join(REAL_ROOT, 'scripts'), join(ROOT, 'scripts'), 'dir');
/* Write guard: every fs write path is checked while the services run. A write under the checkout's `.locai` is recorded
   (and the write still refused) so the test fails with REAL_STORE_WRITTEN and names the path. */
const REAL_STORES = resolve(REAL_ROOT, '.locai') + sep;
const realStoreWrites: string[] = [];
const guardPath = (p: unknown) => {
  if (typeof p !== 'string' && !(p instanceof URL) && !Buffer.isBuffer(p)) return;
  const abs = resolve(String(p instanceof URL ? p.pathname : p));
  if ((abs + sep).startsWith(REAL_STORES)) { realStoreWrites.push(abs.slice(REAL_ROOT.length)); throw new Error(`REAL_STORE_WRITTEN ${abs.slice(REAL_ROOT.length)}`); }
};
const WRITE_FNS = ['writeFileSync', 'appendFileSync', 'mkdirSync', 'renameSync', 'rmSync', 'unlinkSync', 'copyFileSync', 'mkdtempSync', 'writeFile', 'appendFile', 'mkdir', 'rename', 'rm', 'unlink', 'copyFile', 'createWriteStream'] as const;
const OPEN_FNS = ['openSync', 'open'] as const;
const restores: Array<() => void> = [];
const patch = (target: Record<string, unknown>, name: string, check: (args: unknown[]) => void) => {
  const orig = target[name];
  if (typeof orig !== 'function') return;
  restores.push(() => { target[name] = orig; });
  target[name] = function guarded(this: unknown, ...args: unknown[]) { check(args); return (orig as (...a: unknown[]) => unknown).apply(this, args); };
};
const writes = (args: unknown[]) => guardPath(args[0]);
const opens = (args: unknown[]) => { const flags = String(args[1] ?? 'r'); if (/[wa+]/.test(flags) || (typeof args[1] === 'number' && (args[1] & (fs.constants.O_WRONLY | fs.constants.O_RDWR | fs.constants.O_CREAT)))) guardPath(args[0]); };
const twoPaths = (args: unknown[]) => { guardPath(args[0]); guardPath(args[1]); };
for (const n of WRITE_FNS) patch(fs as unknown as Record<string, unknown>, n, /rename|copy/i.test(n) ? twoPaths : writes);
for (const n of OPEN_FNS) patch(fs as unknown as Record<string, unknown>, n, opens);
for (const n of ['writeFile', 'appendFile', 'mkdir', 'rm', 'unlink']) patch(fs.promises as unknown as Record<string, unknown>, n, writes);
for (const n of ['rename', 'copyFile']) patch(fs.promises as unknown as Record<string, unknown>, n, twoPaths);
patch(fs.promises as unknown as Record<string, unknown>, 'open', opens);
syncBuiltinESMExports();
/* v6.8.7.3 D15 hermetic: the services read the Pocket voice manifest from the HOME folder (~/locai-pocket/pocket-voices.json)
   unless LOCAI_POCKET_MANIFEST names another. On the owner's Mac that manifest lists his installed Pocket voices, which lead
   the voice menu, so the test picked a Pocket voice the legacy fixture helper cannot play (409 on speakGenerated) and the
   voice-readiness warm went to the global fetch (2 foreign requests). The manifest path now points into the temp root,
   where no manifest exists. */
const ENV: Record<string, string> = { LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_POCKET_MANIFEST: join(ROOT, 'no-pocket-manifest.json') };
const services = createLocalServices({ selfRoot: ROOT, envValue: (k: string) => ENV[k] });
const server = createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const json = (code: number, body: unknown) => { res.statusCode = code; res.end(JSON.stringify(body)); };
  if (!(await services.handle(url, req, json, res))) json(404, { error: 'unknown' });
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
/** The browser's same-origin /launcher proxy, made explicit: rewrite to the loopback launcher, refuse anything else. */
const loopbackFetch = ((input: string, init?: RequestInit) => {
  const s = String(input);
  if (!s.startsWith('/launcher/')) refuseForeign(input, 'unexpected network');
  return realFetch(`http://127.0.0.1:${port}${s.slice('/launcher'.length)}`, init);
}) as typeof fetch;
// v6.8.8.4 A3: a joined turn records a decision (flushDecisions); that goes to the loopback launcher's telemetry route (a
// temp folder in fixture mode), not off the machine, so that one path is let through to the loopback launcher.
globalThis.fetch = (async (input: unknown, init?: RequestInit) => String(input) === '/launcher/tai/telemetry/decisions' ? loopbackFetch(input as string, init) : refuseForeign(input, 'no network')) as typeof fetch;
// v6.8.7.1.1 probe-first (Mac-only "timed out: TAI speaking"): a wait that times out also names the session's last state
// and its last 5 events, so the ci receipt says where the turn stopped. Message only: waits and assertions are unchanged.
let lastWords: () => string = () => '';
const until = async (cond: () => boolean, what: string, ms = 4000) => { const t0 = Date.now(); while (!cond()) { if (Date.now() - t0 > ms) throw new Error(`timed out: ${what}${lastWords()}`); await new Promise((r) => setTimeout(r, 15)); } };

await provesAsync({ claim: ['v683.voice.apple_local_roundtrip', 'v683.voice.apple_natural_barge_in', 'v683.voice.same_session_redirect', 'v683.voice.heard_from_synthesizer_reported_ranges'], id: 'v683.b.apple_end_to_end', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'TaiSessionController ⇄ createAppleSpeechAdapter ⇄ HTTP /tai/speech/* ⇄ fixture helper child' }, async () => {
  assert.ok(String(services.tai?.status().binary ?? '').startsWith(ROOT), 'the services run in a temp root, not the checkout');
  const bridge = launcherSpeechBridge(loopbackFetch);
  const seen: string[] = [];
  const controller = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge }) }, observe: (e) => { if (e.type === 'error' && firstError === null) firstError = errorClassOf(String((e as { reason?: unknown }).reason ?? '')); seen.push(`${e.type}${'source' in e && e.source ? `(${String(e.source)})` : ''}`); if (seen.length > 50) seen.shift(); } });
  lastWords = () => { const snap = controller.getSnapshot(); return ` (state ${snap.state}; turns ${snap.turns.length}; error ${firstError ?? 'none'}; ${foreignSummary()}; last events: ${seen.slice(-5).join(', ') || 'none'})`; };
  const voices = await createAppleSpeechAdapter({ bridge }).voices();
  assert.ok(voices.length && voices[0].id, 'installed voices are listed from the helper');
  assert.equal(voices[0].engine, 'apple', `the fixture lists only the helper's Apple voices (a Pocket voice here came from outside the temp root: ${voices.filter((v) => v.engine !== 'apple').length} listed)`);
  await controller.start('apple-local', { voiceId: voices[0].id });
  await until(() => controller.getSnapshot().privacy.microphone === 'granted' && controller.audio.holder('microphone')?.owner === 'apple-local', 'mic granted');
  assert.equal(controller.getSnapshot().privacy.egress, 'none');
  assert.equal(controller.getSnapshot().state, 'listening', 'a late permission grant never regresses a live session');
  const simulate = (text: string) => bridge.post('/tai/speech/command', { cmd: 'simulate', text });
  // A long first sentence: the fixture voice speaks ~40 ms a word and her reply quotes it, so it sounds well past CONTINUATION_MS.
  await simulate('what is running in the hub right now, and which of the projects are waiting on me, and what changed since I last looked at the board this morning, and is anything blocked or failing that I should know about before lunch');
  await until(() => controller.getSnapshot().state === 'speaking', 'TAI speaking');
  const s1 = controller.getSnapshot();
  assert.equal(s1.turns.filter((t) => t.role === 'user').length, 1, 'cumulative partials replaced, one user turn');
  assert.equal((s1.turns[0] as { recognizedOn: string }).recognizedOn, 'on-device');
  await until(() => ((controller.getSnapshot().turns[1] as TaiAssistantTurnV1).heardText.split(' ').length >= 3), 'some words heard');
  // v6.8.8.4 A3: words that begin within CONTINUATION_MS of her reply sounding join the turn, so the redirect waits until
  // her reply has been audible past the window; it is then a turn of its own and a second answer.
  await new Promise((r) => setTimeout(r, CONTINUATION_MS + 300));
  assert.equal(controller.getSnapshot().state, 'speaking', 'her reply is still sounding past the continuation window');
  await simulate('actually open my projects instead');                       // owner talks over TAI
  await until(() => controller.getSnapshot().turns.filter((t) => t.role === 'assistant').length === 2, 'second reply');
  const s2 = controller.getSnapshot();
  const first = s2.turns[1] as TaiAssistantTurnV1, second = s2.turns[3] as TaiAssistantTurnV1;
  assert.equal(first.delivery, 'interrupted');
  assert.ok(first.heardText.length > 0 && first.heardText.length < first.generatedText.length, 'only words the synthesizer reported starting are recorded as heard');
  assert.equal(first.heardBasis, 'synthesizer-reported-range', 'labelled as the synthesizer\'s report, not validated audible delivery');
  assert.equal(typeof first.stopLatencyMs, 'number', 'detection → audible stop is measured');
  assert.match(second.generatedText, /actually open my projects instead/, 'the new direction is answered in the same session');
  assert.equal(s2.sessionId, s1.sessionId);
  assert.equal(second.source, 'fixture', 'replies are disclosed fixture dialogue, not phantom intelligence');
  // v6.8.8.4 A3: a redirect inside the window extends the turn: her reply stops and the joined sentence is answered once.
  await until(() => controller.getSnapshot().state === 'listening', 'second reply finished');
  const asst0 = controller.getSnapshot().turns.filter((t) => t.role === 'assistant').length;
  await simulate('now tell me about the weather');
  await simulate('in the hub right now');
  await until(() => controller.getSnapshot().turns.filter((t) => t.role === 'assistant').length > asst0, 'joined reply');
  await new Promise((r) => setTimeout(r, 400));
  const s3 = controller.getSnapshot();
  assert.equal(s3.turns.filter((t) => t.role === 'assistant').length, asst0 + 1, 'the joined sentence is answered once');
  assert.match((s3.turns.filter((t) => t.role === 'assistant').at(-1) as TaiAssistantTurnV1).generatedText, /weather.*in the hub right now/, 'the answer is to the whole joined sentence');
  await controller.stop();
  await until(() => !services.tai?.status().owned, 'helper stopped');
  assert.equal(controller.audio.holder('microphone'), undefined);
  assert.equal(foreign, 0, `no request left the fixture (${foreignSummary()})`);
  assert.deepEqual(realStoreWrites, [], `REAL_STORE_WRITTEN: nothing is written under the checkout's .locai (${realStoreWrites.slice(0, 3).join(', ')})`);
  lastWords = () => '';
});

await provesAsync({ claim: ['v683.voice.launcher_guard_tai', 'v683.voice.command_allowlist'], id: 'v683.b.tai_route_guard', evidence: ['production-behavior'], sourceRef: 'locai-tai-services guard + VERBS allowlist over HTTP' }, async () => {
  const raw = (path: string, init: RequestInit = {}) => realFetch(`http://127.0.0.1:${port}${path}`, init);
  assert.equal((await raw('/tai/speech/status')).status, 403, 'missing client header refused');
  assert.equal((await raw('/tai/speech/status', { headers: { 'X-LocAI-Client': 'locai-app', Origin: 'https://evil.example' } })).status, 403, 'foreign origin refused');
  const h = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
  assert.equal((await raw('/tai/speech/launch', { method: 'POST', headers: h, body: '{}' })).status, 202);
  assert.equal((await raw('/tai/speech/command', { method: 'POST', headers: h, body: JSON.stringify({ cmd: 'exec', text: 'rm -rf /' }) })).status, 422, 'unknown verbs are refused');
  assert.equal((await raw('/tai/speech/command', { method: 'POST', headers: h, body: JSON.stringify({ cmd: 'speak', utteranceId: 'x', text: 'a'.repeat(4001) }) })).status, 422, 'oversized speech refused');
  assert.equal((await raw('/tai/speech/command', { method:'POST', headers:h, body:JSON.stringify({cmd:'interruptionDiagnostics',enabled:'yes'}) })).status,422,'diagnostics cannot be enabled by a truthy/untyped value');
  assert.equal((await raw('/tai/speech/command', { method:'POST', headers:h, body:JSON.stringify({cmd:'interruptionDiagnostics',enabled:true,text:'must not be forwarded'}) })).status,202,'explicit diagnostic toggle uses existing guarded helper relay, never starts capture');
  assert.equal((await raw('/tai/speech/command', { method:'POST', headers:h, body:JSON.stringify({cmd:'interruptionDiagnostics',enabled:false}) })).status,202);
  const stopped = await (await raw('/tai/speech/stop', { method: 'POST', headers: h, body: '{}' })).json();
  assert.equal(stopped.stopped, true);
});

await provesAsync({ claim: ['v683.voice.helper_build_once_cached', 'v683.voice.no_rebuild_on_normal_launch'], id: 'v683.b.helper_build_cache', evidence: ['production-behavior'], sourceRef: 'locai-tai-services freshness() / startBuild() / launch()' }, async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, appendFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os'); const { join } = await import('node:path'); const { createHash } = await import('node:crypto'); const { EventEmitter } = await import('node:events');
  const { createTaiServices } = await import('../../scripts/locai-tai-services.mjs');
  const root = mkdtempSync(join(tmpdir(), 'locai-tai-')), src = join(root, 'scripts', 'tai-speech'), bin = join(root, '.locai', 'bin');
  mkdirSync(src, { recursive: true });
  for (const f of ['TaiSpeechHelper.swift', 'Info.plist', 'build.sh']) writeFileSync(join(src, f), readFileSync(join(process.cwd(), 'scripts', 'tai-speech', f)));
  const hash = () => createHash('sha256').update(Buffer.concat(['TaiSpeechHelper.swift', 'Info.plist', 'build.sh'].map((f) => readFileSync(join(src, f))))).digest('hex');
  let builds = 0;
  /* Stands in for `bash build.sh --no-smoke`: writes the binary and its source stamp, like the real script. */
  const spawnImpl = ((cmd: string, args: string[]) => {
    assert.equal(cmd, 'bash'); assert.deepEqual(args.slice(1), ['--no-smoke']);
    builds++;
    const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter() });
    setTimeout(() => { mkdirSync(bin, { recursive: true }); writeFileSync(join(bin, 'tai-speech-helper'), 'binary'); writeFileSync(join(bin, 'tai-speech-helper.source-sha256'), hash() + '\n'); child.stdout.emit('data', 'built'); child.emit('exit', 0); }, 20);
    return child;
  }) as never;
  /* v6.8.5 M1: Voice.app via the native broker is the default macOS path; this v6.8.3 claim covers the legacy helper, kept behind LOCAI_TAI_VOICE_PATH=legacy. */
  const svc = () => createTaiServices({ selfRoot: root, envValue: (k: string) => (k === 'LOCAI_TAI_VOICE_PATH' ? 'legacy' : undefined), spawnImpl, platform: 'darwin' });
  const a = svc();
  assert.equal(a.status().freshness, 'missing');
  assert.equal(a.launch().body.building, true, 'first owner start builds the helper');
  assert.equal(a.launch().body.building, true, 'a second start while building does not start another build');
  await until(() => a.status().built === true, 'build cached');
  assert.equal(builds, 1);
  const b = svc();                                                       // a later, ordinary LocAI launch
  assert.equal(b.status().freshness, 'fresh'); assert.equal(builds, 1, 'no rebuild on a normal launch');
  appendFileSync(join(src, 'TaiSpeechHelper.swift'), '\n// source change\n');
  assert.equal(b.status().freshness, 'stale', 'a source change is detected');
  assert.equal(b.launch().body.building, true); await until(() => b.status().built === true, 'rebuilt'); assert.equal(builds, 2, 'exactly one rebuild after a change');
  const linuxRoot = mkdtempSync(join(tmpdir(), 'locai-tai-'));
  const linux = createTaiServices({ selfRoot: linuxRoot, envValue: () => undefined, spawnImpl, platform: 'linux' });
  assert.equal(linux.launch().code, 424, 'non-macOS never attempts a build'); assert.equal(builds, 2);
});

globalThis.fetch = realFetch;
services.shutdown();
server.close();
await provesAsync({ claim: 'v683.voice.apple_local_roundtrip', id: 'v6873.g0.apple_bridge_temp_root', evidence: ['production-behavior'], sourceRef: 'apple-bridge services on a temp root; fs write guard on the checkout .locai' }, async () => {
  assert.deepEqual(realStoreWrites, [], `REAL_STORE_WRITTEN: ${realStoreWrites.slice(0, 3).join(', ')}`);
  // A named import (as the services use) sees the guard too, so a write to the real stores is refused and recorded.
  assert.throws(() => namedWriteFileSync(join(REAL_STORES, 'apple-bridge-guard-check'), 'x'), /REAL_STORE_WRITTEN/, 'the guard is live for named imports');
  realStoreWrites.length = 0;
});
for (const r of restores.reverse()) r();
syncBuiltinESMExports();
fs.rmSync(ROOT, { recursive: true, force: true });
finishEvidenceSuite('v6.8.3 Gate B — Apple local speech bridge (fixture helper; real Apple frameworks owner-live)');
