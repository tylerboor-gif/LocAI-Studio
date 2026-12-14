// v6.8.6.1 Gate B/C — the scribe session end to end, through the real launcher, the fixture LocAI Voice twin, the
// production appleSpeechAdapter + TaiSessionController and the production scribeSession / taiLibrary / minutesDelivery.
// "TAI, take minutes for the design review" → TAI confirms (host line, no brain) → the live capture is handed over (one
// capture at a time) → segments land in TAI's storage → no turn reaches a brain while scribing (spoken or typed) →
// "TAI, that's a wrap" → minutes (fixture brains) → saved to the Meetings project → TAI listens again and says the recap.
// Also: the Start pill with no session (standalone transport), typed cancel needs "yes, discard", transcript hygiene.
// Fixture brains: not a model. $0, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createAppleSpeechAdapter, launcherSpeechBridge, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { withScribe, configureScribe, resetScribeForTests, scribeState, scribeSegments, startScribe, stopScribe } from '../../src/utils/tai/scribe/scribeSession';
import { scribeStartRequest, scribeTypedControl, notesSendRequest, defaultMeetingTitle } from '../../src/utils/tai/scribe/scribeIntent';
import { deliverMinutes, resetMinutesDeliveryForTests, minutesRecords } from '../../src/utils/tai/scribe/minutesDelivery';
import { loadTranscript } from '../../src/utils/tai/library/taiLibrary';
import { resetMinutesPrefsForTests, saveMinutesPrefs } from '../../src/utils/tai/scribe/scribePrefs';
import { ensureProjectsLoaded, getProjects, __resetProjectsForTests } from '../../src/utils/projectStore';
import { resetMicPrefsForTests } from '../../src/utils/tai/micPrefs';
import type { MinutesBrains } from '../../src/utils/tai/scribe/minutesPipeline';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

// Owner Mac 2026-10-30: Apple's recognizer wrote TAI as "Thai"/"Todd", with other sentences in the same turn; TAI answered
// conversationally instead of taking minutes. Ordinary talk about minutes or Thai food still never starts scribing.
proves({ claim: ['v6861.scribe_session'], id: 'v6861.b.start_phrase_as_recognized', evidence: 'production-behavior', sourceRef: 'scribe/scribeIntent.ts (owner transcript tai-mvvj466e)' }, () => {
  for (const t of ['Thai take minutes.  All right,', "But it sounds like you're holding the mic forward tie caller, maybe just hanging out with someone on tie time.  What's the line?  All right, Todd, take minutes.", 'Okay tie, start taking minutes please'])
    assert.deepEqual(scribeStartRequest(t), { title: null }, t);
  for (const t of ['Thai food is great.', 'Do you take minutes?', 'I need to take minutes for the design review.', 'Should I take minutes?', 'Todd took minutes last week.']) assert.equal(scribeStartRequest(t), null, t);
  assert.equal(scribeTypedControl('Thai, stop taking minutes.'), 'stop');
});
proves({ claim: ['v6861.scribe_session'], id: 'v6861.b.start_phrases_and_titles', evidence: 'production-behavior', sourceRef: 'scribe/scribeIntent.ts' }, () => {
  for (const t of ['TAI, take minutes', 'take minutes.', 'Start taking minutes please', 'TAI, take notes for this meeting', 'Hey TAI, can you take minutes?']) assert.deepEqual(scribeStartRequest(t), { title: null }, t);
  assert.deepEqual(scribeStartRequest('TAI, take minutes for the design review'), { title: 'Design review' });
  assert.deepEqual(scribeStartRequest('take minutes of our budget sync'), { title: 'Budget sync' });
  for (const t of ['How do I take minutes?', 'minutes from yesterday were great', 'take five minutes', 'Thai food is great']) assert.equal(scribeStartRequest(t), null, t);
  assert.equal(scribeTypedControl("TAI, that's a wrap."), 'stop'); assert.equal(scribeTypedControl('cancel minutes'), 'cancel'); assert.equal(scribeTypedControl('Yes, discard.'), 'confirm'); assert.equal(scribeTypedControl('are you still taking minutes?'), 'status');
  assert.equal(scribeTypedControl('That was a wrap of the old plan'), null);
  assert.equal(notesSendRequest('send the minutes to Notes'), true); assert.equal(notesSendRequest('TAI, save the meeting minutes to Apple Notes please'), true); assert.equal(notesSendRequest('notes about minutes'), false);
  // v6.8.8.8 s7 Gate S (rule 19): the title says its day the one way she says a date (dateWords.ts); a fixed now, never today.
  assert.equal(defaultMeetingTitle(Date.parse('2026-10-28T14:00:00'), Date.parse('2026-12-12T09:00:00')), 'Meeting · Wednesday, October 28 at 2:00 PM');
});

const realFetch = globalThis.fetch;
async function launcher(env: Record<string, string>) {
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k] });
  const server = createServer(async (req, res) => { const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); }; if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
  setNativeTransportForTests(localFetch);
  return { services, localFetch, close: async () => { setNativeTransportForTests(null); await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
const until = async (f: () => boolean, label: string, ms = 10000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label} (phase ${scribeState().phase}${scribeState().error ? `: ${scribeState().error}` : ''})`); await new Promise(r => setTimeout(r, 10)); } };
function spyBridge(localFetch: typeof fetch, commands: Array<Record<string, unknown>>): SpeechBridge {
  return launcherSpeechBridge((async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).endsWith('/speech/command') && init?.body) commands.push(JSON.parse(String(init.body))); return localFetch(input, init); }) as typeof fetch);
}
const env = () => ({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TAI_NATIVE_FIXTURE: '1' });
let brainCalls: string[] = [];
const brain: TaiResponder = { source: 'qwen-local', label: 'fixture brain', async respond(t, c) { brainCalls.push(t); const r = `brain says ${t}`; c.onText?.(r); return r; } };
/* Fixture minutes brains (not a model): Apple notes each chunk, Qwen drafts minutes that include a trap owner. */
const fixtureBrains: MinutesBrains = {
  apple: async (prompt) => ({ keyPoints: prompt.includes('draft') ? 'Dana will send the draft.' : 'Opening remarks.', decisions: prompt.includes('ship on Monday') ? 'Ship on Monday' : 'none', actionItems: prompt.includes('draft') ? 'Send the draft' : 'none', openQuestions: 'none' }),
  qwen: async () => JSON.stringify({ summary: 'The team held a design review. Dana took the draft. They agreed to ship on Monday.', decisions: ['Ship on Monday'],
    actionItems: [{ what: 'Send the draft', who: 'Dana', when: 'by Friday', at: '#2' }, { what: 'Book the venue', who: 'Priya', when: 'next week', at: '#3' }], openQuestions: [] }),
};
function resetAll() { resetScribeForTests(); resetMinutesDeliveryForTests(); __resetProjectsForTests(); resetMinutesPrefsForTests(); resetMicPrefsForTests(); brainCalls = []; }

let L = await launcher(env());
try {
  await provesAsync({ claim: ['v6861.scribe_session', 'v6861.minutes_delivery'], id: 'v6861.b.voice_session_take_minutes_to_wrap', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withScribe → startScribe → appleSpeechAdapter scribe transport (stop live, scribeStart) → fixture twin → noteScribeEvent → taiLibrary → minutes pipeline → deliverMinutes → recap host line' }, async () => {
    resetAll();
    saveMinutesPrefs({ polishWithAppleCloud: false });
    configureScribe({ brains: () => fixtureBrains, cloudAvailable: () => false, onMinutes: async (m) => { await deliverMinutes(m, { sessionId: 'voice-1' }); } });
    const commands: Array<Record<string, unknown>> = [], helperEvents: Array<Record<string, unknown>> = [];
    const bridge = spyBridge(L.localFetch, commands);
    const tapped: SpeechBridge = { ...bridge, events: (on, signal) => bridge.events(e => { helperEvents.push(e); on(e); }, signal) };
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: tapped, responder: withScribe(brain), speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local'); await until(() => c.getSnapshot().captureActive, 'capturing');
    const simulate = (text: string) => launcherSpeechBridge(L.localFetch).post('/tai/speech/command', { cmd: 'simulate', text });
    await simulate('TAI, take minutes for the design review');
    await until(() => scribeState().phase === 'scribing', 'scribing');
    assert.equal(scribeState().title, 'Design review'); assert.equal(scribeState().via, 'voice-session');
    const said = c.getSnapshot().turns.filter(t => t.role === 'assistant').map(t => (t as { generatedText?: string }).generatedText);
    // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
    assert.ok(said.includes('Taking minutes. Say “TIA, that’s a wrap” when you’re done.'), 'TIA confirms in one spoken line');
    assert.deepEqual(brainCalls, [], 'starting is a host action, not a model turn');
    const order = commands.map(x => x.cmd).filter(x => x === 'stop' || x === 'scribeStart' || x === 'speak');
    assert.ok(order.indexOf('stop') >= 0 && order.indexOf('stop') < order.indexOf('scribeStart'), 'the live capture stops before scribe mode starts (one capture)');
    assert.ok(order.lastIndexOf('speak', order.indexOf('scribeStart')) < order.indexOf('scribeStart'), 'the confirmation is spoken before scribing starts, so it is not transcribed');
    assert.equal(c.getSnapshot().state === 'error', false);
    for (const t of ['Opening remarks from the chair.', 'Dana will send the draft by Friday.', 'Priya mentioned the venue might be booked next week.', 'TAI, what do you think?', 'We agreed to ship on Monday.']) await simulate(t);
    await until(() => scribeState().segments === 5, 'five segments');
    await launcherSpeechBridge(L.localFetch).post('/tai/speech/command', { cmd: 'simulate', text: 'TAI, are you still taking minutes?' });
    assert.deepEqual(brainCalls, [], 'nothing heard while scribing reaches a brain, even when addressed to TAI');
    assert.equal(c.getSnapshot().turns.filter(t => t.role === 'user').length, 1, 'no user turns while scribing');
    // A typed turn while scribing is answered by the host, never a brain.
    await c.say('Can you summarize the last ten minutes?');
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && /only listening/.test(String((t as { generatedText?: string }).generatedText))), 'typed hold reply');
    assert.deepEqual(brainCalls, []);
    const stored = await loadTranscript(scribeState().meetingId!);
    assert.equal(stored?.segments.length, 5, 'segments are stored in TAI’s storage as they arrive');
    await simulate("TAI, that's a wrap.");
    await until(() => scribeState().phase === 'done', 'minutes written', 15000);
    const m = scribeState().minutes!;
    assert.equal(scribeState().minutesValid, true);
    assert.deepEqual(m.actionItems.map(a => [a.what, a.who, a.when]), [['Send the draft', 'Dana', 'by Friday'], ['Book the venue', 'Unassigned', null]],
      'Priya was only mentioned (not assigned) → Unassigned; “next week” was not a stated deadline → no date');
    assert.deepEqual(m.decisions, ['Ship on Monday']);
    await until(() => c.getSnapshot().captureActive, 'TAI listens again after scribing');
    await until(() => minutesRecords().length === 1, 'delivered');
    await ensureProjectsLoaded();
    const proj = getProjects().find(p => p.name === 'Meetings');
    assert.ok(proj && proj.files.some(f => f.name.startsWith('Minutes – Design review')), 'saved to the Meetings project');
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && /^Done\./.test(String((t as { generatedText?: string }).generatedText))), 'recap spoken');
    const recap = c.getSnapshot().turns.filter(t => t.role === 'assistant').map(t => String((t as { generatedText?: string }).generatedText)).find(t => t.startsWith('Done.'));
    assert.equal(recap, 'Done. 1 decision and 2 action items; the minutes are in Meetings.');
    assert.ok(helperEvents.some(e => e.type === 'scribeStatus'), 'status phrase reached LocAI Voice’s engine');
    await c.stop();
  });

  await provesAsync({ claim: ['v6861.scribe_session'], id: 'v6861.b.start_pill_without_session', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'startScribe with no voice session → standalone transport (launch, events, scribeStart) → stopScribe' }, async () => {
    resetAll();
    configureScribe({ brains: () => ({}), cloudAvailable: () => false, bridge: () => launcherSpeechBridge(L.localFetch), onMinutes: async () => undefined });
    assert.equal(await startScribe({ origin: 'tap' }), true);
    await until(() => scribeState().phase === 'scribing', 'scribing standalone');
    assert.equal(scribeState().via, 'standalone'); assert.match(scribeState().title ?? '', /^Meeting · /);
    await launcherSpeechBridge(L.localFetch).post('/tai/speech/command', { cmd: 'simulate', text: 'Quick sync about the release.' });
    await until(() => scribeSegments().length === 1, 'segment');
    await stopScribe();
    await until(() => scribeState().phase === 'done', 'done');
    const m = scribeState().minutes!;
    assert.equal(m.provenance.final, 'rolling-notes', 'no brains → assembled honestly, and says so');
    assert.ok(m.provenance.cloudPolish === 'unavailable');
  });
} finally { await L.close(); }

L = await launcher(env());
try {
  await provesAsync({ claim: ['v6861.scribe_session'], id: 'v6861.b.typed_cancel_needs_confirmation', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withScribe typed cancel → "yes, discard" within 8 s → scribeCancel → transcript discarded' }, async () => {
    resetAll();
    configureScribe({ brains: () => fixtureBrains, cloudAvailable: () => false, onMinutes: async () => { throw new Error('a cancelled meeting must not produce minutes'); } });
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: launcherSpeechBridge(L.localFetch), responder: withScribe(brain), speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local'); await until(() => c.getSnapshot().captureActive, 'capturing');
    await c.say('take minutes');
    await until(() => scribeState().phase === 'scribing', 'scribing');
    await launcherSpeechBridge(L.localFetch).post('/tai/speech/command', { cmd: 'simulate', text: 'Something private.' });
    await until(() => scribeState().segments === 1, 'one segment');
    const id = scribeState().meetingId!;
    await c.say('cancel minutes');
    await new Promise(r => setTimeout(r, 100));
    assert.equal(scribeState().phase, 'scribing', 'cancel alone discards nothing');
    await c.say('yes, discard');
    await until(() => scribeState().phase === 'cancelled', 'cancelled');
    assert.equal(await loadTranscript(id), null, 'the transcript is discarded');
    assert.deepEqual(brainCalls, []);
    await until(() => c.getSnapshot().captureActive, 'listening again');
    await c.stop();
  });
} finally { await L.close(); }

provesStatic({ claim: ['v6861.scribe_session'], id: 'v6861.b.no_transcript_in_logs_or_telemetry', sourceRef: 'src/utils/tai/scribe/*, src/utils/tai/library/*', detail: 'B4: transcript text is never written to telemetry or logs (counts and timings only)' }, () => {
  for (const dir of ['src/utils/tai/scribe', 'src/utils/tai/library']) for (const f of readdirSync(dir)) {
    const src = readFileSync(`${dir}/${f}`, 'utf8');
    assert.doesNotMatch(src, /console\.(log|info|warn|error|debug)/, `${f} logs nothing`);
    assert.doesNotMatch(src, /from ['"][^'"]*telemetry/, `${f} does not import telemetry`);
  }
});

finishEvidenceSuite('v6861-scribe-session');
