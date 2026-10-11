// v6.8.1 corrective §18 — shared spend admission must not depend on provider wire shape. The REAL Roundtable
// speaker (makeRunRoundtableSpeaker) builds each provider's native body; the REAL inference broker admits it.
// A fixture transport records the wire and answers with a provider error, so admission is observed, nothing is paid. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { inferenceFetch, settleInferenceResponse, budgetSnapshot, UnknownPricingBudgetError } from '../../src/utils/inferenceBroker';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { canonicalTextRates } from '../../src/utils/exactPricing';
import { registryKeyFor } from '../../src/utils/providerNames';
import { textAdmissionEnvelope, unboundedHostedTools, withoutUnboundedHostedTools } from '../../src/utils/billingEnvelope';
import { roundtableSeatEconomics, roundtableEconomicsSummary } from '../../src/utils/roundtableAdmission';
import type { Speaker, SpeakerTools } from '../../src/utils/roundtable';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const original = globalThis.fetch;
const deps = { apiKey: 'fixture', deepseekKey: '', zaiKey: 'fixture', alibabaKey: '', alibabaApiBase: '', claudeKey: '', geminiKey: 'fixture', kimiKey: 'fixture', mcpServers: [], openaiKey: 'fixture', pendingToolCalls: { current: [] }, xaiPriceFor: () => null };
const SEATS: Array<{ speaker: Speaker; model: string; tools: SpeakerTools; tool: RegExp }> = [
  { speaker: 'gpt', model: 'gpt-6.1-sol', tools: { webSearch: true }, tool: /web_search/ },
  { speaker: 'xai', model: 'grok-4.7', tools: { webSearch: true, xSearch: true }, tool: /web_search|x_search/ },
  /* v6.8.2.2 — Kimi left this list in c3: its Web is the PRICED standalone `moonshot_search` function (servicePricing
     kimi.search), not an unpriceable hosted tool. c3 shipped this suite red with the stale entry; see the Kimi case below. */
  { speaker: 'gemini', model: 'gemini-3.5-flash', tools: { googleSearch: true }, tool: /google_?[sS]earch/ },
];
const UNKNOWN = { speaker: 'zai' as Speaker, model: 'glm-5.3', tools: {} as SpeakerTools };

type Wire = { url: string; body: string };
/** Run one seat through the real speaker; report whether the broker admitted it and what reached the wire. */
async function runSeat(seat: { speaker: Speaker; model: string; tools: SpeakerTools }, budget: { id: string; ceilingUsd: number; allowUnknownPricing?: boolean }) {
  const wires: Wire[] = [];
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    wires.push({ url: String(input), body: typeof init?.body === 'string' ? init.body : '' });
    return new Response(JSON.stringify({ error: { type: 'fixture', message: 'fixture transport: admission observed, no completion' } }), { status: 400, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const speak = makeRunRoundtableSpeaker(deps as never);
  let refused: unknown;
  try {
    await speak({ speaker: seat.speaker, model: seat.model, system: 'You are a seat at the table.', messages: [{ role: 'user', content: 'Give a two-sentence view on the LocAI roadmap.' }], onChunk: () => {}, onCost: () => {}, signal: new AbortController().signal, maxTokens: 400, tools: seat.tools, trace: { actionId: budget.id, surface: 'roundtable', budget } } as never);
  } catch (e) { if (e instanceof UnknownPricingBudgetError) refused = e; }
  finally { globalThis.fetch = original; }
  const inference = wires.filter((w) => /responses|chat\/completions|interactions|generateContent|messages/.test(w.url));
  return { admitted: !refused && inference.length > 0, refused: refused as UnknownPricingBudgetError | undefined, wire: inference.at(-1)?.body ?? '', wires: inference };
}

// ── Case A + B — known-price seats with optional hosted tools; provider wire shape cannot decide admissibility ──
await provesAsync({ claim: ['corrective.18.a', 'corrective.18.b'], id: 'v681c.spend.known_seats_wire_parity', evidence: ['wire-request', 'production-callsite', 'production-behavior'], sourceRef: 'makeRunRoundtableSpeaker → native body → inferenceFetch textAdmissionEnvelope' }, async () => {
  for (const seat of SEATS) {
    // Owner allows Unknown: the tool IS on the native wire — proving the seat really carries a hosted tool.
    const allowed = await runSeat(seat, { id: `rt-allow-${seat.speaker}`, ceilingUsd: 1, allowUnknownPricing: true });
    assert.ok(allowed.admitted, `${seat.speaker}: admitted when Unknown is allowed`);
    assert.match(allowed.wire, seat.tool, `${seat.speaker}: its hosted tool reaches the wire when allowed`);
    // Strict $1.00 ceiling (the owner smoke): the KNOWN base turn is admitted for every provider shape.
    const strict = await runSeat(seat, { id: `rt-strict-${seat.speaker}`, ceilingUsd: 1 });
    assert.ok(strict.admitted, `${seat.speaker}: known base inference is admitted under the strict $1.00 ceiling (${strict.refused?.message ?? ''})`);
    assert.doesNotMatch(strict.wire, seat.tool, `${seat.speaker}: the unpriceable hosted tool is withheld — the same rule for every wire shape`);
    const trace = getRequestTrace().filter((r) => r.actionId === `rt-strict-${seat.speaker}`).at(-1)!;
    assert.match(trace.note ?? '', /hosted tools withheld this turn/, `${seat.speaker}: the withholding is disclosed on the trace`);
    // The reservation is recorded on the trace at dispatch (the fixture's 400 then legitimately releases it).
    assert.ok((trace.reservedUsd ?? 0) > 0 && (trace.reservedUsd ?? 1) < 1, `${seat.speaker}: reserved on known model economics, inside the ceiling (${trace.reservedUsd})`);
  }
  /* v6.8.2.2 — Kimi Search Basic is known-priced: under the strict $1.00 ceiling it is ADVERTISED (reserved per call when
     invoked), never withheld as an unpriceable hosted tool, and the retired `$web_search` builtin never reaches the wire. */
  const kimi = await runSeat({ speaker: 'kimi', model: 'kimi-k3', tools: { webSearch: true } }, { id: 'rt-strict-kimi-priced', ceilingUsd: 1 });
  assert.ok(kimi.admitted, `kimi: admitted under the strict ceiling (${kimi.refused?.message ?? ''})`);
  assert.match(kimi.wire, /moonshot_search/, 'kimi: priced standalone Search Basic is advertised under a strict ceiling');
  assert.doesNotMatch(kimi.wire, /\$web_search|builtin_function/, 'kimi: legacy hosted $web_search never reaches the wire');
  // Wire-neutral classification: Gemini's untyped tool and OpenAI's typed tool are the same economic thing.
  assert.deepEqual(unboundedHostedTools('gemini', { tools: [{ googleSearch: {} }, { functionDeclarations: [{ name: 'f' }] }] }), ['google_search']);
  assert.deepEqual(unboundedHostedTools('openai', { tools: [{ type: 'web_search' }, { type: 'function', name: 'f' }] }), ['web_search']);
  assert.deepEqual(unboundedHostedTools('kimi', { tools: [{ type: 'builtin_function', function: { name: '$web_search' } }] }), ['$web_search']);
  assert.deepEqual(withoutUnboundedHostedTools('gemini', { tools: [{ googleSearch: {}, functionDeclarations: [{ name: 'f' }] }] }).tools, [{ functionDeclarations: [{ name: 'f' }] }], 'function tools survive; only the hosted key is removed');
  const g = textAdmissionEnvelope('gemini', 'gemini-3.5-flash', { contents: [{ role: 'user', parts: [{ text: 'x' }] }], generationConfig: { maxOutputTokens: 100 }, tools: [{ googleSearch: {} }] });
  const o = textAdmissionEnvelope('openai', 'gpt-6.1-sol', { input: 'x', max_output_tokens: 100, tools: [{ type: 'web_search' }] });
  assert.equal(g.kind, 'bounded'); assert.equal(o.kind, 'bounded');
  assert.deepEqual([g.kind === 'bounded' && g.potentialHostedTools, o.kind === 'bounded' && o.potentialHostedTools], [['google_search'], ['web_search']], 'both report potential exposure; neither is unbounded base cost');
});

// ── Case C — one genuinely Unknown-price seat follows owner policy alone ──
await provesAsync({ claim: ['corrective.18.c','v682.roundtable.shared_admission_preserved'], id: 'v681c.spend.unknown_seat_isolated', evidence: ['wire-request', 'production-callsite', 'production-behavior'], sourceRef: 'makeRunRoundtableSpeaker zai/glm-5.3 → broker unknown-base admission; known seats in the same strict budget' }, async () => {
  assert.equal(canonicalTextRates('zai', 'glm-5.3'), null, 'GLM has no canonical price in LocAI: genuinely Unknown, not an identity miss');
  for (const seat of SEATS) {
    // One strict table budget per known provider: the Unknown seat goes FIRST, then the known seat.
    const budget = { id: `rt-mixed-strict-${seat.speaker}`, ceilingUsd: 1 };
    const glm = await runSeat(UNKNOWN, budget);
    assert.ok(glm.refused, 'strict policy: the Unknown-price seat is refused before inference');
    assert.match(glm.refused!.message, /model input\/output rate unknown/);
    assert.equal(glm.wires.length, 0, 'nothing was sent for it');
    const after = budgetSnapshot(budget);
    assert.equal(after.unresolvedCount, 0, 'the skipped Unknown seat left no unresolved exposure behind');
    assert.ok((await runSeat(seat, budget)).admitted, `${seat.speaker}: still admitted in the same table after the Unknown seat was skipped`);
  }
  const allow = await runSeat(UNKNOWN, { id: 'rt-mixed-allow', ceilingUsd: 1, allowUnknownPricing: true });
  assert.ok(allow.admitted, 'owner allows Unknown-price seats: GLM runs');
  assert.ok(budgetSnapshot({ id: 'rt-mixed-allow', ceilingUsd: 1 }).requests.every((r) => r.knownUsd === 0), 'Unknown never becomes $0-known spend');
});

// ── Case D — a hosted tool actually used after base admission: policy at the tool boundary; the turn stays valid ──
await provesAsync({ claim: ['corrective.18.d','v682.roundtable.shared_admission_preserved'], id: 'v681c.spend.invoked_tool_boundary', evidence: ['production-behavior'], sourceRef: 'inferenceFetch → settleInferenceResponse with an unpriced invoked hosted tool' }, async () => {
  const body = { model: 'gpt-6.1-sol', input: 'Research this', max_output_tokens: 200, tools: [{ type: 'web_search' }] };
  let wire = '';
  globalThis.fetch = (async (_u: unknown, init?: RequestInit) => { wire = String(init?.body); return new Response('{"status":"completed"}', { headers: { 'content-type': 'application/json' } }); }) as typeof fetch;
  try {
    const budget = { id: 'tool-boundary-allow', ceilingUsd: 1, allowUnknownPricing: true };
    const response = await inferenceFetch({ actionId: 'tool-boundary-allow', surface: 'roundtable', provider: 'openai', model: 'gpt-6.1-sol', endpoint: '/responses', budget }, '/responses', { body: JSON.stringify(body) });
    assert.match(wire, /web_search/, 'allowed: the model may use the tool');
    assert.equal(response.ok, true, 'the admitted base turn completed and is returned');
    const known = 0.0004;
    settleInferenceResponse(response, { usd: undefined, confidence: 'unknown', source: 'web_search invoked; tool fee unreported', billing: { knownSubtotalUsd: known, modelUsd: known, pricingConfidence: 'unknown' } } as never);
    await new Promise((r) => setTimeout(r, 20));
    const req = budgetSnapshot({ id: budget.id, ceilingUsd: 1 }).requests.at(-1)!;
    assert.equal(req.state, 'unresolved', 'the invoked tool is surfaced as unresolved exposure');
    assert.equal(req.knownUsd, known, 'known model spend stays canonical and is not discarded');
    assert.ok((req.exposure?.components ?? []).some((c: string) => /hosted tool web_search/.test(c)), 'the exposure names the tool');
    // Strict: the boundary LocAI controls for a provider-executed tool is the wire — it is not offered at all.
    await inferenceFetch({ actionId: 'tool-boundary-strict', surface: 'roundtable', provider: 'openai', model: 'gpt-6.1-sol', endpoint: '/responses', budget: { id: 'tool-boundary-strict', ceilingUsd: 1 } }, '/responses', { body: JSON.stringify(body) });
    assert.doesNotMatch(wire, /web_search/);
  } finally { globalThis.fetch = original; }
});

// ── Case E — Roundtable preflight and the shared broker read ONE canonical price authority ──
await provesAsync({ claim: ['corrective.18.e','v682.roundtable.shared_admission_preserved'], id: 'v681c.spend.canonical_price_identity', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'roundtableSeatEconomics vs broker request provider/model → canonicalTextRates' }, async () => {
  const econ = roundtableSeatEconomics([...SEATS, UNKNOWN].map((s) => ({ ...s, outputAllowance: 400 })), 1000);
  for (const seat of SEATS) {
    await runSeat(seat, { id: `rt-identity-${seat.speaker}`, ceilingUsd: 1 });
    const trace = getRequestTrace().filter((r) => r.actionId === `rt-identity-${seat.speaker}`).at(-1)!;
    const broker = canonicalTextRates(String(trace.provider), String(trace.model))?.rates;
    const preflight = canonicalTextRates(registryKeyFor(seat.speaker), seat.model)?.rates;
    assert.ok(broker && preflight, `${seat.speaker}: both resolve a known price`);
    assert.deepEqual([broker!.input, broker!.output], [preflight!.input, preflight!.output], `${seat.speaker}: preflight and broker price identity agree`);
    assert.equal(econ.seats.find((r) => r.speaker === seat.speaker)!.price, 'known');
  }
  assert.equal(econ.unknownSeats.length, 1); assert.equal(econ.unknownSeats[0].model, 'glm-5.3');
});

// §17 — the preflight is honest about every category and never folds Unknown into known.
proves({ claim: ['corrective.18.c','v682.roundtable.shared_admission_preserved'], id: 'v681c.spend.preflight_honesty', evidence: 'production-behavior', sourceRef: 'roundtableAdmission.roundtableEconomicsSummary' }, () => {
  const econ = roundtableSeatEconomics([...SEATS, { speaker: 'kimi' as Speaker, model: 'kimi-k3', tools: { webSearch: true } as SpeakerTools }, UNKNOWN].map((s) => ({ ...s, outputAllowance: 400 })), 1000);
  const strict = roundtableEconomicsSummary(econ, { ceilingUsd: 1, allowUnknown: false });
  assert.match(strict, /^5 seats · 4 known-price · 1 Unknown-price \(glm-5\.3\) — skipped unless you allow Unknown Price Seats/);
  assert.match(strict, /known estimate ≤ \$\d+\.\d\d of \$1\.00/);
  assert.match(strict, /Search Basic: \$0\.002\/call with data/, 'Kimi Search Basic is priced, not a hosted unknown');
  assert.match(strict, /hosted tools on 3 seats: withheld this turn — unpriced hosted tools need their own permission/);
  const allowed = roundtableEconomicsSummary(econ, { ceilingUsd: 1, allowUnknown: true });
  /* v6.8.2 Lane I: allowing Unknown-price SEATS no longer authorizes unresolved hosted tools (the v6.8.1
     assertion here required that conflation). Tools need their own separate permission. */
  assert.match(allowed, /allowed; recorded as unresolved/); assert.match(allowed, /withheld this turn — unpriced hosted tools need their own permission/);
  assert.match(roundtableEconomicsSummary(econ, { ceilingUsd: 1, allowUnknown: true, allowTools: true }), /unpriced, recorded only if invoked/);
  assert.ok(econ.knownUsd > 0 && econ.knownUsd < 1);
});

finishEvidenceSuite('v6.8.1 corrective · shared spend admission: known seats, wire parity, Unknown isolation, tool boundary, canonical price identity · $0');
