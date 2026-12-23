// v6.8.3.2 Gate C1 — explicit Anthropic prompt cache through the PRODUCTION Claude sender.
// Off/advisory: byte-identical to the golden (captured on c99de3e, sha256 4fb6f19f…8703; v6.8.8.12 added only the adaptive
// form's `display:'summarized'`, sha256 21ffd178…cded).
// Apply: markers only where the exact model's published rates pay back for an honest expected reuse; nothing else on
// the wire changes; admission never discounts; receipts carry provider-reported reads/writes and derived economics.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { captureClaudeWires, LONG_SYSTEM } from '../support/anthropicWireCapture';
import { setEconomicsOptimization, laneFor, strategyFor } from '../../src/utils/executionEconomics';
import { anthropicBreakEven, planAnthropicCache, ANTHROPIC_MIN_CACHE_PREFIX_TOKENS } from '../../src/utils/cacheWire';
import { EXACT_MODEL_CONTRACTS } from '../../src/data/exactModelContracts';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const goldenText = readFileSync('tests/provider-wire/fixtures/anthropic-wire-v6831-golden.json', 'utf8');
const golden = JSON.parse(goldenText);
const bodiesOf = (w: Awaited<ReturnType<typeof captureClaudeWires>>) => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v.bodies]));
const markers = (v: unknown) => (JSON.stringify(v).match(/"cache_control"/g) ?? []).length;
/** Remove exactly what the cache planner adds; anything else left different is an unexplained wire change. */
const unmark = (b: any) => { const c = JSON.parse(JSON.stringify(b)); if (Array.isArray(c.system) && c.system.length === 1 && c.system[0].type === 'text') c.system = c.system[0].text;
  for (const t of c.tools ?? []) delete t.cache_control;
  for (const m of c.messages ?? []) if (Array.isArray(m.content)) { for (const blk of m.content) delete blk.cache_control; if (m.content.length === 1 && m.content[0].type === 'text' && Object.keys(m.content[0]).length === 2) m.content = m.content[0].text; }
  return c; };

await provesAsync({ claim: ['CACHE-WIRE', 'eco.standard_path_preserved'], id: 'v6832.c1.off_advisory_wire_identical_to_baseline', evidence: ['wire-request', 'production-callsite'], sourceRef: 'sendClaudeMessage → planAnthropicCache (mode off/advisory) → inferenceFetch body' }, async () => {
  assert.equal(createHash('sha256').update(goldenText).digest('hex'), '21ffd17842b63fc7d5d775a74bedbff1ef0983f767e95a99c630a874e08ecded');
  for (const mode of ['off', 'advisory'] as const) {
    setEconomicsOptimization(mode);
    assert.deepEqual(bodiesOf(await captureClaudeWires()), golden, `${mode}: wire must equal the golden byte-for-byte`);
  }
});

setEconomicsOptimization('apply');
const applied = await captureClaudeWires();
const offTraces = getRequestTrace().filter(t => t.surface === 'wire-capture');
await provesAsync({ claim: ['CACHE-WIRE'], id: 'v6832.c1.apply_marks_only_when_reuse_expected', evidence: ['wire-request', 'production-callsite'], sourceRef: 'sendClaudeMessage → planAnthropicCache (apply)' }, async () => {
  const b = bodiesOf(applied) as Record<string, any[]>;
  assert.equal(markers(b['one-shot-short']), 0, 'short one-shot: unchanged');
  assert.equal(markers(b['one-shot-long-system']), 0, 'a lone write with no expected reuse costs more than it saves: unchanged');
  const [r0, r1] = b['tool-loop-long-system'];
  assert.equal(r0.system[0].cache_control.type, 'ephemeral', 'round 0 marks the stable tools+system prefix');
  assert.ok(r0.messages.at(-1).content.at(-1).cache_control, 'and the newest message');
  assert.equal(markers(r1), 2, 'round 1 carries exactly two markers — the reused conversation array was not mutated');
  assert.ok(r1.messages.at(-1).content.some((x: any) => x.type === 'tool_result' && x.cache_control), 'the tool result is the newest cacheable block');
  assert.equal(markers(r1.messages.slice(0, -1)), 0, 'no stale markers accumulate on earlier messages');
  const conv = b['conversation-long-system'][0];
  assert.equal(markers(conv), 2, 'continuing conversation: system + newest message');
  for (const [k, list] of Object.entries(b)) list.forEach((body, i) => assert.deepEqual(unmark(body), golden[k][i], `${k}#${i}: the only wire change is the cache markers`));
  for (const list of Object.values(b)) for (const body of list) assert.ok(markers(body) <= 4, 'never above the provider breakpoint limit');
});

proves({ claim: ['CACHE-WIRE', 'PRICE-TRUTH'], id: 'v6832.c1.break_even_from_exact_model_rates', evidence: 'production-behavior', sourceRef: 'cacheWire.anthropicBreakEven ← canonicalTextRates (exact contracts)' }, () => {
  const anthropic = EXACT_MODEL_CONTRACTS.filter(c => c.provider === 'anthropic');
  assert.ok(anthropic.length >= 2);
  for (const c of anthropic) {
    const be = anthropicBreakEven(c.model)!;
    assert.equal(be.inputPerM, c.pricing.input, `${c.model}: input rate is the contract's`);
    assert.equal(be.cacheWritePerM, c.pricing.cacheWrite, `${c.model}: 5-minute write rate is the contract's`);
    assert.equal(be.cacheReadPerM, c.pricing.cachedInput, `${c.model}: read rate is the contract's`);
    const manual = [1, 2, 3, 4, 5].find(r => c.pricing.cacheWrite! + r * c.pricing.cachedInput! < (1 + r) * c.pricing.input) ?? null;
    assert.equal(be.minReuses, manual, `${c.model}: break-even reuse count`);
    /* Opus 5.5: write $5 vs input $4 → one reuse at $0.20 pays back ($5.20 < $8.00). */
  }
  const opus = anthropicBreakEven('claude-opus-5-5')!; assert.equal(opus.writeMultiple, 1.25); assert.equal(opus.readMultiple, 0.05);
  const sonnet = anthropicBreakEven('claude-sonnet-5-5')!; assert.equal(sonnet.writeMultiple, 1.25); assert.equal(sonnet.readMultiple, 0.05);   // v6.8.8 Gate 0 (issue 52): $0.10 on $2, Anthropic's pricing table read 2026-11-19
  assert.equal(anthropicBreakEven('claude-unpublished-x'), null, 'no published cache rates → no plan');
  const body = { model: 'claude-unpublished-x', system: LONG_SYSTEM, messages: [{ role: 'user', content: 'x' }] };
  const p = planAnthropicCache({ model: 'claude-unpublished-x', body, mode: 'apply', expectedReuses: 1 });
  assert.equal(p.apply, false); assert.equal(p.body, body, 'unchanged by identity'); assert.match(p.reason, /not published/);
  const shortSys = planAnthropicCache({ model: 'claude-sonnet-5-5', body: { system: 'short', messages: [{ role: 'user', content: 'x' }] }, mode: 'apply', expectedReuses: 1 });
  assert.equal(shortSys.apply, false); assert.match(shortSys.reason, new RegExp(`${ANTHROPIC_MIN_CACHE_PREFIX_TOKENS}-token`));
  const weird = planAnthropicCache({ model: 'claude-sonnet-5-5', body: { system: LONG_SYSTEM, messages: null as never, tools: 'bad' as never }, mode: 'apply', expectedReuses: 1 });
  assert.ok(weird.apply === false || markers(weird.body) <= 4, 'malformed input never throws');
});

proves({ claim: ['CACHE-WIRE', 'LEDGER-PARITY', 'eco.hub_operates_regardless'], id: 'v6832.c1.receipts_and_admission_truth', evidence: ['production-behavior', 'wire-request'], sourceRef: 'Claude usage parser → settleInferenceResponse economics; broker admission bound' }, () => {
  const loop = applied['tool-loop-long-system'].receipt as any;
  assert.equal(loop.cachedInputTokens, 1700, 'provider-reported reads only'); assert.equal(loop.cacheWriteTokens, 1760, 'provider-reported writes only');
  const traces = getRequestTrace().filter(t => t.surface === 'wire-capture' && t.usage?.economics);
  const marked = traces.filter(t => /explicit 5-minute cache/.test(t.usage!.economics!.cacheDecision ?? ''));
  assert.equal(marked.length, 3, 'the cache decision is recorded on exactly the marked requests (loop rounds 1–2, conversation)');
  assert.ok(traces.filter(t => !marked.includes(t)).every(t => t.usage!.economics!.cacheDecision === undefined), 'unmarked requests carry no cache decision');
  assert.ok(marked.every(t => t.usage!.economics!.processingModeRequested === 'standard · explicit-cache 5m'));
  const r0 = marked.find(t => (t.usage?.cacheWriteTokens ?? 0) === 1700)!;
  const c = EXACT_MODEL_CONTRACTS.find(x => x.model === 'claude-sonnet-5-5')!.pricing;
  const e = r0.usage!.economics!;
  assert.ok(Math.abs(e.cacheWritePremiumUsd! - 1700 * (c.cacheWrite! - c.input) / 1e6) < 1e-12, 'write premium = writes × (write − input) at contract rates');
  assert.ok(e.derivedComparativeBenefitUsd! < 0, 'a write-only round is a negative derived benefit, shown honestly');
  assert.equal(e.providerConfirmedDiscountUsd, undefined, 'never provider-confirmed');
  const r1 = marked.find(t => (t.usage?.cachedInputTokens ?? 0) === 1700)!;
  assert.ok(Math.abs(r1.usage!.economics!.cacheReadDeltaUsd! - 1700 * (c.cachedInput! - c.input) / 1e6) < 1e-12, 'read delta at contract rates');
  void offTraces;
  assert.equal(strategyFor(laneFor('anthropic', '/anthropic/v1/messages'), 'explicit-cache').status, 'IMPLEMENTED_DETERMINISTIC');
  assert.notEqual(strategyFor(laneFor('anthropic', '/anthropic/v1/messages'), 'batch').status, 'OBSERVED_PROVIDER_LIVE', 'no lane is provider-live without an owner-authorized live run');
});
await provesAsync({ claim: ['CACHE-WIRE', 'eco.hub_operates_regardless', 'PRICE-TRUTH'], id: 'v6832.c1.hard_stop_reserves_no_discount', evidence: ['production-behavior', 'wire-request'], sourceRef: 'inferenceFetch textAdmissionEnvelope on the TRANSMITTED (cache-marked) body; durable reservation' }, async () => {
  const reserved = async (mode: 'off' | 'apply', tag: string) => {
    setEconomicsOptimization(mode);
    const w = await captureClaudeWires('claude-sonnet-5-5', { id: `c1-hard-${tag}`, ceilingUsd: 1, mode: 'hard' });
    const rows = getRequestTrace().filter(t => t.surface === 'wire-capture-budgeted' && t.budgetId?.startsWith(`c1-hard-${tag}`));
    return { w, rows };
  };
  const off = await reserved('off', 'off'), on = await reserved('apply', 'on');
  assert.equal(off.rows.length, on.rows.length, 'same dispatches with and without cache markers');
  for (let i = 0; i < off.rows.length; i++) {
    const a = off.rows[i], b = on.rows[i];
    assert.equal(a.status, b.status, 'same admission outcome');
    assert.ok((b.reservedUsd ?? 0) >= (a.reservedUsd ?? 0), `request ${i}: cache-marked wire reserves ≥ the standard wire (${b.reservedUsd} ≥ ${a.reservedUsd}) — no speculative discount`);
    if (b.usage?.usd != null && b.reservedUsd) assert.ok(b.usage.usd <= b.reservedUsd + 1e-12, `request ${i}: settled ${b.usage.usd} within the admitted bound ${b.reservedUsd}`);
  }
  assert.ok(on.rows.some(r => (r.reservedUsd ?? 0) > 0), 'reservations were really taken under Hard Stop');
});
setEconomicsOptimization('advisory');
finishEvidenceSuite('v6.8.3.2 Gate C1 — explicit Anthropic cache wire, break-even and receipts · $0');
