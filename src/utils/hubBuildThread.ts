// ── hubBuildThread.ts (v6.8.7.5 Gate 7) — a ticket job's record, and its lines in the conversation ──
//
// Types and one pure function. Like hubThread.ts, this file never imports hub.ts at runtime, so hubThread can merge
// these entries without an import cycle. The logic that writes the record lives in hubBuild.ts.
import { carryOffer } from './hubCarryOnto';
import type { HubJob } from './hub';
import type { IntegrationTarget } from './hubCiLane';
export type { IntegrationTarget } from './hubCiLane';
import type { ThreadEntry } from './hubThread';
import { providerCopyLine, providerStopLine } from './providerCopy';
import { remoteCallLine } from './hubRemoteCall';

/** Where a job's files live, for its header. A job on a staged repository copy is a code job, not a Standalone one:
 *  the cause of "Standalone · 1 ticket" on a ticket job was a label that looked only at the Project. */
export function jobPlaceLabel(job: Pick<HubJob, 'projectId' | 'codeJob'>, projectName?: string | null): string {
  if (job.codeJob) {
    const c = job.codeJob, from = c.source?.kind === 'root' ? c.source.rootId : c.source?.kind === 'zip' ? c.source.name : 'a repository';
    return c.staged ? `Code job · staged copy of ${from} (${c.staged.files.toLocaleString('en-US')} files)` : c.staging?.error ? `Code job · copy of ${from} not staged` : `Code job · staging a copy of ${from}`;
  }
  return projectName ?? (job.projectId ? '(project missing)' : 'Standalone');
}

type RemoteLaneEnvironment = 'openai-shell' | 'anthropic-managed';

export interface BuildTicketRef { id: string; number: number; title: string }
/** Exactly what the consent sheet shows. */
export interface BuildSheet {
  /** v6.8.8.4 Gate C (C4): `ci-mac` — checked on Ty's CI Mac (the default); else a provider sandbox. */
  environmentId: RemoteLaneEnvironment | 'ci-mac';
  /** The model that does the writing on that provider. */
  writer: { provider: string; model: string };
  pack: { count: number; cap: number; bytes: number; omit: string[]; add: string[] };
  /** Package scripts each remote gate runs before its checkpoint. */
  checks: string[];
  /** Paths a checkpoint may change on the branch (folders end with /). */
  allowedPaths: string[];
  spendLimitUsd: number;
  hours: number;
  dependencyChanges: boolean;
  /** The branch the draft pull request will target: the branch the staged copy was made from. */
  target: string;
  /** v6.8.8.4 Gate E (E1): the job's own branch, where its checkpoints are pushed (named again by the grant). */
  branch?: string;
}
export interface BuildReceipt { gate: string; at: number; passed: boolean; wip: boolean; applied: boolean; scripts: string[]; checksPassed: number; checksFailed: number; changed: number; publication: string; sha?: string;
  /** v6.8.8.4 Gate C (C4): Ty's sandbox CI run for this commit (the CI lane): its state, id, link and the steps it did not run. */
  ci?: { state: string; runId?: number; url?: string; notRun?: string[] | null; failed?: string[];
    /** v6.8.8.4 session 5 (G2): each check's result from the run's sandbox receipt, or why it is missing. */
    evidence?: 'receipt' | 'missing'; evidenceCode?: string; checks?: Array<{ id: string; result: 'passed' | 'failed' | 'not run' | 'not applicable'; code: string; files?: number; passed?: number; deferred?: number; /** v6.8.8.5 session 2: the receipt row's detail */ detail?: Record<string, string> }>;
    /** v6.8.8.5 Gate A (A7): the checks the grant requires to have run and passed. */ required?: string[] } }
export type BuildEventKind = 'staged' | /** v6.8.8.4 Gate D: the base check (commit, branch, what is left out, the PR's target) */ 'base' | 'problem' | 'consent' | 'grant' | 'grant-refused' | 'receipt' | 'diff' | 'pr' | 'pr-refused' | 'review';
export interface BuildEvent { at: number; kind: BuildEventKind; text: string; gate?: string; ok?: boolean; url?: string }
export interface HubBuildRecord {
  ticket: BuildTicketRef;
  rootId: string;
  /** v6.8.8.12 session 2A (0.4): the branch Ty chose for this job: its copy is that branch's commit and its draft targets it.
   *  Absent: the branch the folder has checked out when the copy is staged. */
  branch?: string;
  /** Gate 7 corrective — the branch the job's source folder was on when its copy was staged, and that HEAD. The draft PR
   *  targets this branch; the grant's base is this commit. `branch` is null for a detached HEAD. */
  base?: { at: number; branch: string | null; head: string };
  consent?: BuildSheet & { fingerprint: string; planFingerprint: string; approvedAt: number };
  grant?: { at: number; branch: string; expiresAt: number };
  receipts: BuildReceipt[];
  diff?: { at: number; files: number; added: number; removed: number };
  /** v6.8.8.4 Gate E (E3): `sha` is the commit the draft was opened at (the last pushed, checked commit), recorded then so
   *  a merged pull request can be reconciled with the draft by number, head, target and that commit. */
  pr?: { at: number; number: number; url: string; draft: boolean; target: string; branch: string; sha?: string;
    /** v6.8.8.5 session 4 (Gate F1): the target had moved forward since staging; GitHub's mergeable answer (null: not known yet). */
    targetMoved?: { branch: string; from: string; tip: string; commits: number | null }; mergeable?: boolean | null;
    /** Gate F2: GitHub's state of the draft when last read (pr-state). */
    state?: 'open' | 'merged' | 'closed' };
  /** v6.8.8.4 Gate E (E3): the model an "Integrate with the Hub" job wires in, kept with the job's evidence. v6.8.8.5
   *  session 2 (Gate B, B1): the models, as a list. A job saved before holds one object; read it with integrationTargets. */
  integrates?: IntegrationTarget[] | IntegrationTarget;
  events: BuildEvent[];
}

/** v6.8.8.4 Gate E (E3): one rule for "this check passed and its commit is pushed". A CI-lane receipt is a work-in-progress
 *  push by design (the CI VM checks it): it passed when its CI run is green. A provider-sandbox receipt passed when it was
 *  verified, applied and pushed as a finished checkpoint. */
/* v6.8.8.4 session 5 (G2): a CI receipt passed when its run was judged green on the sandbox receipt's own checks (recordCiRun
   sets `passed` from ciVerdict); a green workflow whose receipt could not be read did not pass and is not counted as run. */
export const receiptPassed = (r: BuildReceipt): boolean => (r.ci ? r.ci.state === 'green' && r.passed && r.applied && r.publication === 'pushed' : r.passed && r.applied && !r.wip && r.publication === 'pushed');
export const receiptRan = (r: BuildReceipt): boolean => (r.ci ? r.ci.state === 'red' || (r.ci.state === 'green' && r.ci.evidence === 'receipt') : true);

// ── The conversation entries ───────────────────────────────────────────────────────────────────────────────────────

const ENTRY: Record<BuildEventKind, { kind: ThreadEntry['kind']; title: string }> = {
  staged: { kind: 'build', title: 'Repository copy staged' }, base: { kind: 'build', title: 'What the job builds on' }, problem: { kind: 'build', title: 'Not done' }, consent: { kind: 'approval', title: 'You approved what leaves this Mac' },
  grant: { kind: 'approval', title: 'Publishing grant' }, 'grant-refused': { kind: 'build', title: 'Publishing grant not approved' }, receipt: { kind: 'receipt', title: 'Remote check receipt' },
  diff: { kind: 'diff', title: 'Diff summary' }, pr: { kind: 'pr', title: 'Draft pull request' }, 'pr-refused': { kind: 'build', title: 'Draft pull request not approved' }, review: { kind: 'build', title: 'Ticket' },
};
/** job.build and each task's provider records as conversation entries. Pure; hubThread.jobThread merges and orders them. */
export function buildThreadEntries(job: HubJob): ThreadEntry[] {
  const out: ThreadEntry[] = [];
  for (const [i, e] of (job.build?.events ?? []).entries()) {
    const shape = ENTRY[e.kind];
    out.push({ id: `build:${e.kind}:${e.at}:${i}`, at: e.at, kind: shape.kind, from: e.kind === 'consent' ? 'owner' : 'locai', title: e.kind === 'receipt' && e.gate ? `Remote check receipt · ${e.gate}` : shape.title, text: e.text,
      ...(e.kind === 'receipt' ? { status: e.ok ? 'pass' as const : 'fail' as const } : e.ok === false ? { status: 'fail' as const } : {}),
      /* v6.8.8.5 session 2 (Gate R, R3): a link is labelled by what it opens (a CI receipt's link is the run, not a pull request). */
      ...(e.url ? { link: { href: e.url, label: e.kind === 'pr' ? 'Open the draft pull request in GitHub' : e.kind === 'receipt' ? 'Open the CI run in GitHub' : /\/pull\/\d+/.test(e.url) ? 'Open the pull request in GitHub' : /\/actions\/runs\//.test(e.url) ? 'Open the CI run in GitHub' : 'Open in GitHub' } } : {}),
      ...(e.kind === 'pr-refused' ? { action: 'open-draft-pr' as const } : {}),
      /* v6.8.8.5 session 4 (Gate F2): the draft's target moved or GitHub says it conflicts: offer to carry the change onto the tip. */
      ...(e.kind === 'pr' && i === (job.build?.events ?? []).map(x => x.kind).lastIndexOf('pr') && !job.carriedTo && carryOffer(job).enabled ? { action: 'carry-onto-new-tip' as const } : {}) });
  }
  for (const [i, p] of (job.remoteCalls ?? []).entries()) out.push({ id: `remote-call:${p.taskId}:${p.at}:${i}`, at: p.at, kind: 'build', from: 'locai', roleId: p.roleId, taskId: p.taskId, title: p.sent ? 'Before the remote call' : 'Remote call not sent', text: remoteCallLine(p), ...(p.sent ? {} : { status: 'fail' as const }) });
  for (const t of job.tasks) {
    const roleId = t.workerOverride?.executionRoleId ?? t.roleId;
    const copy = providerCopyLine(t.providerCopy);
    if (copy) out.push({ id: `provider-copy:${t.id}`, at: (t.providerCopy!.attempts.at(-1)?.at ?? t.finishedAt ?? job.createdAt) + 1, kind: 'provider', from: 'locai', roleId, taskId: t.id, title: 'Provider copy not deleted', text: copy, status: 'fail' });
    if (t.providerStop) out.push({ id: `provider-stop:${t.id}:${t.providerStop.at}`, at: t.providerStop.at, kind: 'provider', from: 'locai', roleId, taskId: t.id, title: 'Stopped at the provider', text: providerStopLine(t.providerStop), status: t.providerStop.confirmed ? 'stopped' : 'fail' });
  }
  return out;
}
