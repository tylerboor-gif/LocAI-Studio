// v6.8.8.6 Gate R: the voice line on each brain card (cardVoiceLine). Her-voice cards (Apple Intelligence, Apple + deep brain, MacGPT)
// (v6.8.8.9 session 2, E2: the Qwen card is retired, so no card adds "or text only") name the voice that will speak; Grok and Gemini keep their own words. Pure: made-up voice ids and names, $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { cardVoiceLine, HER_VOICE_CARDS, MODEL_CARDS } from '../../src/utils/tai/modelConfig';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
const quiet = { appleWhileWarming: false };

proves({ ...C, id: 'v6886.r.pocket_voice_names_itself_and_says_when_an_apple_voice_stands_in', evidence: 'production-behavior', sourceRef: 'modelConfig.ts cardVoiceLine' }, () => {
  assert.equal(cardVoiceLine('apple-intelligence', { voiceId: 'pocket:testvoice', voiceName: 'Test Voice', ...quiet }), 'Test Voice (Pocket)');
  assert.equal(cardVoiceLine('apple-intelligence', { voiceId: 'pocket:testvoice', voiceName: 'Test Voice', appleWhileWarming: true }), 'Test Voice (Pocket) · an Apple voice stands in while it warms');
  assert.equal(cardVoiceLine('macgpt', { voiceId: 'pocket:testvoice', voiceName: 'Test Voice', appleWhileWarming: true }), 'Test Voice (Pocket) · an Apple voice stands in while it warms');
  assert.equal(cardVoiceLine('qwen-apple', { voiceId: 'pocket:testvoice', voiceName: 'Test Voice', ...quiet }), 'Test Voice (Pocket)');
});

proves({ ...C, id: 'v6886.r.an_apple_voice_or_no_voice_says_so_and_the_stand_in_setting_does_not_apply', evidence: 'production-behavior', sourceRef: 'modelConfig.ts cardVoiceLine (engineOfVoice)' }, () => {
  assert.equal(cardVoiceLine('apple-intelligence', { voiceId: 'apple:testmaker', voiceName: 'Test Maker', ...quiet }), 'Test Maker (Apple)');
  assert.equal(cardVoiceLine('apple-intelligence', { voiceId: 'apple:testmaker', voiceName: 'Test Maker', appleWhileWarming: true }), 'Test Maker (Apple)', 'an Apple voice has nothing to stand in for');
  assert.equal(cardVoiceLine('apple-intelligence', { voiceId: null, ...quiet }), 'System voice (Apple)');
  assert.equal(cardVoiceLine('macgpt', { voiceId: null, voiceName: 'Ignored', appleWhileWarming: true }), 'System voice (Apple)');
});

proves({ ...C, id: 'v6886.r.the_qwen_card_is_retired_and_no_card_adds_or_text_only', evidence: 'production-behavior', sourceRef: 'modelConfig.ts cardVoiceLine (the Qwen card and its suffix are gone), HER_VOICE_CARDS' }, () => {
  assert.equal(cardVoiceLine('qwen', { voiceId: 'pocket:testvoice', voiceName: 'Test Voice', ...quiet }), '', 'there is no Qwen card: an unknown card says nothing');
  assert.equal(MODEL_CARDS.some(c => (c.id as string) === 'qwen'), false); assert.ok(!(HER_VOICE_CARDS as readonly string[]).includes('qwen'));
  for (const id of HER_VOICE_CARDS) for (const o of [{ voiceId: 'pocket:testvoice', ...quiet }, { voiceId: null, ...quiet }, { voiceId: 'apple:testmaker', voiceName: 'Test Maker', ...quiet }]) assert.doesNotMatch(cardVoiceLine(id, o), /text only/, `${id} has no text-only suffix`);
  assert.equal(cardVoiceLine('qwen-apple', { voiceId: 'apple:testmaker', voiceName: 'Test Maker', ...quiet }), 'Test Maker (Apple)', 'the Apple + deep brain card says just its voice');
});

proves({ ...C, id: 'v6886.r.grok_and_gemini_keep_their_own_voice_words_whatever_voice_is_chosen', evidence: 'production-behavior', sourceRef: 'modelConfig.ts cardVoiceLine (not a her-voice card)' }, () => {
  for (const id of ['xai-realtime', 'gemini-live-free', 'gemini-live-paid'] as const) {
    const own = MODEL_CARDS.find(c => c.id === id)!.voice;
    assert.ok(own.length > 0 && !/Her voice|Apple/.test(own), `${id} has its own voice words (${own})`);
    for (const o of [{ voiceId: 'pocket:testvoice', voiceName: 'Test Voice', appleWhileWarming: true }, { voiceId: 'apple:testmaker', ...quiet }, { voiceId: null, ...quiet }]) assert.equal(cardVoiceLine(id, o), own, `${id}: ${JSON.stringify(o)}`);
  }
  assert.equal(cardVoiceLine('no-such-card', { voiceId: 'pocket:testvoice', ...quiet }), '', 'an unknown card says nothing');
});

proves({ ...C, id: 'v6886.r.the_name_is_the_given_name_else_made_from_the_id', evidence: 'production-behavior', sourceRef: 'modelConfig.ts cardVoiceLine (voiceNameOf)' }, () => {
  assert.equal(cardVoiceLine('apple-intelligence', { voiceId: 'pocket:testvoice', voiceName: '  Given Name  ', ...quiet }), 'Given Name (Pocket)', 'the given name, trimmed');
  assert.equal(cardVoiceLine('apple-intelligence', { voiceId: 'pocket:testvoice', ...quiet }), 'Testvoice (Pocket)', 'no name: the part after the colon, capitalised');
  assert.equal(cardVoiceLine('apple-intelligence', { voiceId: 'pocket:testvoice', voiceName: '   ', ...quiet }), 'Testvoice (Pocket)', 'a blank name counts as none');
  assert.equal(cardVoiceLine('apple-intelligence', { voiceId: 'pocket:testvoice', voiceName: null, ...quiet }), 'Testvoice (Pocket)');
  assert.equal(cardVoiceLine('apple-intelligence', { voiceId: 'apple:testmaker', ...quiet }), 'Testmaker (Apple)');
});

finishEvidenceSuite('v6.8.8.6 Gate R — the voice line on each brain card (pure; made-up voices)');
