// ── ModelSawPanel.tsx (v6.8.6.5 Gate 4b) — "What the model saw": one row per model call, from the shared blocks ──────
// Read only. Shows which model actually answered, what was supplied (in full, in part or by name only), summaries and what
// they stand for, what was left out and why, whether sizes were measured or estimated, where the request went, and a
// digest of it. Nothing is read until the panel is shown; Refresh reads again. No polling.
import { useCallback, useEffect, useState } from 'react';
import { Button, ButtonRow, DetailPill, Select, Surface, SurfaceHead, Toggle } from './ui';
import { RecordedRequestTrace } from './RequestTracePanel';
import { fullPayloadsEnabled, listModelSaw, setFullPayloads, MODEL_SAW_COVERAGE, type ModelSawRecord, type SawSurface } from '../utils/knowing/modelSaw';

const SURFACES: ReadonlyArray<{ value: SawSurface | 'all'; label: string }> = [
  { value: 'all', label: 'Everything' }, { value: 'tai', label: 'TIA' }, { value: 'chat', label: 'Chat' }, { value: 'projects', label: 'Projects' },
  { value: 'hub', label: 'Hub' }, { value: 'roundtable', label: 'Roundtable' },
];
const EXTENT: Record<string, string> = { full: 'in full', partial: 'in part', listed: 'by name only' };
const when = (at: number) => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' });

export function ModelSawPanel() {
  const [surface, setSurface] = useState<SawSurface | 'all'>('all');
  const [rows, setRows] = useState<ModelSawRecord[] | null>(null);
  const [payloads, setPayloads] = useState(fullPayloadsEnabled);
  const load = useCallback(async () => { setRows(await listModelSaw({ ...(surface === 'all' ? {} : { surface }), limit: 50 })); }, [surface]);
  useEffect(() => { void load(); }, [load]);
  return <Surface data-model-saw aria-label="What the model saw">
    <SurfaceHead title="What the model saw" help="One row per model call: what it was given, what was left out and why, and where it went. Supplied means supplied, not that the answer relied on it." />
    <ButtonRow>
      <Select label="Which part of LocAI" value={surface} options={SURFACES} onChange={v => setSurface(v)} />
      <Button variant="quiet" onClick={() => void load()}>Refresh</Button>
    </ButtonRow>
    {rows && !rows.length && <p className="tai-fine">No model calls recorded here yet.</p>}
    {rows?.map(r => <DetailPill key={r.id} data-model-saw-row={r.surface} title={`${when(r.at)} · ${r.label} · ${r.model}`}
      hint={`${r.supplied.length} supplied · ${r.omitted.length} left out · ${r.destination.offDevice ? 'left this Mac' : 'stayed on this Mac'}`}>
      <ul className="tai-fine">
        {r.supplied.map((s, i) => <li key={`s${i}`}>Supplied {EXTENT[s.extent] ?? s.extent}: {s.kind} {s.id}{s.span ? ` (${s.span.unit} ${s.span.start}–${s.span.end})` : ''}{s.chars != null ? `, ${s.chars.toLocaleString()} characters` : ''}{s.revision !== 'unknown' ? `, revision ${s.revision.slice(0, 12)}` : ''}</li>)}
        {r.summaries.map((s, i) => <li key={`m${i}`}>Summary {s.id} stands for {s.covered.length} earlier turn(s)</li>)}
        {r.omitted.map((o, i) => <li key={`o${i}`}>Left out: {o.kind} {o.id} — {o.reason}</li>)}
        <li>Size: {r.budget.inputTokens != null ? `${r.budget.inputTokens.toLocaleString()} tokens (${r.budget.basis})` : r.budget.chars != null ? `${r.budget.chars.toLocaleString()} characters (${r.budget.basis})` : 'unknown'}</li>
        <li>Destination: {r.destination.reason}</li>
        <li>Request fingerprint: {r.requestDigest ? r.requestDigest.slice(0, 16) : 'unknown'} · coverage {r.coverage === 'itemized' ? 'itemized' : r.coverage === 'kinds' ? 'by kind of source only' : 'unknown'}</li>
        <li>Request: {r.trace ? `${r.trace.economicRequestId ?? 'economic request not recorded'} · trace ${r.trace.traceId} · action ${r.trace.actionId}` : r.turnId ? `TIA turn ${r.turnId} (no provider receipt for this transport)` : 'no linked request'}</li>
      </ul>
      {r.trace && <DetailPill data-model-saw-receipt={r.trace.traceId} title="Usage receipt for this request" hint="Whether the provider answered and what it cost are recorded there, not here">
        <RecordedRequestTrace requestId={r.trace.economicRequestId ?? r.trace.traceId} />
      </DetailPill>}
    </DetailPill>)}
    <DetailPill title="What each part of LocAI records">
      <ul className="tai-fine">{Object.entries(MODEL_SAW_COVERAGE).map(([k, v]) => <li key={k}>{k}: {v}</li>)}</ul>
    </DetailPill>
    <Toggle label="Also keep the full text sent (on this Mac only)" checked={payloads} onChange={on => { setFullPayloads(on); setPayloads(on); }} />
  </Surface>;
}
