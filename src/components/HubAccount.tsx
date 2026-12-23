import {CapabilityLens} from './CapabilityLens';
import { DERIVED_WORDS, DERIVED_TITLE } from '../utils/costBasis';
import { RoleIconPicker, sanitizeRoleIcon } from './RoleIconPicker';
import { recommendationBasis } from '../utils/roleProvenance';
import { benchmarkById } from '../data/benchmarks';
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
  capabilityState, profileFor, unknownProfile,
  type ModelPreference, type ModelProfile, type ToolSupport,
} from '../utils/modelProfile';
import { seedProviderProfiles, V642_PROFILES } from '../utils/providerProfiles';
import { resolveRoster, rosterLabel } from '../utils/rosters';
import {
  aggregateLessons, canonicalExecutionIdentity, ensureTelemetryLoaded, getTelemetrySnapshot, subscribeTelemetry,
} from '../utils/telemetry';
import {
  preferenceKey, recommendModels, type ModelPreferences, type RecommendationCandidate,
} from '../utils/recommendations';
import type { CloudProviderId } from '../globalNavigation';
import { NewModelsSpace, type NewModelsSpaceProps } from './NewModelsSpace';
import { Button, DetailPill, Field, Select, SettingRow, Stat, StatStrip, Surface, SurfaceHead, Toggle } from './ui';
import { PartyBuilder, PresetSlots, type SeatModel } from './SquadParty';
import { CharacterSheet, SkillKey, SquadBench, type BenchRow } from './SquadBench';
import { benchOf, modelSheet, skillProofs } from '../utils/modelSheet';
import { defaultTextModel } from '../utils/modelDefaults';
import { loadLedger, peekLedger } from '../utils/buildLedger';
import type { BriefJobRequest } from '../utils/hubBrief';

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
  /** v6.8.8.12 s2B (A2): opens the Hub's one box with a request (the party sent from here). */
  onStartJob?: (req: BriefJobRequest) => void;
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

export function HubAccountPage({ active = true, settingsRailEl, connections, catalogs, initialView, viewRequest, newModels, onStartJob }: Props) {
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

  /* v6.8.8.12 s2B (A2): what each tile says (modelSheet.ts), from the model's own record first; and which are today's. */
  const [walletsRead, setWalletsRead] = useState(0);
  useEffect(() => { let live = true; const ids = jobs.filter(j => j.consentAt && !peekLedger(j.id)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 60).map(j => j.id);
    if (ids.length) void Promise.all(ids.map(id => loadLedger(id).catch(() => null))).then(() => { if (live) setWalletsRead(n => n + 1); });
    return () => { live = false; };
  }, [jobs.length]);
  const proofs = useMemo(() => skillProofs(jobs.flatMap(j => Object.values(peekLedger(j.id)?.tasks ?? {}).flatMap(t => t.attempts)), telemetry.executions, canonicalExecutionIdentity),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `walletsRead` counts the job records read since
    [jobs, telemetry, walletsRead]);
  const bench = useMemo(() => {
    const crew = rows.filter(r => r.profile.output.text === true || r.profile.output.text === 'unknown'), creative = rows.filter(r => !crew.includes(r) && (r.profile.output.image === true || r.profile.output.video === true || !!r.profile.creative?.length));
    const keep = new Set(Object.entries(preferences).filter(([, p]) => p.pinned).map(([k]) => k));
    const older = new Set(benchOf(crew.map(r => ({ ...r, lifecycle: r.profile.lifecycle })), keep).legacy.map(r => r.key));
    const read = (r: ProfileRow): BenchRow & { row: ProfileRow } => ({ key: r.key, provider: r.provider, providerLabel: providerName(r.provider), model: r.model, label: r.label, accent: r.connection?.accent ?? 'var(--accent)', eligible: r.eligible, detail: r.detail, legacy: older.has(r.key), profile: r.profile, sheet: modelSheet(r.provider, r.model, r.profile, proofs.get(r.key)), row: r });
    return { crew: crew.map(read), creative: creative.map(read) };
  }, [rows, preferences, proofs]);
  const all = useMemo(() => [...bench.crew, ...bench.creative], [bench]);
  const filtering = !!search.trim() || providerFilter !== 'all' || outputFilter !== 'all' || taskFilter !== 'all' || toolFilter !== 'none';
  const matches = ({ row, sheet }: { row: ProfileRow; sheet: ReturnType<typeof modelSheet> }) => {
    const q = search.trim().toLowerCase();
    if (providerFilter !== 'all' && row.provider !== providerFilter) return false;
    if (outputFilter !== 'all' && row.profile.output[outputFilter] !== true) return false;
    if (taskFilter === 'reasoning' && (sheet.context ?? 0) < 100_000) return false;
    if (taskFilter === 'tools' && !sheet.skills.some(k => k.id === 'tools' && (k.state === 'proven' || k.state === 'documented'))) return false;
    if (taskFilter === 'creative' && !(row.profile.output.image === true || row.profile.output.video === true)) return false;
    if (toolFilter !== 'none' && capabilityState(row.provider, row.model, toolFilter, undefined, row.connection?.configValues.region).state !== true) return false;
    return !q || `${row.label} ${providerName(row.provider)} ${row.model}`.toLowerCase().includes(q);
  };
  const crewShown = bench.crew.filter(matches), creativeShown = bench.creative.filter(matches);
  const front = crewShown.filter(r => !r.legacy), legacy = crewShown.filter(r => r.legacy);
  const selected = all.find(r => r.key === selectedKey) ?? front[0] ?? crewShown[0] ?? all[0];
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
  const seatModels = useMemo<SeatModel[]>(() => bench.crew.map(r => ({ speaker: speakerFor(r.row.provider), model: r.model, label: r.label, provider: r.providerLabel, accent: r.accent, eligible: r.eligible, why: r.detail, legacy: r.legacy, sheet: r.sheet })), [bench]);
  const defaultOf = (speaker: Speaker) => defaultTextModel(speaker, catalogs[speaker]);
  const observedOf = (key: string) => observed.find(x => x.key === key);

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
      {view === 'models' ? <>
        <PartyBuilder roles={presets.roles} models={seatModels} defaultModel={defaultOf} onSend={onStartJob} />
        <PresetSlots presets={presets.jobs} roles={presets.roles} models={seatModels} defaultModel={defaultOf} />
        <Surface className="sq-models" data-squad-bench>
          <SurfaceHead level={2} title="Models" help="Each provider’s newest first. Pick one to read its sheet." actions={<span className="ui-note" data-squad-count aria-live="polite">{filtering ? `${crewShown.length + creativeShown.length} of ${all.length} match` : `${front.length} of ${all.length} shown`}</span>} />
          <div className="sq-filters" role="group" aria-label="Filter models">
            <Field type="search" width="md" value={search} onChange={e => setSearch(e.target.value)} placeholder="Find a model or provider" aria-label="Find model" />
            <Select<CloudProviderId | 'all'> label="Provider" width="sm" portal value={providerFilter} onChange={setProviderFilter} options={[{ value: 'all', label: 'All providers' }, ...connections.map(c => ({ value: c.id as CloudProviderId, label: providerName(c.id) }))]} />
            <Select label="Output" width="sm" portal value={outputFilter} onChange={setOutputFilter} options={[{ value: 'all', label: 'All outputs' }, { value: 'text', label: 'Text' }, { value: 'image', label: 'Image' }, { value: 'video', label: 'Video' }]} />
            <Select label="Kind of work" width="sm" portal value={taskFilter} onChange={setTaskFilter} options={[{ value: 'all', label: 'All work' }, { value: 'reasoning', label: 'Long context' }, { value: 'tools', label: 'Tool work' }, { value: 'creative', label: 'Creative' }]} />
            <Select<keyof ToolSupport | 'none'> label="Tool" width="sm" portal value={toolFilter} onChange={setToolFilter} options={[{ value: 'none', label: 'Any tools' }, ...TOOL_KEYS.map(k => ({ value: k, label: TOOL_LABEL[k] }))]} />
            {filtering && <Button variant="quiet" onClick={() => { setSearch(''); setProviderFilter('all'); setOutputFilter('all'); setTaskFilter('all'); setToolFilter('none'); }}>Clear</Button>}
          </div>
          <SkillKey />
          <SquadBench crew={{ front, legacy }} creative={creativeShown} filtering={filtering} selectedKey={selected?.key} onSelect={setSelectedKey} observedOf={observedOf} preferences={preferences} />
        </Surface>
        <section className="mr-recommend recommendation-engine">
          <div className="hub-kicker">Recommendation engine <Tip text="Deterministic ranking only. Connection and hard capability gates run first; provider statements, observed outcomes, price and your preferences then order the survivors. Nothing executes here." /></div>
          <div className="mr-toolbar compact">
            <div className="hub-field"><span>Task class</span><Select label="Task class" portal value={taskClass} onChange={setTaskClass} options={[{ value: 'general', label: 'General' }, { value: 'planning architecture', label: 'Planning / architecture' }, { value: 'implementation coding', label: 'Implementation / coding' }, { value: 'review verification', label: 'Review / verification' }, { value: 'documentation summary', label: 'Documentation / summary' }]} /></div>
            <div className="hub-field" title="Recommend only workers proven to accept audio input. Text output is still required: the crew reads the reply."><span>Input</span><Select label="Input" width="sm" portal value={needsAudio ? 'audio' : 'text'} data-squad-modality onChange={v => setNeedsAudio(v === 'audio')} options={[{ value: 'text', label: 'Text' }, { value: 'audio', label: 'Audio + text' }]} /></div>
            <div className="hub-field"><span>Required tool</span><Select<keyof ToolSupport | 'none'> label="Required tool" portal value={requiredTool} onChange={setRequiredTool} options={[{ value: 'none', label: 'None' }, ...TOOL_KEYS.map(k => ({ value: k, label: TOOL_LABEL[k] }))]} /></div>
          </div>
          <div className="mr-ranking">{recommendations.slice(0, 6).map((r, i) => <div key={r.id} className={`mr-rank ${r.eligible ? '' : 'excluded'}`}><span className="mr-rank-n">{r.eligible ? i + 1 : '—'}</span><span className="mr-rank-main"><b>{r.label}</b><small>{providerName(r.provider)} · {r.eligible ? r.reasons.join(' ') : r.exclusion}</small></span><span className="mr-rank-score">{r.eligible ? `${r.score} evidence pts` : 'excluded'}</span><span className="mr-rank-action">{r.eligible && <button className="btn btn-ghost" onClick={() => applyRecommendation(r)}>Use for role</button>}</span></div>)}</div>
          <div className="hub-fine">Scores rank this eligible set; they are not benchmark grades. Sample counts stay attached, and your choice always wins.</div>
        </section>
        <StatStrip data-squad-stats>
          <Stat label="Providers connected" value={`${connections.filter(c => c.connected).length} of ${connections.length}`} />
          <Stat label="Known models" value={rows.length} />
          <Stat label="Jobs" value={jobs.length} hint={<span title={DERIVED_TITLE}>{fmtUsd(total)} crew spend, {DERIVED_WORDS}</span>} />
          <Stat label="LocAI’s launcher" value={repo === null ? '…' : repo.ok ? 'Connected' : 'Not running'} hint={repo && !repo.ok ? repo.error : undefined} />
        </StatStrip>
        <DetailPill title="Provider status"><section aria-label="Provider ops">{connections.map(c => { const snap = providerOpsSnapshot(c); return <p key={c.id} className="ui-note">{c.name}: {snap.health}{snap.region ? ` · ${snap.region}` : ''}{snap.workspace ? ` · ${snap.workspace}` : ''}</p>; })}</section></DetailPill>
      </> : <>
        <div className="hub-fine">The Hub has no key of its own. Each role spends through its provider connection. Recommendations may prefill a model, but never overwrite one you chose.</div>
        <RepoBrowser />
        <div>
          <div className="hub-kicker">Role presets <Tip text="A built-in’s name and brief are LocAI’s; its model is yours to swap under Models & Roles. Copies and your own presets are yours to edit; a seat whose provider is not connected stays listed." /></div>
          <div className="hub-roles">
            {editRole && <div className="hub-preset-card editing">
            <div className="hub-kicker">{editRole.id ? 'Edit role preset' : 'New role preset'}</div>
            <div className="hub-role-editor">
              <div className="hub-role-row" data-row="identity">
                <label className="hub-field"><span>Name</span><input value={editRole.name} onChange={e => setEditRole({ ...editRole, name: e.target.value })} /></label>
                <div className="hub-field"><span>Icon</span><RoleIconPicker value={editRole.icon} used={presets.roles.map(r => r.icon)} onChange={icon => setEditRole({ ...editRole, icon })} /></div>
              </div>
              <div className="hub-role-row" data-row="model">
                <div className="hub-field"><span>Provider</span><Select<Speaker> label="Provider" portal value={editRole.provider} onChange={provider => setEditRole({ ...editRole, provider, model: '', userOverrode: !!editRole.recommendedModel, selectionBasis: 'owner-selection', selectionDetail: undefined })} options={SPEAKERS.map(s => ({ value: s.id, label: s.label }))} /></div>
                <div className="hub-field"><span>Model</span><Select label="Model" portal value={editRole.model ?? ''} onChange={model => setEditRole({ ...editRole, model, userOverrode: !!editRole.recommendedModel && model !== editRole.recommendedModel, selectionBasis: 'owner-selection', selectionDetail: undefined })} options={[{ value: '', label: 'Use current default' }, ...roleRoster.map(m => ({ value: m.id, label: rosterLabel(m), hint: m.eligible ? undefined : 'not available now', disabled: !m.eligible && m.id !== editRole.model }))]} /></div>
                <div className="hub-field"><span>Kind</span><Select<RolePreset['kind']> label="Kind" width="sm" portal value={editRole.kind} onChange={kind => setEditRole({ ...editRole, kind })} options={[{ value: 'worker', label: 'worker' }, { value: 'lead', label: 'lead' }]} /></div>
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
          {editJob && <div className="hub-preset-card" style={{ marginTop: 10, borderColor: 'var(--accent)' }}><div className="hub-kicker">{editJob.id ? 'Edit job preset' : 'New job preset'}</div><div className="hub-composer-grid"><label className="hub-field"><span>Name</span><input value={editJob.name} onChange={e => setEditJob({ ...editJob, name: e.target.value })} /></label><label className="hub-field"><span>Hint</span><input value={editJob.hint} onChange={e => setEditJob({ ...editJob, hint: e.target.value })} /></label><div className="hub-field"><span>Output</span><Select<'project' | 'job'> label="Output" portal value={editJob.settings?.output === 'job' ? 'job' : 'project'} onChange={output => setEditJob({ ...editJob, settings: { ...(editJob.settings ?? {}), output } })} options={[{ value: 'project', label: 'project files' }, { value: 'job', label: 'job workspace' }]} /></div><div className="hub-field"><span>Review</span><Select<ReviewPolicy> label="Review" portal value={reviewPolicyOf(editJob.settings?.reviewPolicy || editJob.settings?.reviewGate !== undefined ? editJob.settings : { reviewPolicy: 'final-output' })} onChange={policy => setEditJob({ ...editJob, settings: { ...(editJob.settings ?? {}), ...withReviewPolicy(policy) } })} options={(['final-output', 'every-task', 'off'] as const).map(p => ({ value: p, label: REVIEW_POLICY_LABEL[p] }))} /></div></div><div className="hub-field hub-brief"><span>Workflow requirements</span><div className="hub-chips">{([['requiresRepository', 'Repository'], ['requiresBuildPlan', 'Build Plan'], ['requiresTicketBundle', 'Ticket bundle'], ['requiresAudio', 'Audio'], ['qualificationRequired', 'Qualification']] as const).map(([key, label]) => <button key={key} type="button" className={`hub-chip ${editJob.requirements?.[key] ? 'on' : ''}`} onClick={() => setEditJob({ ...editJob, requirements: { ...(editJob.requirements ?? {}), [key]: !editJob.requirements?.[key] } })}>{label}</button>)}</div></div><label className="hub-field hub-brief"><span>Goal</span><textarea rows={4} value={editJob.goal} onChange={e => setEditJob({ ...editJob, goal: e.target.value })} /></label><div className="hub-field hub-brief"><span>Crew</span><div className="hub-chips">{presets.roles.map(r => { const on = editJob.crew.includes(r.name); return <button key={r.id} type="button" className={`hub-chip ${on ? 'on' : ''}`} onClick={() => setEditJob({ ...editJob, crew: on ? editJob.crew.filter(c => c !== r.name) : [...editJob.crew, r.name] })}>{r.icon} {r.name}</button>; })}</div></div><div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}><button className="btn btn-ghost" onClick={() => setEditJob(null)}>Cancel</button><button className="btn btn-primary" disabled={!editJob.name.trim() || !editJob.goal.trim()} onClick={() => { saveJobPreset({ ...editJob, id: editJob.id || undefined }); setEditJob(null); }}>Save preset</button></div></div>}
          <button className="btn btn-ghost" style={{ marginTop: 8 }} onClick={() => setEditJob({ id: '', name: '', hint: '', goal: '', crew: ['Lead', 'Implementer', 'Scribe'] })}>＋ New job preset</button>
        </div>
      </>}

      </>}

      {view === 'models' && selected && active && settingsRailEl && createPortal(
        <CharacterSheet row={selected} observed={observedOf(selected.key)} preference={preferences[selected.key] ?? {}} onPreference={patch => patchPreference(selected.key, patch)} />,
        settingsRailEl,
      )}
    </div>
  );
}
