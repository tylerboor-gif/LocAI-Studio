import { useEffect, useState } from 'react';
import type { HubJob } from '../utils/hub';
import { setCodeJobRemoteLane } from '../utils/hub';
import { getTickets } from '../utils/tickets';
import { githubPublisherAction, GITHUB_REPOSITORY } from '../utils/githubClient';
import { healRemoteStatus, healRemoteRecover, healRemotePublish, type RemoteLaneStatus } from '../utils/healClient';
import { REMOTE_LANE_ENVIRONMENTS, isRemoteLaneJob, type RemoteLaneEnvironment } from '../utils/remoteCodeJob';
import { laneRetentionLine } from '../utils/remoteLaneAdmission';
import { Segmented, Toggle } from './ui';

/* v6.8.4.3 D3 — issue-linked branch publishing.
   Local lane: stays BLOCKED (its runner is not an OS sandbox).
   Remote-verified lane: all build/verification runs provider-hosted; LocAI
   publishes only to locai/issue-* branches and opens DRAFT pull requests.
   Every grant and every draft PR is confirmed in a native macOS dialog. */

const ENV_LABEL: Record<RemoteLaneEnvironment, string> = { 'openai-shell': 'OpenAI Hosted Shell', 'anthropic-managed': 'Claude Managed Agent' };
interface Publication { gate: string; sha: string; wip: boolean; state: string }
interface PublisherRecord {
  authorization: { branch: string; issue: number; expiresAt: number; environmentId?: string; dependencyChanges?: boolean; allowedPaths: string[]; spendLimitUSD: number };
  revoked: boolean; head: string; publications: Publication[]; pending?: unknown;
  pr?: { number: number; url: string; status: string };
}
interface PrPreview { previewId: string; title: string; body: string; target: string; conflicts: string; expiresAt: number }
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const list = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);

export function IssueJobPublishing({ job }: { job: HubJob }) {
  const issues = getTickets().filter(t => job.ticketIds?.includes(t.id) && t.github);
  const issue = issues[0]?.github?.number ?? null;
  const remote = isRemoteLaneJob(job);
  const [status, setStatus] = useState<RemoteLaneStatus | null>(null);
  const [record, setRecord] = useState<PublisherRecord | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [env, setEnv] = useState<RemoteLaneEnvironment>('openai-shell');
  const [scripts, setScripts] = useState((job.codeJob?.profile?.required ?? []).join(', '));
  const [egress, setEgress] = useState(false);
  const [paths, setPaths] = useState('src/, tests/');
  const [spend, setSpend] = useState('5');
  const [hours, setHours] = useState('8');
  const [deps, setDeps] = useState(false);
  const [target, setTarget] = useState('');
  const [title, setTitle] = useState('');
  const [preview, setPreview] = useState<PrPreview | null>(null);

  const [version, setVersion] = useState(0);
  const [loadedAt, setLoadedAt] = useState(0);
  const refresh = () => setVersion(v => v + 1);
  useEffect(() => {
    if (!remote) return;
    let live = true;
    void (async () => {
      try {
        const nextStatus = await healRemoteStatus(job.id);
        const nextRecord = await githubPublisherAction<PublisherRecord | null>({ action: 'status', jobId: job.id });
        if (live) { setStatus(nextStatus); setRecord(nextRecord); setLoadedAt(Date.now()); }
      } catch (e) { if (live) setError(message(e)); }
    })();
    return () => { live = false; };
  }, [job.id, remote, version,job.codeJob?.change?.updatedAt]);

  if (!issues.length || !job.codeJob?.staged || issue === null) return null;
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError('');
    try { await fn(); refresh(); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };

  if (!remote) {
    const scriptList = list(scripts);
    return <section className="github-job-publisher hub-field" aria-label="Issue job publishing">
      <strong>Branch publishing · local lane BLOCKED</strong>
      <p role="status">This job verifies on this Mac inside a Node guard that is not an OS sandbox, so it cannot publish. A <em>remote-verified</em> job runs all building and checks in a provider-hosted environment; LocAI only receives files and treats them as data.</p>
      {/* v6.8.7.5 Gate 6b: a segmented choice, not a native dropdown; choosing another provider clears the consent below,
          so the approval stays bound to the provider shown (house rule 2). */}
      <Segmented label="Environment" tabs={REMOTE_LANE_ENVIRONMENTS.map(id => ({ id, label: ENV_LABEL[id] }))} value={env} onChange={id => { if (!busy) { setEnv(id); setEgress(false); } }} />
      <label className="hub-fine">Focused checks per gate (package scripts, comma-separated){' '}
        <input value={scripts} onChange={e => setScripts(e.target.value)} disabled={busy} placeholder="typecheck, test:focused" />
      </label>
      <div className="hub-fine hub-consent-row">
        <Toggle checked={egress} onChange={setEgress} disabled={busy} label={`Send this job's source code to ${ENV_LABEL[env]}`} />{' '}
        I approve sending this job's source code to {ENV_LABEL[env]}: the folders ticked under “What a remote check receives”. Never sent: .git, credential files, qualification evidence, archives, owner evidence and attachments. Provider usage is billed under this job's existing spending authority; container limits are best-effort, not hard dollar caps.
      </div>
      <p className="hub-fine hub-retention" data-retention>{laneRetentionLine(env)}</p>
      <p className="hub-fine">One-way: once enabled, LocAI refuses to run this job's code on this Mac.</p>
      <button className="btn btn-primary" disabled={busy || !egress || !scriptList.length}
        onClick={() => void run(async () => { const r = await setCodeJobRemoteLane(job.id, { environmentId: env, scripts: scriptList, sourceEgressApproved: true, issue }); if (!r.ok) throw new Error(r.error); })}>
        Enable remote-verified lane
      </button>
      {error && <p role="alert" className="hub-fine">{error}</p>}
    </section>;
  }

  const r = job.codeJob.remote!;
  const plan = status?.dependencyPlan;
  const active = record && !record.revoked && record.authorization.expiresAt > loadedAt;
  return <section className="github-job-publisher hub-field" aria-label="Issue job publishing">
    <strong>Branch publishing · remote-verified ({ENV_LABEL[r.environmentId]})</strong>
    <p className="hub-fine hub-retention" data-retention>{laneRetentionLine(r.environmentId)}</p>
    <p className="hub-fine">Checks per gate: {r.scripts.join(', ')} · dependency egress: {r.allowedDomains.join(', ') || 'none'}{plan?.skippedInstallScripts?.length ? ` · ${plan.skippedInstallScripts.length} package install scripts are skipped remotely (${plan.skippedInstallScripts.map(p => p.name).join(', ')})` : ''}. Remote receipts are evidence from the provider environment, not qualification.</p>
    {status?.pending && <p role="status">A checkpoint ({status.pending.gate}) was interrupted while {status.pending.phase}.{' '}
      <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run(async () => { const x = await healRemoteRecover(job.id); if (!x.ok) throw new Error(x.error ?? 'Recovery failed'); })}>Recover from saved checkpoint</button></p>}
    {!!status?.checkpoints?.length && <ul className="hub-fine">{status.checkpoints.map(c => <li key={c.receiptId}>{c.gate}: verification {c.passed?'verified':'failed'}{c.wip?' / WIP INCOMPLETE':''} · publication {c.publication?.state??'not confirmed'}{c.publication?.sha?` · ${c.publication.sha}`:''}{c.applied === false ? ' (not applied: bytes did not match the verified workspace)' : ''} · {c.checkpointSha256.slice(0, 12)}{c.applied!==false&&c.publication?.state!=='pushed'&&<button className="btn btn-ghost btn-sm" disabled={busy} onClick={()=>void run(async()=>{const result=await healRemotePublish(job.id,c.gate);if(result.publication?.state!=='pushed')throw new Error('Publication remains blocked; saved checkpoint retained.');})}>Retry saved publication</button>}</li>)}</ul>}

    {record&&!active&&<p role="status">Grant {record.revoked?'revoked':'expired'}. No further publishing is authorized; use a new bounded owner-approved job.</p>}
    {!record && <>
      <p className="hub-fine">No publishing grant yet. A grant lets passed remote gates push automatically to <code>locai/issue-{issue}-job-{job.id}</code> only. macOS will show the exact grant for your approval.</p>
      <label className="hub-fine">Allowed paths (comma-separated; folders end with /){' '}<input value={paths} onChange={e => setPaths(e.target.value)} disabled={busy} /></label>
      <label className="hub-fine">Recorded spend limit, USD (best effort; provider limits are not hard caps){' '}<input value={spend} onChange={e => setSpend(e.target.value)} inputMode="decimal" disabled={busy} /></label>
      <label className="hub-fine">Grant expires after (hours, max 24){' '}<input value={hours} onChange={e => setHours(e.target.value)} inputMode="numeric" disabled={busy} /></label>
      <label className="hub-fine"><input type="checkbox" checked={deps} onChange={e => setDeps(e.target.checked)} disabled={busy} />{' '}Allow dependency/build file changes (package.json, lockfile, scripts/, server/, build configs). These run on your Mac when you install or build, so review them before pulling.</label>
      <button className="btn btn-primary" disabled={busy || !list(paths).length}
        onClick={() => void run(() => githubPublisherAction({
          action: 'authorize', jobId: job.id, repository: GITHUB_REPOSITORY, mode: 'checkpoints', ownerApproved: true,
          scripts:r.scripts,issue, baseSHA: 'staged-head', allowedPaths: list(paths),
          contract: `${job.name}\n\nIssue #${issue}: ${issues[0].github!.title}\n\n${job.goal}\n\nApproved plan ${job.approvedPlanFingerprint??'Unknown'}\n${job.planText??''}`.slice(0, 120000),
          spendLimitUSD: Math.max(0, Number(spend) || 0), egress: 'remote-provider-source', environmentId: r.environmentId,
          dependencyChanges: deps, expiresAt: Date.now() + Math.min(24, Math.max(1, Number(hours) || 8)) * 3600000 - 60000,
        }))}>Authorize branch publishing…</button>
    </>}

    {record && <>
      <p className="hub-fine">Branch <code>{record.authorization.branch}</code> · {record.publications.length} checkpoint commit(s){record.authorization.dependencyChanges ? ' · dependency changes ALLOWED' : ''}{active ? ` · grant expires ${new Date(record.authorization.expiresAt).toLocaleString()}` : ''}</p>
      {!!record.publications.length && <ul className="hub-fine">{record.publications.map(p => <li key={p.sha}>{p.gate} · {p.sha.slice(0, 10)}{p.wip ? ' · WIP / INCOMPLETE' : ''} · {p.state}</li>)}</ul>}
      {record.pr ? <p role="status">Draft PR <a href={record.pr.url} target="_blank" rel="noreferrer">#{record.pr.number}</a> · {record.pr.status}. Review the diff in GitHub or GitHub Desktop, then smoke test before anything is merged.</p>
        : active && !!record.publications.length && <>
          <label className="hub-fine">Target branch for the draft PR{' '}<input value={target} onChange={e => setTarget(e.target.value)} disabled={busy} placeholder="e.g. feat/v6.8.4.3-github-native-debt" /></label>
          <label className="hub-fine">PR title{' '}<input value={title} onChange={e => setTitle(e.target.value)} disabled={busy} /></label>
          <button className="btn btn-ghost" disabled={busy || !target.trim() || !title.trim()}
            onClick={() => void run(async () => setPreview(await githubPublisherAction<PrPreview>({ action: 'preview-pr', jobId: job.id, target: target.trim(), title: title.trim() })))}>Preview draft PR</button>
          {preview && <>
            <pre className="hub-fine" style={{ whiteSpace: 'pre-wrap' }}>{preview.body}</pre>
            <button className="btn btn-primary" disabled={busy}
              onClick={() => void run(async () => { await githubPublisherAction({ action: 'approve-pr', previewId: preview.previewId, ownerApproved: true }); setPreview(null); })}>Open draft PR…</button>
          </>}
        </>}
      {active && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run(() => githubPublisherAction({ action: 'revoke', jobId: job.id }))}>Revoke publishing grant</button>}
    </>}
    {error && <p role="alert" className="hub-fine">{error}</p>}
  </section>;
}
