/* ── NewModelsSpace (v6.8.7.2 Gate 6, D12) — Hub › Squad › New models ──────────────────────────────────────────────────────
   The home of the new-model intake. Every model card shows the same five steps; the step is READ from the registries
   (modelIntake.ts), never declared. One primary button per step; the other routes sit under "More ways to do this".
   Nothing here wires a model in: that changes LocAI's source, so it is handed to a builder.
   v6.8.8.12 session 2A (B3). The cards stand in columns by the page's own width (one, two, three; container `nm`). The first
   step's one button asks TIA to gather the facts, for free: before, a blue "Gather facts" beside it threw Ty into Interact › GPT
   with a research draft; that draft is under "More ways to do this". Picking a card is a light button, and a card is drawn
   again only when it or its facts change: before, one switch drew every card and read every fact again. What to do with the
   picked ones is a bar at the foot of the page, in the page's own flow, opaque and full width.
   v6.8.8.12 session 2B (0.3). Each card listens for its own model only (its facts, its look-up, its check), so TIA filling in one
   model draws one card, never the other 78. The page opens on the 12 newest or in progress; an untouched model's parameters are
   one line until opened.
   v6.8.8.12 session 3 (A3; Ty 12-23). A card is one strip of buttons and one table. Before, the buttons stood in three places down
   three screens, and each fact was said up to three times ("What TIA found", "What is known", "Parameters"). The strip goes in the
   order of the work (gather, confirm prices, Decision check, ready, Hub), its next step the strong button; the table has each fact once
   (modelIntake.factTable). Who reads the pages is his choice beside the button (utils/factReader.ts), apart from TIA's own brain. */
import { memo, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Badge, Button, ButtonRow, Disclosure, Field, IconButton, Segmented, Select, Surface, SurfaceHead, TextArea } from './ui';
import { DecisionCheckRows } from './DecisionCheckRows';
import { decisionCheckReady } from '../utils/decisionCheck';
import { JudgeSelect, useJudge } from './PlanDecisionCheck';
import { checkModel, modelCheckOf, modelCheckPlan, modelCheckRevision, modelCheckRunning, subscribeModelChecks } from '../utils/modelDecisionCheck';
import {
  discoveries, pendingDiscoveries, setDiscoveryState, learnAndIntegrate, updatePacketFact,
  packetFor, confirmPacketPrices, unconfirmedPrices, localDay, PACKET_FIELDS, PACKET_FIELD_KIND,
  type DiscoveredModel, type ModelChange, type PacketField, type PacketSurface, type QualificationPacket,
} from '../utils/modelDiscovery';
import { chooseFactReader, chosenFactReader, FACT_READERS, factReaderNow, subscribeFactReader, type FactReaderId } from '../utils/factReader';
import { hubUsd } from '../utils/hubSessionSpend';
import { packetReaderKey, packetRunFor, requestPacketRun, subscribePacketReader, subscribePacketRun } from '../utils/tai/analyst/runs';
import {
  RECENTLY_ADDED, STAGES, STAGE_NAMES, readinessMissing, factTable, fieldGroupsFor, FIELD_LABEL, intakeKey, intakeKind, intakeStage, integrationBrief, integrationJob,
  markReady, recordUpdates, recordUpdateJob, shortDate, stageSentence, subscribeIntake, subscribeIntakeOf, intakeRevision, generativeKind, type FactGroup, type FactRow, type FactState, type IntakeField, type IntakeKind, type IntakeModel, type IntakeStage,
} from '../utils/modelIntake';
import { providerName } from '../utils/providerNames';

const ROUTES: Array<{ id: PacketSurface; label: string }> = [
  { id: 'interact', label: 'Interact' },
  { id: 'projects', label: 'Project' },
  { id: 'roundtable', label: 'Roundtable' },
];
const KIND_TABS: ReadonlyArray<{ id: IntakeKind | 'all'; label: string }> = [
  { id: 'all', label: 'All kinds' }, { id: 'chat', label: 'Chat' }, { id: 'image', label: 'Image' },
  { id: 'video', label: 'Video' }, { id: 'audio', label: 'Audio' }, { id: 'other', label: 'Other' },
];
/* v6.8.8.5 session 2 (Gate B, B5): every field of the packet can be entered by hand, in its group (before, six). */
const FIELD_HINT: Partial<Record<IntakeField, string>> = {
  'pricing.input': '$ per million tokens', 'pricing.output': '$ per million tokens', 'pricing.cachedInput': '$ per million tokens',
  'limits.context': 'tokens', 'limits.maxOutput': 'tokens', 'tools.functionCalling': 'yes or no', 'tools.structuredOutput': 'yes or no',
  'gen.price': 'for example $0.04 per image', 'gen.duration': 'seconds',
  /* v6.8.8.5 session 5 (X6): a model's price modes, as its provider's page states them; put the page in the source box. */
  'pricing.cacheWrite': '$ per million tokens', 'pricing.longContext': 'for example: above 272K input tokens, input and cache ×2, output ×1.5',
  'pricing.batch': 'for example: 50% of standard on input and output', 'pricing.fast': 'for example: 2 times standard',
};
/* v6.8.8.5 session 4 (Gate G): the facts that can be entered are the model's own groups (an image or video model's request
   fields, not a chat model's context and tools). */
const factFields = (m: IntakeModel): ReadonlyArray<{ value: IntakeField; label: string }> => fieldGroupsFor(m).flatMap(g => g.fields.map(f => ({ value: f, label: `${g.label} · ${FIELD_LABEL[f]}${FIELD_HINT[f] ? ` (${FIELD_HINT[f]})` : ''}` })));
const isPacketField = (f: IntakeField): f is PacketField => (PACKET_FIELDS as readonly string[]).includes(f);
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

export interface NewModelsSpaceProps {
  /** Hand a model's facts to a research surface (App.routeQualificationPacket). */
  onRoute?: (surface: PacketSurface, packet: QualificationPacket) => void;
  /** Open the model's provider chat so Ty can send it one real message. */
  onSendTest?: (model: IntakeModel) => void;
  /** v6.8.8.4 Gate D2: open the Hub's one box with the integration job for this model (modelIntake integrationJob).
   *  v6.8.8.5 session 2 (Gate B, B1): also for the picked models together ("Integrate N with the Hub"), the same path. */
  onIntegrate?: (req: import('../utils/hubBrief').BriefJobRequest) => void;
  /** v6.8.8.12 s2A (B2): what a Decision check cost, for the provider's running total (its ledger row is already written). */
  onCheckSpend?: (usd: number, provider: string) => void;
  /** v6.8.8.12 s3 (0.2): what reading a model's pages on his own key cost (null: the provider reported none). */
  onFactSpend?: (usd: number | null, provider: string) => void;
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

/* ── v6.8.8 Gate A — gathering a model's facts: TIA opens the pages, a reader he chose reads them (v6.8.8.12 s3, utils/factReader.ts), and
   every fact ends with its source page or as not found, with why. Prices stay unresolved until Ty presses Confirm. ── */
export const PACKET_FIELD_LABEL: Readonly<Record<PacketField, string>> = FIELD_LABEL;
/* v6.8.8 close (F9): every date on the card comes from one formatter, in Ty's own zone. */
const readOn = (t?: number) => localDay(t);
/** The same day without its year, for a row; the whole date is the link's tooltip. */
const dayOf = (t: number) => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' });
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u.slice(0, 40); } };
type AskTarget = Pick<DiscoveredModel, 'provider' | 'model' | 'firstSeenAt' | 'account' | 'facts'>;
/** Asking for a model's facts, and where that stands. TIA's host runs it (analyst/runs.ts): the Hub never imports the runner. */
function useTiaPacket(model: AskTarget, onSpend?: NewModelsSpaceProps['onFactSpend']) {
  const key = intakeKey(model), now = () => packetRunFor(key);
  const run = useSyncExternalStore(useCallback(f => subscribePacketRun(key, f), [key]), now, now), packet = packetFor(model.provider, model.model);
  const [error, setError] = useState('');
  const ask = async (reader: FactReaderId) => { setError(''); try { await requestPacketRun(model as never, { reader, onSpend }); } catch (e) { setError(`It didn’t start: ${(e as Error).message}`); } };
  return { run, packet, error, ask: (reader: FactReaderId) => void ask(reader), looked: !!packet && PACKET_FIELDS.some(f => packet.facts[f]?.by === 'tia') };
}
/** Who reads the pages: one choice for every card (utils/factReader.ts). One that cannot read now is listed with why. */
export function ReaderSelect({ disabled = false }: { disabled?: boolean }) {
  const chosen = useFactReader();
  return <Select<FactReaderId> label="Who reads the pages" width="sm" portal className="nm-reader" disabled={disabled} value={chosen} data-nm-reader={chosen} onChange={chooseFactReader}
    options={FACT_READERS.map(r => { const now = factReaderNow(r.id); return now.id === 'local' ? { value: r.id, label: now.label, hint: 'TIA’s own free brains' } : now.ready ? { value: r.id, label: now.label, hint: `your key, ${now.about}` } : { value: r.id, label: now.label, hint: now.reason, disabled: true }; })} />;
}
const useFactReader = (): FactReaderId => useSyncExternalStore(subscribeFactReader, chosenFactReader, chosenFactReader);

/** What the look-up is doing, and how the last one ended. */
function RunLine({ tiaRun }: { tiaRun: ReturnType<typeof useTiaPacket> }) {
  const { run, error } = tiaRun;
  if (error) return <p className="ui-alert" role="alert">{error}</p>;
  if (run?.state === 'running') return <div className="nm-run" data-tia-packet>
    <p className="nm-status" role="status" data-tia-packet-progress>{run.reader ? `${run.reader}: ` : ''}{run.step}{run.total ? ` (${run.done} of ${run.total} facts)` : ''}.</p>
    {/* v6.8.8.5 session 3 (Gate C1): what is being searched for or read this moment. */}
    {(run.reading?.length || run.searching) && <p className="nm-status" data-tia-packet-now>
      {run.reading?.length ? <>Reading {run.reading.map((u, i) => <span key={u}>{i ? ', ' : ''}<a href={u} target="_blank" rel="noreferrer">{hostOf(u)}</a></span>)}</> : <>Searching for “{run.searching}”</>}
    </p>}
  </div>;
  if (run?.state === 'web-off') return <p className="nm-status" role="status" data-tia-packet-web-off>{run.text}</p>;
  const cost = run?.usd === undefined ? '' : run.usd === null ? ' · cost not reported' : ` · ${hubUsd(run.usd)}`;
  if (run?.state === 'failed') return <p className="ui-alert" role="alert" data-tia-packet-failed>{run.text}{cost}</p>;
  if (run?.state === 'done' && run.reader) return <p className="nm-status" role="status" data-tia-packet-read-by>Read by {run.reader}{cost}</p>;
  return null;
}

const STATE_PILL: Readonly<Record<FactState, { word: string; tone: 'good' | 'warn' | 'bad' | 'neutral' }>> = { confirmed: { word: 'Confirmed', tone: 'good' }, 'needs-confirm': { word: 'Needs confirm', tone: 'warn' }, missing: { word: 'Missing', tone: 'bad' }, optional: { word: 'Optional', tone: 'neutral' } };
type SaveFact = (field: IntakeField, known: boolean, value: string, source: string) => void;
function FactEditor({ row, onSave, onClose }: { row: FactRow; onSave: SaveFact; onClose: () => void }) {
  const [value, setValue] = useState(row.state === 'optional' ? '' : row.value ?? ''), [source, setSource] = useState('');
  const save = (known: boolean) => { if (known && !value.trim()) return; onSave(row.field, known, value, source); onClose(); };
  return <div className="nm-fact-form nm-fact-edit" data-nm-fact-edit={row.field} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
    <Field autoFocus aria-label={row.label} placeholder={FIELD_HINT[row.field] ?? 'The value'} width="md" value={value} onChange={e => setValue(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') save(true); }} />
    <Field aria-label={`Where you found the ${row.label.toLowerCase()}`} placeholder="Where (page or name)" width="md" value={source} onChange={e => setSource(e.target.value)} />
    <Button size="sm" disabled={!value.trim()} onClick={() => save(true)}>Save</Button>
    <Button size="sm" variant="quiet" onClick={() => save(false)}>Looked, not published</Button>
    <Button size="sm" variant="quiet" onClick={onClose}>Cancel</Button>
  </div>;
}
function FactLine({ row, editing, onEdit, onSave }: { row: FactRow; editing: boolean; onEdit: (f: IntakeField | null) => void; onSave: SaveFact }) {
  const pill = STATE_PILL[row.state], when = row.confirmedAt ? `confirmed by you ${dayOf(row.confirmedAt)}` : row.readAt ? dayOf(row.readAt) : '';
  /* a page's own name, without its site's ("Claude Opus 5.6 - Claude Platform Docs") */
  const page = row.url ? (row.source === row.url ? hostOf(row.url) : row.source?.split(/\s+[-|·–—]\s+/)[0] || hostOf(row.url)) : '';
  return <li className={`nm-fact is-${row.state}`} data-fact={row.field} data-state={row.state}>
    <span className="nm-fact-label">{row.label}</span>
    <span className="nm-fact-value">{row.value ?? <span className="nm-fact-none">not known</span>}</span>
    <span className="nm-fact-source">{row.url ? <a href={row.url} target="_blank" rel="noreferrer" title={`${row.source} · ${readOn(row.readAt)}`}>{page}</a> : row.source}{when && <span className="nm-fact-when">{row.url ? ' · ' : ''}{when}</span>}
      {row.why && <span className="nm-fact-why" data-fact-why>{row.why}{row.pages?.length ? <> ({row.pages.map((u, i) => <span key={u}>{i ? ', ' : ''}<a href={u} target="_blank" rel="noreferrer">{hostOf(u)}</a></span>)})</> : null}</span>}</span>
    {/* red only where someone looked and it was not there; a model nobody has looked at is not a page of failures */}
    <Badge tone={row.state === 'missing' && !row.why ? 'neutral' : pill.tone}>{pill.word}</Badge>
    <IconButton icon="edit" label={`Edit ${row.label.toLowerCase()}`} aria-expanded={editing} data-nm-edit={row.field} onClick={() => onEdit(editing ? null : row.field)} />
    {editing && <FactEditor row={row} onSave={onSave} onClose={() => onEdit(null)} />}
  </li>;
}
/** v6.8.8.12 s3 (A3): every fact of the model once, by group. What nobody knows and nothing waits for is one line until he opens it. */
function FactTable({ groups, onSave }: { groups: readonly FactGroup[]; onSave: SaveFact }) {
  const [all, setAll] = useState(false), [editing, setEditing] = useState<IntakeField | null>(null);
  const quiet = (r: FactRow) => r.state === 'optional' && (r.value === undefined || !r.why), folded = groups.reduce((n, g) => n + g.rows.filter(quiet).length, 0);
  return <div className="nm-table" data-nm-facts>
    {groups.map(g => { const rows = all ? g.rows : g.rows.filter(r => !quiet(r)); return rows.length > 0 && <section key={g.id} className="nm-table-group" data-fact-group={g.id} aria-label={g.label}>
      <h5 className="nm-param-group-title">{g.label}</h5>
      <ul>{rows.map(r => <FactLine key={r.field} row={r} editing={editing === r.field} onEdit={setEditing} onSave={onSave} />)}</ul>
    </section>; })}
    {folded > 0 && <Button size="sm" variant="quiet" className="nm-table-more" data-nm-optional={folded} aria-expanded={all} onClick={() => setAll(v => !v)}>{all ? 'Hide the optional facts nobody has found' : `${folded} optional fact${folded === 1 ? '' : 's'} not found yet · show`}</Button>}
  </div>;
}

type CardModel = IntakeModel & Partial<Pick<DiscoveredModel, 'account'>>;
const ModelEntry = memo(function ModelEntry({ model, label, selectable, selected, onSelect, props }: {
  model: CardModel; label?: string; selectable?: boolean; selected?: boolean; onSelect?: (key: string, next: boolean) => void; props: NewModelsSpaceProps;
}) {
  const key = intakeKey(model);
  const now = () => intakeRevision(key), revision = useSyncExternalStore(useCallback(f => subscribeIntakeOf(key, f), [key]), now, now);
  /* Read once per change of this model, never per click: each of these walks the registries for it. */
  const { stage, missing, groups, sentence, updates } = useMemo(() => { const at = intakeStage(model);
    return { stage: at, missing: readinessMissing(model), groups: factTable(model), sentence: stageSentence(model, at), updates: at >= 4 ? recordUpdates(model).length : 0 };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `revision` is this model's own change counter
  }, [model, revision]);
  const [handed, setHanded] = useState<string | null>(null);
  const [field, setField] = useState<IntakeField>(() => (generativeKind(model) ? 'gen.price' : 'pricing.input'));
  const [value, setValue] = useState('');
  const [source, setSource] = useState('');
  const asDiscovered = model as DiscoveredModel;
  const packetOf = () => learnAndIntegrate({ provider: asDiscovered.provider as DiscoveredModel['provider'], model: model.model, firstSeenAt: model.firstSeenAt ?? Date.now(), account: asDiscovered.account });
  const tiaRun = useTiaPacket({ provider: asDiscovered.provider, model: model.model, firstSeenAt: model.firstSeenAt ?? 0, account: asDiscovered.account, facts: asDiscovered.facts }, props.onFactSpend), gathering = tiaRun.run?.state === 'running';
  /* Who would read: his choice, or, on Local, whichever of her free brains is up (told by her host). */
  const reader = factReaderNow(useFactReader()), freeReader = useSyncExternalStore(subscribePacketReader, packetReaderKey, packetReaderKey);
  const prices = stage < 4 ? unconfirmedPrices(tiaRun.packet) : [];
  /* The Decision check of the card as it stands. */
  const checkRevision = () => modelCheckRevision(key);
  useSyncExternalStore(subscribeModelChecks, checkRevision, checkRevision); useJudge();
  const plan = useMemo(() => modelCheckPlan(model), [model, revision]);   // eslint-disable-line react-hooks/exhaustive-deps -- as above
  const checking = modelCheckRunning(model), checked = modelCheckOf(model, plan), judge = decisionCheckReady(), canCheck = stage < 4 && plan.items.length > 0;
  const route = (surface: PacketSurface) => { const packet = packetOf(); props.onRoute?.(surface, packet); };
  const saveFact: SaveFact = (f, known, text, from) => {
    const when = shortDate(Date.now()), num = Number(text.replace(/[,_\s$]/g, ''));
    updatePacketFact(packetOf().id, f, known
      ? { value: isPacketField(f) && (PACKET_FIELD_KIND[f] === 'count' || PACKET_FIELD_KIND[f] === 'price') && Number.isFinite(num) ? num : text.trim(), status: 'known' as const, by: 'ty' as const, source: `${from.trim() || 'Ty'}, ${when}` }
      : { value: null, status: 'unknown' as const, source: `${from.trim() || 'looked, not published'}, ${when}` });
  };
  const saveTyped = (known: boolean) => { if (known && !value.trim()) return; saveFact(field, known, value, source); setValue(''); setSource(''); };
  const idPrefix = `nm-${key.replace(/[^\w-]/g, '_')}`;
  /* One strong button: the next thing to do. */
  const next = stage >= 4 ? 'test' : stage === 3 ? 'integrate' : gathering ? '' : prices.length ? 'confirm' : !missing.length ? 'ready' : 'gather';
  const as = (id: string) => ({ variant: next === id ? 'primary' as const : 'secondary' as const, ...(next === id ? { 'data-primary': id } : {}) });
  const gatherTitle = !reader.ready ? reader.reason : reader.id === 'local' ? `Free: TIA opens the model’s own page and its provider’s prices in LocAI Browser, and ${freeReader || 'Apple’s on-device model'} reads them.`
    : `${reader.label} reads the model’s own page and its provider’s prices whole, once, on your key: ${reader.about}. LocAI checks every fact against the page’s own words. Prices wait for you to confirm. If the model’s page does not open, it may search the web for it, which costs a few cents more.`;
  return (
    <Surface as="article" level={1} className="nm-entry" data-discovery={key} data-stage={stage} aria-labelledby={`${idPrefix}-name`}>
      <div className="nm-entry-head">
        <div>
          <h4 id={`${idPrefix}-name`} className="nm-entry-name">{label ?? model.model}</h4>
          <p className="nm-entry-meta">{label ? `${model.model} · ` : ''}{providerName(model.provider)}{model.firstSeenAt ? ` · spotted ${ago(model.firstSeenAt)}` : ''}{intakeKind(model) !== 'chat' ? ` · ${intakeKind(model)}` : ''}</p>
        </div>
        {selectable && <button type="button" className={`nm-pick${selected ? ' is-on' : ''}`} aria-pressed={!!selected} aria-label={`Select ${label ?? model.model} for a batch`} data-nm-select={key} onClick={() => onSelect?.(key, !selected)}>{selected ? 'Selected ✓' : 'Select for batch'}</button>}
      </div>
      <ol className="nm-steps" aria-label={`Where ${label ?? model.model} is on its way in`}>
        {STAGES.map(n => {
          const state = n < stage ? 'done' : n === stage ? 'current' : 'next';
          return <li key={n} className={`nm-step is-${state}`} data-step={n} aria-current={state === 'current' ? 'step' : undefined}>
            <span>{n}. {STAGE_NAMES[n as IntakeStage]}</span><span className="nm-sr">{state === 'done' ? ' (done)' : state === 'current' ? ' (this is where it is now)' : ' (not yet)'}</span>
          </li>;
        })}
      </ol>
      {/* v6.8.8.12 s3 (A3): everything he can do with the model, in one strip, in the order it is done. */}
      <div className="nm-strip" role="group" aria-label={`What to do with ${label ?? model.model}`} data-nm-strip>
        {stage < 4 && <span className="nm-strip-part">
          <Button size="sm" {...as('gather')} data-tia-packet-ask disabled={gathering || !reader.ready} title={gatherTitle} onClick={() => tiaRun.ask(reader.id)}>{gathering ? 'Gathering…' : `${tiaRun.looked ? 'Gather again' : 'Gather facts'}${reader.id !== 'local' && reader.ready ? ` (${reader.about})` : ''}`}</Button>
          <ReaderSelect disabled={gathering} />
        </span>}
        {prices.length > 0 && <Button size="sm" {...as('confirm')} data-tia-packet-confirm title={`Not used until you confirm: ${prices.map(f => `${FIELD_LABEL[f].toLowerCase()} ${tiaRun.packet!.facts[f].candidate!.stated}`).join(', ')}. Check them against the page in the table below.`} onClick={() => { confirmPacketPrices(tiaRun.packet!.id, prices); }}>Confirm {prices.length === 1 ? 'price' : `prices (${prices.length})`}</Button>}
        {canCheck && <span className="nm-strip-part" data-nm-check>
          <Button size="sm" variant="secondary" data-nm-check-run disabled={!judge.ready || checking || gathering} title={judge.ready ? `${judge.label} reads the passages these facts came from and says whether they really say so. Under a tenth of a cent.` : judge.reason} onClick={() => void checkModel(model, { onSpend: props.onCheckSpend })}>{checking ? 'Checking…' : checked ? 'Check again' : 'Decision check'}</Button>
          <JudgeSelect disabled={checking} />
        </span>}
        {stage < 3 && <Button size="sm" {...as('ready')} className={!missing.length ? 'nm-go' : undefined} data-nm-ready disabled={missing.length > 0} aria-describedby={`${idPrefix}-sentence`} title={missing.length ? `Still needed: ${missing.join(', ').toLowerCase()}.` : 'Everything needed to wire it in is known.'} onClick={() => markReady(model)}>Mark ready</Button>}
        {stage === 3 && <>
          <Button size="sm" {...as('integrate')} data-nm-integrate disabled={!props.onIntegrate} title="Opens the Hub with a job on LocAI's own code for this model: its gaps as the acceptance lines and its facts as a file. You see the crew and the estimate; nothing is spent until you press Start. Start is offered only when the crew can finish the job; if it cannot, the box says why before anything is spent." onClick={() => props.onIntegrate?.(integrationJob({ ...model, label }))}>Integrate with the Hub</Button>
          {/* v6.8.8.4 Gate D2: the brief download stays, as the secondary action. */}
          <Button size="sm" variant="quiet" data-nm-brief onClick={() => { const text = integrationBrief({ ...model, label }); deliverBrief(text, `wire-in-${model.model}.md`); setHanded(text); }}>Download the brief</Button>
        </>}
        {stage === 4 && <Button size="sm" {...as('test')} onClick={() => props.onSendTest?.(model)}>Send a test message</Button>}
        {/* v6.8.8.5 session 5 (X6): a wired-in model's record takes the price modes entered on the card, through the Hub. */}
        {stage >= 4 && props.onIntegrate && updates > 0 && <Button size="sm" variant="secondary" data-nm-update-record
          title="Opens the Hub with a job on LocAI's own code that writes the facts entered here into this model's record, each with its source. You see the crew and the estimate; nothing is spent until you press Start."
          onClick={() => { const job = recordUpdateJob({ ...model, label }); if (job) props.onIntegrate?.(job); }}>Update its record with the Hub ({updates})</Button>}
      </div>
      <p className="nm-sentence" id={`${idPrefix}-sentence`} data-nm-sentence>{sentence}{stage < 4 && !reader.ready ? ` ${reader.label} cannot read now: ${reader.reason}` : ''}{canCheck && !judge.ready ? ` Decision check is off: ${judge.reason}` : ''}</p>
      {stage < 4 && <RunLine tiaRun={tiaRun} />}
      {stage < 4 && checked && <div className="nm-check"><DecisionCheckRows result={checked} />
        {plan.byHand.length > 0 && <p className="ui-note" data-nm-check-by-hand>Not checked, no passage kept: {plan.byHand.join(', ').toLowerCase()}.</p>}</div>}
      <FactTable groups={groups} onSave={saveFact} />
      {handed !== null && <>
        <p className="nm-status" role="status" data-nm-handed>Saved as wire-in-{model.model}.md and copied. Wiring a model in changes LocAI&rsquo;s own code, so a builder has to do it; this app can&rsquo;t.</p>
        <Disclosure title="The brief" defaultOpen><TextArea readOnly width="full" rows={10} className="nm-brief-text" value={handed} aria-label={`Brief for ${label ?? model.model}`} onFocus={e => e.currentTarget.select()} /></Disclosure>
      </>}
      <div className="nm-foot">
        {/* v6.8.8.5 session 5 (X6): also once wired in, so a price mode or a correction can be entered for its record. */}
        <Disclosure lazy title="Add what you found" data-nm-record>
          <div className="nm-fact-form">
            <Select<IntakeField> label="Which fact" value={field} options={factFields(model)} onChange={setField} width="lg" portal />
            <Field aria-label="What you found" placeholder="The value" width="sm" value={value} onChange={e => setValue(e.target.value)} />
            <Field aria-label="Where you found it" placeholder="Where (page or name)" width="md" value={source} onChange={e => setSource(e.target.value)} />
            <Button size="sm" onClick={() => saveTyped(true)} disabled={!value.trim()}>Save</Button>
            <Button size="sm" variant="quiet" onClick={() => saveTyped(false)}>Looked, not published</Button>
          </div>
        </Disclosure>
        <Disclosure lazy title="More ways to do this" data-nm-more>
          <ButtonRow aria-label="Other ways to work on this model">
            <span className="ui-note">Opens a research draft there; nothing is sent until you send it.</span>
            {ROUTES.map(r => <Button key={r.id} variant="secondary" size="sm" data-route={r.id} onClick={() => route(r.id)}>{r.label}</Button>)}
          </ButtonRow>
        </Disclosure>
      </div>
    </Surface>
  );
});

/** How many cards a list opens with; the rest are one press away. */
export const CARDS_SHOWN = 12;
interface PageData { all: DiscoveredModel[]; dismissed: DiscoveredModel[]; stages: ReadonlyMap<string, IntakeStage> }
/** What the page itself reads. A change that names one model re-reads that model alone; the same object back means nothing the page
 *  shows outside that model's own card changed. */
function readPage(prev?: PageData, change?: ModelChange): PageData {
  const recent = RECENTLY_ADDED.find(m => intakeKey(m) === change?.key), one = prev && change ? prev.all.find(m => intakeKey(m) === change.key) ?? recent : undefined;
  if (prev && change && !change.list) {
    if (!one) return prev;
    const at = intakeStage(one);
    return prev.stages.get(change.key) === at ? prev : { ...prev, stages: new Map(prev.stages).set(change.key, at) };
  }
  const all = pendingDiscoveries(), kept = change ? prev?.stages : undefined;
  return { all, dismissed: discoveries({ includeDismissed: true }).filter(d => d.dismissed && d.lifecycle === 'new'),
    stages: new Map<string, IntakeStage>([...all, ...RECENTLY_ADDED].map(m => { const k = intakeKey(m); return [k, (k !== change?.key ? kept?.get(k) : undefined) ?? intakeStage(m)]; })) };
}
/** One group of cards: the newest, with those on their way in always among them, and the rest on demand. In the list's own order,
 *  so a card does not move while its facts come in. */
function CardList({ items, stageOf, children }: { items: DiscoveredModel[]; stageOf: (m: DiscoveredModel) => IntakeStage; children: (d: DiscoveredModel) => React.ReactNode }) {
  const [all, setAll] = useState(false), more = items.length > CARDS_SHOWN;
  const going = (d: DiscoveredModel) => stageOf(d) > 1 || packetRunFor(intakeKey(d))?.state === 'running';
  const first = new Set([...items.filter(going), ...items.filter(d => !going(d))].slice(0, CARDS_SHOWN));
  return <>
    <div className="nm-grid" data-nm-list>{(all || !more ? items : items.filter(d => first.has(d))).map(children)}</div>
    {more && <ButtonRow className="nm-more"><Button variant="secondary" data-nm-show-all aria-expanded={all} onClick={() => setAll(v => !v)}>{all ? `Show the newest ${CARDS_SHOWN}` : `Show all (${items.length})`}</Button></ButtonRow>}
  </>;
}

export function NewModelsSpace(props: NewModelsSpaceProps) {
  const [page, setPage] = useState<PageData>(readPage);
  const [provider, setProvider] = useState<string>('all');
  const [kind, setKind] = useState<IntakeKind | 'all'>('all');
  const [find, setFind] = useState('');
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [undo, setUndo] = useState<string[]>([]);
  const [batchError, setBatchError] = useState('');
  // A change of one model's facts draws its own card; the page is drawn again only when its lists or a stage changed.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one subscription for the page's life; `now` follows every change
  useEffect(() => { let now = page; return subscribeIntake(change => { const next = readPage(now, change); if (next !== now) { now = next; setPage(next); } }); }, []);
  const { all, dismissed, stages } = page;
  const stageOf = (m: Pick<IntakeModel, 'provider' | 'model'>) => stages.get(intakeKey(m)) ?? 1;
  const providers = useMemo(() => [...new Set(all.map(d => d.provider))].sort(), [all.map(d => d.provider).join(',')]);
  const words = find.trim().toLowerCase();
  const shown = all.filter(d => (provider === 'all' || d.provider === provider) && (kind === 'all' || intakeKind(d) === kind) && (!words || `${d.model} ${d.facts?.displayName ?? ''} ${providerName(d.provider)}`.toLowerCase().includes(words)));
  const chat = shown.filter(d => intakeKind(d) === 'chat');
  const other = shown.filter(d => intakeKind(d) !== 'chat');
  // The count says exactly what the current filters list. With all kinds, only the chat models are open; the rest sit in the folded group.
  const scope = [kind === 'all' ? 'all kinds' : `${kind} only`, provider === 'all' ? '' : providerName(provider)].filter(Boolean).join(' · ');
  const countLabel = `${shown.length} of ${all.length} · ${scope}${kind === 'all' && other.length ? ` (${chat.length} chat, ${other.length} other kinds in the folded group below)` : ''}`;
  /* v6.8.8.5 session 2 (Gate B, B1): a model under "Recently added" that is not wired in yet can be picked too (Carbon and
     Hydrogen on 12-03). */
  const recentOpen = RECENTLY_ADDED.filter(m => stageOf(m) < 4), recentDone = RECENTLY_ADDED.filter(m => stageOf(m) >= 4);
  const chosen: Array<IntakeModel & { label?: string }> = [...all.filter(d => selected.has(intakeKey(d))), ...recentOpen.filter(m => selected.has(intakeKey(m)))];
  /* "Integrate N with the Hub" takes the picked models that are ready to wire in (step 3), the same as one card's button.
     v6.8.8.5 session 4 (Gate G): image and video models too, since they go through the same intake; audio and other kinds
     have no record shape yet. */
  const chosenWireable = chosen.filter(d => ['chat', 'image', 'video'].includes(intakeKind(d)));
  const ready = chosenWireable.filter(m => stageOf(m) === 3);
  const notReady = chosenWireable.filter(m => stageOf(m) !== 3).map(m => m.label ?? m.model);
  const pick = useCallback((key: string, on: boolean) => setSelected(prev => { const next = new Set(prev); if (on) next.add(key); else next.delete(key); return next; }), []);

  const notForLocai = () => {
    const chosen = all.filter(d => selected.has(intakeKey(d)));
    for (const d of chosen) setDiscoveryState(d.provider, d.model, { dismissed: true });
    setUndo(chosen.map(intakeKey)); setSelected(new Set());
  };
  const undoDismiss = () => {
    for (const k of undo) { const d = discoveries({ includeDismissed: true }).find(x => intakeKey(x) === k); if (d) setDiscoveryState(d.provider, d.model, { dismissed: false }); }
    setUndo([]);
  };
  const integratePicked = () => {
    setBatchError('');
    try { const req = integrationJob(ready); setSelected(new Set()); props.onIntegrate?.(req); }
    catch (error) { setBatchError(error instanceof Error ? error.message : String(error)); }
  };
  const card = (d: DiscoveredModel) => <ModelEntry key={intakeKey(d)} model={d} selectable selected={selected.has(intakeKey(d))} onSelect={pick} props={props} />;
  const listKey = `${provider}:${kind}:${words}`;

  return (
    <div className="nm-page"><div className="nm-space" data-new-models-space data-batch={chosen.length ? '' : undefined}>
      <Surface level={1}>
        <SurfaceHead level={3} title="New models" help="Models a provider lists that LocAI doesn't use yet. Each one moves through five steps, and a builder does the wiring." />
        <div className="nm-filters" role="group" aria-label="Filter new models">
          <Select<string> label="Provider" value={provider} width="sm" onChange={setProvider}
            options={[{ value: 'all', label: 'All providers' }, ...providers.map(p => ({ value: p, label: providerName(p) }))]} />
          <Field aria-label="Find a model" placeholder="Find a model" width="sm" type="search" value={find} data-nm-find onChange={e => setFind(e.target.value)} />
          <Segmented<IntakeKind | 'all'> label="Kind of model" tabs={KIND_TABS} value={kind} onChange={setKind} />
          <span className="nm-shown" data-nm-shown aria-live="polite">{countLabel}</span>
        </div>
        <p className="nm-sentence" data-nm-pick-help>&ldquo;Gather facts&rdquo; opens the model&rsquo;s own page and its provider&rsquo;s prices and fills in the card. You choose who reads them: Claude or Gemini on your key, or Local for free. &ldquo;Select for batch&rdquo; picks a card: picked models that are ready go to the Hub together, in one job, and picked new ones can be marked not for LocAI. Selecting changes nothing by itself.</p>
      </Surface>

      {undo.length > 0 && <p className="nm-status" role="status" data-nm-undo>Marked {undo.length} {undo.length === 1 ? 'model' : 'models'} as not for LocAI. <Button size="sm" variant="quiet" onClick={undoDismiss}>Undo</Button></p>}
      {batchError && <p className="ui-alert" role="alert">{batchError}</p>}

      {chat.length > 0 && <><h3 className="nm-group-title">Chat models · {chat.length}</h3><CardList key={listKey} items={chat} stageOf={stageOf}>{card}</CardList></>}
      {other.length > 0 && (
        <Disclosure lazy key={kind} title={`Image, video, audio and other models · ${other.length}`} hint="Not Squad models" defaultOpen={kind !== 'all' && kind !== 'chat'} data-nm-nonchat>
          <CardList key={listKey} items={other} stageOf={stageOf}>{card}</CardList>
        </Disclosure>
      )}
      {!shown.length && <Surface level={1}><p className="nm-sentence" data-nm-empty>{all.length ? 'Nothing matches these filters.' : 'No new models right now. When a provider lists one LocAI has not seen, it shows up here.'}</p></Surface>}


      {dismissed.length > 0 && (
        <Disclosure title={`Marked not for LocAI · ${dismissed.length}`} data-nm-dismissed>
          <ul className="ui-list">{dismissed.map(d => <li key={intakeKey(d)} className="ui-list-row">
            <span><span className="ui-list-title">{d.model}</span><br /><span className="ui-list-meta">{providerName(d.provider)}</span></span>
            <Button size="sm" variant="quiet" data-bring-back={intakeKey(d)} onClick={() => setDiscoveryState(d.provider, d.model, { dismissed: false })}>Bring back</Button>
          </li>)}</ul>
        </Disclosure>
      )}

      {/* v6.8.8.13 s5 (C5). Cause: this list is written by hand, so a model stayed here in full for ever, long after it was wired in. What still
          needs work stands open; what is wired in (stage 4, read now, never written down) is one closed line. */}
      <div data-nm-recent>
        {recentOpen.length > 0 && <section className="nm-section" aria-labelledby="nm-recent" data-nm-recent-open>
          <h3 id="nm-recent" className="nm-group-title">Recently added</h3>
          <div className="nm-grid">{recentOpen.map(m => <ModelEntry key={intakeKey(m)} model={m} label={m.label} props={props} selectable selected={selected.has(intakeKey(m))} onSelect={pick} />)}</div>
        </section>}
        {recentDone.length > 0 && <Disclosure title={`Wired in recently (${recentDone.length})`} data-nm-recent-done>
          <div className="nm-grid">{recentDone.map(m => <ModelEntry key={intakeKey(m)} model={m} label={m.label} props={props} selectable={false} selected={false} onSelect={pick} />)}</div>
        </Disclosure>}
      </div>

      <Disclosure title="What counts as wired in" data-nm-rules>
        <p>A model showing up in a menu doesn&rsquo;t mean LocAI supports it. It counts as wired in only when LocAI holds its exact facts and its exact price, and every place that offers it agrees: Interact, Projects, Roundtable, the Hub and Squad.</p>
        <p>An image or video model counts as wired in when LocAI holds its one record (its price per image or second, and what each request sends), a test checks that request, and Generate offers it.</p>
        <p>A model never borrows a neighbour&rsquo;s price. No price, no support. A provider listing a model doesn&rsquo;t change that.</p>
        <p>Wiring a model in changes LocAI&rsquo;s own code, so a builder does it. Nothing switches to a new model on its own.</p>
        <p>Proven means two things: its request tests are in, and you have sent it one real message.</p>
      </Disclosure>

      {/* The foot of the page, after everything on it: full width and opaque, so a card is either above it or not shown. */}
      {chosen.length > 0 && (
        <div className="nm-selectbar" role="group" aria-label="What to do with the models you picked" data-nm-selectbar>
          <span className="nm-selectbar-count">{chosen.length} picked</span>
          <Button variant="quiet" size="sm" onClick={() => { setSelected(new Set()); setBatchError(''); }}>Clear</Button>
          {props.onIntegrate && <Button variant="primary" size="sm" data-integrate-picked disabled={!ready.length} onClick={integratePicked}
            title={`Opens the Hub's box with one job on LocAI's own code that wires in ${ready.length === 1 ? 'this model' : `these ${ready.length} models`}: one branch, one CI run per push, one draft, each model its own outcome. You see the crew and the estimate; nothing is spent until you press Start.${notReady.length ? ` Not ready to wire in yet: ${notReady.join(', ')}.` : ''}`}>Integrate {ready.length} with the Hub</Button>}
          {notReady.length > 0 && <span className="nm-sentence" data-integrate-not-ready>Not ready to wire in yet: {notReady.join(', ')}.</span>}
          {chosen.some(m => all.some(d => intakeKey(d) === intakeKey(m))) && <Button variant="danger" size="sm" data-not-for-locai onClick={notForLocai}>Not for LocAI</Button>}
        </div>
      )}
    </div></div>
  );
}
