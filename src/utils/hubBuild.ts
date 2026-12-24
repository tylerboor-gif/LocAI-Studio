// ── hubBuild.ts (v6.8.7.5 Gate 7) — ISSUE TO DRAFT PR AS ONE CONVERSATION ──────────────────────────────────────────
//
// A ticket job is an ordinary Hub job whose brief is the issue. Nothing here is a job type, a preset or a phrase list:
//   · the brief        — the issue's title and body are the ask; its checklist, if it has one, the acceptance lines;
//   · the code job     — the job is created on the ticket's repository and its fixed copy is staged as part of starting;
//   · one consent sheet at Go — which provider runs it, the pack (count against the cap, size), what the provider
//     keeps, the checks, the paths a checkpoint may change, and the spend limit. The approval is bound to exactly what
//     the sheet shows (house rule 2): `agree` records the sheet's fingerprint, any change clears it, and `approveBuild`
//     recomputes it from the launcher's own answer before anything is enrolled or granted;
//   · the two native macOS dialogs (the publishing grant, the draft PR) are raised by the launcher exactly as before;
//   · what happens is recorded on `job.build` and shown in the conversation in the order it happened: remote check
//     receipts, the diff summary, the draft PR link. The ticket moves to Review when the draft PR exists.
//
// The Hub never merges, never marks a PR ready and never writes a closing keyword: this file calls only `authorize`,
// `preview-pr` and `approve-pr` on the launcher's publisher, which opens DRAFT pull requests and refuses closing words.

import { getJobs, patchJob, logJob, planFingerprint, setCodeJobRemoteLane, subscribeJobs, isJobBusy, recordCiRun, updateJobLimit, type HubJob, type HubRole } from './hub';
import { isCodeChangeProducer } from './hubLifecycle';
import { candidateSummary, candidateSummaryText } from './hubCandidate';
import type { Ticket } from './tickets';
import { markTicketReviewPr } from './tickets';
import { healApproveProfile, healDiff, healRemoteStatus, healStageRoot, healStatus, type HealStatus, type RemoteLaneStatus } from './healClient';
import { githubPublisherAction, GitHubClientError, GITHUB_REPOSITORY } from './githubClient';
import { REMOTE_LANE_ENVIRONMENTS, isRemoteLaneEnvironment, type RemoteLaneEnvironment } from './remoteCodeJob';
import { laneRetentionLine, remoteLaneMissing } from './remoteLaneAdmission';
import { executionEnvironmentSpec, registeredExecutionEnvironments, environmentGaps } from './executionEnvironment';
import { loadPack, packCountLine, type Pack, type PackView } from './hubPacks';
import { registryKeyFor } from './providerNames';
import { PROVIDER_CONNECTIONS } from './providerConnections';
import { defaultTextModel } from './modelDefaults';
import { CI_LANE, CI_LANE_LABEL, ciRunLine, ciVerdict, noChangeTask, publishingEnded, requiredChecksFor, type CiRun, type CiVerdict } from './hubCiLane';

export type { BuildTicketRef, BuildSheet, BuildReceipt, BuildEventKind, BuildEvent, HubBuildRecord } from './hubBuildThread';
import type { BuildSheet, BuildReceipt, BuildEventKind, BuildEvent, HubBuildRecord } from './hubBuildThread';


// ── The base branch (Gate 7 corrective) ────────────────────────────────────────────────────────────────────────────
// The grant's base is the HEAD of the folder the copy was staged from. A draft PR into any other branch would carry
// that branch's whole difference plus the fix, so the PR targets the branch the copy was made from, and only when
// GitHub's tip of that branch is that same commit.
export interface BaseRead { branch: string | null; detached: boolean; head: string; remoteTip: string | null; relation: 'same' | 'detached' | 'unusable' | 'not-on-github' | 'local-ahead' | 'github-has-more';
  /** v6.8.8.4 Gate C (C2): the commit and branch the job's copy was made from (source.json), and counts of what in the folder is not part of it. */
  recorded?: { sha: string | null; branch: string | null; copyOf?: string; /** v6.8.8.12 s2A: Ty chose this branch; the folder may have another checked out */ chosen?: true }; leftOut?: { uncommitted: number; untracked: number; ignored: number } | null;
  /** v6.8.8.5 session 4 (Gate F1): GitHub's tip of the branch against the commit the copy was staged from, read in the folder's
   *  own git: 'descendant' (the branch moved forward, `commits` since), 'same', 'not-descendant' (rewound or rewritten past
   *  it), or 'unknown' (the folder does not have GitHub's tip yet). */
  recordedToTip?: { relation: 'same' | 'descendant' | 'not-descendant' | 'unknown'; commits: number | null } }
export const readBase = (jobId: string) => githubPublisherAction<BaseRead>({ action: 'base', jobId });
export interface BaseCheck { ok: boolean; branch: string | null; head: string; line: string; /** v6.8.8.5 Gate A (A5): the publisher's named reason when the read was refused (REFUSAL_REASONS), else absent. */ reason?: string }
/** v6.8.8.5 Gate A (A5): why a read failed, as the sheet says it: the refusal's own sentence with its named reason. */
export interface ReadProblem { sentence: string; reason?: string }
export function readProblem(e: unknown): ReadProblem {
  const reason = (e as { reason?: unknown })?.reason;
  return { sentence: refusalSentence(e), ...(typeof reason === 'string' && reason ? { reason } : {}) };
}
/** May a draft PR be proposed against the staged copy's branch, and if not, what to do, in plain words. Pure. */
export function baseCheck(recorded: HubBuildRecord['base'], now: BaseRead | null, problem?: ReadProblem): BaseCheck {
  const short = (sha: string) => sha.slice(0, 7);
  /* v6.8.8.5 Gate A (A5): the reason is named, and the remedy is the refusal's own, not always "check the connection". */
  if (!now) return { ok: false, branch: recorded?.branch ?? null, head: recorded?.head ?? '', ...(problem?.reason ? { reason: problem.reason } : {}),
    line: problem ? `LocAI could not read this job's branch or GitHub${problem.reason ? ` (${problem.reason})` : ''}: ${problem.sentence.replace(/\.?$/, '.')}${problem.reason ? '' : ' Check the connection and press Go again.'}` : `LocAI could not read this job's branch or GitHub (no answer). Check the connection and press Go again.` };
  const no = (line: string): BaseCheck => ({ ok: false, branch: now.branch, head: now.head, line });
  /* v6.8.8.12 session 2A (0.4): a branch Ty chose is not always the one his folder has open, so what to do names the branch. */
  const chosen = now.recorded?.chosen === true;
  if (chosen && recorded && recorded.head !== now.head) return no(`${now.branch} has moved on this Mac since this job was made from it (it was at ${short(recorded.head)}, it is at ${short(now.head)}). Start a new job so its copy matches.`);
  if (chosen && now.relation === 'github-has-more') return no(`GitHub has commits on ${now.branch} that this Mac has not read (GitHub Desktop › Fetch origin; Pull origin if it is the branch you have open). Then start a new job so its copy matches.`);
  if (recorded && recorded.head !== now.head) return no(`The folder this job was staged from has moved since (it was at ${short(recorded.head)}, it is at ${short(now.head)}). Start a new job so its copy matches.`);
  if (recorded?.branch && now.branch && recorded.branch !== now.branch) return no(`The folder this job was staged from is now on ${now.branch}; the copy was made on ${recorded.branch}. Switch back to ${recorded.branch}, or start a new job.`);
  if (now.detached || !now.branch) return no('The folder this job was staged from is not on a branch (detached HEAD), so there is no branch a pull request could target. Switch to a branch in GitHub Desktop, then press Go again.');
  if (now.relation === 'unusable') return no(`A pull request cannot target ${now.branch}. Switch to another branch and start a new job.`);
  if (now.relation === 'not-on-github') return no(`Push this branch first: ${now.branch} is not on GitHub yet (GitHub Desktop › Publish branch). Then press Go again.`);
  if (now.relation === 'local-ahead') return no(`Push this branch first: this Mac has commits on ${now.branch} that GitHub does not (GitHub Desktop › Push origin). Then press Go again.`);
  if (now.relation !== 'same') return no(`Pull first: GitHub has commits on ${now.branch} that this job's copy does not (GitHub Desktop › Pull origin). Then start a new job so its copy matches.`);
  /* v6.8.8.4 Gate C (C2): what the job builds on, and what of the folder it leaves out, before anything is spent or latched. */
  /* v6.8.8.4 Gate D (Checkpoint 2): the counts are stated when they are zero too, so a clean folder reads as clean. */
  const left = now.leftOut, leftLine = left ? ` ${left.uncommitted} uncommitted and ${left.untracked} untracked file${left.uncommitted + left.untracked === 1 ? '' : 's'} in your folder ${left.uncommitted + left.untracked === 1 ? 'is' : 'are'} not part of it${left.ignored ? ` (nor ${left.ignored} ignored)` : ''}.` : '';
  const built = now.recorded?.sha ? ` It builds on commit ${short(now.recorded.sha)}${now.recorded.branch ? ` of ${now.recorded.branch}` : ''}.${leftLine}` : '';
  return { ok: true, branch: now.branch, head: now.head, line: `The draft pull request will target ${now.branch}, the branch this job's copy was made from (at ${short(now.head)}; GitHub has the same commit).${built}` };
}
/** v6.8.8.5 session 4 (Gate F1): how far the draft's target moved past the commit the job was staged from. */
export interface TargetMove { branch: string; from: string; tip: string; commits: number | null }
export interface DraftBaseCheck extends BaseCheck { moved?: TargetMove }
/**
 * v6.8.8.5 session 4 (Gate F1) — may the DRAFT be opened. Before, the draft used baseCheck, so a job whose folder or branch
 * had only moved forward (Ty pulled, or the builder pushed to the build branch: both happen in every build) was stranded
 * after its money was spent: "The folder this job was staged from has moved since. Start a new job." The strict rule's
 * reason (a draft into a different branch carries that branch's whole difference) does not hold for the same branch moved
 * forward: the draft carries only the job's change. So, for the draft only, a target whose GitHub tip DESCENDS from the
 * staged commit is accepted, and the draft says it moved. Planning and Go stay strict (nothing is spent yet). Still refused:
 * a different branch, a detached HEAD, a branch that cannot be a target or is not on GitHub, and a tip that does not
 * descend from the staged commit. Pure.
 */
export function draftBaseCheck(recorded: HubBuildRecord['base'], now: BaseRead | null, problem?: ReadProblem): DraftBaseCheck {
  const strict = baseCheck(recorded, now, problem);
  if (strict.ok || !now || !recorded) return strict;
  const short = (sha: string) => sha.slice(0, 7);
  const no = (line: string): DraftBaseCheck => ({ ok: false, branch: now.branch, head: now.head, line });
  if (recorded.branch && now.branch && recorded.branch !== now.branch) return strict;
  if (now.detached || !now.branch || now.relation === 'unusable' || now.relation === 'not-on-github' || !now.remoteTip) return strict;
  const from = now.recorded?.sha ?? null, to = now.recordedToTip;
  if (!from || !to) return strict;
  if (from !== recorded.head) return no(`This job's record and its staged copy name different commits (${short(recorded.head)} and ${short(from)}). Start a new job so its copy matches.`);
  if (to.relation === 'unknown') return no(`Pull first: GitHub has commits on ${now.branch} that this Mac's folder has not seen (GitHub Desktop › Pull origin). Then press Open draft PR again; the draft is not cancelled.`);
  if (to.relation === 'not-descendant') return no(`${now.branch} on GitHub no longer contains the commit this job was staged from (${short(from)}): it was rewound or rewritten, so a draft would carry changes that are not this job's. Start a new job.`);
  const tip = now.remoteTip, commits = to.relation === 'same' ? 0 : to.commits;
  if (commits === 0) return { ok: true, branch: now.branch, head: now.head, line: `The draft pull request will target ${now.branch}, the branch this job's copy was made from (GitHub's tip is still ${short(from)}, the commit it was staged from).` };
  const moved: TargetMove = { branch: now.branch, from, tip, commits };
  return { ok: true, branch: now.branch, head: now.head, moved, line: targetMoveLine(moved) };
}
/** The one sentence for a moved target: the thread, the summary and the pull request body say it the same way. */
export const targetMoveLine = (m: TargetMove): string =>
  `${m.branch} has moved ${m.commits == null ? 'on' : `${m.commits} commit${m.commits === 1 ? '' : 's'}`} since this job was staged from ${m.from.slice(0, 7)} (GitHub's tip is ${m.tip.slice(0, 7)}). Sandbox CI checked the job's commit, which is built on ${m.from.slice(0, 7)}, not on the tip.`;
async function readBaseAndRecord(jobId: string): Promise<{ now: BaseRead | null; problem?: ReadProblem; recorded: HubBuildRecord['base'] }> {
  let now: BaseRead | null = null, problem: ReadProblem | undefined;
  try { now = await readBase(jobId); } catch (e) { problem = readProblem(e); }
  const job = jobOf(jobId);
  /* Recorded when the copy is staged. If that read failed then, the first good read is recorded now. */
  if (now && job?.build && !job.build.base) patchJob(jobId, j => (j.build ? { build: { ...j.build, base: { at: Date.now(), branch: now!.branch, head: now!.head } } } : {}));
  else if (now?.branch && job?.build?.base && !job.build.base.branch && job.build.base.head === now.head) patchJob(jobId, j => (j.build?.base ? { build: { ...j.build, base: { ...j.build.base, branch: now!.branch } } } : {}));
  return { now, problem, recorded: jobOf(jobId)?.build?.base };
}
async function checkBase(jobId: string): Promise<BaseCheck> {
  const r = await readBaseAndRecord(jobId);
  return baseCheck(r.recorded, r.now, r.problem);
}
/** v6.8.8.4 Gate C (C2): the Plan button's check for a repository job, before the paid planning call: the commit and branch
 *  it builds on, what of the folder is left out, and a refusal with its sentence when the branch is not on GitHub, GitHub
 *  has more, or HEAD is detached. Recorded in the conversation either way. */
export async function checkBaseForPlan(jobId: string): Promise<BaseCheck> {
  const b = await checkBase(jobId);
  // v6.8.8.4 Gate D (Checkpoint 2): its own heading; "Repository copy staged" is the staging line alone.
  if (jobOf(jobId)?.build) note(jobId, { kind: b.ok ? 'base' : 'problem', text: b.ok ? b.line : `Not planned: ${b.line}`, ok: b.ok });
  return b;
}
export const GRANT_HOURS = 8;
/** Gate F1: a grant this close to its end is renewed before the draft (the dialogs take time; it could end in between). */
export const GRANT_RENEW_MARGIN_MS = 10 * 60_000;

/* v6.8.8.4 Gate C (C1). Cause: 31 different refusals in the publisher printed one sentence ("Remote issue changed. Reload and
   review both versions."). Each now carries a code (scripts/github/service.mjs REFUSAL_REASONS), and this one table says,
   for each, what happened and what Ty can do. A refusal with no code keeps the launcher's own sentence. */
export const REFUSAL_SENTENCE: Readonly<Record<string, string>> = Object.freeze({
  LOCAL_RUN_ACTIVE: 'A contained run is still going on this Mac. Wait for it to stop, then try again.',
  PUBLISHER_BUSY: 'The publisher was answering another request. Try again in a moment.',
  /* v6.8.8.5 Gate A (A4) */
  EMPTY_CANDIDATE: 'The candidate has no change from the commit the job was staged from, so there is nothing to push.',
  BASE_COPY_CHANGED: "This job's staged copy no longer matches what was staged. Start a new job so its copy is made again.",
  STAGED_COPY_NOT_COMMIT: "This job's copy is not exactly the commit it was staged from. Start a new job so the copy is made from the commit.",
  ALREADY_GRANTED: 'This job already has a publishing grant. Nothing new was granted.',
  JOB_BRANCH_EXISTS: "This job's branch already exists on GitHub. Delete that branch on GitHub, or start a new job.",
  /* v6.8.8.5 session 3 (Gate 0.5) */
  GRANT_REVOKED: 'The publishing grant for this job was revoked, so it cannot be renewed. Start a new job.',
  GRANT_EXPIRED: 'The grant ran out of time before it was saved. Press Go to be asked again.',
  RECEIPT_MISMATCH: 'The check receipt does not match this candidate. Run the check again.',
  CHECKS_NOT_PASSED: 'The checks did not pass for this candidate, so nothing was pushed as passing.',
  NO_RECEIPT: 'No check receipt exists for this candidate yet. Run the check first.',
  GATE_REUSED: 'This checkpoint name was already used for a different candidate. Run the step again.',
  BRANCH_MOVED: "The job's branch on GitHub moved. Look at the branch on GitHub before going on.",
  CANDIDATE_MOVING: 'The candidate changed while it was being read. Wait for the writer to finish, then try again.',
  GITHUB_OBJECT_MISMATCH: "GitHub's copy of a file, tree or commit did not match LocAI's. Nothing was accepted; try again.",
  NOTHING_PUBLISHED: 'Nothing has been pushed to the job branch yet, so there is no pull request to propose.',
  CANDIDATE_CHANGED_SINCE_PUSH: 'The candidate changed after its last push. Push it again (run the check), then propose the pull request.',
  PR_READBACK_MISMATCH: 'GitHub reported a different pull request than the one approved. Look at the pull requests on GitHub.',
  PATH_OUTSIDE_ALLOWED: 'The change touches a file outside what the sheet allowed. Allow that folder on the sheet, or send the job back.',
  DEPENDENCY_PATH_NEEDS_GRANT: 'The change touches dependency or build files, which the sheet did not allow.',
  EXECUTABLE_FILE: 'The change touches a file Git marks as executable, which the publisher cannot write with that mark. Change it by hand.',
  ORIGIN_NOT_LOCAI: "This folder's origin is not LocAI's GitHub repository.",
  OWNER_DECLINED: 'The macOS dialog was declined or closed.',
  NO_GRANT: 'This job has no valid publishing grant (none, revoked or expired). Press Go to be asked again.',
  LANE_NOT_ALLOWED: 'Only a job checked on the CI Mac or in a provider sandbox may publish.',
  SECRET_IN_CANDIDATE: 'The candidate contains what looks like a private key or a GitHub token. Nothing was pushed.',
  CI_NOT_GREEN: 'Sandbox CI is not green for the pushed commit, so the draft pull request is not offered.',
  CI_NOT_FOUND: 'No sandbox CI run was found for the pushed commit yet. Is the CI Mac on?',
  /* v6.8.8.4 session 5 (G2, G5) */
  CI_EVIDENCE_MISSING: 'Sandbox CI finished green, but its receipt could not be read, so what ran is not known: evidence missing. Open the run, then press Recheck.',
  SUMMARY_NOT_THIS_HEAD: 'The summary was made for a different commit from the one on the job branch. Reopen the job, then try again.',
  /* v6.8.8.5 session 4 (Gate F1) */
  TARGET_MOVED: 'The target branch moved on GitHub while the macOS dialog was open, so nothing was opened. Press Open draft PR again: the new dialog shows the new tip.',
});
/** The sentence for a refusal: its code's sentence when it has one, else the launcher's own words. */
export function refusalSentence(e: unknown): string {
  const reason = (e as { reason?: unknown })?.reason;
  return typeof reason === 'string' && REFUSAL_SENTENCE[reason] ? REFUSAL_SENTENCE[reason] : `${message(e)}.`;
}

const jobOf = (jobId: string): HubJob | undefined => getJobs().find(j => j.id === jobId);
const message = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300);
const usd = (n: number) => `$${n.toFixed(2)}`;
const endStop = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
function note(jobId: string, event: Omit<BuildEvent, 'at'>, patch: Partial<HubBuildRecord> = {}): void {
  patchJob(jobId, j => (j.build ? { build: { ...j.build, ...patch, events: [...j.build.events, { ...event, at: Date.now() }].slice(-200) } } : {}));
}

// ── 1. The brief is the issue ──────────────────────────────────────────────────────────────────────────────────────

/** GitHub task-list items anywhere in the body: "- [ ] text" / "* [x] text". */
export function issueChecklist(body: string): string[] {
  return [...body.matchAll(/^\s*[-*+]\s+\[[ xX]\]\s+(.+?)\s*$/gm)].map(m => m[1]).filter(Boolean);
}
/**
 * The ask is the issue's title and body. The acceptance lines are its checklist when it has one; otherwise the lines of
 * its "## Acceptance" section (what ＋ Ticket writes), which the ticket projection already carries.
 */
export function ticketBrief(ticket: Pick<Ticket, 'title' | 'description' | 'acceptance' | 'reproduction'>): { ask: string; acceptance: string[]; name: string } {
  const body = ticket.description ?? '';
  const checklist = issueChecklist(body);
  const acceptance = checklist.length ? checklist : (ticket.acceptance ?? []).map(a => a.replace(/^\[[ xX]\]\s*/, '').trim()).filter(Boolean);
  /* The acceptance lines are shown once, as acceptance: drop the section and the task-list lines from the ask. */
  const prose = body.replace(/(?:^|\n)## Acceptance\n[\s\S]*?(?=\n## |$)/, '').replace(/^\s*[-*+]\s+\[[ xX]\]\s+.+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
  return { ask: [ticket.title.trim(), prose].filter(Boolean).join('\n\n'), acceptance, name: ticket.title.trim().slice(0, 60) };
}

/** Which tickets "Fix with the Hub" can start a job from, and why not. One ticket per job for now. */
export function fixWithHubOffer(tickets: readonly Pick<Ticket, 'id' | 'github' | 'awaitingOwnerReview' | 'status'>[], rootId: string | undefined): { enabled: boolean; reason?: string; many?: boolean } {
  if (!tickets.length) return { enabled: false, reason: 'Select a ticket first.' };
  if (tickets.length > 1) return { enabled: false, many: true, reason: 'Fix with the Hub takes one ticket per job for now. For several tickets, use Repair with Hub (the older bundle flow, set up by hand).' };
  const t = tickets[0];
  if (!t.github) return { enabled: false, reason: 'Only a ticket that is a GitHub issue can become a draft pull request. Publish this draft first.' };
  if (t.awaitingOwnerReview) return { enabled: false, reason: 'Review and confirm this draft ticket first.' };
  if (['closed', 'resolved', 'wont-fix'].includes(t.status)) return { enabled: false, reason: 'This ticket is already settled.' };
  if (!rootId) return { enabled: false, reason: 'Choose the repository first (the Repository chip above the list).' };
  return { enabled: true };
}

/** The new job's first record. hubCommands.start puts it on the job with the code-job state. */
/** v6.8.8.4 Gate C (C6): a job with no ticket has ticket number 0 (no issue): its branch is `locai/job-<id>`. */
/** The job's own branch, the one its publishing grant names (scripts/github/publisher.mjs jobBranch). */
export const jobBranchFor = (jobId: string, issue: number | null | undefined): string => (issue ? `locai/issue-${issue}-job-${jobId}` : `locai/job-${jobId}`);
export function newBuildRecord(ticket: Pick<Ticket, 'id' | 'title' | 'github'> | null, rootId: string, title = '', branch?: string): HubBuildRecord {
  return { ticket: ticket ? { id: ticket.id, number: ticket.github?.number ?? 0, title: ticket.title } : { id: '', number: 0, title }, rootId, ...(branch ? { branch } : {}), receipts: [], events: [] };
}

/** Stage the fixed copy of the ticket's repository as part of starting. The original is never written. */
export async function stageBuildCopy(jobId: string): Promise<{ ok: boolean; reason?: string }> {
  const job = jobOf(jobId);
  if (!job?.build || !job.codeJob) return { ok: false, reason: 'This is not a repository job (it has no repository copy or ticket).' };
  let r: Record<string, unknown>;
  try { r = await healStageRoot(jobId, job.build.rootId, true, true, job.build.branch); } catch (e) { r = { ok: false, error: message(e) }; }
  if (r.ok === false) {
    const reason = `The repository copy could not be staged: ${String(r.error ?? 'no answer from the launcher')}.`;
    patchJob(jobId, j => ({ codeJob: { ...j.codeJob!, staging: { startedAt: j.codeJob?.staging?.startedAt ?? Date.now(), error: reason } } }));
    note(jobId, { kind: 'problem', text: `${reason} Nothing was sent anywhere.`, ok: false });
    return { ok: false, reason };
  }
  const files = Number(r.files ?? 0);
  patchJob(jobId, j => ({ codeJob: { ...j.codeJob!, staging: undefined, staged: { at: Date.now(), baseFingerprint: String(r.baseFingerprint ?? r.fingerprint ?? ''), files, label: j.build!.rootId } } }));
  /* The branch the copy was made from, and its commit: the draft PR's target and the grant's base. */
  let base: BaseRead | null = null;
  try { base = await readBase(jobId); } catch { /* read again when the sheet opens */ }
  note(jobId, { kind: 'staged', text: `Staged a fixed copy of the repository (${files.toLocaleString('en-US')} files)${base?.branch ? ` from branch ${base.branch}` : ''}. The original is not written. Nothing has left this Mac.`, ok: true },
    base ? { base: { at: Date.now(), branch: base.branch, head: base.head } } : {});
  return { ok: true };
}

/* The Work Queue asks; the Hub page, which holds the engine and the crew, starts the job through hubCommands.start. */
export interface TicketJobRequest { ticketId: string; rootId: string }
let pendingTicketJob: TicketJobRequest | null = null;
const ticketJobListeners = new Set<() => void>();
export function requestTicketJob(req: TicketJobRequest): void { pendingTicketJob = req; for (const fn of [...ticketJobListeners]) fn(); }
export function takeTicketJobRequest(): TicketJobRequest | null { const r = pendingTicketJob; pendingTicketJob = null; return r; }
export function subscribeTicketJobRequests(fn: () => void): () => void { ticketJobListeners.add(fn); return () => { ticketJobListeners.delete(fn); }; }

// ── 2. The consent sheet ───────────────────────────────────────────────────────────────────────────────────────────

/** v6.8.8.4 Gate C (C4): the CI lane's id on the sheet. */
export const CI_MAC = 'ci-mac' as const;
const LANE_LABEL: Record<RemoteLaneEnvironment | typeof CI_MAC, string> = { 'ci-mac': CI_LANE_LABEL, 'openai-shell': 'OpenAI Hosted Shell', 'anthropic-managed': 'Claude Managed Agent' };
export const laneLabel = (id: string) => LANE_LABEL[id as RemoteLaneEnvironment] ?? id;
export const isCiMac = (id: string | undefined | null): boolean => id === CI_MAC;
const SPEAKER: Record<string, string> = { openai: 'gpt', anthropic: 'claude' };

/** v6.8.8.5 session 4 (Gate D): a lane's id is a sheet lane (the CI lane or an admitted provider sandbox) or, listed but never
 *  enabled, a registered environment that is not a lane (Antigravity). */
export interface LaneChoice { id: RemoteLaneEnvironment | typeof CI_MAC | string; label: string; enabled: boolean; reason?: string; writer?: { provider: string; model: string } }
export const isSheetLaneId = (id: string): id is RemoteLaneEnvironment | typeof CI_MAC => isCiMac(id) || isRemoteLaneEnvironment(id);
/** The name of a provider's connection as Settings › Providers shows it ("Gemini", "OpenAI", "Anthropic"). */
const connectionName = (provider: string): string => PROVIDER_CONNECTIONS.find(d => d.id === provider)?.name ?? provider;
export interface LaneInputs {
  connections: ReadonlyArray<{ id: string; connected?: boolean; credentialPresent?: boolean; configComplete?: boolean }>;
  catalogs: Record<string, Array<{ id: string }> | undefined>;
}
/** The lanes remoteLaneAdmission admits, each with the model that would write and whether its provider is connected. */
export function buildLanes(inputs: LaneInputs, job?: Pick<HubJob, 'roles' | 'codeJob'>): LaneChoice[] {
  const enrolled = job?.codeJob?.remote?.environmentId;
  /* v6.8.8.4 Gate C (C4): first and the default, the CI lane. The job's own writer writes in the contained copy (no
     provider sandbox), and Ty's CI VM checks the pushed commit. Not offered once the job moved to a provider sandbox. */
  const writer = job?.roles.find(r => r.canWrite && r.kind !== 'lead') ?? job?.roles.find(r => r.canWrite);
  const ciReason = enrolled ? `This job is already enrolled with ${laneLabel(enrolled)}; that choice is one-way.` : !writer?.model ? 'No seat on this job can write the change.' : undefined;
  const ci: LaneChoice = { id: CI_MAC, label: CI_LANE_LABEL, enabled: !ciReason, ...(ciReason ? { reason: ciReason } : {}), ...(writer?.model ? { writer: { provider: String(writer.provider), model: writer.model } } : {}) };
  /* v6.8.8.5 session 4 (Gate D): an environment that can build (shell, Node, package install) but is not a lane is listed
     switched off with what it lacks, instead of being left out without a word. Cause: Antigravity was silently absent, so
     the sheet never said why a Gemini sandbox could not check the change. It stays a seat environment (Q13). */
  const notLanes: LaneChoice[] = registeredExecutionEnvironments()
    .filter(s => !isRemoteLaneEnvironment(s.id) && s.capabilities.shell && s.capabilities.node && s.capabilities.packageInstall)
    .map(s => { const gaps = environmentGaps(s), why = gaps.length ? `it has ${gaps.join(' and ')}` : `it lacks ${remoteLaneMissing(s.id).join(', ')}`;
      return { id: s.id, label: s.label, enabled: false, reason: `${s.label} can be a seat's environment but not a remote lane: ${why}.` }; });
  return [ci, ...REMOTE_LANE_ENVIRONMENTS.filter(id => remoteLaneMissing(id).length === 0).map(id => {
    const provider = executionEnvironmentSpec(id)!.provider, speaker = SPEAKER[provider] ?? provider;
    const conn = inputs.connections.find(c => c.id === provider);
    const usable = !!conn && (conn.connected ?? (!!conn.credentialPresent && conn.configComplete !== false));
    const seated = job?.roles.find(r => r.kind !== 'lead' && r.canWrite && registryKeyFor(r.provider) === provider) ?? (job?.roles.length === 1 && registryKeyFor(job.roles[0].provider) === provider ? job.roles[0] : undefined);
    const model = seated?.model ?? defaultTextModel(speaker, inputs.catalogs[speaker] ?? []);
    const reason = enrolled && enrolled !== id ? `This job is already enrolled with ${laneLabel(enrolled)}; that choice is one-way.`
      : !usable ? `${laneLabel(id)} needs a connected ${connectionName(provider)} account (Settings › Providers).`   // v6.8.8.5 session 4 (Gate D): any provider's name, not only OpenAI or Anthropic
        : !model ? `No ${connectionName(provider)} text model is available to do the writing.` : undefined;
    return { id, label: laneLabel(id), enabled: !reason, ...(reason ? { reason } : {}), ...(model ? { writer: { provider: speaker, model } } : {}) };
  }), ...notLanes];
}

/** What a checkpoint may change: the pack's ticked folders, and its top-level files by name. A checkpoint can only write
 *  inside the pack; hidden folders (credentials, workflows) and qualification evidence are never offered. */
export function allowedPathsOf(pack: Pick<Pack, 'folders' | 'entries'>): string[] {
  const folders = pack.folders.filter(f => f.ticked && f.path && !f.path.startsWith('.') && !f.path.startsWith('docs/qualification')).map(f => `${f.path.replace(/\/+$/, '')}/`);
  const top = pack.folders.some(f => f.ticked && !f.path) ? pack.entries.map(e => e.path).filter(p => !p.includes('/') && !p.startsWith('.')) : [];
  return [...new Set([...folders, ...top])].sort().slice(0, 100);
}
const packFacts = (view: PackView): BuildSheet['pack'] => ({ count: view.pack!.count, cap: view.pack!.cap.maxEntries, bytes: view.pack!.bytes, omit: [...(view.choice?.omit ?? [])].sort(), add: [...(view.choice?.add ?? [])].sort() });

export interface SheetFacts { /** Gate 7 corrective — the target branch and whether GitHub's tip of it is the staged copy's commit; Approve is blocked while it is not. */ base?: BaseCheck; ok: boolean; reason?: string; lanes: LaneChoice[]; pack?: Pack; view?: PackView; sheet?: BuildSheet; /** The checks offered as switches: the launcher's proposal for this copy, and any already chosen. */ scripts: string[]; /** v6.8.8.4 C4: the checks a provider-sandbox lane starts with when chosen on the sheet. */ proposedChecks?: string[]; confirmOnly: boolean }
/** Read what the sheet shows from the launcher and the job. Nothing is sent, enrolled or approved here. */
export async function loadSheetFacts(jobId: string, inputs: LaneInputs): Promise<SheetFacts> {
  const job = jobOf(jobId);
  const lanes = buildLanes(inputs, job);
  const none = (reason: string): SheetFacts => ({ ok: false, reason, lanes, scripts: [], confirmOnly: false });
  if (!job?.build) return none('This is not a repository job (it has no repository copy or ticket).');
  if (!job.codeJob?.staged) return none(job.codeJob?.staging?.error ?? 'The repository copy is still being staged.');
  let view: PackView, status: HealStatus;
  try { [view, status] = await Promise.all([loadPack(jobId), healStatus(jobId)]); } catch (e) { return none(`The local launcher is not reachable. ${message(e)}`); }
  if (!view.ok || !view.pack) return none(`The pack could not be read: ${view.error ?? 'no answer from the launcher'}.`);
  const available = (status.scripts?.scripts ?? []).filter(s => s.status === 'available').map(s => s.name);
  const prior = job.build.consent;
  const base = await checkBase(jobId);
  const lane = lanes.find(l => l.id === (prior?.environmentId ?? job.codeJob?.remote?.environmentId ?? CI_MAC) && l.enabled) ?? lanes.find(l => l.enabled && l.writer && job.roles.some(r => r.canWrite && r.provider === l.writer!.provider)) ?? lanes.find(l => l.enabled);
  if (!lane?.writer || !isSheetLaneId(lane.id)) return { ...none(lanes.map(l => l.reason).filter(Boolean).join(' ') || 'No provider can run a remote check.'), pack: view.pack, view };
  const environmentId = lane.id;
  // The CI lane runs the CI VM's own checks on the pushed commit: no scripts are chosen for it. The provider-sandbox lanes
  // keep their switches, so choosing one on the sheet offers its checks (proposedChecks) without reading the facts again.
  const ciLane = isCiMac(lane.id);
  const proposedChecks = (prior?.checks ?? job.codeJob.profile?.required ?? status.profile?.required ?? status.scripts?.proposal.required ?? []).filter(s => available.includes(s)).slice(0, 12);
  const checks = ciLane ? [] : proposedChecks;
  /* Offered as switches: what is chosen, then the launcher's proposal for this copy, then its other scripts, twelve at most. */
  const scripts = [...new Set([...proposedChecks, ...(status.scripts?.proposal.required ?? []), ...(status.scripts?.proposal.advisory ?? []), ...available])].filter(s => available.includes(s)).slice(0, 12);
  const target = job.settings.jobCeilingUsd > 0 ? job.settings.jobCeilingUsd : 5;
  const sheet: BuildSheet = {
    environmentId, writer: lane.writer, pack: packFacts(view), checks,
    allowedPaths: prior?.allowedPaths ?? allowedPathsOf(view.pack), spendLimitUsd: prior?.spendLimitUsd ?? target, hours: prior?.hours ?? GRANT_HOURS, dependencyChanges: prior?.dependencyChanges ?? false, target: base.branch ?? '',
    branch: job.build.grant?.branch ?? jobBranchFor(jobId, job.build.ticket.number),
  };
  /* A grant already exists (the plan changed, or the job was stopped and reopened): the grant is fixed, so the sheet restates it and only re-binds your approval to the plan now shown. */
  return { ok: true, lanes, pack: view.pack, view, sheet, scripts, proposedChecks, confirmOnly: !!job.build.grant, base };
}

function fnv(text: string): string {
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b + c, 0x85ebca6b) >>> 0; }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
/** One value for "exactly what the sheet shows", with the plan it was shown beside. */
export function sheetFingerprint(sheet: BuildSheet, planFp: string): string {
  return fnv(JSON.stringify([sheet.environmentId, sheet.writer.provider, sheet.writer.model, sheet.pack.count, sheet.pack.cap, sheet.pack.bytes, sheet.pack.omit, sheet.pack.add,
    [...sheet.checks].sort(), [...sheet.allowedPaths].sort(), sheet.spendLimitUsd, sheet.hours, sheet.dependencyChanges, sheet.target, fnv(planFp)]));
}
/** The plan the sheet is shown beside. The writer's seat is left out: choosing the provider on the sheet sets it. */
export function sheetPlanFingerprint(job: HubJob): string {
  return planFingerprint({ ...job, roles: job.roles.map(r => (r.canWrite ? { ...r, provider: 'writer' as never, model: 'writer' } : r)) });
}

/** The sheet as the owner holds it: what is shown, and the fingerprint they agreed to (null until they switch it on). */
export interface SheetState { sheet: BuildSheet; agreed: string | null }
export const openSheet = (sheet: BuildSheet): SheetState => ({ sheet, agreed: null });
export const agreeSheet = (s: SheetState, job: HubJob): SheetState => ({ ...s, agreed: sheetFingerprint(s.sheet, sheetPlanFingerprint(job)) });
export const disagreeSheet = (s: SheetState): SheetState => ({ ...s, agreed: null });
/** Any change to what is shown clears the approval: the provider, the pack, the checks, the limit. */
export const changeSheet = (s: SheetState, patch: Partial<BuildSheet>): SheetState => ({ sheet: { ...s.sheet, ...patch }, agreed: null });
/** v6.8.8.4 C4: choosing the CI lane clears the scripts (the CI VM runs its own); choosing a provider sandbox starts from the proposal. */
export const chooseLane = (s: SheetState, lane: LaneChoice, proposedChecks: readonly string[] = []): SheetState => (lane.enabled && lane.writer && isSheetLaneId(lane.id)
  ? changeSheet(s, { environmentId: lane.id, writer: lane.writer, checks: isCiMac(lane.id) ? [] : s.sheet.checks.length ? s.sheet.checks : [...proposedChecks] }) : s);
export const sheetPack = (s: SheetState, view: PackView): SheetState => (view.ok && view.pack ? changeSheet(s, { pack: packFacts(view), allowedPaths: allowedPathsOf(view.pack) }) : s);
export const isAgreed = (s: SheetState, job: HubJob): boolean => !!s.agreed && s.agreed === sheetFingerprint(s.sheet, sheetPlanFingerprint(job));

/** The sheet's sentences. One place, so the screen and the tests read the same words. */
export function sheetLines(sheet: BuildSheet, pack?: Pack, unknownAllowed = false): { target: string; provider: string; pack: string; retention: string; checks: string; paths: string; spend: string; send: string; dialogs: string } {
  const paths = `A checkpoint may change files under: ${sheet.allowedPaths.join(' ') || 'nothing'}.${sheet.dependencyChanges ? ' Dependency and build files are allowed.' : ' Dependency and build files (package.json, the lockfile, scripts/, server/, build configs) are refused.'}`;
  const toTarget = sheet.target ? ` (${sheet.target})` : '';
  /* v6.8.8.4 Gate C (C4): the CI lane, in its own words. Gate E (E1): this lane sends no pack. The change is pushed as
     commits to the job's own branch on top of the commit it was staged from, so the remote transfer limit does not apply;
     the folder list there says only what a checkpoint may change. */
  if (isCiMac(sheet.environmentId)) return {
    target: sheet.target ? `The draft pull request will target ${sheet.target}, the branch this job's copy was made from.` : 'There is no branch a draft pull request could target yet.',
    provider: `${CI_LANE_LABEL} · ${sheet.writer.model} writes in this job's contained copy`,
    pack: `Only the change is pushed: commits to ${sheet.branch ?? "this job's own branch"} on GitHub, on top of the commit this job was staged from. Nothing else of the copy leaves this Mac, and no provider sandbox receives it, so the remote transfer limit does not apply. Your sandbox CI VM checks each pushed commit.`,
    retention: "Nothing goes to a provider sandbox. The writer's provider sees the files it reads, as in any Hub job. The candidate goes to the job's own branch on GitHub, where your sandbox CI VM checks it.",
    checks: 'Your sandbox CI VM checks the pushed commit with its own steps. The draft pull request is offered only when that run is green for exactly that commit; a green run with steps that did not run says which.',
    paths,
    /* v6.8.8.5 Gate L: the same true thing as the job's Spending row (hubJobLimits.spendLine after Go). */
    spend: unknownAllowed
      ? `Spend limit ${usd(sheet.spendLimitUsd)}: an alert only, because this job allows seats with unknown prices, so no hard stop can be kept. Recorded on the grant, which ends after ${sheet.hours} hours.`
      : `Spend limit ${usd(sheet.spendLimitUsd)}: the job stops before passing it. Recorded on the grant, which ends after ${sheet.hours} hours.`,
    send: "I approve LocAI pushing this job's candidate to its own branch on GitHub, as work in progress, for the CI Mac to check. Nothing of this job runs on this Mac: it was latched when it was staged.",
    dialogs: `After you approve, macOS shows the publishing grant for your approval. When sandbox CI is green for the pushed commit, macOS shows the draft pull request's title, body and target${toTarget}. LocAI opens drafts only: it never merges and never closes an issue.`,
  };
  return {
    target: sheet.target ? `The draft pull request will target ${sheet.target}, the branch this job's copy was made from.` : 'There is no branch a draft pull request could target yet.',
    provider: `${laneLabel(sheet.environmentId)} runs it · ${sheet.writer.model} writes`,
    pack: pack ? packCountLine(pack) : `${sheet.pack.count.toLocaleString('en-US')} of ${sheet.pack.cap.toLocaleString('en-US')} entries`,
    retention: laneRetentionLine(sheet.environmentId),
    checks: sheet.checks.length ? `Each remote check runs: ${sheet.checks.join(', ')}` : 'Choose at least one check: a remote check with nothing to run proves nothing.',
    paths,
    spend: `Spend limit ${usd(sheet.spendLimitUsd)}, recorded on the grant, which ends after ${sheet.hours} hours. Provider-side limits are best effort, not a hard cap: approving also approves hosted runtime whose price LocAI cannot bound in advance.`,
    send: `I approve sending the ticked folders of this job's copy to ${laneLabel(sheet.environmentId)}. Never sent: .git, credential files, qualification evidence, archives, owner evidence and attachments. One-way: after this, LocAI refuses to run this job's code on this Mac.`,
    dialogs: `After you approve, macOS shows the publishing grant for your approval. When the job's last remote check passes, macOS shows the draft pull request's title, body and target${toTarget}. LocAI opens drafts only: it never merges and never closes an issue.`,
  };
}

/** v6.8.8.4 Gate E (E1): why Approve is off, or null. One place for the button and approveBuild. The CI lane chooses no
 *  scripts (the CI VM runs its own steps) and sends no pack, so neither the check count nor the transfer limit applies there. */
export function sheetApproveBlock(sheet: BuildSheet, opts: { agreed: boolean; baseOk: boolean; baseLine?: string; overCap?: boolean }): string | null {
  const ci = isCiMac(sheet.environmentId);
  if (!opts.baseOk) return opts.baseLine ?? 'There is no branch a draft pull request could target yet.';
  if (!ci && !sheet.checks.length) return 'Choose at least one check for the remote gate.';
  if (!sheet.allowedPaths.length) return 'Nothing is ticked that a checkpoint could change.';
  if (!ci && opts.overCap) return 'The pack is over the limit. Untick a folder first.';
  if (!opts.agreed) return 'Switch on “I approve exactly what this sheet shows” first.';
  return null;
}

/** Why Go must show the sheet first, or null. Asked only when a fresh approval is being given. */
/* v6.8.8.4 Gate D (Checkpoint 2: both Go buttons read "Go · est $0.24" and Ty read the first press as spending). On a
   repository job whose sheet is not approved yet, the first press opens the sheet and spends nothing (hubCommands.go
   returns needsBuildConsent): the button says that. Its estimate is on the sheet, beside the limit you approve. */
export const SHEET_FIRST_LABEL = 'Open the sheet · nothing is spent yet';
export const SHEET_FIRST_TITLE = 'Opens the sheet: the commit it builds on, what leaves this Mac, who checks it and the limit. Nothing is sent, pushed or spent until you approve it there.';
export const opensSheetFirst = (job: HubJob): boolean => !!job.build && !!job.codeJob?.staged && !!buildConsentNeeded(job);
export function buildConsentNeeded(job: HubJob): string | null {
  if (!job.build) return null;
  if (!job.codeJob?.staged) return job.codeJob?.staging?.error ?? 'The repository copy is still being staged.';
  const c = job.build.consent;
  if (!c || !job.build.grant) return 'Approve what leaves this Mac first: the provider, the pack, what the provider keeps and the spend limit.';
  if (c.planFingerprint !== sheetPlanFingerprint(job)) return 'The plan changed after you approved what leaves this Mac. Look at the sheet again.';
  return null;
}

/**
 * Approve the sheet: bind the approval, then do the separate steps it replaces, in order. Each step that touches another
 * system says so in the conversation. The publishing grant's native macOS dialog is raised by the launcher inside
 * `authorize`; a refusal leaves no branch and no pull request.
 */
export async function approveBuild(jobId: string, state: SheetState): Promise<{ ok: boolean; reason?: string }> {
  const job = jobOf(jobId);
  const refuse = (reason: string, kind: BuildEventKind = 'problem') => { if (jobOf(jobId)?.build) note(jobId, { kind, text: reason, ok: false }); return { ok: false, reason }; };
  if (!job?.build) return { ok: false, reason: 'This is not a repository job (it has no repository copy or ticket).' };
  if (isJobBusy(jobId)) return { ok: false, reason: 'The job is already working.' };
  if (!job.codeJob?.staged) return { ok: false, reason: 'The repository copy is not staged yet.' };
  const sheet = state.sheet, planFp = sheetPlanFingerprint(job);
  if (!state.agreed || state.agreed !== sheetFingerprint(sheet, planFp)) return { ok: false, reason: 'What the sheet shows changed after you approved it. Read it again and approve what is shown now.' };
  const ci = isCiMac(sheet.environmentId);
  const blocked = sheetApproveBlock(sheet, { agreed: true, baseOk: true });
  if (blocked) return { ok: false, reason: blocked };
  /* A provider sandbox receives the pack: the launcher's own answer for what would be sent, read again now, and the
     approval covers that and nothing else. The CI lane sends no pack (v6.8.8.4 Gate E, E1): only the change is pushed. */
  let sent: Pack | undefined;
  if (!ci) {
    const view = await loadPack(jobId);
    if (!view.ok || !view.pack) return { ok: false, reason: `The pack could not be read: ${view.error ?? 'no answer from the launcher'}.` };
    const overCap = sheetApproveBlock(sheet, { agreed: true, baseOk: true, overCap: view.pack.overCap });
    if (overCap) return { ok: false, reason: overCap };
    if (JSON.stringify(packFacts(view)) !== JSON.stringify(sheet.pack)) return { ok: false, reason: `What would be sent changed after you approved it (now ${packCountLine(view.pack)}). Read the sheet again.` };
    sent = view.pack;
  }
  /* The target branch must be on GitHub at the staged copy's commit, read again now. */
  const base = await checkBase(jobId);
  if (!base.ok || !base.branch) return { ok: false, reason: base.line };
  if (base.branch !== sheet.target) return { ok: false, reason: `The branch changed after you approved (the sheet showed ${sheet.target || 'no branch'}, it is now ${base.branch}). Read the sheet again.` };
  const enrolled = job.codeJob.remote?.environmentId;
  if (enrolled && enrolled !== sheet.environmentId) return { ok: false, reason: `This job is already enrolled with ${laneLabel(enrolled)}; that choice is one-way.` };
  const lineSet = sheetLines(sheet, sent, !!job.settings.allowUnknownSpend);
  let consent = { ...sheet, fingerprint: state.agreed, planFingerprint: planFp, approvedAt: Date.now() };

  if (job.build.grant) {
    /* The grant is fixed and already approved in its own dialog; only the plan it runs under is new. */
    if (job.build.consent && (['environmentId', 'checks', 'allowedPaths', 'spendLimitUsd', 'dependencyChanges'] as const).some(k => JSON.stringify(job.build!.consent![k]) !== JSON.stringify(sheet[k])))
      return { ok: false, reason: 'The publishing grant for this job is already fixed. To change the provider, the checks, the paths or the limit, start a new job from the ticket.' };
    note(jobId, { kind: 'consent', text: `You approved the changed plan under the same grant. ${lineSet.provider}. ${endStop(lineSet.pack)}`, ok: true }, { consent });
    return { ok: true };
  }

  /* v6.8.8.5 Gate L (L2): the sheet's spend limit is the job's spend limit, a stop, enforced as shown (before, it was only
     recorded on the grant while the job ran on an Advisory target). */
  const limitSet = updateJobLimit(jobId, 'jobCeilingUsd', sheet.spendLimitUsd);
  if (!limitSet.ok) return refuse(`The spend limit could not be set: ${limitSet.error}. Nothing was sent.`);
  /* Setting the limit sets each seat's wallet to it (what the sheet's Limits row says), and the wallets are part of the plan
     the approval binds: the approval binds the plan as it now stands, which is exactly what the sheet showed. */
  const boundFp = sheetPlanFingerprint(jobOf(jobId) ?? job);
  consent = { ...consent, planFingerprint: boundFp };
  /* The provider shown is the provider that writes: seat the writer on it before the plan is approved. (The CI lane keeps
     the job's own writer, in the contained copy on this Mac's Hub, and needs no environment.) */
  if (ci) {
    note(jobId, { kind: 'consent', text: `You approved: ${lineSet.provider}. ${endStop(lineSet.pack)} ${lineSet.checks} Spend limit ${usd(sheet.spendLimitUsd)}.`, ok: true }, { consent });
    patchJob(jobId, j => ({ codeJob: { ...j.codeJob!, lane: 'ci-verified' } }));
    return grantFor(jobId, jobOf(jobId) ?? job, sheet, base.head, boundFp, ci, refuse);
  }
  const provider = executionEnvironmentSpec(sheet.environmentId)!.provider;
  patchJob(jobId, j => ({
    roles: j.roles.map((r: HubRole) => (r.canWrite && (r.kind !== 'lead' || j.roles.length === 1) && registryKeyFor(r.provider) !== provider ? { ...r, provider: sheet.writer.provider as HubRole['provider'], model: sheet.writer.model } : r)),
    settings: { ...j.settings, execution: { ...j.settings.execution, environmentId: sheet.environmentId, allowUnknownCost: true } },
  }));
  note(jobId, { kind: 'consent', text: `You approved: ${lineSet.provider}. ${endStop(lineSet.pack)} ${lineSet.checks}. Spend limit ${usd(sheet.spendLimitUsd)}.`, ok: true }, { consent });

  try {
    const profile = await healApproveProfile(jobId, sheet.checks, []);
    if (!profile.ok) return refuse(`The checks could not be set: ${(profile.problems ?? []).join(' ') || 'the launcher refused them'}. Nothing was sent.`);
    patchJob(jobId, j => ({ codeJob: { ...j.codeJob!, profile: { required: sheet.checks, advisory: [], approvedAt: Date.now(), networkPolicy: 'offline' } } }));
  } catch (e) { return refuse(`The checks could not be set: ${message(e)}. Nothing was sent.`); }

  if (!enrolled) {
    const lane = await setCodeJobRemoteLane(jobId, { environmentId: sheet.environmentId as RemoteLaneEnvironment, scripts: sheet.checks, sourceEgressApproved: true, issue: job.build.ticket.number || null }).catch(e => ({ ok: false, error: message(e) }));
    if (!lane.ok) return refuse(`${laneLabel(sheet.environmentId)} could not be enrolled: ${lane.error ?? 'refused'}. Nothing was sent.`);
  }
  return grantFor(jobId, jobOf(jobId) ?? job, sheet, base.head, boundFp, ci, refuse);
}
/** The publishing grant, raised by the launcher in its macOS dialog. A refused or cancelled grant changes nothing on the job. */
async function grantFor(jobId: string, job: HubJob, sheet: BuildSheet, baseHead: string, planFp: string, ci: boolean, refuse: (reason: string, kind?: BuildEventKind) => { ok: boolean; reason?: string }): Promise<{ ok: boolean; reason?: string }> {
  const current = jobOf(jobId) ?? job, issue = job.build!.ticket.number || null;
  try {
    const expiresAt = Date.now() + Math.min(24, Math.max(1, sheet.hours)) * 3600000 - 60000;
    const grant = await githubPublisherAction<{ branch?: string; authorization?: { branch?: string } }>({
      action: 'authorize', jobId, repository: GITHUB_REPOSITORY, mode: 'checkpoints', ownerApproved: true, issue, baseSHA: baseHead,
      allowedPaths: sheet.allowedPaths, spendLimitUSD: sheet.spendLimitUsd, dependencyChanges: sheet.dependencyChanges, expiresAt,
      ...(ci ? { egress: 'github-source-only' } : { scripts: sheet.checks, egress: 'remote-provider-source', environmentId: sheet.environmentId }),
      contract: grantContract({ ...current, build: job.build }, planFp),
      /* v6.8.8.5 Gate A (A7): the checks this kind of change requires on the CI Mac, bound to the grant. */
      ...(ci ? { requiredChecks: requiredChecksFor(job) } : {}),
    });
    const branch = grant?.branch ?? grant?.authorization?.branch ?? jobBranchFor(jobId, issue);
    note(jobId, { kind: 'grant', text: `Publishing grant approved in the macOS dialog. ${ci ? 'Work-in-progress checkpoints for the CI Mac push' : 'Passed remote checks push'} to ${branch} only, until ${new Date(expiresAt).toLocaleTimeString()}.`, ok: true }, { grant: { at: Date.now(), branch, expiresAt } });
  } catch (e) {
    /* v6.8.8.4 session 5 (G1): a reply lost after the dialog is not a refusal. Unless the publisher said why it refused,
       read what it holds: the grant Ty approved is adopted (nothing is asked again); anything else is reported as before. */
    if (!(e instanceof GitHubClientError && (e.reason || e.code === 'forbidden'))) {
      try {
        const rec = await publisherRecord(jobId);
        if (rec?.authorization) {
          const found = adoptGrant(jobId, rec, 'The publisher\'s reply was lost after the dialog.');
          if (found === 'restored' || found === 'kept') return { ok: true };
          return { ok: false, reason: 'The publisher holds a grant for this job with different terms. It is not used: read the sheet again.' };
        }
      } catch { /* the publisher cannot be read either: reported as not approved, below */ }
    }
    return refuse(`The publishing grant was not approved: ${refusalSentence(e)} Nothing was published: no branch and no pull request exist for this job, and no code was sent. Press Go to be asked again.`, 'grant-refused');
  }
  return { ok: true };
}

/**
 * v6.8.8.5 session 3 (Gate 0.5) — renew a job's publishing grant: the same job, branch and terms, a new end, asked in the
 * macOS dialog (the publisher's `renew`). A job whose grant ended can then push to its own branch again and finish. Its
 * length is the sheet's (8 hours unless Ty chose otherwise), from now.
 */
export async function renewGrant(jobId: string): Promise<{ ok: boolean; reason?: string }> {
  const job = jobOf(jobId);
  if (!job?.build?.grant) return { ok: false, reason: 'This job has no publishing grant to renew.' };
  const hours = Math.min(24, Math.max(1, job.build.consent?.hours ?? GRANT_HOURS));
  const expiresAt = Date.now() + hours * 3600000 - 60000;
  try {
    const a = await githubPublisherAction<{ branch?: string; expiresAt?: number }>({ action: 'renew', jobId, ownerApproved: true, expiresAt });
    const branch = a?.branch ?? job.build.grant.branch, until = a?.expiresAt ?? expiresAt;
    note(jobId, { kind: 'grant', ok: true, text: `Publishing grant renewed in the macOS dialog: the same terms, ${branch} only, until ${new Date(until).toLocaleString()}.` }, { grant: { at: Date.now(), branch, expiresAt: until } });
    return { ok: true };
  } catch (e) {
    const reason = `The publishing grant was not renewed: ${refusalSentence(e)}`;
    note(jobId, { kind: 'problem', ok: false, text: reason });
    return { ok: false, reason };
  }
}

// ── v6.8.8.4 session 5 (G1): reopening recovers the job ────────────────────────────────────────────────────────────────
//
// The CI wait (about 25 minutes on Ty's VM) lives in the page's memory, and so does the reply to the grant. Closing the
// page, or losing the reply after the macOS dialog, used to strand the job: no CI receipt was ever recorded for it, and a
// second Approve met ALREADY_GRANTED. The publisher keeps the truth on disk and answers a read-only `status`: the grant
// (its terms), the commits it pushed and the head. On reopening a job, and after an uncertain reply, the page reads it:
//   · the grant is matched to what Ty approved on the sheet (lane, base commit, paths, spend limit, dependency changes, the
//     contract with the plan, not expired, not revoked). A match restores it; different terms send the job back to the
//     sheet, said as such, with nothing published under it here;
//   · the push and the CI run are matched by commit: the publisher's head is the last commit it pushed, and its CI run is
//     read for exactly that commit. A finished run is recorded on the job like any other;
//   · the next valid step is offered: the task's checks run again (no writer call: the same gate returns the commit it
//     already pushed, so nothing new is pushed), then the checker, then the draft.

/** The publisher's journal for a job, as `status` returns it (read only). */
export interface PublisherRecord {
  authorization?: { jobId?: string; branch: string; baseSHA: string; lane?: string; issue?: number | null; allowedPaths: string[]; spendLimitUSD: number; dependencyChanges?: boolean; expiresAt: number; contract: string };
  head?: string;
  publications?: Array<{ gate: string; sha: string; wip?: boolean; state?: string }>;
  pending?: { gate: string; sha?: string } | null;
  revoked?: boolean;
}

/** The contract the grant carries: the job's name, its ticket, its goal and the plan Ty approved. One place for the grant
 *  request and for matching a grant found on reopening. */
export function grantContract(job: Pick<HubJob, 'name' | 'goal' | 'planText'> & { build?: { ticket: { number: number; title: string } } }, planFp: string): string {
  const issue = job.build?.ticket.number || null;
  return `${job.name}\n\n${issue ? `Issue #${issue}: ${job.build!.ticket.title}` : 'No ticket'}\n\n${job.goal}\n\nPlan ${fnv(planFp)}\n${job.planText ?? ''}`.slice(0, 120000);
}

/** The terms that differ between a grant on record and what Ty approved, by name. Empty: it is the grant he approved. */
export function grantTermsDiffer(rec: NonNullable<PublisherRecord['authorization']>, want: { ci: boolean; baseHead: string; sheet: Pick<BuildSheet, 'allowedPaths' | 'spendLimitUsd' | 'dependencyChanges' | 'environmentId'>; contract: string; issue: number | null }, now = Date.now()): string[] {
  const out: string[] = [];
  if ((rec.lane ?? 'local') !== (want.ci ? CI_LANE : 'remote-verified')) out.push('lane');
  if (rec.baseSHA !== want.baseHead) out.push('base commit');
  if (JSON.stringify(rec.allowedPaths) !== JSON.stringify(want.sheet.allowedPaths)) out.push('paths');
  if (rec.spendLimitUSD !== want.sheet.spendLimitUsd) out.push('spend limit');
  if (!!rec.dependencyChanges !== !!want.sheet.dependencyChanges) out.push('dependency changes');
  if ((rec.issue ?? null) !== want.issue) out.push('ticket');
  if (rec.contract !== want.contract) out.push('plan');
  if (!(rec.expiresAt > now)) out.push('expired');
  return out;
}

/** Read the publisher's record for a job. `null` when it holds none; throws when it cannot be read. */
export async function publisherRecord(jobId: string): Promise<PublisherRecord | null> {
  return await githubPublisherAction<PublisherRecord | null>({ action: 'status', jobId });
}

/** What reopening found and what to do next. */
export interface BuildRecovery { grant: 'none' | 'kept' | 'restored' | 'different' | 'unread'; pushed: string | null; ci?: CiVerdict; next: 'none' | 'recheck' | 'draft' | 'sheet'; taskId?: string; line: string }

/** Match a grant on record to the approved sheet; restore it on the job when it matches. */
function adoptGrant(jobId: string, rec: PublisherRecord, how: string): 'kept' | 'restored' | 'different' | 'none' {
  const job = jobOf(jobId);
  const a = rec.authorization;
  if (!job?.build || !a) return 'none';
  if (job.build.grant) return 'kept';
  const consent = job.build.consent;
  if (rec.revoked || !consent || !job.build.base) {
    note(jobId, { kind: 'problem', ok: false, text: `The publisher holds a${rec.revoked ? ' revoked' : ''} grant for this job that this page has no approved sheet for. Nothing was published under it here. Read the sheet again.` });
    return 'different';
  }
  const ci = isCiMac(consent.environmentId);
  const differ = grantTermsDiffer(a, { ci, baseHead: job.build.base.head, sheet: consent, contract: grantContract(job, consent.planFingerprint), issue: job.build.ticket.number || null });
  if (differ.length) {
    note(jobId, { kind: 'problem', ok: false, text: `The publisher holds a grant for this job with different terms (${differ.join(', ')}). It is not used here: read the sheet again.` }, { consent: undefined });
    return 'different';
  }
  if (ci) patchJob(jobId, j => ({ codeJob: { ...j.codeJob!, lane: CI_LANE } }));
  note(jobId, { kind: 'grant', ok: true, text: `${how} The publisher holds the grant you approved in the macOS dialog: ${ci ? 'work-in-progress checkpoints for the CI Mac push' : 'passed remote checks push'} to ${a.branch} only, until ${new Date(a.expiresAt).toLocaleTimeString()}. Nothing was asked again.` }, { grant: { at: Date.now(), branch: a.branch, expiresAt: a.expiresAt } });
  return 'restored';
}

/** Reopening a repository job: read what the publisher holds and bring the job back to it (see above). Read only, apart
 *  from recording a grant that matches and a CI run that finished for the pushed commit. Never runs a writer or pushes. */
export async function recoverBuild(jobId: string): Promise<BuildRecovery> {
  const job = jobOf(jobId);
  const none = (line = ''): BuildRecovery => ({ grant: jobOf(jobId)?.build?.grant ? 'kept' : 'none', pushed: null, next: 'none', line });
  if (!job?.build || !job.codeJob?.staged) return none();
  if (isJobBusy(jobId)) return none('The job is working.');
  let rec: PublisherRecord | null;
  try { rec = await publisherRecord(jobId); }
  catch (e) { return { grant: 'unread', pushed: null, next: 'none', line: `What the publisher holds for this job could not be read: ${refusalSentence(e)}` }; }
  if (!rec?.authorization) return none();
  const grant = adoptGrant(jobId, rec, 'Reopened.');
  if (grant === 'different') return { grant, pushed: null, next: 'sheet', line: 'The publisher holds a grant for this job with different terms. Read the sheet again.' };
  if (grant === 'none') return none();
  const a = rec.authorization, pushed = rec.head && rec.head !== a.baseSHA ? rec.head : null;
  /* v6.8.8.5 session 2 (Gate R, R5): a pushed job whose grant has ended says so on reopening, and nothing is rechecked. */
  const ended = publishingEnded(jobOf(jobId)!);
  if (ended) return { grant, pushed, next: 'none', line: ended };
  if (!pushed || jobOf(jobId)?.codeJob?.lane !== CI_LANE) return { grant, pushed, next: 'none', line: pushed ? `The publisher pushed ${pushed.slice(0, 10)} to ${a.branch}.` : 'Nothing has been pushed yet.' };
  /* The CI run for exactly the pushed commit: recorded when it has finished, like any other. */
  let verdict: CiVerdict | undefined;
  const known = jobOf(jobId)!.build!.receipts.filter(r => r.ci && r.sha === pushed).at(-1);
  if (known?.ci) verdict = ciVerdict({ state: known.ci.state as CiRun['state'], evidence: known.ci.evidence, checks: known.ci.checks, required: known.ci.required });
  else {
    try {
      const run = await githubPublisherAction<CiRun>({ action: 'ci-run', jobId });
      if (run?.sha === pushed) { verdict = ciVerdict(run); if (run.state === 'green' || run.state === 'red' || run.state === 'cancelled') recordCiRun(jobId, run); }
    } catch { /* not read now; the recheck reads it again */ }
  }
  const now = jobOf(jobId)!;
  if (now.build!.pr) return { grant, pushed, ci: verdict, next: 'none', line: `The draft pull request #${now.build!.pr.number} exists.` };
  /* The task whose check was cut off: its checks run again on the saved change. The same gate returns the commit already
     pushed, so nothing is written or pushed again; the CI read, then the checker, then the draft follow as before. */
  /* Session 3 (Gate 0.1): a task whose last report names what remains is not finished writing: it continues from its notes
     (the job's Continue), never rechecked as if its change were done. */
  const task = now.tasks.find(t => isCodeChangeProducer(now, t) && t.status !== 'done' && (t.attempts ?? 0) > 0 && !t.turnCarry);
  const ciLine = verdict === 'running' || verdict === 'none' || !verdict ? `Sandbox CI for ${pushed.slice(0, 10)} has not finished yet.` : `Sandbox CI for ${pushed.slice(0, 10)}: ${verdict}.`;
  if (task) return { grant, pushed, ci: verdict, next: 'recheck', taskId: task.id, line: `Reopened at ${pushed.slice(0, 10)} on ${a.branch}. ${ciLine} Continue: the checks run again on the pushed commit (no new writing, nothing pushed again).` };
  if (draftPrOffer(now).enabled) return { grant, pushed, ci: verdict, next: 'draft', line: `${ciLine} The draft pull request can be opened.` };
  return { grant, pushed, ci: verdict, next: 'none', line: ciLine };
}


// ── 3. What happened, in order ─────────────────────────────────────────────────────────────────────────────────────

const receiptOf = (c: NonNullable<RemoteLaneStatus['checkpoints']>[number], scripts: string[]): BuildReceipt => ({
  gate: c.gate, at: c.at, passed: c.passed, wip: !!c.wip, applied: c.applied !== false, scripts: c.checks?.scripts ?? scripts,
  checksPassed: c.checks?.passed ?? (c.passed ? scripts.length : 0), checksFailed: c.checks?.failed ?? 0, changed: c.changed ?? 0, publication: c.publication?.state ?? 'not published', ...(c.publication?.sha ? { sha: c.publication.sha } : {}),
});
export function receiptLine(r: BuildReceipt): string {
  const ran = r.scripts.length ? r.scripts.join(', ') : 'no declared check';
  const verdict = !r.applied ? 'refused: the returned files did not match what the remote check verified' : r.wip ? 'incomplete (work in progress)' : r.passed ? 'passed' : 'failed';
  return `Remote check ${r.gate}: ran ${ran}; ${verdict} (${r.checksPassed} passed, ${r.checksFailed} failed); ${r.changed} file${r.changed === 1 ? '' : 's'} changed; ${r.publication === 'pushed' ? `pushed${r.sha ? ` as ${r.sha.slice(0, 10)}` : ''}` : `not pushed (${r.publication})`}.`;
}

/** Read the launcher's receipts for this job and record the new ones, in the order they were ingested. */
export async function recordRemoteReceipts(jobId: string): Promise<BuildReceipt[]> {
  const job = jobOf(jobId);
  if (!job?.build || job.codeJob?.lane !== 'remote-verified') return [];
  let status: RemoteLaneStatus;
  try { status = await healRemoteStatus(jobId); } catch { return job.build.receipts; }
  const scripts = job.codeJob.remote?.scripts ?? [];
  const all = (status.checkpoints ?? []).map(c => receiptOf(c, status.transfers?.[c.gate]?.scripts ?? scripts)).sort((a, b) => a.at - b.at);
  const known = new Map(job.build.receipts.map(r => [`${r.gate}:${r.at}`, r]));
  for (const r of all) {
    const old = known.get(`${r.gate}:${r.at}`);
    if (old && old.publication === r.publication) continue;
    note(jobId, { kind: 'receipt', gate: r.gate, ok: r.passed && r.applied && !r.wip, text: receiptLine(r) }, { receipts: all });
  }
  return all;
}

/** The diff summary: files changed, lines added and removed, read from the launcher's diff of the copy against its base. */
export async function recordDiffSummary(jobId: string): Promise<HubBuildRecord['diff'] | undefined> {
  const job = jobOf(jobId);
  if (!job?.build) return undefined;
  let d: Awaited<ReturnType<typeof healDiff>>;
  try { d = await healDiff(jobId); } catch { return job.build.diff; }
  if (!d.ok || !d.totals) return job.build.diff;
  const diff = { at: Date.now(), files: d.totals.files, added: d.totals.adds, removed: d.totals.dels };
  if (job.build.diff && job.build.diff.files === diff.files && job.build.diff.added === diff.added && job.build.diff.removed === diff.removed) return job.build.diff;
  note(jobId, { kind: 'diff', ok: true, text: `Diff: ${diff.files} file${diff.files === 1 ? '' : 's'} changed, ${diff.added} line${diff.added === 1 ? '' : 's'} added, ${diff.removed} removed.` }, { diff });
  return diff;
}

interface PrPreview { previewId: string; title: string; body: string; target: string }
interface PrResult { number?: number; url?: string; html_url?: string; status?: string; draft?: boolean; mergeable?: boolean | null }
/** May a draft PR be opened now, and why not. */
export function draftPrOffer(job: HubJob | undefined): { enabled: boolean; reason?: string; /** v6.8.8.4 G5: the summary's first line */ summary?: string; /** set when the draft is offered but not ready */ caveat?: string } {
  const b = job?.build;
  if (!b) return { enabled: false, reason: 'This is not a repository job (it has no repository copy or ticket).' };
  if (b.pr) return { enabled: false, reason: 'The draft pull request already exists.' };
  if (!b.grant) return { enabled: false, reason: 'There is no publishing grant for this job yet.' };
  if (isJobBusy(job!.id)) return { enabled: false, reason: 'The job is still working.' };
  /* v6.8.8.5 Gate L (L5): nothing was pushed, so there is no draft. */
  if (noChangeTask(job)) return { enabled: false, reason: 'The writer made no change, so there is nothing to open. Close the job as nothing to change, or send it back to the writer.' };
  const last = b.receipts.at(-1);
  // v6.8.8.4 Gate C (C4): the CI lane — offered only when Ty's CI run is green for the pushed commit (the publisher reads it again).
  if (job!.codeJob?.lane === CI_LANE) {
    if (!last?.ci) return { enabled: false, reason: 'No sandbox CI run has finished for this job yet.' };
    const run: CiRun = { state: last.ci.state as CiRun['state'], sha: last.sha ?? null, notRun: last.ci.notRun, failed: last.ci.failed, evidence: last.ci.evidence, evidenceCode: last.ci.evidenceCode, checks: last.ci.checks };
    if (ciVerdict(run) !== 'green' || last.publication !== 'pushed') return { enabled: false, reason: ciRunLine(run) };
    /* v6.8.8.4 session 5 (G5): the checker's verdict is read here. A blocking or missing review may still be offered as a
       draft, and says so; "ready" is only for a candidate whose required checks all passed. */
    const s = candidateSummary(job!);
    return s.ready ? { enabled: true, summary: s.headline } : { enabled: true, summary: s.headline, caveat: s.headline };
  }
  if (!last) return { enabled: false, reason: 'No remote check has returned yet.' };
  if (!(last.passed && last.applied && !last.wip && last.publication === 'pushed')) return { enabled: false, reason: 'The last remote check did not pass and push, so there is nothing to propose.' };
  return { enabled: true };
}

/**
 * Open the DRAFT pull request for the job's branch, targeting the branch the staged copy was made from. The launcher shows the exact title and body in its
 * native macOS dialog; refusing it opens nothing. The ticket moves to Review once the draft exists.
 */
export async function openDraftPr(jobId: string): Promise<{ ok: boolean; reason?: string; url?: string }> {
  const job = jobOf(jobId), offer = draftPrOffer(job);
  if (!job?.build || !offer.enabled) return { ok: false, reason: offer.reason };
  const b = job.build;
  /* The target is the branch you approved on the sheet; GitHub's tip of it must still be the copy's commit. */
  const target = b.consent?.target || b.base?.branch || '';
  /* v6.8.8.5 session 4 (Gate F1): a target that only moved forward does not cancel the draft (draftBaseCheck). */
  const read = await readBaseAndRecord(jobId);
  const base = draftBaseCheck(read.recorded, read.now, read.problem);
  if (!target || !base.ok || base.branch !== target) { const reason = `The draft pull request was not prepared. ${!target ? 'No target branch is recorded for this job.' : base.ok ? `The folder is on ${base.branch}, not ${target}.` : base.line}`; note(jobId, { kind: 'pr-refused', text: reason, ok: false }); return { ok: false, reason }; }
  let preview: PrPreview;
  /* v6.8.8.4 session 5 (G5): the one summary of the candidate, built once here; the publisher puts the same text in the pull
     request body (and so in its macOS dialog), and refuses it unless it names the commit on the job branch. */
  const moved = base.moved;
  if (moved) note(jobId, { kind: 'base', ok: true, text: base.line });
  /* v6.8.8.5 session 4 (Gate F1): a draft needs a live grant. A finished job's grant has usually ended by the time Ty opens
     the draft (the publisher then refused with "no valid publishing grant… Press Go", and a finished job has no Go), so the
     renewal's macOS dialog is asked first, then the draft's. */
  if (b.grant && b.grant.expiresAt <= Date.now() + GRANT_RENEW_MARGIN_MS) {
    const renewed = await renewGrant(jobId);
    if (!renewed.ok) { const reason = `The draft pull request was not prepared: ${renewed.reason ?? 'the publishing grant was not renewed.'}`; note(jobId, { kind: 'pr-refused', text: reason, ok: false }); return { ok: false, reason }; }
  }
  const summary = candidateSummaryText(candidateSummary(job, moved ? { moved } : {}));
  note(jobId, { kind: 'review', ok: candidateSummary(job, moved ? { moved } : {}).ready, text: summary });
  try { preview = await githubPublisherAction<PrPreview>({ action: 'preview-pr', jobId, target, title: b.ticket.title.slice(0, 200), summary }); }
  catch (e) { const reason = `The draft pull request could not be prepared: ${message(e)}. Nothing was opened.`; note(jobId, { kind: 'problem', text: reason, ok: false }); return { ok: false, reason }; }
  let pr: PrResult;
  try { pr = await githubPublisherAction<PrResult>({ action: 'approve-pr', previewId: preview.previewId, ownerApproved: true }); }
  catch (e) {
    const reason = `The draft pull request was not approved: ${refusalSentence(e)} No pull request was opened. The checkpoints stay on ${b.grant!.branch}.`;
    note(jobId, { kind: 'pr-refused', text: reason, ok: false });
    return { ok: false, reason };
  }
  const number = Number(pr.number ?? 0), url = String(pr.url ?? pr.html_url ?? `https://github.com/${GITHUB_REPOSITORY}/pull/${number}`);
  const sha = b.receipts.at(-1)?.sha;
  const mergeable = typeof pr.mergeable === 'boolean' ? pr.mergeable : null;
  note(jobId, { kind: 'pr', ok: true, url, text: `Draft pull request #${number} is open against ${target}.${moved ? ` ${targetMoveLine(moved)}` : ''} ${mergeLine(mergeable)} Read the diff in GitHub; you review and merge it there, and you close the issue.` },
    { pr: { at: Date.now(), number, url, draft: true, target, branch: b.grant!.branch, ...(sha ? { sha } : {}), ...(moved ? { targetMoved: moved } : {}), mergeable } });
  /* GitHub computes whether it merges after the pull request opens: read it back once, a few seconds later. */
  if (mergeable === null) setTimeout(() => { void readDraftPrState(jobId); }, PR_STATE_READ_AFTER_MS);
  if (b.ticket.id) {
    markTicketReviewPr(b.ticket.id, { number, url, at: Date.now() });
    note(jobId, { kind: 'review', ok: true, text: `Ticket #${b.ticket.number} moved to Review.` });
  }
  logJob(jobId, { kind: 'info', text: `Draft pull request #${number} opened${b.ticket.number ? ` for issue #${b.ticket.number}` : ''}. Not merged, not marked ready${b.ticket.number ? ', issue not closed' : ''}.` });
  return { ok: true, url };
}

/** v6.8.8.5 session 4 (Gate F1): GitHub's answer on whether the draft merges, said the same way everywhere. */
export const mergeLine = (m: boolean | null | undefined): string =>
  m === true ? 'GitHub reports it can merge without conflicts.' : m === false ? 'GitHub reports conflicts with the target: it cannot merge as it is.' : 'Whether it merges cleanly: not known yet (GitHub is still computing it).';
export const PR_STATE_READ_AFTER_MS = 5000;
/** Read GitHub's mergeable answer for the job's draft and record it; says it in the thread once it is known. */
export async function readDraftPrState(jobId: string): Promise<boolean | null> {
  const pr = jobOf(jobId)?.build?.pr;
  if (!pr) return null;
  let read: { mergeable?: boolean | null; state?: string };
  try { read = await githubPublisherAction<{ mergeable?: boolean | null; state?: string }>({ action: 'pr-state', jobId }); } catch { return pr.mergeable ?? null; }
  const m = typeof read.mergeable === 'boolean' ? read.mergeable : null;
  /* Gate F2: the draft's state is kept too, so a merged or closed draft is never offered to be carried. */
  const state = read.state === 'merged' || read.state === 'closed' || read.state === 'open' ? read.state : undefined;
  if (m !== null && m !== pr.mergeable) note(jobId, { kind: 'pr', ok: m, url: pr.url, text: `Draft pull request #${pr.number}: ${mergeLine(m)}` }, { pr: { ...pr, mergeable: m, ...(state ? { state } : {}) } });
  else if (state && state !== pr.state) patchJob(jobId, j => (j.build?.pr ? { build: { ...j.build, pr: { ...j.build.pr, state } } } : {}));
  return m;
}

/** After a run ends: the receipts, the diff summary, then the draft PR when the last check passed and pushed. */
export async function settleBuild(jobId: string): Promise<void> {
  if (!jobOf(jobId)?.build?.grant) return;
  await recordRemoteReceipts(jobId);
  const job = jobOf(jobId);
  if (!job?.build || isJobBusy(jobId)) return;
  if (job.build.receipts.length) await recordDiffSummary(jobId);
  if (job.ownerStoppedAt || job.build.pr) return;
  /* Asked once per passed checkpoint: a refused dialog is not raised again behind your back ("Open draft PR" asks again). */
  const last = job.build.receipts.at(-1);
  const refusedSince = last && job.build.events.some(e => e.kind === 'pr-refused' && e.at >= last.at);
  if (draftPrOffer(jobOf(jobId)).enabled && !refusedSince) await openDraftPr(jobId);
}

const followers = new Map<string, () => void>();
/** Follow a ticket job while it runs: receipts as tasks end, and the closing steps when the run ends. In memory only. */
export function followBuild(jobId: string): void {
  if (followers.has(jobId)) return;
  let seen = '', working = false, again = false, everBusy = false;
  const tick = async () => {
    if (working) { again = true; return; }
    working = true;
    try {
      const job = jobOf(jobId);
      if (!job?.build) { stop(); return; }
      const busy = isJobBusy(jobId);
      const mark = `${busy}:${job.tasks.map(t => `${t.status}${t.attempts ?? 0}`).join(',')}`;
      if (busy) everBusy = true;
      /* Go returns before the run registers as working: keep following until it has been seen working once. */
      if (mark !== seen) { seen = mark; if (busy) await recordRemoteReceipts(jobId); else if (everBusy) { await settleBuild(jobId); stop(); } }
    } finally { working = false; if (again) { again = false; void tick(); } }
  };
  const unsubscribe = subscribeJobs(() => void tick());
  function stop() { unsubscribe(); followers.delete(jobId); }
  followers.set(jobId, stop);
}
export const isFollowingBuild = (jobId: string): boolean => followers.has(jobId);
