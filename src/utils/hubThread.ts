// ── hubThread.ts (v6.8.7.5 Gate 1) — THE CONVERSATION, DERIVED ───────────────
//
// A Hub job already records nearly everything that was said: the brief, the
// plan, every turn's assembled prompt, its tool calls and its reply, the
// checks, the acceptance results, the owner's decisions. `jobThread(job)` puts
// that into ONE timeline. It is not a second record of the job.
//
// Only messages that exist nowhere else are stored, in `HubJob.thread`: the
// owner's notes to a member, a member's questions, the answers, and side
// replies.
//
// The second half of this file is the delivery of those stored messages into a
// running job: a steer note rides the member's next tool result, a queued note
// opens the member's next turn, and `ask_owner` holds a task until the owner
// answers. hub.ts calls `openHubTurn` and nothing else.
//
// This file never imports hub.ts at runtime (types only). hub.ts hands it a
// `ThreadStore`, so there is no import cycle and every function here can be
// driven by a test with a plain in-memory store.

import type { HubJob, HubRole, HubTask } from './hub';
import { requestAttention, clearAttention } from './attention';
import { evidenceLines, proofOf, type EvidenceLine, type Proof } from './hubProof';
import { buildThreadEntries } from './hubBuildThread';
import { repairLimitLine, repairLimitOf } from './hubRepairLimit';
import { extraThreadEntries } from './hubJobExtras';

// ── What is stored ─────────────────────────────────────────────────────────

export type SayMode = 'steer' | 'queue' | 'ask';

export interface HubThreadMessage {
  id: string;
  at: number;
  /** note: owner → member. question: member → owner (ask_owner). answer: owner → member.
   *  side-question / side-reply: an "Ask now" side turn. */
  kind: 'note' | 'question' | 'answer' | 'side-question' | 'side-reply';
  /** The crew member this message is with. */
  roleId: string;
  taskId?: string;
  text: string;
  /** Notes only — how the owner sent it, and where it is now. */
  mode?: 'steer' | 'queue';
  state?: 'steering' | 'queued' | 'delivered';
  deliveredAt?: number;
  deliveredTaskId?: string;
  deliveredIn?: 'tool-result' | 'turn-start';
  /** Questions only. `no-answer` = an unwatched job gave up waiting. */
  status?: 'open' | 'answered' | 'stopped' | 'no-answer';
  /** answer → its question; side-reply → its side-question. */
  replyTo?: string;
  /** side-reply only. */
  usd?: number;
  failed?: string;
}

export interface ThreadStore {
  get(jobId: string): HubJob | undefined;
  all(): HubJob[];
  patch(jobId: string, fn: (job: HubJob) => Partial<HubJob>): void;
}

// ── Wording the worker sees (one place) ────────────────────────────────────

export const ASK_OWNER_TOOL = 'ask_owner';
export const MAX_OWNER_QUESTIONS_PER_TASK = 2;
export const DEFAULT_OWNER_WAIT_MINUTES = 10;
export const DEFAULT_MAX_TOOL_ROUNDS = 12;

/* Cursor's lesson: an unqualified mid-run message makes the model drop its
   first task. The note says what it is and that the task still stands. */
export const steerNoteText = (text: string) =>
  `Note from the owner, arrived while you work. It adds to your task and does not replace it unless it says so: ${text}`;
export const queuedNoteText = (text: string) =>
  `Note from the owner, sent before this turn. It adds to your task and does not replace it unless it says so: ${text}`;
export const NO_ANSWER_TEXT = 'No answer. Proceed on your best reading and say what you assumed.';
export const ASK_OWNER_HOSTED_SHELL_NOTE = 'ask_owner is not offered to hosted-shell workers: they run remotely and cannot wait on you.';

export function askOwnerToolSchema(): { name: string; description: string; parameters: unknown } {
  return {
    name: ASK_OWNER_TOOL,
    description: `Ask the owner ONE short question when you cannot proceed safely without their decision. The task pauses until they answer; their answer is this tool's result. At most ${MAX_OWNER_QUESTIONS_PER_TASK} questions per task. Do not ask what the task, the files or your own judgement can answer.`,
    parameters: { type: 'object', properties: { question: { type: 'string', description: 'The question, in one or two plain sentences.' } }, required: ['question'] },
  };
}

/** Is `ask_owner` offered on this turn, and if not, why (shown in the member's tool list). */
export function askOwnerOffer(a: { worker: boolean; hostedShell: boolean }): { offered: boolean; reason?: string } {
  if (!a.worker) return { offered: false, reason: 'ask_owner is offered on task turns only.' };
  if (a.hostedShell) return { offered: false, reason: ASK_OWNER_HOSTED_SHELL_NOTE };
  return { offered: true };
}

// ── Stored-message helpers ─────────────────────────────────────────────────

let seq = 0;
const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${(seq++).toString(36)}`;
const THREAD_KEEP = 400;

export function addThreadMessage(store: ThreadStore, jobId: string, message: Omit<HubThreadMessage, 'id' | 'at'> & { id?: string; at?: number }): HubThreadMessage {
  const full: HubThreadMessage = { ...message, id: message.id ?? newId(message.kind === 'question' ? 'q' : 'm'), at: message.at ?? Date.now() };
  store.patch(jobId, j => ({ thread: [...(j.thread ?? []), full].slice(-THREAD_KEEP) }));
  return full;
}

function patchMessages(store: ThreadStore, jobId: string, ids: Set<string>, patch: (m: HubThreadMessage) => Partial<HubThreadMessage>): void {
  if (!ids.size) return;
  store.patch(jobId, j => ({ thread: (j.thread ?? []).map(m => ids.has(m.id) ? { ...m, ...patch(m) } : m) }));
}

export const openQuestions = (job: Pick<HubJob, 'thread'> | null | undefined): HubThreadMessage[] =>
  (job?.thread ?? []).filter(m => m.kind === 'question' && m.status === 'open');

/** Who and what is waiting on the owner, for every surface that says so. */
export function waitingOnOwner(job: Pick<HubJob, 'thread'> | null | undefined): { any: boolean; questions: HubThreadMessage[]; roleIds: string[]; taskIds: string[] } {
  const questions = openQuestions(job);
  return {
    any: questions.length > 0, questions,
    roleIds: [...new Set(questions.map(q => q.roleId))],
    taskIds: [...new Set(questions.map(q => q.taskId).filter((x): x is string => !!x))],
  };
}

function settleQuestionAttention(store: ThreadStore): void {
  if (!store.all().some(j => openQuestions(j).length)) clearAttention('hub', 'question');
}

// ── Live turns (in memory: which member is mid-turn right now) ─────────────

interface LiveTurn { key: string; jobId: string; roleId: string; taskId?: string }
const liveTurns = new Map<string, LiveTurn>();
const waiters = new Map<string, (answer: string) => void>();

export function midTurnRoleIds(jobId: string): string[] {
  return [...new Set([...liveTurns.values()].filter(t => t.jobId === jobId).map(t => t.roleId))];
}
export const isMidTurn = (jobId: string, roleId: string) => midTurnRoleIds(jobId).includes(roleId);

export interface HubTurnHandle {
  /** Queued owner notes for this member, already marked delivered. Appended to the turn's user text. */
  prefix: string;
  /** Adds `ask_owner` where it is offered. */
  tools<T extends { name: string; description: string; parameters: unknown }>(list: T[] | undefined): Array<T | { name: string; description: string; parameters: unknown }> | undefined;
  /** True when this tool call is `ask_owner`; then `askOwner` produces its result. */
  isAskOwner(name: string): boolean;
  askOwner(question: string, signal: AbortSignal): Promise<string>;
  /** Appends any steer note to a tool result. The note is marked delivered BEFORE this returns. */
  withSteer(toolResult: string): string;
  /** `ok: false` returns this turn's queued notes to the queue; undelivered steer notes become queued either way. */
  close(ok: boolean): void;
}

export interface OpenTurnArgs {
  jobId: string;
  role: Pick<HubRole, 'id' | 'name'>;
  task: Pick<HubTask, 'id' | 'title'> | null;
  /** False for turns that are not this member talking to the job (source-blind verifiers, graders, side asks). */
  conversational: boolean;
  /** Worker task turn that is not a hosted-shell run. */
  offerAskOwner: boolean;
}

const INERT: HubTurnHandle = {
  prefix: '', tools: list => list, isAskOwner: () => false,
  askOwner: async () => 'Refused: ask_owner is not available on this turn.',
  withSteer: out => out, close: () => {},
};

export function openHubTurn(store: ThreadStore, a: OpenTurnArgs): HubTurnHandle {
  if (!a.conversational) return INERT;
  const { jobId, role, task } = a;
  const key = newId('turn');
  liveTurns.set(key, { key, jobId, roleId: role.id, taskId: task?.id });

  /* Send after turn — everything queued for this member opens the turn. */
  const queued = (store.get(jobId)?.thread ?? []).filter(m => m.kind === 'note' && m.roleId === role.id && m.state === 'queued');
  const queuedIds = new Set(queued.map(m => m.id));
  patchMessages(store, jobId, queuedIds, () => ({ state: 'delivered', deliveredAt: Date.now(), deliveredTaskId: task?.id, deliveredIn: 'turn-start' }));
  const prefix = queued.length ? `\n\n${queued.map(m => queuedNoteText(m.text)).join('\n\n')}` : '';
  let closed = false;

  return {
    prefix,
    tools: list => a.offerAskOwner ? [...(list ?? []), askOwnerToolSchema()] : list,
    isAskOwner: name => name === ASK_OWNER_TOOL,

    withSteer(toolResult) {
      const steering = (store.get(jobId)?.thread ?? []).filter(m => m.kind === 'note' && m.roleId === role.id && m.state === 'steering');
      if (!steering.length) return toolResult;
      /* Delivered FIRST, so a resumed or repeated turn can never be handed the same note again. */
      patchMessages(store, jobId, new Set(steering.map(m => m.id)), () => ({ state: 'delivered', deliveredAt: Date.now(), deliveredTaskId: task?.id, deliveredIn: 'tool-result' }));
      return `${toolResult}\n\n${steering.map(m => steerNoteText(m.text)).join('\n\n')}`;
    },

    async askOwner(question, signal) {
      const text = question.trim();
      if (!a.offerAskOwner || !task) return 'Refused: ask_owner is not available on this turn.';
      if (!text) return 'ask_owner needs a question.';
      const job = store.get(jobId);
      const asked = (job?.thread ?? []).filter(m => m.kind === 'question' && m.taskId === task.id).length;
      if (asked >= MAX_OWNER_QUESTIONS_PER_TASK) return `Refused: you have already asked the owner ${MAX_OWNER_QUESTIONS_PER_TASK} questions on this task. Proceed on your best reading and say what you assumed.`;
      signal.throwIfAborted();
      const q = addThreadMessage(store, jobId, { kind: 'question', roleId: role.id, taskId: task.id, text: text.slice(0, 2000), status: 'open' });
      const holdAt = Date.now();
      store.patch(jobId, j => ({ tasks: j.tasks.map(t => t.id === task.id ? { ...t, holdpoint: { kind: 'waiting-owner' as const, reason: `${role.name} asks: ${text.slice(0, 300)}`, at: holdAt } } : t) }));
      requestAttention('hub', 'question', `${role.name} asks: ${text.slice(0, 160)}`);
      const away = !!job?.settings.ownerAway;
      const waitMs = away ? Math.max(1, (job?.settings.askOwnerWaitMinutes ?? DEFAULT_OWNER_WAIT_MINUTES) * 60_000) : 0;

      return new Promise<string>((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const settle = (status: NonNullable<HubThreadMessage['status']>) => {
          waiters.delete(q.id);
          if (timer) clearTimeout(timer);
          signal.removeEventListener('abort', onAbort);
          store.patch(jobId, j => ({
            thread: (j.thread ?? []).map(m => m.id === q.id && m.status === 'open' ? { ...m, status } : m),
            /* Only OUR hold is lifted; a hold some other authority placed meanwhile stays. */
            tasks: j.tasks.map(t => t.id === task.id && t.holdpoint?.kind === 'waiting-owner' && t.holdpoint.at === holdAt ? { ...t, holdpoint: undefined } : t),
          }));
          settleQuestionAttention(store);
        };
        /* House rule 3 — Stop really stops, including a worker waiting on an answer. */
        const onAbort = () => { settle('stopped'); reject(Object.assign(new Error('Stopped while waiting for the owner.'), { name: 'AbortError' })); };
        waiters.set(q.id, answer => { settle('answered'); resolve(`The owner answered: ${answer}`); });
        signal.addEventListener('abort', onAbort);
        if (waitMs) timer = setTimeout(() => { settle('no-answer'); resolve(NO_ANSWER_TEXT); }, waitMs);
      });
    },

    close(ok) {
      if (closed) return; closed = true;
      liveTurns.delete(key);
      /* A failed or stopped turn did not carry its queued notes anywhere useful: they open the next turn instead. */
      if (!ok) patchMessages(store, jobId, queuedIds, () => ({ state: 'queued', deliveredAt: undefined, deliveredTaskId: undefined, deliveredIn: undefined }));
      /* The turn ended before a tool call: an undelivered steer note becomes queued. */
      if (!isMidTurn(jobId, role.id)) {
        const stale = (store.get(jobId)?.thread ?? []).filter(m => m.kind === 'note' && m.roleId === role.id && m.state === 'steering');
        patchMessages(store, jobId, new Set(stale.map(m => m.id)), () => ({ state: 'queued' }));
      }
    },
  };
}

/** The owner's answer. A live wait resumes at once; a question whose worker is no longer waiting
 *  (the app restarted) still gets its answer, as a note at that member's next turn. */
export function answerQuestion(store: ThreadStore, jobId: string, questionId: string, text: string): { ok: boolean; reason?: string; delivered?: 'now' | 'next-turn' } {
  const job = store.get(jobId);
  if (!job) return { ok: false, reason: 'That job no longer exists.' };
  const q = (job.thread ?? []).find(m => m.id === questionId && m.kind === 'question');
  if (!q) return { ok: false, reason: 'That question is not on this job.' };
  if (q.status !== 'open') return { ok: false, reason: q.status === 'answered' ? 'You already answered that question.' : q.status === 'no-answer' ? 'That question timed out; the member went on without an answer.' : 'That question was closed when the job stopped.' };
  const answer = text.trim();
  if (!answer) return { ok: false, reason: 'Type an answer first.' };
  addThreadMessage(store, jobId, { kind: 'answer', roleId: q.roleId, taskId: q.taskId, text: answer.slice(0, 4000), replyTo: q.id });
  const waiter = waiters.get(q.id);
  if (waiter) { waiter(answer); return { ok: true, delivered: 'now' }; }
  store.patch(jobId, j => ({
    thread: (j.thread ?? []).map(m => m.id === q.id ? { ...m, status: 'answered' as const } : m),
    tasks: j.tasks.map(t => t.id === q.taskId && t.holdpoint?.kind === 'waiting-owner' && /asks: /.test(t.holdpoint.reason) ? { ...t, holdpoint: undefined } : t),
  }));
  addThreadMessage(store, jobId, { kind: 'note', roleId: q.roleId, taskId: q.taskId, mode: 'queue', state: 'queued', text: `Answer to your earlier question (“${q.text.slice(0, 200)}”): ${answer.slice(0, 4000)}` });
  settleQuestionAttention(store);
  return { ok: true, delivered: 'next-turn' };
}

// ── The derived timeline ───────────────────────────────────────────────────

/* v6.8.7.5 Gate 7 adds, for a job started from a ticket: 'build' (staging, a step that was not done), 'receipt' (a remote
   check receipt), 'diff' (the diff summary), 'pr' (the draft pull request) and 'provider' (a copy not deleted, a Stop). */
/* v6.8.7.5 Gate 9 adds 'files' (files you attached), 'opinion' (a second opinion on the plan) and 'procedure' (a saved procedure). */
export type ThreadEntryKind = 'brief' | 'plan' | 'approval' | 'turn' | 'check' | 'acceptance' | 'repair' | 'review' | 'decision' | 'note' | 'question' | 'answer' | 'side' | 'build' | 'receipt' | 'diff' | 'pr' | 'provider' | 'files' | 'opinion' | 'procedure';
export type ThreadEntryStatus = 'pass' | 'fail' | 'not-run' | 'working' | 'done' | 'blocked' | 'stopped' | 'waiting' | 'steering' | 'queued' | 'delivered' | 'answered' | 'closed';

export interface ThreadEntry {
  id: string;
  at: number;
  kind: ThreadEntryKind;
  /** 'owner', 'locai', or a role id. */
  from: string;
  /** The member this entry belongs to, when it belongs to one. */
  roleId?: string;
  taskId?: string;
  title: string;
  text?: string;
  /** Tool calls, compact. */
  chips?: Array<{ label: string; detail: string; ok: boolean }>;
  status?: ThreadEntryStatus;
  /** A turn's assembled prompt stays on the task; the thread only points at it. */
  promptRef?: { taskId: string; chars: number };
  /** The stored message behind a note, question, answer or side entry. */
  message?: HubThreadMessage;
  /** v6.8.7.5 Gate 5 — one acceptance line: how it was proven, its steps and what the host observed, and whether it can be replayed. */
  evidence?: { criterionId: string; proof?: Proof; lines: EvidenceLine[]; canWatch: boolean };
  /** Gate 7 — a link out (the draft pull request), and the one thing the owner can do from this line. */
  link?: { href: string; label: string };
  /** v6.8.8.5 session 4 (Gate F2): 'carry-onto-new-tip' starts a job that carries this change onto the target's current tip. */
  action?: 'open-draft-pr' | 'carry-onto-new-tip';
}

export interface ThreadFilter { roleId?: string; taskId?: string }

const OWNER_EVENTS: Record<string, string> = {
  'plan.approved': 'You approved the plan',
  'job.stopped': 'You stopped the job',
  'artifact.accepted': 'You accepted the result',
  'review.rejected-by-owner': 'You sent the job back to its plan',
  'job.review-overridden': 'You accepted the work despite the review',
};
const FEEDBACK: Record<string, string> = {
  accept: 'You accepted the job', 'accept-with-note': 'You accepted the job, with a note', 'accept-review': 'You accepted the job for review',
  reject: 'You rejected the job', revise: 'You asked for a revision',
};

/** One ordered timeline of everything the job records. Pure. */
export function jobThread(job: HubJob | null | undefined, filter: ThreadFilter = {}): ThreadEntry[] {
  if (!job) return [];
  const out: ThreadEntry[] = [];
  const lead = job.roles.find(r => r.kind === 'lead') ?? (job.roles.length === 1 ? job.roles[0] : undefined);
  const roleName = (id: string) => job.roles.find(r => r.id === id)?.name ?? id;
  const events = job.events ?? [];
  const lastEvent = (type: string) => [...events].reverse().find(e => e.type === type);

  if (job.goal.trim()) out.push({ id: 'brief', at: job.createdAt, kind: 'brief', from: 'owner', title: 'Brief', text: job.goal });

  for (const p of job.previousPlans ?? []) {
    out.push({ id: `plan:r${p.revision}:${p.at}`, at: p.at, kind: 'plan', from: lead?.id ?? 'locai', roleId: lead?.id, title: `Earlier plan (revision ${p.revision}) · ${p.tasks.length} task${p.tasks.length === 1 ? '' : 's'}`, text: p.tasks.map((t, i) => `${i + 1}. ${t.title}`).join('\n') });
  }
  if (job.tasks.length) {
    const planned = job.tasks.filter(t => !t.repairOfTaskId);
    const at = lastEvent('plan.ready')?.at ?? lastEvent('plan.awaiting-approval')?.at ?? job.createdAt + 1;
    /* v6.8.8.4 Gate G (G6): the repair limit in force, under the plan (0 means none). */
    out.push({ id: 'plan', at, kind: 'plan', from: lead?.id ?? 'locai', roleId: lead?.id, title: `Plan · ${planned.length} task${planned.length === 1 ? '' : 's'}`, text: [...planned.map((t, i) => `${i + 1}. ${t.title} — ${roleName(t.roleId)}`), repairLimitLine(repairLimitOf(job.settings))].join('\n') });
  }

  const ownerEvents = events.filter(e => OWNER_EVENTS[e.type]);
  for (const [i, e] of ownerEvents.entries()) {
    out.push({ id: `event:${e.type}:${e.at}:${i}`, at: e.at, kind: e.type === 'plan.approved' ? 'approval' : 'decision', from: 'owner', taskId: e.taskId, title: OWNER_EVENTS[e.type], text: e.type === 'plan.approved' ? undefined : e.reason });
  }
  if (job.consentAt && !ownerEvents.some(e => e.type === 'plan.approved')) out.push({ id: 'approval', at: job.consentAt, kind: 'approval', from: 'owner', title: OWNER_EVENTS['plan.approved'] });
  for (const [i, f] of (job.ownerFeedback ?? []).entries()) {
    out.push({ id: `feedback:${f.at}:${i}`, at: f.at, kind: 'decision', from: 'owner', title: FEEDBACK[f.action] ?? 'Your decision', text: f.note || undefined });
  }
  for (const [i, e] of events.filter(e => e.type === 'task.repair-queued' || e.type === 'artifact.repair-requested').entries()) {
    const t = job.tasks.find(x => x.id === e.taskId);
    out.push({ id: `repair:${e.at}:${i}`, at: e.at, kind: 'repair', from: 'locai', roleId: t?.roleId, taskId: e.taskId, title: 'Repair queued', text: e.reason });
  }

  for (const t of job.tasks) {
    const roleId = t.workerOverride?.executionRoleId ?? t.roleId;
    for (const [i, p] of (t.priorAttempts ?? []).entries()) {
      out.push({ id: `attempt:${t.id}:${i}`, at: p.at, kind: 'repair', from: roleId, roleId, taskId: t.id, title: `${t.title} · attempt ${i + 1} did not stand`, text: [p.reason, p.result].filter(Boolean).join('\n\n'), status: 'fail' });
    }
    if (t.ownerRevisionRequest) out.push({ id: `sendback:${t.id}`, at: t.ownerRevisionRequest.at, kind: 'decision', from: 'owner', roleId, taskId: t.id, title: 'You sent it back', text: t.ownerRevisionRequest.note });
    const started = t.startedAt ?? t.toolLog?.[0]?.at;
    if (t.prompt || started || t.result) {
      const at = started ?? t.finishedAt ?? job.startedAt ?? job.createdAt + 2;
      const status: ThreadEntryStatus = t.status === 'doing' ? 'working' : t.status === 'done' || t.status === 'review' ? 'done' : t.status === 'blocked' ? 'blocked' : 'stopped';
      out.push({
        id: `turn:${t.id}`, at, kind: 'turn', from: roleId, roleId, taskId: t.id, title: t.title, status,
        text: t.result ?? t.live ?? (t.status === 'blocked' ? t.blockedReason ?? t.note : undefined),
        chips: (t.toolLog ?? []).map(l => ({ label: l.name, detail: l.detail, ok: l.ok })),
        ...(t.prompt ? { promptRef: { taskId: t.id, chars: t.prompt.length } } : {}),
      });
      for (const [i, c] of (t.checkResults ?? []).entries()) {
        out.push({ id: `check:${t.id}:${i}`, at: (t.finishedAt ?? at) + 1, kind: 'check', from: 'locai', roleId, taskId: t.id, title: `${c.kind}${c.target ? ` ${c.target}` : ''}`, text: c.detail, status: c.inconclusive ? 'not-run' : c.passed ? 'pass' : 'fail' });
      }
    }
  }

  for (const [i, r] of (job.acceptanceEvidence ?? []).entries()) {
    const criterion = job.acceptanceContract?.criteria.find(c => c.id === r.criterionId);
    const lines = evidenceLines(criterion?.script, r);
    /* Gate 5 — only the latest result per criterion can be watched (it is the one the files on disk match). */
    const latest = !(job.acceptanceEvidence ?? []).some(x => x.criterionId === r.criterionId && x.at > r.at);
    out.push({ id: `acceptance:${r.criterionId}:${r.at}:${i}`, at: r.at, kind: 'acceptance', from: 'locai', title: criterion?.statement ?? r.criterionId, text: r.detail, status: r.status === 'PASS' ? 'pass' : r.status === 'FAIL' ? 'fail' : 'not-run',
      evidence: { criterionId: r.criterionId, proof: proofOf(r), lines, canWatch: latest && lines.length > 0 } });
  }
  if (job.closingReview) {
    const c = job.closingReview;
    out.push({ id: `review:${c.at}`, at: c.at, kind: 'review', from: lead?.id ?? 'locai', roleId: lead?.id, title: `Lead review · ${c.outcome === 'achieved' ? 'achieved' : c.outcome === 'needs-repair' ? 'needs repair' : 'blocked'}`, text: [c.summary, ...c.defects.map(d => `• ${d}`)].filter(Boolean).join('\n'), status: c.outcome === 'achieved' ? 'pass' : 'fail' });
  }

  /* Gate 7 — a ticket job's own lines, and any task's provider lines (a copy not deleted, what a Stop left). */
  out.push(...buildThreadEntries(job));
  /* Gate 9 — files you attached, second opinions, the saved procedure. */
  out.push(...extraThreadEntries(job));

  for (const m of job.thread ?? []) {
    const name = roleName(m.roleId);
    /* v6.8.8.5 session 2 (Gate R, R2): a delivered note says which turn carried it (a repair's included), so the owner can see
       that a message sent before a repair was in that repair's turn. */
    if (m.kind === 'note') { const carried = m.state === 'delivered' && m.deliveredTaskId ? job.tasks.find(t => t.id === m.deliveredTaskId) : undefined;
      out.push({ id: m.id, at: m.at, kind: 'note', from: 'owner', roleId: m.roleId, taskId: m.taskId, title: `You → ${name}${carried ? ` · ${m.deliveredIn === 'tool-result' ? 'read during' : 'opened'} “${carried.title}”` : ''}`, text: m.text, status: m.state, message: m }); }
    else if (m.kind === 'question') out.push({ id: m.id, at: m.at, kind: 'question', from: m.roleId, roleId: m.roleId, taskId: m.taskId, title: `${name} asks you`, text: m.text, status: m.status === 'open' ? 'waiting' : m.status === 'answered' ? 'answered' : 'closed', message: m });
    else if (m.kind === 'answer') out.push({ id: m.id, at: m.at, kind: 'answer', from: 'owner', roleId: m.roleId, taskId: m.taskId, title: `You answered ${name}`, text: m.text, message: m });
    else if (m.kind === 'side-question') out.push({ id: m.id, at: m.at, kind: 'side', from: 'owner', roleId: m.roleId, taskId: m.taskId, title: `You asked ${name}`, text: m.text, message: m });
    else out.push({ id: m.id, at: m.at, kind: 'side', from: m.roleId, roleId: m.roleId, taskId: m.taskId, title: m.failed ? `${name} could not reply` : `${name} replied`, text: m.failed ?? m.text, status: m.failed ? 'fail' : undefined, message: m });
  }

  return out
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => (!filter.roleId || e.roleId === filter.roleId) && (!filter.taskId || e.taskId === filter.taskId))
    .sort((a, b) => a.e.at - b.e.at || a.i - b.i)
    .map(({ e }) => e);
}
