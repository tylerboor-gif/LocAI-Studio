/* ── NewModelsSpace (v6.8.7.2 Gate 6, D12) — Hub › Squad › New models ──────────────────────────────────────────────────────
   The home of the new-model intake. Every model card shows the same five steps; the step is READ from the registries
   (modelIntake.ts), never declared. One primary button per step; the other routes sit under "More ways to do this".
   Nothing here wires a model in: that changes LocAI's source, so it is handed to a builder. */
import { useEffect, useMemo, useState } from 'react';
import { Button, ButtonRow, Disclosure, Field, Segmented, Select, Surface, SurfaceHead, TextArea, Toggle } from './ui';
import {
  discoveries, pendingDiscoveries, setDiscoveryState, learnAndIntegrate, updatePacketFact, isHubCandidate,
  type DiscoveredModel, type PacketField, type PacketSurface, type QualificationPacket,
} from '../utils/modelDiscovery';
import { prepareIntegrationBatch, type IntegrationBatch } from '../utils/integrationBatch';
import {
  RECENTLY_ADDED, STAGES, STAGE_NAMES, essentialsMissing, factsChecklist, intakeKey, intakeKind, intakeStage, integrationBrief,
  markReady, primaryAction, shortDate, stageSentence, subscribeIntake, type IntakeKind, type IntakeModel, type IntakeStage,
} from '../utils/modelIntake';
import { providerName } from '../utils/providerNames';

const ROUTES: Array<{ id: PacketSurface; label: string }> = [
  { id: 'interact', label: 'Interact' },
  { id: 'projects', label: 'Project' },
  { id: 'roundtable', label: 'Roundtable' },
  { id: 'hub', label: 'Hub Model Integration preset' },
];
const KIND_TABS: ReadonlyArray<{ id: IntakeKind | 'all'; label: string }> = [
  { id: 'all', label: 'All kinds' }, { id: 'chat', label: 'Chat' }, { id: 'image', label: 'Image' },
  { id: 'video', label: 'Video' }, { id: 'audio', label: 'Audio' }, { id: 'other', label: 'Other' },
];
const FACT_FIELDS: ReadonlyArray<{ value: PacketField; label: string }> = [
  { value: 'pricing.input', label: 'Input price ($ per million tokens)' },
  { value: 'pricing.output', label: 'Output price ($ per million tokens)' },
  { value: 'limits.context', label: 'Context window (tokens)' },
  { value: 'limits.maxOutput', label: 'Longest reply (tokens)' },
  { value: 'reasoning.effortLevels', label: 'Thinking levels' },
];
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

export interface NewModelsSpaceProps {
  /** Hand a model's facts to a research surface (App.routeQualificationPacket). */
  onRoute?: (surface: PacketSurface, packet: QualificationPacket) => void;
  /** Send several chat models to the Hub's Model Integration preset with one approval. */
  onBatch?: (batch: IntegrationBatch) => void;
  /** Open the model's provider chat so Ty can send it one real message. */
  onSendTest?: (model: IntakeModel) => void;
}

/** Hands the brief to the builder: saved as a file and copied. Either can fail (no clipboard, no downloads); the text stays on screen. */
function deliverBrief(text: string, name: string): void {
  try { void navigator.clipboard?.writeText(text); } catch { /* the brief stays visible below */ }
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch { /* no downloads here */ }
}

function ModelEntry({ model, label, selectable, selected, onSelect, props }: {
  model: IntakeModel & Partial<Pick<DiscoveredModel, 'account'>>; label?: string; selectable?: boolean; selected?: boolean; onSelect?: (next: boolean) => void; props: NewModelsSpaceProps;
}) {
  const key = intakeKey(model);
  const stage = intakeStage(model);
  const missing = essentialsMissing(model);
  const action = primaryAction(stage);
  const hubOk = intakeKind(model) === 'chat';
  const [handed, setHanded] = useState<string | null>(null);
  const [field, setField] = useState<PacketField>('pricing.input');
  const [value, setValue] = useState('');
  const [source, setSource] = useState('');
  const asDiscovered = model as DiscoveredModel;
  const packetOf = () => learnAndIntegrate({ provider: asDiscovered.provider as DiscoveredModel['provider'], model: model.model, firstSeenAt: model.firstSeenAt ?? Date.now(), account: asDiscovered.account });
  const route = (surface: PacketSurface) => { const packet = packetOf(); props.onRoute?.(surface, packet); };
  const run = () => {
    if (!action) return;
    if (action.id === 'gather') route('interact');
    else if (action.id === 'ready') markReady(model);
    else if (action.id === 'builder') { const text = integrationBrief({ ...model, label }); deliverBrief(text, `wire-in-${model.model}.md`); setHanded(text); }
    else props.onSendTest?.(model);
  };
  const saveFact = (known: boolean) => {
    const when = shortDate(Date.now());
    const num = Number(value.replace(/[,_\s$]/g, ''));
    const fact = known
      ? { value: field === 'reasoning.effortLevels' || !Number.isFinite(num) ? value.trim() : num, status: 'known' as const, source: `${source.trim() || 'Ty'}, ${when}` }
      : { value: null, status: 'unknown' as const, source: `${source.trim() || 'looked, not published'}, ${when}` };
    if (known && !value.trim()) return;
    updatePacketFact(packetOf().id, field, fact);
    setValue(''); setSource('');
  };
  const checklist = factsChecklist(model);
  const idPrefix = `nm-${key.replace(/[^\w-]/g, '_')}`;
  return (
    <Surface as="article" level={1} className="nm-entry" data-discovery={key} data-stage={stage} aria-labelledby={`${idPrefix}-name`}>
      <div className="nm-entry-head">
        <div>
          <h4 id={`${idPrefix}-name`} className="nm-entry-name">{label ?? model.model}</h4>
          <p className="nm-entry-meta">{label ? `${model.model} · ` : ''}{providerName(model.provider)}{model.firstSeenAt ? ` · spotted ${ago(model.firstSeenAt)}` : ''}{intakeKind(model) !== 'chat' ? ` · ${intakeKind(model)}` : ''}</p>
        </div>
        {selectable && <Toggle checked={!!selected} onChange={v => onSelect?.(v)} label="Pick this model" showLabel aria-label={`Pick ${label ?? model.model} for a batch action`} data-nm-select={key} />}
      </div>
      <ol className="nm-steps" aria-label={`Where ${label ?? model.model} is on its way in`}>
        {STAGES.map(n => {
          const state = n < stage ? 'done' : n === stage ? 'current' : 'next';
          return <li key={n} className={`nm-step is-${state}`} data-step={n} aria-current={state === 'current' ? 'step' : undefined}>
            <span>{n}. {STAGE_NAMES[n as IntakeStage]}</span><span className="nm-sr">{state === 'done' ? ' (done)' : state === 'current' ? ' (this is where it is now)' : ' (not yet)'}</span>
          </li>;
        })}
      </ol>
      <p className="nm-sentence" id={`${idPrefix}-sentence`} data-nm-sentence>{stageSentence(model, stage)}</p>
      {stage <= 2 && <p className="nm-sentence" data-nm-facts-how>Facts are read from what the provider&rsquo;s model list reported and from LocAI&rsquo;s own price and limit tables, plus anything you add by hand below. This screen makes no model call and no paid request; &ldquo;Gather facts&rdquo; only opens a research draft, which is sent only if you send it.</p>}
      <ul className="nm-facts-list" aria-label="What is known" data-nm-facts>
        {checklist.map(f => <li key={f.id} className={f.known ? '' : 'is-unknown'} data-fact={f.id}>{f.label}: {f.known ? `known (${f.detail})` : 'not known yet'}</li>)}
      </ul>
      <ButtonRow>
        {action
          ? <Button variant="primary" data-primary={action.id} disabled={action.id === 'ready' && missing.length > 0} aria-describedby={`${idPrefix}-sentence`} onClick={run}>{action.label}</Button>
          : <span className="nm-sentence">Nothing more to do.</span>}
      </ButtonRow>
      {handed !== null && <>
        <p className="nm-status" role="status" data-nm-handed>Saved as wire-in-{model.model}.md and copied. Wiring a model in changes LocAI&rsquo;s own code, so a builder has to do it; this app can&rsquo;t.</p>
        <Disclosure title="The brief" defaultOpen><TextArea readOnly width="full" rows={10} className="nm-brief-text" value={handed} aria-label={`Brief for ${label ?? model.model}`} onFocus={e => e.currentTarget.select()} /></Disclosure>
      </>}
      {stage < 4 && <Disclosure title="Add what you found" data-nm-record>
        <div className="nm-fact-form">
          <Select<PacketField> label="Which fact" value={field} options={FACT_FIELDS} onChange={setField} width="lg" />
          <Field aria-label="What you found" placeholder="The value" width="sm" value={value} onChange={e => setValue(e.target.value)} />
          <Field aria-label="Where you found it" placeholder="Where (page or name)" width="md" value={source} onChange={e => setSource(e.target.value)} />
          <Button size="sm" onClick={() => saveFact(true)} disabled={!value.trim()}>Save</Button>
          <Button size="sm" variant="quiet" onClick={() => saveFact(false)}>Looked, not published</Button>
        </div>
      </Disclosure>}
      <Disclosure title="More ways to do this" data-nm-more>
        <ButtonRow aria-label="Other ways to work on this model">
          {ROUTES.filter(r => r.id !== 'hub' || hubOk).map(r => <Button key={r.id} variant="secondary" size="sm" data-route={r.id} onClick={() => route(r.id)}>{r.label}</Button>)}
          {stage === 3 && hubOk && <Button variant="secondary" size="sm" data-route="hub-alt" onClick={() => route('hub')}>Use the Hub preset instead of a builder</Button>}
        </ButtonRow>
      </Disclosure>
    </Surface>
  );
}

export function NewModelsSpace(props: NewModelsSpaceProps) {
  const [, setVersion] = useState(0);
  const [provider, setProvider] = useState<string>('all');
  const [kind, setKind] = useState<IntakeKind | 'all'>('all');
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [undo, setUndo] = useState<string[]>([]);
  const [batchError, setBatchError] = useState('');
  useEffect(() => subscribeIntake(() => setVersion(v => v + 1)), []);

  const all = pendingDiscoveries();
  const dismissed = discoveries({ includeDismissed: true }).filter(d => d.dismissed && d.lifecycle === 'new');
  const providers = useMemo(() => [...new Set(all.map(d => d.provider))].sort(), [all.map(d => d.provider).join(',')]);
  const shown = all.filter(d => (provider === 'all' || d.provider === provider) && (kind === 'all' || intakeKind(d) === kind));
  const chat = shown.filter(d => intakeKind(d) === 'chat');
  const other = shown.filter(d => intakeKind(d) !== 'chat');
  // The count says exactly what the current filters list. With all kinds, only the chat models are open; the rest sit in the folded group.
  const scope = [kind === 'all' ? 'all kinds' : `${kind} only`, provider === 'all' ? '' : providerName(provider)].filter(Boolean).join(' · ');
  const countLabel = `${shown.length} of ${all.length} · ${scope}${kind === 'all' && other.length ? ` (${chat.length} chat shown here, ${other.length} other kinds in the folded group below)` : ''}`;
  const chosen = all.filter(d => selected.has(intakeKey(d)));
  const chosenChat = chosen.filter(d => isHubCandidate(d));
  const toggle = (d: DiscoveredModel, on: boolean) => setSelected(prev => { const next = new Set(prev); if (on) next.add(intakeKey(d)); else next.delete(intakeKey(d)); return next; });

  const notForLocai = () => {
    for (const d of chosen) setDiscoveryState(d.provider, d.model, { dismissed: true });
    setUndo(chosen.map(intakeKey)); setSelected(new Set());
  };
  const undoDismiss = () => {
    for (const k of undo) { const d = discoveries({ includeDismissed: true }).find(x => intakeKey(x) === k); if (d) setDiscoveryState(d.provider, d.model, { dismissed: false }); }
    setUndo([]);
  };
  const sendBatch = () => {
    setBatchError('');
    try { const batch = prepareIntegrationBatch(chosenChat); setSelected(new Set()); props.onBatch?.(batch); }
    catch (error) { setBatchError(error instanceof Error ? error.message : String(error)); }
  };
  const list = (items: DiscoveredModel[]) => items.map(d => <ModelEntry key={intakeKey(d)} model={d} selectable selected={selected.has(intakeKey(d))} onSelect={on => toggle(d, on)} props={props} />);

  return (
    <div className="nm-space" data-new-models-space>
      <Surface level={1}>
        <SurfaceHead level={3} title="New models" help="Models a provider lists that LocAI doesn't use yet. Each one moves through five steps, and a builder does the wiring." />
        <div className="nm-filters" role="group" aria-label="Filter new models">
          <Select<string> label="Provider" value={provider} width="sm" onChange={setProvider}
            options={[{ value: 'all', label: 'All providers' }, ...providers.map(p => ({ value: p, label: providerName(p) }))]} />
          <Segmented<IntakeKind | 'all'> label="Kind of model" tabs={KIND_TABS} value={kind} onChange={setKind} />
          <span className="nm-shown" data-nm-shown aria-live="polite">{countLabel}</span>
        </div>
        <p className="nm-sentence" data-nm-pick-help>The switch on each card picks it. Picked models can be sent to Model Integration together, or marked not for LocAI. Picking changes nothing by itself.</p>
      </Surface>

      {undo.length > 0 && <p className="nm-status" role="status" data-nm-undo>Marked {undo.length} {undo.length === 1 ? 'model' : 'models'} as not for LocAI. <Button size="sm" variant="quiet" onClick={undoDismiss}>Undo</Button></p>}
      {batchError && <p className="ui-alert" role="alert">{batchError}</p>}

      {chat.length > 0 && <><h3 className="nm-group-title">Chat models · {chat.length}</h3>{list(chat)}</>}
      {other.length > 0 && (
        <Disclosure key={kind} title={`Image, video, audio and other models · ${other.length}`} hint="Not Squad models" defaultOpen={kind !== 'all' && kind !== 'chat'} data-nm-nonchat>
          <div className="ui-stack">{list(other)}</div>
        </Disclosure>
      )}
      {!shown.length && <Surface level={1}><p className="nm-sentence" data-nm-empty>{all.length ? 'Nothing matches these filters.' : 'No new models right now. When a provider lists one LocAI has not seen, it shows up here.'}</p></Surface>}

      {chosen.length > 0 && (
        <Surface level={2} className="nm-selectbar" role="group" aria-label="What to do with the models you picked" data-nm-selectbar>
          <span className="nm-selectbar-count">{chosen.length} picked</span>
          <Button variant="quiet" size="sm" onClick={() => { setSelected(new Set()); setBatchError(''); }}>Clear</Button>
          {props.onBatch && <Button variant="secondary" size="sm" data-learn-selected disabled={!chosenChat.length} onClick={sendBatch}
            title="One research job per chat model, one approval for all of them">Send {chosenChat.length} to Model Integration</Button>}
          <Button variant="danger" size="sm" data-not-for-locai onClick={notForLocai}>Not for LocAI</Button>
        </Surface>
      )}

      {dismissed.length > 0 && (
        <Disclosure title={`Marked not for LocAI · ${dismissed.length}`} data-nm-dismissed>
          <ul className="ui-list">{dismissed.map(d => <li key={intakeKey(d)} className="ui-list-row">
            <span><span className="ui-list-title">{d.model}</span><br /><span className="ui-list-meta">{providerName(d.provider)}</span></span>
            <Button size="sm" variant="quiet" data-bring-back={intakeKey(d)} onClick={() => setDiscoveryState(d.provider, d.model, { dismissed: false })}>Bring back</Button>
          </li>)}</ul>
        </Disclosure>
      )}

      <section className="nm-space" aria-labelledby="nm-recent" data-nm-recent>
        <h3 id="nm-recent" className="nm-group-title">Recently added</h3>
        {RECENTLY_ADDED.map(m => <ModelEntry key={intakeKey(m)} model={m} label={m.label} props={props} />)}
      </section>

      <Disclosure title="What counts as wired in" data-nm-rules>
        <p>A model showing up in a menu doesn&rsquo;t mean LocAI supports it. It counts as wired in only when LocAI holds its exact facts and its exact price, and every place that offers it agrees: Interact, Projects, Roundtable, the Hub and Squad.</p>
        <p>A model never borrows a neighbour&rsquo;s price. No price, no support. A provider listing a model doesn&rsquo;t change that.</p>
        <p>Wiring a model in changes LocAI&rsquo;s own code, so a builder does it. Nothing switches to a new model on its own.</p>
        <p>Proven means two things: its request tests are in, and you have sent it one real message.</p>
      </Disclosure>
    </div>
  );
}
