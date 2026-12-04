// ── HubJobSettings.tsx (v6.8.7.5 Gate 3) — the "Job settings" sheet ───────────
//
// What used to be the job's right rail: build crew, job settings, spending posture, run memory and scope, in one
// sheet opened from the header's one-line summary. Same transitions as the rail (an edit after approval makes the plan
// stale and clears approval; history stays read-only). Choices are segmented buttons, chips and switches: no dropdowns.

import { useEffect, useRef, useState } from 'react';
import {
  recoveryCoverageFor, recoveryOwnerState, taskRecoveryPresentation, patchJob, isHistoricalJob, refreshEstimate, repoStatus, bindJobToProject, isStandaloneJob, STANDALONE_OPTION_LABEL,
  updateJobSpendCeiling, updateJobUnknownSpend, armFullSend, disarmFullSend, fullSendState, type HubJob, type HubEngineDeps, type JobSettings,
} from '../utils/hub';
import { listMemory } from '../utils/memoryTool';
import { REVIEW_POLICY_LABEL, REVIEW_POLICY_HINT, reviewPolicyOf, withReviewPolicy, type ReviewPolicy } from '../utils/hubLifecycle';
import { fmtUsd } from '../utils/hubCost';
import type { ChatProject } from '../utils/projectChat';
import type { ProviderConnection } from '../utils/providerConnections';
import { HubSheet } from './HubMissionControlUI';
import { BuildCrewPanel } from './HubBuildCrew';
import { SpendingPosture } from './SpendingPosture';
import { ExecutionControl } from './ExecutionControl';
import { Field, Segmented, SettingRow, Toggle } from './ui';
import type { SettingsSection } from './HubJobPanel';
import { HubLimits } from './HubLimits';
import { spendLine } from '../utils/hubJobLimits';

/* v6.8.7.5 Gate 3b — recovery advice is a neutral note, not an alarm: "No compatible worker — Lead is read-only" says
   what recovery could do if a worker stopped. Nothing has failed, so nothing here is amber. */
export function RecoveryNote({ job, catalogs, connections }: { job: HubJob; catalogs: Record<string, Array<{ id: string }>>; connections: ProviderConnection[] }) {
  const coverage = recoveryCoverageFor(job, { catalogs, connections } as never);
  const states = coverage.map(c => ({ c, o: recoveryOwnerState(c), current: taskRecoveryPresentation(job.tasks.find(t => t.id === c.taskId)!) }));
  if (!states.length) return null;
  return (
    <div className="hub-note" role="note" data-recovery-note>
      <strong>If a worker stops</strong>
      <ul>{states.map(({ c, o, current }) => (
        <li key={c.taskId} data-recovery-state={current?.state ?? o.state}>{job.tasks.find(t => t.id === c.taskId)?.title ?? c.taskId} · {current?.label ?? o.label} — {current?.reason ?? o.reason}</li>
      ))}</ul>
    </div>
  );
}

/* Every owner edit goes through here: completed or archived history is read-only. */
function editJob(id: string, fn: (j: HubJob) => Partial<HubJob>): void {
  patchJob(id, j => (isHistoricalJob(j) ? {} : fn(j)));
}
function staleAfterEdit(job: HubJob): Partial<HubJob> {
  return job.tasks.length ? { planStale: true, consentAt: undefined, status: 'draft' } : {};
}

export function standaloneSourcePolicyDescription(containedLabel?: string): string {
  return containedLabel
    ? `Standalone — no Project. Repository source: contained copy of ${containedLabel}; original untouched. Project source policy does not govern this copy.`
    : `Standalone — no Project. No repository staged; only this job's own files are in scope.`;
}

const PARALLEL = [1, 2, 3, 4, 5] as const;
type SourcePolicy = NonNullable<JobSettings['sourcePolicy']>;

export function JobSettingsSheet({ job, project, allProjects, engine, catalogs, connections, onClose, section }: {
  job: HubJob; engine: HubEngineDeps; catalogs: Record<string, Array<{ id: string }>>; connections: ProviderConnection[];
  project: ChatProject | null; allProjects: ChatProject[]; onClose: () => void;
  /** Gate 3b — the section the rail row asked for; the sheet opens scrolled to it. */
  section?: SettingsSection;
}) {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = section ? body.current?.querySelector(`[data-settings-section="${section}"]`) as HTMLElement | null : null;
    el?.scrollIntoView?.({ block: 'start' });
  }, [section]);
  const [mem, setMem] = useState<Array<{ path: string; chars: number }>>([]);
  const [rootList, setRootList] = useState<Array<{ id: string; label: string }> | null>(null);
  useEffect(() => { if (job.settings.output === 'repo') void repoStatus().then(r => setRootList(r.roots ?? null)); }, [job.settings.output]);
  useEffect(() => {
    let live = true;
    void listMemory(false).then(all => { if (live) setMem(all.filter(f => f.path.startsWith(`/memories/run/${job.id}/`) || f.path.startsWith(`/memories/scope/proj:${job.projectId}/`)).map(f => ({ path: f.path, chars: f.chars }))); });
    return () => { live = false; };
  }, [job.id, job.projectId, job.updatedAt]);
  const set = (patch: Partial<JobSettings>) => { editJob(job.id, j => ({ settings: { ...j.settings, ...patch }, ...staleAfterEdit(j) })); refreshEstimate(job.id); };
  const s = job.settings;
  const readOnly = isHistoricalJob(job);
  const standalone = isStandaloneJob(job);
  const bindProject = (id: string) => {
    const next = allProjects.find(p => p.id === id) ?? null;
    editJob(job.id, j => {
      const binding = bindJobToProject(j.settings, next, isStandaloneJob(j) ? 'standalone' : 'project');
      return { projectId: binding.projectId, workspaceKind: binding.workspaceKind, settings: { ...j.settings, ...binding.settings }, ...staleAfterEdit(j) };
    });
    refreshEstimate(job.id);
  };
  const outputs = [
    ...(!standalone ? [{ id: 'project' as const, label: 'Project files' }] : []),
    { id: 'job' as const, label: 'Job workspace' },
    { id: 'repo' as const, label: 'Repository' },
  ];
  const policy: SourcePolicy | 'none' = project ? (s.sourcePolicy ?? 'selected') : 'none';
  return (
    <HubSheet title="Job settings" subtitle={job.name} onClose={onClose} wide className="hub-job-settings">
      <div data-job-settings-sheet data-settings-focus={section ?? ''} ref={body}>
        <fieldset className="hub-readonly-scope hub-settings-fields" disabled={readOnly}>
          <h3 className="hub-settings-h" data-settings-section="runs">How it runs</h3>
          <SettingRow label="Project" help="Which project this crew works in. Standalone keeps the job's own files only."
            control={<div className="hub-chips" role="radiogroup" aria-label="Project" data-rail-project-binding={standalone ? '' : job.projectId}>
              {allProjects.map(p => <button key={p.id} type="button" role="radio" aria-checked={!standalone && job.projectId === p.id} className={`hub-chip ${!standalone && job.projectId === p.id ? 'on' : ''}`} onClick={() => bindProject(p.id)}>{p.name}</button>)}
              <button type="button" role="radio" aria-checked={standalone} className={`hub-chip ${standalone ? 'on' : ''}`} onClick={() => bindProject('')}>{STANDALONE_OPTION_LABEL}</button>
            </div>} />
          <SettingRow label="Output" help="Where writes go. Repository writes each wait for your approval, are backed up, typechecked, and rolled back if they fail."
            control={<span data-rail-output={s.output}><Segmented label="Output" tabs={outputs} value={s.output} onChange={output => set({ output })} /></span>} />
          {s.output === 'repo' && (
            <SettingRow label="Folder" help="The app's own source reloads the app when a write lands; folders you added do not."
              control={<Segmented label="Repository folder" tabs={(rootList ?? [{ id: 'self', label: 'LocAI (this app)' }]).map(r => ({ id: r.id, label: r.label }))} value={s.repoRoot ?? 'self'} onChange={repoRoot => set({ repoRoot })} />} />
          )}
          <SettingRow label="At once" help="How many roles may work at the same time."
            control={<Segmented label="Roles at once" tabs={PARALLEL.map(n => ({ id: String(n), label: n === 1 ? 'One at a time' : String(n) }))} value={String(Math.max(1, Math.min(5, s.maxParallel || 1)))} onChange={v => set({ maxParallel: Number(v) })} />} />
          <SettingRow label="Review" help={REVIEW_POLICY_HINT[reviewPolicyOf(s)]}
            control={<Segmented<ReviewPolicy> label="Review" tabs={(['final-output', 'every-task', 'off'] as const).map(p => ({ id: p, label: REVIEW_POLICY_LABEL[p] }))} value={reviewPolicyOf(s)} onChange={p => set(withReviewPolicy(p))} />} />

          <h3 className="hub-settings-h" data-settings-section="spending">Spending</h3>
          <SpendingPosture fullSend={s.fullSend} state={fullSendState(job)} ceilingUsd={s.jobCeilingUsd} legacyUnknownApproved={!!s.allowUnknownSpend}
            locked={!!job.consentAt && !job.planStale && !!job.approvedPlanFingerprint}
            posture={s.spendPosture} onPosture={spendPosture => patchJob(job.id, j => ({ settings: { ...j.settings, spendPosture } }))}
            onRevokeLegacy={() => updateJobUnknownSpend(job.id, false)}
            onArm={o => { const r = armFullSend(job.id, o); if (!r.ok) window.alert(r.reason); }} onDisarm={() => { disarmFullSend(job.id); }} />
          <ExecutionControl value={s.execution} surface="hub" hideUnknownCost onChange={execution => patchJob(job.id, j => ({ settings: { ...j.settings, execution } }))} />
          <SettingRow label="Job ceiling $" help={`${spendLine(job)}. The roles add up to ${fmtUsd(job.roles.reduce((n, r) => n + r.ceilingUsd, 0))}; a role ceiling stops only that seat. 0 = no job ceiling. Changing it keeps the approved plan.`}
            control={<span className="hub-settings-inline">
              <CeilingPicker value={s.jobCeilingUsd} onPick={usd => { updateJobSpendCeiling(job.id, usd); refreshEstimate(job.id); }} />
              {job.roles.some(r => r.ceilingUsd > 0) && <button type="button" className="hub-linkbtn" onClick={() => updateJobSpendCeiling(job.id, Number(job.roles.reduce((n, r) => n + r.ceilingUsd, 0).toFixed(2)))}>match the roles</button>}
            </span>} />

          <h3 className="hub-settings-h" data-settings-section="limits">Limits</h3>
          <p className="hub-fine">Every limit this job can reach, and what happens then. The ones that can stop it are yours to set.</p>
          <HubLimits job={job} locked={readOnly} omit={['jobCeilingUsd']} />

          <h3 className="hub-settings-h">Run memory</h3>
          <SettingRow label="Fold notes at end" help="At the end, fold this job's notes into one file in the project's memory and archive the run files."
            control={<Toggle label="Fold notes at end" checked={!!s.compactAtEnd} onChange={compactAtEnd => set({ compactAtEnd })} />} />
          <SettingRow label="Roles read" help={`Roles write to /memories/run/${job.id.slice(0, 10)}…${job.compactedTo ? ` (folded: ${job.compactedTo.split('/').pop()})` : ''}.`}
            control={<Segmented label="Roles read" tabs={[{ id: 'all', label: 'Run, project and core' }, { id: 'job', label: 'This job only' }]} value={s.readAll ? 'all' : 'job'} onChange={v => set({ readAll: v === 'all' })} />} />
          {mem.length > 0 && <div className="hub-rail-mem">{mem.map(f => <div key={f.path} className="hub-ell" title={f.path}>{f.path.startsWith('/memories/run/') ? '⟳ ' : '▤ '}{f.path.split('/').pop()} <span className="hub-fine">{f.chars.toLocaleString()} ch</span></div>)}</div>}

          <h3 className="hub-settings-h">Scope</h3>
          <SettingRow label={`Project sources${project ? '' : ' · Standalone'}`} help={<span data-source-policy-explanation>{project ? `${project.files.length} project file${project.files.length === 1 ? '' : 's'}; ${s.filesInScope ? `${s.filesInScope.length} in scope for this job` : "the project's ticks decide"}.` : standaloneSourcePolicyDescription(s.containedSource?.label)}</span>}
            control={project
              ? <span data-source-policy={policy}><Segmented<SourcePolicy> label="Project sources" value={policy as SourcePolicy}
                  tabs={[{ id: 'none', label: 'None' }, { id: 'selected', label: 'Project selection' }, { id: 'all-project-sources', label: 'All' }, { id: 'named-sources', label: 'Named' }]}
                  onChange={sourcePolicy => set({ sourcePolicy, ...(sourcePolicy === 'none' ? { filesInScope: [], namedSources: [] } : sourcePolicy === 'all-project-sources' ? { filesInScope: project.files.map(f => f.name), namedSources: [] } : {}) })} /></span>
              : <span className="hub-fine" data-source-policy="standalone">No Project</span>} />
          {project && project.files.length > 0 && (
            <div className="hub-chips">
              {project.files.map(f => {
                const on = s.filesInScope === undefined || s.filesInScope.includes(f.name);
                return (
                  <button key={f.name} type="button" className={`hub-chip ${on ? 'on' : ''}`} aria-pressed={on} title={`${f.bytes.toLocaleString()} chars`}
                    onClick={() => {
                      const filesInScope = on ? (s.filesInScope ?? project.files.map(x => x.name)).filter(n => n !== f.name) : [...(s.filesInScope ?? []), f.name];
                      set({ filesInScope, namedSources: filesInScope, sourcePolicy: filesInScope.length ? 'named-sources' : 'none' });
                    }}>{f.name}</button>
                );
              })}
            </div>
          )}
        </fieldset>
        {/* Outside the read-only fieldset, as before: resuming a stopped worker is not a settings edit. */}
        <h3 className="hub-settings-h" data-settings-section="crew">Crew and recovery</h3>
        <BuildCrewPanel job={job} engine={engine} catalogs={catalogs} connections={connections} />
        <RecoveryNote job={job} catalogs={catalogs} connections={connections} />
      </div>
    </HubSheet>
  );
}

/* v6.8.8.5 session 5 (X6, from Ty's GPT-6.2 Sol and Astra job): the job ceiling went from $1.50 to $8.00 in eight logged
   changes, one $0.50 arrow press each, because every change of the number applied at once. A limit is now picked in one
   press, and a typed amount applies once, when Enter is pressed or the field is left. */
const CEILING_PICKS = [2, 5, 8, 10, 20];
function CeilingPicker({ value, onPick }: { value: number; onPick: (usd: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const apply = () => { if (draft == null) return; const n = Math.max(0, Number(draft) || 0); setDraft(null); if (n !== value) onPick(n); };
  const tabs = [...new Set([...CEILING_PICKS, value])].filter(n => n > 0).sort((a, b) => a - b).map(n => ({ id: String(n), label: `$${n}` }));
  return <>
    <Segmented label="Job ceiling" tabs={tabs} value={String(value)} onChange={id => { setDraft(null); if (Number(id) !== value) onPick(Number(id)); }} />
    <Field width="sm" type="number" min={0} step={0.5} aria-label="Job ceiling in dollars" value={draft ?? String(value)}
      onChange={e => setDraft(e.target.value)} onBlur={apply} onKeyDown={e => { if (e.key === 'Enter') apply(); if (e.key === 'Escape') setDraft(null); }} />
  </>;
}
