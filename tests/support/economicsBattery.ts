// v6.8.3.2 Gate B1 — the protected optimization-OFF reference.
//
// Runs the STANDARD economic path (broker admission → wire → settlement →
// durable budget → trace → ledger projection, plus the pure estimators the
// surfaces show) through deterministic fixtures and returns a normalized,
// JSON-comparable record. Uses ONLY APIs that exist in v6.8.3.1, so the same
// file generates the golden on the untouched baseline and verifies the
// candidate. Random ids/timestamps are normalized by first appearance so
// identity and lineage RELATIONS are compared, not random values.
//
// `OPTIMIZER_DIAGNOSTIC_KEYS` are the only additive fields a later version may
// add to these records; everything else must be byte-identical.
import { inferenceFetch, settleInferenceResponse, budgetSnapshot, estimateTextRequestUsd, rememberBilledContinuation } from '../../src/utils/inferenceBroker';
import { hydrateBudgets, forgetBudgetProjection } from '../../src/utils/durableBudget';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { billingReceiptFields, combineBillingReceipts } from '../../src/utils/billingReceipt';
import { textAdmissionEnvelope, knownTextRequestUsd, unboundedHostedTools } from '../../src/utils/billingEnvelope';
import { boundedExecutionWire } from '../../src/utils/executionReservation';
import { cacheUsageDetails, frontierUsageCost } from '../../src/utils/frontierBilling';
import { exactRates, canonicalTextRates } from '../../src/utils/exactPricing';
import { roundtableSeatEconomics } from '../../src/utils/roundtableAdmission';
import { estimateTaskTyped, estimateTurn } from '../../src/utils/hubCost';
import { EXACT_MODEL_CONTRACTS } from '../../src/data/exactModelContracts';
import type { UsageReceipt } from '../../src/utils/requestTrace';

/** Additive optimizer/savings diagnostics (v6.8.3.2+). Stripped before comparison — nothing else may differ. */
export const OPTIMIZER_DIAGNOSTIC_KEYS = new Set([
  'economics', 'cacheHitPercent', 'cacheSavedUsd', 'processingModeRequested', 'processingModeConfirmed', 'optimizationEligibility',
  'eligibilitySourceAsOf', 'standardComparableUsd', 'optimizedDerivedUsd', 'projectedBenefitUsd', 'derivedComparativeBenefitUsd',
  'providerConfirmedDiscountUsd', 'savingsConfidence', 'unknownCostDimensions', 'cacheStrategy', 'apiFamily', 'rateSnapshotId',
]);

export function normalize(value: unknown): unknown {
  const ids = new Map<string, string>();
  const idOf = (s: string) => { if (!ids.has(s)) ids.set(s, `ID${ids.size}`); return ids.get(s)!; };
  const walk = (v: unknown, key?: string): unknown => {
    if (Array.isArray(v)) return v.map(x => walk(x));
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v as object).sort()) {
        if (OPTIMIZER_DIAGNOSTIC_KEYS.has(k)) continue;
        const x = (v as Record<string, unknown>)[k];
        if (x === undefined) continue;
        out[k] = walk(x, k);
      }
      return out;
    }
    if (typeof v === 'number') {
      if (key && /(^at$|At$|^createdAt|^updatedAt|finishedAt|Ms$)/.test(key) && v > 1e9) return 'T';
      return Number.isInteger(v) ? v : Number(v.toPrecision(12));
    }
    if (typeof v === 'string') {
      return v
        .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, m => idOf(m))
        .replace(/\b1[0-9]{12}-[a-z0-9]{4,6}\b/g, m => idOf(m))
        .replace(/\btr-[a-z0-9-]{6,}\b/g, m => idOf(m));
    }
    return v;
  };
  return walk(value);
}

type Body = Record<string, unknown>;
const pick = (o: Record<string, unknown> | undefined, keys: string[]) => o ? Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]])) : undefined;

export async function runEconomicsBattery(ns: string, hooks: { beforeEach?: () => void; historicalModels?: string[] } = {}): Promise<Record<string, unknown>> {
  const sent: Array<{ url: string; body: unknown }> = [];
  let mode: 'ok' | 'throw' | 'http500' = 'ok';
  const oldFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(input), body: typeof init?.body === 'string' ? JSON.parse(init.body) : null });
    if (mode === 'throw') throw new TypeError('fixture network lost');
    if (mode === 'http500') return new Response('{}', { status: 500 });
    return Response.json({});
  }) as typeof fetch;

  const out: Record<string, unknown> = {};
  const scenario = async (name: string, budget: Record<string, unknown>, steps: Array<{ provider: string; model: string; url: string; body: Body; settle?: UsageReceipt; net?: typeof mode; kind?: string; action?: string; surface?: string }>) => {
    hooks.beforeEach?.();
    const log: unknown[] = [];
    for (const [i, s] of steps.entries()) {
      const before = sent.length;
      mode = s.net ?? 'ok';
      const meta = { actionId: s.action ?? `${ns}:${name}`, surface: s.surface ?? 'battery', provider: s.provider, model: s.model, kind: s.kind ?? 'initial', budget, estimatedCostUsd: null, attempt: i + 1 } as never;
      try {
        const res = await inferenceFetch(meta, s.url, { method: 'POST', body: JSON.stringify(s.body) });
        const receipt: UsageReceipt | undefined = s.settle ? JSON.parse(JSON.stringify(s.settle)) : undefined;
        if (receipt) settleInferenceResponse(res, receipt);
        log.push({ step: i, dispatched: sent.length - before, wire: sent.slice(before).map(x => x.body), receipt, ledger: receipt ? billingReceiptFields(receipt) : undefined, withheld: (res as unknown as { locaiWithheldHostedTools?: string[] }).locaiWithheldHostedTools });
      } catch (e) {
        const err = e as { name?: string; message?: string; refusalScope?: string; scope?: string };
        log.push({ step: i, dispatched: sent.length - before, error: { name: err.name, message: err.message, refusalScope: err.refusalScope } });
      }
    }
    mode = 'ok';
    await hydrateBudgets([budget] as never);
    forgetBudgetProjection(String(budget.id));
    await hydrateBudgets([budget] as never);
    const snap = budgetSnapshot(budget as never);
    const snapshot = { ...pick(snap as never, ['settledKnownUsd', 'activeReservationUsd', 'unresolvedExposureUsd', 'unresolvedEstimatedUsd', 'unresolvedCount', 'blockingUnresolvedCount', 'boundedExposureUsd', 'remainingUsd', 'ceilingMode']),
      requests: snap.requests.map(r => ({ ...pick(r as never, ['state', 'stage', 'provider', 'model', 'reservedUsd', 'knownUsd', 'confidence', 'receiptSource', 'unknownAuthorized']), exposure: pick(r.exposure as never, ['classification', 'amountUsd', 'components', 'basis']), usage: r.usage })) };
    const traces = getRequestTrace().filter(t => t.actionId.startsWith(`${ns}:${name}`)).map(t => pick(t as never, ['status', 'kind', 'attempt', 'provider', 'model', 'endpoint', 'surface', 'reservedUsd', 'budgetCeilingUsd', 'budgets', 'note', 'error', 'usage', 'economicRequestId']));
    out[name] = { log, snapshot, traces };
  };

  const id = (s: string) => `${ns}-${s}`;
  const responses = (model: string, text: string, extra: Body = {}) => ({ model, input: [{ role: 'user', content: text }], max_output_tokens: 512, ...extra });
  const chat = (model: string, text: string, max = 256) => ({ model, messages: [{ role: 'user', content: text }], max_completion_tokens: max });
  const claude = (model: string, text: string) => ({ model, max_tokens: 512, system: 'You are a careful assistant. '.repeat(40), messages: [{ role: 'user', content: text }] });

  await scenario('hub-hard-known-cached', { id: `hub:${id('job')}`, ceilingUsd: 5 }, [
    { provider: 'openai', model: 'gpt-6-sol', url: '/openai/v1/responses', body: responses('gpt-6-sol', 'plan the work'), kind: 'planning',
      settle: { inputTokens: 2000, cachedInputTokens: 1200, outputTokens: 300, usd: 0.0055, confidence: 'derived', source: 'fixture usage × canonical rate', serviceTier: 'default' } },
    { provider: 'openai', model: 'gpt-6-sol', url: '/openai/v1/responses', body: responses('gpt-6-sol', 'do the work', { previous_response_id: 'resp_fixture' }), kind: 'worker',
      settle: { inputTokens: 900, outputTokens: 400, usd: 0.0058, confidence: 'actual', source: 'provider reported' } },
  ]);
  await scenario('hub-near-cap-refused', { id: `hub:${id('tight')}`, ceilingUsd: 0.00001 }, [
    { provider: 'openai', model: 'gpt-6-sol', url: '/openai/v1/responses', body: responses('gpt-6-sol', 'too expensive for this wallet') },
  ]);
  await scenario('roundtable-advisory-crossed', { id: id('rt-adv'), mode: 'advisory', ceilingUsd: 0.000001 }, [
    { provider: 'kimi', model: 'kimi-k3', url: '/kimi/v1/chat/completions', body: chat('kimi-k3', 'seat one'), surface: 'roundtable', settle: { usd: 0.01, confidence: 'actual', source: 'provider' } },
    { provider: 'kimi', model: 'kimi-k3', url: '/kimi/v1/chat/completions', body: chat('kimi-k3', 'seat one again, different'), surface: 'roundtable', settle: { usd: 0.01, confidence: 'actual', source: 'provider' } },
  ]);
  await scenario('roundtable-hard-unknown-seat', { id: id('rt-hard'), mode: 'hard', ceilingUsd: 1 }, [
    { provider: 'zai', model: 'glm-5.3-flash', url: '/zai/v1/chat/completions', body: { model: 'glm-5.3-flash', messages: [{ role: 'user', content: 'x' }], max_tokens: 256 }, surface: 'roundtable', action: `${ns}:roundtable-hard-unknown-seat:glm` },
    { provider: 'kimi', model: 'kimi-k3', url: '/kimi/v1/chat/completions', body: chat('kimi-k3', 'other seat continues'), surface: 'roundtable', action: `${ns}:roundtable-hard-unknown-seat:kimi`, settle: { usd: 0.002, confidence: 'actual', source: 'provider' } },
  ]);
  await scenario('advisory-unknown-base-authorized', { id: id('unknown-ok'), mode: 'advisory', ceilingUsd: 1, allowUnknownPricing: true }, [
    { provider: 'zai', model: 'glm-5.3-flash', url: '/zai/v1/chat/completions', body: { model: 'glm-5.3-flash', messages: [{ role: 'user', content: 'y' }], max_tokens: 256 }, settle: { confidence: 'unknown', source: 'usage absent' } },
  ]);
  await scenario('hosted-tools-strict', { id: id('tools'), ceilingUsd: 2 }, [
    { provider: 'xai', model: 'grok-4.7', url: '/xai/v1/responses', body: responses('grok-4.7', 'search the web', { tools: [{ type: 'web_search' }, { type: 'x_search' }] }), settle: { inputTokens: 100, outputTokens: 50, usd: 0.0005, confidence: 'derived', source: 'fixture' } },
  ]);
  await scenario('hosted-tools-permitted', { id: id('tools-ok'), ceilingUsd: 2, allowUnresolvedHostedTools: true }, [
    { provider: 'xai', model: 'grok-4.7', url: '/xai/v1/responses', body: responses('grok-4.7', 'search the web', { tools: [{ type: 'web_search' }, { type: 'x_search' }] }), settle: { inputTokens: 100, outputTokens: 50, usd: 0.0005, confidence: 'derived', source: 'fixture' } },
  ]);
  await scenario('network-lost-no-resend', { id: `hub:${id('net')}`, ceilingUsd: 3 }, [
    { provider: 'openai', model: 'gpt-6-luna', url: '/openai/v1/responses', body: responses('gpt-6-luna', 'lost'), net: 'throw' },
    { provider: 'openai', model: 'gpt-6-luna', url: '/openai/v1/responses', body: responses('gpt-6-luna', 'lost') },
  ]);
  await scenario('http-500-unresolved', { id: id('h500'), mode: 'hard', ceilingUsd: 3 }, [
    { provider: 'openai', model: 'gpt-6-luna', url: '/openai/v1/responses', body: responses('gpt-6-luna', 'server error'), net: 'http500' },
  ]);
  await scenario('anthropic-cache-write-premium', { id: `hub:${id('claude')}`, ceilingUsd: 3 }, [
    { provider: 'anthropic', model: 'claude-sonnet-5-5', url: '/anthropic/v1/messages', body: claude('claude-sonnet-5-5', 'first turn writes cache'),
      settle: { inputTokens: 3000, cacheWriteTokens: 2500, outputTokens: 200, usd: 0.008, confidence: 'derived', source: 'fixture' } },
    { provider: 'anthropic', model: 'claude-sonnet-5-5', url: '/anthropic/v1/messages', body: claude('claude-sonnet-5-5', 'second turn reads cache'),
      settle: { inputTokens: 3000, cachedInputTokens: 2500, outputTokens: 200, usd: 0.0035, confidence: 'derived', source: 'fixture' } },
  ]);
  rememberBilledContinuation('openai', 'gpt-6-sol', 'resp_battery', 4000, 500);
  await scenario('continuation-retained', { id: `hub:${id('cont')}`, ceilingUsd: 3 }, [
    { provider: 'openai', model: 'gpt-6-sol', url: '/openai/v1/responses', body: responses('gpt-6-sol', 'tool result follow-up', { previous_response_id: 'resp_battery' }), kind: 'tool-continuation', settle: { inputTokens: 4100, outputTokens: 120, usd: 0.009, confidence: 'derived', source: 'fixture' } },
  ]);
  globalThis.fetch = oldFetch;

  // ── pure estimators and price authority the surfaces display ──────────────
  const bodies: Array<[string, string, Body]> = [
    ['openai', 'gpt-6-sol', responses('gpt-6-sol', 'a'.repeat(5000))],
    ['openai', 'gpt-6.1-sol', responses('gpt-6.1-sol', 'b'.repeat(1_200_000))],
    ['anthropic', 'claude-opus-5-5', claude('claude-opus-5-5', 'c')],
    ['xai', 'grok-4.7', responses('grok-4.7', 'd', { tools: [{ type: 'web_search' }] })],
    ['kimi', 'kimi-k3', chat('kimi-k3', 'e')],
    ['zai', 'glm-5.3-flash', { model: 'glm-5.3-flash', messages: [{ role: 'user', content: 'f' }], max_tokens: 100 }],
    ['deepseek', 'deepseek-v4', chat('deepseek-v4', 'g')],
    ['gemini', 'gemini-3.5-flash', { model: 'gemini-3.5-flash', input: 'h', generation_config: { max_output_tokens: 200 } }],
  ];
  out.admission = bodies.map(([p, m, b]) => ({ p, m, envelope: textAdmissionEnvelope(p, m, b), known: knownTextRequestUsd(p, m, b), tools: unboundedHostedTools(p, b) }));
  out.executionWire = [boundedExecutionWire('xai', 'grok-4.7', responses('grok-4.7', 'run code', { tools: [{ type: 'code_interpreter' }] }))];
  out.estimateText = [estimateTextRequestUsd({ inputChars: 4000, maxOutputTokens: 1000, rate: [2, 10] }), estimateTextRequestUsd({ inputChars: 4000, maxOutputTokens: 1000, rate: null }), estimateTextRequestUsd({ inputChars: 400_000, maxOutputTokens: 8000, rate: [2, 10], inputMultiplier: 2, outputMultiplier: 1.5 })];
  out.roundtable = roundtableSeatEconomics([
    { speaker: 'gpt', model: 'gpt-6-sol', outputAllowance: 1200 }, { speaker: 'anthropic', model: 'claude-sonnet-5-5', outputAllowance: 1200 },
    { speaker: 'kimi', model: 'kimi-k3', outputAllowance: 800, tools: { web: true } as never }, { speaker: 'zai', model: 'glm-5.3-flash', outputAllowance: 800 },
  ] as never, 'Debate the best architecture for an offline-first notes app. '.repeat(30));
  out.hubTasks = [['gpt', 'gpt-6-sol'], ['anthropic', 'claude-sonnet-5-5'], ['kimi', 'kimi-k3'], ['zai', 'glm-5.3-flash'], ['gemini', 'gemini-3.5-flash']].map(([p, m]) => ({ p, m,
    typed: estimateTaskTyped({ provider: p as never, model: m, promptChars: 6000, fileChars: 20000, rounds: 3 }), turn: estimateTurn(p as never, m, 8000, 1500) }));
  const historicalContracts=hooks.historicalModels?hooks.historicalModels.map(model=>{
    const contract=EXACT_MODEL_CONTRACTS.find(c=>c.model===model);if(!contract)throw new Error(`Historical economic model missing: ${model}`);return contract;
  }):EXACT_MODEL_CONTRACTS;
  out.rates = historicalContracts.flatMap(c => [{}, { batch: true }, { flex: true }, { fast: true }, { fast: true, batch: true }].map(mode => ({ m: c.model, mode, r: exactRates(c.provider, c.model, 1000, mode) && (() => { const r = exactRates(c.provider, c.model, 1000, mode)!; return r.ok ? { ok: true, rates: r.rates } : { ok: false, reason: r.reason }; })() })));
  out.canonical = [['gemini', 'gemini-3.5-flash'], ['kimi', 'kimi-k3'], ['deepseek', 'deepseek-v4'], ['zai', 'glm-5.3-flash'], ['alibaba', 'qwen3.7-max'], ['openai', 'gpt-6-luna']].map(([p, m]) => ({ p, m, r: canonicalTextRates(p, m, 1000)?.rates ?? null, batch: canonicalTextRates(p, m, 1000, { batch: true })?.rates ?? null }));
  const u = (o: Partial<UsageReceipt>): UsageReceipt => ({ confidence: 'derived', ...o });
  out.frontier = [
    frontierUsageCost('anthropic', 'claude-sonnet-5-5', { inputTokens: 3000, cacheWriteTokens: 2500, outputTokens: 200 }),
    frontierUsageCost('anthropic', 'claude-sonnet-5-5', { inputTokens: 3000, cachedInputTokens: 2500, outputTokens: 200, serviceTier: 'batch' }),
    frontierUsageCost('openai', 'gpt-6-sol', { inputTokens: 10_000, cachedInputTokens: 8000, outputTokens: 500, serviceTier: 'flex' }),
    frontierUsageCost('openai', 'gpt-6-sol', { inputTokens: 10_000, outputTokens: 500, serviceTier: 'priority' }),
    cacheUsageDetails('anthropic', 'claude-sonnet-5-5', u({ inputTokens: 3000, cacheWriteTokens: 2500, outputTokens: 200 })),
    cacheUsageDetails('openai', 'gpt-6-sol', u({ inputTokens: 10_000, cachedInputTokens: 8000, outputTokens: 500 })),
  ];
  const receipts: UsageReceipt[] = [
    u({ inputTokens: 1000, cachedInputTokens: 600, outputTokens: 100, usd: 0.002, confidence: 'derived', billing: { derivedUsd: 0.002, pricingConfidence: 'derived', modelUsd: 0.002 } }),
    u({ inputTokens: 500, outputTokens: 50, usd: 0.001, confidence: 'actual', billing: { providerReportedUsd: 0.001, pricingConfidence: 'actual', toolUsd: 0.0002 } }),
    u({ inputTokens: 200, confidence: 'unknown', billing: { pricingConfidence: 'unknown' } }),
  ];
  out.combine = [combineBillingReceipts(receipts.slice(0, 2)), combineBillingReceipts(receipts), combineBillingReceipts([])];
  out.ledgerProjection = receipts.map(r => billingReceiptFields(r));
  return normalize(out) as Record<string, unknown>;
}
