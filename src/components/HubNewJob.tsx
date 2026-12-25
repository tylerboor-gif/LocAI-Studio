// ── HubNewJob.tsx (v6.8.8.12 session 1, Gate B) — the new-job page: Hub › Mission Control › New job, set up by hand ──
//
// Built to the layout Ty locked (12-23): a strip with the job's name, where it is in its life, the one thing that still needs
// Ty and the three actions; four figures (goal, crew, sources, planning estimate); then two columns, what is being built and
// from what on the left, who builds it and how it runs on the right. One column under about 720 px of page.
//
// Moved out of HubWorkspace.tsx (its Composer). What the page decides is unchanged: the durable draft is the authority on its
// Project and sources, creating is free, and nothing is sent anywhere. New here: files, pictures and folders can be dropped on
// the job (hubJobFiles.ts: held on this Mac until Go, as the "What do you want?" box holds them). Shared blocks only.
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { HubWorkspaceProps } from './HubWorkspace';
import {
  bindJobToProject, buildCrewOf, chainedGoal, composerScopeFromState, crewPresets, currentRoleName, defaultProjectScope, effectiveFailover, hubThreadStore, isStandaloneJob, jobHasExecuted, newJob, patchJob,
  planRange, projectFileInventory, removeRepositoryFromJob, roleFromPreset, saveDraftFields, saveJobPreset, scopeForSelectedFiles, setBuildCrewPreference, workerFitness, type usePresets,
  type HubJob, type JobPreset, type JobSettings,
} from '../utils/hub';
import { crewFigure, draftNeeds, estimateFigure, goalFigure, goalWithAttached, goalWithoutAttached, sourcesFigure, type Figure } from '../utils/hubNewJob';
import { attachedOf, attachToJob, briefAttached, mergeWithinLimits, readAttachments, removeHeldFile, type AttachedFile } from '../utils/hubJobFiles';
import { fmtBytes } from '../utils/hubJobExtras';
import { fmtUsd, rateFor } from '../utils/hubCost';
import { REVIEW_POLICY_HINT, REVIEW_POLICY_LABEL, reviewPolicyOf, withReviewPolicy, type ReviewPolicy } from '../utils/hubLifecycle';
import { DEFAULT_HUB_TARGET_USD, isSpendPosture, newDefaultPosture, postureCopy, selectedPosture, type SpendMode } from '../utils/spendPosture';
import { executionAllowance } from '../utils/executionAllowance';
import { freezeBuildPlanText, stageBuildPlan } from '../utils/bench/buildPlanIntake';
import { healDiscard } from '../utils/healClient';
import { defaultTextModel } from '../utils/modelDefaults';
import type { ProviderConnection } from '../utils/providerConnections';
import { providerIdForSpeaker, registryKeyFor } from '../utils/providerNames';
import type { useSharedProjects } from '../utils/projectStore';
import type { SourceSnapshot } from '../utils/sourceIntake';
import type { ProviderKey } from '../types';
import { SPEAKER_META, type Speaker } from '../utils/roundtable';
import { AudioClipSource } from './AudioClipSource';
import { ExecutionControl } from './ExecutionControl';
import { PlanCheckSwitch } from './PlanDecisionCheck';
import { useFileDrop } from './HubAttach';
import { RoundtableSourcePicker, type PickedSourceFile } from './HubCodeJobUI';
import { SourceIntakeCard } from './SourceIntakeCard';
import { FullSendConfirm } from './SpendingPosture';
import { Badge, Button, DetailPill, Field, IconButton, Segmented, Select, Stat, StatStrip, Surface, SurfaceHead, Tabs, TextArea, Toggle, type SelectOption } from './ui';

const SPEAKERS: Array<{ id: Speaker; label: string; tint: string; key: ProviderKey }> = [
  ...(Object.keys(SPEAKER_META) as Speaker[]).map(id => ({
    id, label: SPEAKER_META[id].label, tint: SPEAKER_META[id].tint, key: registryKeyFor(id),
  })),
];
const speakerInfo = (s: Speaker) => SPEAKERS.find(x => x.id === s);
const tintOf = (s: Speaker) => speakerInfo(s)?.tint ?? 'var(--accent)';
const labelOf = (s: Speaker) => speakerInfo(s)?.label ?? s;

/** Rebuild the Draft source card from durable repository/code-job identity. */
export function repositorySnapshotForDraft(job?: HubJob | null): SourceSnapshot | null {
  if (!job?.codeJob) return null;
  const source = job.settings.containedSource;
  const staged = job.codeJob.staged;
  return {
    kind: source?.kind ?? (job.codeJob.source?.kind === 'zip' ? 'zip' : 'prepared'),
    rootId: source?.rootId ?? (job.codeJob.source?.kind === 'root' ? job.codeJob.source.rootId : undefined),
    ...(source?.branch ? { branch: source.branch } : {}),
    label: staged?.label ?? source?.label ?? (job.codeJob.source?.kind === 'root' ? job.codeJob.source.rootId : job.codeJob.source?.name) ?? 'Repository source',
    fileCount: staged?.files ?? source?.files ?? 0,
    totalBytes: source?.bytes ?? 0,
    fingerprint: staged?.baseFingerprint ?? source?.fingerprint,
    capturedAt: staged?.at ?? job.createdAt,
    preview: [],
    contained: !!staged,
  };
}
/* ── The strip above the page ─────────────────────────────────────────────────────────────────────────────
   The page owns the form; the strip is drawn in the app's title row, which never scrolls away. The page PUBLISHES what the
   strip shows from an effect (never during render), and only the strip subscribes, so publishing cannot loop the page. */
export interface ComposerActions {
  canCreate: boolean; summary: string; save: () => void; create: () => void;
  name: string; rename: (name: string) => void;
  /** The one thing that still needs Ty ("write the goal"), or null. */
  needs: string | null;
  /** v6.8.8.12 s2B (0.2): writes what is typed here onto the saved draft, before the page is left for the quick box. */
  keep?: () => void;
}
let composerActions: ComposerActions | null = null;
const composerActionListeners = new Set<() => void>();
export function publishComposerActions(a: ComposerActions | null): void { composerActions = a; composerActionListeners.forEach(f => f()); }
export function currentComposerActions(): ComposerActions | null { return composerActions; }
function subscribeComposerActions(fn: () => void): () => void { composerActionListeners.add(fn); return () => { composerActionListeners.delete(fn); }; }
const useComposerActions = () => useSyncExternalStore(subscribeComposerActions, currentComposerActions, currentComposerActions);

export function DraftHeaderActions({ onDiscard, discardScope }: { onDiscard: () => void; discardScope: 'saved-draft' | 'composer' }) {
  const a = useComposerActions();
  return (
    <div className="hnj-strip-actions" role="group" aria-label="Draft actions" data-draft-actions>
      {a && <Badge tone={a.canCreate ? 'good' : 'warn'} role="status" data-draft-ready={a.canCreate ? 'ready' : 'blocked'} title={a.summary}>{a.canCreate ? 'Ready to create' : `Needs you: ${a.needs ?? 'finish the setup'}`}</Badge>}
      <Button data-discard-draft data-discard-scope={discardScope} title="Nothing has run. The draft is deleted and does not come back; your other jobs, or the empty box, show next." onClick={onDiscard}>Discard draft</Button>
      {a && <Button data-draft-action="save-preset" disabled={!a.canCreate} onClick={a.save} title="Save this goal, crew and settings as a job preset (yours, editable on the Squad page).">Save as preset</Button>}
      {a && <Button variant="primary" data-draft-action="create" disabled={!a.canCreate} onClick={a.create} title={a.canCreate ? `Free: nothing runs until you approve the plan. ${a.summary}` : `First ${a.needs ?? 'finish the setup'}.`}>Create job</Button>}
    </div>
  );
}
export function DraftStrip({ fallbackName, stages, onDiscard, discardScope, needsYou, onQuickBox }: { fallbackName: string; stages: ReactNode; /** v6.8.8.12 s2B (0.2): back to the "What do you want?" box; the draft is kept */ onQuickBox?: () => void; /** v6.8.8.12 s2A (0.2): the other jobs that need Ty, as one pill */ needsYou?: ReactNode; onDiscard: () => void; discardScope: 'saved-draft' | 'composer' }) {
  const a = useComposerActions(), name = a?.name ?? fallbackName;
  return (
    <Surface as="div" className="hnj-strip" data-job-title-status>
      <div className="hnj-strip-id" data-zone="identity">
        {a ? <input className="hnj-title" value={a.name} aria-label="Job name" title="Rename the job" placeholder="Untitled job" size={Math.max(9, Math.min(30, (name || 'Untitled job').length))} onChange={e => a.rename(e.target.value)} /> : <span className="hnj-title">{name || 'Untitled job'}</span>}
        <Badge className="hnj-stage" data-draft-pill title="Not planned yet. Nothing has run.">Draft</Badge>
        {needsYou}
      </div>
      <div className="hnj-strip-life" data-zone="progress" data-job-progress>{stages}</div>
      <div className="hnj-strip-actions" data-zone="actions">{onQuickBox && <Button variant="quiet" size="sm" data-quick-box title="Back to the “What do you want?” box, with this goal in it. This draft is kept in the job list." onClick={() => { a?.keep?.(); onQuickBox(); }}>Quick box</Button>}<DraftHeaderActions onDiscard={onDiscard} discardScope={discardScope} /></div>
    </Surface>
  );
}

/* ── Small parts of this page ───────────────────────────────────────────────────────────────────────────── */
/** A line that already says the choice, with a button that changes it. */
function Pick<T extends string>({ label, shown, action, title, value, options, onChange, ...rest }: { label: string; shown: string; action: string; title: string; value: T; options: ReadonlyArray<SelectOption<T>>; onChange: (v: T) => void } & Record<`data-${string}`, unknown>) {
  return <div className="hnj-pick" title={title}><span className="hnj-label">{label}</span><strong>{shown}</strong><Select label={label} action={action} portal value={value} options={options} onChange={onChange} {...rest} /></div>;
}
function DropZone({ where, title, hint, accept, multiple = false, onFiles }: { where: string; title: string; hint: string; accept?: string; multiple?: boolean; onFiles: (files: ArrayLike<File>) => void }) {
  const input = useRef<HTMLInputElement>(null), drop = useFileDrop(onFiles);
  return (
    <div className={`hnj-drop${drop.dragging ? ' is-over' : ''}`} data-drop={where} {...drop.dropProps}>
      <p><strong>{title}</strong> <span>{hint}</span></p>
      <Button data-drop-pick={where} onClick={() => input.current?.click()}>Choose a file</Button>
      <input ref={input} type="file" hidden aria-hidden tabIndex={-1} accept={accept} multiple={multiple} data-drop-input={where} onChange={e => { if (e.target.files?.length) onFiles(Array.from(e.target.files)); e.target.value = ''; }} />
    </div>
  );
}
function SwitchRow({ checked, onChange, label, help, note, lead = false, ...rest }: { checked: boolean; onChange: (v: boolean) => void; label: string; help?: ReactNode; note?: string; lead?: boolean } & Record<`data-${string}`, unknown>) {
  return (
    <div className={`hnj-switch${lead ? ' is-lead' : ''}`}>
      <div className="hnj-switch-line"><Toggle checked={checked} onChange={onChange} label={label} showLabel {...rest} />{note && <Badge>{note}</Badge>}</div>
      {help && <p className="ui-note">{help}</p>}
    </div>
  );
}
const FigureStat = ({ label, figure, ...rest }: { label: string; figure: Figure; title?: string } & Record<`data-${string}`, unknown>) => <Stat label={label} value={figure.value} hint={figure.hint} tone={figure.tone ?? 'neutral'} {...rest} />;

const isAudio = (f: File) => f.type.startsWith('audio/') || /\.(wav|mp3|m4a|aac|flac|ogg|oga|opus|aiff?)$/i.test(f.name);
type SourceMode = 'project' | 'roundtable' | 'repository' | 'audio' | 'previous' | 'external';
const OUTPUTS = [{ id: 'project', label: 'Project files' }, { id: 'job', label: 'Job workspace' }, { id: 'repo', label: 'Repository' }] as const;
const WORKERS = ['1', '2', '3', '4', '5'].map(id => ({ id, label: id }));
const REVIEWS = (['final-output', 'every-task', 'off'] as const).map(id => ({ id, label: REVIEW_POLICY_LABEL[id] }));
const POSTURES = [{ id: 'advisory', label: 'Advisory' }, { id: 'hard', label: 'Hard stop' }] as const;
const STOPS = [{ id: 'ask', label: 'Ask me' }, { id: 'resume-same', label: 'Resume same worker' }, { id: 'cost-aware', label: 'Cost-aware failover' }] as const;
/** Seats offered as buttons, by preset id, before the rest go under "More". */
const SEAT_ORDER = ['qa', 'reviewer', 'designer', 'researcher', 'engineer', 'implementer', 'scribe', 'lead'];
const SEATS_SHOWN = 4;

export function Composer({ projects, presets, rolePresets, catalogs, connections = [], jobs, seed, draft, onCreate, onEditTeam, onNavigate }: {
  projects: ReturnType<typeof useSharedProjects>[0]; presets: JobPreset[]; rolePresets: ReturnType<typeof usePresets>['roles'];
  catalogs: HubWorkspaceProps['catalogs']; connections?: ProviderConnection[]; jobs: HubJob[]; seed: HubWorkspaceProps['seed'];
  onCreate: (c: { name: string; goal: string; projectId: string; preset: JobPreset | null; crew: string[]; settings: Partial<JobSettings>; afterJobId?: string; replaceTeam?: boolean; sourceFiles?: PickedSourceFile[]; workspaceId?: string; files?: AttachedFile[] }) => void;
  draft?: HubJob | null;
  onEditTeam?: () => void;
  onNavigate?: (page: string) => void;
}) {
  /* v6.1.2 — a caller can open this composer already filled in (Memory's
     "hand these to a crew", Projects, the Roundtable). Nothing is created and
     nothing is charged: the user still reads it and presses Create. */
  const seeded = seed?.presetId ? presets.find(p2 => p2.id === seed.presetId) ?? null : null;
  const restoredPreset = draft?.presetName ? presets.find(p2 => p2.name === draft.presetName) ?? null : null;
  const [name, setName] = useState(seed?.name ?? draft?.name ?? '');
  const [goal, setGoal] = useState(goalWithoutAttached(seed?.goal ?? draft?.goal ?? seeded?.goal ?? ''));
  /* §A10 — the durable draft is the authority on rehydration. A draft that
     SAYS it is standalone stays standalone through remount; the Project #1
     default applies only to a draft that has never been bound either way. The
     intentional default of a fresh New Job to Project #1 is unchanged. */
  const [seedProjectId, setSeedProjectId] = useState(
    seed?.projectId ?? (seed?.standalone ? '' : projects[0]?.id ?? ''),
  );
  /* ⚠️ AUDIT §4 — THE DURABLE DRAFT IS THE ONLY READER OF THIS FACT.
     Selecting "Standalone — job files only" used to set component-local state
     AND patch the draft: two copies of one truth, and the local copy won on any
     path that re-derived it, so an explicit Standalone selection could fall
     back to Project #1 across a rerender or remount. While a draft exists,
     `projectId` is DERIVED from it and cannot drift. Local state exists only
     before a draft does (a seeded composer). The intentional Project #1 default
     for a fresh New Job is unchanged — it lives in `beginDraft`. */
  const projectId = draft ? (isStandaloneJob(draft) ? '' : draft.projectId) : seedProjectId;
  const setProjectId = useCallback((id: string) => { if (!draft) setSeedProjectId(id); }, [draft]);
  const [preset, setPreset] = useState<JobPreset | null>(seeded ?? restoredPreset);
  const existingTeam = !!(draft?.roles.length);
  const [replaceTeam, setReplaceTeam] = useState(false);
  const connectedPreset = (r: (typeof rolePresets)[number]) => {const c=connections.find(c=>c.id===providerIdForSpeaker(r.provider));const model=r.model || defaultTextModel(r.provider,catalogs[r.provider]);return !!c?.credentialPresent && c.configComplete!==false && !!model && !!catalogs[r.provider]?.some(m=>m.id===model) && workerFitness(roleFromPreset(r,model),{audio:false,textOnly:true,write:r.canWrite,tools:[],structuredOutput:r.kind==='lead'}).fit==='proven';};
  const suggestedCrew = [rolePresets.find(r=>r.kind==='lead'&&connectedPreset(r)),rolePresets.find(r=>r.kind!=='lead'&&r.canWrite&&connectedPreset(r))].filter((r):r is (typeof rolePresets)[number]=>!!r).map(r=>r.name);
  const [crew, setCrew] = useState<string[]>(draft?.roles.length ? draft.roles.map(r => currentRoleName(r.name)) : draft?.draftCrew?.map(currentRoleName) ?? seeded?.crew ?? (suggestedCrew.length===2?suggestedCrew:['Lead','Implementer']));
  /* v6.6.4.2 — bind to the selected Project's durable files (all, unless a
     seed/draft already named a subset or explicit none). */
  const seedFileNames = Array.isArray(seed?.files) ? seed!.files.map(f => typeof f === 'string' ? f : f.name) : [];
  const [rtFiles, setRtFiles] = useState<PickedSourceFile[]>([]);
  /* §4 — the draft answers for itself here too; a standalone draft must not
     resolve to Project #1 when the composer builds its initial scope. */
  const initialProject = draft
    ? (isStandaloneJob(draft) ? undefined : projects.find(p => p.id === draft.projectId))
    : projects.find(p => p.id === (seed?.projectId ?? (seed?.standalone ? '' : projects[0]?.id ?? '')));
  const [localSettings, setLocalSettings] = useState<Partial<JobSettings>>(() => {
    /* v6.8.6.2 Gate I — a seeded frozen plan (the integration batch's combined plan) arrives attached,
       exactly as if the owner had attached the same bytes. A repair seed keeps its own binding below. */
    const base = { ...(draft?.settings ?? seeded?.settings ?? {}), ...(!draft && seed?.buildPlan && !seed.repairPacket ? { buildPlan: seed.buildPlan } : {}) };
    return { maxParallel:1, reviewPolicy:'final-output' as const, jobCeilingUsd:DEFAULT_HUB_TARGET_USD, /* v6.8.2.2 A3 — a NEW composer is Advisory unless its draft already carries a posture */ ...(draft ? {} : { spendPosture: newDefaultPosture(Number(base.jobCeilingUsd ?? DEFAULT_HUB_TARGET_USD)) }), ...base, ...composerScopeFromState(initialProject, draft ? draft.settings : base, seedFileNames) };
  });
  /* ⚠️ v6.6.6.2 §2.1 / §5.2 RCA — THE SECOND AUTHORITY.
     `projectId` was made a derived read of the durable draft in v6.6.6.1, but
     `localSettings` stayed a component-local COPY initialised once from
     `draft.settings`. The Project binding therefore lived in two places: the
     draft (authoritative, patched by the select) and this copy (stale). Any
     path that rebuilt scope from the local copy — preset application, source
     tabs, a late re-render — could reintroduce Project-derived source policy
     after an explicit Standalone choice, which is exactly the fall-back the
     owner kept seeing.

     The binding-bearing fields now follow the draft on every render. Everything
     else in the composer (goal text, ceilings, crew options) stays local, so
     typing is not fighting a store. */
  const settings = useMemo(() => {
    if (!draft) return localSettings;
    return {
      ...localSettings,
      sourcePolicy: draft.settings.sourcePolicy,
      /* Under a dynamic policy the local resolution is the live answer; the
         draft deliberately stores no list to resurrect. */
      ...(draft.settings.sourcePolicy === 'all-project-sources'
        ? {}
        : { filesInScope: draft.settings.filesInScope, namedSources: draft.settings.namedSources }),
      output: draft.settings.output,
    };
  }, [localSettings, draft]);
  /* §2 (owner constraint) — ONE WRITE PATH FOR BINDING-BEARING SETTINGS.
     `settings` now READS those fields from the durable draft, so a setter that
     only touched the local copy would be a write nobody could see: the next
     render would overwrite it from the draft. Rather than audit twenty
     callsites, the setter itself is durable — any update that touches a
     binding-bearing field is patched onto the draft as well. Everything else
     (goal, ceilings, crew preferences) stays local, so typing is not fighting
     the store. */
  const BINDING_KEYS = ['sourcePolicy', 'filesInScope', 'namedSources', 'output'] as const;
  const setSettings = (update: Partial<JobSettings> | ((s: Partial<JobSettings>) => Partial<JobSettings>)) => {
    /* Gate D exercised this setter while staging and exposed a React boundary
       violation in the Gate-B implementation: `patchJob` ran FROM INSIDE the
       `setLocalSettings` updater, updating HubWorkspace while React was still
       evaluating Composer's state transition. Compute once from the current
       authority and perform the two writes sequentially instead. */
    const current = settingsRef.current;
    const next = typeof update === 'function' ? update(current) : { ...current, ...update };
    if (draft) {
      /* ⚠️ A DYNAMIC PROJECT SCOPE IS NOT A FILE LIST (v6.6.4.2 P0).
         `all-project-sources` means "whatever this Project holds, now" — so
         persisting the resolved names would freeze a snapshot into the draft
         and a file added later would silently fall out of scope. The policy
         and the output are always durable; the resolved names are durable
         only when they ARE the owner's answer (an explicit selection). */
      const dynamic = next.sourcePolicy === 'all-project-sources';
      const keys = dynamic ? (['sourcePolicy', 'output'] as const) : BINDING_KEYS;
      const touched = keys.filter(k => next[k] !== current[k]);
      if (touched.length) {
        const patch: Partial<JobSettings> = {};
        for (const k of touched) (patch as Record<string, unknown>)[k] = next[k];
        patchJob(draft.id, j => ({ settings: { ...j.settings, ...patch } }));
      }
    }
    /* Keep same-tick callers from reading the previous presentation state. */
    settingsRef.current = next;
    setLocalSettings(next);
  };
  /* The derived view, for the durable comparison above. */
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [afterJobId, setAfterJobId] = useState(draft?.afterJobId ?? '');
  const [sourceMode, setSourceMode] = useState<SourceMode>(draft?.codeJob || seeded?.requirements?.requiresRepository ? 'repository' : draft?.settings.audioSource ? 'audio' : 'project');
  /* v6.6.6 §4 — the contained source staged for THIS draft. The workspace id is
     the draft's own id, exactly as Interact Coding keys a workspace by the
     conversation id, so two drafts never share a contained copy. */
  const [sourceSnapshot, setSourceSnapshot] = useState<SourceSnapshot | null>(() => repositorySnapshotForDraft(draft));
  const [sourceWorkspaceId] = useState(() => draft?.id ?? `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  /* ── §7.1 — BUILD FROM PLAN: ATTACHING THE CONTRACT ──────────────────────
     The plan is read, hashed and PARSED here, in the browser, using the same
     `planClaims` parser the Test Bench CLI uses. If the appendix does not parse
     the attachment is refused with the parser's own message and line number:
     a job that carries a plan LocAI cannot read would promise to build claims
     nobody could enumerate. Freezing the receipt at attach time is what makes
     `Plan stale — replan required` meaningful later. */
  const [buildPlanError, setBuildPlanError] = useState('');
  const attachBuildPlan = async (file: File) => {
    setBuildPlanError('');
    try {
      const text = await file.text();
      /* v6.8.6.2 Gate I — the same parse/freeze/stage path, shared with text plans (buildPlanIntake). */
      const receipt = await stageBuildPlan(await freezeBuildPlanText(file.name, text), file.name, text);
      setSettings(s => ({ ...s, buildPlan: receipt }));
    } catch (error) {
      setBuildPlanError(error instanceof Error ? error.message : String(error));
    }
  };

  const attachAudio = async (file: File) => {
    const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
    const durationSeconds = await new Promise<number>((resolve, reject) => { const audio = document.createElement('audio'); audio.preload = 'metadata'; audio.onloadedmetadata = () => { const d = Number.isFinite(audio.duration) ? audio.duration : 0; URL.revokeObjectURL(audio.src); resolve(d); }; audio.onerror = () => reject(new Error('This audio file could not be read.')); audio.src = URL.createObjectURL(file); });
    const originalBase64 = dataUrl.split(',')[1] ?? '';
    const format = (file.name.split('.').pop() || file.type.split('/').pop() || '').toLowerCase().replace('x-wav', 'wav');
    setSettings(s => ({ ...s, audioSource: { name: file.name, mimeType: file.type || `audio/${format}`, format, durationSeconds, originalBytes: file.size, originalBase64, payloadBase64: originalBase64, startSeconds: 0, endSeconds: durationSeconds, /* §7 (recovery) — the whole file IS the payload; there is no derivative and
       therefore no contained file. Claiming `/inputs/audio/<name>` here was a
       path that never existed. `materialized` means "what will be sent is
       decided", which for a whole-file scope is true from the moment it is
       attached; `path` stays empty until bytes are actually written. */
      materialized: true, path: '', sourceAssetId: `audio_${Date.now().toString(36)}` } }));
  };
  useEffect(() => {
    /* A draft that is explicitly standalone must not be re-bound to Project #1
       by this fallback; only an unbound, draft-less composer takes the default. */
    if (!draft && !projectId && !seed?.standalone && projects[0]) setProjectId(projects[0].id);
  }, [projects, projectId, draft, seed, setProjectId]);
  useEffect(() => {
    const p = projectId ? projects.find(x => x.id === projectId) ?? null : null;
    if (!p) return;
    /* Durable: this rebuilds Project scope, which is binding-bearing. */
    setSettings(s => {
      const next = composerScopeFromState(p, s);
      if (next.sourcePolicy === s.sourcePolicy
        && (next.filesInScope ?? []).join('\0') === (s.filesInScope ?? []).join('\0')
        && (next.namedSources ?? []).join('\0') === (s.namedSources ?? []).join('\0')) return s;
      return { ...s, ...next };
    });
  }, [projectId, projects]);
  const applyPreset = (p: JobPreset | null) => {
    setPreset(p);
    if (p) {
      setGoal(p.goal); setCrew(p.crew); setReplaceTeam(true);
      setSettings(s2 => ({ ...s2, ...(p.settings ?? {}), ...composerScopeFromState(projects.find(x => x.id === projectId), p.settings) }));
      if (p.requirements?.requiresRepository) setSourceMode('repository');
    }
  };
  const selectedPresets = crewPresets(crew, rolePresets, preset);
  const displayedRoles = existingTeam && !replaceTeam ? draft!.roles : selectedPresets.map(p=>roleFromPreset(p,defaultTextModel(p.provider,catalogs[p.provider])));
  const lead=displayedRoles.find(r=>r.kind==='lead')??displayedRoles[0];
  const leadModel=lead?.model??'';
  const planningPriceKnown=!!lead&&!!leadModel&&!rateFor(lead.provider,leadModel).assumed;
  const setupIssues = displayedRoles.flatMap(r=>{const c=connections.find(c=>c.id===providerIdForSpeaker(r.provider));return !r.model||!catalogs[r.provider]?.some(m=>m.id===r.model)?[`${r.name}: choose a supported model on Team.`]:!c?.credentialPresent||c.configComplete===false?[`${r.name}: connect ${labelOf(r.provider)} in Accounts → Connections before planning.`]:[];});
  const projectionBase = draft ?? newJob('Draft projection', projectId, goal, settings);
  const planEst = planRange({ ...projectionBase, goal, projectId, roles: displayedRoles, settings: { ...projectionBase.settings, ...settings } });
  const project = projects.find(p => p.id === projectId);
  const inventory = projectFileInventory(project);
  const requirementProblems = [
    preset?.requirements?.requiresTicketBundle && !seed?.ticketIds?.length ? 'Start this workflow from Work Queue with selected tickets.' : '',
    preset?.requirements?.requiresRepository && !sourceSnapshot && !seed?.repoRootId ? (preset.sourceIntent === 'self' ? 'LocAI (This Repo) is unavailable or has not finished staging.' : 'Choose and stage a repository.') : '',
    preset?.requirements?.requiresBuildPlan && !settings.buildPlan ? 'Attach the external Build Plan.' : '',
    preset?.requirements?.requiresAudio && !settings.audioSource ? 'Attach an audio clip.' : '',
  ].filter(Boolean);

  /* §13 — two different questions, kept apart on purpose.
     `buildCrew` is the CONFIGURATION the owner set; the master never rewrites
     it. `effectiveFailover` is what the scheduler will actually do, which is
     the configuration AND the master together. Reading one for the other is
     exactly how the old card made turning the parent off look like the
     children had changed. */
  const buildCrew = buildCrewOf(settings);
  /* ⚠️ §2.6 — THIS USED TO SEARCH THE DOM FOR TEXT.
     It scanned every button/anchor for one whose text was exactly "Squad" and
     clicked it. That is not navigation; it is a side effect that silently does
     nothing the moment copy or structure changes. Navigation now comes from
     the app, as an explicit callback. */
  const openSquad = () => {
    if (onNavigate) onNavigate('hub-account');
  };

  /* §5.2 — ONE write. When a draft exists it is the authority and the only thing written; the derived `settings`/`projectId` reads
     above re-render the page from it. With no draft (a seeded page) the local copy is the authority. */
  const chooseProject = (id: string) => {
    const next = projects.find(p => p.id === id) ?? null;
    if (draft) {
      patchJob(draft.id, j => {
        const b = bindJobToProject(j.settings, next, isStandaloneJob(j) ? 'standalone' : 'project');
        return { projectId: b.projectId, workspaceKind: b.workspaceKind, settings: { ...j.settings, ...b.settings } };
      });
      /* Keep the local copy's non-binding fields consistent so a later local write cannot resurrect the old scope. */
      setLocalSettings(s2 => ({ ...s2, ...bindJobToProject(s2, next, projectId ? 'project' : 'standalone').settings }));
    } else {
      const binding = bindJobToProject(settings, next, projectId ? 'project' : 'standalone');
      setProjectId(binding.projectId);
      setSettings(s2 => ({ ...s2, ...bindJobToProject(s2, next, projectId ? 'project' : 'standalone').settings }));
    }
  };

  /* ── Files dropped or chosen (v6.8.8.12 s1) ─────────────────────────────────────────────────────────────
     Audio goes to the trimmer; a ZIP belongs to Repository, where it is checked before anything is written; everything else is
     attached to the job and stays on this Mac until Go. A draft holds its files at once, so a reload keeps them. */
  const [pendingFiles, setPendingFiles] = useState<AttachedFile[]>([]);
  const [fileProblems, setFileProblems] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const attached: Array<{ name: string; bytes: number; type?: string }> = draft ? (draft.attachments ?? []).filter(a => !a.error) : pendingFiles;
  const takeFiles = async (list: ArrayLike<File>) => {
    const all = Array.from(list), audio = all.filter(isAudio), zips = all.filter(f => /\.zip$/i.test(f.name)), rest = all.filter(f => !audio.includes(f) && !zips.includes(f)), problems: string[] = [];
    setReading(true);
    try {
      if (rest.length) {
        const read = await readAttachments(rest);
        problems.push(...read.problems);
        if (read.files.length && draft) problems.push(...(r => (r.ok ? r.problems : [r.reason ?? 'The files could not be saved.', ...r.problems.slice(1)]))(await attachToJob(hubThreadStore, draft.id, read.files, 'box')));
        else if (read.files.length) { const m = mergeWithinLimits(pendingFiles, read.files); setPendingFiles(p => [...p.filter(x => !m.accepted.some(f => f.name === x.name)), ...m.accepted]); problems.push(...m.problems); }
        if (read.files.length) setSourceMode('external');
      }
      if (zips.length) { setSourceMode('repository'); problems.push(`${zips[0]!.name}: attach a ZIP of code here, under Repository, where it is checked before anything is written.`); }
      if (audio.length && settingsRef.current.audioSource) problems.push(`This job already has ${settingsRef.current.audioSource.name}. Remove it first to use ${audio[0]!.name}.`);
      else if (audio.length) { await attachAudio(audio[0]!); setSourceMode('audio'); }
      if (audio.length > 1) problems.push(`A job takes one audio file: ${audio.slice(1).map(f => f.name).join(', ')} left out.`);
    } catch (e) { problems.push(e instanceof Error ? e.message : String(e)); }
    finally { setReading(false); setFileProblems(problems); }
  };
  const removeFile = (name: string) => { setFileProblems([]); if (draft) void removeHeldFile(hubThreadStore, draft.id, name); else setPendingFiles(p => p.filter(f => f.name !== name)); };

  const seats = displayedRoles.length;
  /* One rule for both: the job can be created when nothing still needs him. */
  const needs = draftNeeds({ goal, seats, requirements: requirementProblems }), canCreate = needs === null;
  const posture = isSpendPosture(settings.spendPosture) ? settings.spendPosture : { schema: 1 as const, mode: 'hard' as const, targetUsd: settings.jobCeilingUsd ?? 0, origin: 'legacy-hard' as const };
  const targetUsd = settings.jobCeilingUsd ?? 0;
  const [targetText, setTargetText] = useState(() => targetUsd.toFixed(2));
  useEffect(() => { setTargetText(t => (Number(t) === targetUsd ? t : targetUsd.toFixed(2))); }, [targetUsd]);
  const review = reviewPolicyOf(settings.reviewPolicy || settings.reviewGate !== undefined ? settings : { reviewPolicy: 'final-output' });
  const armed = !!settings.fullSend && !settings.fullSend.disarmedAt;
  const [arming, setArming] = useState(false);
  const recovery = buildCrew.recoveryPolicy ?? (buildCrew.autoFailover ? 'cost-aware' : 'ask');
  const inScope = settings.filesInScope ?? [];
  const clip = settings.audioSource;
  const earlier = afterJobId ? jobs.find(j => j.id === afterJobId) : undefined;
  const doneJobs = [{ value: '', label: 'No earlier job' }, ...jobs.filter(j => j.status === 'done').map(j => ({ value: j.id, label: j.name }))];
  const openSeats = rolePresets.filter(r => !crew.includes(r.name)).sort((a, b) => (SEAT_ORDER.indexOf(a.id) + 1 || 99) - (SEAT_ORDER.indexOf(b.id) + 1 || 99));
  const showTeam = existingTeam && !replaceTeam;
  const count = (k: number, none = '') => (k ? ` · ${k}` : none);
  const ids = { name: useId(), goal: useId(), target: useId() };

  /* v6.6.6.9 reissue (owner) — publish what the strip shows (effect, not render). */
  const draftSummary = `Crew: ${seats} roles · Files: ${inScope.length + rtFiles.length + attached.length} · Planning projection: ${planningPriceKnown ? `${fmtUsd(planEst.low)} – ${fmtUsd(planEst.high)}` : 'Unknown'} · Build Crew: ${buildCrew.enabled ? 'On' : 'Off'}${buildCrew.enabled ? ` · ${effectiveFailover(settings)}` : ''}`;
  useEffect(() => {
    publishComposerActions({ canCreate, summary: draftSummary, name, rename: setName, needs, ...(draft ? { keep: () => { saveDraftFields(draft.id, { name, goal, projectId, settings, afterJobId: afterJobId || undefined }); patchJob(draft.id, { draftCrew: crew, ...(preset ? { presetName: preset.name } : {}) }); } } : {}), save: () => saveJobPreset({ name: name || 'Untitled preset', hint: goal.slice(0, 80), goal, crew, settings }),
      create: () => onCreate({ name, goal: goalWithAttached(afterJobId ? chainedGoal(jobs.find(j => j.id === afterJobId)!, goal) : goal, draft ? attachedOf(draft.attachments ?? []) : briefAttached(pendingFiles)), projectId, preset, crew, settings, afterJobId: afterJobId || undefined, replaceTeam, sourceFiles: rtFiles, workspaceId: sourceSnapshot ? sourceWorkspaceId : undefined, ...(pendingFiles.length ? { files: pendingFiles } : {}) }) });
  });
  useEffect(() => () => publishComposerActions(null), []);

  return (
    <div className="hnj" data-new-job data-tai-avoid>
      <StatStrip className="hnj-figures">
        <FigureStat label="Goal" figure={goalFigure(goal)} data-figure="goal" />
        <FigureStat label="Crew" figure={crewFigure(displayedRoles, p => labelOf(p as Speaker))} data-figure="crew" />
        <FigureStat label="Sources" figure={sourcesFigure({ projectFiles: project ? inScope : [], roundtable: rtFiles.map(f => f.name), attached: attached.map(f => f.name), ...(sourceSnapshot ? { repository: sourceSnapshot.label } : {}), ...(clip ? { clip: { name: clip.name, seconds: clip.endSeconds - clip.startSeconds, whole: clip.startSeconds === 0 && clip.endSeconds === clip.durationSeconds } } : {}), ...(earlier ? { earlierJob: earlier.name } : {}) })} data-figure="sources" />
        <FigureStat label="Planning estimate" figure={estimateFigure({ known: planningPriceKnown, low: planEst.low, high: planEst.high, targetUsd, mode: posture.mode }, fmtUsd)} data-figure="estimate" data-run-recommendation title="What the Lead’s planning turn should cost. Creating the job is free." />
      </StatStrip>

      {requirementProblems.length > 0 && <Surface level={2} as="div" className="hnj-notice" role="status" data-preset-requirements><p>{requirementProblems.join(' ')}</p>{preset?.requirements?.requiresTicketBundle && !seed?.ticketIds?.length && <Button size="sm" onClick={() => onNavigate?.('hub-queue')}>Open Work Queue</Button>}</Surface>}
      {seed?.ticketIds?.length ? <Surface level={2} as="div" className="hnj-notice" data-repair-bundle-summary><p>Repair Bundle: {seed.ticketIds.length} selected ticket{seed.ticketIds.length === 1 ? '' : 's'}{seed.repoRootId ? ` · contained code job on repository “${seed.repoRootId}” (fixed copy)` : ''}{seed.releaseBucket ? ` · target ${seed.releaseBucket}` : ''} · structured context retained</p></Surface> : null}

      <div className="hnj-columns" data-independent-draft-columns>
        <div className="hnj-column" data-draft-column="sources">
          <Surface data-section="identity">
            <SurfaceHead level={2} title="What are we building?" />
            <div className="hnj-inline"><label className="hnj-label" htmlFor={ids.name}>Job name</label><Field id={ids.name} width="full" value={name} onChange={e => setName(e.target.value)} placeholder="Untitled job" data-job-name /></div>
            <label className="hnj-label" htmlFor={ids.goal} title="The Lead reads this and plans tasks from it.">Goal</label>
            <TextArea id={ids.goal} width="full" rows={5} value={goal} onChange={e => setGoal(e.target.value)} placeholder="What done looks like. Name files if you know them." maxLength={4000} data-job-goal />
            <p className="hnj-count" data-goal-count>{goal.length} / 4000</p>
            <div className="hnj-picks">
              <Pick label="Project" action="Change" title="The shared project this crew works in. Files, memory and chats are the ones every space already sees." shown={project?.name ?? 'Standalone · job files only'} value={projectId} data-project-binding
                options={[...projects.map(p => ({ value: p.id, label: p.name, ...(p.origin ? { hint: labelOf(p.origin === 'claude' ? 'anthropic' : p.origin as Speaker) } : {}) })), { value: '', label: 'Standalone', hint: 'Job files only' }]} onChange={chooseProject} />
              <Pick label="Preset" action="Choose" title="A saved job: goal, crew and settings. Your own are editable on the Squad page." shown={preset?.name ?? 'None'} value={preset?.id ?? ''} data-preset-pick
                options={[{ value: '', label: 'None' }, ...presets.filter(p => !p.benchmark).map(p => ({ value: p.id, label: `${p.name}${p.builtIn ? '' : ' (yours)'}`, hint: p.hint })), ...presets.filter(p => p.benchmark).map(p => ({ value: p.id, label: `Benchmark · ${p.name}${p.builtIn ? '' : ' (yours)'}`, hint: p.hint }))]}
                onChange={id => applyPreset(presets.find(p => p.id === id) ?? null)} />
              <Pick label="Carry on from" action="Choose" title="Gives the crew an earlier job’s outputs as context. It does not run that job again." shown={earlier?.name ?? 'No earlier job'} value={afterJobId} data-earlier-pick options={doneJobs} onChange={setAfterJobId} />
            </div>
          </Surface>

          <Surface data-section="sources">
            <SurfaceHead level={2} title="What are they working from?" />
            <Tabs label="Where the sources come from" className="hnj-sources" value={sourceMode} onChange={setSourceMode} tabs={[
              { id: 'project', label: `Project files${count(project ? inScope.length : 0, ' · none')}` },
              { id: 'roundtable', label: `Roundtable${count(rtFiles.length)}` },
              { id: 'repository', label: `Repository${count(sourceSnapshot ? 1 : 0)}` },
              { id: 'audio', label: `Audio clip${count(clip ? 1 : 0)}` },
              { id: 'previous', label: `Earlier job${count(earlier ? 1 : 0)}` },
              { id: 'external', label: `Something else${count(attached.length)}` },
            ]} />
            <div className="hnj-source" data-source-body={sourceMode}>
              {sourceMode === 'project' && (project && inventory.length > 0 ? (
                <>
                  <div className="hnj-scope"><strong>{inScope.length} file{inScope.length === 1 ? '' : 's'} in scope</strong><span>of {inventory.length} in {project.name}. Only these are read.</span>
                    <Button size="sm" variant="quiet" data-scope="all" title="Every file this Project holds, now and later." onClick={() => setSettings(s2 => ({ ...s2, ...defaultProjectScope(project) }))}>All</Button>
                    <Button size="sm" variant="quiet" data-scope="none" onClick={() => setSettings(s2 => ({ ...s2, filesInScope: [], namedSources: [], sourcePolicy: 'none' }))}>None</Button></div>
                  {/* v6.6.5.1 §8 — each chip carries its CANONICAL file id, so the selection, the count and the created job's scope are the same set. */}
                  <div className="src-chips" data-inventory="project-files">
                    {inventory.map(f => { const on = inScope.includes(f.name); return (
                      <button key={f.id} type="button" className={`src-chip ${on ? 'on' : ''}`} data-file-id={f.id} data-file-name={f.name} aria-pressed={on} title={`${f.bytes.toLocaleString()} chars${on ? ' · in scope' : ' · not in scope'}`}
                        onClick={() => setSettings(s2 => ({ ...s2, ...scopeForSelectedFiles(project, on ? (s2.filesInScope ?? []).filter(n => n !== f.name) : [...(s2.filesInScope ?? []), f.name]) }))}>
                        {on && <span className="src-chip-mark" aria-hidden>✓</span>}<span className="src-chip-name">{f.name}</span></button>); })}
                  </div>
                </>
              ) : project ? <p className="ui-note">This project has no files yet. The crew works from the goal alone.</p>
                /* v6.6.6.6 Gate I2 — Standalone: there is NO Project, so nothing here may look selected. */
                : <p className="ui-note" data-no-project>No Project: this job reads and writes only its own files. Drop files below, or choose a Project above.</p>)}
              {sourceMode === 'roundtable' && <RoundtableSourcePicker value={rtFiles} onChange={setRtFiles} />}
              {/* v6.6.6 §4 — INPUT MEANS INPUT: the code the crew works FROM. Where writes LAND is Output, on the right. */}
              {sourceMode === 'repository' && <SourceIntakeCard workspaceId={sourceWorkspaceId} snapshot={sourceSnapshot} preferredRootId={preset?.sourceIntent === 'self' ? 'self' : undefined} clearLabel="Remove Repository"
                onClear={async () => {
                  if (draft && jobHasExecuted(draft)) return { ok: false, error: 'This repository can no longer be removed because work has executed.' };
                  const discarded = await healDiscard(sourceWorkspaceId);
                  if (!discarded.ok) return { ok: false, error: discarded.error ?? 'The contained repository could not be discarded.' };
                  if (draft && !removeRepositoryFromJob(draft.id)) return { ok: false, error: 'This repository can no longer be removed because work has executed.' };
                  setSettings(s => ({ ...s, containedSource: undefined, repoRoot: undefined }));
                  return { ok: true };
                }}
                onSnapshot={next => {
                  setSourceSnapshot(next);
                  /* The job's source scope IS the contained copy once one exists, so the count and the execution scope stay one set. */
                  setSettings(s => ({ ...s, containedSource: next ? { kind: next.kind, label: next.label, files: next.fileCount, bytes: next.totalBytes, fingerprint: next.fingerprint, rootId: next.rootId, ...(next.branch ? { branch: next.branch } : {}) } : undefined }));
                }} />}
              {/* §14/§15 — the clip is cut to REAL bytes in the job's own workspace, with clip and source hashes. The tablature
                  policy applies when the goal is a tablature task, and is enforced again in preflight before any fetch (§16). */}
              {sourceMode === 'audio' && (clip
                ? <AudioClipSource source={clip} jobId={sourceSnapshot ? sourceWorkspaceId : draft?.id} tablature={/tablature|guitar tab/i.test(goal)} onChange={next => setSettings(s => ({ ...s, audioSource: next }))} onRemove={() => setSettings(s => ({ ...s, audioSource: undefined }))} />
                : <p className="ui-note" data-no-audio>No audio yet. Drop a track below, then pick the part the crew should hear. It stays on this Mac until the job runs.</p>)}
              {sourceMode === 'previous' && <div className="hnj-scope"><strong>{earlier?.name ?? 'No earlier job'}</strong><span>{earlier ? 'Its outputs are given as context. It does not run again.' : doneJobs.length > 1 ? 'Choose a finished job to give the crew its outputs.' : 'No job is finished yet.'}</span>
                {doneJobs.length > 1 && <Select label="Earlier job" action={earlier ? 'Change' : 'Choose'} portal value={afterJobId} options={doneJobs} onChange={setAfterJobId} />}</div>}
              {sourceMode === 'external' && !attached.length && <p className="ui-note">Notes, documents, pictures or a folder: drop them below. The Lead is told their names when it plans; the crew reads them after you approve.</p>}
            </div>
            {attached.length > 0 && (
              <ul className="hnj-files" aria-label="Files on this job" data-job-attachments>
                {attached.map(f => <li key={f.name} data-attached-file={f.name}><span className="hnj-file-name">{f.name}</span><span className="hnj-file-size">{f.type ? `${f.type} · ` : ''}{fmtBytes(f.bytes)} · on this Mac until you approve</span><Button size="sm" variant="quiet" aria-label={`Remove ${f.name}`} data-attached-remove={f.name} onClick={() => removeFile(f.name)}>Remove</Button></li>)}
              </ul>
            )}
            <DropZone where="sources" multiple title="Drop a file here" hint="audio, a document, an image or a folder of notes" onFiles={f => void takeFiles(f)} />
            {reading && <p className="ui-note" role="status" data-files-reading>Reading…</p>}
            {fileProblems.length > 0 && <div role="status" data-file-problems>{fileProblems.slice(0, 3).map(p => <p key={p} className="ui-note is-bad">{p}</p>)}{fileProblems.length > 3 && <p className="ui-note">And {fileProblems.length - 3} more left out.</p>}</div>}
          </Surface>

          <Surface data-section="build-from-plan" data-build-from-plan>
            <SurfaceHead level={2} title="Build from a plan" help="Build a release against a frozen build plan and its release claims. The plan is hashed and read here; nothing is sent." />
            {!settings.buildPlan
              ? <DropZone where="plan" title="Drop a build plan" hint="Markdown with a claim appendix" accept=".md,text/markdown,text/plain" onFiles={f => { const first = Array.from(f)[0]; if (first) void attachBuildPlan(first); }} />
              : <div className="hnj-plan" data-plan-attached>
                <div className="hnj-scope"><strong>{settings.buildPlan.label}</strong><span>release {settings.buildPlan.release} · {settings.buildPlan.claims.length} claims, {settings.buildPlan.claims.filter(c => c.required && !c.deferredBy).length} required</span>
                  <Button size="sm" variant="quiet" data-plan-remove onClick={() => setSettings(s => ({ ...s, buildPlan: undefined }))}>Remove</Button></div>
                <p className="ui-note">Plan <code>{settings.buildPlan.sha256.slice(0, 12)}</code> · claims <code>{settings.buildPlan.claimManifestSha256.slice(0, 12)}</code>. Every required claim must be mapped to a task before the plan can be approved.</p>
              </div>}
            {buildPlanError && <p className="ui-note is-bad" role="alert" data-plan-problem>This plan was not accepted: {buildPlanError}</p>}
          </Surface>
        </div>

        <div className="hnj-column" data-draft-column="run">
          <Surface data-section="crew">
            <SurfaceHead level={2} title="Crew" actions={<>
              <DetailPill title="Why this crew?" data-guided-setup><ul className="hnj-why">{displayedRoles.map((r, i) => <li key={`${r.name}:${i}`} data-recommended-role={r.name}><strong>{r.name}</strong> · {r.model || 'model needed'} · {r.canWrite ? 'writes in the approved workspace' : 'read-only'} · {r.ceilingUsd > 0 ? `stops at $${r.ceilingUsd.toFixed(2)}` : 'no ceiling of its own'}{r.brief ? <p className="ui-note">{r.brief}</p> : null}</li>)}</ul></DetailPill>
              <Button data-open-presets title="Open Squad to edit the seats offered here. Models and ceilings for this job stay on Team." onClick={openSquad}>Presets</Button></>} />
            <div className="hnj-seats" data-crew-seats={showTeam ? 'team' : 'presets'}>
              {displayedRoles.map((r, i) => (
                <div key={`${r.name}:${i}`} className="hnj-seat" data-seat={r.name} style={{ ['--tint' as string]: tintOf(r.provider) }} title={`${labelOf(r.provider)}${r.canWrite ? ' · may write' : ' · read-only'}`}>
                  <div><strong>{r.name}</strong><span>{labelOf(r.provider)} · {r.model || 'default'}</span></div>
                  {!showTeam && <IconButton icon="close" label={`Remove ${r.name}`} onClick={() => setCrew(crew.filter(c => c !== r.name))} />}
                </div>
              ))}
            </div>
            {showTeam ? (
              <div className="hnj-scope" data-team-kept><span>This job already has its team. It is kept as it is.</span><Button size="sm" onClick={() => onEditTeam?.()}>Edit on Team</Button><Button size="sm" variant="quiet" onClick={() => setReplaceTeam(true)}>Replace from presets</Button></div>
            ) : openSeats.length > 0 && (
              <div className="hnj-add" role="group" aria-label="Add a seat"><span className="hnj-label">Add a seat</span>
                {openSeats.slice(0, SEATS_SHOWN).map(r => <Button key={r.id} data-add-seat={r.name} title={`${labelOf(r.provider)} · ${r.canWrite ? 'may write' : 'read-only'}`} onClick={() => setCrew([...crew, r.name])}>+ {r.name}</Button>)}
                {openSeats.length > SEATS_SHOWN && <Select label="Add another seat" action="More" portal value={''} data-add-seat-more options={openSeats.slice(SEATS_SHOWN).map(r => ({ value: r.name, label: r.name, hint: `${labelOf(r.provider)} · ${r.canWrite ? 'may write' : 'read-only'}` }))} onChange={v => { if (v && !crew.includes(v)) setCrew([...crew, v]); }} />}
              </div>
            )}
            {setupIssues.length > 0 && <div role="status" className="hnj-issues" data-setup-issues>{setupIssues.map(x => <p key={x} className="ui-note">{x}</p>)}{suggestedCrew.length === 2 && !existingTeam && <Button size="sm" onClick={() => setCrew(suggestedCrew)}>Use connected crew</Button>}</div>}
          </Surface>

          <Surface data-section="run">
            <SurfaceHead level={2} title="How should it run?" />
            <div className="hnj-run" data-normal-run-setup>
              <span className="hnj-label">Output</span>
              <Segmented label="Output" value={settings.output ?? 'project'} tabs={OUTPUTS} onChange={output => setSettings(s => ({ ...s, output: output as JobSettings['output'] }))} />
              <div className="hnj-inline"><span className="hnj-label">Workers at once</span>
                <Segmented label="Workers at once" className="is-numbers" value={String(settings.maxParallel ?? 3)} tabs={WORKERS} onChange={v => setSettings(s => ({ ...s, maxParallel: Math.max(1, Math.min(5, Number(v) || 3)) }))} /></div>
              <span className="hnj-label">You review</span>
              <Segmented label="You review" value={review} tabs={REVIEWS} onChange={p => setSettings(s => ({ ...s, ...withReviewPolicy(p as ReviewPolicy) }))} />
              <p className="ui-note" data-review-line>{REVIEW_POLICY_HINT[review]}</p>
              <div className="hnj-inline"><label className="hnj-label" htmlFor={ids.target}>Target $</label>
                <Field id={ids.target} type="number" width="sm" min={0} step={0.5} value={targetText} data-job-target title="The job’s own total. 0 is no target." onChange={e => { setTargetText(e.target.value); setSettings(s => ({ ...s, jobCeilingUsd: Math.max(0, Number(e.target.value) || 0) })); }} onBlur={() => setTargetText(targetUsd.toFixed(2))} /></div>
              {/* v6.8.2.2 Lane A3 — ONE target + ONE explicit mode for the job total, chosen in Draft, bound at approval. */}
              {targetUsd > 0 && <Segmented label="Job spending posture" value={posture.mode} tabs={POSTURES} onChange={m => { if (m !== posture.mode) setSettings(s => ({ ...s, spendPosture: selectedPosture(m as SpendMode, targetUsd) })); }} />}
              <p className="ui-note" data-spend-line data-hub-posture={posture.mode} data-hub-posture-origin={posture.origin}>{targetUsd <= 0 ? 'No target: known spending is not stopped by a job total. Role wallets still stop their seats.' : posture.mode === 'advisory' ? 'Warns you at the target and carries on with authorized work. Role wallets still stop their seats.' : 'No new request starts unless it fits what is left. Charges already under way may still settle later.'}</p>
              {targetUsd > 0 && postureCopy(posture).inherited && <p className="ui-note" data-hub-posture-inherited>{postureCopy(posture).inherited}</p>}
              {settings.allowUnknownSpend && <p className="ui-note" data-legacy-unknown>Unknown spend was already approved for this job. <Button size="sm" variant="quiet" onClick={() => setSettings(s => ({ ...s, allowUnknownSpend: false }))}>Revoke</Button></p>}
              <SwitchRow label="Full Send" checked={armed || arming} data-full-send={armed ? 'armed' : arming ? 'confirm' : 'off'} help={armed ? 'Armed for this job. It takes effect when you approve the plan, and a price nobody knows no longer stops to ask you.' : 'this job only, bound when you approve the plan'}
                onChange={on => { if (on) setArming(true); else { setArming(false); setSettings(s => ({ ...s, fullSend: undefined })); } }} />
              {arming && !armed && <div className="spending-posture hnj-confirm"><FullSendConfirm ceilingUsd={targetUsd} explicitHard={isSpendPosture(settings.spendPosture) && settings.spendPosture.mode === 'hard'} advisory={posture.mode === 'advisory'} onCancel={() => setArming(false)}
                onArm={o => { setSettings(s => ({ ...s, fullSend: { armedAt: Date.now(), uncapped: o.uncapped, ...(o.uncapped && o.uncappedConfirmed ? { uncappedConfirmedAt: Date.now() } : {}) } })); setArming(false); }} /></div>}
              <SwitchRow label="Provider’s own workspace" checked={!!settings.execution} data-provider-workspace help="approved copies only; the provider’s charges still apply"
                onChange={on => setSettings(s => ({ ...s, execution: on ? { ...s.execution, environmentId: 'auto', allowance: executionAllowance(s.execution?.allowance) } : undefined }))} />
              {settings.execution && <DetailPill title="What it may use" data-provider-limits><ExecutionControl detail value={settings.execution} surface="hub" hideUnknownCost onChange={execution => setSettings(s => ({ ...s, execution }))} /></DetailPill>}
              {/* v6.8.8.12 s2A (B2): kept for the next jobs too, off until he turns it on. */}
              <PlanCheckSwitch />
            </div>
          </Surface>

          {/* The children stay editable while the master is off: their choices are kept, and simply not running (§23.7). */}
          <Surface data-section="resilience" data-build-crew aria-label="If something stops">
            <SwitchRow lead label="Keep it going if a model stops" checked={buildCrew.enabled} data-build-crew-master onChange={on => setSettings(s => ({ ...s, buildCrew: setBuildCrewPreference(s, 'enabled', on) }))} />
            <div className={`hnj-run${buildCrew.enabled ? '' : ' is-held'}`} data-build-crew-children data-crew-active={buildCrew.enabled ? 'true' : 'false'}>
              <span className="hnj-label">If a worker stops</span>
              <Segmented label="If a worker stops" value={recovery} tabs={STOPS} onChange={v => setSettings(s => ({ ...s, buildCrew: { ...buildCrewOf(s), recoveryPolicy: v as 'ask' | 'resume-same' | 'cost-aware' } }))} />
              {([
                ['durableCheckpoints', 'Durable checkpoints', 'A checkpoint is stored before every provider call, so a replacement worker gets receipts rather than a replay.'],
                ['resumeSameWorkspace', 'Resume in the same workspace', 'A replacement worker continues the same copy. If the copy changed underneath, it stops instead of guessing.'],
              ] as const).map(([key, label, help]) => <div key={key} title={help}><SwitchRow label={label} checked={buildCrew[key]} data-build-crew-child={key} note={buildCrew[key] && !buildCrew.enabled ? 'Kept, not running' : undefined} onChange={on => setSettings(s => ({ ...s, buildCrew: setBuildCrewPreference(s, key, on) }))} /></div>)}
            </div>
            {!buildCrew.enabled && <p className="ui-note">Off, so none of this runs. Your choices are kept and come back when you turn it on.</p>}
          </Surface>
        </div>
      </div>
    </div>
  );
}
