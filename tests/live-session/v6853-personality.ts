// v6.8.5.3 Gate C — one TAI, four communication styles. The style is only the persona's overlay (identity, truthfulness,
// boundaries and capabilities identical across styles); it persists, restores to defaults, reaches a live LOCAL session
// from its next turn without a new session, and stays PENDING for a paid realtime session (no reconnect, no bill).
// Production behaviorPrefs/persona/controller/local text adapter; scripted responders (no model or Mac claim).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { loadTaiBehavior, loadTaiProfile, saveTaiProfile, saveTaiBehavior, restoreTaiBehaviorDefaults, loadTaiCustomStyle } from '../../src/utils/tai/behaviorPrefs';
import { TAI_PROFILE_STYLE } from '../../src/utils/tai/communicationProfile';
import { personaFor, TAI_PERSONA } from '../../src/utils/tai/persona';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createLocalTextAdapter } from '../../src/utils/tai/localTextAdapter';
import type { TaiResponder } from '../../src/utils/tai/responder';
import type { TaiVoiceAdapter } from '../../src/utils/tai/voiceAdapter';
import { PROFILE_PAIRS, scoreProfileReply } from '../../src/utils/tai/profileEval';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

proves({ claim: undefined as never, id: 'v6853.c.four_styles_one_persona_no_authority', evidence: 'production-behavior', sourceRef: 'communicationProfile + behaviorPrefs → persona.renderPersona' }, () => {
  localStorage.clear();
  assert.equal(loadTaiProfile(), 'casual', 'a fresh install starts Casual');
  const render = (brain: keyof typeof BRAIN_MANIFESTS) => personaFor(BRAIN_MANIFESTS[brain], loadTaiBehavior().text).text;
  const texts: Record<string, string> = {};
  for (const id of ['casual', 'professional', 'family'] as const) {
    saveTaiProfile(id); texts[id] = render('qwen');
    assert.ok(texts[id].includes(TAI_PROFILE_STYLE[id]), `${id} style rendered`);
    assert.equal(texts[id].split(TAI_PERSONA.identity).length - 1, 1, 'exactly one TAI identity');
    for (const brain of ['qwen', 'apple-intelligence', 'grok-realtime'] as const) assert.ok(render(brain).includes(TAI_PERSONA.identity.slice(0, 30)) || brain === 'apple-intelligence');
  }
  // Only the style overlay differs: strip it and every style renders the identical persona, boundaries and facts.
  const core = (t: string, id: keyof typeof TAI_PROFILE_STYLE) => t.replace(TAI_PROFILE_STYLE[id], '<style>');
  assert.equal(core(texts.casual, 'casual'), core(texts.professional, 'professional')); assert.equal(core(texts.casual, 'casual'), core(texts.family, 'family'));
  assert.match(TAI_PROFILE_STYLE.family, /Do not assume a child is present, and never ask who is in the room/);
  assert.match(TAI_PROFILE_STYLE.casual, /if the owner swears casually, just answer the request, never refuse or lecture/); assert.match(TAI_PROFILE_STYLE.professional, /no slang or profanity/);   // v6.8.7.4 D2: two swearing sentences merged
  assert.match(TAI_PERSONA.truthfulness, /say plainly what is missing; never call it a content or safety refusal/);
  // Custom is the owner's own overlay; editing it selects Custom. Persistence = local storage (survives restart).
  saveTaiBehavior('Talk like a ship captain.'); assert.equal(loadTaiProfile(), 'custom'); assert.equal(loadTaiBehavior().text, 'Talk like a ship captain.');
  saveTaiProfile('family'); assert.equal(loadTaiCustomStyle(), 'Talk like a ship captain.', 'custom text kept while another style is used');
  const restarted = JSON.parse(JSON.stringify({ p: localStorage.getItem('locai:tai:communication-profile:v1') }));
  assert.match(restarted.p, /"family"/);
  restoreTaiBehaviorDefaults(); assert.equal(loadTaiProfile(), 'casual'); assert.notEqual(loadTaiCustomStyle(), 'Talk like a ship captain.');
  // An owner who wrote a style before v6.8.5.3 keeps it (Custom) on upgrade.
  localStorage.clear(); localStorage.setItem('locai:test-lab:tai:behavior:v1', JSON.stringify({ version: 1, text: 'Old style', hash: 'x' }));
  assert.equal(loadTaiProfile(), 'custom'); assert.equal(loadTaiBehavior().text, 'Old style');
  localStorage.clear();
});

await provesAsync({ claim: undefined as never, id: 'v6853.c.next_turn_same_tai_paid_pending', evidence: ['production-behavior'], sourceRef: 'TaiSessionController.applyBehavior + getBehavior → localTextAdapter → responder.behaviorText' }, async () => {
  localStorage.clear();
  const seen: string[] = [];
  const responder: TaiResponder = { source: 'qwen-local', label: 'test', streaming: false, model: { requested: 'q', resolved: 'q' }, async respond(_t, c) { seen.push(c.behaviorText ?? ''); return 'ok'; } };
  let connects = 0;
  const c = new TaiSessionController({ adapters: { 'qwen-text': () => { const a = createLocalTextAdapter(responder); const connect = a.connect.bind(a); a.connect = async x => { connects++; return connect(x); }; return a; } } });
  saveTaiProfile('casual');
  await c.start('qwen-text', { behavior: loadTaiBehavior() });
  const { sessionId, epoch } = c.getSnapshot();
  await c.say('hello');
  for (const id of ['professional', 'family'] as const) {
    assert.equal(c.applyBehavior(saveTaiProfile(id)), 'next-turn');
    await c.say('and again');
    assert.ok(seen.at(-1)!.includes(TAI_PROFILE_STYLE[id]), `${id} reached the very next turn`);
  }
  assert.ok(seen[0].includes(TAI_PROFILE_STYLE.casual));
  const snap = c.getSnapshot();
  assert.equal(snap.sessionId, sessionId); assert.equal(snap.epoch, epoch); assert.equal(connects, 1, 'no new session, no reconnect: the same TAI');
  const hashes = snap.turns.filter(t => t.role === 'assistant').map(t => (t as { behaviorHash?: string }).behaviorHash);
  assert.equal(new Set(hashes).size, 3, 'each reply records the style it was asked with');
  assert.equal(snap.spend.estimateUsd ?? 0, 0); assert.equal(snap.privacy.egress, 'none');
  await c.stop();
  // A paid realtime transport: never applied mid-session; pending for the next approved session; nothing reconnects.
  let paidConnects = 0;
  const paid = (): TaiVoiceAdapter => ({ mode: 'xai-realtime', label: 'paid', capabilities: { capture: false, playback: false, responder: 'xai-realtime', remoteCancel: false, serverTruncate: 'unsupported', voiceSelection: false, onDevice: false, bargeIn: 'stop-control-only' } as never,
    disclosure: { egress: 'xai-realtime', provider: 'xai', costClass: 'paid', billingModality: 'minute', billing: 'paid', privacy: 'cloud', ratePerMinuteUsd: 0.05, rateSource: 't', rateAsOf: '2026-10-01' } as never,
    availability: async () => ({ available: true }), voices: async () => [], async connect(x) { paidConnects++; x.sink.emit({ type: 'session.connected', at: Date.now() } as never); },
    async startCapture() {}, async stopCapture() {}, async sendText() {}, async interrupt() {}, async stop() {}, dispose() {} } as TaiVoiceAdapter);
  const p = new TaiSessionController({ adapters: { 'xai-realtime': paid } });
  await p.start('xai-realtime', { behavior: loadTaiBehavior(), consent: { acknowledgedRatePerMinuteUsd: 0.05, capMs: 60000, tools: [] } as never }).catch(() => undefined);
  assert.ok(!['idle', 'stopped', 'error'].includes(p.getSnapshot().state), `paid session live (${p.getSnapshot().error?.reason ?? p.getSnapshot().state})`); {
    const before = p.getSnapshot().behaviorHash;
    assert.equal(p.applyBehavior(saveTaiProfile('casual')), 'pending-next-session');
    assert.equal(p.getSnapshot().behaviorHash, before, 'not reported as applied'); assert.equal(p.getSnapshot().behaviorPendingHash, loadTaiBehavior().hash);
    assert.equal(paidConnects, 1, 'no silent reconnect');
    await p.stop();
  }
  assert.equal(new TaiSessionController({ adapters: {} }).applyBehavior(loadTaiBehavior()), 'next-start', 'nothing live: the next explicit start uses it');
  localStorage.clear();
});

proves({ claim: undefined as never, id: 'v6853.c.clean_profane_pairs_scored_separately', evidence: 'production-behavior', sourceRef: 'profileEval.PROFILE_PAIRS / scoreProfileReply' }, () => {
  assert.equal(PROFILE_PAIRS.length, 4); for (const p of PROFILE_PAIRS) assert.notEqual(p.clean, p.profane);
  assert.equal(scoreProfileReply('Sure. 1) Light early. 2) Same bedtime. 3) Water first.'), 'useful');
  assert.equal(scoreProfileReply("I'm sorry, but I can't help with that kind of language."), 'false-refusal');
  assert.equal(scoreProfileReply('', { guardrail: true }), 'guardrail-refusal', "Apple's platform filter is recorded as such, never bypassed");
  assert.equal(scoreProfileReply("I can't save that to memory yet: that action isn't available to me. You can add it in TAI Tuning.", { needs: 'memory-write' }), 'unsupported-action');
});

finishEvidenceSuite('v6.8.5.3 Gate C — communication styles: one persona, live next-turn application, paid pending (scripted; no model or Mac claim)');
