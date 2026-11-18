// ── hubProbeRows.ts (v6.8.7.5 Gate 3) — THE ROWS THE hub-1 PROBE READS ────────
//
// Two numbers-and-flags rows, written to LocAI's local telemetry store whenever they change, read back by
// `npm run probe -- --stage hub-1` for this exact commit (scripts/probe/probes/hub-talk.mjs, hub-host.mjs).
//   hub-talk — the selected job's conversation: commands used (go, steer, queue, ask, accept), notes delivered,
//              questions asked and answered. Counts only.
//   hub-host — the open artifact's runtime receipts: what it asked for and the host's outcome code. Codes only.
// Never a goal, a prompt, a reply, a name, an id or file contents (house rule 1, probe rule 8).

import { putBenchRun } from './tai/telemetry/client';
import type { HubJob } from './hub';
import type { RuntimeReceipt } from './artifactRuntimeHost';
import { decisionTask } from './hubNextStep';

export const HUB_TALK_SUITE = 'hub-talk';
export const HUB_HOST_SUITE = 'hub-host';

export interface TalkRow {
  go: number; steer: number; queue: number; ask: number; askReplied: number; askFailed: number; accept: number;
  notesSent: number; notesDelivered: number; notesUndelivered: number;
  /** Notes delivered with a recorded time and turn: each one's single delivery. */
  notesDeliveredOnce: number;
  memberQuestions: number; memberAnswered: number; memberOpen: number;
  tasks: number; tasksDone: number; finished: boolean; benchmark: boolean;
  /** v6.8.7.5 Gate 3b — the job's end state: stopped (by you or the scheduler), or paused for your verification decision. */
  stopped: boolean; pausedForDecision: boolean;
}

/** The conversation counts for one job. Pure. */
export function talkRow(job: HubJob): TalkRow {
  const thread = job.thread ?? [];
  const events = job.events ?? [];
  const notes = thread.filter(m => m.kind === 'note' && !/^Answer to your earlier question/.test(m.text));
  const delivered = notes.filter(m => m.state === 'delivered');
  const sides = thread.filter(m => m.kind === 'side-question');
  const replies = thread.filter(m => m.kind === 'side-reply');
  const questions = thread.filter(m => m.kind === 'question');
  const approvals = events.filter(e => e.type === 'plan.approved').length;
  const planned = job.tasks.filter(t => !t.repairOfTaskId);
  return {
    go: approvals || (job.consentAt ? 1 : 0),
    steer: notes.filter(m => m.mode === 'steer').length,
    queue: notes.filter(m => m.mode === 'queue').length,
    ask: sides.length,
    askReplied: replies.filter(m => !m.failed && m.text.trim()).length,
    askFailed: replies.filter(m => !!m.failed).length,
    accept: events.filter(e => e.type === 'artifact.accepted').length,
    notesSent: notes.length,
    notesDelivered: delivered.length,
    notesUndelivered: notes.length - delivered.length,
    notesDeliveredOnce: delivered.filter(m => typeof m.deliveredAt === 'number' && !!m.deliveredIn).length,
    memberQuestions: questions.length,
    memberAnswered: questions.filter(m => m.status === 'answered').length,
    memberOpen: questions.filter(m => m.status === 'open').length,
    tasks: planned.length,
    tasksDone: planned.filter(t => t.status === 'done').length,
    finished: job.status === 'done' || (!!planned.length && planned.every(t => t.status === 'done')),
    benchmark: !!job.benchmarkId,
    stopped: job.status === 'stopped',
    pausedForDecision: !!decisionTask(job),
  };
}

export interface HostRow {
  receipts: number; completed: number; denied: number; failed: number;
  /** The newest receipt: its capability, last state and outcome code ('' when none). */
  lastCapability: string; lastState: string; lastCode: string;
  /** Distinct "capability · code" pairs seen in this session, newest first. */
  outcomes: string;
}

/** The runtime receipts of one open artifact session, as codes. Pure. */
export function hostRow(receipts: readonly RuntimeReceipt[]): HostRow {
  const sorted = [...receipts].sort((a, b) => b.startedAt - a.startedAt);
  const stateOf = (r: RuntimeReceipt) => r.states.at(-1)?.state ?? 'requested';
  const codeOf = (r: RuntimeReceipt) => r.error?.code ?? (stateOf(r) === 'completed' ? 'completed' : '');
  const last = sorted[0];
  return {
    receipts: sorted.length,
    completed: sorted.filter(r => stateOf(r) === 'completed').length,
    denied: sorted.filter(r => stateOf(r) === 'denied').length,
    failed: sorted.filter(r => ['failed', 'timed-out', 'cancelled'].includes(stateOf(r))).length,
    lastCapability: last?.capability ?? '', lastState: last ? stateOf(last) : '', lastCode: last ? codeOf(last) : '',
    outcomes: [...new Set(sorted.map(r => `${r.capability} · ${codeOf(r) || stateOf(r)}`))].slice(0, 8).join(', '),
  };
}

type Store = (run: Record<string, unknown>) => Promise<unknown>;

/** A writer that stores a row only when it differs from the last one it stored. */
export function probeRowWriter<T extends object>(suite: string, opts: { store?: Store; now?: () => number } = {}): (row: T) => boolean {
  const runId = `${suite}-${Date.now().toString(36)}`;
  let last = '';
  return row => {
    const key = JSON.stringify(row);
    if (key === last) return false;
    last = key;
    const source = typeof __LOCAI_SOURCE__ === 'undefined' ? { commit: 'unknown', tree: 'unknown', dirty: true } : __LOCAI_SOURCE__;
    const at = (opts.now ?? Date.now)();
    void Promise.resolve((opts.store ?? putBenchRun)({ id: `${runId}-${at}`, kind: 'probe', suiteId: suite, at, event: suite, runId, source, metrics: row })).catch(() => null);
    return true;
  };
}
