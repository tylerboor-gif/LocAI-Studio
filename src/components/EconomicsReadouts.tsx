// ── EconomicsReadouts (v6.8.3.2 Gate B4) — compact, inspectable economics in EXISTING surfaces ──
// One Spend line (expandable), Published Pricing mode labels, and the Request Trace waterfall. No fifth
// dashboard, no queue button for a lane that is not implemented, no savings blocker anywhere. Derived
// benefit is labelled derived; unknown is "partly unknown", never $0; negative benefit is shown plainly.
import { useState } from 'react';
import { ledgerSurfaceName, type LedgerRow } from '../utils/ledger';
import { publishedModeLabels, getEconomicsOptimization, setEconomicsOptimization, type EconomicsOptimizationMode, type ReceiptEconomics } from '../utils/executionEconomics';
import { fmtUsd } from '../utils/hubCost';

const signed = (n: number) => (n < 0 ? `−${fmtUsd(-n)}` : fmtUsd(n));

export interface SavingsSummary {
  rows: number; knownSpendUsd: number;
  /** Sum over rows whose economics are fully derived. */
  derivedBenefitUsd: number; derivedRows: number;
  cacheReadUsd: number; cacheWritePremiumUsd: number; modeDeltaUsd: number;
  /** Only discounts a PROVIDER itself reported — never derived. null = none reported. */
  providerConfirmedUsd: number | null;
  /** Paid rows with no savings record (historical rows included) or partial/unknown economics. */
  unknownRows: number; localRows: number;
  byModel: Array<{ key: string; benefitUsd: number; rows: number; unknown: number }>;
}

/** Pure projection over durable ledger rows. Historical rows without economics count as unknown — never backfilled. */
export function ledgerSavingsSummary(rows: LedgerRow[], filter: { space?: string; provider?: string } = {}): SavingsSummary {
  const xs = rows.filter(r => (!filter.space || r.space === filter.space) && (!filter.provider || r.provider === filter.provider));
  const s: SavingsSummary = { rows: xs.length, knownSpendUsd: 0, derivedBenefitUsd: 0, derivedRows: 0, cacheReadUsd: 0, cacheWritePremiumUsd: 0, modeDeltaUsd: 0, unknownRows: 0, localRows: 0, byModel: [], providerConfirmedUsd: null };
  const by = new Map<string, { benefitUsd: number; rows: number; unknown: number }>();
  for (const r of xs) {
    if (r.spendClassification !== 'unknown') s.knownSpendUsd += r.usd;
    const e: ReceiptEconomics | undefined = r.economics;
    const key = `${r.provider} ${r.model ?? ''}`.trim();
    const m = by.get(key) ?? { benefitUsd: 0, rows: 0, unknown: 0 }; m.rows++;
    if (typeof e?.providerConfirmedDiscountUsd === 'number') s.providerConfirmedUsd = (s.providerConfirmedUsd ?? 0) + e.providerConfirmedDiscountUsd;
    if (e?.savingsConfidence === 'not-applicable') { s.localRows++; }
    else if (e?.savingsConfidence === 'derived' && typeof e.derivedComparativeBenefitUsd === 'number') {
      s.derivedRows++; s.derivedBenefitUsd += e.derivedComparativeBenefitUsd; m.benefitUsd += e.derivedComparativeBenefitUsd;
      s.cacheReadUsd += -(e.cacheReadDeltaUsd ?? 0); s.cacheWritePremiumUsd += e.cacheWritePremiumUsd ?? 0; s.modeDeltaUsd += -(e.modePriceDeltaUsd ?? 0);
    } else { s.unknownRows++; m.unknown++; }
    by.set(key, m);
  }
  s.byModel = [...by.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => Math.abs(b.benefitUsd) - Math.abs(a.benefitUsd)).slice(0, 8);
  return s;
}

/** Spend view: ONE compact line; click expands the breakdown. */
export function SavingsStrip({ rows }: { rows: LedgerRow[] }) {
  const [space, setSpace] = useState('');
  const [mode, setMode] = useState<EconomicsOptimizationMode>(getEconomicsOptimization());
  const spaces = [...new Set(rows.map(r => r.space))].sort();
  const s = ledgerSavingsSummary(rows, { space: space || undefined });
  const partly = s.unknownRows > 0;
  return (
    <details className="ledger-panel eco-strip" data-economics-strip>
      <summary>
        <span className="hub-kicker">Optimization</span>
        <span data-eco-scope>Recent in-memory receipts · {s.rows} rows · partial history</span>
        <span data-eco-known>{fmtUsd(s.knownSpendUsd)} recorded in this subset</span>
        <span data-eco-benefit title="Derived: same model and usage priced at the standard tier with no cache, minus what the reported mode and cache usage cost. Not a provider-confirmed discount.">
          {s.derivedRows ? `${signed(s.derivedBenefitUsd)} derived comparable benefit` : 'no derived benefit recorded'}
        </span>
        {partly && <span className="eco-unknown" data-eco-partly>partly unknown · {s.unknownRows} request{s.unknownRows === 1 ? '' : 's'} without a savings record</span>}
      </summary>
      <div className="eco-body">
        <div className="hub-fine" data-eco-scope-detail>Bounded in-memory Ledger subset only, not complete persisted history. These readouts have their own Space filter and do not follow Observatory filters. Use the Financial Observatory for historical totals. Derived benefit is not a provider-confirmed discount.</div>
        <label className="hub-field"><span>Space</span><select value={space} onChange={e => setSpace(e.target.value)} data-eco-space>
          <option value="">All spaces</option>{spaces.map(x => <option key={x} value={x}>{ledgerSurfaceName(x)}</option>)}
        </select></label>
        <label className="hub-field" title="Claude's prompt cache is on for conversations in Interact, Projects, Roundtable and the Hub, whatever is chosen here except Off. Off: no prompt cache and no optimizer diagnostics. Advisory (default): eligibility and quotes are shown, nothing else about a request is changed. Apply: only exact-lane strategies LocAI has implemented may change a request, falling back to the unchanged standard request on any doubt. Budgets, Hard Stop and Advisory postures are never affected."><span>Optimizer</span>
          <select value={mode} onChange={e => { const m = e.target.value as EconomicsOptimizationMode; setEconomicsOptimization(m); setMode(m); }} data-eco-optimizer>
            <option value="off">Off (Claude's cache too)</option><option value="advisory">Advisory (Claude's cache only)</option><option value="apply">Apply eligible strategies</option>
          </select></label>
        <dl className="eco-waterfall">
          <div><dt>Cache reads</dt><dd data-eco-cache-read>{signed(s.cacheReadUsd)}</dd></div>
          <div><dt>Cache write premium</dt><dd data-eco-cache-write>{s.cacheWritePremiumUsd ? `−${fmtUsd(s.cacheWritePremiumUsd)}` : fmtUsd(0)}</dd></div>
          <div><dt>Batch / Flex mode</dt><dd data-eco-mode>{signed(s.modeDeltaUsd)}</dd></div>
          <div><dt>Provider-confirmed discount</dt><dd data-eco-confirmed>{s.providerConfirmedUsd == null ? 'none reported' : fmtUsd(s.providerConfirmedUsd)}</dd></div>
          <div><dt>Local ($0 provider API)</dt><dd>{s.localRows} request{s.localRows === 1 ? '' : 's'}</dd></div>
        </dl>
        {s.byModel.length > 0 && <table className="hub-table eco-models"><thead><tr><th>model</th><th>derived benefit</th><th>requests</th><th>no record</th></tr></thead>
          <tbody>{s.byModel.map(m => <tr key={m.key}><td className="hub-ell">{m.key}</td><td>{signed(m.benefitUsd)}</td><td>{m.rows}</td><td>{m.unknown || '—'}</td></tr>)}</tbody></table>}
        <div className="hub-fine">Derived from provider-reported usage × canonical rates. A cache write can cost more than it saves (shown as negative). Rows recorded before v6.8.3.2 carry no savings record and are counted as unknown, never as $0.</div>
      </div>
    </details>
  );
}

const STATUS_TEXT: Record<string, string> = { STANDARD: 'standard', SUPPORTED: 'eligible', IMPLEMENTED_DETERMINISTIC: 'implemented · live pending', OBSERVED_PROVIDER_LIVE: 'observed live', RATE_ONLY: 'rate only', UNVERIFIED: 'unverified', UNSUPPORTED: 'unsupported', NOT_APPLICABLE: 'n/a' };

/** Published Pricing expanded detail: rate ≠ execution support. Labels only — never a Queue button. */
export function ModeEligibilityLabels({ provider, model }: { provider: string; model: string }) {
  const labels = publishedModeLabels(provider, model);
  return (
    <div className="eco-modes" data-mode-eligibility={`${provider}:${model}`}>
      {labels.map(l => (
        <span key={l.strategy} className={`eco-mode is-${l.status.toLowerCase()}`} data-mode={l.strategy} data-mode-status={l.status}
          title={`${l.reason}${l.asOf ? ` · as of ${l.asOf}` : ''}${l.source ? ` · ${l.source}` : ''}`}>
          {l.label} · {STATUS_TEXT[l.status] ?? l.status}{l.rate ? ` · ${l.rate}` : ''}
        </span>
      ))}
      <span className="hub-fine eco-legend" data-mode-legend>Eligible = LocAI can use it on this lane now. Rate only = a published rate LocAI does not dispatch. Unverified/unsupported = no discount claimed.</span>
    </div>
  );
}

/** Request Trace: requested/confirmed mode and the derived waterfall for one request. */
export function TraceEconomics({ e }: { e: ReceiptEconomics }) {
  const parts: string[] = [];
  if (e.standardComparableUsd != null) parts.push(`standard ${fmtUsd(e.standardComparableUsd)}`);
  if (e.modePriceDeltaUsd) parts.push(`mode ${signed(e.modePriceDeltaUsd)}`);
  if (e.cacheReadDeltaUsd) parts.push(`cache reads ${signed(e.cacheReadDeltaUsd)}`);
  if (e.cacheWritePremiumUsd) parts.push(`write premium +${fmtUsd(e.cacheWritePremiumUsd)}`);
  if (e.optimizedDerivedUsd != null) parts.push(`= ${fmtUsd(e.optimizedDerivedUsd)} derived`);
  return (
    <div data-trace-economics={e.lane}>
      <strong>Economics</strong> · {e.lane} · requested {e.processingModeRequested} · confirmed {e.processingModeConfirmed}
      {parts.length ? ` · ${parts.join(' ')}` : ''} · <span title="derived = canonical rate × reported usage; provider-confirmed only when the provider reports it">{e.savingsConfidence}</span>
      {' · '}<span data-trace-confirmed>provider-confirmed discount: {e.providerConfirmedDiscountUsd == null ? 'none reported' : fmtUsd(e.providerConfirmedDiscountUsd)}</span>
      {e.cacheDecision ? <div className="hub-fine" data-trace-cache-decision>Cache: {e.cacheDecision}</div> : null}
      {e.unknownCostDimensions.length ? <div className="hub-fine">Unknown: {e.unknownCostDimensions.join('; ')}</div> : null}
    </div>
  );
}
