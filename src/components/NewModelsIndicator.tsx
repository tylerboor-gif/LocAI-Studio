/* ── NewModelsIndicator (v6.6.6.5 Gates D/E) — NEW MODEL NOTIFICATION ─────────
   A small top-bar pill beside ＋ Ticket that appears only when a provider's RAW
   model list contains an id LocAI does not know. It opens a contained glass
   popup (the same visual family as the Ticket sheet) listing each discovery
   with what is known and what is Unknown. The primary action is Learn &
   Integrate, which creates ONE portable Qualification Packet and hands it to
   the surface the owner chooses. Nothing here changes production support.
   v6.8.6.2 Gate I — Hub candidates can also be ticked and sent together with
   Learn & Integrate selected: still one packet per model, then ONE batch
   approval card in Hub (integrationBatch.ts). */
import { useEffect, useRef, useState } from 'react';
import {
  OPEN_NEW_MODELS_EVENT, pendingDiscoveries, subscribeDiscoveries, isHubCandidate, setDiscoveryState, learnAndIntegrate, packetFor,
  type DiscoveredModel, type PacketSurface, type QualificationPacket, lastDiscoveryAck, acknowledgeDiscoveries } from '../utils/modelDiscovery';
import { hubModelContract } from '../utils/hubModelContract';
import { prepareIntegrationBatch, type IntegrationBatch } from '../utils/integrationBatch';

const SURFACES: Array<{ id: PacketSurface; label: string; hint: string }> = [
  { id: 'interact', label: 'Interact', hint: 'Quick single-model research' },
  { id: 'projects', label: 'Project', hint: 'Durable research workspace' },
  { id: 'roundtable', label: 'Roundtable', hint: 'Independent multi-model research' },
  { id: 'hub', label: 'Hub', hint: 'Research → integrate → verify (Model Integration preset)' },
];
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

export function NewModelsIndicator({ onRoute, onBatch }: { onRoute: (surface: PacketSurface, packet: QualificationPacket) => void; onBatch?: (batch: IntegrationBatch) => void }) {
  const [items, setItems] = useState<DiscoveredModel[]>(() => pendingDiscoveries());
  const [open, setOpen] = useState(false);
  const [choosing, setChoosing] = useState<string | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [batchError, setBatchError] = useState('');
  const toggle = (key: string) => setSelected(prev => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const ref = useRef<HTMLDivElement>(null);
  const ack = lastDiscoveryAck();
  const fresh = items.filter(d => d.firstSeenAt > ack);
  const backlog = items.filter(d => d.firstSeenAt <= ack);
  const freshCount = useRef(0); freshCount.current = fresh.length;
  const closePop = () => { if (freshCount.current) acknowledgeDiscoveries(); setOpen(false); setChoosing(null); };
  useEffect(() => subscribeDiscoveries(() => setItems(pendingDiscoveries())), []);
  useEffect(()=>{const show=()=>{setItems(pendingDiscoveries());setOpen(true);};window.addEventListener(OPEN_NEW_MODELS_EVENT,show);return()=>window.removeEventListener(OPEN_NEW_MODELS_EVENT,show);},[]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) { closePop(); }
    };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  if (!items.length) return null;
  const keyOf = (d: DiscoveredModel) => `${d.provider}:${d.model}`;
  const chosen = items.filter(d => selected.has(keyOf(d)) && isHubCandidate(d));
  const learnSelected = () => {
    setBatchError('');
    try { const batch = prepareIntegrationBatch(chosen); setSelected(new Set()); onBatch?.(batch); closePop(); }
    catch (error) { setBatchError(error instanceof Error ? error.message : String(error)); }
  };
  const renderList = (list: DiscoveredModel[]) => (
        <ul className="nm-list">
            {list.map(d => {
              const key = `${d.provider}:${d.model}`;
              const c = hubModelContract(d.provider, d.model);
              const unknown = c.unknowns.length;
              const packet = packetFor(d.provider, d.model);
              return (
                <li key={key} className={`nm-item nm-card${selected.has(key) ? ' is-selected' : ''}`} data-discovery={key}>
                  {/* v6.6.6.8 NM-01 — intentional regions, top to bottom; every region is
                      bounded (min-width 0), long text wraps or clamps with the full value
                      in a title, and nothing can flow behind the actions. */}
                  <div className="nm-id" data-nm-region="id" title={d.model}>
                    {onBatch && isHubCandidate(d) && (
                      <input type="checkbox" className="nm-select" data-nm-select={key} checked={selected.has(key)} onChange={() => toggle(key)}
                        aria-label={`Select ${d.model} for batch integration`} title="Select for Learn & Integrate selected (one Hub job per model, one approval)" />
                    )}
                    <b>{d.model}</b>
                  </div>
                  <div className="nm-meta hub-fine" data-nm-region="meta" title={`${d.provider}${d.account ? ` · ${d.account}` : ''} · first seen ${new Date(d.firstSeenAt).toLocaleString()}`}>{d.provider}{d.account ? ` · ${d.account}` : ''} · {ago(d.firstSeenAt)}</div>
                  <div className="nm-chips" data-nm-region="chips">
                    {d.modelClass !== 'chat' && <span className="nm-class" data-model-class={d.modelClass} title="Not a Hub chat candidate; qualify it for its own surface.">{d.modelClass}</span>}
                    <span className={`nm-state is-${d.state}`}>{d.state}</span>
                    {d.lifecycle && d.lifecycle !== 'new' && <span className="nm-state" data-lifecycle={d.lifecycle}>{d.lifecycle}</span>}
                  </div>
                  {(() => { const facts = `${unknown ? `${unknown} fact${unknown === 1 ? '' : 's'} Unknown` : 'No Unknowns'} · ${packet ? `packet routed to ${packet.routedTo.map(r => r.surface).join(' → ') || 'nowhere yet'}` : 'no packet yet'}`;
                    return <p className="hub-fine nm-facts" data-nm-region="facts" title={facts}>{facts}</p>; })()}
                  {choosing === key ? (
                    <div className="nm-dest" data-nm-region="actions" role="group" aria-label="Where should qualification run?">
                      {SURFACES.filter(s => s.id !== 'hub' || isHubCandidate(d)).map(s => (
                        <button key={s.id} type="button" className="btn btn-ghost nm-dest-btn" data-route={s.id} title={s.hint}
                          onClick={() => { const p = learnAndIntegrate(d); onRoute(s.id, p); setOpen(false); setChoosing(null); }}>{s.label}</button>
                      ))}
                    </div>
                  ) : (
                    <div className="nm-actions" data-nm-region="actions">
                      <button type="button" className="btn btn-ghost nm-secondary" onClick={() => setDiscoveryState(d.provider, d.model, { dismissed: true })}>Dismiss</button>
                      <button type="button" className={`btn ${chosen.length ? 'btn-ghost' : 'btn-primary'}`} data-learn={key} onClick={() => setChoosing(key)}>Learn &amp; Integrate</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
  );
  return (
    <div className="nm-wrap" ref={ref} data-new-models>
      <button type="button" className="ticket-pill nm-pill" aria-expanded={open} aria-haspopup="dialog" onClick={() => (open ? closePop() : setOpen(true))}
        title={fresh.length ? `${fresh.length} new model${fresh.length === 1 ? '' : 's'} discovered in provider catalogs` : `${backlog.length} discovered model${backlog.length === 1 ? '' : 's'} awaiting qualification`}>
        {fresh.length > 0 && <span className="nm-dot" aria-hidden />}<span className="ticket-pill-label">{fresh.length ? 'New models' : 'Awaiting qualification'}</span><span className="nm-count">{fresh.length || backlog.length}</span>
      </button>
      {open && (
        <div className="nm-pop" role="dialog" aria-label="Newly discovered models">
          <div className="nm-head" data-nm-head><b>Newly discovered models</b><span className="hub-fine nm-intro" data-nm-intro title="Seen in a provider's raw model list and unknown to LocAI's lifecycle registry — chat, image, video, audio and realtime families. Supported, alias, deprecated, retired, embedding and moderation ids never appear here. Non-chat models are not Hub candidates. Not integrated until qualified.">Seen in a provider's raw model list and unknown to LocAI's lifecycle registry — chat, image, video, audio and realtime families. Supported, alias, deprecated, retired, embedding and moderation ids never appear here. Non-chat models are not Hub candidates. Not integrated until qualified.</span></div>
          <details style={{ minWidth: 0, overflowWrap: 'anywhere' }} className="nm-rules hub-fine" data-nm-rules>
            <summary><b>What “integrated” means in LocAI</b></summary>
            <p>A model is not integrated because it shows up in a picker. It is integrated when <b>all</b> of these resolve through the shared authorities, on every surface that offers it:
              its exact contract, capabilities and settings, tools, lifecycle and selectability, <b>pricing authority</b> (an exact rate — or an explicit “not metered” for free/local models; never a neighbour’s rate), its discovery state, and the transport that is actually used.</p>
            <p>Update the existing authorities — <code style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>exactModelContracts</code>, <code style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>modelCapabilities</code>, <code style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>toolCapabilities</code>, <code style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>modelProfile</code>/<code style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>providerProfiles</code>, <code style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>modelDiscovery</code>, <code style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>hubRoster</code>, <code style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>pricingRegistry</code>/<code style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>exactPricing</code> — not pages. Do not add a model registry or a price table, and keep fallback rosters in parity with the qualified profile.</p>
          </details>
          {fresh.length > 0 && <div className="nm-section hub-fine" data-nm-section="fresh"><b>Newly discovered</b> · since you last looked</div>}
          {fresh.length > 0 && renderList(fresh)}
          {backlog.length > 0 && <div className="nm-section hub-fine" data-nm-section="backlog"><b>Awaiting qualification</b> · discovered earlier — {fresh.length ? 'still ' : ''}not yet qualified</div>}
          {backlog.length > 0 && renderList(backlog)}
          {onBatch && chosen.length > 0 && (
            <div className="nm-batch" data-nm-batch role="group" aria-label="Batch integration">
              <span className="nm-batch-count hub-fine" title="Each selected model gets its own Qualification Packet and its own Model Integration job. Hub shows one approval card for all of them.">{chosen.length} selected · one Hub job each, one approval</span>
              <button type="button" className="btn btn-ghost nm-secondary" onClick={() => { setSelected(new Set()); setBatchError(''); }}>Clear</button>
              <button type="button" className="btn btn-primary" data-learn-selected onClick={learnSelected}>Learn &amp; Integrate selected</button>
              {batchError && <span className="hub-fine nm-batch-error" role="alert">{batchError}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
