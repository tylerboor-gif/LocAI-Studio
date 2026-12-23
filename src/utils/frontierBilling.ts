import { canonicalTextRates, exactCostUsd, type PricingMode } from './exactPricing';
import type { UsageReceipt } from './requestTrace';
import { exactContractFor } from '../data/exactModelContracts';

/** A service-tier receipt is pricing authority, never a request to switch tiers. */
export function processingMode(tier?: string): PricingMode | null {
  if (!tier || tier === 'default' || tier === 'standard') return {};
  // OpenAI's "priority" is the older name of the same tier; Google's Priority is its own. Either is the model's fast rate.
  if (tier === 'fast' || tier === 'priority') return { fast: true };
  if (tier === 'batch') return { batch: true };
  if (tier === 'flex') return { flex: true };
  return null;
}

export function frontierUsageCost(provider: string, model: string, usage: Pick<UsageReceipt, 'inputTokens' | 'outputTokens' | 'cachedInputTokens' | 'cacheWriteTokens' | 'cacheWrite1hTokens' | 'serviceTier'>): number | null | undefined {
  const mode = processingMode(usage.serviceTier);
  const resolved = canonicalTextRates(provider, model, usage.inputTokens ?? 0, mode ?? {});
  if (!resolved) return undefined; // adapter's existing exact non-frontier authority
  if (!mode) return null;
  const r = resolved.rates as import('./exactPricing').ResolvedRates;
  if ((usage.cachedInputTokens && r.cachedInput === undefined)
    || (usage.cacheWriteTokens && r.cacheWrite === undefined)
    || (usage.cacheWrite1hTokens && r.cacheWrite1h === undefined)) return null;
  const input = usage.inputTokens ?? 0;
  if ((usage.cachedInputTokens ?? 0) + (usage.cacheWriteTokens ?? 0) + (usage.cacheWrite1hTokens ?? 0) > input) return null;
  return exactCostUsd(r, { ...usage, inputTokens: input, outputTokens: usage.outputTokens ?? 0 });
}

export function cacheUsageDetails(provider: string, model: string, u: UsageReceipt): Pick<UsageReceipt, 'freshInputTokens' | 'cacheHitPercent' | 'cacheSavedUsd'> {
  if (exactContractFor(provider, model)?.reviewInput && u.confidence === 'unknown') return {};
  const input = u.inputTokens ?? 0, cached = u.cachedInputTokens ?? 0;
  const write = (u.cacheWriteTokens ?? 0) + (u.cacheWrite1hTokens ?? 0);
  const cost = frontierUsageCost(provider, model, u);
  const uncached = frontierUsageCost(provider, model, { ...u, cachedInputTokens: 0, cacheWriteTokens: 0, cacheWrite1hTokens: 0 });
  return { freshInputTokens: Math.max(0, input - cached - write),
    ...(input > 0 ? { cacheHitPercent: 100 * cached / input } : {}),
    ...(typeof cost === 'number' && typeof uncached === 'number' ? { cacheSavedUsd: uncached - cost } : {}) };
}
