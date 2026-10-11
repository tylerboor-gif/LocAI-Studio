import { useEffect, useState } from 'react';
import { BatchOffer, ProviderBatchesPanel } from './BatchOffer';
import { batchEligibility, listBatches, type BatchProvider, type BatchRecord } from '../utils/batchLifecycle';
import { storedAuxiliaryCredentials } from '../utils/providerConnections';

/**
 * Independent owner-authored Batch work — a compact section of the Mission Control settings rail (v6.8.3.2 reissue).
 * Never claims scheduler tasks or changes job execution. One collapsed row by default: it states eligibility and the
 * current lifecycle at a glance; opening it shows native rail controls. Full diagnostics stay in Request Trace.
 * The shared BatchOffer / batchLifecycle path, standard-bound reservations and financial authority are unchanged.
 */
export function HubBatchWork({ models }: { models: Array<{ provider: BatchProvider; id: string; label: string }> }) {
  const [selected, setSelected] = useState('');
  const [draft, setDraft] = useState('');
  const [ceiling, setCeiling] = useState('1');
  const [revision, setRevision] = useState(0);
  const [workId] = useState(() => `hub-batch-${crypto.randomUUID()}`);
  const [submitted, setSubmitted] = useState(false);
  const [batches, setBatches] = useState<BatchRecord[]>([]);
  useEffect(() => { void listBatches().then(b => setBatches(b.filter(x => x.surface === 'hub'))).catch(() => setBatches([])); }, [submitted, revision]);
  const endpointFor = (p: BatchProvider) => p === 'openai' ? '/v1/responses' as const : '/v1/messages' as const;
  const choices = models.filter(m => batchEligibility({ provider: m.provider, model: m.id, endpoint: endpointFor(m.provider), interactive: false, children: [{ body: m.provider === 'openai' ? { input: 'x', max_output_tokens: 1024 } : { messages: [{role:'user',content:'x'}], max_tokens: 1024 } }] }).eligible);
  const model = choices.find(m => `${m.provider}:${m.id}` === selected);
  const prompts = draft.split(/^---\s*$/m).map(x => x.trim()).filter(Boolean);
  const limit = Number(ceiling);
  const valid = Number.isFinite(limit) && limit > 0 && prompts.length > 0 && prompts.length <= 100;
  const keys = storedAuxiliaryCredentials();
  const open = batches.filter(b => ['submitting', 'accepted', 'running', 'cancelling', 'ack-unknown'].includes(b.state)).length;
  const summary = open ? `${open} in progress` : batches.length ? `${batches.length} settled or ended` : choices.length ? `${choices.length} eligible model${choices.length === 1 ? '' : 's'}` : 'no eligible model';
  return <details className="hub-batch-rail" data-hub-batch-work>
    <summary><span className="field-label">Independent Batch work</span><span className="hub-batch-glance" data-hub-batch-glance>{summary}</span></summary>
    <div className="hub-rail">
      <p className="hub-fine">Independent text requests at the provider's Batch rate, delivered within 24 h. Scheduled Hub jobs keep standard execution; no tools, automatic batching or retries.</p>
      <fieldset disabled={submitted} className="hub-batch-fields">
        <label className="hub-rail-row"><span>Model</span><select aria-label="Batch model" value={selected} onChange={e => setSelected(e.target.value)}><option value="">Choose…</option>{choices.map(m => <option key={`${m.provider}:${m.id}`} value={`${m.provider}:${m.id}`}>{m.provider} · {m.label}</option>)}</select></label>
        {!choices.length && <p className="hub-fine">No model in the current catalogs has an implemented, exactly priced Batch lane.</p>}
        <label className="hub-batch-stack"><span>Requests <small>· separate with ---</small></span><textarea aria-label="Independent requests" rows={3} value={draft} onChange={e => setDraft(e.target.value)} /></label>
        <label className="hub-rail-row"><span>Ceiling (USD)</span><input aria-label="Batch spending ceiling" type="number" min="0.01" step="0.01" value={ceiling} onChange={e => setCeiling(e.target.value)} /></label>
        <p className="hub-fine">Up to 100 requests · 1,024 output tokens each. The spending broker reserves STANDARD bounds under this ceiling.</p>
      </fieldset>
      {model && valid && <BatchOffer key={revision} surface="hub" provider={model.provider} model={model.id} endpoint={endpointFor(model.provider)} interactive={false}
        children={prompts.map((prompt, i) => ({ lineage: { actionId: `${workId}:${revision}:request-${i + 1}`, parentId: workId, revision: String(revision) }, body: model.provider === 'openai' ? { input: [{role:'user',content:prompt}], max_output_tokens:1024 } : { messages:[{role:'user',content:prompt}], max_tokens:1024 } }))}
        deps={{apiKey: keys[model.provider] ?? '', budget:{ id:`${workId}:${revision}`, ceilingUsd:limit }}} onSubmitted={() => setSubmitted(true)} />}
      {!valid && draft.trim() && <p className="hub-fine">Enter 1–100 requests and a positive ceiling.</p>}
      {submitted && <button type="button" className="btn btn-ghost btn-sm" onClick={() => {setDraft('');setRevision(n => n + 1);setSubmitted(false);}}>New independent work</button>}
      <ProviderBatchesPanel apiKeys={keys} compact surface="hub" />
    </div>
  </details>;
}
