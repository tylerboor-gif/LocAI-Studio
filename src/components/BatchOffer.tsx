// ── BatchOffer (v6.8.3.2 Gate C) — the SHARED "standard now / eligible later" control ──────────
// Surface-agnostic: any surface with independent, non-interactive work mounts this with its exact provider/model/
// endpoint and the children it would send. Eligibility, authorization, admission and settlement all live in
// `batchLifecycle` (one subsystem); this component only renders the determination and collects explicit consent.
// It never runs anything by itself and never replaces the surface's standard Run action.
import { useEffect, useRef, useState } from 'react';
import { subscribeBatches, recoverBatchesAfterReload, batchEligibility, cancelBatch, createBatch, listBatches, reconcileAckUnknown, refreshBatch, type BatchAuthorization, type BatchLineage, type BatchProvider, type BatchRecord, type BatchDeps } from '../utils/batchLifecycle';
import { laneFor, strategyFor } from '../utils/executionEconomics';
import { exactRates, canonicalTextRates } from '../utils/exactPricing';
import { fmtUsd } from '../utils/hubCost';

const STATUS: Record<string, string> = { IMPLEMENTED_DETERMINISTIC: 'implemented · provider-live pending', OBSERVED_PROVIDER_LIVE: 'observed live', SUPPORTED: 'eligible', RATE_ONLY: 'rate only (not dispatched)', UNVERIFIED: 'unverified', UNSUPPORTED: 'unsupported', NOT_APPLICABLE: 'not applicable' };

export interface BatchOfferProps {
  surface: string;
  provider: string; model: string; endpoint: string;
  children: Array<{ lineage: BatchLineage; body: Record<string, unknown> }>;
  interactive: boolean; toolDependent?: boolean;
  deps?: Omit<BatchDeps, 'now'>;
  onSubmitted?: (r: BatchRecord) => void;
}

export function BatchOffer(p: BatchOfferProps) {
  const submitting = useRef(false);
  const [error, setError] = useState('');
  const identity = JSON.stringify([p.provider, p.model, p.endpoint, p.children, p.interactive, p.toolDependent, p.deps?.budget, p.deps?.apiKey]);
  const [authorizedIdentity, setAuthorizedIdentity] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BatchRecord | null>(null);
  const batchable = (p.provider === 'openai' || p.provider === 'anthropic') && ['/v1/responses', '/v1/chat/completions', '/v1/messages'].includes(p.endpoint);
  const lane = laneFor(p.provider, `/${p.provider}${p.endpoint}`);
  const status = strategyFor(lane, 'batch', p.model);
  const e = batchable ? batchEligibility({ provider: p.provider as BatchProvider, model: p.model, endpoint: p.endpoint as BatchRecord['endpoint'], children: p.children, interactive: p.interactive, toolDependent: p.toolDependent }) : null;
  const eligible = !!e?.eligible && !!p.deps?.apiKey;
  /* Quote at batch rates for display only — admission always reserves the STANDARD bound. */
  const rr = e?.eligible ? exactRates(p.provider, p.model, 0, { batch: true }) : null;
  const std = canonicalTextRates(p.provider, p.model);
  const ratio = rr?.ok && std ? rr.rates.input / (std.rates as { input: number }).input : null;
  const reason = !batchable ? `Batch: ${STATUS[status.status] ?? status.status} for ${lane.apiFamily} — ${status.reason}` : e!.eligible ? e!.reason : `Batch not offered: ${e!.reason}`;
  return (
    <div className="batch-offer" data-batch-offer={p.surface} data-batch-eligible={eligible ? 'yes' : 'no'} data-batch-lane-status={status.status}>
      <div className="hub-fine" data-batch-reason>{reason}</div>
      {e?.eligible && (
        <div className="batch-offer-row">
          <span data-batch-quote>Later via provider Batch: ~{ratio != null ? `${Math.round(ratio * 100)}%` : '?'} of standard token rates (derived from the published rate; delivery up to 24 h). Budget reserves the full standard bound{e.standardBoundUsd != null ? ` (${fmtUsd(e.standardBoundUsd)})` : ''}.</span>
          <label className="batch-consent"><input type="checkbox" checked={consent && authorizedIdentity === identity} onChange={ev => (setConsent(ev.target.checked), setAuthorizedIdentity(identity))} data-batch-consent />
            I authorize this one batch: up to 24 h delivery, these {p.children.length} request(s) sent to {p.provider}, and no automatic standard re-send if the provider's answer is ambiguous.</label>
          <button type="button" className="btn btn-ghost btn-sm" data-batch-submit disabled={!eligible || !consent || authorizedIdentity !== identity || busy || !!result}
            onClick={async () => {
              if (submitting.current || result || !eligible || !consent || authorizedIdentity !== identity) return;
              submitting.current = true; setBusy(true); setError('');
              try {
                const authorization: BatchAuthorization = { ownerAuthorizedAt: Date.now(), deliveryWindow: '24h', egress: `${p.children.length} request(s) to ${p.provider} (${p.model})`, fallback: 'none-after-submission' };
                const r = await createBatch({ provider: p.provider as BatchProvider, model: p.model, endpoint: p.endpoint as BatchRecord['endpoint'], surface: p.surface, authorization, children: p.children, interactive: p.interactive, toolDependent: p.toolDependent }, { apiKey: p.deps!.apiKey, budget: p.deps!.budget });
                setResult(r); p.onSubmitted?.(r);
              } catch (e) { setError(String((e as Error).message ?? e)); } finally { submitting.current = false; setBusy(false); }
            }}>Queue as provider Batch</button>
          {!p.deps?.apiKey && <span className="hub-fine">Connect {p.provider} to queue.</span>}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {result && <div className="hub-fine" data-batch-result={result.state}>Batch {result.id}: {result.state}{result.events.at(-1) ? ` — ${result.events.at(-1)!.note}` : ''}</div>}
    </div>
  );
}

/** Shared status for every provider batch, whichever surface created it. */
/** `compact` (rail): newest few rows as a list, each with state, charges and actions; full table lives in Request Trace. */
export function ProviderBatchesPanel({ apiKeys, compact = false, surface }: { apiKeys?: Partial<Record<BatchProvider, string>>; compact?: boolean; surface?: string }) {
  const [rows, setRows] = useState<BatchRecord[]>([]);
  const reload = () => { void listBatches().then(r => setRows(surface ? r.filter(x => x.surface === surface) : r)).catch(() => setRows([])); };
  useEffect(() => { void recoverBatchesAfterReload().then(reload); return subscribeBatches(reload); }, []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!rows.length) return null;
  const act = async (fn: () => Promise<unknown>) => { if (busy) return; setBusy(true); setError(''); try { await fn(); reload(); } catch (e) { setError(String((e as Error).message ?? e)); } finally { setBusy(false); } };
  if (compact) {
    /* v6.8.3.2 reissue — rail view: newest four, state + actual/derived/unknown charge + the same actions. */
    const charge = (r: BatchRecord) => r.settlement ? `${fmtUsd(r.settlement.knownUsd)} ${r.settlement.confidence === 'derived' ? 'derived' : 'known · partly unknown'}` : r.state === 'failed-before-submit' ? 'not sent · $0' : 'charge pending';
    return (
      <ul className="hub-batch-list" data-provider-batches aria-label="Batch status">
        {error && <li role="alert">{error}</li>}
        {rows.slice(-4).reverse().map(r => { const key = apiKeys?.[r.provider] ?? ''; return (
          <li key={r.id} data-batch-row={r.id} data-batch-state={r.state} title={r.events.at(-1)?.note}>
            <span className="hub-ell">{r.model} · {r.children.filter(c => c.state === 'succeeded').length}/{r.children.length} done</span>
            <strong>{r.state}{r.ownerAction ? ' · action needed' : ''}</strong>
            <small data-batch-charge>{charge(r)}</small>
            {r.children.some(c => c.outputText || c.error) && <details className="hub-batch-results"><summary>Results</summary>{r.children.map(c => <div key={c.customId} data-batch-child={c.customId}><strong>{c.lineage.actionId} · {c.state}</strong>{c.outputText && <pre>{c.outputText}</pre>}{c.error && <p>{c.error}</p>}</div>)}</details>}
            <span>
              {['accepted', 'running', 'cancelling'].includes(r.state) && key && <button type="button" className="hub-linkbtn" disabled={busy} onClick={() => act(() => refreshBatch(r.id, { apiKey: key }))}>Refresh</button>}
              {['accepted', 'running'].includes(r.state) && key && <button type="button" className="hub-linkbtn" disabled={busy} onClick={() => act(() => cancelBatch(r.id, { apiKey: key }))}>Cancel</button>}
              {r.state === 'ack-unknown' && key && <button type="button" className="hub-linkbtn" disabled={busy} onClick={() => act(() => reconcileAckUnknown(r.id, { apiKey: key }))}>Reconcile</button>}
            </span>
          </li>); })}
        <li className="hub-fine">Charges: derived from provider-reported usage × published Batch rates — not provider-confirmed discounts. Per-request results: Request Trace.</li>
      </ul>
    );
  }
  return (
    <section className="ledger-panel batch-panel" data-provider-batches aria-label="Provider batches">
      <div className="hub-kicker">Provider batches</div>{error && <p role="alert">{error}</p>}
      <table className="hub-table"><thead><tr><th>batch</th><th>surface</th><th>model</th><th>state</th><th>children</th><th>settled</th><th /></tr></thead>
        <tbody>{rows.map(r => {
          const key = apiKeys?.[r.provider] ?? '';
          return <tr key={r.id} data-batch-row={r.id} data-batch-state={r.state}>
            <td className="hub-ell" title={r.providerBatchId ?? 'no provider id'}>{r.id}</td><td>{r.surface}</td><td>{r.provider} {r.model}</td>
            <td title={r.events.at(-1)?.note}>{r.state}{r.ownerAction ? ' · action needed' : ''}</td>
            <td>{r.children.filter(c => c.state === 'succeeded').length}/{r.children.length}<details><summary>Results</summary>{r.children.map(c => <div key={c.customId} data-batch-child={c.customId}><strong>{c.lineage.actionId} · {c.state}</strong>{c.outputText && <pre style={{whiteSpace:'pre-wrap',maxHeight:320,overflow:'auto'}}>{c.outputText}</pre>}{c.error && <p>{c.error}</p>}</div>)}</details></td>
            <td>{r.settlement ? `${fmtUsd(r.settlement.knownUsd)} ${r.settlement.confidence === 'derived' ? 'derived' : 'known · partly unknown'}` : '—'}</td>
            <td>
              {['accepted', 'running', 'cancelling'].includes(r.state) && key && <button type="button" className="hub-linkbtn" disabled={busy} onClick={() => act(() => refreshBatch(r.id, { apiKey: key }))}>Refresh</button>}
              {['accepted', 'running'].includes(r.state) && key && <button type="button" className="hub-linkbtn" disabled={busy} onClick={() => act(() => cancelBatch(r.id, { apiKey: key }))}>Cancel</button>}
              {r.state === 'ack-unknown' && key && <button type="button" className="hub-linkbtn" disabled={busy} onClick={() => act(() => reconcileAckUnknown(r.id, { apiKey: key }))}>Reconcile</button>}
            </td>
          </tr>;
        })}</tbody></table>
      {rows.some(r => r.ownerAction) && <div className="hub-fine">{rows.filter(r => r.ownerAction).map(r => `${r.id}: ${r.ownerAction}`).join(' ')}</div>}
      <div className="hub-fine">Settled amounts are derived from provider-reported usage × published Batch rates; never provider-confirmed discounts. LocAI never resubmits a batch whose acknowledgement was lost.</div>
    </section>
  );
}
