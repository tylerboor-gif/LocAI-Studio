// v6.8.8 Gate T, first push (items 1 to 3): the persona record; all 21 Kyutai Pocket presets offered, each with an audition
// in that voice and no other; saved wake phrases (the wake test was removed in v6.8.8.1 B8; an old result is dropped). Against the real launcher routes with the fixture LocAI Voice twin and the fixture
// Pocket worker. $0, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { POCKET_VOICE_PACK } from '../../scripts/locai-pocket-service.mjs';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { onSpeechEvent } from '../../src/utils/tai/speechTap';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createAppleSpeechAdapter, launcherSpeechBridge, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { armAmbient, ambientCapture, armedPhrases, disarmAmbient, getAmbient, resetAmbientForTests, loadWakeSetup, saveWakeSetup, DEFAULT_WAKE_PHRASES } from '../../src/utils/tai/ambient/ambient';
import { PERSONA_RECORD, personaNamePattern, personaSelfNames, personaVoice, setPersonaVoice } from '../../src/utils/tai/personaRecord';
import { auditionSentences, auditionVoice, resetAuditionsForTests } from '../../src/utils/tai/voiceAudition';
import { resetSayForTests } from '../../src/utils/tai/triggers/sayAloud';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const realFetch = globalThis.fetch;

proves({ claim: ['v688.t.one_persona_record'], id: 'v688.t.record_names_pronoun_boss_voice', evidence: ['production-behavior'], sourceRef: 'personaRecord.ts PERSONA_RECORD, personaSelfNames, personaNamePattern, personaVoice' }, () => {
  assert.equal(PERSONA_RECORD.writtenName, 'TIA'); assert.equal(PERSONA_RECORD.spokenName, 'Tia'); assert.equal(PERSONA_RECORD.systemName, 'TAI');
  assert.deepEqual({ ...PERSONA_RECORD.pronoun }, { subject: 'she', object: 'her', possessive: 'her', reflexive: 'herself' });
  assert.deepEqual({ ...PERSONA_RECORD.boss }, { name: 'Ty', address: 'boss' });
  assert.deepEqual(personaSelfNames(), ['TIA', 'TAI', 'Ty', 'boss']);
  // What she hears: TIA as well as every TAI spelling; Ty's own name is never one of hers.
  const heard = new RegExp(`^(?:${personaNamePattern()})$`);
  for (const w of ['tia', 'tai', 'tie', 'thai', 'tye', 'tay']) assert.ok(heard.test(w), w);
  assert.ok(!heard.test('ty'), '"ty" is Ty');
  assert.ok(new RegExp(`^(?:${personaNamePattern(['ty'])})$`).test('ty'), 'a site may add its own');
  // Item 10 (after Ty's wake test, 11-22): "Hey TIA" is the armed default; the recognizer's spelling is "tia" and nothing else.
  assert.deepEqual([...DEFAULT_WAKE_PHRASES], ['Hey TIA', 'TIA']);
  // Ty, 11-22: the wake test is done (Gate T: 'Hey TIA', spelling 'tia'); the card leaves the rail, and with it the
  // record's wake-test phrase (only the card read it).
  assert.deepEqual([...PERSONA_RECORD.spellings], ['tia']); assert.ok(!heard.test('he') && !heard.test('tea'));
  // Her voice is one stored choice.
  setPersonaVoice(null); assert.equal(personaVoice(), null);
  setPersonaVoice('pocket:vera'); assert.equal(personaVoice(), 'pocket:vera');
  setPersonaVoice('qwen:old'); assert.equal(personaVoice(), null, 'a removed engine\'s voice is no choice');
});

await provesAsync({ claim: ['v688.t.all_presets_offered'], id: 'v688.t.twenty_one_presets_listed_or_served_by_name', evidence: ['production-behavior'], sourceRef: 'locai-pocket-service POCKET_VOICE_PACK, unlistedPackVoices, /tai/pocket/voices, warm' }, async () => {
  assert.equal(POCKET_VOICE_PACK.length, 21); assert.equal(new Set(POCKET_VOICE_PACK.map(v => v.id)).size, 21);
  const twelve = ['alba', 'azelma', 'eponine', 'fantine', 'george', 'cosette', 'bill_boerst', 'caro_davy', 'peter_yearsley', 'stuart_bell', 'javert', 'marius'];
  for (const id of twelve) assert.ok(POCKET_VOICE_PACK.some(v => v.id === id), id);
  const by = (id: string) => POCKET_VOICE_PACK.find(v => v.id === id) as { gender?: string; license: string; nonCommercial?: boolean };
  assert.equal(by('cosette').license, 'CC BY-NC 4.0'); assert.equal(by('cosette').nonCommercial, true);
  for (const id of ['azelma', 'eponine', 'fantine']) assert.equal(by(id).gender, 'woman');
  assert.equal(by('george').gender, 'man');
  for (const id of ['alba', 'cosette', 'bill_boerst', 'caro_davy', 'peter_yearsley', 'stuart_bell', 'javert', 'marius']) assert.equal(by(id).gender, undefined, `${id}: the source states no gender`);
  for (const id of ['bill_boerst', 'caro_davy', 'peter_yearsley', 'stuart_bell', 'javert', 'marius']) assert.equal(by(id).license, 'CC0');
  // A manifest that lists only the first nine (Ty's, written by his setup script): the other twelve are still offered.
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1', LOCAI_POCKET_FIXTURE_BEHAVE: 'manifest-nine,missing-voice:alba' });
  try {
    const get = async (p: string, body?: unknown) => (await L.fetcher(`/launcher/tai/pocket/${p}`, { method: body ? 'POST' : 'GET', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })).json();
    const roster = await get('voices') as { voices: Array<{ id: string; installed: boolean; listed: boolean; gender: string | null; nonCommercial: boolean; loadError?: string }> };
    assert.equal(roster.voices.length, 21);
    assert.deepEqual(roster.voices.filter(v => !v.listed).map(v => v.id.slice(7)).sort(), [...twelve].sort());
    assert.ok(roster.voices.every(v => v.installed), 'a preset the manifest lacks is offered, never shown as missing');
    assert.equal(roster.voices.find(v => v.id === 'pocket:marius')!.gender, null);
    assert.equal(roster.voices.find(v => v.id === 'pocket:cosette')!.nonCommercial, true);
    // Served by name: an unlisted voice loads…
    assert.equal((await get('warm', { voiceId: 'pocket:marius' })).ok, true);
    assert.equal((await get('readiness?voiceId=pocket:marius')).state, 'ready');
    // …and one that pocket-tts does not have says so, on the warm and on the roster afterwards.
    const failed = await get('warm', { voiceId: 'pocket:alba' });
    assert.equal(failed.ok, false); assert.equal(failed.code, 'voice-missing');
    const after = await get('voices') as typeof roster;
    assert.match(String(after.voices.find(v => v.id === 'pocket:alba')!.loadError), /alba/);
    // A name outside the 21 is still refused.
    assert.equal((await get('warm', { voiceId: 'pocket:nobody' })).code, 'voice-unknown');

    // The audition: three sentences rotate per voice, from the record (her spoken name; what she calls Ty).
    resetAuditionsForTests(); resetSayForTests();
    const lines = auditionSentences();
    assert.equal(lines.length, 3); assert.match(lines[0], /^Hey boss,/); assert.match(lines[1], /^Tia here\./);
    const started = () => L.events;   // unused stream: the audition follows its own sentence
    void started;
    const a = await auditionVoice('pocket:marius', { bridge: L.bridge, pollMs: 20 });
    assert.equal(a.ok, true, JSON.stringify(a)); assert.equal(a.outcome, 'spoken'); assert.equal(a.sentence, lines[0]);
    const b = await auditionVoice('pocket:marius', { bridge: L.bridge, pollMs: 20 });
    assert.equal(b.sentence, lines[1], 'pressing play again says the next sentence');
    const other = await auditionVoice('pocket:george', { bridge: L.bridge, pollMs: 20 });
    assert.equal(other.sentence, lines[0], 'each voice keeps its own place');
    const rec = (await get('status')).receipts as Array<{ voice: string; outcome: string; spokenBy?: string }>;
    assert.ok(rec.some(r => r.voice === 'marius' && r.outcome === 'completed'), 'the sentence was generated in the voice asked for');
    // A voice that cannot load is not auditioned in some other voice: nothing is spoken and the row says why.
    const before = rec.length;
    const bad = await auditionVoice('pocket:alba', { bridge: L.bridge, pollMs: 20 });
    assert.equal(bad.ok, false); assert.equal(bad.outcome, 'unavailable'); assert.match(String(bad.note), /did not load/);
    assert.equal(((await get('status')).receipts as unknown[]).length, before, 'no sentence was generated');
  } finally { await L.close(); }
});

/* ── the wake test (removed: an old result is dropped) ─────────────────────────────────────────────────────────────────────────────────────────────────── */
const storeRoot = mkdtempSync(join(tmpdir(), 'locai-gate-t-'));
const allText = (dir: string): string => readdirSync(dir).map(f => { const p = join(dir, f); return statSync(p).isDirectory() ? allText(p) : readFileSync(p).toString('latin1'); }).join('\n');
async function launcher(env: Record<string, string>) {
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k] });
  const server = createServer(async (req, res) => {
    const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
    if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
  setNativeTransportForTests(localFetch);
  return { services, localFetch, close: async () => { setNativeTransportForTests(null); await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}

await provesAsync({ claim: ['v688.t.wake_test_counts_on_screen_only'], id: 'v6881.b8.a_wake_test_result_from_an_older_voice_is_dropped_unseen', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'armAmbient / ambientCapture (no wakeTest) → appleSpeechAdapter.onHelper drops ambientWakeTest; launcher deliver() drops ambientWakeTest from an older LocAI Voice' }, async () => {
  const W = await launcher({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TAI_TELEMETRY_DIR: join(storeRoot, 'telemetry'), LOCAI_TAI_MEMORY_DIR: join(storeRoot, 'memory'), LOCAI_TAI_BACKGROUND_DIR: join(storeRoot, 'background') });
  try {
    resetAmbientForTests();
    const said: string[] = [];
    const brain: TaiResponder = { source: 'qwen-local', label: 'Qwen (test)', model: { requested: 'qwen', resolved: 'qwen' }, async respond(text) { said.push(text); return 'ok'; } };
    const commands: Array<Record<string, unknown>> = [], events: Array<Record<string, unknown>> = [];
    let push: ((e: Record<string, unknown>) => void) | null = null;
    const base = launcherSpeechBridge(W.localFetch);
    const spy: SpeechBridge = { ...launcherSpeechBridge((async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).endsWith('/speech/command') && init?.body) commands.push(JSON.parse(String(init.body))); return W.localFetch(input, init); }) as typeof fetch),
      events: (onEvent, signal) => { push = e => onEvent(e as never); return base.events(e => { events.push(e as Record<string, unknown>); onEvent(e); }, signal); } };
    assert.equal((await base.post('/tai/speech/launch')).ok, true);
    await until(() => W.services.tai!.native.status().apps.voice.state === 'ready', 'voice ready');
    // Arming takes no wake test, and the capture asked for carries only the phrases and the time.
    const armed = await armAmbient({ wakePhrases: ['Hey TIA'], minutes: 5, wakeTest: true } as never);
    assert.ok(!('wakeTest' in armed), 'the armed state has no wakeTest');
    assert.ok(!('wakeTest' in getAmbient()));
    assert.deepEqual(Object.keys(ambientCapture()!).sort(), ['maxSeconds', 'wakePhrases']);
    assert.deepEqual(ambientCapture()!.wakePhrases, ['Hey TIA']);
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: spy, responder: brain, speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    assert.deepEqual(commands.find(x => x.cmd === 'start')!.ambient, { wakePhrases: ['Hey TIA'] });
    await until(() => events.some(e => e.type === 'ambientArmed') && push !== null, 'armed');
    assert.ok(!('wakeTest' in events.find(e => e.type === 'ambientArmed')!), 'LocAI Voice reports no wake test');
    // An older LocAI Voice's result (for a miss, the first letters of one heard word) reaches the page: dropped, unseen.
    const tapped: string[] = [], off = onSpeechEvent(e => tapped.push(e.type));
    const sessionEvents: string[] = [], offSession = c.subscribe(() => sessionEvents.push('changed'));
    const before = JSON.stringify(c.getSnapshot());
    push!({ type: 'ambientWakeTest', woke: false, stub: 'bank', greeted: true, at: Date.now() });
    push!({ type: 'ambientWakeTest', woke: true, at: Date.now() });
    await new Promise(r => setTimeout(r, 150));
    off(); offSession();
    assert.ok(!tapped.includes('ambientWakeTest'), 'not tapped');
    assert.deepEqual(sessionEvents, [], 'not a session event');
    assert.equal(JSON.stringify(c.getSnapshot()), before, 'the session did not change');
    assert.deepEqual(said, []); assert.equal(c.getSnapshot().turns.length, 0);
    assert.ok(!JSON.stringify(c.getSnapshot()).includes('bank'));
    const stores = allText(storeRoot);
    assert.ok(!stores.includes('ambientWakeTest') && !stores.includes('"stub"') && !stores.includes('bank'));
    await c.stop(); await disarmAmbient('owner');
    assert.ok(!('wakeTest' in getAmbient()));
  } finally { await W.close(); }

  // The launcher: a result from an older LocAI Voice is never written to the page, queued or kept.
  const child = Object.assign(new EventEmitter(), { pid: 4343, stdout: new PassThrough(), stderr: new PassThrough(), exitCode: null as number | null, stdin: new PassThrough(), kill() {} });
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_SPEECH_FIXTURE' ? '1' : k === 'LOCAI_TAI_VOICE_PATH' ? 'legacy' : k === 'LOCAI_TAI_TELEMETRY_DIR' ? join(storeRoot, 'telemetry2') : undefined), spawnImpl: (() => child) as never });
  const OLD = { type: 'ambientWakeTest', woke: false, stub: 'ba', greeted: false, at: 1 };
  assert.equal(tai.launch().code, 202);
  // Before anyone listens: nothing is queued for a later subscriber.
  child.stdout.write(JSON.stringify(OLD) + '\n'); child.stdout.write(JSON.stringify({ type: 'ready', at: 2 }) + '\n');
  await new Promise(r => setTimeout(r, 50));
  const written: string[] = [];
  const res = Object.assign(new EventEmitter(), { headersSent: false, writableEnded: false, destroyed: false, writable: true, writeHead() { return this; }, flushHeaders() {}, write(s: string) { written.push(String(s)); return true; }, end() { this.writableEnded = true; } });
  const req = Object.assign(new EventEmitter(), { method: 'GET', headers: { 'x-locai-client': 'locai-app', host: '127.0.0.1' }, socket: { remoteAddress: '127.0.0.1' } });
  assert.equal(await tai.handle(new URL('http://127.0.0.1/tai/speech/events'), req as never, () => {}, res as never), true);
  child.stdout.write(JSON.stringify(OLD) + '\n'); child.stdout.write(JSON.stringify({ type: 'transcriptPartial', text: 'marker', at: 3 }) + '\n');
  await until(() => written.join('').includes('marker'), 'a later event reaches the page');
  const all = written.join('');
  assert.ok(!all.includes('ambientWakeTest') && !all.includes('"stub"'), 'the old result is neither replayed nor written live');
  tai.shutdown();
});

proves({ claim: ['v688.t.wake_phrases_saved'], id: 'v688.t.wake_phrases_and_minutes_survive_a_reopen', evidence: ['production-behavior'], sourceRef: 'ambient.ts loadWakeSetup / saveWakeSetup (prefsStore)' }, () => {
  assert.deepEqual(loadWakeSetup(), { phrases: 'Hey TIA, TIA', minutes: 30 });
  // A setup saved as the old defaults reads as the new ones; a list Ty wrote himself is kept as he wrote it.
  saveWakeSetup({ phrases: 'Hey TAI, TAI', minutes: 30 }); assert.equal(loadWakeSetup().phrases, 'Hey TIA, TIA');
  saveWakeSetup({ phrases: 'Hey TAI', minutes: 30 }); assert.equal(loadWakeSetup().phrases, 'Hey TAI');
  assert.deepEqual(armedPhrases('Hey TIA, Ty, Computer'), ['Hey TIA', 'Computer'], '"Ty" alone never wakes her; no "Hey Ty" is added');
  saveWakeSetup({ phrases: 'Hey TIA, Hey Tea', minutes: 45 });
  assert.deepEqual(loadWakeSetup(), { phrases: 'Hey TIA, Hey Tea', minutes: 45 });
  saveWakeSetup({ phrases: '   ', minutes: 9999 });
  assert.deepEqual(loadWakeSetup(), { phrases: 'Hey TIA, TIA', minutes: 30 }, 'an empty list or an impossible time reads as the defaults');
});

finishEvidenceSuite();
