// v6.8.8.10 session 3, Gate A3: the Live model choice, a resumption handle bound to its model, and his standing Realtime switches.
// Ty (12-20): the legacy per-session egress boxes move into standing Controls. Real here: modelConfig.ts (geminiLiveSessionOf,
// controlOffWhy, liveCardFor, the Gemini sections' controls, a section saved before model and thinkingLevel existed), geminiLiveAdapter.ts
// compatibleGeminiResumption, realtimePrefs.ts, capabilities/controls.ts (the masters' rows and setMaster) and sessionController.ts
// (egressBlocked told the adapter's egress); host.ts's rule is read as text (createTaiController is too heavy to stand up).
// Made-up profiles and prefs, in-memory storage, a stand-in launcher. No model, no network, no clock dependence. $0.
import '../support/setup';
import { isCloudVoice } from '../../src/utils/tai/host';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  MODEL_CARDS, geminiLiveSessionOf, controlOffWhy, liveCardFor, controlsFor, loadModelConfig, modelConfigValues, resetModelConfigForTests, saveModelSection,
  geminiActivityDetection, DEFAULT_VALUES, MODEL_CONFIG_SCHEMA, sectionProblems, type TaiControl, type GeminiVad,
} from '../../src/utils/tai/modelConfig';
import { compatibleGeminiResumption, type GeminiLiveResumption } from '../../src/utils/tai/geminiLiveAdapter';
import type { GeminiLiveProfile } from '../../src/utils/tai/geminiLiveProfiles';
import {
  loadRealtimePrefs, saveRealtimePrefs, realtimeVoicesBlockedReason, realtimeVoicesAllowed, realtimeToolsAllowed, cloudLookAllowed,
  REALTIME_PREFS_KEY, REALTIME_PREF_DEFAULTS, realtimePrefsRevision, subscribeRealtimePrefs,
} from '../../src/utils/tai/realtimePrefs';
import { saveCloudPrefs, loadCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { taiPrefSet } from '../../src/utils/tai/prefsStore';
import { CONTROL_MASTERS, masterOf, masterOn, setMaster, controlsRevision } from '../../src/utils/tai/capabilities/controls';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createFixtureAdapter } from '../../src/utils/tai/fixtureAdapter';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const L1 = 'gemini-live-1', L38 = 'gemini-3.8-live';
const card = (id: string) => MODEL_CARDS.find(c => c.id === id)!;
const vad = (o: Partial<GeminiVad> = {}): GeminiVad => ({ ...DEFAULT_VALUES.geminiFree, ...o });
const swIds = (m: string) => masterOf(m as never).switches.map(s => s.id);
setNativeTransportForTests((async () => Response.json({ ok: true, capabilities: [], log: [] })) as typeof fetch);
function reset() { localStorage.clear(); resetModelConfigForTests(); resetPaidChoiceForTests(); }

proves({ ...C, id: 'v68810.s3.a3.the_model_and_thinking_controls_and_what_a_session_is_set_up_with', sourceRef: 'modelConfig.ts geminiControls, geminiLiveSessionOf, controlOffWhy' }, () => {
  reset();
  for (const section of ['geminiFree', 'geminiPaid'] as const) {
    const controls = controlsFor(section);
    const model = controls.find(c => c.key === 'model')!, thinking = controls.find(c => c.key === 'thinkingLevel')!;
    assert.ok(model.kind === 'choice' && thinking.kind === 'choice');
    assert.deepEqual((model as any).options, [{ value: L38, label: '3.8 Live' }, { value: L1, label: 'Live 1' }]);
    assert.equal(model.defaultValue, L38); assert.equal(model.binding, 'session');
    assert.deepEqual((thinking as any).options.map((o: any) => o.value), ['minimal', 'low', 'medium', 'high']);
    assert.equal(thinking.defaultValue, 'minimal'); assert.equal(thinking.binding, 'session');
    assert.deepEqual((thinking as any).onlyWhen, { key: 'model', value: L1, why: 'Live 1 only: 3.8 Live has no thinking level.' });
    assert.equal((model as any).onlyWhen, undefined);
    assert.deepEqual(DEFAULT_VALUES[section].model, L38); assert.equal(DEFAULT_VALUES[section].thinkingLevel, 'minimal');
    assert.deepEqual(sectionProblems(section, { ...DEFAULT_VALUES[section] }), []);
    assert.ok(sectionProblems(section, { ...DEFAULT_VALUES[section], thinkingLevel: 'xhigh' }).length, 'xhigh is not a choice');
    assert.ok(sectionProblems(section, { ...DEFAULT_VALUES[section], model: 'gemini-9-live' }).length);
  }
  // the thinking control applies only while Live 1 is chosen
  const thinking = controlsFor('geminiFree').find(c => c.key === 'thinkingLevel') as TaiControl;
  assert.equal(controlOffWhy(thinking, { model: L38 }), 'Live 1 only: 3.8 Live has no thinking level.');
  assert.equal(controlOffWhy(thinking, { model: L1 }), null);
  for (const c of controlsFor('geminiFree').filter(c => c.key !== 'thinkingLevel')) assert.equal(controlOffWhy(c, { model: L38 }), null, c.key);
  assert.equal(controlOffWhy(controlsFor('apple')[0]!, {}), null);
  // what a session is set up with: the thinking level only where the model takes one
  assert.deepEqual(geminiLiveSessionOf(vad()), { model: L38, thinkingLevel: '' });
  assert.deepEqual(geminiLiveSessionOf(vad({ thinkingLevel: 'high' })), { model: L38, thinkingLevel: '' }, '3.8 Live sends no level whatever is stored');
  assert.deepEqual(geminiLiveSessionOf(vad({ model: L1 })), { model: L1, thinkingLevel: 'minimal' });
  assert.deepEqual(geminiLiveSessionOf(vad({ model: L1, thinkingLevel: 'medium' })), { model: L1, thinkingLevel: 'medium' });
  assert.deepEqual(geminiLiveSessionOf({ model: 'gemini-9-live' as never, thinkingLevel: 'low' }), { model: L38, thinkingLevel: '' }, 'an unknown model reads as 3.8 Live');
  assert.deepEqual(geminiLiveSessionOf({ model: L1, thinkingLevel: 'xhigh' as never }), { model: L1, thinkingLevel: '' }, 'a level Live 1 does not take is dropped');
  // the VAD controls are untouched by the model choice
  assert.deepEqual(geminiActivityDetection(vad({ model: L1, thinkingLevel: 'high', silenceMs: 600, startSensitivity: 'high' })), { startOfSpeechSensitivity: 'START_SENSITIVITY_HIGH', silenceDurationMs: 600 });
});

proves({ ...C, id: 'v68810.s3.a3.liveCardFor_3_8_is_the_same_card_and_live_1_reads_its_own_facts_tools_and_model', sourceRef: 'modelConfig.ts liveCardFor' }, () => {
  reset();
  const values = (free: Partial<GeminiVad>, paid: Partial<GeminiVad> = {}) => ({ geminiFree: vad(free), geminiPaid: vad(paid) });
  for (const id of ['gemini-live-free', 'gemini-live-paid']) assert.equal(liveCardFor(card(id), values({}, {})), card(id), `${id}: 3.8 returns the same object`);
  // v6.8.8.10 s3 (Gate B): Grok's card now rewrites its tools row (his Realtime tools switch); every other non-Gemini card is returned as it is
  // v6.8.8.13 s5 (B2), rule 19: GPT Live's card rewrites its tools row and its pictures fact by the same switches
  for (const other of MODEL_CARDS.filter(c => !c.id.startsWith('gemini-live') && c.id !== 'xai-realtime' && c.id !== 'openai-live')) assert.equal(liveCardFor(other, values({ model: L1 }, { model: L1 })), other, `${other.id} is never changed`);
  const free = liveCardFor(card('gemini-live-free'), values({ model: L1 })), paid = liveCardFor(card('gemini-live-paid'), values({}, { model: L1 }));
  assert.equal(free.model, L1); assert.equal(paid.model, L1);
  assert.equal(liveCardFor(card('gemini-live-paid'), values({ model: L1 })), card('gemini-live-paid'), 'each card reads its own profile\'s model');
  assert.equal(liveCardFor(card('gemini-live-free'), values({}, { model: L1 })), card('gemini-live-free'));
  assert.equal(free.title, card('gemini-live-free').title); assert.deepEqual(free.sections, ['geminiFree']);
  assert.ok(free.facts.every(f => f.label !== 'Thinking level'), 'the level is a control now, not a fact');
  assert.ok(free.facts.some(f => f.label === 'Context and longest reply' && f.value === '131,072 / 65,536 tokens'));
  // s4 (0.5), rule 19: the card reads his switches (look: the one picture policy; tools: Tools in cloud voice sessions); pass them in, as the UI does
  const lit = liveCardFor(card('gemini-live-free'), values({ model: L1 }), { tools: true, look: true });
  assert.ok(lit.facts.some(f => f.label === 'Images and video' && /camera snapshot/i.test(f.value)));
  assert.ok(free.facts.some(f => f.label === 'Images and video' && /Off until/.test(f.value)), 'with the picture policy off the card says so');
  assert.equal(free.tools.length, 1); assert.match(free.tools[0]!.value, /Tools in cloud voice sessions/);
  assert.notEqual(free.facts, card('gemini-live-free').facts);
  const gpt = (on: { tools: boolean; look: boolean }) => liveCardFor(card('openai-live'), values({}, {}), on);
  const shown = (c: ReturnType<typeof gpt>) => [c.facts.find(f => f.label === 'Images and video')!.value, c.tools.map(t => t.value)];
  assert.deepEqual(shown(gpt({ tools: true, look: true })), ['One camera snapshot when you ask', ['On: Tools in cloud voice sessions']]);
  assert.deepEqual(shown(gpt({ tools: false, look: false })), ['Off until What they may see › pictures and looks is on', ['Off until you turn on Tools in cloud voice sessions']]);
  assert.equal(gpt({ tools: true, look: true }).model, card('openai-live').model); assert.deepEqual(gpt({ tools: true, look: true }).sections, ['openaiLive']);
});

proves({ ...C, id: 'v68810.s3.a3.a_section_saved_before_the_model_choice_keeps_its_activity_settings_and_reads_as_3_8_live', sourceRef: 'modelConfig.ts withSectionDefaults, loadModelConfig' }, () => {
  reset();
  taiPrefSet('locai.tai.modelConfig.v1', JSON.stringify({ schema: MODEL_CONFIG_SCHEMA, savedAt: 1,
    values: { geminiFree: { startSensitivity: 'high', endSensitivity: 'default', silenceMs: 600, prefixPaddingMs: null }, geminiPaid: { startSensitivity: 'default', endSensitivity: 'low', silenceMs: null, prefixPaddingMs: 100 } } }));
  const { config, restored } = loadModelConfig();
  assert.deepEqual(restored, [], 'nothing is reported restored');
  assert.deepEqual(config.values.geminiFree, { model: L38, thinkingLevel: 'minimal', startSensitivity: 'high', endSensitivity: 'default', silenceMs: 600, prefixPaddingMs: null });
  assert.equal(config.values.geminiPaid.endSensitivity, 'low'); assert.equal(config.values.geminiPaid.prefixPaddingMs, 100); assert.equal(config.values.geminiPaid.model, L38);
  // a record that already has the keys is used as it is
  resetModelConfigForTests(); saveModelSection('geminiFree', vad({ model: L1, thinkingLevel: 'low', silenceMs: 800 }), 2);
  assert.deepEqual(geminiLiveSessionOf(modelConfigValues().geminiFree), { model: L1, thinkingLevel: 'low' }); assert.equal(modelConfigValues().geminiFree.silenceMs, 800);
  assert.equal(modelConfigValues().geminiPaid.model, L38, 'the other profile stays 3.8 Live');
  // a damaged section is still restored to defaults, never partly used
  resetModelConfigForTests(); taiPrefSet('locai.tai.modelConfig.v1', JSON.stringify({ schema: MODEL_CONFIG_SCHEMA, savedAt: 1, values: { geminiFree: { startSensitivity: 'loud', endSensitivity: 'default', silenceMs: 600, prefixPaddingMs: null } } }));
  const bad = loadModelConfig(); assert.deepEqual(bad.restored, ['geminiFree']); assert.deepEqual(bad.config.values.geminiFree, DEFAULT_VALUES.geminiFree);
});

proves({ ...C, id: 'v68810.s3.a3.a_resumption_handle_is_bound_to_its_model', sourceRef: 'geminiLiveAdapter.ts compatibleGeminiResumption' }, () => {
  const p = { id: 'gemini-live-free', revision: 3, tier: 'free', label: 'x' } as unknown as GeminiLiveProfile;
  const at = 1_000_000;
  const handle = (extra: Partial<GeminiLiveResumption> = {}): GeminiLiveResumption => ({ handle: 'h1', profileId: p.id, revision: 3, at, voiceId: null, ...extra });
  assert.equal(compatibleGeminiResumption(handle(), p, at + 1000, null), true, 'a handle with no model is 3.8 Live\'s, and the default session is 3.8 Live');
  assert.equal(compatibleGeminiResumption(handle(), p, at + 1000, null, L38), true);
  assert.equal(compatibleGeminiResumption(handle(), p, at + 1000, null, L1), false, 'a handle with no model is not Live 1\'s');
  assert.equal(compatibleGeminiResumption(handle({ model: L38 }), p, at + 1000, null, L1), false, 'a 3.8 handle is not replayed onto Live 1');
  assert.equal(compatibleGeminiResumption(handle({ model: L1 }), p, at + 1000, null, L38), false, 'nor Live 1\'s onto 3.8');
  assert.equal(compatibleGeminiResumption(handle({ model: L1 }), p, at + 1000, null, L1), true);
  assert.equal(compatibleGeminiResumption(handle({ model: L1 }), p, at + 1000, undefined, L1), true, 'no voice check asked');
  // the other bindings still hold
  assert.equal(compatibleGeminiResumption(handle({ model: L1, revision: 4 }), p, at + 1000, null, L1), false);
  assert.equal(compatibleGeminiResumption(handle({ model: L1, at: at + 5000 }), p, at, null, L1), false, 'not from the future');
  assert.equal(compatibleGeminiResumption(handle({ model: L1 }), p, at + 2 * 3600000 + 1, null, L1), false, 'expired');
  assert.equal(compatibleGeminiResumption(handle({ model: L1, voiceId: 'Puck' }), p, at + 1000, 'Kore', L1), false);
  assert.equal(compatibleGeminiResumption(null, p, at, null, L1), false);
});

proves({ ...C, id: 'v68810.s3.a3.realtime_prefs_default_off_damaged_reads_off_and_zero_egress_comes_first', sourceRef: 'realtimePrefs.ts' }, () => {
  reset();
  assert.deepEqual(loadRealtimePrefs(), { voices: false, tools: false }); assert.deepEqual({ ...REALTIME_PREF_DEFAULTS }, { voices: false, tools: false });
  assert.equal(realtimeVoicesAllowed(), false);
  for (const damaged of ['not json{', '[]', 'null', '7', '"voices"', '{"voices":"yes","tools":1}', '{"voices":true']) {
    taiPrefSet(REALTIME_PREFS_KEY, damaged);
    const p = loadRealtimePrefs(); if (damaged === '{"voices":true') assert.deepEqual(p, { voices: false, tools: false }, 'cut off: all off');
    assert.deepEqual(p, { voices: false, tools: false }, `damaged ${damaged} reads all off`);
  }
  taiPrefSet(REALTIME_PREFS_KEY, null);
  // saves merge, ignore unknown keys and non-booleans
  assert.deepEqual(saveRealtimePrefs({ voices: true }), { voices: true, tools: false });
  assert.deepEqual(saveRealtimePrefs({ tools: true, camera: true, bogus: true } as never), { voices: true, tools: true }, 'a camera field is ignored');
  assert.deepEqual(loadRealtimePrefs(), { voices: true, tools: true });
  // the standing switch decides first; tools need voices
  saveCloudPrefs({ zeroEgress: false });
  assert.equal(realtimeVoicesBlockedReason(), null); assert.equal(realtimeVoicesAllowed(), true); assert.equal(realtimeToolsAllowed(), true); assert.equal(cloudLookAllowed(), false, 'pictures and looks is off by default');
  saveRealtimePrefs({ voices: false });
  assert.match(realtimeVoicesBlockedReason()!, /Turn on Cloud voice sessions under Abilities › Overview › Spending money/);
  assert.equal(realtimeToolsAllowed(), false, 'tools need voices');
  // Zero-egress is named first, whatever the switch says, and overrides both
  saveRealtimePrefs({ voices: true });
  saveCloudPrefs({ zeroEgress: true });
  assert.match(realtimeVoicesBlockedReason()!, /Zero-egress is on/);
  assert.equal(realtimeVoicesAllowed(), false); assert.equal(realtimeToolsAllowed(), false); assert.equal(cloudLookAllowed(), false);
  saveRealtimePrefs({ voices: false }); assert.match(realtimeVoicesBlockedReason()!, /Zero-egress is on/, 'zero-egress first');
  saveCloudPrefs({ zeroEgress: false });
  // a change tells subscribers and moves the revision
  let n = 0; const off = subscribeRealtimePrefs(() => { n++; }); const r = realtimePrefsRevision();
  saveRealtimePrefs({ voices: true }); assert.equal(n, 1); assert.equal(realtimePrefsRevision(), r + 1); off(); saveRealtimePrefs({ voices: false }); assert.equal(n, 1);
});

await provesAsync({ ...C, id: 'v68810.s3.a3.controls_list_the_realtime_switches_under_their_masters_and_zero_egress_turns_voices_off_and_back', sourceRef: 'capabilities/controls.ts CONTROL_MASTERS, setMaster' }, async () => {
  reset();
  assert.ok(swIds('zero-egress').includes('realtime:voices')); assert.ok(swIds('spending').includes('realtime:voices'));
  assert.ok(swIds('zero-egress').includes('realtime:tools')); assert.ok(swIds('spending').includes('realtime:tools'));   // s4 (0.5): both rows under both masters
  assert.ok(!swIds('cloud-see').some(i => i.startsWith('realtime:')) && !swIds('camera').some(i => i.startsWith('realtime:')), 'What they may see and Camera and screen hold none');
  for (const id of ['files', 'outside', 'own', 'hands', 'microphone']) assert.ok(!swIds(id).some(s => s.startsWith('realtime:')), `${id} lists none`);
  assert.equal(CONTROL_MASTERS.filter(m => m.switches.some(s => s.id === 'realtime:voices')).length, 2);
  const sw = (m: string, id: string) => masterOf(m as never).switches.find(s => s.id === id)!;
  for (const [m, id, label] of [['zero-egress', 'realtime:voices', /^Cloud voice sessions$/], ['spending', 'realtime:tools', /^Tools in cloud voice sessions$/]] as const) {
    assert.equal(sw(m, id).byDefault, false, `${id} is off by default`); assert.equal(sw(m, id).on(), false); assert.match(sw(m, id).label, label);
  }
  // a switch writes the standing pref, and reads it back
  const rev = controlsRevision();
  await sw('spending', 'realtime:voices').set(true); assert.equal(loadRealtimePrefs().voices, true); assert.equal(sw('zero-egress', 'realtime:voices').on(), true);
  assert.notEqual(controlsRevision(), rev, 'the controls revision follows it');
  await sw('spending', 'realtime:tools').set(true);
  assert.deepEqual(loadRealtimePrefs(), { voices: true, tools: true });
  // Zero-egress on turns the voices off (and remembers), Zero-egress off restores them
  saveCloudPrefs({ zeroEgress: false });
  await setMaster('zero-egress', true);
  assert.equal(loadCloudPrefs().zeroEgress, true); assert.equal(masterOn('zero-egress'), true);
  assert.equal(loadRealtimePrefs().voices, false, 'Zero-egress turned the realtime voices off');
  assert.equal(realtimeVoicesBlockedReason()!.startsWith('Zero-egress is on'), true);
  await setMaster('zero-egress', false);
  assert.equal(loadCloudPrefs().zeroEgress, false); assert.equal(loadRealtimePrefs().voices, true, 'and off restores it');
  assert.equal(realtimeVoicesBlockedReason(), null);
  // when it was off beforehand it stays off
  await sw('spending', 'realtime:voices').set(false);
  await setMaster('zero-egress', true); await setMaster('zero-egress', false);
  assert.equal(loadRealtimePrefs().voices, false, 'what was off stays off');
  // the spending master turns it off and on with the rest of what costs money
  await sw('spending', 'realtime:voices').set(true);
  await setMaster('spending', false); assert.equal(loadRealtimePrefs().voices, false);
  await setMaster('spending', true); assert.equal(loadRealtimePrefs().voices, true, 'spending on restores what was on');
});

await provesAsync({ ...C, id: 'v68810.s3.a3.the_controller_asks_egressBlocked_with_the_adapters_egress_and_a_block_stops_the_start', sourceRef: 'sessionController.ts start (egressBlocked(d.egress))' }, async () => {
  reset();
  for (const egress of ['google-live', 'xai-realtime', 'openai-live', 'none'] as const) {
    const seen: string[] = [];
    const base = createFixtureAdapter();
    const adapter = { ...base, disclosure: { ...base.disclosure, egress } } as typeof base;
    const c = new TaiSessionController({ adapters: { fixture: () => adapter } as never, egressBlocked: (e: string) => { seen.push(e); return 'Blocked for the test.'; } } as never);
    let thrown = ''; try { await c.start('fixture' as never); } catch (e) { thrown = e instanceof Error ? e.message : String(e); }
    if (egress === 'none') { assert.deepEqual(seen, [], 'an adapter that sends nothing out is never asked'); assert.equal(thrown, ''); await c.stop(); }
    else { assert.deepEqual(seen, [egress], `${egress}: told the adapter's egress`); assert.equal(thrown, 'Blocked for the test.'); }
  }
});

proves({ ...C, evidence: 'source-static', id: 'v68810.s3.a3.the_hosts_rule_refuses_google_live_and_xai_realtime_while_the_switch_is_off_and_nothing_else', sourceRef: 'host.ts egressBlocked + realtimePrefs.realtimeVoicesBlockedReason' }, () => {
  const src = readFileSync('src/utils/tai/host.ts', 'utf8');
  const rule = /egressBlocked:\s*egress\s*=>\s*zeroEgressBlocksSession\(\)\s*\?\?\s*\(isCloudVoice\(egress\) \? realtimeVoicesBlockedReason\(\) : null\)/;
  assert.match(src, rule, 'the host asks Zero-egress first, then the standing switch for exactly the realtime cloud voices');
  // v6.8.8.13 s5 (B2), rule 19: the cloud voices are named once in host.ts; exactly these three
  assert.match(src, /const CLOUD_VOICES: readonly string\[\] = \['google-live', 'xai-realtime', 'openai-live'\];\nexport const isCloudVoice = \(egress: string\): boolean => CLOUD_VOICES\.includes\(egress\);/);
  assert.match(src, /import \{ realtimeVoicesBlockedReason(?:, realtimeLookAllowed)?(?:, cloudLookAllowed)? \} from '\.\/realtimePrefs'/);
  // the same rule, evaluated with the real functions
  reset(); saveCloudPrefs({ zeroEgress: false });
  const zero = () => loadCloudPrefs().zeroEgress ? 'zero' : null;
  const rule2 = (egress: string) => zero() ?? (isCloudVoice(egress) ? realtimeVoicesBlockedReason() : null);
  assert.deepEqual(['google-live', 'xai-realtime', 'openai-live', 'none', 'paid-gemini', 'paid-anthropic'].filter(isCloudVoice), ['google-live', 'xai-realtime', 'openai-live']);
  for (const e of ['google-live', 'xai-realtime', 'openai-live']) assert.ok(rule2(e), `${e} refused with the switch off`);
  assert.equal(rule2('paid-gemini'), null, 'a hybrid paid brain is not a realtime voice');
  saveRealtimePrefs({ voices: true });
  for (const e of ['google-live', 'xai-realtime', 'openai-live']) assert.equal(rule2(e), null, `${e} allowed with the switch on`);
  saveCloudPrefs({ zeroEgress: true }); assert.equal(rule2('google-live'), 'zero');
  saveCloudPrefs({ zeroEgress: false });
});

finishEvidenceSuite('v68810 s3 gate A controls');
