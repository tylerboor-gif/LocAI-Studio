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
  saveTtsPrefs({ pocketPreload: 'start' }); assert.equal(loadTtsPrefs().keepReady, true, 'other settings never switch it off');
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

finishEvidenceSuite('v6.8.6.5 keep ready');
