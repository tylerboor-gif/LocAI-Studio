import {IssueJobPublishing} from './IssueJobPublishing';
import { HubPackList } from './HubPackList';
import { repairLimitOf } from '../utils/hubRepairLimit';
// ── HubCodeJobUI.tsx (v6.6.3) — contained code job surfaces ──────────────────
// · RoundtableSourcePicker — choose a Roundtable session and exact files (e.g. BUILD_PLAN.md) as job sources
// · CodeWorkspacePanel     — source, staging, offline dependencies, verification profile, target version
// · CodeChangeCard         — the owner-review card for the job's code-change candidate
import { useCallback, useEffect, useState } from 'react';
import { getJobs, patchJob, repoStatus, acceptArtifact, rejectArtifact, requestArtifactRevision, canContinueJob, runJob, isHistoricalJob, type HubJob, type HubEngineDeps } from '../utils/hub';
import { artifactReviewReadiness, artifactStageLabel, reviewPolicyOf } from '../utils/hubLifecycle';
import { healDependencyReadiness, type DependencyReadiness, healApproveProfile, healDiff, healDownloadUrl, healPrepare, healStageRoot, healStageZip, healStatus, type DiffChange, type HealStatus } from '../utils/healClient';
import { loadProjects } from '../utils/projectChat';
import { getTickets } from '../utils/tickets';
import { fmtUsd } from '../utils/hubCost';
import { HubSheet } from './HubMissionControlUI';
import { captureRoundtableFiles, shortHash, type SourceCapture } from '../utils/sourceCapture';
import { acquireDependency, approveDependency, describeDependencyRequest, requestDependency, type DependencyRequest } from '../utils/dependencyAccess';

export interface PickedSourceFile { name: string; text: string; provenance: SourceCapture }

export function RoundtableSourcePicker({ value, onChange }: { value: PickedSourceFile[]; onChange: (files: PickedSourceFile[]) => void }) {
  const [sessions, setSessions] = useState<Array<{ id: string; name: string; files: Array<{ id: string; name: string; text: string }> }>>([]);
  const [sessionId, setSessionId] = useState('');
  useEffect(() => { void loadProjects('compare').then(list => setSessions(list.map(p => ({ id: p.id, name: p.name, files: p.files.map(f => ({ id: f.id, name: f.name, text: f.text ?? '' })) })).reverse())).catch(() => undefined); }, []);
  const session = sessions.find(s => s.id === sessionId);
  const toggle = async (f: { id: string; name: string; text: string }) => {
    if (!session) return;
    const has = value.some(v => v.provenance.fileId === f.id && v.provenance.roundtableId === session.id);
    if (has) { onChange(value.filter(v => !(v.provenance.fileId === f.id && v.provenance.roundtableId === session.id))); return; }
    const [captured] = await captureRoundtableFiles(session.id, [f]);
    onChange([...value, captured]);
  };
  return (
    <div className="hub-field">
      <span>Roundtable source <span className="hub-fine">(optional — e.g. a design sprint&rsquo;s BUILD_PLAN.md; exact bytes are copied into the job, the Roundtable is not changed)</span></span>
      <select value={sessionId} onChange={e => setSessionId(e.target.value)}>
        <option value="">None</option>
        {sessions.map(s => <option key={s.id} value={s.id}>{s.name} · {s.files.length} files</option>)}
      </select>
      {/* v6.6.5.1 §9 — the same chip language as Project Files. A saved
          Roundtable file is a finite document, so it gets the same control.
          Provenance stays Roundtable: each chip toggles an exact captured file
          id within an exact session, and the bytes and hash are copied, never
          re-derived. No second Roundtable database. */}
      {session && (
        <div className="src-chips" data-inventory="roundtable-files">
          {session.files.map(f => {
            const on = value.some(v => v.provenance.fileId === f.id && v.provenance.roundtableId === session.id);
            return (
              <button key={f.id} type="button" className={`src-chip ${on ? 'on' : ''}`}
                data-file-id={f.id} data-roundtable-id={session.id} aria-pressed={on}
                title={on ? 'In scope — exact bytes copied into the job' : 'Add this saved file to the job'}
                onClick={() => void toggle(f)}>
                {on && <span className="src-chip-mark" aria-hidden>✓</span>}
                <span className="src-chip-name">{f.name}</span>
              </button>
            );
          })}
          {!session.files.length && <span className="hub-fine">This Roundtable has no files.</span>}
        </div>
      )}
      {value.length > 0 && <span className="hub-fine">Selected: {value.map(v => `${v.name} (sha256 ${shortHash(v.provenance.sha256)}, ${v.provenance.bytes} B)`).join(', ')}</span>}
    </div>
  );
}

/* Planning spend is not execution: staging and the profile stay editable
   until a worker has actually started. */
const workersStarted = (job: HubJob) => job.tasks.some(t => !!t.startedAt);

const toBase64 = (buf: ArrayBuffer) => {
  let s = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

export function CodeWorkspacePanel({ job, readOnly }: { job: HubJob; readOnly: boolean }) {
  const code = job.codeJob;
  const [roots, setRoots] = useState<Array<{ id: string; label: string; writable?: boolean }>>([]);
  const [status, setStatus] = useState<HealStatus | null>(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [required, setRequired] = useState<string[]>([]);
  const [advisory, setAdvisory] = useState<string[]>([]);
  const [dependencyRequest, setDependencyRequest] = useState<DependencyRequest | null>(null);
  const [dependencyReadiness,setDependencyReadiness]=useState<DependencyReadiness|null>(null);
  const refresh = useCallback(async () => {
    const st = await healStatus(job.id);
    setStatus(st);
    const live = getJobs().find(j => j.id === job.id);
    if (st.staged && st.source && live && !isHistoricalJob(live)) {
      patchJob(job.id, j => ({ codeJob: { ...j.codeJob!, staged: { at: st.source!.stagedAt, baseFingerprint: st.source!.baseFingerprint, files: st.source!.files, label: st.source!.label ?? st.source!.name, packageVersion: st.source!.packageVersion }, dependencies: st.dependencies ? { status: st.dependencies.status, detail: st.dependencies.detail } : undefined, ...(st.profile ? { profile: st.profile } : {}) } }));
      const proposal = st.profile ?? st.scripts?.proposal;
      if (proposal) { setRequired(proposal.required); setAdvisory(proposal.advisory); }
    }
  }, [job.id]);
  useEffect(() => { void repoStatus().then(r => { if (r.ok) setRoots((r.roots ?? []).map(x => ({ id: x.id, label: x.label, writable: x.writable }))); }); void refresh(); }, [refresh]);
  /* Gate C — say "unavailable" BEFORE a workflow starts, not halfway through. */
  const bridgeDown = status !== null && status.ok === false;
  const unavailable = bridgeDown ? (
    <div className="hub-recovery" role="status">
      <strong>Contained code jobs are unavailable here</strong>
      <span className="hub-fine">The local launcher bridge is not reachable ({status?.error ?? 'no response'}). It runs with <code>npm run dev</code>; the Windows launcher does not provide it yet.</span>
    </div>
  ) : null;
  if (!code) {
    if (readOnly || workersStarted(job)) return null;
    if (bridgeDown) return unavailable;
    return (
      /* v6.8 §4.9 — a compact contextual action, not a full-width section. The explanation lives in its tooltip/label. */
      <div className="hub-code-offer">
        <button type="button" className="btn btn-ghost btn-sm hub-code-offer-btn" data-make-code-job
          title="Stage a FIXED COPY of a repository; workers change only the copy and LocAI verifies it with scripts you approve. The original is never modified."
          aria-label="Make contained code job — stage a fixed copy of a repository; the original is never modified"
          onClick={() => patchJob(job.id, j => ({ codeJob: { mode: 'fix', source: { kind: 'root', rootId: 'self' } }, settings: { ...j.settings, output: 'job', maxRepairs: repairLimitOf(j.settings) } }))}>
          <span aria-hidden>⌥</span> Make contained code job
        </button>
      </div>
    );
  }
  const locked = readOnly || workersStarted(job);
  const act = async (label: string, fn: () => Promise<string>) => { setBusy(label); setMessage(''); if(label!=='dependency readiness')setDependencyReadiness(null); try { setMessage(await fn()); } finally { setBusy(''); await refresh(); } };
  const scripts = status?.scripts?.scripts ?? [];
  const retainedScripts = scripts.filter(sc => /^test:v\d/i.test(sc.name));
  const primaryScripts = scripts.filter(sc => !/^test:v\d/i.test(sc.name));
  const scriptRow = (sc: (typeof scripts)[number]) => (
    <tr key={sc.name} className={sc.status !== 'available' ? 'unavailable' : ''}>
      <td>{sc.name}</td>
      <td title={sc.command}><code>{sc.command.slice(0, 60)}</code>{sc.status !== 'available' && <div className="hub-fine">Unavailable: {sc.reason}</div>}</td>
      <td><input type="checkbox" disabled={locked || sc.status !== 'available'} checked={required.includes(sc.name)} onChange={e => { setRequired(r => e.target.checked ? [...r, sc.name] : r.filter(x => x !== sc.name)); setAdvisory(a => a.filter(x => x !== sc.name)); }} /></td>
      <td><input type="checkbox" disabled={locked || sc.status !== 'available'} checked={advisory.includes(sc.name)} onChange={e => { setAdvisory(a => e.target.checked ? [...a, sc.name] : a.filter(x => x !== sc.name)); setRequired(r => r.filter(x => x !== sc.name)); }} /></td>
    </tr>
  );
  return (
    <div className="hub-code-panel">
      {unavailable}
      <div className="hub-code-row">
        <strong>Code workspace</strong>
        <span className="hub-fine">{code.mode === 'audit' ? 'Read-only audit of a fixed copy.' : 'Self-heal in a fixed copy.'} Registered roots are read-only sources here; nothing is written back. Offline Mode: LocAI&rsquo;s contained Node/toolchain guard, not an OS sandbox.</span>
      </div>
      <div className="hub-code-row">
        <label className="hub-field"><span>Source</span>
          <select data-repo-source-selector disabled={locked} value={code.source?.kind === 'root' ? code.source.rootId : ''} onChange={e => patchJob(job.id, j => ({ codeJob: { ...j.codeJob!, source: { kind: 'root', rootId: e.target.value } } }))}>
            {roots.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
            {code.source?.kind === 'zip' && <option value="">ZIP · {code.source.name}</option>}
          </select>
        </label>
        <button className="btn btn-primary" disabled={locked || !!busy || bridgeDown || code.source?.kind !== 'root'} onClick={() => void act('stage', async () => {
          const r = await healStageRoot(job.id, code.source?.kind === 'root' ? code.source.rootId : 'self', !!status?.staged && window.confirm('Restage from the source? Changes in the current copy are discarded.'));
          return r.ok ? `Staged ${String(r.files)} files as a fixed copy.` : `Not staged: ${String(r.error)}`;
        })}>{status?.staged ? 'Restage copy' : 'Stage copy'}</button>
        <label className={`btn btn-ghost ${locked ? 'disabled' : ''}`} title="Upload a source ZIP (traversal, links and oversize entries are refused)">
          Upload ZIP…
          <input type="file" accept=".zip,application/zip" hidden disabled={locked} onChange={e => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (!f) return;
            void act('zip', async () => {
              const r = await healStageZip(job.id, { name: f.name, base64: toBase64(await f.arrayBuffer()) }, !!status?.staged);
              if (r.ok) patchJob(job.id, j => ({ codeJob: { ...j.codeJob!, source: { kind: 'zip', name: f.name } } }));
              return r.ok ? `Staged ${String(r.files)} files from ${f.name}.` : `ZIP refused: ${String(r.error)}`;
            });
          }} />
        </label>
      </div>
      {status?.staged && (
        <>
          <div className="hub-fine">Base snapshot {status.source?.baseFingerprint.slice(0, 12)} · {status.source?.files} files · staged {new Date(status.source?.stagedAt ?? 0).toLocaleString()} · current change: {status.diff?.files ?? 0} file(s) +{status.diff?.adds ?? 0} −{status.diff?.dels ?? 0}</div>
          {code.mode === 'fix' && (
            <>
              <section className="hub-recovery" data-dependency-readiness><strong>Dependency readiness: {dependencyReadiness?.state??'Not checked'}</strong><p className="hub-fine">{dependencyReadiness?.detail??'Check the fixed contained source and offline npm cache before a Self-Build run. This is a read-only check; Self-Build remains behind Owner Smoke A.'}</p><button className="btn btn-ghost" disabled={!!busy||bridgeDown} onClick={()=>void act('dependency readiness',async()=>{const result=await healDependencyReadiness(job.id);setDependencyReadiness(result);return result.detail;})}>Check dependency readiness</button>{dependencyReadiness&&<small className="hub-fine">Checked {new Date(dependencyReadiness.at).toLocaleString()} · no network authority granted</small>}</section>
              <div className="hub-code-row">
                <span className={`hub-dep s-${status.dependencies?.status}`}>Dependencies: {status.dependencies?.status}</span>
                <span className="hub-fine">{status.dependencies?.detail}</span>
                {status.dependencies?.status === 'needs-offline-prep' && (
                  <button className="btn btn-ghost" disabled={!!busy || locked} onClick={() => void act('prepare', async () => {
                    const r = await healPrepare(job.id);
                    return r.ok ? 'Dependencies prepared offline.' : `Offline preparation failed; verification stays BLOCKED. ${String(r.output ?? '').slice(-400)}`;
                  })}>Prepare offline (npm ci --offline)</button>
                )}
                {status.dependencies?.status === 'blocked' && !dependencyRequest && (() => {
                  const exact = status.dependencies?.requirements?.find(r => /^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(r.version));
                  return exact ? <button className="btn btn-ghost" disabled={!!busy || locked} onClick={() => {
                    const made = requestDependency({ ecosystem: 'npm', name: exact.name, version: exact.version, registry: 'registry.npmjs.org', reason: `Prepare the contained ${job.name} workspace for its approved verification profile.`, requestedBy: job.id, scope: 'one-time' });
                    if (made.request) setDependencyRequest(made.request); else setMessage(made.problems?.join(' ') || 'This requirement cannot use Controlled Dependency Access.');
                  }}>Request exact dependency</button> : <span className="hub-fine">Controlled access requires an exact pinned version; this package declares only a range.</span>;
                })()}
              </div>
              {dependencyRequest && <div className="hub-recovery" data-dependency-approval>
                <strong>Controlled Dependency Access request</strong>
                {describeDependencyRequest(dependencyRequest).map(line => <span key={line} className="hub-fine">{line}</span>)}
                <div className="hub-code-row">
                  <button className="btn btn-primary" disabled={!!busy || locked} onClick={() => void act('dependency acquisition', async () => {
                    const receipt = await acquireDependency(job.id, dependencyRequest, approveDependency(dependencyRequest));
                    if (receipt.ok) setDependencyRequest(null);
                    return receipt.ok ? `Ready: ${receipt.name}@${receipt.resolvedVersion} · sha256 ${receipt.sha256?.slice(0, 16)} · ${receipt.bytes} B.` : `Acquisition refused: ${receipt.error}`;
                  })}>Approve exact package & acquire</button>
                  <button className="btn btn-ghost" disabled={!!busy} onClick={() => setDependencyRequest(null)}>Cancel</button>
                </div>
              </div>}
              <div className="hub-code-readiness" data-qualification-summary>
                <strong>Repository ready · contained copy</strong>
                <div className="hub-fine">{status.source?.files ?? 0} files · base fingerprint {status.source?.baseFingerprint.slice(0, 12)} · dependencies {status.dependencies?.status ?? 'Unknown'}. Original source untouched.</div>
                <strong>How LocAI qualifies changes</strong>
                <div className="hub-fine">Typecheck — TypeScript contracts · Tests — permanent regression suite · Build — production compilation · Lint — advisory style signal.</div>
                <div className="hub-fine">Required: {required.join(', ') || 'none selected'} · Advisory: {advisory.join(', ') || 'none'}. These exact commands are recorded in the qualification receipt.</div>
              </div>
              <details data-advanced-scripts><summary>Advanced scripts · edit required / advisory checks</summary>
              <div className="hub-fine">Required checks decide the gate; advisory checks report findings. Dev/preview scripts do not terminate and are unavailable.</div>
              <table className="hub-table hub-profile">
                <thead><tr><th>Script</th><th>Command</th><th>Required</th><th>Advisory</th></tr></thead>
                <tbody>{primaryScripts.map(scriptRow)}</tbody>
              </table>
              {retainedScripts.length > 0 && <details><summary>Retained regression suites ({retainedScripts.length})</summary><table className="hub-table hub-profile"><thead><tr><th>Script</th><th>Command</th><th>Required</th><th>Advisory</th></tr></thead><tbody>{retainedScripts.map(scriptRow)}</tbody></table></details>}
              </details>
              <div className="hub-code-row">
                <span className="hub-fine">Run order: {required.join(' → ') || 'choose at least one required script'}{advisory.length ? ` · advisory: ${advisory.join(', ')}` : ''}. Models may only name these scripts; no shell text, no network.</span>
                <button className="btn btn-primary" disabled={locked || !!busy || !required.length} onClick={() => void act('profile', async () => {
                  const r = await healApproveProfile(job.id, required, advisory);
                  if (r.ok && r.profile) patchJob(job.id, j => ({ codeJob: { ...j.codeJob!, profile: r.profile } }));
                  return r.ok ? 'Verification profile approved.' : `Not approved: ${(r.problems ?? []).join(' ')}`;
                })}>{code.profile ? 'Update profile' : 'Approve profile'}</button>
                {code.profile && <span className="hub-fine">Approved {new Date(code.profile.approvedAt).toLocaleTimeString()}</span>}
              </div>
              <label className="hub-field"><span>Target version (optional)</span>
                <input disabled={locked} value={code.targetVersion ?? ''} placeholder="e.g. 6.6.4" onChange={e => patchJob(job.id, j => ({ codeJob: { ...j.codeJob!, targetVersion: e.target.value.trim() || undefined } }))} />
              </label>
            </>
          )}
        </>
      )}
      {busy && <div className="hub-fine">Working ({busy})…</div>}
      {message && <div className="hub-fine" role="status">{message}</div>}
      {code.mode === 'fix' && status?.staged && <HubPackList jobId={job.id} />}
      <IssueJobPublishing job={job}/>
    </div>
  );
}

export function CodeChangeCard({ job, engine, running }: { job: HubJob; engine: HubEngineDeps; running: boolean }) {
  const rec = job.codeJob?.change;
  const [diff, setDiff] = useState<DiffChange[] | null>(null);
  const [showChecks, setShowChecks] = useState(false);
  if (!rec) return null;
  const readiness = artifactReviewReadiness(job, rec, { running });
  const policy = reviewPolicyOf(job.settings);
  const tickets = getTickets().filter(t => rec.ticketIds.includes(t.id));
  const spend = job.tasks.filter(t => t.id === rec.taskId || t.repairRootTaskId === rec.taskId || t.repairOfTaskId === rec.taskId).reduce((n, t) => n + (t.spendUsd ?? 0), 0);
  const settled = !running;
  const accepted = rec.acceptance === 'accepted';
  const rejected = rec.acceptance === 'rejected';
  return (
    <div className="artifact-result-card code-change-card">
      <div className="artifact-card-main">
        <div className="hub-kicker">Code change · r{rec.revision}</div>
        <strong>{rec.title}</strong>
        <div className="hub-fine">
          {accepted ? `Accepted${rec.acceptedDespiteWarning ? ' despite warnings' : ''}` : rejected ? `Rejected${rec.rejectedReason ? `: ${rec.rejectedReason}` : ''}` : artifactStageLabel(readiness, policy)}
          {' · '}{rec.totals ? `${rec.totals.files} file(s) · +${rec.totals.adds} −${rec.totals.dels}` : 'no diff yet'}
          {' · '}checks {rec.checks.filter(c => c.required && c.ok).length}/{rec.checks.filter(c => c.required).length}
          {' · '}{rec.vv ? `V&V ${rec.vv.toUpperCase()}` : readiness.verifiers.length ? 'V&V pending/inconclusive' : 'no V&V'}
          {' · '}repairs {rec.repairs}
          {spend ? ` · ${fmtUsd(spend)}` : ''}
        </div>
        {tickets.length > 0 && <div className="hub-fine">Tickets: {tickets.map(t => `${t.title} (${t.status})`).join(' · ')}</div>}
        <div className="hub-fine">Base {job.codeJob?.staged?.baseFingerprint.slice(0, 12) ?? '?'} ({job.codeJob?.staged?.label ?? 'source'}) · original repository unchanged</div>
        {!accepted && !rejected && readiness.reasons.length > 0 && <div className="hub-fine">{readiness.reasons.join(' ')}</div>}
      </div>
      <div className="artifact-card-actions">
        <div className="artifact-card-primary">
          {rec.candidate && <a className="btn btn-primary" href={healDownloadUrl(job.id, rec.candidate.name)} download={rec.candidate.name}>Download {rec.candidate.name}</a>}
          {!accepted && !rejected && settled && (readiness.ready || readiness.canAcceptDespiteWarning) && (
            <button className="btn btn-primary" onClick={() => {
              if (!readiness.ready && !window.confirm(`Accept despite: ${readiness.reasons.join(' ')}`)) return;
              acceptArtifact(job.id, rec.id, { despiteWarning: !readiness.ready });
            }}>{readiness.ready ? 'Accept' : 'Accept despite warning'}</button>
          )}
          {!accepted && !rejected && settled && readiness.producer && readiness.producer.status !== 'todo' && readiness.producer.status !== 'doing' && (
            <>
              <button className="btn btn-ghost" onClick={() => {
                const feedback = window.prompt('What should change? The producer and every task after it re-run in the same contained copy (paid).', rec.checks.filter(c => !c.ok).map(c => `${c.script} failed`).join('\n'));
                if (feedback === null) return;
                if (requestArtifactRevision(job.id, rec.id, feedback) && canContinueJob(job.id)) window.setTimeout(() => void runJob(engine, job.id), 0);
              }}>Request revision</button>
              <button className="btn btn-ghost" onClick={() => {
                const reason = window.prompt('Why reject this candidate? Its tickets return to the backlog with this reason.');
                if (reason !== null) rejectArtifact(job.id, rec.id, reason);
              }}>Reject</button>
            </>
          )}
        </div>
        <div className="artifact-card-secondary">
          <button className="btn btn-ghost btn-sm" onClick={() => void healDiff(job.id).then(d => setDiff(d.changes ?? []))}>Inspect diff</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setShowChecks(true)}>Verification</button>
        </div>
      </div>
      <IssueJobPublishing job={job}/>
      {diff && (
        <HubSheet title={`Diff · ${rec.title} r${rec.revision}`} subtitle="Against the frozen base snapshot" onClose={() => setDiff(null)} wide>
          {diff.length ? diff.map(c => (
            <div key={c.path}>
              <div className="hub-kicker">{c.kind} · {c.path} {c.binary ? '(binary)' : `+${c.adds} −${c.dels}`}</div>
              {c.diff && <pre className="hub-pre hub-diff">{c.diff}</pre>}
            </div>
          )) : <p className="hub-fine">No changes against the base snapshot.</p>}
        </HubSheet>
      )}
      {showChecks && (
        <HubSheet title="Verification" subtitle={`Profile: ${(job.codeJob?.profile?.required ?? []).join(' → ')}`} onClose={() => setShowChecks(false)} wide>
          {rec.checks.length ? rec.checks.map((c, i) => (
            <div key={i} className={`hub-check ${c.ok ? 'ok' : 'bad'}`}>
              {c.ok ? '✓' : '✕'} [{c.pass}{c.required ? '' : ', advisory'}] npm run {c.script} → {c.ok ? 'passed' : c.timedOut ? 'timed out' : c.blocked ? 'blocked' : `exit ${c.exitCode}`}{c.ms ? ` · ${(c.ms / 1000).toFixed(1)}s` : ''}
              {!c.ok && c.outputTail && <pre className="hub-pre">{c.outputTail}</pre>}
            </div>
          )) : <p className="hub-fine">No checks have run yet.</p>}
          <div className="hub-kicker">Model V&amp;V</div>
          <p className="hub-fine">{rec.vv ? `${rec.vv.toUpperCase()}${rec.vvModel ? ` · ${rec.vvModel}` : ''}` : 'No verdict recorded.'}</p>
        </HubSheet>
      )}
    </div>
  );
}
