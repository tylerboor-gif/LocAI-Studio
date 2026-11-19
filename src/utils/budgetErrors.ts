/** Dependency-free spend errors shared by broker, output and execution admission. */
/* v6.8.2.2 Lane A/B — every refusal states its SCOPE. `request`: only THIS request cannot fit or cannot be bounded;
   other (cheaper / bounded) requests on the same operation remain eligible. `operation`: the strict operation itself
   can no longer guarantee its target (exhausted, or an earlier unbounded charge) — no further request on it should be
   attempted. Callers branch on this field, never on message text. */
export type RefusalScope = 'request' | 'operation';
export class BudgetExceededError extends Error {
  readonly requestSent = false;
  readonly refusalScope: RefusalScope;
  constructor(public remainingUsd: number, public estimatedUsd: number, public ceilingUsd: number, public budgetId: string) {
    super(`This request is estimated at $${estimatedUsd.toFixed(4)}, but only $${Math.max(0, remainingUsd).toFixed(4)} remains under the $${ceilingUsd.toFixed(2)} turn ceiling.`);
    this.name = 'BudgetExceededError';
    /* Nothing (or a sub-cent sliver) left: the operation is exhausted. Otherwise only this request is too large. */
    this.refusalScope = remainingUsd <= 1e-4 ? 'operation' : 'request';
  }
}

export class UnknownPricingBudgetError extends Error {
  readonly requestSent = false;
  readonly refusalScope: RefusalScope;
  /** v6.8.2.1 Lane A — which dimension, that nothing was sent, what resolves it, and what is still held. */
  constructor(public ceilingUsd: number, public budgetId: string, public remainingUsd: number, public unresolvedDimensions: string[]=['model request price unknown'], public detail?: { activeReservationUsd?: number; priorUnresolved?: number; resolution?: string; scope?: RefusalScope; blockingRequests?: Array<{ requestId: string; provider: string; model: string; stage: string }> }) {
    /* v6.8.7.5 Gate 6a — an Advisory wallet enforces no ceiling (its enforced ceiling is 0), so a refusal raised on it used
       to read "cannot guarantee the $0.00 ceiling": a ceiling that does not exist. It now names only the reason. */
    super(`${ceilingUsd > 0 ? `LocAI cannot guarantee the $${ceilingUsd.toFixed(2)} ceiling because` : 'LocAI did not send this request because'} ${unresolvedDimensions.join('; ')}. Request not sent.${detail?.priorUnresolved ? ` ${detail.priorUnresolved} earlier request${detail.priorUnresolved === 1 ? ' has' : 's have'} unreported, unauthorized billing.` : ''}${detail?.activeReservationUsd ? ` $${detail.activeReservationUsd.toFixed(4)} remains reserved by in-flight requests.` : ''} ${detail?.resolution ?? 'Allow Unknown spend for this action, or choose a model/tools with a known price.'}`.trimEnd());
    this.name = 'UnknownPricingBudgetError';
    this.refusalScope = detail?.scope ?? (detail?.priorUnresolved ? 'operation' : 'request');
  }
}

/** The scope of a spend refusal carried by any thrown value (undefined = not a spend refusal). */
export function refusalScopeOf(error: unknown): RefusalScope | undefined {
  const e = error as { requestSent?: unknown; refusalScope?: unknown } | null;
  return e && typeof e === 'object' && e.requestSent === false && (e.refusalScope === 'request' || e.refusalScope === 'operation') ? e.refusalScope : undefined;
}
