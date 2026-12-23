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
   one line until opened. */
import { memo, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Button, ButtonRow, Disclosure, Field, Segmented, Select, Surface, SurfaceHead, TextArea } from './ui';
import { DecisionCheckRows } from './DecisionCheckRows';
import { decisionCheckReady } from '../utils/decisionCheck';
import { JudgeSelect, useJudge } from './PlanDecisionCheck';
import { checkModel, modelCheckOf, modelCheckPlan, modelCheckRevision, modelCheckRunning, subscribeModelChecks } from '../utils/modelDecisionCheck';
import { candidateProblem,
  discoveries, pendingDiscoveries, setDiscoveryState, learnAndIntegrate, updatePacketFact,
  packetFor, confirmPacketPrices, unconfirmedPrices, fitsPacketField, localDay, PACKET_FIELDS, PACKET_FIELD_KIND,
  type DiscoveredModel, type ModelChange, type PacketFact, type PacketField, type PacketSurface, type QualificationPacket,
} from '../utils/modelDiscovery';
import { packetReaderKey, packetReaderNow, packetRunFor, requestPacketRun, subscribePacketReader, subscribePacketRun } from '../utils/tai/analyst/runs';
import {
  RECENTLY_ADDED, STAGES, STAGE_NAMES, readinessMissing, factsChecklist, parameterRows, fieldGroupsFor, FIELD_LABEL, intakeKey, intakeKind, intakeStage, integrationBrief, integrationJob,
  markReady, primaryAction, recordUpdates, recordUpdateJob, shortDate, stageSentence, subscribeIntake, subscribeIntakeOf, intakeRevision, generativeKind, type IntakeField, type IntakeKind, type IntakeModel, type IntakeStage,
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

/* ── v6.8.8 Gate A — "Ask TIA to gather the facts" (the lead's "prepare the packet"; the card keeps plain words, see v6872 "no builder jargon"): her free web lookup fills every fact with its source page, or
   "unknown after looking" with the pages she read. Prices stay unresolved until Ty presses Confirm. ── */
export const PACKET_FIELD_LABEL: Readonly<Record<PacketField, string>> = FIELD_LABEL;
/* v6.8.8 close (F9): every TIA date on the card and in the summary under it comes from one formatter, in Ty's own zone. */
const readOn = (t?: number) => localDay(t);
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u.slice(0, 40); } };
/* v6.8.8 close (F6, F7, F8): a fact TIA kept before the field-type and provider-page checks, that fails them, shows as
   unknown after looking (as the summary does) until she looks again; such a price is not offered for confirmation. */
function PacketFactLine({ field, fact, offered, problem }: { field: PacketField; fact: PacketFact; offered: boolean; /** Gate C1: why a found price is not offered */ problem?: string | null }) {
  const label = PACKET_FIELD_LABEL[field];
  if (fact.status === 'known' && fact.sourceUrl && (fact.confirmedAt || fitsPacketField(field, fact.value))) return <li data-tia-fact={field} data-state="found">{label}: {fact.stated ?? String(fact.value)} · <a href={fact.sourceUrl} target="_blank" rel="noreferrer">{fact.sourceTitle || hostOf(fact.sourceUrl)}</a>, read {readOn(fact.fetchedAt)}{fact.confirmedAt ? ` · confirmed by you ${readOn(fact.confirmedAt)}` : ''}</li>;
  if (fact.candidate && offered) return <li data-tia-fact={field} data-state="price-unresolved">{label}: {fact.candidate.stated} · <a href={fact.candidate.sourceUrl} target="_blank" rel="noreferrer">{fact.candidate.sourceTitle || hostOf(fact.candidate.sourceUrl)}</a>, read {readOn(fact.candidate.fetchedAt)} · not confirmed yet</li>;
  const pages = fact.pagesRead ?? [];
  /* v6.8.8.5 session 3 (Gate C1): it says why: what was read and failed which check, or why no page loaded. */
  const why = problem ?? fact.why;
  return <li data-tia-fact={field} data-state="unknown-after-looking" className="is-unknown">{label}: unknown after looking{why ? <span data-tia-fact-why> · {why}</span> : null}{pages.length ? <> · pages read: {pages.map((u, i) => <span key={u}>{i ? ', ' : ''}<a href={u} target="_blank" rel="noreferrer">{hostOf(u)}</a></span>)}</> : ' · no page loaded'}</li>;
}
type AskTarget = Pick<DiscoveredModel, 'provider' | 'model' | 'firstSeenAt' | 'account' | 'facts'>;
/** Asking TIA to look a model's facts up, and where that stands. TIA's host runs it (analyst/runs.ts): the Hub never imports the runner. */
function useTiaPacket(model: AskTarget) {
  const key = intakeKey(model), now = () => packetRunFor(key);
  const run = useSyncExternalStore(useCallback(f => subscribePacketRun(key, f), [key]), now, now), packet = packetFor(model.provider, model.model);
  const [error, setError] = useState('');
  const ask = async () => { setError(''); try { await requestPacketRun(model as never); } catch (e) { setError(`It didn’t start: ${(e as Error).message}`); } };
  return { run, packet, error, ask: () => void ask(), looked: !!packet && PACKET_FIELDS.some(f => packet.facts[f]?.by === 'tia') };
}
function TiaPacket({ tiaRun }: { tiaRun: ReturnType<typeof useTiaPacket> }) {
  const { run, packet, error } = tiaRun;
  const tia = packet ? PACKET_FIELDS.filter(f => packet.facts[f]?.by === 'tia') : [];
  const prices = unconfirmedPrices(packet);
  const running = run?.state === 'running';
  if (!run && !error && !tia.length) return null;
  return <div className="ui-stack" data-tia-packet>
    {running && <p className="nm-status" role="status" data-tia-packet-progress>TIA is looking up the facts{run!.reader ? ` with ${run!.reader}` : ''}: {run!.step}{run!.total ? ` (${run!.done} of ${run!.total} facts)` : ''}.</p>}
    {/* v6.8.8.5 session 3 (Gate C1): what she is doing this moment: the words she searches for, or the pages she reads. */}
    {running && (run!.reading?.length || run!.searching) && <p className="nm-status" data-tia-packet-now>
      {run!.reading?.length ? <>Reading {run!.reading.map((u, i) => <span key={u}>{i ? ', ' : ''}<a href={u} target="_blank" rel="noreferrer">{hostOf(u)}</a></span>)}</> : <>Searching for “{run!.searching}”</>}
    </p>}
    {run?.state === 'web-off' && <p className="nm-status" role="status" data-tia-packet-web-off>{run.text}</p>}
    {run?.state === 'failed' && <p className="ui-alert" role="alert">{run.text}</p>}
    {error && <p className="ui-alert" role="alert">{error}</p>}
    {tia.length > 0 && packet && <>
      <ul className="nm-facts-list" aria-label="What TIA found" data-tia-packet-facts>
        {tia.map(f => <PacketFactLine key={f} field={f} fact={packet.facts[f]} offered={prices.includes(f)} problem={candidateProblem(packet, f)} />)}
      </ul>
      {prices.length > 0 && <div className="ui-stack" data-tia-packet-prices>
        <p className="nm-sentence">The {prices.map(f => PACKET_FIELD_LABEL[f].toLowerCase()).join(', ')} {prices.length === 1 ? 'is' : 'are'} not used until you confirm {prices.length === 1 ? 'it' : 'them'} against the page.</p>
        <ButtonRow><Button size="sm" variant="primary" data-tia-packet-confirm onClick={() => { confirmPacketPrices(packet.id, prices); }}>Confirm {prices.length === 1 ? 'this price' : 'these prices'}</Button></ButtonRow>
      </div>}
    </>}
  </div>;
}

/** v6.8.8.12 s2A (B2): one small paid look at the passages the card's facts were read from, by a model that only judges. */
function ModelCheck({ model, onSpend }: { model: IntakeModel; onSpend?: NewModelsSpaceProps['onCheckSpend'] }) {
  const key = intakeKey(model), revision = () => modelCheckRevision(key);
  useSyncExternalStore(subscribeModelChecks, revision, revision); useJudge();
  const plan = modelCheckPlan(model), running = modelCheckRunning(model), result = modelCheckOf(model, plan), ready = decisionCheckReady();
  if (!plan.items.length && !plan.byHand.length) return null;
  const off = !plan.items.length ? 'Nothing to check against: these facts were entered by hand or read before LocAI kept the page’s passage. Ask TIA to look again first.' : ready.ready ? '' : ready.reason;
  return <div className="nm-check" data-nm-check>
    <ButtonRow><Button size="sm" variant="secondary" data-nm-check-run disabled={!!off || running} title={off || (ready.ready ? `${ready.label} reads the passages these facts came from and says whether they really say so. Under a tenth of a cent.` : '')} onClick={() => void checkModel(model, { onSpend })}>{running ? 'Checking…' : result ? 'Check again' : 'Decision check'}</Button>
      {!off && <JudgeSelect disabled={running} />}<span className="ui-note">{off || (ready.ready ? `${ready.label} · does each page really say it? · under $0.001` : '')}</span></ButtonRow>
    {result && <DecisionCheckRows result={result} />}
    {result && plan.byHand.length > 0 && <p className="ui-note" data-nm-check-by-hand>Not checked, no passage kept: {plan.byHand.join(', ').toLowerCase()}.</p>}
  </div>;
}

type CardModel = IntakeModel & Partial<Pick<DiscoveredModel, 'account'>>;
/** Every parameter LocAI records for a model, grouped. Read only while it is shown: it walks every registry. */
function ParameterRows({ model, groups, revision }: { model: CardModel; groups: ReturnType<typeof fieldGroupsFor>; revision: number }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `revision` is this model's own change counter
  const params = useMemo(() => parameterRows(model), [model, revision]);
  return <div className="nm-params" data-nm-params aria-label="Every parameter LocAI records for it">
    {groups.map(g => <section key={g.id} className="nm-param-group" data-param-group={g.id}>
      <h5 className="nm-param-group-title">{g.label}</h5>
      <ul className="nm-facts-list">
        {params.filter(r => r.group === g.label).map(r => <li key={r.field} className={r.state === 'known' ? '' : 'is-unknown'} data-param={r.field} data-state={r.state} data-sent={r.sent.length ? 'yes' : undefined}>
          {r.label}: {r.state === 'known' ? `${r.value} · ${r.source}` : r.state === 'unknown' ? `unknown (${r.reason})` : 'not known yet'}
          {r.sent.length > 0 && <span className="nm-param-sent" title={`LocAI sends it as ${r.sent.join('; ')}`}> · sent with each request{r.state === 'known' ? '' : ', so it must be known before Mark ready'}</span>}
        </li>)}
      </ul>
    </section>)}
  </div>;
}
const ModelEntry = memo(function ModelEntry({ model, label, selectable, selected, onSelect, props }: {
  model: CardModel; label?: string; selectable?: boolean; selected?: boolean; onSelect?: (key: string, next: boolean) => void; props: NewModelsSpaceProps;
}) {
  const key = intakeKey(model);
  const now = () => intakeRevision(key), revision = useSyncExternalStore(useCallback(f => subscribeIntakeOf(key, f), [key]), now, now);
  /* Read once per change of this model, never per click: each of these walks the registries for it. */
  const { stage, missing, checklist, groups, sentence, updates, touched } = useMemo(() => { const at = intakeStage(model);
    return { stage: at, missing: readinessMissing(model), checklist: factsChecklist(model), groups: fieldGroupsFor(model), sentence: stageSentence(model, at), updates: at >= 4 ? recordUpdates(model).length : 0,
      touched: Object.values(packetFor(model.provider === 'gpt' ? 'openai' : model.provider, model.model)?.facts ?? {}).some(f => !!f.by) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `revision` is this model's own change counter
  }, [model, revision]);
  /* Who would read the pages: his own key may pay for it, and then the button says so. */
  const readerKey = useSyncExternalStore(subscribePacketReader, packetReaderKey, packetReaderKey), reader = readerKey ? packetReaderNow() : null;
  const action = primaryAction(stage);
  const [handed, setHanded] = useState<string | null>(null);
  const [field, setField] = useState<IntakeField>(() => (generativeKind(model) ? 'gen.price' : 'pricing.input'));
  const [value, setValue] = useState('');
  const [source, setSource] = useState('');
  const asDiscovered = model as DiscoveredModel;
  const packetOf = () => learnAndIntegrate({ provider: asDiscovered.provider as DiscoveredModel['provider'], model: model.model, firstSeenAt: model.firstSeenAt ?? Date.now(), account: asDiscovered.account });
  const tiaRun = useTiaPacket({ provider: asDiscovered.provider, model: model.model, firstSeenAt: model.firstSeenAt ?? 0, account: asDiscovered.account, facts: asDiscovered.facts }), gathering = tiaRun.run?.state === 'running';
  const [paramsOpen, setParamsOpen] = useState<boolean | null>(null);
  const route = (surface: PacketSurface) => { const packet = packetOf(); props.onRoute?.(surface, packet); };
  const run = () => {
    if (!action) return;
    if (action.id === 'gather') tiaRun.ask();
    else if (action.id === 'ready') markReady(model);
    else if (action.id === 'integrate') props.onIntegrate?.(integrationJob({ ...model, label }));
    else props.onSendTest?.(model);
  };
  const saveFact = (known: boolean) => {
    const when = shortDate(Date.now());
    const num = Number(value.replace(/[,_\s$]/g, ''));
    const fact = known
      ? { value: isPacketField(field) && (PACKET_FIELD_KIND[field] === 'count' || PACKET_FIELD_KIND[field] === 'price') && Number.isFinite(num) ? num : value.trim(), status: 'known' as const, by: 'ty' as const, source: `${source.trim() || 'Ty'}, ${when}` }
      : { value: null, status: 'unknown' as const, source: `${source.trim() || 'looked, not published'}, ${when}` };
    if (known && !value.trim()) return;
    updatePacketFact(packetOf().id, field, fact);
    setValue(''); setSource('');
  };
  const idPrefix = `nm-${key.replace(/[^\w-]/g, '_')}`;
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
      <p className="nm-sentence" id={`${idPrefix}-sentence`} data-nm-sentence>{sentence}</p>
      <ButtonRow>
        {action
          ? <Button variant="primary" data-primary={action.id} disabled={(action.id === 'gather' && gathering) || (action.id === 'ready' && missing.length > 0) || (action.id === 'integrate' && !props.onIntegrate)} aria-describedby={`${idPrefix}-sentence`}
              title={action.id === 'gather' ? `TIA looks each fact up on the web in LocAI Browser, for free${reader ? `, and ${reader.label} reads the pages${reader.paid ? ' on your own key, in about five short calls' : ''}` : ''}. She keeps a fact only when its page says it for this model. Prices wait for you to confirm.` : action.id === 'integrate' ? 'Opens the Hub with a job on LocAI\'s own code for this model: its gaps as the acceptance lines and its facts as a file. You see the crew and the estimate; nothing is spent until you press Start. Start is offered only when the crew can finish the job; if it cannot, the box says why before anything is spent.' : undefined} onClick={run}>{action.id === 'gather' && gathering ? 'TIA is gathering…' : action.id === 'gather' && reader?.paid ? `Ask TIA to gather facts (${reader.label}, your key)` : action.label}</Button>
          : <span className="nm-sentence">Nothing more to do.</span>}
        {stage > 1 && stage < 4 && <Button variant="secondary" data-tia-packet-ask disabled={gathering} title={reader?.paid ? `TIA looks each fact up on the web again, in LocAI Browser; ${reader.label} reads the pages on your own key.` : 'Free: TIA looks each fact up on the web again, in LocAI Browser.'} onClick={tiaRun.ask}>{gathering ? 'TIA is gathering…' : `${tiaRun.looked ? 'Ask TIA to look again' : 'Ask TIA to gather facts'}${reader?.paid ? ` (${reader.label}, your key)` : ''}`}</Button>}
        {/* v6.8.8.4 Gate D2: the brief download stays, as the secondary action. */}
        {/* v6.8.8.5 session 5 (X6): a wired-in model's record takes the price modes entered on the card, through the Hub. */}
        {stage >= 4 && props.onIntegrate && updates > 0 && <Button variant="secondary" data-nm-update-record
          title="Opens the Hub with a job on LocAI's own code that writes the facts entered here into this model's record, each with its source. You see the crew and the estimate; nothing is spent until you press Start."
          onClick={() => { const job = recordUpdateJob({ ...model, label }); if (job) props.onIntegrate?.(job); }}>Update its record with the Hub ({updates})</Button>}
        {action?.id === 'integrate' && <Button variant="quiet" data-nm-brief onClick={() => { const text = integrationBrief({ ...model, label }); deliverBrief(text, `wire-in-${model.model}.md`); setHanded(text); }}>Download the brief</Button>}
      </ButtonRow>
      {stage < 4 && <TiaPacket tiaRun={tiaRun} />}
      {stage < 4 && <ModelCheck model={model} onSpend={props.onCheckSpend} />}
      <ul className="nm-facts-list" aria-label="What is known" data-nm-facts>
        {checklist.map(f => <li key={f.id} className={f.known ? '' : 'is-unknown'} data-fact={f.id}>{f.label}: {f.known ? `known (${f.detail})` : 'not known yet'}</li>)}
      </ul>
      {/* Gate B, B5: every parameter, grouped. "Sent" marks what LocAI's request builder for this provider puts on the wire: those
          must be known before Mark ready. s2B (0.3): one line on a model nobody has looked at yet, open from "Facts gathered" on. */}
      <Disclosure lazy title={`Parameters (${groups.reduce((n, g) => n + g.fields.length, 0)})`} data-nm-params-fold open={paramsOpen ?? (stage >= 2 || (touched && !gathering))} onOpenChange={setParamsOpen}>
        <ParameterRows model={model} groups={groups} revision={revision} />
      </Disclosure>
      {handed !== null && <>
        <p className="nm-status" role="status" data-nm-handed>Saved as wire-in-{model.model}.md and copied. Wiring a model in changes LocAI&rsquo;s own code, so a builder has to do it; this app can&rsquo;t.</p>
        <Disclosure title="The brief" defaultOpen><TextArea readOnly width="full" rows={10} className="nm-brief-text" value={handed} aria-label={`Brief for ${label ?? model.model}`} onFocus={e => e.currentTarget.select()} /></Disclosure>
      </>}
      {/* v6.8.8.5 session 5 (X6): also once wired in, so a price mode or a correction can be entered for its record. */}
      {stage >= 1 && <Disclosure title="Add what you found" data-nm-record>
        <div className="nm-fact-form">
          <Select<IntakeField> label="Which fact" value={field} options={factFields(model)} onChange={setField} width="lg" portal />
          <Field aria-label="What you found" placeholder="The value" width="sm" value={value} onChange={e => setValue(e.target.value)} />
          <Field aria-label="Where you found it" placeholder="Where (page or name)" width="md" value={source} onChange={e => setSource(e.target.value)} />
          <Button size="sm" onClick={() => saveFact(true)} disabled={!value.trim()}>Save</Button>
          <Button size="sm" variant="quiet" onClick={() => saveFact(false)}>Looked, not published</Button>
        </div>
      </Disclosure>}
      <Disclosure title="More ways to do this" data-nm-more>
        <ButtonRow aria-label="Other ways to work on this model">
          <span className="ui-note">Opens a research draft there; nothing is sent until you send it.</span>
          {ROUTES.map(r => <Button key={r.id} variant="secondary" size="sm" data-route={r.id} onClick={() => route(r.id)}>{r.label}</Button>)}
        </ButtonRow>
      </Disclosure>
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
  const recentOpen = RECENTLY_ADDED.filter(m => stageOf(m) < 4);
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
        <p className="nm-sentence" data-nm-pick-help>&ldquo;Ask TIA to gather facts&rdquo; looks them up on the web for free. Her own deep brain reads the pages; when that is a paid model, the button says so. &ldquo;Select for batch&rdquo; picks a card: picked models that are ready go to the Hub together, in one job, and picked new ones can be marked not for LocAI. Selecting changes nothing by itself.</p>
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

      <section className="nm-section" aria-labelledby="nm-recent" data-nm-recent>
        <h3 id="nm-recent" className="nm-group-title">Recently added</h3>
        <div className="nm-grid">{RECENTLY_ADDED.map(m => { const open = stageOf(m) < 4; return <ModelEntry key={intakeKey(m)} model={m} label={m.label} props={props} selectable={open} selected={open && selected.has(intakeKey(m))} onSelect={pick} />; })}</div>
      </section>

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
