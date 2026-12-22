// v6.8.8.10 session 3, Gate A2: the Live usage estimate is priced at the session model's own rates.
// Cause (12-20: the top-bar chip went blank on Live 1's turns): the estimate named gemini-3.8-live whatever the model and gave no figure
// whenever Google reported cached, tool-use prompt or thinking tokens, or an IMAGE or VIDEO modality. Real geminiLiveProtocol.ts
// (geminiLiveUsageEstimate, geminiLiveRatesLabel) over the real price registry. Rates (per 1M tokens, Paid): Live 1 text 0.75 in / 4.5 out /
// 0.0375 cached, audio 3 / 12 / 0.15, image and video 1 in / 0.05 cached; 3.8 Live text 0.75 / 4.5, audio 3 / 12 and no cached, image or video rate.
// Expected dollars are worked by hand in each case. No network, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { geminiLiveUsageEstimate, geminiLiveRatesLabel } from '../../src/utils/tai/geminiLiveProtocol';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const L1 = 'gemini-live-1', L38 = 'gemini-3.8-live';
/** Micro-dollars in, dollars out (the arithmetic is on whole micro-dollar sums, so the comparison is exact to a billionth). */
const usd = (micro: number) => micro / 1e6;
const near = (got: number | null, want: number, why: string) => { assert.ok(got !== null, `${why}: got null`); assert.ok(Math.abs(got! - want) < 1e-9, `${why}: ${got} vs ${want}`); };
const T = (n: number) => ({ modality: 'TEXT', tokenCount: n }), A = (n: number) => ({ modality: 'AUDIO', tokenCount: n }), I = (n: number) => ({ modality: 'IMAGE', tokenCount: n }), V = (n: number) => ({ modality: 'VIDEO', tokenCount: n });

proves({ ...C, id: 'v68810.s3.a2.live1_text_and_audio_in_and_out', sourceRef: 'geminiLiveProtocol.geminiLiveUsageEstimate' }, () => {
  const raw = { promptTokenCount: 300, responseTokenCount: 110, promptTokensDetails: [T(100), A(200)], responseTokensDetails: [T(10), A(100)] };
  // 100*0.75 + 200*3 + 10*4.5 + 100*12 = 75 + 600 + 45 + 1200 = 1920 micro-dollars
  near(geminiLiveUsageEstimate(raw, L1), usd(1920), 'Live 1');
  near(geminiLiveUsageEstimate(raw, L38), usd(1920), '3.8 Live, same rates for plain text and audio');
  near(geminiLiveUsageEstimate(raw), usd(1920), 'no model: 3.8 Live');
});

proves({ ...C, id: 'v68810.s3.a2.live1_cached_input_at_the_cached_rate', sourceRef: 'geminiLiveUsageEstimate cacheTokensDetails' }, () => {
  // prompt: text 600 (300 cached), audio 400 (200 cached); response text 100
  // text 300*0.75=225, text cached 300*0.0375=11.25, audio 200*3=600, audio cached 200*0.15=30, out 100*4.5=450 => 1316.25
  const raw = { promptTokenCount: 1000, responseTokenCount: 100, cachedContentTokenCount: 500, promptTokensDetails: [T(600), A(400)], responseTokensDetails: [T(100)], cacheTokensDetails: [T(300), A(200)] };
  near(geminiLiveUsageEstimate(raw, L1), usd(1316.25), 'cached by modality');
  // no details, one input modality: all of the cached count is that modality (audio 300 plain 3, 100 cached 0.15; out audio 10*12)
  // 300*3=900 + 100*0.15=15 + 10*12=120 => 1035
  near(geminiLiveUsageEstimate({ promptTokenCount: 400, responseTokenCount: 10, cachedContentTokenCount: 100, promptTokensDetails: [A(400)], responseTokensDetails: [A(10)] }, L1), usd(1035), 'cached, no details, one modality');
  // no details and two input modalities: which part was cached is not known, so no figure
  assert.equal(geminiLiveUsageEstimate({ promptTokenCount: 300, responseTokenCount: 10, cachedContentTokenCount: 100, promptTokensDetails: [T(100), A(200)], responseTokensDetails: [T(10)] }, L1), null);
  // cached details that do not add up to the cached count, or cached more than that modality's input
  assert.equal(geminiLiveUsageEstimate({ ...raw, cachedContentTokenCount: 400 }, L1), null);
  assert.equal(geminiLiveUsageEstimate({ promptTokenCount: 100, responseTokenCount: 10, cachedContentTokenCount: 150, promptTokensDetails: [T(100)], responseTokensDetails: [T(10)], cacheTokensDetails: [T(150)] }, L1), null);
});

proves({ ...C, id: 'v68810.s3.a2.live1_image_and_video_input_at_one_dollar', sourceRef: 'geminiLiveUsageEstimate IMAGE and VIDEO' }, () => {
  // text 100*0.75=75, image 150*1=150, video 50*1=50, out text 10*4.5=45 => 320
  near(geminiLiveUsageEstimate({ promptTokenCount: 300, responseTokenCount: 10, promptTokensDetails: [T(100), I(150), V(50)], responseTokensDetails: [T(10)] }, L1), usd(320), 'image and video input');
  // cached image 100 of 150 (one image row cached): image 50*1=50 + 100*0.05=5, text 75, out 45 => 175
  near(geminiLiveUsageEstimate({ promptTokenCount: 250, responseTokenCount: 10, cachedContentTokenCount: 100, promptTokensDetails: [T(100), I(150)], responseTokensDetails: [T(10)], cacheTokensDetails: [I(100)] }, L1), usd(175), 'cached image');
  // image OUTPUT is not priced: no figure
  assert.equal(geminiLiveUsageEstimate({ promptTokenCount: 100, responseTokenCount: 10, promptTokensDetails: [T(100)], responseTokensDetails: [I(10)] }, L1), null);
});

proves({ ...C, id: 'v68810.s3.a2.live1_tool_use_prompt_and_thinking_tokens', sourceRef: 'geminiLiveUsageEstimate toolUsePromptTokenCount, thoughtsTokenCount' }, () => {
  const base = { promptTokenCount: 100, responseTokenCount: 10, promptTokensDetails: [T(100)], responseTokensDetails: [T(10)] };   // 75 + 45 = 120
  // tool-use prompt tokens with details: text 30*0.75=22.5, image 10*1=10 => 152.5
  near(geminiLiveUsageEstimate({ ...base, toolUsePromptTokenCount: 40, toolUsePromptTokensDetails: [T(30), I(10)] }, L1), usd(152.5), 'tool-use with details');
  // without details: all text input, 40*0.75=30 => 150
  near(geminiLiveUsageEstimate({ ...base, toolUsePromptTokenCount: 40 }, L1), usd(150), 'tool-use without details');
  // details that do not add up to the count
  assert.equal(geminiLiveUsageEstimate({ ...base, toolUsePromptTokenCount: 40, toolUsePromptTokensDetails: [T(30)] }, L1), null);
  // thinking tokens at the text OUTPUT rate: 200*4.5=900 => 1020
  near(geminiLiveUsageEstimate({ ...base, thoughtsTokenCount: 200 }, L1), usd(1020), 'thoughts at the text output rate');
  near(geminiLiveUsageEstimate({ ...base, thoughtsTokenCount: 0, toolUsePromptTokenCount: 0, cachedContentTokenCount: 0 }, L1), usd(120), 'zero counts add nothing');
});

proves({ ...C, id: 'v68810.s3.a2.live_3_8_never_borrows_a_rate_it_does_not_publish', sourceRef: 'geminiLiveUsageEstimate on gemini-3.8-live' }, () => {
  // 3.8 Live has no cached rate: cached tokens leave the observation Unknown, not priced at the plain or Live 1's rate
  assert.equal(geminiLiveUsageEstimate({ promptTokenCount: 400, responseTokenCount: 10, cachedContentTokenCount: 100, promptTokensDetails: [A(400)], responseTokensDetails: [A(10)] }, L38), null);
  assert.equal(geminiLiveUsageEstimate({ promptTokenCount: 1000, responseTokenCount: 100, cachedContentTokenCount: 500, promptTokensDetails: [T(600), A(400)], responseTokensDetails: [T(100)], cacheTokensDetails: [T(300), A(200)] }, L38), null);
  // and no image or video input rate
  assert.equal(geminiLiveUsageEstimate({ promptTokenCount: 250, responseTokenCount: 10, promptTokensDetails: [T(100), I(150)], responseTokensDetails: [T(10)] }, L38), null);
  // the same observation on Live 1 does price
  assert.ok(geminiLiveUsageEstimate({ promptTokenCount: 250, responseTokenCount: 10, promptTokensDetails: [T(100), I(150)], responseTokensDetails: [T(10)] }, L1) !== null);
  // an unknown model has no records at all
  assert.equal(geminiLiveUsageEstimate({ promptTokenCount: 100, responseTokenCount: 10, promptTokensDetails: [T(100)], responseTokensDetails: [T(10)] }, 'gemini-9-live'), null);
});

proves({ ...C, id: 'v68810.s3.a2.counts_that_do_not_add_up_are_unknown', sourceRef: 'geminiLiveUsageEstimate integrity' }, () => {
  const ok = { promptTokenCount: 100, responseTokenCount: 10, promptTokensDetails: [T(100)], responseTokensDetails: [T(10)] };
  near(geminiLiveUsageEstimate(ok, L1), usd(120), 'baseline');
  assert.equal(geminiLiveUsageEstimate({ ...ok, promptTokenCount: 101 }, L1), null);
  assert.equal(geminiLiveUsageEstimate({ ...ok, responseTokenCount: 11 }, L1), null);
  assert.equal(geminiLiveUsageEstimate({ ...ok, promptTokensDetails: [T(50), T(50)] }, L1), null, 'a repeated modality');
  assert.equal(geminiLiveUsageEstimate({ ...ok, promptTokensDetails: [{ modality: 'TEXT', tokenCount: -1 }] }, L1), null);
  assert.equal(geminiLiveUsageEstimate({ ...ok, promptTokensDetails: undefined }, L1), null);
  assert.equal(geminiLiveUsageEstimate({ ...ok, promptTokensDetails: [{ modality: 'DOCUMENT', tokenCount: 100 }] }, L1), null);
});

proves({ ...C, id: 'v68810.s3.a2.rates_label_names_the_models_own_rates', sourceRef: 'geminiLiveRatesLabel' }, () => {
  const live1 = geminiLiveRatesLabel('paid', L1), old = geminiLiveRatesLabel('paid', L38);
  assert.match(live1, /text \$0\.75 input \/ \$4\.50 output; audio \$3\.00 input \/ \$12\.00 output/);
  assert.match(live1, /image and video \$1\.00 input/);
  assert.match(live1, /cached input \$0\.0375 text \/ \$0\.15 audio \/ \$0\.05 image and video/);
  assert.match(old, /text \$0\.75 input \/ \$4\.50 output; audio \$3\.00 input \/ \$12\.00 output\.$/);
  assert.ok(!/image|video|cached/.test(old), old);
  assert.equal(geminiLiveRatesLabel('paid'), old, 'no model: 3.8 Live');
  assert.equal(geminiLiveRatesLabel('free', L1), geminiLiveRatesLabel('free'), 'Free is the same sentence for either model');
  assert.match(geminiLiveRatesLabel('free', L1), /\$0/);
});

finishEvidenceSuite('v68810 s3 gate A live usage');
