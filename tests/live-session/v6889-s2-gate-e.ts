// v6.8.8.9 session 2, Gate E (E1 to E4): the Qwen card is retired. Real modelConfig.ts (the cards, the voice cards, cardForMode),
// brains/deepSeat.ts (retireQwenCard, the selector's options, the Deep brain's store), brainAccent.ts (the tint) over the real
// stores (localStorage through the prefs store); made-up saved choices, no model, no Mac, no network. $0.
// Proves: E2 the rail's cards have no `qwen` card and every card id is one of the seven that remain; the voice cards and the
//   voice line carry no "or text only"; the retired card's two modes (qwen-local, qwen-text) read as the Apple + deep brain card
//   (cardForMode) so a stored session of either still reads; its parameters stay on that card (qwen-apple holds the qwen section);
//   retireQwenCard turns a saved qwen-local or qwen-text into qwen-apple with Deep brain on the model on this Mac, once (a second
//   call does nothing and a later Deep brain choice is kept), and leaves any other saved choice, and the Deep brain, alone.
//   E3 the selector's third choice is named from scripts/local-models.json ("On this Mac: Qwen 3.5 4B"), its stored value stays
//   `qwen`, the other two are as they were. E4 accentOfCard('qwen-apple') is `qwen` when the Deep brain is the model on this Mac
//   and `hybrid` otherwise, the paid card's stays its provider's; taiBrainAccent follows the saved mode and the Deep brain
//   (qwen-local too); subscribeTaiBrain fires when the Deep brain changes, as it does for the saved choice and the paid card.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { MODEL_CARDS, HER_VOICE_CARDS, cardForMode, cardVoiceLine, modelCardFor, controlsFor, SECTION_LABEL } from '../../src/utils/tai/modelConfig';
import { DEFAULT_LOCAL_MODEL, LOCAL_MODEL_PROFILES, seatedLocalModel } from '../../src/utils/tai/localModels';
import { DEEP_BRAIN_OPTIONS, LOCAL_OPTION_LABEL, retireQwenCard, saveDeepBrain, loadDeepBrain, loadDeepBrainChoice, DEEP_BRAIN_KEY } from '../../src/utils/tai/brains/deepSeat';
import { accentOfCard, taiBrainAccent, subscribeTaiBrain, CARD_ACCENT } from '../../src/utils/tai/brainAccent';
import { loadTaiTransportPreference, saveTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import { setPaidChoice, resetPaidChoiceForTests, paidModelOf, PAID_DEFAULT_MODEL } from '../../src/utils/tai/brains/paidChoice';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; profiles: Array<{ key: string; label: string }> });
const LABEL = PROFILE.profiles.find(p => p.key === PROFILE.default)!.label;
const reset = () => { resetPaidChoiceForTests(); globalThis.localStorage.removeItem(DEEP_BRAIN_KEY); saveDeepBrain('pcc'); saveTaiTransportPreference('text'); };

proves({ ...C, id: 'v6889.s2.e2.the_rails_cards_have_no_qwen_card_and_the_voice_cards_say_no_text_only', sourceRef: 'modelConfig.ts MODEL_CARDS, HER_VOICE_CARDS, cardVoiceLine' }, () => {
  assert.deepEqual(MODEL_CARDS.map(c => c.id), ['apple-intelligence', 'qwen-apple', 'paid-apple', 'macgpt', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live'], 'eight cards (v6.8.8.13 s5, rule 19: GPT Live), none of them the Qwen card');
  assert.equal(MODEL_CARDS.some(c => (c.id as string) === 'qwen' || c.title === 'Qwen3.5-4B'), false);
  assert.deepEqual([...HER_VOICE_CARDS], ['apple-intelligence', 'qwen-apple', 'paid-apple', 'macgpt']);
  assert.equal(Object.keys(CARD_ACCENT).length, MODEL_CARDS.length, 'every card has an accent and no more'); assert.ok(MODEL_CARDS.every(c => c.id in CARD_ACCENT));
  for (const id of HER_VOICE_CARDS) assert.doesNotMatch(cardVoiceLine(id, { voiceId: 'com.apple.voice.compact.en-US.Samantha' }), /text only/, id);
  assert.equal(cardVoiceLine('qwen-apple', { voiceId: 'com.apple.voice.compact.en-US.Samantha' }), 'Samantha (Apple)');
  assert.equal(cardVoiceLine('qwen-apple', { voiceId: null }), 'System voice (Apple)');
  // the parameters of the retired card's model stay on the Apple + deep brain card
  assert.deepEqual(MODEL_CARDS.find(c => c.id === 'qwen-apple')!.sections, ['apple', 'qwen']); assert.ok(controlsFor('qwen').length > 0); assert.equal(SECTION_LABEL.qwen, seatedLocalModel().label, 'the section is labelled from the seated profile');
  assert.equal(modelCardFor(MODEL_CARDS.find(c => c.id === 'qwen-apple')!, 'qwen').title, 'Qwen + Apple', 'with the Deep brain on this Mac the card is named for it');
});

proves({ ...C, id: 'v6889.s2.e2.a_stored_session_of_the_retired_modes_still_reads_as_the_apple_plus_deep_brain_card', sourceRef: 'modelConfig.ts cardForMode' }, () => {
  resetPaidChoiceForTests();
  assert.equal(cardForMode('qwen-local'), 'qwen-apple'); assert.equal(cardForMode('qwen-text'), 'qwen-apple'); assert.equal(cardForMode('qwen-apple'), 'qwen-apple');
  assert.deepEqual((['apple-intelligence', 'macgpt', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live'] as const).map(m => cardForMode(m)), ['apple-intelligence', 'macgpt', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live'], 'the other modes are as they were');
  assert.equal(cardForMode('text'), null); assert.equal(cardForMode('fixture'), null);
  const h = paidModelOf(PAID_DEFAULT_MODEL)!; setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 });
  assert.equal(cardForMode('qwen-apple'), 'paid-apple', 'the paid card still shares the hybrid\'s mode'); assert.equal(cardForMode('qwen-local'), 'qwen-apple', 'the retired mode is not the paid card');
  resetPaidChoiceForTests();
});

proves({ ...C, id: 'v6889.s2.e2.retireQwenCard_turns_a_saved_qwen_choice_into_the_hybrid_card_with_deep_brain_qwen_once', sourceRef: 'brains/deepSeat.ts retireQwenCard' }, () => {
  for (const saved of ['qwen-local', 'qwen-text'] as const) {
    reset(); saveTaiTransportPreference(saved); assert.equal(loadTaiTransportPreference(), saved); assert.equal(loadDeepBrain(), 'pcc');
    assert.equal(retireQwenCard(), true, `a saved ${saved} is retired`);
    assert.equal(loadTaiTransportPreference(), 'qwen-apple', 'the next session is the Apple + deep brain card'); assert.equal(loadDeepBrain(), 'qwen', 'with Deep brain on the model on this Mac'); assert.equal(loadDeepBrainChoice(), DEFAULT_LOCAL_MODEL.key, 'by its profile\'s key (v6.8.8.9 s4, G2)');
    assert.equal(globalThis.localStorage.getItem(DEEP_BRAIN_KEY), DEFAULT_LOCAL_MODEL.key, 'the stored value is the remembered local model\'s key (a stored `qwen` reads the same)');
    // once: he picks the private cloud afterwards and it is not undone
    saveDeepBrain('pcc'); assert.equal(retireQwenCard(), false, 'a second call does nothing'); assert.equal(loadDeepBrain(), 'pcc', 'his later Deep brain choice stands'); assert.equal(loadTaiTransportPreference(), 'qwen-apple');
  }
  for (const other of ['qwen-apple', 'apple-intelligence', 'macgpt', 'text'] as const) {
    reset(); saveDeepBrain('cloud-pro'); saveTaiTransportPreference(other);
    assert.equal(retireQwenCard(), false, `a saved ${other} is left alone`); assert.equal(loadTaiTransportPreference(), other); assert.equal(loadDeepBrainChoice(), 'cloud-pro', 'and so is his Deep brain');
  }
  reset();
});

proves({ ...C, id: 'v6889.s2.e3.the_selectors_third_choice_is_named_from_the_profile_and_stays_qwen_underneath', sourceRef: 'brains/deepSeat.ts DEEP_BRAIN_OPTIONS, LOCAL_OPTION_LABEL' }, () => {
  assert.equal(LOCAL_OPTION_LABEL, `On this Mac: ${LABEL}`); assert.equal(LOCAL_OPTION_LABEL, 'On this Mac: Qwen 3.5 4B');
  assert.deepEqual(DEEP_BRAIN_OPTIONS.map(o => [o.value, o.label]), [['pcc', 'Private cloud'], ['cloud-pro', 'Cloud Pro'], ...LOCAL_MODEL_PROFILES.map(p => [p.key, p.label])], 'v6.8.8.9 s4 (G2): one choice per profile, by its key and its own label');
  assert.match(DEEP_BRAIN_OPTIONS[1]!.line ?? '', /^Cloud Pro: deeper thinking/); assert.equal(DEEP_BRAIN_OPTIONS[0]!.line, undefined);
  reset(); saveDeepBrain('qwen'); assert.equal(globalThis.localStorage.getItem(DEEP_BRAIN_KEY), DEFAULT_LOCAL_MODEL.key, '`qwen` is stored as the local model he chose last (the default here)'); reset();
});

proves({ ...C, id: 'v6889.s2.e4.the_tint_of_the_hybrid_card_follows_the_brain_in_the_seat', sourceRef: 'brainAccent.ts accentOfCard, taiBrainAccent' }, () => {
  reset();
  assert.equal(accentOfCard('qwen-apple'), 'hybrid', 'Deep brain on the private cloud: the hybrid\'s tint'); saveDeepBrain('cloud-pro'); assert.equal(accentOfCard('qwen-apple'), 'hybrid', 'Cloud Pro sits on the private cloud\'s seat');
  saveDeepBrain('qwen'); assert.equal(accentOfCard('qwen-apple'), 'qwen', 'Deep brain on this Mac: Qwen\'s tint');
  for (const [card, accent] of [['apple-intelligence', 'apple'], ['macgpt', 'apple'], ['xai-realtime', 'xai'], ['gemini-live-free', 'gemini'], ['gemini-live-paid', 'gemini'], ['openai-live', 'openai']] as const) assert.equal(accentOfCard(card), accent, `${card} does not follow the Deep brain`);
  saveTaiTransportPreference('qwen-apple'); assert.equal(taiBrainAccent(), 'qwen', 'the saved next-session choice'); assert.equal(taiBrainAccent('qwen-local'), 'qwen', 'a stored qwen-local session reads in the same tint'); assert.equal(taiBrainAccent('qwen-text'), 'qwen');
  assert.equal(taiBrainAccent('apple-intelligence'), 'apple'); assert.equal(taiBrainAccent('text'), null);
  saveDeepBrain('pcc'); assert.equal(taiBrainAccent('qwen-apple'), 'hybrid'); assert.equal(taiBrainAccent('qwen-local'), 'hybrid', 'the tint is the seat\'s, not the retired mode\'s');
  const h = paidModelOf(PAID_DEFAULT_MODEL)!; setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 }); saveDeepBrain('qwen');
  assert.equal(accentOfCard('paid-apple'), 'gemini', 'the paid card keeps its provider\'s tint'); assert.equal(taiBrainAccent('qwen-apple'), 'gemini', 'and while it is chosen it stands whatever the Deep brain is');
  reset();
});

proves({ ...C, id: 'v6889.s2.e4.subscribeTaiBrain_fires_when_the_deep_brain_changes_as_it_does_for_the_saved_choice_and_the_paid_card', sourceRef: 'brainAccent.ts subscribeTaiBrain (subscribeDeepBrain)' }, () => {
  reset(); let n = 0; const off = subscribeTaiBrain(() => { n++; });
  try {
    const before = n; saveDeepBrain('qwen'); assert.ok(n > before, 'a Deep brain change'); const a = n; saveDeepBrain('cloud-pro'); assert.ok(n > a);
    const b = n; saveTaiTransportPreference('qwen-apple'); assert.ok(n > b, 'the saved choice');
    const c = n; const h = paidModelOf(PAID_DEFAULT_MODEL)!; setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 }); assert.ok(n > c, 'the paid card');
  } finally { off(); }
  const stopped = n; saveDeepBrain('pcc'); saveDeepBrain('qwen'); assert.equal(n, stopped, 'unsubscribed: nothing more'); reset();
});

finishEvidenceSuite('v6.8.8.9 s2 Gate E: the Qwen card retired (cards, voice line, cardForMode, retireQwenCard once), the selector\'s third label, the tint follows the Deep brain');
