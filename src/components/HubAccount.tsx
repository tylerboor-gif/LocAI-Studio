import {CapabilityLens} from './CapabilityLens';
import { DERIVED_WORDS, DERIVED_TITLE } from '../utils/costBasis';
import { RoleIconPicker, sanitizeRoleIcon } from './RoleIconPicker';
import { recommendationBasis } from '../utils/roleProvenance';
import { benchmarkById } from '../data/benchmarks';
import { exactContractFor } from '../data/exactModelContracts';
import { reviewPolicyOf, withReviewPolicy, explicitReviewPolicy, REVIEW_POLICY_LABEL, type ReviewPolicy } from '../utils/hubLifecycle';
/* ── Hub Account / Models & Roles (v6.4.2 §21–§22) ──────────────────────────
   Static provider evidence, LocAI-observed evidence and user preferences stay
   visibly separate. Recommendations are deterministic and never execute work. */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import {
  usePresets, ensurePresetsLoaded, saveRolePreset, deleteRolePreset, saveJobPreset, deleteJobPreset,
  useJobs, ensureJobsLoaded, repoStatus, type RolePreset, type JobPreset,
} from '../utils/hub';
import { fmtUsd } from '../utils/hubCost';
import { SPEAKER_META, type Speaker } from '../utils/roundtable';
import { Tip } from './HubWorkspace';
import { RepoBrowser } from './RepoBrowser';
import { LocalSurfaceHeader } from './LocalSurfaceHeader';
import type { ProviderConnection } from '../utils/providerConnections';
import { providerOpsSnapshot } from '../utils/providerOps';
import { providerIdForSpeaker, providerName } from '../utils/providerNames';
import {
  capabilityLabel, capabilityState, profileFor, unknownProfile,
  type ModelPreference, type ModelProfile, type ToolSupport,
} from '../utils/modelProfile';
import { seedProviderProfiles, V642_PROFILES } from '../utils/providerProfiles';
import { resolveRoster, rosterLabel } from '../utils/rosters';
import {
  aggregateLessons, ensureTelemetryLoaded, getTelemetrySnapshot, subscribeTelemetry,
} from '../utils/telemetry';
import {
  preferenceKey, recommendModels, type ModelPreferences, type RecommendationCandidate,
} from '../utils/recommendations';
import type { CloudProviderId } from '../globalNavigation';
import { NewModelsSpace, type NewModelsSpaceProps } from './NewModelsSpace';
import { SettingRow, Toggle } from './ui';

const SPEAKERS: Array<{ id: Speaker; label: string }> =
  (Object.keys(SPEAKER_META) as Speaker[]).map(id => ({ id, label: SPEAKER_META[id].label }));
const PREF_KEY = 'locai:model-preferences:v1';
const TOOL_KEYS: Array<keyof ToolSupport> = ['functionCalling', 'structuredOutput', 'streaming', 'contextCache', 'hostedWebSearch'];
const TOOL_LABEL: Record<keyof ToolSupport, string> = {
  functionCalling: 'Function calling', structuredOutput: 'Structured output', streaming: 'Streaming',
  contextCache: 'Context cache', hostedWebSearch: 'Hosted web search',
};

export type SquadView = 'models' | 'presets' | 'capabilities' | 'new-models';
interface Props {
  /** Open on this Squad page (for example the top bar's "Open New models"). */
  initialView?: SquadView;
  /** Ask an already-mounted Squad page to switch; a new `nonce` re-applies the same view. */
  viewRequest?: { view: SquadView; nonce: number };
  /** The New models page's routes into the rest of LocAI (research surfaces, batch, a test message). */
  newModels?: NewModelsSpaceProps;
  active?: boolean;
  settingsRailEl?: HTMLElement | null;
  connections: ProviderConnection[];
  catalogs: Record<Speaker, Array<{ id: string; label: string }>>;
}

interface ProfileRow {
  key: string;
  provider: CloudProviderId;
  model: string;
  label: string;
  profile: ModelProfile;
  connection?: ProviderConnection;
  eligible: boolean;
  detail?: string;
}

const readPreferences = (): ModelPreferences => {
  try { return JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') as ModelPreferences; }
  catch { return {}; }
};

function CharacterSheet({ row, observed, preference, onPreference }: {
  row: ProfileRow;
  observed: ReturnType<typeof aggregateLessons>[number] | undefined;
  preference: ModelPreference;
  onPreference: (patch: ModelPreference) => void;
}) {
  const p = row.profile;
  const modalities = (Object.entries(p.modalities) as Array<[string, unknown]>).filter(([, v]) => v === true).map(([k]) => k);
  const outputs = (Object.entries(p.output) as Array<[string, unknown]>).filter(([, v]) => v === true).map(([k]) => k);
  const archetypes = [
    p.limits.contextWindow && p.limits.contextWindow >= 500_000 ? 'Long-context analyst' : '',
    p.tools.functionCalling === true ? 'Tool-capable worker' : '',
    p.creative?.length ? 'Creative producer' : '',
  ].filter(Boolean);
  const price = p.pricing ?? (p.timeTieredPricing ? p.timeTieredPricing.offPeak : undefined);
  return (
    <div className="mr-sheet">
      <div className="hub-kicker">Model character sheet</div>
      <h3>{p.label}</h3>
      <div className="mr-provider">{providerName(row.provider)} · {p.lifecycle}</div>
      <div className={`mr-state ${row.eligible ? 'ok' : 'bad'}`}>{row.eligible ? 'Available on this connection' : row.detail ?? 'Unavailable'}</div>
      <div className="mr-actions">
        <button className={`hub-chip ${preference.pinned ? 'on' : ''}`} onClick={() => onPreference({ pinned: !preference.pinned })}>{preference.pinned ? '★ Preferred' : '☆ Prefer'}</button>
        <button className={`hub-chip ${preference.disabled ? 'on danger' : ''}`} onClick={() => onPreference({ disabled: !preference.disabled })}>{preference.disabled ? 'Disabled by you' : 'Disable'}</button>
      </div>
      <label className="hub-field"><span>Your note</span><textarea rows={3} value={preference.note ?? ''} onChange={e => onPreference({ note: e.target.value })} placeholder="Private preference or caveat…" /></label>

      <section><div className="hub-kicker">Role fit</div><div className="mr-copy">{archetypes.join(' · ') || 'General text role — no narrower fit is asserted.'}</div>{p.providerPositioning && <div className="mr-evidence"><b>Provider-stated:</b> {p.providerPositioning}</div>}</section>
      <section><div className="hub-kicker">Modalities</div><div className="mr-copy">Input: {modalities.join(', ') || 'unknown'}<br />Output: {outputs.join(', ') || 'unknown'}</div></section>
      <section><div className="hub-kicker">Tools</div>{TOOL_KEYS.map(tool => <div key={tool} className="mr-line"><span>{TOOL_LABEL[tool]}</span><b>{capabilityLabel(capabilityState(row.provider, row.model, tool, undefined, row.connection?.configValues.region))}</b></div>)}</section>
      <section><div className="hub-kicker">Context</div><div className="mr-copy">Window: {p.limits.contextWindow?.toLocaleString() ?? 'Unknown'}<br />Max output: {(() => { const lim = exactContractFor(row.provider, row.model)?.outputLimit; return lim?.kind === 'unlimited' ? 'No text output limit (documented)' : lim?.kind === 'tokens' ? lim.value.toLocaleString() : p.limits.maxOutput?.toLocaleString() ?? 'Unknown'; })()}</div></section>
      <section><div className="hub-kicker">Published pricing</div><div className="mr-copy">{price?.basis ?? 'Unknown'}{price?.inputPerMTok != null ? ` · $${price.inputPerMTok}/M in` : ''}{price?.outputPerMTok != null ? ` · $${price.outputPerMTok}/M out` : ''}{price?.perImage != null ? ` · $${price.perImage}/image` : ''}{price?.perSecond != null ? ` · $${price.perSecond}/sec` : ''}</div>{price?.note && <div className="mr-evidence">{price.note}</div>}</section>
      <section><div className="hub-kicker">External evidence</div>{p.external?.length ? p.external.map((e, i) => <div key={`${e.source}-${i}`} className="mr-evidence"><b>{e.benchmark}</b> · {e.modelId}{e.relatedVariant ? ' (related variant)' : ''}{e.score != null ? ` · ${e.score}` : ''}<br />{e.source} · retrieved {e.retrievedAt}</div>) : <div className="mr-evidence">No exact external benchmark is attached to this model.</div>}</section>
      <section><div className="hub-kicker">LocAI observed</div>{observed ? <div className="mr-copy">{observed.executions} calls · {observed.tasks} tasks<br />Completion: {observed.completionRate == null ? 'No outcome sample' : `${Math.round(observed.completionRate * 100)}%`}<br />Successful cost: {observed.costPerSuccessUsd == null ? 'Unknown' : fmtUsd(observed.costPerSuccessUsd)} · successful time: {observed.timePerSuccessMs == null ? 'Unknown' : `${Math.round(observed.timePerSuccessMs / 1000)}s`}<br />Retries: {observed.retries} · unpriced calls: {observed.unpricedExecutions}</div> : <div className="mr-evidence">No LocAI execution sample yet.</div>}</section>
      {!!p.notes?.length && <section><div className="hub-kicker">Hard limits & notes</div><ul className="pa-notes">{p.notes.map(n => <li key={n}>{n}</li>)}</ul></section>}
    </div>
  );
}

export function HubAccountPage({ active = true, settingsRailEl, connections, catalogs, initialView, viewRequest, newModels }: Props) {
  const presets = usePresets();
  const [jobs] = useJobs();
  const [repo, setRepo] = useState<{ ok: boolean; root?: string; error?: string } | null>(null);
  const [view, setView] = useState<SquadView>(viewRequest?.view ?? initialView ?? 'models');
  useEffect(() => { if (viewRequest) setView(viewRequest.view); }, [viewRequest?.nonce]);
  const [editRole, setEditRole] = useState<RolePreset | null>(null);
  const [editJob, setEditJob] = useState<JobPreset | null>(null);
  const [search, setSearch] = useState('');
  const [providerFilter, setProviderFilter] = useState<CloudProviderId | 'all'>('all');
  const [outputFilter, setOutputFilter] = useState<'all' | 'text' | 'image' | 'video'>('all');
  const [taskFilter, setTaskFilter] = useState<'all' | 'reasoning' | 'tools' | 'creative'>('all');
  const [toolFilter, setToolFilter] = useState<keyof ToolSupport | 'none'>('none');
  const [selectedKey, setSelectedKey] = useState('');
  const [taskClass, setTaskClass] = useState('general');
  /* §4.3 — an audio task is a real recommendation need, not a text one with a
     different label. Forcing `modality: 'text'` excluded every audio worker
     from the one task class that requires audio. */
  const [needsAudio, setNeedsAudio] = useState(false);
  const [requiredTool, setRequiredTool] = useState<keyof ToolSupport | 'none'>('none');
  const [preferences, setPreferences] = useState<ModelPreferences>(readPreferences);
  const telemetry = useSyncExternalStore(subscribeTelemetry, getTelemetrySnapshot, getTelemetrySnapshot);

  useEffect(() => {
    seedProviderProfiles();
    void ensurePresetsLoaded(); void ensureJobsLoaded(); void ensureTelemetryLoaded(); void repoStatus().then(setRepo);
  }, []);
  const total = jobs.reduce((s, j) => s + j.totalUsd, 0);
  const observed = useMemo(() => aggregateLessons('model'), [telemetry]);

  const providerCatalogs = useMemo(() => {
    const out: Partial<Record<CloudProviderId, Array<{ id: string; label: string }>>> = {};
    for (const speaker of SPEAKERS) {
      const provider = providerIdForSpeaker(speaker.id);
      out[provider] = [...(catalogs[speaker.id] ?? [])];
    }
    for (const p of V642_PROFILES) {
      const list = out[p.provider] ?? [];
      if (!list.some(x => x.id === p.id)) list.push({ id: p.id, label: p.label });
      out[p.provider] = list;
    }
    return out;
  }, [catalogs]);

  const rows = useMemo<ProfileRow[]>(() => {
    const out: ProfileRow[] = [];
    for (const [provider, models] of Object.entries(providerCatalogs) as Array<[CloudProviderId, Array<{ id: string; label: string }> | undefined]>) {
      const connection = connections.find(c => c.id === provider);
      for (const m of models ?? []) {
        const roster = resolveRoster(provider, [m], connection)[0];
        const profile = profileFor(provider, m.id, connection?.configValues.region) ?? unknownProfile(provider, m.id, m.label);
        out.push({ key: preferenceKey(provider, m.id), provider, model: m.id, label: m.label, profile, connection, eligible: !!roster?.eligible, detail: roster?.detail });
      }
    }
    return out;
  }, [providerCatalogs, connections, needsAudio]);

  const visibleRows = rows.filter(row => {
    const q = search.trim().toLowerCase();
    if (providerFilter !== 'all' && row.provider !== providerFilter) return false;
    if (outputFilter !== 'all' && row.profile.output[outputFilter] !== true) return false;
    if (taskFilter === 'reasoning' && !(row.profile.limits.contextWindow && row.profile.limits.contextWindow >= 100_000)) return false;
    if (taskFilter === 'tools' && row.profile.tools.functionCalling !== true) return false;
    if (taskFilter === 'creative' && !(row.profile.output.image === true || row.profile.output.video === true)) return false;
    if (toolFilter !== 'none' && capabilityState(row.provider, row.model, toolFilter, undefined, row.connection?.configValues.region).state !== true) return false;
    return !q || `${row.label} ${providerName(row.provider)} ${row.model}`.toLowerCase().includes(q);
  });
  const selected = rows.find(r => r.key === selectedKey) ?? visibleRows[0] ?? rows[0];
  const recommendationCatalogs = useMemo(() => {
    const text: typeof providerCatalogs = {};
    for (const [provider, models] of Object.entries(providerCatalogs) as Array<[CloudProviderId, Array<{ id: string; label: string }> | undefined]>) {
      text[provider] = (models ?? []).filter(m => {
        const p = profileFor(provider, m.id, connections.find(c => c.id === provider)?.configValues.region);
        /* An audio task needs models that ACCEPT audio; every task still needs
           text output, which is what the crew reads back. */
        if (needsAudio && (!p || p.modalities.audio !== true)) return false;
        return !p || p.output.text === true;
      });
    }
    return text;
  }, [providerCatalogs, connections]);
  const recommendations = useMemo(() => recommendModels(
    recommendationCatalogs, connections,
    { taskClass, modality: needsAudio ? 'audio' : 'text', requiredTools: requiredTool === 'none' ? undefined : [requiredTool] },
    preferences, observed,
  ), [recommendationCatalogs, connections, taskClass, requiredTool, needsAudio, preferences, observed]);

  const patchPreference = (key: string, patch: ModelPreference) => setPreferences(prev => {
    const next = { ...prev, [key]: { ...(prev[key] ?? {}), ...patch } };
    try { localStorage.setItem(PREF_KEY, JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  });
  const speakerFor = (provider: CloudProviderId): Speaker =>
    SPEAKERS.find(s => providerIdForSpeaker(s.id) === provider)?.id ?? 'xai';
  const applyRecommendation = (rec: RecommendationCandidate) => {
    const provider = speakerFor(rec.provider);
    setEditRole({
      id: '', name: `${rec.label} role`, icon: '●', kind: 'worker', provider,
      model: rec.model, recommendedModel: rec.model, recommendationId: rec.id, userOverrode: false,
      /* v6.6.6.6 Gate J — only a recommendation that rests on observed tasks is "evidence". */
      ...recommendationBasis(rec),
      ceilingUsd: 1, canWrite: false, tools: {}, brief: '',
    });
    setView('presets');
  };
  const roleRoster = editRole ? resolveRoster(
    providerIdForSpeaker(editRole.provider), catalogs[editRole.provider] ?? [],
    connections.find(c => c.id === providerIdForSpeaker(editRole.provider)),
  ) : [];
  const crewRows = visibleRows.filter(row => row.profile.output.text === true);
  const creativeRows = visibleRows.filter(row => row.profile.output.text !== true && (row.profile.output.image === true || row.profile.output.video === true || !!row.profile.creative?.length));
  const renderModelRow = (row: ProfileRow) => {
    const lesson = observed.find(x => x.key === row.key);
    const pref = preferences[row.key];
    return <button key={row.key} className={`mr-card ${selected?.key === row.key ? 'selected' : ''}`} onClick={() => setSelectedKey(row.key)} style={{ ['--model-tint' as string]: row.connection?.accent ?? 'var(--accent)' }}>
      <span className="mr-card-head"><b>{row.label}</b><i className={row.eligible ? 'ok' : 'bad'}>{row.eligible ? 'available' : 'unavailable'}</i></span>
      <span className="mr-card-provider">{providerName(row.provider)} · {row.profile.lifecycle}{pref?.pinned ? ' · ★ preferred' : ''}{pref?.disabled ? ' · disabled by you' : ''}</span>
      <span className="mr-card-copy">{row.profile.providerPositioning ?? row.profile.notes?.[0] ?? 'Detailed capability profile not yet seeded.'}</span>
      <span className="mr-card-metrics">{lesson ? `${lesson.executions} calls · ${lesson.tasks} tasks` : 'No LocAI sample yet'} · {row.profile.pricing?.basis ?? row.profile.timeTieredPricing?.offPeak.basis ?? 'pricing unknown'}</span>
    </button>;
  };

  return (
    <div className="hub-global mr-root">
      <LocalSurfaceHeader title="Squad" label="Squad views" surface="squad" active={active}>
        <button role="tab" aria-selected={view === 'models'} className={view === 'models' ? 'on' : ''} onClick={() => setView('models')}>Models & Roles</button>
        <button role="tab" aria-selected={view === 'presets'} className={view === 'presets' ? 'on' : ''} onClick={() => setView('presets')}>Presets & Repository</button>
        <button role="tab" aria-selected={view === 'capabilities'} className={view === 'capabilities' ? 'on' : ''} onClick={()=>setView('capabilities')}>Capabilities</button>
        <button role="tab" aria-selected={view === 'new-models'} className={view === 'new-models' ? 'on' : ''} data-squad-tab="new-models" onClick={() => setView('new-models')}>New models</button>
      </LocalSurfaceHeader>
      {view==='capabilities'&&<CapabilityLens candidates={rows.map(r=>({provider:r.provider,id:r.model,label:r.label}))} connections={connections} onClose={()=>setView('models')}/>}
      {view==='new-models'&&<NewModelsSpace {...newModels} />}
      {(view==='models'||view==='presets')&&<>
      <div className="hub-cards">
        <div className="hub-cardstat"><div className="v">{connections.filter(c => c.connected).length} / {connections.length}</div><div className="l">providers connected</div></div>
        <div className="hub-cardstat"><div className="v">{rows.length}</div><div className="l">known models</div></div>
        <div className="hub-cardstat"><div className="v">{jobs.length} · {fmtUsd(total)}</div><div className="l" title={DERIVED_TITLE}>jobs · crew spend, {DERIVED_WORDS}</div></div>
        <div className="hub-cardstat" title={repo?.ok ? repo.root : repo?.error}><div className="v" style={{ fontSize: 14 }}>{repo === null ? '…' : repo.ok ? 'connected' : 'not running'}</div><div className="l">dev launcher</div></div>
      </div>
      <section className="hub-fine" aria-label="Provider ops">{connections.map(c => { const snap = providerOpsSnapshot(c); return <div key={c.id}>{c.name}: {snap.health}{snap.region ? ` · ${snap.region}` : ''}{snap.workspace ? ` · ${snap.workspace}` : ''}</div>; })}</section>

      {view === 'models' ? <>
        <div className="mr-toolbar squad-filters">
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Find a model or provider…" aria-label="Find model" />
          <select value={providerFilter} onChange={e => setProviderFilter(e.target.value as CloudProviderId | 'all')}><option value="all">All providers</option>{connections.map(c => <option key={c.id} value={c.id}>{providerName(c.id)}</option>)}</select>
          <select value={outputFilter} onChange={e => setOutputFilter(e.target.value as typeof outputFilter)}><option value="all">All outputs</option><option value="text">Text</option><option value="image">Image</option><option value="video">Video</option></select>
          <select value={taskFilter} onChange={e => setTaskFilter(e.target.value as typeof taskFilter)}><option value="all">All tasks</option><option value="reasoning">Long-context / reasoning</option><option value="tools">Tool work</option><option value="creative">Creative</option></select>
          <select value={toolFilter} onChange={e => setToolFilter(e.target.value as typeof toolFilter)}><option value="none">Any tool support</option>{TOOL_KEYS.map(k => <option key={k} value={k}>{TOOL_LABEL[k]}</option>)}</select>
          <button className="btn btn-ghost" onClick={() => { setSearch(''); setProviderFilter('all'); setOutputFilter('all'); setTaskFilter('all'); setToolFilter('none'); }}>Clear</button>
          <span className="mr-result-count">{visibleRows.length} / {rows.length} models</span>
        </div>
        {!!crewRows.length && <><div className="hub-kicker mr-class-title">Crew models <span>conversation, reasoning and tool roles</span></div><div className="mr-grid">{crewRows.map(renderModelRow)}</div></>}
        {!!creativeRows.length && <><div className="hub-kicker mr-class-title">Creative services <span>image and video generation paths</span></div><div className="mr-grid">{creativeRows.map(renderModelRow)}</div></>}
        {!visibleRows.length && <div className="hub-empty small">No models match these filters.</div>}
        <section className="mr-recommend recommendation-engine">
          <div className="hub-kicker">Recommendation engine <Tip text="Deterministic ranking only. Connection and hard capability gates run first; provider statements, observed outcomes, price and your preferences then order the survivors. Nothing executes here." /></div>
          <div className="mr-toolbar compact">
            <label className="hub-field"><span>Task class</span><select value={taskClass} onChange={e => setTaskClass(e.target.value)}><option value="general">General</option><option value="planning architecture">Planning / architecture</option><option value="implementation coding">Implementation / coding</option><option value="review verification">Review / verification</option><option value="documentation summary">Documentation / summary</option></select></label>
            <label className="hub-field" title="Recommend only workers proven to accept audio input. Text output is still required — the crew reads the reply."><span>Input</span>
              <select value={needsAudio ? 'audio' : 'text'} data-squad-modality onChange={e => setNeedsAudio(e.target.value === 'audio')}>
                <option value="text">Text</option>
                <option value="audio">Audio + text</option>
              </select></label>
            <label className="hub-field"><span>Required tool</span><select value={requiredTool} onChange={e => setRequiredTool(e.target.value as keyof ToolSupport | 'none')}><option value="none">None</option>{TOOL_KEYS.map(k => <option key={k} value={k}>{TOOL_LABEL[k]}</option>)}</select></label>
          </div>
          <div className="mr-ranking">{recommendations.slice(0, 6).map((r, i) => <div key={r.id} className={`mr-rank ${r.eligible ? '' : 'excluded'}`}><span className="mr-rank-n">{r.eligible ? i + 1 : '—'}</span><span className="mr-rank-main"><b>{r.label}</b><small>{providerName(r.provider)} · {r.eligible ? r.reasons.join(' ') : r.exclusion}</small></span><span className="mr-rank-score">{r.eligible ? `${r.score} evidence pts` : 'excluded'}</span><span className="mr-rank-action">{r.eligible && <button className="btn btn-ghost" onClick={() => applyRecommendation(r)}>Use for role</button>}</span></div>)}</div>
          <div className="hub-fine">Scores rank this eligible set; they are not benchmark grades. Sample counts stay attached, and your choice always wins.</div>
        </section>
      </> : <>
        <div className="hub-fine">The Hub has no key of its own. Each role spends through its provider connection. Recommendations may prefill a model, but never overwrite one you chose.</div>
        <RepoBrowser />
        <div>
          <div className="hub-kicker">Role presets <Tip text="Built-ins are protected. Copies and your own presets remain fully editable; disconnected assignments stay visible." /></div>
          <div className="hub-roles">
            {editRole && <div className="hub-preset-card editing">
            <div className="hub-kicker">{editRole.id ? 'Edit role preset' : 'New role preset'}</div>
            <div className="hub-role-editor">
              <div className="hub-role-row" data-row="identity">
                <label className="hub-field"><span>Name</span><input value={editRole.name} onChange={e => setEditRole({ ...editRole, name: e.target.value })} /></label>
                <div className="hub-field"><span>Icon</span><RoleIconPicker value={editRole.icon} used={presets.roles.map(r => r.icon)} onChange={icon => setEditRole({ ...editRole, icon })} /></div>
              </div>
              <div className="hub-role-row" data-row="model">
                <label className="hub-field"><span>Provider</span><select value={editRole.provider} onChange={e => setEditRole({ ...editRole, provider: e.target.value as Speaker, model: '', userOverrode: !!editRole.recommendedModel, selectionBasis: 'owner-selection', selectionDetail: undefined })}>{SPEAKERS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
                <label className="hub-field"><span>Model</span><select value={editRole.model ?? ''} onChange={e => setEditRole({ ...editRole, model: e.target.value, userOverrode: !!editRole.recommendedModel && e.target.value !== editRole.recommendedModel, selectionBasis: 'owner-selection', selectionDetail: undefined })}><option value="">Use current default</option>{roleRoster.map(m => <option key={m.id} value={m.id} disabled={!m.eligible && m.id !== editRole.model}>{rosterLabel(m)}{m.eligible ? '' : ' — unavailable'}</option>)}</select></label>
                <label className="hub-field"><span>Kind</span><select value={editRole.kind} onChange={e => setEditRole({ ...editRole, kind: e.target.value as RolePreset['kind'] })}><option value="worker">worker</option><option value="lead">lead</option></select></label>
                <label className="hub-field"><span>Ceiling $</span><input type="number" min={0} step={0.25} value={editRole.ceilingUsd} onChange={e => setEditRole({ ...editRole, ceilingUsd: Math.max(0, Number(e.target.value) || 0) })} /></label>
              </div>
              <div className="hub-role-row" data-row="permissions">
                <SettingRow label="May write" help="Lets this role change files in the project." control={<Toggle checked={editRole.canWrite} onChange={canWrite => setEditRole({ ...editRole, canWrite })} label="May write" />} />
              </div>
              {editRole.recommendationId && <div className="hub-fine">Recommendation evidence: {editRole.recommendationId}{editRole.userOverrode ? ' · overridden by you' : ' · selected'}</div>}
              <div className="hub-role-row" data-row="brief">
                <label className="hub-field hub-brief"><span>Brief</span><textarea rows={4} value={editRole.brief} onChange={e => setEditRole({ ...editRole, brief: e.target.value })} /></label>
              </div>
              <div className="hub-role-row" data-row="footer"><button className="btn btn-ghost" onClick={() => setEditRole(null)}>Cancel</button><button className="btn btn-primary" disabled={!editRole.name.trim()} onClick={() => { saveRolePreset({ ...editRole, id: editRole.id || undefined, icon: sanitizeRoleIcon(editRole.icon) || '●' }); setEditRole(null); }}>Save preset</button></div>
            </div>
            </div>}
            {presets.roles.map(p => <div key={p.id} className="hub-preset-card">
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><strong>{p.icon} {p.name}</strong>{p.builtIn && <span className="hub-status">built-in</span>}<span style={{ flex: 1 }} /><button className="btn btn-ghost" onClick={() => setEditRole({ ...p, id: p.builtIn ? '' : p.id, name: p.builtIn ? `${p.name} (copy)` : p.name, builtIn: false })}>{p.builtIn ? 'Copy' : 'Edit'}</button>{!p.builtIn && <button className="btn btn-ghost" onClick={() => { if (window.confirm(`Delete preset “${p.name}”?`)) deleteRolePreset(p.id); }}>✕</button>}</div>
            <div className="hub-fine">{SPEAKER_META[p.provider].label}{p.model ? ` · ${p.model}` : ''} · ceiling {fmtUsd(p.ceilingUsd)} · {p.canWrite ? 'may write' : 'read-only'}{p.kind === 'lead' ? ' · Lead' : ''}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>{p.brief}</div>
          </div>)}
          </div>
          <button className="btn btn-ghost" style={{ marginTop: 8 }} onClick={() => setEditRole({ id: '', name: '', icon: '●', kind: 'worker', provider: 'kimi', model: '', ceilingUsd: 1, canWrite: false, tools: {}, brief: '' })}>＋ New role preset</button>
        </div>
        <div>
          <div className="hub-kicker">Job presets <Tip text="A saved goal, crew and settings. Built-ins are protected; copy to edit." /></div>
          <div className="hub-roles">{presets.jobs.map(p => <div key={p.id} className="hub-preset-card"><div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><strong>{p.name}</strong>{p.benchmark && <span className="hub-status hub-benchmark-chip" data-benchmark={p.benchmark} data-crew-selection={benchmarkById(p.benchmark)?.crewSelection} title={`Initial crew: ${benchmarkById(p.benchmark)?.crewSelection.replace('-', ' ')}`}>Benchmark · {benchmarkById(p.benchmark)?.crewSelection.replace('-', ' ')} crew</span>}{p.builtIn && <span className="hub-status">built-in</span>}<span style={{ flex: 1 }} /><button className="btn btn-ghost" onClick={() => setEditJob({ ...p, id: p.builtIn ? '' : p.id, name: p.builtIn ? `${p.name} (copy)` : p.name, builtIn: false })}>{p.builtIn ? 'Copy' : 'Edit'}</button>{!p.builtIn && <button className="btn btn-ghost" onClick={() => { if (window.confirm(`Delete preset “${p.name}”?`)) deleteJobPreset(p.id); }}>✕</button>}</div><div className="hub-fine">{p.hint}</div><div className="hub-fine">crew: {p.crew.join(', ')} · output: {p.settings?.output ?? 'project'}{explicitReviewPolicy(p.settings) ? ` · review: ${REVIEW_POLICY_LABEL[explicitReviewPolicy(p.settings)!]}` : ''}</div>{p.requirements && <div className="hub-fine">requires: {Object.entries(p.requirements).filter(([, value]) => !!value).map(([key]) => key.replace(/^requires/, '')).join(', ') || 'none'}</div>}{p.migrationNotes?.map(note => <div key={note} className="hub-fine">Migration: {note}</div>)}</div>)}</div>
          {editJob && <div className="hub-preset-card" style={{ marginTop: 10, borderColor: 'var(--accent)' }}><div className="hub-kicker">{editJob.id ? 'Edit job preset' : 'New job preset'}</div><div className="hub-composer-grid"><label className="hub-field"><span>Name</span><input value={editJob.name} onChange={e => setEditJob({ ...editJob, name: e.target.value })} /></label><label className="hub-field"><span>Hint</span><input value={editJob.hint} onChange={e => setEditJob({ ...editJob, hint: e.target.value })} /></label><label className="hub-field"><span>Output</span><select value={editJob.settings?.output ?? 'project'} onChange={e => setEditJob({ ...editJob, settings: { ...(editJob.settings ?? {}), output: e.target.value as 'project' | 'job' } })}><option value="project">project files</option><option value="job">job workspace</option></select></label><label className="hub-field"><span>Review</span><select value={reviewPolicyOf(editJob.settings?.reviewPolicy || editJob.settings?.reviewGate !== undefined ? editJob.settings : { reviewPolicy: 'final-output' })} onChange={e => setEditJob({ ...editJob, settings: { ...(editJob.settings ?? {}), ...withReviewPolicy(e.target.value as ReviewPolicy) } })}>{(['final-output', 'every-task', 'off'] as const).map(p => <option key={p} value={p}>{REVIEW_POLICY_LABEL[p]}</option>)}</select></label></div><div className="hub-field hub-brief"><span>Workflow requirements</span><div className="hub-chips">{([['requiresRepository', 'Repository'], ['requiresBuildPlan', 'Build Plan'], ['requiresTicketBundle', 'Ticket bundle'], ['requiresAudio', 'Audio'], ['qualificationRequired', 'Qualification']] as const).map(([key, label]) => <button key={key} type="button" className={`hub-chip ${editJob.requirements?.[key] ? 'on' : ''}`} onClick={() => setEditJob({ ...editJob, requirements: { ...(editJob.requirements ?? {}), [key]: !editJob.requirements?.[key] } })}>{label}</button>)}</div></div><label className="hub-field hub-brief"><span>Goal</span><textarea rows={4} value={editJob.goal} onChange={e => setEditJob({ ...editJob, goal: e.target.value })} /></label><div className="hub-field hub-brief"><span>Crew</span><div className="hub-chips">{presets.roles.map(r => { const on = editJob.crew.includes(r.name); return <button key={r.id} type="button" className={`hub-chip ${on ? 'on' : ''}`} onClick={() => setEditJob({ ...editJob, crew: on ? editJob.crew.filter(c => c !== r.name) : [...editJob.crew, r.name] })}>{r.icon} {r.name}</button>; })}</div></div><div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}><button className="btn btn-ghost" onClick={() => setEditJob(null)}>Cancel</button><button className="btn btn-primary" disabled={!editJob.name.trim() || !editJob.goal.trim()} onClick={() => { saveJobPreset({ ...editJob, id: editJob.id || undefined }); setEditJob(null); }}>Save preset</button></div></div>}
          <button className="btn btn-ghost" style={{ marginTop: 8 }} onClick={() => setEditJob({ id: '', name: '', hint: '', goal: '', crew: ['Lead', 'Implementer', 'Scribe'] })}>＋ New job preset</button>
        </div>
      </>}

      </>}

      {view === 'models' && selected && active && settingsRailEl && createPortal(
        <CharacterSheet row={selected} observed={observed.find(x => x.key === selected.key)} preference={preferences[selected.key] ?? {}} onPreference={patch => patchPreference(selected.key, patch)} />,
        settingsRailEl,
      )}
    </div>
  );
}
