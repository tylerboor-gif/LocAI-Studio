import {UsageReceiptView} from './UsageReceiptView';
import { DERIVED_WORDS, DERIVED_TITLE } from '../utils/costBasis';
import { ProviderBatchesPanel } from './BatchOffer';
import { TraceEconomics } from './EconomicsReadouts';
import { useEffect, useMemo, useState } from 'react';
import {
  clearRequestTrace, ensureRequestTraceLoaded, getRequestTrace, subscribeRequestTrace,
  type CostConfidence, type RequestTraceRow,
} from '../utils/requestTrace';
import { runSpendIntegritySelfTest, type SpendIntegrityCheck } from '../utils/fakeProvider';

// v6.2 — REQUEST TRACE
// Deliberately keeps payload CONTENT out of persistent diagnostics. The manifest
// records where context came from and how much of it there was; it does not make
// a second copy of a user's prompts, project files, memories, or tool results.

const CONF: Record<CostConfidence, { label: string; title: string }> = {
  actual: { label: 'actual', title: 'Provider reported the billed amount for this request.' },
  derived: { label: DERIVED_WORDS, title: DERIVED_TITLE },
  estimated: { label: 'estimate', title: 'LocAI has an estimate, not a complete billed receipt.' },
  unknown: { label: 'unknown', title: 'LocAI cannot prove the billed amount. Unknown never means free.' },
  'local-zero': { label: '$0 API', title: 'Local execution with no API charge. Compute still happens on this machine.' },
};

function usd(r: RequestTraceRow): number | null {
  const n = r.usage?.usd ?? r.usage?.estimatedUsd;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}
function money(n: number | null): string { return n == null ? '—' : n < 0.01 ? `$${n.toFixed(5)}` : `$${n.toFixed(3)}`; }
function age(at: number): string {
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60); if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h}h ago`;
  return new Date(at).toLocaleDateString();
}

function TraceRequest({ row }: { row: RequestTraceRow }) {
  const c = row.usage?.confidence ?? 'unknown';
  const conf = CONF[c];
  const cost = usd(row);
  return (
    <details style={{ borderTop: '1px solid var(--border)', padding: '7px 0' }}>
      <summary style={{ cursor: 'pointer', listStyle: 'none', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 10, alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {row.provider} · {row.model}
            {row.requestedModel && <span title={`Asked for ${row.requestedModel}; it was overloaded, so ${row.model} answered and is what was priced.`} style={{ fontWeight: 400, color: '#b45309' }}> ← asked for {row.requestedModel}</span>}
          </div>
          <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {row.kind}{row.attempt > 1 ? ` · attempt ${row.attempt}` : ''} · {row.status}{row.note ? ` · ${row.note}` : ''}
          </div>
        </div>
        <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
          <div style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{money(cost)}</div>
          <div title={conf.title} style={{ fontSize: 9.5, color: c === 'unknown' ? '#b45309' : 'var(--text-dimmer)' }}>{conf.label}</div>
        </div>
      </summary>
      <div style={{ margin: '8px 0 2px 13px', padding: '8px 9px', borderRadius: 8, background: 'var(--bg3)', fontSize: 10.5, color: 'var(--text-dim)', lineHeight: 1.55 }}>
        <div><strong>Request</strong> · {new Date(row.at).toLocaleString()} · {row.surface}</div>
        {row.transport && (
          <div data-trace-transport={row.transport.family}>
            <strong>Transport</strong> · {row.transport.label}
            {' · '}{row.transport.store ? 'provider keeps state (store)' : 'store:false'}
            {' · '}{row.transport.streaming ? 'streamed' : 'settled once'}
            {row.transport.interactionId ? ` · ${row.transport.interactionId}` : ''}
            {row.transport.compatReason && <div style={{ paddingLeft: 9, color: row.transport.dynamicAlias ? '#b45309' : undefined }}>{row.transport.compatReason}</div>}
          </div>
        )}
        {row.requestedModel && <div style={{ color: '#b45309' }}><strong>Fallback</strong> · asked for {row.requestedModel}; answered and priced as {row.model}</div>}
        {row.requestedTranscriptMode && <div><strong>Transcript</strong> · requested {row.requestedTranscriptMode}{row.finalMessageCount != null ? ` · final ${row.finalMessageCount} messages` : ''}</div>}
        {row.usage && (
          <><div><strong>Usage</strong> · {row.usage.inputTokens ?? '—'} in · {row.usage.freshInputTokens ?? '—'} fresh · {row.usage.cachedInputTokens ?? 0} cache read · {row.usage.cacheWriteTokens ?? 0} cache write · {row.usage.outputTokens ?? '—'} out{row.usage.reasoningTokens ? ` · ${row.usage.reasoningTokens} reasoning` : ''}{row.usage.serviceTier ? ` · ${row.usage.serviceTier}` : ''}</div>
          {row.usage.cacheHitPercent != null && <div>Cache hit {row.usage.cacheHitPercent.toFixed(1)}%{row.usage.cacheSavedUsd != null ? ` · derived savings ${money(row.usage.cacheSavedUsd)}` : ''}</div>}
          {row.usage.economics && <TraceEconomics e={row.usage.economics} />}</>
        )}
        {row.usage?.billing && <div><strong>Spend</strong> · expected {row.usage.billing.expectedUsd == null ? 'Unknown' : money(row.usage.billing.expectedUsd)} · reserved {row.usage.billing.reservedUsd==null?'Unknown':money(row.usage.billing.reservedUsd)} · settled {row.usage.billing.settledUsd == null ? 'Unknown' : money(row.usage.billing.settledUsd)}{row.usage.billing.runtimeUsd != null && ` · runtime ${money(row.usage.billing.runtimeUsd)}`}{row.usage.billing.toolUsd != null && ` · tools ${money(row.usage.billing.toolUsd)}`}</div>}
        {row.usage?.billing && <UsageReceiptView receipt={row.usage}/>}
        {row.usage?.source && <div><strong>Cost source</strong> · {row.usage.source}{row.usage.pricingAsOf ? ` · pricing ${row.usage.pricingAsOf}` : ''}</div>}
        {row.usage?.possibleAdditionalUsd != null && row.usage.possibleAdditionalUsd > 0 && (
          <div style={{ color: '#b45309' }}><strong>Possible provider fee</strong> · up to {money(row.usage.possibleAdditionalUsd)} additional (account allowance state unavailable)</div>
        )}
        {row.budgets?.length ? <div><strong>Ceilings</strong> · {row.budgets.map(b => `${money(b.reservedUsd)} reserved / ${money(b.ceilingUsd)}`).join(' · ')}</div> : null}
        {row.context?.length ? (
          <div style={{ marginTop: 5 }}>
            <strong>Context manifest</strong>
            {row.context.map((x, i) => (
              <div key={`${x.source}-${i}`} style={{ paddingLeft: 9 }}>
                {x.source}{x.messages != null ? ` · ${x.messages} msg` : ''}{x.items != null ? ` · ${x.items} item${x.items === 1 ? '' : 's'}` : ''}{x.chars != null ? ` · ${x.chars.toLocaleString()} chars` : ''}{x.note ? ` · ${x.note}` : ''}
              </div>
            ))}
          </div>
        ) : null}
        {row.error && <div style={{ color: '#b45309', marginTop: 4 }}><strong>Outcome</strong> · {row.error}</div>}
        {row.endpoint && <div style={{ marginTop: 4, overflowWrap: 'anywhere' }}><strong>Endpoint</strong> · {row.endpoint}</div>}
        <div style={{ marginTop: 4, color: 'var(--text-dimmer)', fontFamily: 'var(--font-mono)' }}>{row.id}</div>
      </div>
    </details>
  );
}

export function RequestTracePanel() {
  const [, force] = useState(0);
  const [show, setShow] = useState(30);
  const [testing, setTesting] = useState(false);
  const [checks, setChecks] = useState<SpendIntegrityCheck[] | null>(null);
  useEffect(() => {
    void ensureRequestTraceLoaded();
    return subscribeRequestTrace(() => force(n => n + 1));
  }, []);
  const rows = getRequestTrace();
  const groups = useMemo(() => {
    const map = new Map<string, RequestTraceRow[]>();
    for (const row of rows.slice().reverse()) {
      const list = map.get(row.actionId) ?? [];
      list.push(row); map.set(row.actionId, list);
    }
    return [...map.entries()].slice(0, show);
  }, [rows, show]);
  const recent = rows.slice(-250);
  const known = recent.reduce((n, r) => n + (usd(r) ?? 0), 0);
  const unknown = recent.filter(r => (r.usage?.confidence ?? 'unknown') === 'unknown').length;

  async function selfTest() {
    setTesting(true); setChecks(null);
    try { setChecks(await runSpendIntegritySelfTest()); } finally { setTesting(false); }
  }

  function exportTrace() {
    const blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `locai-request-trace_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  return (
    <div className="card acct-card" style={{ marginTop: 16 }}>
      <div className="card-title">Request trace</div>
      <ProviderBatchesPanel />
      <div className="card-subtitle">
        One click can become several model requests. This shows every instrumented request, why it existed,
        what context categories reached it, and whether its cost is actual, derived, estimated, or unknown.
        Prompt and file contents are not copied into this log.
      </div>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 12, fontSize: 11.5 }}>
        <span><strong>{rows.length}</strong> requests retained</span>
        <span><strong>{money(known)}</strong> known/estimated in last {recent.length}</span>
        <span style={{ color: unknown ? '#b45309' : 'var(--text-dim)' }}><strong>{unknown}</strong> unknown-cost</span>
      </div>
      <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 10 }}>
        <button className="btn btn-primary" style={{ fontSize: 11.5 }} disabled={testing} onClick={() => void selfTest()}>{testing ? 'Testing…' : 'Run $0 integrity self-test'}</button>
        <button className="btn btn-ghost" style={{ fontSize: 11.5 }} disabled={!rows.length} onClick={exportTrace}>↓ Export trace</button>
        <button className="btn btn-ghost" style={{ fontSize: 11.5 }} disabled={!rows.length} onClick={() => void clearRequestTrace()}>Clear trace</button>
      </div>
      {checks && (
        <div style={{ marginTop: 9, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {checks.map(c => <div key={c.id} style={{ fontSize: 10.5, color: c.ok ? 'var(--text-dim)' : '#dc2626' }}>{c.ok ? '✓' : '✕'} <strong>{c.id}</strong> · {c.detail}</div>)}
        </div>
      )}

      {!groups.length ? (
        <div style={{ fontSize: 11.5, color: 'var(--text-dimmer)', marginTop: 12 }}>No instrumented requests yet.</div>
      ) : (
        <div style={{ marginTop: 11 }}>
          {groups.map(([actionId, list]) => {
            const total = list.reduce((n, r) => n + (usd(r) ?? 0), 0);
            const actionUnknown = list.some(r => (r.usage?.confidence ?? 'unknown') === 'unknown');
            return (
              <details key={actionId} style={{ marginBottom: 7, border: '1px solid var(--border)', borderRadius: 9, padding: '8px 10px', background: 'var(--bg2)' }}>
                <summary style={{ cursor: 'pointer', listStyle: 'none', display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 650 }}>{list[0]?.surface ?? 'request'} · {list.length} request{list.length === 1 ? '' : 's'}</div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>{age(Math.min(...list.map(x => x.at)))} · {actionId}</div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{money(total)}</div>
                    {actionUnknown && <div style={{ fontSize: 9.5, color: '#b45309' }}>+ unknown</div>}
                  </div>
                </summary>
                <div style={{ marginTop: 6 }}>{list.slice().sort((a, b) => a.at - b.at).map(r => <TraceRequest key={r.id} row={r} />)}</div>
              </details>
            );
          })}
          {rows.length > groups.reduce((n, [, x]) => n + x.length, 0) && (
            <button className="btn btn-ghost" style={{ fontSize: 11.5 }} onClick={() => setShow(n => n + 30)}>Show older actions</button>
          )}
        </div>
      )}
      <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.5, marginTop: 10 }}>
        “Unknown” is intentionally not displayed as $0. A failed/network-ambiguous request may also have an unknown billing outcome even when LocAI never received usage back.
      </div>
    </div>
  );
}


/** Exact retained trace drilldown. Read-only: excludes diagnostics clearing and synthetic test actions. */
export function RecordedRequestTrace({requestId}:{requestId:string}) {
  const [,refresh]=useState(0);
  useEffect(()=>{const off=subscribeRequestTrace(()=>refresh(n=>n+1));void ensureRequestTraceLoaded().then(()=>refresh(n=>n+1));return off;},[]);
  const rows=getRequestTrace().filter(r=>r.economicRequestId===requestId||r.id===requestId);
  return <section aria-label="Recorded request trace">{rows.length?rows.map(row=><TraceRequest key={row.id} row={row}/>):<p className="hub-fine">No retained request trace for this exact identity. The Ledger record remains available.</p>}</section>;
}
