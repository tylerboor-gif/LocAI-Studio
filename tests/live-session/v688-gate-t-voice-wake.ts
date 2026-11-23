// v6.8.8 Gate T, first push (items 1 to 3): the persona record; all 21 Kyutai Pocket presets offered, each with an audition
// in that voice and no other; the wake test (wakes and misses counted, a miss shown as the first letters of one word, on
// screen only) and saved wake phrases. Against the real launcher routes with the fixture LocAI Voice twin and the fixture
// Pocket worker. $0, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { POCKET_VOICE_PACK } from '../../scripts/locai-pocket-service.mjs';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createAppleSpeechAdapter, launcherSpeechBridge, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { armAmbient, armedPhrases, disarmAmbient, getAmbient, resetAmbientForTests, loadWakeSetup, saveWakeSetup, DEFAULT_WAKE_PHRASES } from '../../src/utils/tai/ambient/ambient';
import { beginWakeTest, clearWakeTest, wakeTestTally, wakeTestSummary, noteWakeTestEvent } from '../../src/utils/tai/ambient/wakeTest';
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

/* ── the wake test ─────────────────────────────────────────────────────────────────────────────────────────────────── */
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

await provesAsync({ claim: ['v688.t.wake_test_counts_on_screen_only'], id: 'v688.t.wake_test_counts_and_letter_stubs_nothing_answered_or_kept', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'armAmbient{wakeTest} → appleSpeechAdapter.startCapture(ambient.wakeTest) → launcher start{ambient.wakeTest} → fixture AmbientEngine twin ambientWakeTest → noteWakeTestEvent → wakeTestTally' }, async () => {
  const W = await launcher({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TAI_TELEMETRY_DIR: join(storeRoot, 'telemetry'), LOCAI_TAI_MEMORY_DIR: join(storeRoot, 'memory'), LOCAI_TAI_BACKGROUND_DIR: join(storeRoot, 'background') });
  try {
    resetAmbientForTests(); clearWakeTest();
    const said: string[] = [];
    const brain: TaiResponder = { source: 'qwen-local', label: 'Qwen (test)', model: { requested: 'qwen', resolved: 'qwen' }, async respond(text) { said.push(text); return 'ok'; } };
    const commands: Array<Record<string, unknown>> = [], events: Array<Record<string, unknown>> = [];
    const base = launcherSpeechBridge(W.localFetch);
    const spy: SpeechBridge = { ...launcherSpeechBridge((async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).endsWith('/speech/command') && init?.body) commands.push(JSON.parse(String(init.body))); return W.localFetch(input, init); }) as typeof fetch),
      events: (onEvent, signal) => base.events(e => { events.push(e as Record<string, unknown>); onEvent(e); }, signal) };
    assert.equal((await base.post('/tai/speech/launch')).ok, true);
    await until(() => W.services.tai!.native.status().apps.voice.state === 'ready', 'voice ready');
    beginWakeTest('Hey TIA');
    const armed = await armAmbient({ wakePhrases: ['Hey TIA'], minutes: 5, wakeTest: true });
    assert.equal(armed.wakeTest, true);
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: spy, responder: brain, speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    assert.deepEqual(commands.find(x => x.cmd === 'start')!.ambient, { wakePhrases: ['Hey TIA'], wakeTest: true });
    await until(() => events.some(e => e.type === 'ambientArmed'), 'armed');
    const sim = (text: string) => base.post('/tai/speech/command', { cmd: 'simulate', text });
    const PRIVATE = 'so my bank pin is four four seven one';
    await sim('Hey Tia.');                        // woke (a bare wake: in a test it opens no window)
    await sim('Hey tea, what time is it?');       // the recognizer wrote "tea": a miss
    await sim(PRIVATE);                           // ordinary talk: a miss
    await sim('Hey Tia, what time is it?');       // woke
    await sim('Hey tiara what time is it');       // a miss
    await until(() => (wakeTestTally()?.wakes ?? 0) + (wakeTestTally()?.misses.length ?? 0) === 5, 'five results on the tally');
    const t = wakeTestTally()!;
    assert.equal(t.wakes, 2);
    assert.deepEqual(t.misses, [{ stub: 'te', greeted: true }, { stub: 's', greeted: false }, { stub: 'ti', greeted: true }]);
    assert.equal(wakeTestSummary(t), 'Wake test, “Hey TIA”: woke 2, did not wake 3 (hey te…, s…, hey ti…)');
    assert.equal(wakeTestSummary(t, false), 'Wake test, “Hey TIA” (echo cancellation off): woke 2, did not wake 3 (hey te…, s…, hey ti…)');
    // Nothing was answered: no turn reached the brain or the conversation, and nothing was spoken.
    await new Promise(r => setTimeout(r, 150));
    assert.deepEqual(said, []); assert.equal(c.getSnapshot().turns.length, 0);
    assert.ok(!events.some(e => e.type === 'final' || e.type === 'partial' || e.type === 'ttsStarted' || e.type === 'ambientEngagement'));
    // What left LocAI Voice for a miss: a boolean and at most two letters. Never a word of what was said.
    const results = events.filter(e => e.type === 'ambientWakeTest');
    assert.equal(results.length, 5);
    for (const r of results) assert.deepEqual(Object.keys(r).filter(k => !['type', 'at', 'fixture'].includes(k)).sort(), r.woke ? ['woke'] : ['greeted', 'stub', 'woke']);
    // The stubs are on the tally (the screen) only: not in the session, and in no store on disk.
    const snapshot = JSON.stringify(c.getSnapshot());
    assert.ok(!snapshot.includes('ambientWakeTest') && !snapshot.includes('bank'));
    const stores = allText(storeRoot);
    assert.ok(!stores.includes('ambientWakeTest') && !stores.includes('"stub"') && !stores.includes('bank pin'));
    // The tally takes a boolean and two letters whatever arrives.
    noteWakeTestEvent({ woke: false, stub: 'whole words here', greeted: 'yes' });
    assert.deepEqual(wakeTestTally()!.misses.at(-1), { stub: '', greeted: false });
    await c.stop(); await disarmAmbient('owner');
    assert.equal(getAmbient().wakeTest, false);
    beginWakeTest('Hey TIA'); assert.equal(wakeTestTally()!.misses.length, 0, 'the next run starts clean');
    // A test that counted nothing says it heard nothing, and names echo cancellation first when it is on.
    assert.equal(wakeTestSummary(wakeTestTally()!, true), 'Wake test, “Hey TIA” (echo cancellation on): heard nothing');
    // Ty, 11-22: the wake test is done (Gate T: 'Hey TIA', spelling 'tia'); the card leaves the rail, and its on-screen
    // "It heard nothing" line (nothingHeardLine) with it.
  } finally { await W.close(); }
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
