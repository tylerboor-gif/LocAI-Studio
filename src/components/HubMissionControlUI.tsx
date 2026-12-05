// ── HubMissionControlUI.tsx (v6.6.2) — shared Mission Control surfaces ──────
// One sheet system and one inspector drawer for every modal-ish decision in
// the Hub: diagnostics export, follow-up creation, Lead regeneration, and the
// artifact Files / Verification / Lineage panels. Bounded to the viewport,
// internally scrollable, explicit Close, Escape to dismiss.

import { CI_NO_CHANGE } from '../utils/hubCiLane';
import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { observeWorkspaceLayout, workspaceViewport } from '../utils/popoverPlacement';
import { Overlay } from './Overlay';
import { useEscape, diagnosticsForChoice, vvLabel, shortToolLabel, type DiagnosticsChoice } from '../utils/hubUiHelpers';
import type { ChatProject } from '../utils/projectChat';
import { executionRoleForTask, getJobs, jobArtifactRecords, readJobOutputFile, type HubJob, type HubRole } from '../utils/hub';
import { fileBytes } from '../utils/executionFiles';
import { checkEvidence, taskEvidence } from '../utils/verificationEvidence';
import { artifactReviewReadiness, repairHelpersOf } from '../utils/hubLifecycle';
import { createFollowUpJob, planGraph, type GraphNode } from '../utils/hubMissionControl';
import { TASK_LIVE_CLASS, useJobActivity, useTaskLiveState } from '../utils/useHubActivity';
import { artifactPackage,executionArtifactPackage } from '../utils/artifactPackage';
import type { ExecutionFile } from '../utils/executionFiles';
import { projectInteractiveArtifacts, type InteractiveArtifactRecord } from '../utils/interactiveArtifact';

export function HubSheet({ title, subtitle, onClose, children, footer, wide, anchor, className }: {
  title: string; subtitle?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean;
  /** v6.6.4 §23 — 'topbar' drops a compact drawer under the topbar trigger
      instead of taking the viewport with a centred modal. */
  anchor?: 'topbar'; className?: string;
}) {
  useEscape(onClose);
  const box = useRef<HTMLDivElement>(null);
  const [bounds,setBounds] = useState<CSSProperties>({});
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const place = () => { const shell=document.querySelector('.app-shell'); const view=workspaceViewport(shell); setBounds({right:Math.max(0,window.innerWidth-view.width)}); };
    place(); const stop=observeWorkspaceLayout(null,place); box.current?.focus();
    return () => { stop(); if(opener?.isConnected)opener.focus({preventScroll:true}); };
  }, []);
  return (
    <Overlay>
    <div className={`hub-sheet-backdrop ${anchor === 'topbar' ? 'anchored' : ''}`} style={bounds} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} tabIndex={-1} className={`hub-sheet ${wide ? 'wide' : ''} ${anchor === 'topbar' ? 'drawer' : ''} ${className ?? ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="hub-sheet-head">
          <div><strong>{title}</strong>{subtitle && <div className="hub-fine">{subtitle}</div>}</div>
          <button className="btn btn-ghost hub-sheet-x" onClick={onClose} aria-label="Close">✕</button>
        </header>
        <div className="hub-sheet-body">{children}</div>
        {footer && <footer className="hub-sheet-foot">{footer}</footer>}
      </div>
    </div>
    </Overlay>
  );
}

// ── Diagnostics ──────────────────────────────────────────────────────────────

function download(name: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function DiagnosticsSheet({ job, onClose }: { job: HubJob; onClose: () => void }) {
  const choose = (choice: DiagnosticsChoice) => {
    const text = diagnosticsForChoice(job.id, choice);
    if (text) {
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      download(`locai-hub-diagnostics-${choice}-${job.name.replace(/[^\w.-]+/g, '_').slice(0, 40)}-${stamp}.json`, text);
    }
    onClose();
  };
  return (
    <HubSheet title="Export diagnostics" subtitle={job.name} onClose={() => choose('dismiss')}
      footer={<button className="btn btn-ghost" onClick={() => choose('dismiss')}>Dismiss</button>}>
      <button className="hub-choice primary" onClick={() => choose('safe')} autoFocus>
        <strong>Export safe diagnostics</strong>
        <span>Recommended for sharing. Names, IDs, states, task graph, transitions, check results, spend, file names and findings. No prompts, worker reports or file contents.</span>
      </button>
      <button className="hub-choice" onClick={() => choose('full')}>
        <strong>Export full diagnostics</strong>
        <span>Adds prompts, worker reports and file contents. API keys and credentials are never included.</span>
      </button>
    </HubSheet>
  );
}

// ── Follow-ups ───────────────────────────────────────────────────────────────

export function FollowUpSheet({ job, kind, artifact, onClose, onCreated }: {
  job: HubJob; kind: 'chain' | 'revision'; artifact?: InteractiveArtifactRecord;
  onClose: () => void; onCreated: (jobId: string) => void;
}) {
  const [objective, setObjective] = useState('');
  const [error, setError] = useState('');
  const create = () => {
    const next = createFollowUpJob(job.id, { kind, objective, artifactId: artifact?.id });
    if (!next) { setError(objective.trim() ? 'This job cannot be followed up right now.' : 'Describe what the new job should do.'); return; }
    onCreated(next.id);
  };
  const files = artifact?.files ?? [...new Set(jobArtifactRecords(job).flatMap(r => r.files))];
  return (
    <HubSheet
      title={kind === 'revision' ? `Create revision of ${artifact?.title ?? 'artifact'}` : 'Chain a job'}
      subtitle={kind === 'revision'
        ? `r${artifact?.revision} stays accepted and unchanged. The new job produces r${(artifact?.revision ?? 0) + 1}.`
        : `"${job.name}" stays unchanged. Its review and results become context for the new job.`}
      onClose={onClose}
      footer={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={create}>Create job</button>
      </>}>
      <label className="hub-field hub-brief"><span>{kind === 'revision' ? 'What should change?' : 'What should the next job do?'}</span>
        <textarea rows={5} autoFocus value={objective} onChange={e => { setObjective(e.target.value); setError(''); }}
          placeholder={kind === 'revision' ? 'e.g. Add a 13/8 meter and a tap-tempo button.' : 'e.g. Write a README for the visualizer.'} />
      </label>
      {files.length > 0 && <div className="hub-fine">Sources named for the crew: {files.join(', ')}</div>}
      <div className="hub-fine">Same crew and settings as “{job.name}”. Nothing runs until you plan and approve it.</div>
      {error && <div className="hub-sheet-error" role="alert">{error}</div>}
    </HubSheet>
  );
}

export function RegenerateSheet({ estimate, onConfirm, onClose }: { estimate: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <HubSheet title="Regenerate the plan with the Lead?" subtitle={`One paid Lead turn · ${estimate}`} onClose={onClose}
      footer={<>
        <button className="btn btn-ghost" onClick={onClose} autoFocus>Keep my plan</button>
        <button className="btn btn-danger" onClick={() => { onConfirm(); onClose(); }}>Regenerate with Lead</button>
      </>}>
      <p>The Lead writes a new plan from the goal, crew and settings. <strong>It may rewrite or replace every task, including your edits.</strong></p>
      <p className="hub-fine">To keep exactly what you edited, close this and use <strong>Save Plan</strong> — it costs nothing.</p>
    </HubSheet>
  );
}

// ── Artifact inspector drawer ────────────────────────────────────────────────

export type InspectorTab = 'files' | 'verification' | 'lineage';

export function ArtifactInspector({ job, project, artifactId, tab, onTab, onClose, onOpenJob, executionFiles=[] }: {
  job: HubJob; project?: ChatProject; artifactId: string; tab: InspectorTab; executionFiles?:ExecutionFile[];
  onTab: (t: InspectorTab) => void; onClose: () => void; onOpenJob?: (jobId: string) => void;
}) {
  useEscape(onClose);
  const inspectorRef = useRef<HTMLElement>(null);
  useEffect(()=>{const opener=document.activeElement as HTMLElement|null;inspectorRef.current?.focus();return()=>{if(opener?.isConnected)opener.focus({preventScroll:true});};},[]);
  const all = project?projectInteractiveArtifacts(project):jobArtifactRecords(job);
  const r = all.find(x => x.id === artifactId);
  if(artifactId==='execution-revisions') {
    const refs=[...new Map([...executionFiles.filter(f=>f.artifactId).map(f=>({id:f.artifactId!,revision:f.artifactRevision??1,title:f.name})),...(job.artifacts??[]).filter(a=>a.executionRevision).map(a=>({id:a.executionRevision!.artifactId,revision:a.executionRevision!.revision,title:a.title}))].map(ref=>[`${ref.id}:${ref.revision}`,ref])).values()];
    return <aside ref={inspectorRef} tabIndex={-1} className="hub-drawer" role="dialog" aria-label="Artifact inspector"><header className="hub-sheet-head"><strong>Artifact revision lineage</strong><button className="hub-inspector-close" aria-label="Close inspector" title="Close inspector (Esc)" onClick={onClose}>×</button></header><div className="hub-sheet-body">{refs.map(ref=><div key={`${ref.id}:${ref.revision}`}><p>{ref.title} · immutable {ref.id}</p><button className="btn btn-ghost" data-download-revision={ref.revision} onClick={()=>void downloadRevisionPackage(()=>executionArtifactPackage(ref.id,ref.revision),ref.title,ref.revision)}>Download revision r{ref.revision}</button></div>)}{!refs.length&&<p>No pinned execution revisions.</p>}</div></aside>;
  }
  return (
    <aside ref={inspectorRef} tabIndex={-1} className="hub-drawer" role="dialog" aria-label="Artifact inspector">
      <header className="hub-sheet-head">
        <div><div className="hub-kicker">Artifact inspector</div><strong>{r ? `${r.title} · r${r.revision}` : 'Artifact unavailable'}</strong></div>
        <button className="hub-inspector-close" onClick={onClose} aria-label="Close inspector" title="Close inspector (Esc)">✕</button>
      </header>
      <nav className="hub-tabs small" role="tablist">
        {(['files', 'verification', 'lineage'] as const).map(t => (
          <button key={t} role="tab" aria-selected={tab === t} className={`hub-tab ${tab === t ? 'active' : ''}`} onClick={() => onTab(t)}>
            {t === 'files' ? 'Files' : t === 'verification' ? 'Verification' : 'Lineage'}
          </button>
        ))}
      </nav>
      <div className="hub-sheet-body">
        {!r ? <p className="hub-fine" data-inspector-empty>{project ? 'This artifact is no longer in the Project.' : 'This artifact is not in this job’s retained records. Nothing was reconstructed.'}</p>
          : tab === 'files' && project ? <ArtifactFilesPanel job={job} project={project} record={r} />
          : tab === 'files' ? <JobArtifactFilesPanel job={job} record={r} />
          : tab === 'verification' ? <ArtifactVerificationPanel job={job} record={r} />
          : <ArtifactLineagePanel job={job} record={r} all={all} onOpenJob={onOpenJob} />}
      </div>
    </aside>
  );
}

/** v6.8.3.1 HU-15 — Files for a STANDALONE job artifact: the retained job workspace, read through the same authorized
 *  resolver the Outputs list uses. Never a fictitious Project; unreadable files say so with the resolver's reason. */
export function JobArtifactFilesPanel({ job, record }: { job: HubJob; record: InteractiveArtifactRecord }) {
  const producer = job.tasks.find(t => t.id === record.taskId);
  const changed = new Set(job.tasks.flatMap(t => t.producedFiles ?? []));
  const [rows, setRows] = useState<Array<{ name: string; bytes: number | null; reason?: string }> | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all(record.files.map(async name => {
      try {
        const r = await readJobOutputFile(job, name);
        if (!r.ok) return { name, bytes: null, reason: r.error ?? 'unreadable' };
        return { name, bytes: r.file ? fileBytes(r.file).length : new TextEncoder().encode(r.content ?? '').length };
      } catch (e) { return { name, bytes: null, reason: e instanceof Error ? e.message : String(e) }; }
    })).then(x => { if (live) setRows(x); });
    return () => { live = false; };
  }, [job.id, job.updatedAt, record.id, record.revision]);
  return (
    <div className="hub-inspect" data-inspector-files="job">
      <dl className="hub-kv">
        <dt>Revision</dt><dd>r{record.revision}</dd>
        <dt>Entry point</dt><dd>{record.entry}</dd>
        <dt>Source</dt><dd>Job workspace (standalone job)</dd>
        <dt>Producing task</dt><dd>{producer ? `${producer.title} (${job.roles.find(x => x.id === producer.roleId)?.name ?? 'role'})` : '—'}</dd>
        <dt>Built by</dt><dd>{record.model ?? '—'}</dd>
      </dl>
      <div className="hub-kicker">Manifest</div>
      {!rows ? <p className="hub-fine" role="status">Reading retained files…</p> : (
        <table className="hub-table">
          <thead><tr><th>File</th><th>Size</th><th>This job</th></tr></thead>
          <tbody>{rows.map(f => (
            <tr key={f.name} data-file-state={f.bytes == null ? 'unreadable' : 'present'}>
              <td>{f.name}{f.name === record.entry ? ' · entry' : ''}</td>
              <td>{f.bytes == null ? `unreadable — ${f.reason}` : `${f.bytes} B`}</td>
              <td>{changed.has(f.name) ? 'written' : 'from source'}</td>
            </tr>))}</tbody>
        </table>
      )}
    </div>
  );
}

export function ArtifactFilesPanel({ job, project, record }: { job: HubJob; project: ChatProject; record: InteractiveArtifactRecord }) {
  const producer = job.tasks.find(t => t.id === record.taskId);
  const changed = new Set(job.tasks.flatMap(t => t.producedFiles ?? []));
  return (
    <div className="hub-inspect">
      <dl className="hub-kv">
        <dt>Revision</dt><dd>r{record.revision}</dd>
        <dt>Entry point</dt><dd>{record.entry}</dd>
        <dt>Producing task</dt><dd>{producer ? `${producer.title} (${job.roles.find(x => x.id === producer.roleId)?.name ?? 'role'})` : '—'}</dd>
        <dt>Built by</dt><dd>{record.model ?? '—'}</dd>
      </dl>
      <div className="hub-kicker">Manifest</div>
      <table className="hub-table">
        <thead><tr><th>File</th><th>Size</th><th>This job</th></tr></thead>
        <tbody>
          {record.files.map(name => {
            const f = project.files.find(x => x.name === name);
            return (
              <tr key={name}>
                <td>{name}{name === record.entry ? ' · entry' : ''}</td>
                <td>{f ? `${f.bytes ?? f.text?.length ?? 0} B` : 'missing'}</td>
                <td>{changed.has(name) ? 'written' : 'from source'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ArtifactVerificationPanel({ job, record }: { job: HubJob; record: InteractiveArtifactRecord }) {
  const readiness = artifactReviewReadiness(job, record);
  const producer = readiness.producer;
  const checks = producer?.checkResults ?? [];
  const repairs = producer ? repairHelpersOf(job, producer.id) : [];
  return (
    <div className="hub-inspect">
      <div className="hub-kicker">LocAI deterministic checks · {record.verification}</div>
      {/* v6.8.3.1 C-02 — evidence categories derived from the stored records (never rewritten); completion is not a pass. */}
      {producer && (() => { const t = taskEvidence(producer); return <p className="hub-fine" data-task-evidence={t.category}><strong>{t.category}</strong> · {t.reason}</p>; })()}
      {checks.length
        ? checks.map((c, i) => { const e = checkEvidence(c); return <div key={i} className={`hub-check ${e.category === 'PASS' ? 'ok' : e.category === 'FAIL' || e.category === 'INVALID' ? 'bad' : 'unknown'}`} data-check-evidence={e.category} title={e.reason}><span className="hub-evidence-badge">{e.category}</span> {c.detail}</div>; })
        : <p className="hub-fine">No check results recorded yet.</p>}
      <div className="hub-kicker">Model V&amp;V</div>
      {readiness.verifiers.length ? readiness.verifiers.map(v => {
        const role = job.roles.find(x => x.id === v.roleId);
        return (
          <div key={v.id} className="hub-vv">
            <strong>{v.title}</strong> · {role ? `${role.name} · ${role.model}` : 'role'} · {vvLabel(v)}
            {v.result && <pre className="hub-pre">{v.result.slice(-2400)}</pre>}
          </div>
        );
      }) : <p className="hub-fine">No V&amp;V task in this plan.</p>}
      <div className="hub-kicker">Repair history</div>
      {repairs.length ? repairs.map(h => (
        <div key={h.id} className="hub-fine">{h.title} · generation {h.repairGeneration ?? 1} · {h.status}{h.verification ? ` · checks ${h.verification}` : ''}</div>
      )) : <p className="hub-fine">No repairs.</p>}
      <div className="hub-kicker">Owner decision</div>
      <p className="hub-fine">{record.acceptance === 'accepted'
        ? `Accepted${record.acceptedAt ? ` ${new Date(record.acceptedAt).toLocaleString()}` : ''}${record.acceptedDespiteWarning ? ' despite warnings' : ''}.`
        : record.acceptance === 'rejected' ? 'Revision requested.' : readiness.ready ? 'Ready for your review.' : readiness.reasons.join(' ')}</p>
    </div>
  );
}

export function ArtifactLineagePanel({ job, record, all, onOpenJob }: { job: HubJob; record: InteractiveArtifactRecord; all: InteractiveArtifactRecord[]; onOpenJob?: (jobId: string) => void }) {
  const jobs = getJobs();
  const chain: InteractiveArtifactRecord[] = [];
  let cursor: InteractiveArtifactRecord | undefined = record;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor.id)) { seen.add(cursor.id); chain.unshift(cursor); cursor = cursor.derivedFrom ? all.find(a => a.id === cursor!.derivedFrom) : undefined; }
  const derived = all.filter(a => a.derivedFrom === record.id);
  const followUps = jobs.filter(j => j.afterJobId === job.id);
  const origin = job.afterJobId ? jobs.find(j => j.id === job.afterJobId) : undefined;
  const events = (job.events ?? []).filter(e => e.artifactId === record.id);
  const jobLink = (id: string | undefined, label: string) => id && onOpenJob ? <button className="btn btn-ghost hub-link" onClick={() => onOpenJob(id)}>{label}</button> : <span>{label}</span>;
  return (
    <div className="hub-inspect">
      <dl className="hub-kv">
        <dt>Artifact ID</dt><dd><code>{record.id}</code></dd>
        <dt>Producing task</dt><dd>{job.tasks.find(t => t.id === record.taskId)?.title ?? record.taskId ?? '—'}</dd>
        <dt>Originating job</dt><dd>{job.name}</dd>
        {origin && <><dt>Follows</dt><dd>{jobLink(origin.id, `${origin.name}${job.followUpKind ? ` (${job.followUpKind})` : ''}`)}</dd></>}
      </dl>
      <div className="hub-kicker">Revisions</div>
      <ol className="hub-lineage">
        {chain.map(a => {
          const j = jobs.find(x => x.id === a.jobId);
          return <li key={a.id} className={a.id === record.id ? 'now' : ''}>r{a.revision} · {a.acceptance} · {a.verification} · {jobLink(a.jobId, j?.name ?? a.jobId ?? 'job')} <button className="btn btn-ghost" data-download-revision={a.revision} onClick={()=>void downloadRevisionPackage(()=>artifactPackage(a),a.title,a.revision)}>Download revision r{a.revision}</button></li>;
        })}
        {derived.map(a => <li key={a.id} className="next">r{a.revision} (derived) · {jobLink(a.jobId, jobs.find(x => x.id === a.jobId)?.name ?? 'job')}</li>)}
      </ol>
      {events.length > 0 && <>
        <div className="hub-kicker">Transitions</div>
        {events.map((e, i) => <div key={i} className="hub-fine">{new Date(e.at).toLocaleTimeString()} · {e.type}{e.revision ? ` r${e.revision}` : ''}{e.reason ? ` · ${e.reason}` : ''}</div>)}
      </>}
      <div className="hub-kicker">Follow-up jobs</div>
      {followUps.length ? followUps.map(f => <div key={f.id}>{jobLink(f.id, `${f.name} · ${f.followUpKind ?? 'chain'} · ${f.status}`)}</div>) : <p className="hub-fine">None yet.</p>}
    </div>
  );
}

// ── Plan flow (DAG) ──────────────────────────────────────────────────────────

const ROLE_MARK: Record<GraphNode['role'], string> = { producer: '◆ artifact producer', verifier: '☑ V&V', repair: '↻ repair', task: '' };

/* v6.6.6.4 Gate A — a node subscribes to ITS OWN attempt, so a parallel run
   lifts exactly the tasks that are live and nothing else. */
function FlowNode({ jobId, task, className, children, ...rest }: { jobId: string; task: HubJob['tasks'][number]; className: string; children: ReactNode; style?: CSSProperties; onClick: () => void; title: string }) {
  const live = useTaskLiveState(jobId, task);
  return (
    <button type="button" className={`${className} ${TASK_LIVE_CLASS[live]}`} data-task-live={live} aria-current={live === 'live' ? 'step' : undefined} {...rest}>
      {children}
      {live === 'live' && <span className="hub-flow-live" aria-hidden />}
    </button>
  );
}

export function PlanFlow({ job, onOpenTask, tint }: { job: HubJob; onOpenTask: (id: string) => void; tint: (role?: HubRole) => string }) {
  const graph = planGraph(job);
  const activity = useJobActivity(job.id);
  if (!job.tasks.length) return null;
  let n = 0;
  return (
    <section id="hub-plan-flow" className={`hub-flow ${activity.live.length ? 'has-live' : ''}`} aria-label="Plan flow" tabIndex={-1} data-live-tasks={activity.live.length}>
      <div className="hub-flow-head">
        <span className="hub-kicker">Plan flow</span>
        <span className="hub-fine">{graph.linear ? 'Runs in order, left to right.' : 'Stacked tasks are parallel-ready; arrows join where work converges.'}</span>
      </div>
      {graph.problems.length > 0 && (
        <div className="hub-flow-problems" role="alert">
          {graph.problems.map((p, i) => <div key={i}>⚠ {p.message}</div>)}
        </div>
      )}
      <ol className="hub-flow-track">
        {graph.levels.map((level, li) => (
          <li key={li} className={`hub-flow-level ${level.filter(x => x.role !== 'repair').length > 1 ? 'fork' : ''}`}>
            {level.map(node => {
              const t = node.task;
              const role = job.roles.find(r => r.id === executionRoleForTask(job,t));
              const bad = graph.problems.some(p => p.taskIds.includes(t.id));
              const idx = node.role === 'repair' ? '' : `${++n}.`;
              return (
                <FlowNode key={t.id} jobId={job.id} task={t} className={`hub-flow-node s-${t.status} r-${node.role} ${bad ? 'bad' : ''}`}
                  style={{ ['--tint' as string]: tint(role) }} onClick={() => onOpenTask(t.id)}
                  title={`${t.title}${t.dependsOn.length ? `\nWaits for: ${t.dependsOn.map(d => job.tasks.find(x => x.id === d)?.title ?? '?').join(', ')}` : '\nNo dependencies'}${node.parallel ? '\nParallel-ready' : ''}`}>
                  <span className="hub-flow-idx">{idx}</span>
                  <span className="hub-flow-title">{t.title}</span>
                  <span className="hub-flow-meta">{role?.name ?? '—'} · {flowState(t)}</span>
                  {ROLE_MARK[node.role] && <span className={`hub-flow-mark m-${node.role}`}>{ROLE_MARK[node.role]}</span>}
                </FlowNode>
              );
            })}
          </li>
        ))}
      </ol>
    </section>
  );
}

function flowState(t: { status: string; verification?: string; checkResults?: ReadonlyArray<{ target?: string }> }): string {
  if (t.status === 'done') return t.verification === 'passed' ? 'verified' : 'settled';
  if (t.status === 'review') return t.checkResults?.some(c => c.target === CI_NO_CHANGE) ? 'no change made' : t.verification === 'failed' ? 'checks failed' : 'review';
  return t.status === 'todo' ? 'to do' : t.status;
}

// ── Capability chips (Interact shorthand) ────────────────────────────────────

export interface CapabilityRow { spec: { id: string; label: string; blurb?: string }; hubEnabled: boolean; reason?: string }

export function CapabilityChips({ rows, enabled, onToggle, disabledReason }: { rows: CapabilityRow[]; enabled: (id: string) => boolean; onToggle: (id: string) => void; disabledReason?: (id: string) => string | undefined }) {
  if (!rows.length) return <span className="hub-fine">No hosted tools recorded for this model.</span>;
  return (
    <div className="hub-caps" role="group" aria-label="Capabilities">
      {rows.map(row => {
        const short = shortToolLabel(row.spec.label);
        if (!row.hubEnabled) {
          return <span key={row.spec.id} className="hub-cap locked" title={`${row.spec.label}: ${row.reason ?? 'unavailable in unattended Hub runs'}`}>🔒 {short}</span>;
        }
        const on = enabled(row.spec.id);
        return (
          <button key={row.spec.id} type="button" disabled={!!disabledReason?.(row.spec.id)} aria-pressed={on} className={`hub-chip hub-cap ${on ? 'on' : ''}`} onClick={() => onToggle(row.spec.id)}
            title={disabledReason?.(row.spec.id) ?? `${row.spec.label} — ${on ? 'enabled for this role' : 'supported, currently off'}${row.spec.blurb ? `\n${row.spec.blurb}` : ''}`}>{short}</button>
        );
      })}
    </div>
  );
}

/** Exact pinned identity; never substitutes current workspace bytes. */
export async function downloadRevisionPackage(load:()=>Promise<Blob>,title:string,revision:number):Promise<void> {
  try {const blob=await load();const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`${title.replace(/[^a-zA-Z0-9._-]/g,'-')}-r${revision}.zip`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(error){window.alert(String(error));}
}
