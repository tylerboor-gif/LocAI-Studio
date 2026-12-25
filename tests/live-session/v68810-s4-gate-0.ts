// v6.8.8.10 session 4, Gate 0: the realtime fixes of Ty's session 3 review. Real here: geminiLiveAdapter.ts under sessionController.ts (over a stand-in
// socket and audio), exactPricing.ts geminiLiveTerms, realtimePrefs.ts, capabilities/controls.ts (CONTROL_MASTERS, setMaster), brains/realtimeTools.ts
// realtimeToolList, modelConfig.ts liveCardFor. Stand-ins: the socket, the audio, `runTool` (it records what it was handed). Made-up words, keys and
// profiles; in-memory storage; no network, no model, no clock dependence. $0.
// Proves: (0.3) on Gemini Live 1 two spoken turns with no `finished` flag are two separate user.final turns (never one run-on), a tool call after speech
// is handed his words, turnComplete and stop() also end his turn, an empty transcription emits nothing; the disclosure carries Live 1's own rate date
// (2026-12-16) and what the model takes (tools and pictures on Live 1, neither on 3.8 Live); (0.5) the realtime switches default off, a stored camera field
// is ignored, one picture policy (her camera ability + pictures and looks + Zero-egress off) decides look_camera, and the two switch rows are named for
// what they allow and sit under Zero-egress and Spending money; (0.5) look_camera is declared iff tools && look && vision; Live 1's card follows the switches.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { personaFor } from '../../src/utils/tai/persona';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { geminiLiveSetup } from '../../src/utils/tai/geminiLiveProtocol';
import { readGeminiLiveProfiles, saveGeminiLiveFreeCredential } from '../../src/utils/tai/geminiLiveProfiles';
import { GEMINI_KEY_STORAGE } from '../../src/utils/gemini';
import { createGeminiLiveAdapter } from '../../src/utils/tai/geminiLiveAdapter';
import type { MinimalSocket, RealtimeAudioIO } from '../../src/utils/tai/xaiRealtimeAdapter';
import { TaiSessionController, type TaiPaidConsent } from '../../src/utils/tai/sessionController';
import type { RealtimeToolDeclaration } from '../../scripts/tai-native/realtime-tools.mjs';
import { REALTIME_TOOL_NAMES } from '../../scripts/tai-native/realtime-tools.mjs';
import { loadRealtimePrefs, saveRealtimePrefs, REALTIME_PREFS_KEY, REALTIME_PREF_DEFAULTS, cloudLookAllowed, realtimeConsentTools } from '../../src/utils/tai/realtimePrefs';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { taiPrefSet } from '../../src/utils/tai/prefsStore';
import { setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { setPaidMaySee } from '../../src/utils/tai/brains/paidSight';
import { CONTROL_MASTERS, masterOf, setMaster } from '../../src/utils/tai/capabilities/controls';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { realtimeToolList, type RealtimeToolSources } from '../../src/utils/tai/brains/realtimeTools';
import { liveCardFor, MODEL_CARDS, DEFAULT_VALUES } from '../../src/utils/tai/modelConfig';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

void proves;
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
globalThis.fetch = (async () => { throw new Error('Unmocked provider request forbidden'); }) as typeof fetch;
setNativeTransportForTests((async () => Response.json({ ok: true, capabilities: [], log: [] })) as typeof fetch);
localStorage.setItem(GEMINI_KEY_STORAGE, 'existing-paid-fixture-key'); saveGeminiLiveFreeCredential('dedicated-free-fixture-key', 'Dedicated Free');
const profile = readGeminiLiveProfiles().find(p => p.tier === 'free')!;
const L1 = 'gemini-live-1', L38 = 'gemini-3.8-live';
const decl = (name: string): RealtimeToolDeclaration => ({ name, description: `Stand-in ${name}.`, parameters: { type: 'object', properties: {} } });
const LOOK = decl('look_up');

class Socket implements MinimalSocket {
  readyState = 0; sent: any[] = []; closed = false;
  onopen: MinimalSocket['onopen'] = null; onmessage: MinimalSocket['onmessage'] = null; onclose: MinimalSocket['onclose'] = null; onerror: MinimalSocket['onerror'] = null;
  constructor(readonly url: string, readonly protocols?: string[]) {}
  send(text: string) { const m = JSON.parse(text); this.sent.push(m); if (m.setup) queueMicrotask(() => this.server({ setupComplete: {} })); }
  close() { this.closed = true; this.readyState = 3; }
  open() { this.readyState = 1; this.onopen?.({}); }
  server(data: unknown) { this.onmessage?.({ data: JSON.stringify(data) }); }
}
function audioFixture() {
  const io: RealtimeAudioIO = { async startCapture() { return 'granted'; }, stopCapture() {}, enqueue() {}, markComplete() {}, clear() { return 0; }, onPlayback() {}, dispose() {} };
  return io;
}
const until = async (f: () => boolean) => { for (let i = 0; i < 200 && !f(); i++) await new Promise(r => setTimeout(r, 5)); assert.ok(f(), 'bounded fixture condition'); };
const controllers: TaiSessionController[] = [];

type Ran = { name: string; text: string };
function adapterFor(model: string, o: { tools?: boolean; ran?: Ran[] } = {}) {
  const sockets: Socket[] = [];
  const factory = () => createGeminiLiveAdapter({ profile, hasCredential: () => true, readiness: async () => ({ available: true, state: 'ready' }) as never, audio: audioFixture(), model, thinkingLevel: model === L1 ? 'low' : '',
    ...(o.tools ? { toolList: () => [LOOK] } : {}),
    runTool: (async (call: { name: string }, opt: { text: string }) => { o.ran?.push({ name: call.name, text: opt.text }); return { ok: true, output: 'a result', outcome: 'ran', route: { realtimeTools: [{ name: call.name, ok: true, outcome: 'ran', ms: 1 }] } }; }) as never,
    mint: async (ctx, handle, tools) => ({ value: 'auth-tokens/short-only', expiresAt: Date.now() + 240000, newSessionExpiresAt: Date.now() + 60000,
      setup: geminiLiveSetup({ persona: personaFor(BRAIN_MANIFESTS['gemini-live'], ctx.behavior?.text).text, resumeHandle: handle, model, thinkingLevel: model === L1 ? 'low' : '', tools: [...(tools ?? [])] as never }) }),
    socket: url => { const s = new Socket(url); sockets.push(s); queueMicrotask(() => s.open()); return s; } });
  return { factory, sockets };
}
async function start(model: string, o: { tools?: boolean } = {}) {
  const ran: Ran[] = []; const a = adapterFor(model, { ...o, ran });
  const d = a.factory().disclosure as any;
  const c = new TaiSessionController({ adapters: { 'gemini-live-free': a.factory }, timers: { setInterval: () => 0, clearInterval: () => {} } }); controllers.push(c);
  const consent: TaiPaidConsent = { profileId: profile.id, profileRevision: profile.revision, tier: 'free', audioEgressConsent: true, acknowledgedPrivacy: d.privacy, pricingAsOf: d.rateAsOf, capMs: 120000, tools: o.tools ? ['look_up'] : [], allowUnknownExposure: true, budgetUsd: .25, budgetMode: 'advisory' };
  await c.start('gemini-live-free', { consent });
  return { c, ws: a.sockets[0]!, ran };
}
const said = (g: { c: TaiSessionController }) => g.c.getSnapshot().turns.filter(t => t.role === 'user' && (t as any).status === 'final').map(t => (t as any).text as string);
const hear = (ws: Socket, text: string) => ws.server({ serverContent: { inputTranscription: { text } } });   // no `finished`: Live 1 never sends it
const answer = (ws: Socket, text: string) => ws.server({ serverContent: { outputTranscription: { text } } });

/* ───────────── 0.3 his spoken turn ───────────── */
await provesAsync({ ...C, id: 'v68810.s4.0.live_1_two_spoken_turns_with_no_finished_flag_are_two_separate_user_finals', sourceRef: 'geminiLiveAdapter.ts flushInput (ensureResponse)' }, async () => {
  const g = await start(L1);
  hear(g.ws, 'what is '); hear(g.ws, 'the tide'); assert.deepEqual(said(g), [], 'still his turn: nothing final yet');
  answer(g.ws, 'One moment.'); await until(() => said(g).length === 1); assert.deepEqual(said(g), ['what is the tide']);
  g.ws.server({ serverContent: { turnComplete: true } });
  hear(g.ws, 'and the '); hear(g.ws, 'weather'); answer(g.ws, 'Sunny.');
  await until(() => said(g).length === 2); assert.deepEqual(said(g), ['what is the tide', 'and the weather'], 'two turns, not concatenated');
  assert.ok(!said(g).some(t => t.includes('tide') && t.includes('weather')), 'never one run-on turn');
  await g.c.stop();
});

await provesAsync({ ...C, id: 'v68810.s4.0.a_tool_call_after_speech_is_handed_his_words_without_a_finished_flag', sourceRef: 'geminiLiveAdapter.ts flushInput (toolCall) → runTool text' }, async () => {
  const g = await start(L1, { tools: true });
  hear(g.ws, 'when is '); hear(g.ws, 'high tide');
  g.ws.server({ toolCall: { functionCalls: [{ id: 'c-1', name: 'look_up', args: { query: 'tide' } }] } });
  await until(() => g.ran.length === 1);
  assert.deepEqual(g.ran, [{ name: 'look_up', text: 'when is high tide' }], 'runTool text is what he said');
  assert.deepEqual(said(g), ['when is high tide']);
  await g.c.stop();
});

await provesAsync({ ...C, id: 'v68810.s4.0.turnComplete_and_stop_also_end_his_turn_and_an_empty_one_emits_nothing', sourceRef: 'geminiLiveAdapter.ts flushInput (turnComplete, stop)' }, async () => {
  const a = await start(L1);
  hear(a.ws, 'good '); hear(a.ws, 'morning'); assert.deepEqual(said(a), []);
  a.ws.server({ serverContent: { turnComplete: true } }); await until(() => said(a).length === 1); assert.deepEqual(said(a), ['good morning'], 'turnComplete ends his turn');
  await a.c.stop();
  // stop(): the adapter's own flush, driven directly with a sink whose signal is still live (the controller aborts its signal before it calls stop)
  const x = adapterFor(L1), ad = x.factory(), events: any[] = [], ac = new AbortController();
  const d = ad.disclosure as any;
  await ad.connect({ sink: { emit: (e: any) => events.push(e) }, voiceId: null, signal: ac.signal, sessionId: 'direct-1',
    consent: { profileId: profile.id, profileRevision: profile.revision, tier: 'free', audioEgressConsent: true, acknowledgedPrivacy: d.privacy, pricingAsOf: d.rateAsOf, capMs: 120000, tools: [], allowUnknownExposure: true, budgetUsd: .25, budgetMode: 'advisory' } as TaiPaidConsent } as never);
  await until(() => x.sockets.length === 1 && x.sockets[0]!.readyState === 1 && x.sockets[0]!.sent.length > 0); await new Promise(r => setTimeout(r, 60));
  hear(x.sockets[0]!, 'goodbye now'); await until(() => events.some(e => e.type === 'user.partial')); assert.ok(!events.some(e => e.type === 'user.final'), 'nothing final before Stop');
  await ad.stop('test stop');
  assert.deepEqual(events.filter(e => e.type === 'user.final').map(e => [e.text, e.source]), [['goodbye now', 'gemini-transcribed']], 'stop() keeps what he said before it as his turn, once');
  const e = await start(L1);
  hear(e.ws, ''); hear(e.ws, '   '); answer(e.ws, 'Hello.'); e.ws.server({ serverContent: { turnComplete: true } });
  await new Promise(r => setTimeout(r, 40)); assert.deepEqual(said(e), [], 'an empty transcription emits no user.final'); await e.c.stop(); assert.deepEqual(said(e), []);
});

proves({ ...C, id: 'v68810.s4.0.the_disclosure_carries_the_models_own_rate_date_and_what_the_model_takes', sourceRef: 'exactPricing.ts geminiLiveTerms(tier, model); geminiLiveAdapter.ts disclosure takes' }, () => {
  const d1 = adapterFor(L1).factory().disclosure as any, d38 = adapterFor(L38).factory().disclosure as any;
  assert.equal(d1.rateAsOf, '2026-12-16'); assert.equal(d38.rateAsOf, '2026-10-14');
  assert.notEqual(d1.rateSource, d38.rateSource, 'each model names its own source');
  assert.deepEqual(d1.takes, { tools: true, pictures: true }); assert.deepEqual(d38.takes, { tools: false, pictures: false });
});

/* ───────────── 0.5 the standing switches and the one picture policy ───────────── */
const clean = () => { localStorage.clear(); saveCloudPrefs({ zeroEgress: false }); };
proves({ ...C, id: 'v68810.s4.0.realtime_prefs_default_off_ignore_a_stored_camera_and_look_follows_one_policy', sourceRef: 'realtimePrefs.ts loadRealtimePrefs, cloudLookAllowed, realtimeConsentTools' }, () => {
  clean();
  assert.deepEqual(loadRealtimePrefs(), { voices: false, tools: false }); assert.deepEqual({ ...REALTIME_PREF_DEFAULTS }, { voices: false, tools: false });
  taiPrefSet(REALTIME_PREFS_KEY, '{"voices":true,"tools":true,"camera":true}');
  const p = loadRealtimePrefs(); assert.deepEqual(p, { voices: true, tools: true }); assert.ok(!('camera' in p), 'a stored camera field is ignored');
  // cloudLookAllowed: her camera ability (sense.look) AND pictures and looks AND Zero-egress off
  assert.equal(cloudLookAllowed(), false, 'pictures and looks is off by default');
  setPaidMaySee('look', true); assert.equal(cloudLookAllowed(), true);
  setCapabilitySwitch('sense.look', false); assert.equal(cloudLookAllowed(), false, 'her camera ability off');
  setCapabilitySwitch('sense.look', true); assert.equal(cloudLookAllowed(), true);
  setPaidMaySee('look', false); assert.equal(cloudLookAllowed(), false, 'pictures and looks off');
  setPaidMaySee('look', true); saveCloudPrefs({ zeroEgress: true }); assert.equal(cloudLookAllowed(), false, 'Zero-egress on');
  saveCloudPrefs({ zeroEgress: false });
  // consent tools
  const rest = REALTIME_TOOL_NAMES.filter(n => n !== 'look_camera' && n !== 'web_errand' && n !== 'locai_code');   // v6.8.8.13 s5, rule 19: locai_code follows its own two switches   // s4 (B4), rule 19: web_errand follows his Browser computer use switch
  assert.ok(!realtimeConsentTools({ vision: false }).includes('look_camera'), 'vision false: never look_camera'); assert.deepEqual(realtimeConsentTools({ vision: false }), rest);
  assert.ok(realtimeConsentTools({ vision: true }).includes('look_camera'), 'vision true with the picture policy on');
  setPaidMaySee('look', false); assert.ok(!realtimeConsentTools({ vision: true }).includes('look_camera'), 'vision true but the picture policy off'); assert.deepEqual(realtimeConsentTools({ vision: true }), rest);
  setPaidMaySee('look', true); saveRealtimePrefs({ tools: false }); assert.deepEqual(realtimeConsentTools({ vision: true }), [], 'tools off: nothing');
  clean();
});

await provesAsync({ ...C, id: 'v68810.s4.0.controls_name_the_two_realtime_rows_for_what_they_allow_under_zero_egress_and_spending_and_zero_egress_turns_them_off_and_back', sourceRef: 'capabilities/controls.ts CONTROL_MASTERS, setMaster' }, async () => {
  clean();
  const rows = (m: string) => masterOf(m as never).switches.filter(s => s.id.startsWith('realtime:')).map(s => [s.id, s.label]);
  for (const m of ['zero-egress', 'spending']) assert.deepEqual(rows(m), [['realtime:voices', 'Cloud voice sessions'], ['realtime:tools', 'Tools in cloud voice sessions']], m);
  for (const m of CONTROL_MASTERS.filter(m => !['zero-egress', 'spending'].includes(m.id))) assert.deepEqual(rows(m.id), [], `${m.id} holds no realtime row`);
  for (const m of CONTROL_MASTERS) for (const s of m.switches) assert.ok(!/gemini|grok|xai|google/i.test(s.label) || !s.id.startsWith('realtime:'), `${s.id}: no model in the label`);
  for (const s of CONTROL_MASTERS.flatMap(m => m.switches).filter(s => s.id.startsWith('realtime:'))) assert.ok(!/Gemini|Grok|xAI/i.test(s.label), s.label);
  const seeIds = masterOf('cloud-see' as never).switches.map(s => s.id); assert.ok(seeIds.length > 0 && seeIds.every(i => i.startsWith('see:')), 'What they may see holds only see:* rows');
  assert.ok(!masterOf('camera' as never).switches.some(s => s.id === 'realtime:camera'), 'no camera row');
  // Zero-egress on turns both realtime rows off (and remembers); off restores them
  saveRealtimePrefs({ voices: true, tools: true });
  await setMaster('zero-egress', true); assert.deepEqual(loadRealtimePrefs(), { voices: false, tools: false }, 'both rows off');
  await setMaster('zero-egress', false); assert.deepEqual(loadRealtimePrefs(), { voices: true, tools: true }, 'off restores them');
  clean();
});

/* ───────────── look_camera's declaration and the card ───────────── */
proves({ ...C, id: 'v68810.s4.0.look_camera_is_declared_iff_tools_and_look_and_vision', sourceRef: 'brains/realtimeTools.ts realtimeToolList' }, () => {
  const src = (o: Partial<RealtimeToolSources> = {}): RealtimeToolSources => ({ tools: true, look: true, vision: true, maySee: () => false, desktopKinds: [], ...o });
  const has = (s: RealtimeToolSources) => realtimeToolList(s).some(t => t.name === 'look_camera');
  for (const tools of [true, false]) for (const look of [true, false]) for (const vision of [true, false]) assert.equal(has(src({ tools, look, vision })), tools && look && vision, JSON.stringify({ tools, look, vision }));
});

proves({ ...C, id: 'v68810.s4.0.live_1_card_images_line_follows_the_picture_policy', sourceRef: 'modelConfig.ts liveCardFor' }, () => {
  const values = { geminiFree: { ...DEFAULT_VALUES.geminiFree, model: L1 }, geminiPaid: { ...DEFAULT_VALUES.geminiPaid, model: L1 } };
  const live1 = MODEL_CARDS.find(c => c.id === 'gemini-live-free')!;
  const img = (on: { tools: boolean; look: boolean }) => liveCardFor(live1, values, on).facts.find(f => f.label === 'Images and video')!.value;
  assert.equal(img({ tools: true, look: true }), 'One camera snapshot when you ask');
  assert.equal(img({ tools: false, look: true }), 'One camera snapshot when you ask');
  assert.equal(img({ tools: true, look: false }), 'Off until What they may see › pictures and looks is on');
  assert.match(liveCardFor(live1, values, { tools: true, look: false }).tools[0]!.value, /^On: Tools in cloud voice sessions/);
  assert.match(liveCardFor(live1, values, { tools: false, look: false }).tools[0]!.value, /^Off until you turn on Tools in cloud voice sessions/);
});

for (const c of controllers) await c.stop().catch(() => {});
finishEvidenceSuite('v6.8.8.10 s4 Gate 0: Live 1 spoken turns, the disclosure, the realtime switches and the one picture policy');
