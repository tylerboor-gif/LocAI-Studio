// ── ModelContextReceipt.tsx (v6.8.6.5 follow-up) — "what the model saw", coupled to the usage receipt it belongs to ──────
// Read only. Finds the "what the model saw" record(s) for a receipt through the shared reference the broker writes
// (economic request id / trace id) — never a second copy of the receipt. Three facts stay separate, each from its own
// record: the context was recorded as the request left LocAI (this record), whether the provider answered (the request
// trace's status), and whether billing settled (the trace's usage confidence). None is inferred from another.
import { useEffect, useMemo, useState } from 'react';
import { modelSawForRequests, onModelSaw, type ModelSawRecord } from '../utils/knowing/modelSaw';
import { ensureRequestTraceLoaded, getRequestTrace, subscribeRequestTrace, type RequestTraceRow } from '../utils/requestTrace';

const EXTENT: Record<string, string> = { full: 'in full', partial: 'in part', listed: 'by name only' };
const time = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' });

/** The records for these request identities, refreshed when a record is written or the store is cleared. */
export function useModelContext(ids: readonly string[]): ModelSawRecord[] | null {
  const key = ids.join('|');
  const [state, setState] = useState<{ key: string; rows: ModelSawRecord[] } | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    const load = () => { void modelSawForRequests(key.split('|')).then(rows => { if (live) setState({ key, rows }); }); };
    load();
    const off = onModelSaw(load);
    return () => { live = false; off(); };
  }, [key]);
  return !key ? [] : state?.key === key ? state.rows : null;
}

function useTraceRows(): RequestTraceRow[] {
  const [, refresh] = useState(0);
  useEffect(() => { const off = subscribeRequestTrace(() => refresh(n => n + 1)); void ensureRequestTraceLoaded().then(() => refresh(n => n + 1)); return off; }, []);
  return getRequestTrace();
}

/** One line per fact, as label/value pairs, so the inline receipt and the Ledger detail share the same wording. */
export function contextFacts(r: ModelSawRecord, trace: RequestTraceRow | undefined): Array<[string, string]> {
  const supplied = r.supplied.map(s => `${s.kind} ${s.id} ${EXTENT[s.extent] ?? s.extent}${s.span ? ` (${s.span.unit} ${s.span.start}–${s.span.end})` : ''}${s.revision !== 'unknown' ? ` · ${s.revision.slice(0, 12)}` : ''}`);
  const outcome = !r.trace ? 'No broker request trace for this call'
    : !trace ? 'Not retained in the request trace'
      : trace.status === 'pending' ? 'Waiting for the provider' : trace.status === 'ok' ? 'Provider answered' : trace.status === 'failed' ? `Provider failed${trace.error ? ` · ${trace.error}` : ''}` : trace.status === 'aborted' ? 'Stopped before an answer' : 'Unknown';
  const c = trace?.usage?.confidence;
  const billing = !trace ? 'See the usage receipt'
    : trace.status === 'pending' || !trace.usage ? 'Not settled yet'
      : c === 'actual' || c === 'derived' || c === 'local-zero' ? `Settled · ${c === 'local-zero' ? '$0 API (local)' : c}` : `Not settled · ${c ?? 'unknown'}, never shown as $0`;
  return [
    ['Model', `${r.provider} · ${r.model}`],
    ['Supplied', supplied.length ? supplied.join('; ') : 'Nothing itemized'],
    ...(r.summaries.length ? [['Summaries', r.summaries.map(s => `${s.id} stands for ${s.covered.length} earlier turn(s)`).join('; ')] as [string, string]] : []),
    ['Left out', r.omitted.length ? r.omitted.map(o => `${o.kind} ${o.id} — ${o.reason}`).join('; ') : 'Nothing recorded as left out'],
    ['Size', r.budget.inputTokens != null ? `${r.budget.inputTokens.toLocaleString()} tokens (${r.budget.basis})` : r.budget.chars != null ? `${r.budget.chars.toLocaleString()} characters (${r.budget.basis})` : 'Unknown'],
    ['Destination', r.destination.reason],
    ['Coverage', r.coverage === 'itemized' ? 'Itemized' : r.coverage === 'kinds' ? 'By kind of source only (not itemized)' : 'Unknown'],
    ['Request sent', `${time(r.at)} · context recorded as the request left LocAI`],
    ['Provider outcome', outcome],
    ['Billing', billing],
    ['Request identity', r.trace ? `${r.trace.economicRequestId ?? 'economic request not recorded'} · trace ${r.trace.traceId}${r.trace.kind && r.trace.kind !== 'initial' ? ` · ${r.trace.kind}` : ''}${(r.trace.attempt ?? 1) > 1 ? ` · attempt ${r.trace.attempt}` : ''}` : 'No broker request'],
    ['Request fingerprint', r.requestDigest ? r.requestDigest.slice(0, 16) : 'Unknown'],
  ];
}

const summaryLine = (rows: ModelSawRecord[]) => {
  const supplied = rows.reduce((n, r) => n + r.supplied.length, 0), left = rows.reduce((n, r) => n + r.omitted.length, 0);
  const off = rows.some(r => r.destination.offDevice), kinds = rows.some(r => r.coverage !== 'itemized');
  return `Context${rows.length > 1 ? ` · ${rows.length} model calls` : ''} · ${supplied} supplied · ${left} left out · ${off ? 'left this Mac' : 'stayed on this Mac'}${kinds ? ' · by kind' : ''}`;
};

/** Inline beside a turn's usage receipt (Chat, Projects, Roundtable): same subtext format, same disclosure. */
export function ModelContextReceipt({ requestIds, onShowReceipt }: { requestIds: readonly string[]; onShowReceipt?: () => void }) {
  const rows = useModelContext(requestIds);
  const traces = useTraceRows();
  const byTrace = useMemo(() => new Map(traces.map(t => [t.id, t])), [traces]);
  if (!requestIds.length || rows == null) return null;
  if (!rows.length) return <p className="usage-receipt model-context-receipt" data-model-context-receipt="not-retained">Context · record not retained (cleared, or older than the last 500 model calls)</p>;
  return <details className="usage-receipt model-context-receipt" data-model-context-receipt={rows.every(r => r.coverage === 'itemized') ? 'itemized' : 'kinds'}>
    <summary>{summaryLine(rows)}</summary>
    {rows.map((r, i) => <dl key={r.id} data-model-context-call={r.trace?.traceId ?? r.id}>
      {rows.length > 1 && <div><dt>Call {i + 1}</dt><dd>{r.trace?.kind ?? 'model call'}</dd></div>}
      {contextFacts(r, r.trace ? byTrace.get(r.trace.traceId) : undefined).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>)}
    {onShowReceipt && <button type="button" className="ph-link model-context-receipt-link" onClick={onShowReceipt}>Show the usage receipt for this answer</button>}
  </details>;
}

/** In the Hub's global Ledger record detail: the same facts, laid out like the record's own evidence list. */
export function LedgerModelContext({ requestId }: { requestId?: string }) {
  const rows = useModelContext(requestId ? [requestId] : []);
  const traces = useTraceRows();
  const byTrace = useMemo(() => new Map(traces.map(t => [t.id, t])), [traces]);
  return <section className="fo-model-context" aria-label="Model context" data-ledger-model-context={rows?.length ? 'recorded' : 'none'}>
    <h4>What the model saw</h4>
    {!requestId ? <p className="fo-model-context-note">This Ledger record has no economic request identity, so no context record can be linked.</p>
      : rows == null ? <p className="fo-model-context-note">Reading…</p>
        : !rows.length ? <p className="fo-model-context-note">No context record for this request. Media, embeddings and calls made before this record existed have none; records can also be cleared or age out.</p>
          : rows.map(r => <dl key={r.id}>{contextFacts(r, r.trace ? byTrace.get(r.trace.traceId) : undefined).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>)}
  </section>;
}

/** Ledger table marker: which page rows have a linked context record (one read for the whole page). */
export function useLedgerContextIndex(ids: readonly string[]): Map<string, ModelSawRecord['coverage']> {
  const rows = useModelContext(ids);
  return useMemo(() => {
    const m = new Map<string, ModelSawRecord['coverage']>();
    for (const r of rows ?? []) {
      const id = r.trace?.economicRequestId;
      if (id && (m.get(id) !== 'itemized')) m.set(id, r.coverage);
    }
    return m;
  }, [rows]);
}
