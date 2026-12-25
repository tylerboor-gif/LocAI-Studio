// v6.6.6.8 GEM-01 / GEM-02 — Gemini request estimation and spend-policy
// propagation, through the PRODUCTION geminiGenerate → inferenceFetch path.
// fetch is a counting stub: nothing leaves the process ($0).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { geminiGenerate, geminiRequestEstimate } from '../../src/utils/gemini';
import { BudgetExceededError, UnknownPricingBudgetError } from '../../src/utils/inferenceBroker';
import { estimateLabel, reservationUsd } from '../../src/utils/costEstimate';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const AUDIO = 'U'.repeat(3_000_000);   // a ~3 MB base64 clip
const bodyWith = (data?: string) => ({ contents: [{ role: 'user', parts: [{ text: 'Transcribe the selected guitar passage into tablature evidence.' }, ...(data !== undefined ? [{ inlineData: { mimeType: 'audio/wav', data } }] : [])] }], systemInstruction: { parts: [{ text: 'You are a transcriber.' }] } });
let calls: string[] = [];
let mode: 'ok' | 'network' = 'ok';
globalThis.fetch = (async (url: string) => {
  calls.push(String(url));
  if (mode === 'network') throw new TypeError('fetch failed: socket hang up');
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'e0 B1' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 30, candidatesTokenCount: 4 } }), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;
const run = (model: string, withAudio: boolean, ceilingUsd?: number, surface = 'hub') => geminiGenerate({
  key: 'k', model, maxOutputTokens: 1000,
  contents: bodyWith(withAudio ? AUDIO : undefined).contents as never,
  trace: { actionId: `a${Math.random()}`, surface, ...(ceilingUsd !== undefined ? { budget: { id: `b${Math.random()}`, ceilingUsd } } : {}) } as never,
} as never);

proves({ claim: 'estimate.gemini_semantic', id: 'v6668.gem.base64_not_text', evidence: 'production-behavior', sourceRef: 'gemini.geminiRequestEstimate ← requestUsage.semanticTextCharacters (inlineData excluded)' }, () => {
  const withAudio = geminiRequestEstimate('gemini-3.8-flash', bodyWith(AUDIO), 1000);
  const without = geminiRequestEstimate('gemini-3.8-flash', bodyWith(), 1000);
  assert.equal(withAudio.kind, 'partial-estimate', 'audio with no published conversion → partial, never a fake text total');
  assert.equal(without.kind, 'exact-estimate');
  const tokens = (e: typeof withAudio) => (e as { usage: { textInputTokens: number } }).usage.textInputTokens;
  assert.equal(tokens(withAudio), tokens(without), 'a multi-MB base64 payload adds ZERO text tokens');
  assert.equal(reservationUsd(withAudio), reservationUsd(without), 'the reservation is the priced text part only');
  assert.ok(reservationUsd(withAudio)! < 0.01, `not the $2.6592 of the Tablature smoke (got ${reservationUsd(withAudio)})`);
  assert.match(estimateLabel(withAudio), /^Est\. known subtotal \$[\d.]+ \+ audio usage \(1 part; no published seconds\/size→tokens conversion for gemini-3\.8-flash\) unavailable$/);
  assert.doesNotMatch(estimateLabel(withAudio), /rate unknown/i, 'a known rate with unresolved usage never reads "rate unknown"');
  assert.equal(geminiRequestEstimate('gemini-9-unknown', bodyWith(), 1000).kind, 'rate-unknown');
  assert.equal(estimateLabel(geminiRequestEstimate('gemini-9-unknown', bodyWith(), 1000)), 'Published rate unknown');
});

await provesAsync({ claim: 'estimate.gemini_semantic', id: 'v6668.gem.audio_request_not_blocked_by_fake_text', evidence: 'wire-request', sourceRef: 'geminiGenerate reservation → inferenceFetch budget' }, async () => {
  calls = []; mode = 'ok';
  await assert.rejects(run('gemini-3.8-flash', true, 1.0), (e: unknown) => e instanceof UnknownPricingBudgetError && e.requestSent === false);
  assert.equal(calls.length, 0, 'unbounded audio usage cannot guarantee a hard dollar ceiling');
  await run('gemini-3.8-flash', true);
  assert.equal(calls.length, 1, 'without a hard ceiling audio remains available and base64 is not charged as text');
});

await provesAsync({ claim: 'estimate.spend_policy_propagates', id: 'v6668.gem.budget_denial_no_retry', evidence: 'wire-request', sourceRef: 'geminiGenerate attempt/send isPreDispatchDenial → rethrow' }, async () => {
  calls = []; mode = 'ok';
  let err: unknown;
  try { await run('gemini-3.8-flash', false, 0.0000001); } catch (e) { err = e; }
  assert.ok(err instanceof BudgetExceededError, `a typed spend-policy error, not a transport error (got ${String((err as Error)?.message)})`);
  assert.equal((err as BudgetExceededError).requestSent, false);
  assert.doesNotMatch(String((err as Error).message), /could not be reached|connection dropped/);
  assert.equal(calls.length, 0, 'zero provider fetches, zero retries, zero fallbacks');
  // No overload mark: the next normal call still goes to the requested model first.
  await run('gemini-3.8-flash', false);
  assert.match(calls[0], /gemini-3\.8-flash:generateContent/, 'the model was not marked overloaded');
});

await provesAsync({ claim: 'estimate.spend_policy_propagates', id: 'v6668.gem.network_still_retries', evidence: 'wire-request', sourceRef: 'geminiGenerate bounded network retry' }, async () => {
  calls = []; mode = 'network';
  let err: unknown;
  try { await run('gemini-3.7-flash', false, undefined, 'interact'); } catch (e) { err = e; }
  mode = 'ok';
  assert.ok(calls.length > 1, `a genuine network failure still exercises the bounded retry (${calls.length} attempts)`);
  assert.ok(calls.length <= 10, 'bounded');
  assert.match(String((err as Error)?.message), /could not be reached/, 'and is reported as a transport failure');
});

await provesAsync({claim:'hub.recovery.bounded_attempts',id:'resume.gemini_hub_no_hidden_retries',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'actual geminiGenerate Hub trace → exactly one native fetch per scheduler attempt; a normal Interact request still retries'},async()=>{
 calls=[];mode='network';try{await assert.rejects(run('gemini-3.7-flash',false),/could not be reached/);assert.equal(calls.length,1);assert.ok(calls[0].includes('gemini-3.7-flash'),'previous overload mark cannot replace the approved Hub model');}finally{mode='ok';}
});

finishEvidenceSuite('v6.6.6.8 GEM-01/02 — Gemini semantic estimate + spend-policy propagation');
