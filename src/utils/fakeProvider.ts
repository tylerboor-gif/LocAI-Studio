// ── fakeProvider.ts (v6.2) ──────────────────────────────────────────────────
// A deliberately boring, deterministic $0 test double. A real
// inference server tests the model; this tests LocAI itself. If this harness becomes creative,
// it has failed its job.

import {
  BudgetExceededError, UnknownPricingBudgetError, budgetSnapshot, resetBudget,
  syntheticInference, type BudgetRef,
} from './inferenceBroker';
import { newActionId } from './requestTrace';

export interface SpendIntegrityCheck {
  id: string;
  ok: boolean;
  detail: string;
}

function receipt(usd: number) {
  return {
    inputTokens: 100,
    outputTokens: 20,
    usd,
    confidence: 'actual' as const,
    source: 'deterministic fake provider',
    pricingAsOf: 'synthetic',
  };
}

export async function runSpendIntegritySelfTest(): Promise<SpendIntegrityCheck[]> {
  const out: SpendIntegrityCheck[] = [];
  const actionId = newActionId('diagnostic-fake');

  // 1. One conceptual action can contain distinct paid-looking child requests.
  try {
    const first = await syntheticInference({
      actionId, surface: 'diagnostic-fake', provider: 'local', model: 'Deterministic Dummy',
      endpoint: 'synthetic://initial', kind: 'initial', estimatedCostUsd: 0.01,
      context: [{ source: 'Synthetic prompt', chars: 400 }],
    }, receipt(0));
    await syntheticInference({
      actionId, parentId: first.traceId, surface: 'diagnostic-fake', provider: 'local', model: 'Deterministic Dummy',
      endpoint: 'synthetic://tool-continuation', kind: 'tool-continuation', estimatedCostUsd: 0.01,
      context: [{ source: 'Synthetic tool result', chars: 160 }],
    }, { ...receipt(0), confidence: 'local-zero', source: 'deterministic local continuation' });
    out.push({ id: 'trace-fanout', ok: true, detail: 'One action recorded separate initial + continuation requests.' });
  } catch (e) {
    out.push({ id: 'trace-fanout', ok: false, detail: e instanceof Error ? e.message : String(e) });
  }

  // 2. Unknown pricing must not pass a guaranteed ceiling.
  {
    const budget: BudgetRef = { id: `${actionId}:unknown`, ceilingUsd: 0.05 };
    resetBudget(budget);
    try {
      await syntheticInference({
        actionId, surface: 'diagnostic-fake', provider: 'local', model: 'Unknown Price Dummy',
        kind: 'initial', budget, estimatedCostUsd: null,
      }, { confidence: 'unknown', source: 'synthetic unknown price' });
      out.push({ id: 'unknown-price', ok: false, detail: 'Unknown-priced request incorrectly passed a guaranteed ceiling.' });
    } catch (e) {
      out.push({
        id: 'unknown-price', ok: e instanceof UnknownPricingBudgetError,
        detail: e instanceof UnknownPricingBudgetError ? 'Unknown pricing was blocked before execution.' : String(e),
      });
    } finally { resetBudget(budget); }
  }

  // 3. A request whose conservative reservation exceeds the remaining ceiling is blocked.
  {
    const budget: BudgetRef = { id: `${actionId}:hard`, ceilingUsd: 0.05 };
    resetBudget(budget);
    try {
      await syntheticInference({
        actionId, surface: 'diagnostic-fake', provider: 'local', model: 'Budget Dummy',
        kind: 'initial', budget, estimatedCostUsd: 0.06,
      }, receipt(0.05));
      out.push({ id: 'hard-ceiling', ok: false, detail: 'Over-ceiling request incorrectly executed.' });
    } catch (e) {
      out.push({
        id: 'hard-ceiling', ok: e instanceof BudgetExceededError,
        detail: e instanceof BudgetExceededError ? 'Over-ceiling request was blocked before execution.' : String(e),
      });
    } finally { resetBudget(budget); }
  }

  // 4. Parallel reservations are atomic: the second 7c request cannot share a 10c budget.
  {
    const budget: BudgetRef = { id: `${actionId}:parallel`, ceilingUsd: 0.10 };
    resetBudget(budget);
    const make = () => syntheticInference({
      actionId, surface: 'diagnostic-fake', provider: 'local', model: 'Parallel Dummy',
      kind: 'worker', budget, estimatedCostUsd: 0.07,
    }, receipt(0.06), { delayMs: 25 });
    const [a, b] = await Promise.allSettled([make(), make()]);
    const passed = [a, b].filter(x => x.status === 'fulfilled').length;
    const blocked = [a, b].filter(x => x.status === 'rejected' && x.reason instanceof BudgetExceededError).length;
    const snap = budgetSnapshot(budget);
    out.push({
      id: 'parallel-reservation', ok: passed === 1 && blocked === 1 && snap.committedUsd === 0.06,
      detail: `${passed} executed, ${blocked} blocked; committed $${snap.committedUsd.toFixed(2)} of $0.10.`,
    });
    resetBudget(budget);
  }

  // 5. Provider actual can exceed the estimate; reconciliation preserves truth and
  // the next request sees the resulting overage instead of erasing it.
  {
    const budget: BudgetRef = { id: `${actionId}:reconcile`, ceilingUsd: 0.10 };
    resetBudget(budget);
    try {
      await syntheticInference({
        actionId, surface: 'diagnostic-fake', provider: 'local', model: 'Reconcile Dummy',
        kind: 'initial', budget, estimatedCostUsd: 0.04,
      }, receipt(0.08));
      let blocked = false;
      try {
        await syntheticInference({
          actionId, surface: 'diagnostic-fake', provider: 'local', model: 'Reconcile Dummy',
          kind: 'retry', budget, estimatedCostUsd: 0.03,
        }, receipt(0.02));
      } catch (e) { blocked = e instanceof BudgetExceededError; }
      out.push({ id: 'reconcile-actual', ok: blocked, detail: 'Actual cost replaced reservation; subsequent request saw only the true remaining budget.' });
    } catch (e) {
      out.push({ id: 'reconcile-actual', ok: false, detail: e instanceof Error ? e.message : String(e) });
    } finally { resetBudget(budget); }
  }

  return out;
}
