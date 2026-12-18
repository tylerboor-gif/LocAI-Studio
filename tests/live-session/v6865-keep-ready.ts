// v6.8.6.5 close — "Keep TAI ready while LocAI is open". Fake timers, fake deps, the fixture Pocket service. No network, no
// Mac, $0. What it protects: it is on by default; when it is off nothing runs and the voice may unload; when it is on TAI is
// prepared (staggered, through the one readiness coordinator) and re-prepared after an unload, never touching the
// microphone, a consent or a cloud lane; Pocket's real state is reported; the idle-unload timer pauses.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createKeepReady, partsNotReady, syncKeepWarm, KEEP_READY_START_DELAY_MS, KEEP_READY_WATCH_MS, KEEP_READY_WATCH_MAX_MS } from '../../src/utils/tai/keepReady';
import { checkTaiReadiness, type ReadinessDeps, type ReadinessReport } from '../../src/utils/tai/taiReadiness';
import { loadTtsPrefs, saveTtsPrefs, resetTtsPrefsForTests } from '../../src/utils/tai/ttsPrefs';
import type { VoiceReadiness } from '../../src/utils/tai/voiceReadiness';
import { createPocketService } from '../../scripts/locai-pocket-service.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { resolveEffectiveVoice, composerVoices, fetchPocketRoster, type PocketRoster } from '../../src/utils/tai/effectiveVoice';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { ensureVoiceWarm, setVoiceReadinessTransportForTests, resetVoiceReadinessForTests } from '../../src/utils/tai/voiceReadiness';
import { resolveEffectiveVoiceDetailed } from '../../src/utils/tai/effectiveVoice';
import { postKeepReadyTrace } from '../../src/utils/tai/keepReady';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const C = { claim: 'v6865.keep_ready' };
const report = (parts: Partial<Record<string, string>> = {}): ReadinessReport => ({ at: 0, mode: 'qwen-apple', ms: 1, overall: 'ready', guarantees: { microphone: 'not-opened', conversation: 'not-started', consent: 'not-changed', cloud: 'not-contacted' },
  items: ['senses', 'voice-app', 'qwen', 'apple', 'tai-voice', 'calendar', 'microphone'].map(id => ({ id: id as ReadinessReport['items'][number]['id'], label: id, state: (parts[id] ?? 'ready') as ReadinessReport['items'][number]['state'], ms: 0 })) });
/** A timer the test drives by hand. */
const fakeTimers = () => { let next = 1; const pending = new Map<number, { f: () => void; ms: number }>();
  return { set: (f: () => void, ms: number) => { const h = next++; pending.set(h, { f, ms }); return h; }, clear: (h: unknown) => { pending.delete(h as number); },
    pendingMs: () => [...pending.values()].map(p => p.ms), fire: async () => { const [h, p] = [...pending.entries()][0] ?? []; if (h === undefined) return; pending.delete(h); p.f(); await new Promise(r => setTimeout(r, 0)); await new Promise(r => setTimeout(r, 0)); } }; };

await provesAsync({ ...C, id: 'v6865.close.on_by_default_and_saved', evidence: 'production-behavior', sourceRef: 'ttsPrefs.keepReady' }, async () => {
  resetTtsPrefsForTests();
  assert.equal(loadTtsPrefs().keepReady, true, 'on by default');
  saveTtsPrefs({ keepReady: false }); assert.equal(loadTtsPrefs().keepReady, false);
  saveTtsPrefs({ keepReady: true }); assert.equal(loadTtsPrefs().keepReady, true);
  saveTtsPrefs({ warmWaitMs: 5000 }); assert.equal(loadTtsPrefs().keepReady, true, 'other settings never switch it off');
  resetTtsPrefsForTests();
});

await provesAsync({ ...C, id: 'v6865.close.scheduler_start_mode_watch', evidence: 'production-behavior', sourceRef: 'keepReady.createKeepReady' }, async () => {
  const t = fakeTimers(); const calls: Array<{ mode: string; prepare: boolean }> = [];
  let on = true, mode: string | null = 'qwen-apple', busy = false, rep = report();
  const k = createKeepReady({ enabled: () => on, target: () => mode ? { mode: mode as never, voiceId: 'pocket:paul' } : null, busy: () => busy, setTimer: t.set, clearTimer: t.clear,
    check: async (tg, o) => { calls.push({ mode: tg.mode, prepare: o.prepare }); return rep; } });
  k.kick('start');
  assert.deepEqual(t.pendingMs(), [KEEP_READY_START_DELAY_MS], 'a few seconds after LocAI opens, never at once');
  await t.fire();
  assert.deepEqual(calls, [{ mode: 'qwen-apple', prepare: true }], 'the start goes straight to prepare');
  assert.deepEqual(t.pendingMs(), [KEEP_READY_WATCH_MS], 'then a minute-by-minute watch');
  await t.fire();
  assert.deepEqual(calls.slice(1), [{ mode: 'qwen-apple', prepare: false }], 'the watch only looks; everything ready means no prepare');
  // An unload: the watch sees a cold part and prepares again.
  rep = report({ 'tai-voice': 'degraded' }); calls.length = 0; await t.fire();
  assert.deepEqual(calls, [{ mode: 'qwen-apple', prepare: false }, { mode: 'qwen-apple', prepare: true }], 're-prepared after an unload');
  // A part that stays unavailable: the watch backs off, never hammers.
  const waits: number[] = []; for (let i = 0; i < 6; i++) { waits.push(t.pendingMs()[0]); await t.fire(); }
  assert.ok(waits.every((w, i) => i === 0 || w >= waits[i - 1]) && waits[waits.length - 1] === KEEP_READY_WATCH_MAX_MS, `backs off to a cap (${waits.join(',')})`);
  // A mode switch prepares the new option soon.
  rep = report(); k.kick('mode'); mode = 'apple-local'; calls.length = 0; assert.deepEqual(t.pendingMs(), [1000]); await t.fire();
  assert.deepEqual(calls, [{ mode: 'apple-local', prepare: true }]);
  assert.equal(partsNotReady(report({ calendar: 'degraded', microphone: 'not-needed', qwen: 'not-needed' })).length, 0, 'calendar consent is the owner’s choice; "not needed" never counts');
  assert.deepEqual(partsNotReady(report({ qwen: 'warming', apple: 'unavailable' })), ['qwen', 'apple']);
  k.stop(); assert.deepEqual(t.pendingMs(), [], 'stopped: nothing left scheduled');
});

await provesAsync({ ...C, id: 'v6865.close.off_or_nothing_local_or_live_runs_nothing', evidence: 'production-behavior', sourceRef: 'keepReady.createKeepReady gates' }, async () => {
  const t = fakeTimers(); let called = 0; let on = false, mode: string | null = 'qwen-apple', busy = false;
  const k = createKeepReady({ enabled: () => on, target: () => mode ? { mode: mode as never, voiceId: 'pocket:paul' } : null, busy: () => busy, setTimer: t.set, clearTimer: t.clear, check: async () => { called++; return report(); } });
  k.kick('start'); await t.fire(); assert.equal(called, 0, 'off: nothing runs (behavior as before)');
  on = true; for (const m of ['text', 'fixture', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid']) { mode = m; await t.fire(); }
  assert.equal(called, 0, 'Notes, Rehearsal and the cloud voices have nothing local to prepare');
  mode = 'qwen-apple'; busy = true; await t.fire(); assert.equal(called, 0, 'a live session or a manual check: it waits');
  busy = false; await t.fire(); assert.equal(called, 1);
  k.stop();
});

await provesAsync({ ...C, id: 'v6865.close.prepare_pass_staggered_real_state_never_mic_consent_cloud', evidence: 'production-behavior', sourceRef: 'taiReadiness.checkTaiReadiness({ prepare })' }, async () => {
  const log: string[] = []; const sleeps: number[] = [];
  let pocket: VoiceReadiness['state'] = 'cold', apple = true;
  const deps: Partial<ReadinessDeps> = {
    deepIsPcc: () => false,   // v6.8.8.2 Gate B: Qwen in the deep seat (Ty's choice); the private-cloud case is below
    now: () => Date.now(), sleep: (ms) => { sleeps.push(ms); return new Promise(r => setTimeout(r, ms / 100)); },   // 100× faster, same order
    nativeStatus: async () => ({ mode: 'live', apps: {} } as never),
    nativeEnsure: async (app) => { log.push(`ensure:${app}`); return { state: 'ready' } as never; },
    nativeConsent: async () => { log.push('consent-read'); return { capabilities: [{ id: 'calendar-read', armed: true, standing: true }] } as never; },
    qwenStatus: async () => ({ state: log.includes('qwen-launch') ? 'ready' : 'stopped', configured: { pythonExists: true, modelExists: true } }), qwenLaunch: async () => { log.push('qwen-launch'); },
    appleAvailability: async () => ({ available: apple }), prewarmApple: async () => { log.push('apple-prewarm'); },
    warmVoice: async (id) => { log.push(`warm:${id}`); pocket = 'ready'; return { voiceId: id, state: 'ready', at: 0 }; },
    checkVoice: async (id) => { log.push(`check:${id}`); return { voiceId: id, state: pocket, at: 0 }; },
  };
  // A manual Check Readiness (not prepare): the real state of Pocket, loading nothing and prewarming nothing.
  const manual = await checkTaiReadiness({ mode: 'qwen-apple', voiceId: 'pocket:paul', deps });
  const v = manual.items.find(i => i.id === 'tai-voice')!;
  assert.equal(v.state, 'degraded', 'a cold Pocket voice is reported as not loaded, not as "an Apple voice is selected"');
  assert.match(v.label, /Pocket/); assert.ok(!log.some(l => l.startsWith('warm:')) && !log.includes('apple-prewarm'), 'a manual check loads no voice and prewarms nothing new');
  // Prepare: Pocket loaded with the selected voice, Apple prewarmed, Qwen launched, staggered, in that order.
  log.length = 0; sleeps.length = 0; pocket = 'cold';
  const prep = await checkTaiReadiness({ mode: 'qwen-apple', voiceId: 'pocket:paul', deps, prepare: true, staggerMs: 1000 });
  assert.equal(prep.overall, 'ready'); assert.equal(prep.items.find(i => i.id === 'tai-voice')!.state, 'ready');
  assert.ok(log.includes('warm:pocket:paul') && log.includes('apple-prewarm') && log.includes('qwen-launch') && log.includes('ensure:senses') && log.includes('ensure:voice'));
  assert.ok(log.indexOf('warm:pocket:paul') < log.indexOf('apple-prewarm') && log.indexOf('apple-prewarm') < log.indexOf('qwen-launch'), `Pocket first, then Apple, then Qwen: ${log.join(' > ')}`);
  assert.deepEqual([...sleeps].filter(s => s >= 1000).sort((a, b) => a - b), [1000, 2000, 3000], 'each heavy part waits its turn (stagger)');
  assert.deepEqual(prep.guarantees, { microphone: 'not-opened', conversation: 'not-started', consent: 'not-changed', cloud: 'not-contacted' });
  assert.ok(prep.items.find(i => i.id === 'microphone')!.state === 'not-needed');
  // v6.8.8.2 Gate B (B4): with Apple's private cloud in the deep seat, Qwen is loaded on demand, never held ready here.
  log.length = 0; const onDemand = await checkTaiReadiness({ mode: 'qwen-apple', voiceId: 'pocket:paul', prepare: true, staggerMs: 0, deps: { ...deps, deepIsPcc: () => true } });
  assert.ok(!log.includes('qwen-launch'), 'Qwen is not launched'); assert.equal(onDemand.items.find(i => i.id === 'qwen')!.state, 'not-needed');
  assert.match(onDemand.items.find(i => i.id === 'qwen')!.reason ?? '', /only when needed/);
  // Apple's prewarm is an optimisation: its failure never makes TAI "not ready".
  log.length = 0; const bad = await checkTaiReadiness({ mode: 'qwen-apple', voiceId: 'pocket:paul', prepare: true, staggerMs: 0, deps: { ...deps, prewarmApple: async () => { throw new Error('no'); } } });
  assert.equal(bad.items.find(i => i.id === 'apple')!.state, 'ready'); assert.match(bad.items.find(i => i.id === 'apple')!.reason ?? '', /did not complete/);
  // Not available stays honest.
  pocket = 'unavailable'; const un = await checkTaiReadiness({ mode: 'qwen-apple', voiceId: 'pocket:paul', prepare: true, staggerMs: 0, deps: { ...deps, warmVoice: async (id) => ({ voiceId: id, state: 'unavailable', reason: 'The Paul voice is listed but not installed.', at: 0 }) } });
  assert.equal(un.items.find(i => i.id === 'tai-voice')!.state, 'unavailable'); assert.equal(un.overall, 'not-ready');
  // An option that does not speak or use Qwen prepares only its own parts.
  log.length = 0; await checkTaiReadiness({ mode: 'qwen-text', voiceId: null, prepare: true, staggerMs: 0, deps });
  assert.ok(log.includes('qwen-launch') && !log.some(l => l.startsWith('warm:') || l === 'apple-prewarm' || l === 'ensure:voice'), 'Qwen text prepares Qwen only');
});

await provesAsync({ ...C, id: 'v6865.close.pocket_idle_unload_pauses', evidence: 'production-behavior', sourceRef: 'locai-pocket-service keepWarm' }, async () => {
  const realSet = globalThis.setTimeout; const idle: number[] = [];
  (globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => { const h = realSet(f, ms, ...a); if (typeof ms === 'number' && ms >= 60_000) { idle.push(ms); (h as { unref?: () => void }).unref?.(); } return h; }) as typeof setTimeout;
  try {
    const svc = createPocketService({ selfRoot: process.cwd(), envValue: (k: string) => k === 'LOCAI_POCKET_FIXTURE' ? '1' : undefined });
    const status = async () => (await svc.status()).settings;
    assert.equal((await status()).keepWarm, false, 'the launcher default is the old behavior until the browser says otherwise');
    svc.setKeepWarm(true); idle.length = 0;
    assert.equal((await svc.warm('pocket:paul')).ok, true); assert.deepEqual(idle, [], 'kept ready: no idle-unload timer is armed after a load');
    svc.setKeepWarm(false); assert.equal(idle.length, 1, 'switched off: the idle unload applies again');
    svc.setKeepWarm(true); idle.length = 0;
    await svc.synthesize({ voiceId: 'pocket:paul', text: 'Ready.' }, () => undefined); assert.deepEqual(idle, [], 'a spoken sentence does not re-arm it');
    assert.equal((await status()).keepWarm, true);
    // The route the toggle uses, and the same flag carried by a spoken sentence.
    const sent: unknown[] = []; const json = (c: number, b: unknown) => sent.push([c, b]);
    const url = new URL('http://x/tai/pocket/settings');
    await svc.handle(url, { method: 'POST' }, json, async () => ({ body: { keepWarm: false } }), () => ({ ok: true })); assert.equal((await status()).keepWarm, false);
    await svc.handle(url, { method: 'POST' }, json, async () => ({ body: { keepWarm: 'yes' } }), () => ({ ok: true })); assert.equal((await status()).keepWarm, false, 'only a real boolean changes it');
    await svc.handle(new URL('http://x/tai/pocket/warm'), { method: 'POST' }, json, async () => ({ body: { voiceId: 'pocket:paul', keepWarm: true } }), () => ({ ok: true })); assert.equal((await status()).keepWarm, true, 'the warm request carries it, so the first load never arms an idle timer');
  } finally { (globalThis as { setTimeout: unknown }).setTimeout = realSet; }
  const posted: Array<{ url: string; body: string }> = [];
  assert.equal(await syncKeepWarm(false, (async (u: RequestInfo | URL, i?: RequestInit) => { posted.push({ url: String(u), body: String(i?.body) }); return new Response('{}'); }) as typeof fetch), true);
  assert.deepEqual(posted, [{ url: '/launcher/tai/pocket/settings', body: '{"keepWarm":false}' }]);
  assert.equal(await syncKeepWarm(true, (async () => { throw new Error('launcher down'); }) as typeof fetch), false, 'never throws at the page');
});


// ── Checkpoint B fixes ────────────────────────────────────────────────────────────────────────────────────
const roster = (o: Partial<PocketRoster> = {}): PocketRoster => ({ defaultVoice: 'pocket:paul', voices: [{ id: 'pocket:jane', label: 'Jane', installed: true }, { id: 'pocket:paul', label: 'Paul', installed: true }, { id: 'pocket:vera', label: 'Vera', installed: false }], ...o });

await provesAsync({ ...C, id: 'v6865.b.effective_voice_one_place', evidence: 'production-behavior', sourceRef: 'effectiveVoice.resolveEffectiveVoice' }, async () => {
  assert.equal(resolveEffectiveVoice({ saved: null, roster: roster() }), 'pocket:paul', 'fresh start, nothing saved: the manifest default, so keep-ready prepares Pocket');
  assert.equal(resolveEffectiveVoice({ saved: 'pocket:jane', roster: roster() }), 'pocket:jane', 'a saved choice wins');
  assert.equal(resolveEffectiveVoice({ saved: undefined, roster: roster({ defaultVoice: 'pocket:vera' }) }), 'pocket:jane', 'a default that is not installed → the first installed Pocket voice');
  assert.equal(resolveEffectiveVoice({ saved: null, roster: roster({ defaultVoice: null, voices: [{ id: 'pocket:anna', label: 'Anna', installed: true }] }) }), 'pocket:anna', 'no default named → first installed');
  assert.equal(resolveEffectiveVoice({ saved: null, roster: roster({ voices: [] }) }), null, 'nothing installed: nothing to prepare');
  assert.equal(resolveEffectiveVoice({ saved: null, roster: null }), null, 'roster not known yet');
  assert.equal(resolveEffectiveVoice({ saved: null, systemDefaultChosen: true, roster: roster() }), null, 'choosing System default afterwards is respected');
  assert.equal(resolveEffectiveVoice({ saved: 'qwen:preset:Ryan', roster: roster() }), 'pocket:paul', 'a retired Qwen choice reads as the default');
  assert.equal(resolveEffectiveVoice({ saved: 'apple.ava', roster: roster() }), 'apple.ava', 'an explicit Apple voice stays');
  // The composer never says "unavailable" for an installed voice while the full list is still loading or failed.
  const cv = composerVoices<{ id: string; label: string; engine?: 'apple' | 'qwen' | 'pocket' }>(undefined, roster());
  assert.deepEqual(cv?.map(v => v.id), ['pocket:jane', 'pocket:paul'], 'only installed voices; the uninstalled one is not offered');
  assert.equal(composerVoices(undefined, null), undefined);
  const full = [{ id: 'apple.ava', label: 'Ava' }]; assert.equal(composerVoices(full, roster()), full, 'the full list wins when it has arrived');
  // The roster comes from the launcher's own answer (the real shape of /tai/pocket/voices).
  const got = await fetchPocketRoster((async () => new Response(JSON.stringify({ ok: true, defaultVoice: 'pocket:paul', voices: [{ id: 'pocket:paul', name: 'Paul', installed: true }, { id: 'pocket:vera', name: 'Vera', installed: false }] }))) as typeof fetch);
  assert.deepEqual([got?.defaultVoice, got?.voices.map(v => [v.id, v.installed])], ['pocket:paul', [['pocket:paul', true], ['pocket:vera', false]]]);
  assert.equal(await fetchPocketRoster((async () => { throw new Error('down'); }) as typeof fetch), null);
});

await provesAsync({ ...C, id: 'v6865.b.default_voice_reaches_readiness_prepare', evidence: 'production-behavior', sourceRef: 'effectiveVoice → checkTaiReadiness (pocketVoice) → warmVoice' }, async () => {
  const warmed: string[] = [];
  const deps = { nativeStatus: async () => ({ apps: { senses: { state: 'ready' }, voice: { state: 'ready' } } }), nativeEnsure: async () => ({ state: 'ready' }), nativeConsent: async () => ({ capabilities: [] }), qwenStatus: async () => ({ state: 'ready' }), qwenLaunch: async () => undefined,
    appleAvailability: async () => ({ available: true }), prewarmApple: async () => undefined, warmVoice: async (id: string) => { warmed.push(id); return { voiceId: id, state: 'ready', at: 0 }; }, checkVoice: async (id: string) => ({ voiceId: id, state: 'cold', at: 0 }), sleep: async () => undefined } as unknown as Partial<ReadinessDeps>;
  // Before the fix a fresh start passed voiceId null (nothing saved): Pocket was never warmed.
  await checkTaiReadiness({ mode: 'qwen-apple', voiceId: null, prepare: true, deps, staggerMs: 0 });
  assert.deepEqual(warmed, [], 'the old input: no voice → no Pocket warm (the bug)');
  const effective = resolveEffectiveVoice({ saved: undefined, roster: roster() });
  const rep = await checkTaiReadiness({ mode: 'qwen-apple', voiceId: effective, prepare: true, deps, staggerMs: 0 });
  assert.deepEqual(warmed, ['pocket:paul']); assert.equal(rep.items.find(i => i.id === 'tai-voice')?.state, 'ready');
});

// A fake Pocket worker process for the real worker backend: spawn gives a child that announces a port; fetch speaks the protocol.
function fakeWorld() {
  const children: EventEmitter[] = []; let streamCtl: ReadableStreamDefaultController<Uint8Array> | null = null; const spawns: number[] = []; let nowMs = 1000;
  const spawnImpl = () => { const c = new EventEmitter() as EventEmitter & { stdout: Readable; stderr: { resume(): void }; kill(): void }; c.stdout = Readable.from([JSON.stringify({ protocol: 'locai-pocket/1', port: 4000 + children.length }) + '\n']); c.stderr = { resume() {} }; c.kill = () => undefined; children.push(c); spawns.push(nowMs); return c; };
  const enc = new TextEncoder(), line = (o: unknown) => enc.encode(JSON.stringify(o) + '\n');
  const fetchImpl = (async (u: string) => {
    const p = new URL(u).pathname;
    if (p === '/load') return new Response(JSON.stringify({ ok: true, loadMs: 5, modelLoaded: true, voiceLoaded: true, warmed: true, warmupMs: 2 }));
    if (p === '/health') return new Response(JSON.stringify({ state: 'ready', modelLoaded: true, voices: ['paul'], rssMb: 400 }));
    if (p === '/synthesize') return new Response(new ReadableStream<Uint8Array>({ start(c) { streamCtl = c; c.enqueue(line({ type: 'audio', seq: 1, sampleRate: 24000, pcm16: Buffer.alloc(960).toString('base64') })); } }));
    return new Response('{}', { status: 404 });
  }) as unknown as typeof fetch;
  return { children, spawnImpl, fetchImpl, spawns, crash: (sig: string | null = 'SIGSEGV', code: number | null = null) => { const c = children[children.length - 1]; streamCtl?.error(new TypeError('terminated')); c.emit('exit', code, sig); }, advance: (ms: number) => { nowMs += ms; }, now: () => nowMs };
}
const manifestFile = () => { const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-crash-')); const f = join(dir, 'pocket-voices.json'); writeFileSync(f, JSON.stringify({ engine: { python: process.execPath, version: '4.0.1' }, voices: [{ id: 'paul' }] })); return f; };

await provesAsync({ ...C, id: 'v6865.b.worker_death_is_noticed_reported_restarted', evidence: ['production-behavior'], sourceRef: 'locai-pocket-service worker backend: exit → crash code, receipt failed, restart with backoff' }, async () => {
  const w = fakeWorld();
  const svc = createPocketService({ selfRoot: process.cwd(), envValue: (k: string) => k === 'LOCAI_POCKET_MANIFEST' ? manifestFile() : undefined, spawnImpl: w.spawnImpl as never, fetchImpl: w.fetchImpl, home: '/Users/fixture', workerOpts: { restartBaseMs: 60, restartMaxMs: 400 } });
  assert.equal((await svc.warm('pocket:paul')).ok, true); assert.equal(svc.isWarm('pocket:paul'), true);
  const chunks: number[] = []; const info: { receipt?: Record<string, unknown> } = {};
  const job = svc.synthesize({ voiceId: 'pocket:paul', text: 'A long story begins here.' }, c => chunks.push(c.seq), undefined, info);
  const failed = job.then(() => null, (e: Error & { code?: string; crashCode?: string }) => e);
  await new Promise(r => setTimeout(r, 30)); assert.deepEqual(chunks, [1], 'one chunk played before the crash');
  w.crash('SIGSEGV');   // Python EXC_BAD_ACCESS
  const err = await failed;
  assert.equal(err?.code, 'worker-crash'); assert.equal(err?.crashCode, 'SIGSEGV');
  assert.equal(info.receipt?.outcome, 'failed'); assert.equal(info.receipt?.code, 'worker-crash'); assert.equal(info.receipt?.crashCode, 'SIGSEGV', 'the receipt says failed, with the crash code');
  assert.equal(svc.isWarm('pocket:paul'), false, 'nothing is reported warm that died with the process');
  const r1 = await svc.readiness('pocket:paul'); assert.equal(r1.state, 'unavailable'); assert.equal(r1.code, 'worker-crash');
  assert.equal((await svc.status()).crash?.code, 'SIGSEGV');
  // Inside the pause a sentence is not allowed to respawn the worker (no crash loop): it fails fast with the same code.
  assert.equal(w.children.length, 1);
  await assert.rejects(svc.synthesize({ voiceId: 'pocket:paul', text: 'Next sentence.' }, () => undefined, undefined, {}), (e: { code?: string }) => e.code === 'worker-crash');
  assert.equal(w.children.length, 1, 'no respawn inside the backoff');
  await until(() => w.children.length === 2, 'worker restarted after the pause');
  // Keep-ready's pass finds Pocket not ready and prepares it again.
  assert.equal((await svc.warm('pocket:paul')).ok, true); assert.equal((await svc.readiness('pocket:paul')).state, 'ready'); assert.equal((await svc.status()).crash, null, 'a good load clears the crash');
  // A second crash waits longer (the pause doubles).
  const t0 = Date.now(); w.crash('SIGSEGV');
  await until(() => w.children.length === 3, 'second restart'); const waited = Date.now() - t0;
  assert.ok(waited >= 50, `the first pause was ~60 ms, got ${waited}`);
  svc.shutdown();
});

await provesAsync({ ...C, id: 'v6865.b.worker_one_generation_atomic_and_load_never_mutates_mid_reply', evidence: ['production-behavior'], sourceRef: 'locai-pocket-worker.py gen lock (real worker process, stub pocket_tts)' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-stub-')); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'pocket_tts.py'), `import time
class TTSModel:
    sample_rate = 24000
    @classmethod
    def load_model(cls, language=None):
        time.sleep(0.05); return cls()
    def get_state_for_audio_prompt(self, p):
        return {"voice": p}
    def generate_audio_stream(self, state, text):
        for i in range(12):
            time.sleep(0.1); yield [0.0] * 480
`);
  const token = 'tok-test';
  const child = spawn('python3', [join(process.cwd(), 'scripts/locai-pocket-worker.py')], { env: { PATH: process.env.PATH ?? '', PYTHONPATH: dir, LOCAI_WORKER_TOKEN: token, LOCAI_WORKER_PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const port: number = await new Promise((res, rej) => { let buf = ''; const t = setTimeout(() => rej(new Error('worker did not announce a port')), 8000); child.stdout.on('data', d => { buf += d; const m = /"port": (\d+)/.exec(buf); if (m) { clearTimeout(t); res(Number(m[1])); } }); child.on('exit', () => rej(new Error('worker exited early'))); });
    const call = (path: string, body?: unknown) => fetch(`http://127.0.0.1:${port}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-LocAI-Worker-Token': token, 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    assert.equal((await call('/load', { voice: 'paul', prompt: 'paul' })).status, 200);
    const first = call('/synthesize', { jobId: 'a', voice: 'paul', prompt: 'paul', text: 'one' });
    // Two more requests at the same instant as a running generation, and a load of a NEW voice: none may get in.
    await new Promise(r => setTimeout(r, 150));
    const [second, third, loadNew, loadSame, unload] = await Promise.all([call('/synthesize', { jobId: 'b', voice: 'paul', prompt: 'paul', text: 'two' }), call('/synthesize', { jobId: 'c', voice: 'paul', prompt: 'paul', text: 'three' }),
      call('/load', { voice: 'jane', prompt: 'jane' }), call('/load', { voice: 'paul', prompt: 'paul' }), call('/unload', {})]);
    assert.deepEqual([second.status, third.status], [409, 409], 'one generation at a time: the check-and-take is atomic');
    assert.equal(loadNew.status, 409, 'a load that would change the voice states is refused while a reply is generated');
    assert.equal((await loadNew.json()).error.code, 'busy');
    assert.equal(loadSame.status, 200); assert.equal((await loadSame.json()).skipped, 'already-loaded', 'an already-loaded voice is a no-op, safe mid-reply');
    assert.equal(unload.status, 409, 'unload is refused while speaking');
    const h = await (await call('/health')).json(); assert.deepEqual([h.voices, h.busy, h.modelLoaded], [['paul'], true, true], 'the model and voice states were not touched');
    await (await first).text();   // the running reply finishes normally
    assert.equal((await call('/load', { voice: 'jane', prompt: 'jane' })).status, 200, 'once idle, a new voice loads');
    assert.deepEqual((await (await call('/health')).json()).voices, ['jane', 'paul']);
    assert.equal((await call('/synthesize', { jobId: 'd', voice: 'paul', prompt: 'paul', text: 'four' })).status, 200, 'the lock was released: the next reply runs');
  } finally { child.kill('SIGKILL'); }
});

await provesAsync({ ...C, id: 'v6865.b.stop_then_new_reply_within_a_second_no_stale_audio', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'interrupt → stoppedReplies; late sentence of the stopped reply dropped; a new reply speaks' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1' });
  try {
    await L.listen();
    await L.fetcher('/launcher/tai/pocket/warm', { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, body: JSON.stringify({ voiceId: 'pocket:paul' }) });
    await L.bridge.post('/tai/speech/command', { cmd: 'start' });
    const say = (utteranceId: string, replyId: string, text: string) => L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId, replyId, voiceId: 'pocket:paul', fallbackVoiceId: 'fixture.voice.ava', text, whenNotReady: 'apple' });
    const long = 'One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty.';
    await say('story1', 'reply-story', long);
    await L.bridge.post('/tai/speech/command', { cmd: 'ttsPrefetch', utteranceId: 'story2', replyId: 'reply-story', voiceId: 'pocket:paul', text: 'The second sentence of the long story.' });
    await until(() => L.events.some(e => e.type === 'ttsProgress' && e.utteranceId === 'story1'), 'story playing');
    await L.bridge.post('/tai/speech/command', { cmd: 'interrupt', cause: 'stop-control' });
    const stoppedAt = L.events.length;
    // Within a second of Stop: the model's next sentence of the stopped reply arrives, and a brand-new reply starts.
    await say('story2', 'reply-story', 'The second sentence of the long story.');
    await say('story3', 'reply-story', 'And a third.');
    await say('fresh1', 'reply-fresh', 'A new answer.');
    await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'fresh1' && e.completed === true), 'new reply spoken');
    await new Promise(r => setTimeout(r, 400));
    const after = L.events.slice(stoppedAt);
    for (const id of ['story1', 'story2', 'story3']) assert.ok(!after.some(e => (e.type === 'ttsStarted' || e.type === 'ttsProgress') && e.utteranceId === id), `nothing of the stopped reply plays after Stop (${id})`);
    assert.ok(!after.some(e => e.type === 'ttsFallback' && ['story2', 'story3'].includes(String(e.utteranceId))), 'the stopped reply is not handed to Apple either');
    assert.equal(L.events.find(e => e.type === 'ttsStarted' && e.utteranceId === 'fresh1')?.voiceId, 'pocket-tts', 'the new reply speaks in Pocket');
  } finally { await L.close(); }
});


// ── Checkpoint B round 2: fresh start → selected/default voice → warm → Pocket speaks the first reply ─────────────────
const stubDeps = (warm?: ReadinessDeps['warmVoice']) => ({ nativeStatus: async () => ({ apps: { senses: { state: 'ready' }, voice: { state: 'ready' } } }), nativeEnsure: async () => ({ state: 'ready' }), nativeConsent: async () => ({ capabilities: [] }), qwenStatus: async () => ({ state: 'ready' }), qwenLaunch: async () => undefined,
  appleAvailability: async () => ({ available: true }), prewarmApple: async () => undefined, sleep: async () => undefined, ...(warm ? { warmVoice: warm } : {}) } as unknown as Partial<ReadinessDeps>);
const pk = (L: Awaited<ReturnType<typeof ttsLauncher>>, path: string, body?: unknown) => L.fetcher(`/launcher/tai/pocket/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).then(r => r.json());

for (const [label, saved, expectVoice, source] of [['nothing saved: the manifest default', undefined, 'pocket:paul', 'manifest-default'], ['a saved Pocket choice', 'pocket:jane', 'pocket:jane', 'saved']] as const) {
  await provesAsync({ ...C, id: `v6865.b2.fresh_start_${source}_warm_then_pocket_speaks_first_reply`, evidence: ['production-callsite', 'production-behavior'], sourceRef: 'fetchPocketRoster → resolveEffectiveVoice → checkTaiReadiness(prepare) → ensureVoiceWarm → launcher warm → speakGenerated → pocket receipt' }, async () => {
    const L = await ttsLauncher('all-downloaded', { LOCAL_DUMMY: '1', LOCAI_POCKET_FIXTURE: '1' });
    resetVoiceReadinessForTests(); setVoiceReadinessTransportForTests(L.fetcher);
    try {
      await L.listen(); await L.bridge.post('/tai/speech/command', { cmd: 'start' });
      // Fresh LocAI: the roster is read from the launcher, the voice resolved in the one place, and nothing was warm before.
      const roster = await fetchPocketRoster(L.fetcher); assert.equal(roster?.defaultVoice, 'pocket:paul');
      const { voiceId, source: src } = resolveEffectiveVoiceDetailed({ saved, roster }); assert.deepEqual([voiceId, src], [expectVoice, source], label);
      assert.equal((await pk(L, `readiness?voiceId=${voiceId}`)).state, 'cold', 'cold before keep-ready runs');
      // The keep-ready prepare (the real coordinator and the real warm path) makes THAT voice ready.
      const rep = await checkTaiReadiness({ mode: 'qwen-apple', voiceId, prepare: true, deps: stubDeps(), staggerMs: 0 });
      const item = rep.items.find(i => i.id === 'tai-voice')!; assert.equal(item.state, 'ready', item.reason);
      const ready = await pk(L, `readiness?voiceId=${voiceId}`); assert.equal(ready.state, 'ready'); assert.equal(ready.voiceId, voiceId);
      // The first reply of a session, a moment later: Pocket speaks it in that voice; the speech receipt agrees with readiness.
      await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'first1', replyId: 'reply-first', voiceId, fallbackVoiceId: 'fixture.voice.ava', text: 'Hello, I am ready.', whenNotReady: 'apple', final: true });
      await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'first1'), 'first reply spoken');
      assert.equal(L.events.find(e => e.type === 'ttsStarted' && e.utteranceId === 'first1')?.voiceId, 'pocket-tts', 'Pocket spoke, not Apple');
      assert.ok(!L.events.some(e => e.type === 'ttsFallback' && e.utteranceId === 'first1'));
      const st = await pk(L, 'status'); const r = st.receipts.find((x: { utteranceId?: string }) => x.utteranceId === 'first1');
      assert.deepEqual([r.spokenBy, r.voice, r.warmAtEnqueue, r.outcome], ['pocket', voiceId.slice(7), true, 'completed'], 'readiness and speech receipts match');
      assert.equal(st.lastWarm.ok, true); assert.equal(st.lastWarm.voice, voiceId.slice(7));
    } finally { setVoiceReadinessTransportForTests(null); resetVoiceReadinessForTests(); await L.close(); }
  });
}

await provesAsync({ ...C, id: 'v6865.b2.genuinely_unavailable_is_held_as_text_and_says_why_never_an_apple_voice', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'speakGenerated pocket-not-ready branch → ttsHeld with the real readiness code (v6.8.8.9 s5 0.1e: no Apple stand-in)' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1', LOCAI_POCKET_FIXTURE_BEHAVE: 'missing-voice:vera' });
  try {
    await L.listen(); await L.bridge.post('/tai/speech/command', { cmd: 'start' });
    await L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', utteranceId: 'miss1', replyId: 'reply-miss', voiceId: 'pocket:vera', fallbackVoiceId: 'fixture.voice.ava', text: 'This voice is not installed.', whenNotReady: 'apple', final: true });
    await until(() => L.events.some(e => e.type === 'ttsHeld' && e.utteranceId === 'miss1'), 'held as text');
    const held = L.events.find(e => e.type === 'ttsHeld' && e.utteranceId === 'miss1') as { reason?: string; detail?: string } | undefined;
    assert.equal(held?.reason, 'voice-missing', 'the reason is the real one, not "not loaded yet"'); assert.match(String(held?.detail), /not installed/i);
    assert.ok(!L.events.some(e => e.type === 'ttsFallback' && e.utteranceId === 'miss1'), 'no fallback event: an Apple voice never stands in');
    const r = (await pk(L, 'status')).receipts.find((x: { utteranceId?: string }) => x.utteranceId === 'miss1');
    assert.deepEqual([r?.spokenBy, r?.held], ['text-only', 'voice-missing'], 'the receipt says it was shown, not spoken, and why');
    assert.ok(!(await pk(L, 'readiness?voiceId=pocket:vera')).state.match(/ready/), 'it is never reported ready');
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6865.b2.failed_warm_is_retried_permanent_is_not', evidence: 'production-behavior', sourceRef: 'voiceReadiness.warmOnce (Pocket): unavailable with a transient code warms again' }, async () => {
  for (const [code, retried] of [['worker-crash', true], ['load', true], ['voice-missing', false], ['no-manifest', false]] as const) {
    resetVoiceReadinessForTests(); const calls: string[] = []; let warmed = false;
    setVoiceReadinessTransportForTests((async (u: RequestInfo | URL) => { const url = String(u);
      if (url.includes('/pocket/warm')) { calls.push('warm'); warmed = true; return new Response(JSON.stringify({ ok: true })); }
      if (url.includes('/pocket/readiness')) return new Response(JSON.stringify(warmed ? { state: 'ready' } : { state: 'unavailable', code, reason: `failed: ${code}` }));
      return new Response('{}', { status: 404 }); }) as typeof fetch);
    try { const r = await ensureVoiceWarm('pocket:paul'); assert.equal(calls.length, retried ? 1 : 0, code); assert.equal(r.state, retried ? 'ready' : 'unavailable', code); }
    finally { setVoiceReadinessTransportForTests(null); resetVoiceReadinessForTests(); }
  }
});

await provesAsync({ ...C, id: 'v6865.b2.keep_ready_trace_reaches_the_launcher_and_says_what_was_selected', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'createKeepReady note → postKeepReadyTrace → /tai/pocket/trace → status.appTrace' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1' });
  try {
    await L.listen();
    const t = fakeTimers(); const sent: Array<Record<string, unknown>> = [];
    const k = createKeepReady({ enabled: () => true, target: () => ({ mode: 'qwen-apple', voiceId: 'pocket:paul' }), busy: () => false, setTimer: t.set, clearTimer: t.clear,
      check: async () => report({ 'tai-voice': 'ready' }), note: (e) => { void postKeepReadyTrace({ kind: e.kind, ...(e.kind === 'pass' ? { prepared: e.prepared, overall: e.report.overall, notReady: partsNotReady(e.report), pocketState: 'ready' } : { why: e.why }), mode: 'qwen-apple', composerMode: 'qwen-apple', preferredMode: 'qwen-apple', voiceId: 'pocket:paul', voiceSource: 'manifest-default', rosterLoaded: true, keepReadyOn: true, secret: 'my diary text' }, L.fetcher).then(ok => sent.push({ ok })); } });
    k.kick('start'); await t.fire(); await new Promise(r => setTimeout(r, 100));
    const st = await pk(L, 'status'); const tr = st.appTrace[0];
    assert.deepEqual([tr.kind, tr.mode, tr.voiceId, tr.voiceSource, tr.prepared, tr.pocketState, tr.rosterLoaded], ['pass', 'qwen-apple', 'pocket:paul', 'manifest-default', true, 'ready', true]);
    assert.ok(!JSON.stringify(st.appTrace).includes('diary'), 'only ids, enums and state words are kept');
    // A keep-ready that decides to do nothing says why (once per reason), so "nothing happened" is never silent.
    const t2 = fakeTimers(); const notes: string[] = []; let on = false;
    const k2 = createKeepReady({ enabled: () => on, target: () => null, busy: () => false, setTimer: t2.set, clearTimer: t2.clear, check: async () => report(), note: e => notes.push(e.kind === 'skip' ? e.why : 'pass') });
    k2.kick('start'); await t2.fire(); await t2.fire(); assert.deepEqual(notes, ['off'], 'once, not every minute');
    on = true; await t2.fire(); assert.deepEqual(notes, ['off', 'no-target']);
    const bad = await L.fetcher('/launcher/tai/pocket/trace', { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'nonsense' }) }); assert.equal(bad.status, 400);
  } finally { await L.close(); }
});

finishEvidenceSuite('v6.8.6.5 keep ready');
