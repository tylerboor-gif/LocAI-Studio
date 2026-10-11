import { useEffect, useState } from 'react';
import { postureCopy, selectedPosture, spendSummary, type SpendMode, type SpendPosture } from '../utils/spendPosture';
import { budgetSnapshot, type BudgetRef } from '../utils/inferenceBroker';
import { subscribeBudgets } from '../utils/durableBudget';

/* ── v6.8.2.2 Lane B — ONE COMPACT SPEND CONTROL ─────────────────────────────────────────────────────────────
     Spend target  $1.00   [Advisory | Hard Stop]
     Known $0.40 · Reserved $0.06 · Unresolved: 1 request  [?]
   One target + one explicit mode. The live line is a projection of the shared durable ledger for the current
   continuation — known, held and unresolved side by side; unresolved is never shown as $0. Changing the posture
   affects FUTURE requests only. Not a finance cockpit: drill-down stays in the receipt and the Global Ledger. */
const usd = (n: number) => `$${n.toFixed(n !== 0 && Math.abs(n) < 0.01 ? 4 : 2)}`;
export function SpendTargetControl({ posture, onChange, budget, compact }: {
  posture: SpendPosture; onChange?: (next: SpendPosture) => void; budget?: BudgetRef | null; compact?: boolean;
}) {
  const [, tick] = useState(0);
  useEffect(() => subscribeBudgets(() => tick(n => n + 1)), []);
  const copy = postureCopy(posture);
  const summary = spendSummary(posture, budget ? budgetSnapshot(budget) : undefined);
  const setMode = (mode: SpendMode) => { if (mode !== posture.mode) onChange?.(selectedPosture(mode, posture.targetUsd)); };
  const unknownTitle = summary.unknownRequests.map(r => `${r.provider} ${r.model} · ${r.stage} · ${r.requestId.slice(0, 8)}: ${r.basis}`).join('\n');
  return (
    <section className="spend-target" data-spend-target data-spend-mode={posture.mode} data-spend-origin={posture.origin} aria-label="Spend target">
      <div className="spend-target-row">
        <span className="spend-target-label">Spend target</span>
        {onChange && !compact ? (
          <label className="spend-target-amount">$<input type="number" min={0} max={50} step={0.01} value={posture.targetUsd} aria-label="Spend target in US dollars"
            onChange={e => { const v = Number(e.target.value); if (Number.isFinite(v) && v >= 0) onChange({ ...selectedPosture(posture.mode, v), ...(posture.origin === 'legacy-hard' && posture.mode === 'hard' ? { origin: 'legacy-hard' as const, confirmedAt: undefined } : {}) }); }} /></label>
        ) : <strong data-spend-target-usd>{usd(posture.targetUsd)}</strong>}
        <span className="locai-pill-group" role="radiogroup" aria-label="Spending posture">
          {(['advisory', 'hard'] as const).map(m => (
            <button key={m} type="button" role="radio" aria-checked={posture.mode === m} className={`locai-pill${posture.mode === m ? ' on' : ''}`}
              data-spend-mode-option={m} disabled={!onChange} onClick={() => setMode(m)}>{m === 'advisory' ? 'Advisory' : copy.label.startsWith('Hard') && posture.mode === 'hard' ? copy.label : 'Hard Stop'}</button>
          ))}
        </span>
      </div>
      <div className="spend-target-live" role="status" data-spend-live>
        Known {usd(summary.knownUsd)} (reported {usd(summary.reportedUsd)} · derived {usd(summary.derivedUsd)}{summary.otherKnownUsd>0 ? ` · prior/other ${usd(summary.otherKnownUsd)}` : ''}) · Reserved {usd(summary.reservedUsd)} · Bounded unresolved {usd(summary.boundedUnresolvedUsd)}
        {' · '}<span data-spend-unresolved={summary.unknownCount} title={unknownTitle || undefined}>Unresolved: {summary.unknownCount + summary.boundedUnresolvedCount ? `${summary.unknownCount + summary.boundedUnresolvedCount} request${summary.unknownCount + summary.boundedUnresolvedCount === 1 ? '' : 's'} (${summary.unknownCount} unbounded)` : 'none'}</span>
        {summary.mode === 'hard' && summary.hardHeadroomUsd != null ? <> · Headroom {usd(summary.hardHeadroomUsd)}</> : null}
        {summary.crossed && summary.mode === 'advisory' ? <> · <b data-spend-crossed>target passed</b></> : null}
      </div>
      {!compact && <p className="spend-target-copy" data-spend-copy>{copy.summary}</p>}
      {copy.inherited && <p className="spend-target-copy" data-spend-inherited><b>Inherited Hard Stop.</b> {copy.inherited}</p>}
    </section>
  );
}
