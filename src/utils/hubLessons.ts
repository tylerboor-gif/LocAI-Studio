/* ── v6.8.8.5 session 5 (X3): a Lessons Learned entry per job ──────────────────────────────────────────────────────────
   Written once when a job ends (done, stopped by the owner, or its draft pull request opened), from the job's own record,
   with no model call. Plain sentences in three parts, the shape Ty asked for:
     when it applies  — what kind of job it was;
     the lesson       — what went wrong and what fixed it: each stop and its named cause, each CI failure by check id and
                        what the repair changed, spend against the estimate at Go, a draft held on a moved target;
     the evidence     — where to look: task ids, CI run ids, commits, the pull request.
   It is kept in the telemetry store as one more kind of record (`telemetry:lesson:<jobId>`), shown beside the statistics
   in the Global Ledger, and is NOT fed into any model's prompt (a v6.8.8.6 question for Ty). */

import type { HubJob, HubTask } from './hub';
import type { BuildReceipt } from './hubBuildThread';
import { integrationTargets, isCiLaneJob } from './hubCiLane';

export type JobEnding = 'done' | 'stopped' | 'draft-opened';

export interface JobLesson {
  /** One entry per job: a later ending of the same job replaces it. */
  jobId: string;
  jobName: string;
  at: number;
  ended: JobEnding;
  /** When it applies: what kind of job this was. */
  applies: string;
  /** The lesson: what went wrong and what fixed it, one plain sentence each, in the order it happened. */
  lessons: string[];
  /** Where to look. */
  evidence: string[];
  spend: { usd: number; estimateUsd: number | null };
}

const usd = (n: number): string => `$${n.toFixed(2)}`;
const short = (sha?: string | null): string => (sha ? sha.slice(0, 8) : '');
const clip = (s: string, n = 180): string => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Which ending a change of the job record is, or null. Pure: compares the record before and after one write. */
export function jobEndingOf(before: Pick<HubJob, 'status' | 'ownerStoppedAt' | 'build'>, after: Pick<HubJob, 'status' | 'ownerStoppedAt' | 'build'>): JobEnding | null {
  if (after.build?.pr && !before.build?.pr) return 'draft-opened';
  if (after.status === 'done' && before.status !== 'done') return 'done';
  if (after.ownerStoppedAt && !before.ownerStoppedAt) return 'stopped';
  return null;
}

function taskName(job: Pick<HubJob, 'tasks'>, taskId?: string): string {
  if (!taskId) return 'The job';
  const i = job.tasks.findIndex(t => t.id === taskId);
  if (i < 0) return `Task ${taskId}`;
  return `Task ${i + 1} ("${clip(job.tasks[i].title, 70)}")`;
}

function appliesOf(job: HubJob): string {
  const models = integrationTargets(job.build ?? null).map(t => t.model);
  const lead = job.roles.find(r => r.kind === 'lead');
  const writers = [...new Set(job.roles.filter(r => r.canWrite).map(r => r.model).filter(Boolean))];
  const crew = [lead?.model ? `Lead ${lead.model}` : '', writers.length ? `${writers.length === 1 ? 'writer' : 'writers'} ${writers.join(', ')}` : ''].filter(Boolean).join(', ');
  const where = isCiLaneJob(job) ? ', checked on the CI Mac' : '';
  const work = job.tasks.filter(t => !t.repairOfTaskId).length;
  let kind: string;
  if (models.length) kind = `A model-integration job on a repository (${models.join(' and ')})${where}`;
  else if (job.build?.ticket?.number) kind = `A ticket job on a repository (issue #${job.build.ticket.number}, "${clip(job.build.ticket.title, 80)}")${where}`;
  else if (job.codeJob) kind = `A repository job that ${job.codeJob.mode === 'fix' ? 'changes code' : 'audits code without changing it'}${where}`;
  else kind = 'A job with no repository';
  if (job.carriedFrom) kind += `, carrying the change of the job "${clip(job.carriedFrom.name, 60)}" onto a new tip`;
  return `${kind}. ${plural(work, 'planned task')}${crew ? `; ${crew}` : ''}.`;
}

/** Each stop and its named cause, oldest first, said once. */
function stopsOf(job: HubJob): Array<{ at: number; text: string }> {
  const out: Array<{ at: number; text: string }> = [];
  const said = new Set<string>();
  const spendHolds = new Map<string, { at: number; said: Set<string>; est: number; left: number }>();
  const add = (at: number, taskId: string | undefined, cause: string) => {
    /* A request the spend limit held before it was sent: one sentence per task, however many wallets said no. */
    const sp = /^Spend policy blocked[^.]*\.\s*Estimated \$([\d.]+); \$([\d.]+) remains/i.exec(cause);
    if (sp && taskId) {
      const h = spendHolds.get(taskId) ?? { at, said: new Set<string>(), est: 0, left: Infinity };
      h.said.add(cause); h.est = Math.max(h.est, Number(sp[1])); h.left = Math.min(h.left, Number(sp[2]));
      spendHolds.set(taskId, h); return;
    }
    const c = clip(cause);
    const key = `${taskId ?? ''}|${c.toLowerCase()}`;
    if (!c || said.has(key)) return;
    said.add(key); out.push({ at, text: `${taskName(job, taskId)} stopped: ${c}` });
  };
  /* The turn cap and "no progress" are logged against their task when they happen (TaskTurnsSpentError). A task that hit
     the cap again after Ty raised it is one sentence, not one per stop. */
  const caps = new Map<string, { at: number; turns: number[]; calls: number; idle: boolean }>();
  for (const e of job.log ?? []) {
    if (!e.taskId) continue;
    const m = /Turns per task reached: (\d+) turns? \((\d+) tool calls?\)/i.exec(e.text) ?? /No progress:.*?\((\d+) turns?, (\d+) tool calls?\)/i.exec(e.text);
    if (!m) continue;
    const c = caps.get(e.taskId) ?? { at: e.at, turns: [], calls: 0, idle: false };
    const turns = Number(m[1]);
    if (c.turns[c.turns.length - 1] !== turns) c.turns.push(turns);
    c.calls = Math.max(c.calls, Number(m[2])); c.idle ||= /no progress/i.test(e.text);
    caps.set(e.taskId, c);
  }
  for (const [taskId, c] of caps) {
    const t = job.tasks.find(x => x.id === taskId);
    const times = c.turns.length === 1 ? `after ${c.turns[0]} turns` : `${c.turns.length} times, after ${c.turns.slice(0, -1).join(', ')} and ${c.turns[c.turns.length - 1]} turns, as you raised the cap`;
    const then = t?.acceptedAsWritten ? '; you accepted it as written' : t?.handedFrom ? '; you handed it to another seat' : '';
    out.push({ at: c.at, text: `${taskName(job, taskId)} reached its turns per task ${times} (${c.calls} tool calls in all)${c.idle ? ', once with no progress' : ''}${then}.` });
    said.add(`${taskId}|turn-cap`);
  }
  for (const e of job.events ?? []) {
    if (e.type === 'task.failed' && e.reason) add(e.at, e.taskId, e.reason);
  }
  for (const t of job.tasks) {
    for (const p of t.priorAttempts ?? []) if (p.reason) add(p.at, t.id, `an attempt ended (${p.reason})`);
    if (t.holdpoint && !/turns per task|no progress/i.test(t.holdpoint.reason)) add(t.holdpoint.at, t.id, t.holdpoint.reason);
    if (t.blockerClass && t.blockedReason) add(t.finishedAt ?? 0, t.id, `${t.blockedReason} (${t.blockerClass})`);
  }
  if (job.ownerStoppedAt) add(job.ownerStoppedAt, undefined, 'you pressed Stop');
  const raised = [...(job.log ?? [])].reverse().map(e => /Job ceiling updated to \$([\d.]+)/.exec(e.text)?.[1]).find(Boolean);
  for (const [taskId, h] of spendHolds) {
    out.push({ at: h.at, text: `${taskName(job, taskId)} was held by the spend limit before its request was sent (${h.said.size === 1 ? 'once' : `${h.said.size} times`}: it needed an estimated ${usd(h.est)} with ${usd(h.left)} left)${raised ? `; you raised the job's limit to $${raised}` : ''}.` });
  }
  return out;
}

function failedChecks(r: BuildReceipt): string[] {
  const rows = (r.ci?.checks ?? []).filter(c => c.result === 'failed');
  if (rows.length) return rows.map(c => {
    /* A failing test is named by its claim id and file where the receipt's detail gives them ("<file>: FAIL <id> — …"). */
    const tests = Object.entries(c.detail ?? {}).flatMap(([k, v]) => {
      const line = `${k}: ${v}`;
      const file = /(?:tests|scripts)\/[\w./-]+\.(?:tsx?|mjs)/.exec(line)?.[0];
      const ids = [...line.matchAll(/FAIL ([\w.-]+)/g)].map(m => m[1]);
      return ids.length ? ids.map(id => `${id}${file ? ` in ${file}` : ''}`) : [clip(line, 140)];
    });
    return `${c.id}${tests.length ? ` (${[...new Set(tests)].join('; ')})` : c.code ? ` (${c.code})` : ''}`;
  });
  return (r.ci?.failed ?? []).map(f => clip(f, 140));
}

/** Each CI failure by check id, and what the repair after it changed and whether the next run passed. */
function ciOf(job: HubJob): Array<{ at: number; text: string }> {
  const receipts = [...(job.build?.receipts ?? [])].filter(r => r.ci?.runId).sort((a, b) => a.at - b.at);
  const repairs = job.tasks.filter(t => t.repairOfTaskId).sort((a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0));
  const out: Array<{ at: number; text: string }> = [];
  for (const [i, r] of receipts.entries()) {
    const red = !r.passed || r.ci?.state === 'red';
    if (!red) continue;
    const checks = failedChecks(r);
    let text = `CI run ${r.ci!.runId}${r.sha ? ` on commit ${short(r.sha)}` : ''} was red${checks.length ? ` on ${checks.join('; ')}` : ''}.`;
    const repair = repairs.find(t => (t.startedAt ?? t.finishedAt ?? 0) >= r.at);
    if (repair) {
      const files = [...new Set(repair.producedFiles ?? [])];
      text += ` The repair (task ${job.tasks.indexOf(repair) + 1}) changed ${files.length ? files.join(', ') : 'files it did not name'}${repair.spendUsd ? ` for ${usd(repair.spendUsd)}` : ''}.`;
      const next = receipts.slice(i + 1).find(n => n.at >= (repair.finishedAt ?? repair.startedAt ?? r.at));
      if (next) text += next.passed ? ` The next run, ${next.ci!.runId}, passed.` : ` The next run, ${next.ci!.runId}, was red too.`;
    } else text += ' No repair followed it.';
    out.push({ at: r.at, text });
  }
  return out;
}

function spendOf(job: HubJob): { line: string; estimateUsd: number | null } {
  const spent = job.totalUsd ?? 0;
  const go = job.goEstimate;
  if (go) {
    const est = go.workUsd + go.spentBeforeUsd;
    const times = est > 0 ? spent / est : 0;
    const how = est <= 0 ? '' : times > 1.25 ? `, ${times.toFixed(1)} times the estimate` : times < 0.8 ? ', under the estimate' : ', close to the estimate';
    const parts = go.spentBeforeUsd > 0 ? ` (${usd(go.workUsd)} for the work plus ${usd(go.spentBeforeUsd)} already spent planning)` : '';
    return { line: `It spent ${usd(spent)} against ${usd(est)} estimated at Go${parts}${how}.`, estimateUsd: est };
  }
  return { line: `It spent ${usd(spent)}. The estimate at Go was not recorded (the job started before LocAI kept it).`, estimateUsd: null };
}

function draftOf(job: HubJob): string | null {
  const pr = job.build?.pr;
  if (!pr) return null;
  const moved = pr.targetMoved;
  const base = `Its draft pull request #${pr.number} opened against ${pr.target}`;
  if (!moved) return `${base}.`;
  return `${base} although ${moved.branch} had moved${moved.commits != null ? ` ${plural(moved.commits, 'commit')}` : ''} ahead (from ${short(moved.from)} to ${short(moved.tip)}) while the job ran: the draft was held open, and CI had checked the older commit.`;
}

/** The entry for a job, from its own record. Pure: no model call, no store. */
export function lessonOf(job: HubJob, ended: JobEnding, at = Date.now()): JobLesson {
  const timeline = [...stopsOf(job), ...ciOf(job)].sort((a, b) => a.at - b.at).map(x => x.text);
  const spend = spendOf(job);
  const draft = draftOf(job);
  const lessons = [...timeline, spend.line, ...(draft ? [draft] : [])];
  if (!timeline.length) lessons.unshift('Nothing stopped it and no CI run was red.');
  const evidence: string[] = [`Job ${job.id}.`];
  const named = (t: HubTask, i: number) => `task ${i + 1} ${t.id}${t.repairOfTaskId ? ` (repair of ${t.repairOfTaskId})` : ''}`;
  if (job.tasks.length) evidence.push(`Tasks: ${job.tasks.map(named).join(', ')}.`);
  const runs = [...new Map((job.build?.receipts ?? []).filter(r => r.ci?.runId).map(r => [r.ci!.runId!, r] as const)).values()];
  if (runs.length) evidence.push(`CI runs: ${runs.map(r => `${r.ci!.runId} (${r.passed ? 'green' : 'red'}${r.sha ? `, commit ${short(r.sha)}` : ''})`).join(', ')}.`);
  const pr = job.build?.pr;
  if (pr) evidence.push(`Pull request #${pr.number}: ${pr.url}${pr.sha ? ` (opened at commit ${short(pr.sha)})` : ''}.`);
  return { jobId: job.id, jobName: job.name, at, ended, applies: appliesOf(job), lessons, evidence, spend: { usd: job.totalUsd ?? 0, estimateUsd: spend.estimateUsd } };
}
