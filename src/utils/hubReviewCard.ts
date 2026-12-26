// ── hubReviewCard.ts (v6.8.8.12 session 1, A2) — one record of a finished result, for whoever shows it ──
//
// Before, each surface put a result together for itself: the Hub's result card counted the checks, the header picked the
// spend, the code panel read the diff, and nothing outside the page could show a result at all. A ReviewCard is that
// result once, from the job's own record: what was made, at which revision, what checked it, who worked on it, what it
// cost, and what Ty may do about it. Mission Control's result card reads it, and so will TIA Link (v6.8.8.13).
//
//   · Pure: a card is built from a job (and, for a project's job, its artifact records). It calls nothing and writes nothing.
//   · `contentHash` is of the revision's own bytes, the hash the Hub already keeps for them, so an answer to a card can be
//     refused when the result has moved on since (`cardIsStale`; hubCommands `accept` and `sendBack`, `expect`; house rule 2).
//   · `actions` are what the Hub allows now, decided by the Hub's own authority (hubLifecycle artifactReviewReadiness).
import type { HubJob, HubTask, ReviewRecord } from './hub';
import { isHistoricalJob, isJobBusy, jobArtifactRecords, jobReviewRecords } from './hub';
import { checkedStatement } from './hubCandidate';
import { artifactReviewReadiness, isRepairHelper } from './hubLifecycle';
import { jobSpendTruth } from './hubSpendTruth';
import { contentHashOf } from './interactiveArtifact';
import { checkEvidence } from './verificationEvidence';

export type ReviewKind = 'interactive-web' | 'document' | 'code' | 'answer';
export type ReviewAction = 'accept' | 'revise' | 'reject';
export interface ReviewChecks {
  passed: number; of: number;
  /** What did not pass, or was not looked at, in the checks' own words. */
  notes: string[];
}
export interface ReviewWorker { role: string; provider: string; model: string }
export type ReviewBody =
  | { kind: 'interactive-web'; entry: string; files: string[] }
  | { kind: 'document'; files: Array<{ name: string; sha256?: string }> }
  | { kind: 'code'; files: string[]; added?: number; removed?: number; pullRequest?: number }
  | { kind: 'answer'; text: string; /** v6.8.8.14 s3: `text` is not all of it */ cut?: true };
export interface ReviewCard {
  jobId: string;
  /** The Hub's artifact id, or `task:<id>` for files or an answer that have no artifact record. */
  artifactId: string;
  revision: number;
  /** The revision's content, hashed. `unpinned:` when the Hub kept no hash of its bytes (a result from before it did):
   *  then it is of the names alone, and says so. */
  contentHash: string;
  kind: ReviewKind;
  title: string;
  /** One line: what it is and where it stands. */
  line: string;
  checks: ReviewChecks;
  workers: ReviewWorker[];
  spentUsd: number;
  /** A call whose price is not settled: `spentUsd` is the known part. */
  spendOpen?: true;
  actions: ReviewAction[];
  /** v6.8.8.14 Z.1: nothing about it is open any more, and how it ended. Then `actions` is empty: it is there to be looked at. */
  settled?: ReviewSettled;
  body: ReviewBody;
}
export type ReviewSettled = 'accepted' | 'rejected' | 'finished' | /** put away before he had answered it, or before it was done */ 'archived';
export interface CardRuntime { busy?: boolean }

const ANSWER_MAX = 20_000;
const TASK_CARD = 'task:';
export const taskOfCard = (artifactId: string): string | null => (artifactId.startsWith(TASK_CARD) ? artifactId.slice(TASK_CARD.length) : null);
const hashText = (name: string, text: string) => contentHashOf([{ name, text } as Parameters<typeof contentHashOf>[0][number]]);
const unpinned = (names: readonly string[]) => `unpinned:${hashText('names', [...names].sort().join('\n'))}`;

function recordHash(r: ReviewRecord, job: HubJob): string {
  if (r.contentHash) return r.contentHash;
  const diff = r.kind === 'code-change' ? job.codeJob?.change?.diffText : undefined;
  return diff ? hashText('diff', diff) : unpinned(r.files);
}
function checksOf(results: HubTask['checkResults']): ReviewChecks {
  const all = results ?? [];
  return { passed: all.filter(c => c.passed).length, of: all.length, notes: all.filter(c => !c.passed).map(c => { const e = checkEvidence(c); return `${e.category}: ${c.detail || e.reason}`.replace(/\s+/g, ' ').slice(0, 240); }) };
}
/** A repository change is checked on the CI Mac and read by the checker: checkedStatement's own counts, never a second tally. */
function codeChecks(job: HubJob): ReviewChecks {
  const s = checkedStatement(job), scripts = job.codeJob?.change?.checks ?? [];
  const ran = s.ci ? { passed: s.ci.passed, of: s.ci.passed + s.ci.failed + s.ci.notRun } : { passed: scripts.filter(c => c.ok).length, of: scripts.length };
  return { passed: ran.passed + s.verdicts.passed, of: ran.of + s.verdicts.required,
    notes: [...(s.ci?.failed ? [`${s.ci.failed} failed on the CI Mac`] : []), ...scripts.filter(c => !c.ok).map(c => `${c.script} failed`), ...(s.verdicts.failed ? [`${s.verdicts.failed} required line${s.verdicts.failed === 1 ? '' : 's'} failed the checker's read`] : []), ...s.nobody] };
}
/** Who worked on it: every seat whose task was attempted, once, with the model that ran it (a replaced writer is named). */
function workersOf(job: HubJob): ReviewWorker[] {
  const out = new Map<string, ReviewWorker>();
  for (const t of job.tasks) {
    if (!t.attempts && t.status !== 'done' && t.status !== 'review') continue;
    const role = job.roles.find(r => r.id === t.roleId), by = t.workerOverride;
    if (!role && !by) continue;
    const w = { role: role?.name ?? 'Worker', provider: by?.provider ?? role!.provider, model: by?.model ?? role!.model };
    out.set(`${w.role}|${w.provider}|${w.model}`, w);
  }
  return [...out.values()];
}
const spendOf = (job: HubJob): Pick<ReviewCard, 'spentUsd' | 'spendOpen'> => { const t = jobSpendTruth(job); return { spentUsd: t.knownUsd, ...(t.unresolved ? { spendOpen: true as const } : {}) }; };
/** How a job's result ended where the result itself does not say: his word on the whole job, else that the job is done, or was put away. */
const jobEnd = (job: HubJob): ReviewSettled => (job.objectiveDisposition?.startsWith('accepted') ? 'accepted' : job.objectiveDisposition === 'rejected' ? 'rejected' : job.status === 'done' && !job.finalReview?.artifactIds.length ? 'finished' : 'archived');
/** Over: a job that is done with nothing asked of him, or one he archived. */
const over = (job: HubJob) => !!job.archivedAt || isHistoricalJob(job);
const checksWord = (c: ReviewChecks) => (c.of ? `${c.passed} of ${c.of} checks passed` : 'not checked');

function cardOfRecord(job: HubJob, r: ReviewRecord, rt: CardRuntime): ReviewCard {
  const busy = rt.busy ?? isJobBusy(job.id), ready = artifactReviewReadiness(job, r, { running: busy }), producer = ready.producer;
  const code = r.kind === 'code-change', checks = code ? codeChecks(job) : checksOf(producer?.checkResults);
  const open = !busy && r.acceptance !== 'accepted' && !over(job);
  const actions: ReviewAction[] = [
    ...(open && ready.ready ? ['accept' as const] : []),
    ...(open && producer && producer.status !== 'todo' && producer.status !== 'doing' ? ['revise' as const] : []),
    ...(open && r.acceptance !== 'rejected' ? ['reject' as const] : []),
  ];
  const settled = busy ? undefined : r.acceptance === 'accepted' ? 'accepted' as const : over(job) ? (r.acceptance === 'rejected' ? 'rejected' as const : jobEnd(job)) : undefined;
  const stands = r.acceptance === 'accepted' ? `accepted${r.acceptedDespiteWarning ? ' despite warnings' : ''}` : ready.ready ? 'ready for your review' : (ready.reasons[0] ?? 'not ready yet').replace(/\.$/, '');
  const change = job.codeJob?.change, entry = code ? '' : jobArtifactRecords(job).find(a => a.id === r.id)?.entry ?? 'index.html';
  return {
    jobId: job.id, artifactId: r.id, revision: r.revision, contentHash: recordHash(r, job), kind: code ? 'code' : 'interactive-web', title: r.title,
    line: `${r.title} r${r.revision}: ${stands} · ${checksWord(checks)}`, checks, workers: workersOf(job), ...spendOf(job), actions, ...(settled ? { settled } : {}),
    body: code ? { kind: 'code', files: [...r.files], ...(change?.totals ? { added: change.totals.adds, removed: change.totals.dels } : {}), ...(job.build?.pr?.number ? { pullRequest: job.build.pr.number } : {}) }
      : { kind: 'interactive-web', entry, files: [...r.files] },
  };
}

/** Files a job wrote, or its answer, where the Hub keeps no artifact record: the last finished task that delivered. */
function cardOfTask(job: HubJob, t: HubTask, rt: CardRuntime): ReviewCard | null {
  const names = [...new Set(t.producedFiles ?? [])], text = (t.result ?? '').trim();
  if (!names.length && !text) return null;
  const sha = new Map((t.outputCheckpoint?.files ?? []).map(f => [f.name, f.sha256] as const));
  if (names.length === 1 && !sha.has(names[0]!) && t.artifactStatus?.contentSha256) sha.set(names[0]!, t.artifactStatus.contentSha256);
  const files = names.map(name => ({ name, ...(sha.get(name) ? { sha256: sha.get(name)! } : {}) }));
  const contentHash = !names.length ? hashText('answer', text) : files.every(f => f.sha256) ? hashText('files', files.map(f => `${f.name}\u0000${f.sha256}`).sort().join('\n')) : unpinned(names);
  const busy = rt.busy ?? isJobBusy(job.id), waiting = !busy && t.status === 'review' && !over(job), checks = checksOf(t.checkResults);
  const what = names.length ? (names.length === 1 ? names[0]! : `${names.length} files`) : 'The answer';
  const settled = busy || !over(job) ? undefined : t.finalOutcome === 'accepted' ? 'accepted' as const : jobEnd(job);
  const stands = waiting ? 'ready for your review' : t.finalOutcome === 'accepted' || t.finalOutcome === 'verified' || job.status === 'done' ? 'finished' : 'not finished yet';
  return {
    jobId: job.id, artifactId: `${TASK_CARD}${t.id}`, revision: t.artifactStatus?.revision ?? Math.max(1, t.attempts ?? 1), contentHash, kind: names.length ? 'document' : 'answer', title: job.name,
    line: `${what}: ${stands} · ${checksWord(checks)}`, checks, workers: workersOf(job), ...spendOf(job), actions: waiting ? ['accept', 'revise'] : [], ...(settled ? { settled } : {}),
    body: names.length ? { kind: 'document', files } : { kind: 'answer', text: text.slice(0, ANSWER_MAX), ...(text.length > ANSWER_MAX ? { cut: true as const } : {}) },
  };
}

/** Whether a job has something finished to look at: it is done, or a result or a task waits for Ty's word. */
export const hasFinishedResult = (job: HubJob): boolean => job.status === 'done' || !!job.finalReview?.artifactIds.length || job.tasks.some(t => t.status === 'review');

/** The one card for a result by its id, at whatever stage it is; null when the job holds no such result. */
export function reviewCardOf(job: HubJob, artifactId: string, rt: CardRuntime = {}): ReviewCard | null {
  const taskId = taskOfCard(artifactId);
  if (taskId) { const t = job.tasks.find(x => x.id === taskId); return t ? cardOfTask(job, t, rt) : null; }
  const r = jobReviewRecords(job).find(x => x.id === artifactId);
  return r ? cardOfRecord(job, r, rt) : null;
}
/** Every card of a finished job, the one waiting for Ty first. A job still planning or working has none. */
export function reviewCards(job: HubJob, rt: CardRuntime = {}): ReviewCard[] {
  const records = jobReviewRecords(job), first = job.finalReview?.artifactIds ?? [], busy = rt.busy ?? isJobBusy(job.id);
  // A stopped job can hold a result that is ready with no closing review asked for: it is finished all the same.
  if (!hasFinishedResult(job) && !records.some(r => artifactReviewReadiness(job, r, { running: busy }).ready)) return [];
  if (records.length) return [...records].sort((a, b) => Number(first.includes(b.id)) - Number(first.includes(a.id)) || b.revision - a.revision).map(r => cardOfRecord(job, r, rt));
  const delivered = job.tasks.filter(t => (t.status === 'review' || t.status === 'done') && !(isRepairHelper(t) && !t.producedFiles?.length)).sort((a, b) => b.order - a.order);
  const pick = delivered.find(t => t.status === 'review') ?? delivered.find(t => t.producedFiles?.length) ?? delivered[0];
  const card = pick ? cardOfTask(job, pick, rt) : null;
  return card ? [card] : [];
}

/** The results waiting for Ty's word now (what Accept, Reject or Revise on the whole job answers). v6.8.8.12 session 2A (0.3). */
export const pendingCards = (job: HubJob): ReviewCard[] => jobReviewRecords(job).filter(r => r.acceptance !== 'accepted' && r.acceptance !== 'rejected').map(r => cardOfRecord(job, r, {}));

/** What an answer to a card must still find: the same revision with the same content. */
export type CardExpectation = Pick<ReviewCard, 'revision' | 'contentHash'>;
/** Why an answer no longer applies to the result it was given for, or null when it does. */
export function cardIsStale(job: HubJob, artifactId: string, expect: CardExpectation): string | null {
  const now = reviewCardOf(job, artifactId);
  if (!now) return 'That result is no longer on this job.';
  if (now.revision !== expect.revision) return `This was about revision ${expect.revision}; the result is now revision ${now.revision}. Look at it again first.`;
  return now.contentHash === expect.contentHash ? null : `Revision ${now.revision} has changed since you saw it. Look at it again first.`;
}
