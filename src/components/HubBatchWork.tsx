import { useState } from 'react';
import { BatchOffer, ProviderBatchesPanel } from './BatchOffer';
import { batchEligibility, type BatchProvider } from '../utils/batchLifecycle';
import { storedAuxiliaryCredentials } from '../utils/providerConnections';

/** Independent owner-authored work. Never claims scheduler tasks or changes job execution. */
export function HubBatchWork({ models }: { models: Array<{ provider: BatchProvider; id: string; label: string }> }) {
  const [selected, setSelected] = useState('');
  const [draft, setDraft] = useState('');
  const [ceiling, setCeiling] = useState('1');
  const [revision, setRevision] = useState(0);
  const [workId] = useState(() => `hub-batch-${crypto.randomUUID()}`);
  const [submitted, setSubmitted] = useState(false);
  const endpointFor = (p: BatchProvider) => p === 'openai' ? '/v1/responses' as const : '/v1/messages' as const;
  const choices = models.filter(m => batchEligibility({ provider: m.provider, model: m.id, endpoint: endpointFor(m.provider), interactive: false, children: [{ body: m.provider === 'openai' ? { input: 'x', max_output_tokens: 1024 } : { messages: [{role:'user',content:'x'}], max_tokens: 1024 } }] }).eligible);
  const model = choices.find(m => `${m.provider}:${m.id}` === selected);
  const prompts = draft.split(/^---\s*$/m).map(x => x.trim()).filter(Boolean);
  const limit = Number(ceiling);
  const valid = Number.isFinite(limit) && limit > 0 && prompts.length > 0 && prompts.length <= 100;
  const keys = storedAuxiliaryCredentials();
  return <details className="hub-batch-work" data-hub-batch-work>
    <summary>Independent Batch work</summary>
    <p>Draft, summarize or classify independent text requests. Separate requests with a line containing ---. Results stay here and in Ledger; scheduled Hub jobs keep their standard execution. No tools, automatic batching or automatic retries.</p>
    <fieldset disabled={submitted}>
      <label>Batch model<select aria-label="Batch model" value={selected} onChange={e => setSelected(e.target.value)}><option value="">Choose an eligible model</option>{choices.map(m => <option key={`${m.provider}:${m.id}`} value={`${m.provider}:${m.id}`}>{m.provider} · {m.label}</option>)}</select></label>
      {!choices.length && <p>No model in the current catalogs has an implemented, exactly priced Batch lane.</p>}
      <label>Independent requests<textarea aria-label="Independent requests" rows={4} value={draft} onChange={e => setDraft(e.target.value)} /></label>
      <label>Spending ceiling (USD)<input aria-label="Batch spending ceiling" type="number" min="0.01" step="0.01" value={ceiling} onChange={e => setCeiling(e.target.value)} /></label>
      <p>Up to 100 requests; each allows 1,024 output tokens. The existing spending broker reserves standard bounds under this ceiling.</p>
    </fieldset>
    {model && valid && <BatchOffer key={revision} surface="hub" provider={model.provider} model={model.id} endpoint={endpointFor(model.provider)} interactive={false}
      children={prompts.map((prompt, i) => ({ lineage: { actionId: `${workId}:${revision}:request-${i + 1}`, parentId: workId, revision: String(revision) }, body: model.provider === 'openai' ? { input: [{role:'user',content:prompt}], max_output_tokens:1024 } : { messages:[{role:'user',content:prompt}], max_tokens:1024 } }))}
      deps={{apiKey: keys[model.provider] ?? '', budget:{ id:`${workId}:${revision}`, ceilingUsd:limit }}} onSubmitted={() => setSubmitted(true)} />}
    {!valid && <p>Enter 1–100 requests and a positive spending ceiling.</p>}
    {submitted && <button type="button" className="btn btn-ghost" onClick={() => {setDraft('');setRevision(n => n + 1);setSubmitted(false);}}>New independent work</button>}
    <ProviderBatchesPanel apiKeys={keys} />
  </details>;
}
