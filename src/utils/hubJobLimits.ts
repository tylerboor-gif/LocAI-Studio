// ── hubJobLimits.ts (v6.8.8.5 Gate L) — every limit a repository job can hit, said once ─────────────────────────────────
//
// Cause (Ty's Mac, 12-02, job_mx6e5hh4_xgr2 "Integrate gemini-4-neon"): the first task's seat made 12 tool calls, one per
// round, and stopped at a fixed 12 tool rounds per turn (hubThread DEFAULT_MAX_TOOL_ROUNDS, "not an owner-facing limit").
// Ty could not see it or change it; the Lead was not told it and planned a task of about 18 files; at the ceiling the
// engine's last request ran and then the turn was classed as a failure, so what the seat had read was thrown away.
//
// The class: a repository job had limits nobody could see, the planner did not know them, and hitting one discarded the
// work. So, in ONE description:
//   · `jobLimits(job)` is every limit, with its value. The engine (hub.ts runHubWorkerTurn), the Lead's planning turn
//     (`plannerLimitsText`), the seat's turn (`seatBudgetText`, the turn budget's notes), the sheet and Mission Control's
//     Settings (`limitRows`) all read it. Nothing else holds a copy.
//   · A limit that can stop a job is the owner's: shown before Go, changed there (`LIMIT_CHOICES`, `setLimit`).
//   · A per-turn limit is the Hub's to manage: a turn that reaches it ends with the seat's report, or with what it read,
//     and the task continues from that in a new turn (`judgeTurn`, `carryText`). Only an owner limit asks the owner.
//   · `taskFit` catches, before approval, a task that cannot fit, with the reason.
//   · `taskToolPlan` is what the estimate counts: the calls a task needs and the transcript re-sent on every round.
// Defaults are sized from the L7 rehearsal of the real plan (tests/hub-execution/v6885-gate-l-rehearsal.ts), not guessed.
// No import of hub.ts at runtime.

import type { HubJob, HubTask } from './hub';
import { TOOL_RESULT_CAP_CHARS, READ_RANGE_MAX_LINES, CHARS_PER_TOKEN } from './hubToolResult';
import { repairLimitOf } from './hubRepairLimit';
import { spendingAuthority } from './fullSendAuthority';
import { selectedPosture } from './spendPosture';

/** The owner's choices for each limit he sets (the sheet's spend limits stay $2, $5, $10, $20). */
export const LIMIT_CHOICES = {
  toolCallsPerTurn: [12, 16, 24, 32],
  turnsPerTask: [2, 4, 6, 8],
  ciWaitMinutes: [40, 60, 90],
  maxRepairs: [0, 1, 2, 3, 4, 5],   // v6.8.8.5 session 2 (R2): one more repair can be allowed from the stop, up to 5
  jobCeilingUsd: [2, 5, 10, 20],
  /** Each seat's own wallet (HubRole.ceilingUsd), always hard. Setting the spend limit before Go sets it too. */
  seatUsd: [1, 2, 5, 10, 20],
} as const;
export type OwnerLimitKey = keyof typeof LIMIT_CHOICES;

/** The defaults, sized for a repository job from the L7 rehearsal (see the header). */
export const DEFAULT_TOOL_CALLS_PER_TURN = 16;
export const DEFAULT_TURNS_PER_TASK = 4;
export const DEFAULT_CI_WAIT_MINUTES = 40;
/** The stream watchdog (streamWatchdog.ts STREAM_IDLE_MS) and the publisher's read wait (publisher.mjs READ_WAIT_MS), as shown. */
export const STREAM_IDLE_SECONDS = 180;
export const PUBLISHER_READ_WAIT_SECONDS = 120;
/** The plan's own limits (the plan request's "1–12 tasks"; the sheet's 1–40). */
export const PLAN_TASKS_MAX = 12;
/** What a tool call adds to the transcript, on average, in characters. Measured: job_mx6e5hh4_xgr2 task 1 grew from
 *  3,779 to 47,404 input tokens over 11 tool rounds (about 3,970 tokens, 13,900 characters a round). */
export const AVERAGE_TOOL_RESULT_CHARS = 13_900;
/** The engine's own round bound sits this far above the Hub's call budget, so the Hub's budget always decides first. */
export const ENGINE_ROUND_MARGIN = 2;
/** The calls left in a turn at which the seat is told to finish. */
export const NEAR_END_CALLS = 2;
/** What a continuation carries of a turn's tool results when the seat wrote no usable notes. */
export const CARRY_RESULT_CHARS = 96_000;
/** What is stored on the task of a carry (a reload continues from this). */
export const CARRY_KEEP_CHARS = 24_000;

export interface JobLimitSettings { toolCallsPerTurn?: number; turnsPerTask?: number; ciWaitMinutes?: number }

export interface JobLimits {
  /** Tool calls one seat's turn may make (each read, search, list or edit is one). The Hub counts them. */
  toolCallsPerTurn: number;
  /** Turns one task may take; a turn that reaches its call budget continues in the next from what it kept. */
  turnsPerTask: number;
  /** The engine's own round bound: a backstop above the call budget. */
  engineRounds: number;
  toolResultChars: number;
  readRangeLines: number;
  ciWaitMinutes: number;
  streamIdleSeconds: number;
  publisherReadWaitSeconds: number;
  maxRepairs: number;
  /** The job's spend limit, and whether it stops the job (see `spendRule`). */
  spendUsd: number;
  spendStops: boolean;
  /** The smallest seat wallet (each seat's own hard limit); 0 when no seat has one. */
  seatUsd: number;
  planTasksMax: number;
}

type LimitJob = Pick<HubJob, 'settings'> & { roles?: ReadonlyArray<{ ceilingUsd: number }> };
const pick = (v: unknown, choices: readonly number[], fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= Math.min(...choices) && v <= 1000 ? Math.floor(v) : fallback;

/**
 * Whether the job's spend limit stops it: exactly what the broker enforces (fullSendAuthority `spendingAuthority`). Each
 * request is reserved against `enforcedJobCeilingUsd`; with an Advisory posture that is 0 and the amount is an alert
 * only. Each seat's own wallet (`ceilingUsd`) is always hard. The sheet's spend limit is a deliberate hard choice
 * (`setLimit` writes a user-selected hard posture), so after the sheet the job stops before passing it.
 */
export function spendRule(job: LimitJob): { usd: number; stops: boolean } {
  const a = spendingAuthority(job as never);
  return { usd: Math.max(0, a.targetUsd ?? 0), stops: a.knownCeilingMode === 'hard' && (a.enforcedJobCeilingUsd ?? 0) > 0 };
}

export function jobLimits(job: LimitJob): JobLimits {
  const s = (job.settings as { limits?: JobLimitSettings }).limits ?? {};
  const calls = pick(s.toolCallsPerTurn, LIMIT_CHOICES.toolCallsPerTurn, DEFAULT_TOOL_CALLS_PER_TURN);
  const spend = spendRule(job);
  return {
    toolCallsPerTurn: calls,
    turnsPerTask: pick(s.turnsPerTask, LIMIT_CHOICES.turnsPerTask, DEFAULT_TURNS_PER_TASK),
    engineRounds: calls + ENGINE_ROUND_MARGIN,
    toolResultChars: TOOL_RESULT_CAP_CHARS,
    readRangeLines: READ_RANGE_MAX_LINES,
    ciWaitMinutes: pick(s.ciWaitMinutes, LIMIT_CHOICES.ciWaitMinutes, DEFAULT_CI_WAIT_MINUTES),
    streamIdleSeconds: STREAM_IDLE_SECONDS,
    publisherReadWaitSeconds: PUBLISHER_READ_WAIT_SECONDS,
    maxRepairs: repairLimitOf(job.settings),
    spendUsd: spend.usd,
    spendStops: spend.stops,
    seatUsd: Math.min(...(job.roles ?? []).map(r => r.ceilingUsd).filter(n => n > 0), Number.POSITIVE_INFINITY) === Number.POSITIVE_INFINITY ? 0
      : Math.min(...(job.roles ?? []).map(r => r.ceilingUsd).filter(n => n > 0)),
    planTasksMax: PLAN_TASKS_MAX,
  };
}

/** A settings patch for one owner limit, held to its choices. Spend and repairs keep their own fields. */
export function setLimit(settings: HubJob['settings'], key: OwnerLimitKey, value: number): Partial<HubJob['settings']> {
  const choices = LIMIT_CHOICES[key] as readonly number[];
  /* The spend limit is any amount (Settings types it); the sheet offers $2, $5, $10 and $20. Every other limit is a choice. */
  if (key === 'jobCeilingUsd' || key === 'seatUsd' ? !(Number.isFinite(value) && value >= 0) : !choices.includes(value)) throw new Error(`${key} must be one of ${choices.join(', ')}.`);
  /* The sheet's limit is a stop, said and enforced the same: a user-selected hard posture at that amount. */
  /* Unless the owner allowed seats with unknown prices: then no hard stop can be kept (the broker would refuse every
     unproven request), the posture stays as it is, and the sheet and the Spending row say "an alert only". */
  if (key === 'jobCeilingUsd') return settings.allowUnknownSpend ? { jobCeilingUsd: value } : { jobCeilingUsd: value, spendPosture: selectedPosture('hard', value) };
  if (key === 'maxRepairs') return { maxRepairs: value };
  if (key === 'seatUsd') return {}; // a seat wallet lives on each role (hub.ts updateJobLimit), not in settings
  const limits = { ...((settings as { limits?: JobLimitSettings }).limits ?? {}), [key]: value };
  return { limits } as Partial<HubJob['settings']>;
}

// ── What the owner sees (the sheet and Mission Control's Settings) ─────────────────────────────────────────────────

export interface LimitRow {
  key: OwnerLimitKey | 'toolResultChars' | 'outputTokens' | 'streamIdle' | 'publisherReadWait' | 'planning' | 'planTasks';
  label: string;
  value: string;
  /** The owner sets it (before Go, on the sheet and in Settings). */
  ownerSets: boolean;
  current?: number;
  choices?: readonly number[];
  /** What happens when it is reached, and what is kept. */
  whenHit: string;
}

const usd = (n: number) => `$${n.toFixed(2)}`;

export function limitRows(job: LimitJob): LimitRow[] {
  const l = jobLimits(job);
  return [
    { key: 'jobCeilingUsd', label: 'Spend limit', value: usd(l.spendUsd), ownerSets: true, current: l.spendUsd, choices: LIMIT_CHOICES.jobCeilingUsd,
      whenHit: l.spendStops ? 'The job stops before the request that would pass it. Everything done so far is kept; you can raise it and continue.'
        : 'An alert only: the job does not stop at this amount.' },
    { key: 'seatUsd', label: 'Each seat\'s wallet', value: l.seatUsd ? usd(l.seatUsd) : 'none', ownerSets: true, current: l.seatUsd, choices: LIMIT_CHOICES.seatUsd,
      whenHit: 'A seat that would pass its own wallet stops for you before the request, with its work kept; you can raise it and continue. Setting the spend limit before Go sets every wallet to it.' },
    { key: 'maxRepairs', label: 'Repairs', value: String(l.maxRepairs), ownerSets: true, current: l.maxRepairs, choices: LIMIT_CHOICES.maxRepairs,
      whenHit: l.maxRepairs === 0 ? 'A failed check stops for you; nothing is retried.' : `After ${l.maxRepairs} repair${l.maxRepairs === 1 ? '' : 's'} of a task the job stops for you. The change and its checks are kept.` },
    { key: 'toolCallsPerTurn', label: 'Tool calls per turn', value: String(l.toolCallsPerTurn), ownerSets: true, current: l.toolCallsPerTurn, choices: LIMIT_CHOICES.toolCallsPerTurn,
      whenHit: 'The seat is told two calls before the end, then writes its report. The task continues in a new turn from that report, or from what it read. It does not stop the job.' },
    { key: 'turnsPerTask', label: 'Turns per task', value: String(l.turnsPerTask), ownerSets: true, current: l.turnsPerTask, choices: LIMIT_CHOICES.turnsPerTask,
      whenHit: `A task that is not finished after ${l.turnsPerTask} turns (${l.turnsPerTask * l.toolCallsPerTurn} tool calls) stops for you, with its notes kept. You can give it more turns.` },
    { key: 'ciWaitMinutes', label: 'CI wait', value: `${l.ciWaitMinutes} min`, ownerSets: true, current: l.ciWaitMinutes, choices: LIMIT_CHOICES.ciWaitMinutes,
      whenHit: 'If the CI Mac has not finished, LocAI says it could not read the result. The pushed change is kept; you can check again.' },
    { key: 'toolResultChars', label: 'One tool result', value: `${l.toolResultChars.toLocaleString('en-US')} characters`, ownerSets: false,
      whenHit: `A longer result is cut, and the seat is told how to ask for the rest (a file in ranges of up to ${l.readRangeLines} lines).` },
    { key: 'outputTokens', label: 'One reply', value: 'the model\'s own output limit', ownerSets: false,
      whenHit: 'A reply cut at the limit continues in a new turn from the text that arrived.' },
    { key: 'streamIdle', label: 'A reply that stalls', value: `${l.streamIdleSeconds / 60} min`, ownerSets: false,
      whenHit: 'The turn ends; the task continues in a new turn from what it read.' },
    { key: 'publisherReadWait', label: 'GitHub read wait', value: `${l.publisherReadWaitSeconds} s`, ownerSets: false,
      whenHit: 'A read that waits longer says "the publisher was busy"; try again. Nothing is lost.' },
    { key: 'planning', label: 'Planning', value: `twice its estimate, at most a quarter of the spend limit${l.spendUsd ? ` ($${(l.spendUsd / 4).toFixed(2)})` : ''}`, ownerSets: false,
      whenHit: 'Planning is not sent, and says why. Raise the spend limit, or shorten the brief.' },
    { key: 'planTasks', label: 'Plan size', value: `1–${l.planTasksMax} tasks`, ownerSets: false,
      whenHit: 'A plan with a task that cannot fit its turns is caught before you approve it, with the reason.' },
  ];
}

/** One line for the sheet's spend box and Mission Control's spend strip: the same true thing in both. */
export function spendLine(job: LimitJob): string {
  const l = jobLimits(job);
  if (!l.spendUsd) return 'Spend limit: none set';
  return l.spendStops ? `Spend limit ${usd(l.spendUsd)} · the job stops before passing it` : `Spend target ${usd(l.spendUsd)} · an alert only, the job does not stop`;
}

/** One line for Mission Control's Settings row: the owner's per-task limits in force. */
export function limitsSummary(job: LimitJob): string {
  const l = jobLimits(job);
  return `${l.toolCallsPerTurn} calls a turn · ${l.turnsPerTask} turns a task · ${l.maxRepairs} repair${l.maxRepairs === 1 ? '' : 's'} · CI wait ${l.ciWaitMinutes} min`;
}

// ── What the Lead is told (the planning turn) ───────────────────────────────────────────────────────────────────────

export function plannerLimitsText(job: LimitJob): string {
  const l = jobLimits(job);
  return [
    'LIMITS OF THIS JOB (plan tasks that fit them):',
    `- A seat's turn makes at most ${l.toolCallsPerTurn} tool calls; each read, search, list or edit is one. A task may take up to ${l.turnsPerTask} turns, each continuing from the seat's own notes, so a task has at most ${l.toolCallsPerTurn * l.turnsPerTask} calls.`,
    `- Reading a file takes at least one call; a large file takes one per ${l.readRangeLines} lines. A tool result over ${l.toolResultChars.toLocaleString('en-US')} characters is cut.`,
    `- So a task should name at most about ${Math.floor(l.toolCallsPerTurn * l.turnsPerTask / 2)} files to read. Split a larger reading task by area, and give each task the files it needs.`,
    `- ${l.spendStops ? `The job stops at ${usd(l.spendUsd)}` : 'The job has no hard spend stop'}; every round of a turn re-sends the turn so far, so fewer, smaller tasks cost less.`,
  ].join('\n');
}

// ── What the seat is told (its turn) ────────────────────────────────────────────────────────────────────────────────

export function seatBudgetText(job: LimitJob): string {
  const l = jobLimits(job);
  return `TURN BUDGET: this turn may make ${l.toolCallsPerTurn} tool calls (each read, search, list or edit is one). LocAI tells you when ${NEAR_END_CALLS} are left: then stop calling tools and write your report from what you have. ${SCOPE_RULE} LocAI continues your task in a new turn from your report while REMAINING names work of your task (up to ${l.turnsPerTask} turns). A tool result over ${l.toolResultChars.toLocaleString('en-US')} characters is cut: read a large file in ranges of up to ${l.readRangeLines} lines.`;
}

/** v6.8.8.5 session 4 (Gate 0.1): what a report's two closing lines mean, said the same in the turn budget, the near-end
 *  note and the refusal. Cause (job_mx7mlc44_6mv6, 12-03): the seat was told "if the task is not finished, end with
 *  REMAINING", and it reads the whole job's "It is done when" list, so its REMAINING named the lifecycle registry, the hub
 *  roster and the request-shape test (other tasks' work) and "type-checking is unproven" (a check it cannot run). Any
 *  REMAINING line kept the task open, so it could never finish: turns 6 to 8 changed no file and each ended REMAINING. */
export const SCOPE_RULE = 'If work of YOUR task (its own files and steps) is left, end the report with a line that starts "REMAINING:" and list only that work. Work you found that belongs to other tasks or the Lead, and checks you cannot run here (type-checking, tests, CI), go under a line that starts "FOR LATER:"; they do not keep your task open, and LocAI passes them on to the later tasks and the Lead. When nothing of your task is left, write no REMAINING line.';

/** The Hub's count of one turn's tool calls, engine by engine the same: every engine calls back through hub.ts onFileTool. */
export class TurnBudget {
  readonly calls: Array<{ name: string; detail: string; result: string }> = [];
  refused = 0;
  constructor(readonly perTurn: number, readonly turnNo: number, readonly turns: number) {}
  get used(): number { return this.calls.length; }
  get spent(): boolean { return this.used >= this.perTurn; }
  /** The answer to a call made after the budget is spent; the call is not run. */
  refusal(): string {
    this.refused += 1;
    return this.turns > 1
      ? `Not run: this turn's ${this.perTurn} tool calls are used. Stop calling tools and write your report now from what you have. If work of your task is left, end with a line that starts "REMAINING:" listing only that work (other tasks' work and checks you cannot run go under "FOR LATER:"); LocAI continues your task in a new turn with your report.`
      : `Not run: this turn's ${this.perTurn} tool calls are used. Stop calling tools and write your answer now from what you have.`;
  }
  record(name: string, detail: string, result: string): string {
    this.calls.push({ name, detail, result });
    const left = this.perTurn - this.used;
    if (left === NEAR_END_CALLS) return `\n\n[LocAI: ${left} tool calls are left in this turn of ${this.perTurn}. Finish what you are reading, then write your report.]`;
    if (left === 0) return this.turns > 1 ? `\n\n[LocAI: that was the last tool call of this turn. Write your report now. If work of your task is left, end with "REMAINING:" and only that work; other tasks' work and checks you cannot run go under "FOR LATER:".]`
      : `\n\n[LocAI: that was the last tool call of this turn. Write your answer now.]`;
    return '';
  }
}

// ── When a turn ends at a limit: what is kept, and whether the task continues ──────────────────────────────────────

export type TurnEndReason = 'tool-calls' | 'tool-ceiling' | 'truncated' | 'stalled' | 'interrupted' | 'remaining';
export interface TurnCarry {
  /** Turns already taken on this task. */
  turns: number;
  /** Why the last one ended. */
  why: TurnEndReason;
  /** The seat's own notes, newest last. */
  notes: string[];
  /** Every tool call made so far on this task, as one line each. */
  calls: string[];
  /** The tool results of a turn that left no usable notes, newest last, held to CARRY_RESULT_CHARS. */
  results: string;
  /** Session 4 (Gate 0.1): the task has changed a file in some turn, and how many turns in a row since changed none. */
  edited?: boolean;
  idle?: number;
}

/** A line that starts "REMAINING:", also when a model dresses it as markdown ("**REMAINING:**", "- REMAINING:", "## REMAINING:"). */
export const REMAINING = /^[ \t]*(?:[-*>#]+[ \t]*)?(?:\*\*|__)?REMAINING(?:\*\*|__)?[ \t]*:/im;
/** A report is usable when it says something: more than a line of words. */
export const usableReport = (text: string): boolean => text.replace(/\s+/g, ' ').trim().length >= 60;
const callLine = (c: { name: string; detail: string; result: string }) => `${c.name}${c.detail ? ` ${c.detail}` : ''} (${c.result.length.toLocaleString('en-US')} characters)`;

/** The line that opens a report's section for work that is not the task's own (Gate 0.1, SCOPE_RULE). */
export const FOR_LATER = /^[ \t]*(?:[-*>#]+[ \t]*)?(?:\*\*|__)?FOR[ \t]+LATER(?:\*\*|__)?[ \t]*:/im;
/** A heading after the REMAINING section ends it ("## Risks", "**Risks for the Lead**"). */
const HEADING = /^[ \t]*(?:#{1,6}[ \t]+\S|(?:\*\*|__)[^*_\n]{2,60}(?:\*\*|__)[ \t]*:?[ \t]*$)/m;
/** An item that is not this task's own work: another task's or the Lead's, or a check the seat cannot run here. Used for a
 *  report written before the seat was told SCOPE_RULE, or by a seat that put such an item under REMAINING anyway. Read
 *  from job_mx7mlc44_6mv6's real reports: "Other tasks still have to add Neon to the lifecycle registry…", "…belong to
 *  other tasks but are needed before the completeness test can pass", "nothing has been run, so type-checking … unproven". */
const NOT_MINE = /\b(?:belongs?|belonging)\s+to\b|\b(?:other|another|later|separate)\s+tasks?\b|\btask\s+\d+\s+(?:owns?|will|has|must|should|adds?)\b|\bfor\s+the\s+Lead\b|\b(?:can(?:not|'t)|could(?:n't|\s+not)|unable\s+to|not\s+able\s+to)\s+(?:be\s+)?(?:run|verif\w*|check\w*|prove\w*|test\w*|type-?check\w*)\b|\bunproven\b|\bnothing\s+(?:has\s+been|was)\s+(?:run|tested|checked|verified)\b|\b(?:not\s+(?:yet\s+)?(?:been\s+)?(?:run|verified|type-?checked))\b/i;
const NONE = /^(?:none|nothing|n\/a|nothing (?:is )?left|no(?:thing)? (?:more|further) work)\.?$/i;
const sectionAfter = (text: string, at: RegExp): string => {
  const m = at.exec(text);
  if (!m) return '';
  const rest = text.slice(m.index + m[0].length).replace(/^(?:\*\*|__)/, '');
  const ends = [FOR_LATER, HEADING, REMAINING].map(r => rest.search(r)).filter(i => i >= 0);
  return rest.slice(0, ends.length ? Math.min(...ends) : rest.length).trim();
};
/** A section's items: its bullet or numbered lines, or "(1) … (2) …" written on one line, or the whole section as one. */
export function sectionItems(section: string): string[] {
  const text = section.trim();
  if (!text) return [];
  const lines = text.split('\n');
  const bullet = /^[ \t]*(?:[-*•]|\d+[.)]|\(\d+\))[ \t]+/;
  let items: string[] = [];
  if (lines.filter(l => bullet.test(l)).length >= 1 && lines.length > 1) {
    for (const l of lines) { if (bullet.test(l) || !items.length) items.push(l.replace(bullet, '')); else items[items.length - 1] += ` ${l.trim()}`; }
  } else if (/\(\d+\)\s/.test(text)) {
    items = text.split(/\s*\(\d+\)\s+/);
  } else items = [text];
  return items.map(i => i.replace(/\s+/g, ' ').trim()).filter(i => i && !NONE.test(i));
}
/** Session 4 (Gate 0.1): a report's REMAINING items, split into the task's own (`mine`, which keep it open) and the rest
 *  (`later`: its FOR LATER section and any REMAINING item that is another task's, the Lead's, or a check it cannot run). */
export function remainingItems(text: string): { mine: string[]; later: string[] } {
  const mine: string[] = [], later = sectionItems(sectionAfter(text, FOR_LATER));
  for (const item of sectionItems(sectionAfter(text, REMAINING))) (NOT_MINE.test(item) ? later : mine).push(item);
  return { mine, later };
}
/** A report that says ITS task is not finished: a "REMAINING:" line naming work of its own (Gate 0.1). Another task's work
 *  and checks the seat cannot run do not keep a task open. */
export const reportsRemaining = (text: string): boolean => remainingItems(text).mine.length > 0;
/** A tool call that changes a file (the stall rule counts them). */
const EDITS = /edit|write|create|delete|patch|apply|rename|move/i;
/** A writing task that changed files and then changed none in this many turns in a row stops for the owner (Gate 0.1). */
export const IDLE_TURNS_STOP = 2;

/**
 * The turn is over: is the task done, or does it continue, and from what? A report with a "REMAINING:" line is never
 * done, whether or not the turn spent its last call: the seat is told to stop when 2 calls are left and say what is left
 * (v6.8.8.5 session 3, Gate 0.1: job_mx7mlc44_6mv6's writer did exactly that at 15 of 16, and the task was judged done).
 * Otherwise a turn that ended on its own with a reply is done, and a turn that reached a limit is done when its report
 * is usable. A task that continues does so from the report when there is one, else from the tool results it read (so
 * nothing is read twice).
 */
export function judgeTurn(a: { text: string; budget: TurnBudget; ended?: Exclude<TurnEndReason, 'tool-calls' | 'remaining'>; prior?: TurnCarry }):
  { done: true } | { done: false; carry: TurnCarry } {
  const remaining = reportsRemaining(a.text);
  const reached = a.ended ?? (a.budget.spent ? 'tool-calls' as const : remaining ? 'remaining' as const : undefined);
  const usable = usableReport(a.text);
  if (!reached) return { done: true };
  if (usable && !remaining && reached !== 'truncated' && reached !== 'interrupted') return { done: true };
  const prior = a.prior;
  const notes = usable ? [...(prior?.notes ?? []), a.text.trim()] : prior?.notes ?? [];
  const partial = !usable && a.text.trim() ? `${reached === 'truncated' ? 'Your reply, cut where it stopped' : 'What you had written'}:\n${a.text.trim()}\n\n` : '';
  /* The results are carried whole, newest first, up to CARRY_RESULT_CHARS. One that does not fit is not cut silently: its
     call line says it was not carried, so the seat knows to read it again if it needs it. */
  let room = CARRY_RESULT_CHARS - (usable ? 0 : (prior?.results ?? '').length + partial.length);
  const carried = new Set<number>();
  if (!usable) for (let i = a.budget.calls.length - 1; i >= 0; i--) {
    const size = a.budget.calls[i].result.length + 80;
    if (size <= room) { carried.add(i); room -= size; }
  }
  const results = usable ? prior?.results ?? ''
    : `${prior?.results ?? ''}${partial}${a.budget.calls.map((c, i) => carried.has(i) ? `--- ${callLine(c)} ---\n${c.result}` : '').filter(Boolean).join('\n\n')}`;
  const lines = a.budget.calls.map((c, i) => usable || carried.has(i) ? callLine(c) : `${callLine(c)} — not carried (too large to keep with the rest); read it again if you need it`);
  const edits = a.budget.calls.some(c => EDITS.test(c.name));
  const edited = !!prior?.edited || edits;
  return { done: false, carry: { turns: (prior?.turns ?? 0) + 1, why: reached, notes, calls: [...(prior?.calls ?? []), ...lines], results, edited, idle: edits || !edited ? 0 : (prior?.idle ?? 0) + 1 } };
}

const WHY: Record<TurnEndReason, string> = {
  'tool-calls': 'used its tool calls',
  'tool-ceiling': 'reached the engine\'s round limit',
  truncated: 'was cut at the model\'s output limit',
  stalled: 'stalled (no reply for a while)',
  interrupted: 'was stopped for you (a limit you set)',
  remaining: 'ended with a report that names what is left (REMAINING)',
};
export const turnEndWords = (why: TurnEndReason) => WHY[why];

/** Session 4 (Gate 0.3): an earlier report, in short: its first line of words and how many of its own items were left. */
export const CARRY_DIGEST_CHARS = 280;
export function noteDigest(note: string): string {
  const first = note.split('\n').map(l => l.replace(/^[\s#>*_-]+/, '').replace(/[*_`]+/g, '').trim()).find(l => l.length >= 12) ?? note.trim();
  const short = first.length > CARRY_DIGEST_CHARS ? `${first.slice(0, CARRY_DIGEST_CHARS - 1)}…` : first;
  const left = remainingItems(note).mine.length;
  return `${short}${left ? ` (${left} item${left === 1 ? '' : 's'} of the task left then)` : ''}`;
}

/** The continuation the next turn is given. Session 4 (Gate 0.3): the latest report whole and each earlier one in short.
 *  Before, every report was carried whole, so job_mx7mlc44_6mv6's first request grew from 10.5k to 24.8k tokens over six
 *  turns, and each turn wrote the notes to the cache again. What an earlier turn did is in the latest report and the call
 *  list; the latest report is the seat's own account of where the task stands. */
export function carryText(carry: TurnCarry, limits: Pick<JobLimits, 'turnsPerTask'>): string {
  const n = carry.notes.length, latest = carry.notes[n - 1];
  return [
    `\n\nCONTINUING THIS TASK: this is turn ${carry.turns + 1} of up to ${limits.turnsPerTask}. Your last turn ${WHY[carry.why]}. LocAI kept what it did; continue from it. Do not repeat the calls below: what they returned is in your notes${carry.results ? ' or below' : ''}, except a call marked "not carried". ${SCOPE_RULE}`,
    n ? `YOUR NOTES SO FAR:\n${[...carry.notes.slice(0, -1).map((note, i) => `(turn ${i + 1}, in short) ${noteDigest(note)}`), `(turn ${n}, your last report)\n${latest}`].join('\n\n')}` : '',
    carry.calls.length ? `TOOL CALLS ALREADY MADE (${carry.calls.length}):\n${carry.calls.map((c, i) => `${i + 1}. ${c}`).join('\n')}` : '',
    carry.results ? `WHAT THOSE CALLS RETURNED (kept by LocAI):\n${carry.results}` : '',
  ].filter(Boolean).join('\n\n');
}

/** The copy stored on the task (a reload continues from it): the notes and calls whole, the results to what fits. */
export function storedCarry(carry: TurnCarry): TurnCarry {
  const fixed = carry.notes.join('').length + carry.calls.join('').length;
  return { ...carry, results: carry.results.slice(-Math.max(0, CARRY_KEEP_CHARS - fixed)) };
}

/** The Hub ends a turn early on these and continues the task; anything else is the scheduler's (recovery, or the owner). */
export function turnEndOf(error: unknown): Exclude<TurnEndReason, 'tool-calls' | 'interrupted' | 'remaining'> | null {
  const name = (error as { name?: string })?.name;
  const msg = String((error as { message?: string })?.message ?? error ?? '').toLowerCase();
  if (name === 'AbortError' || /\babort|cancel/.test(msg)) return null;
  if (name === 'StreamStallError' || /stall|sent nothing for \d+ seconds|no (?:data|reply|bytes) for/.test(msg)) return 'stalled';
  if (/tool.*(?:ceiling|round.*(?:limit|budget))|kept requesting tools|round limit/.test(msg)) return 'tool-ceiling';
  if (/^truncated\b|max[_-]?(?:output[_-]?)?tokens|finish reason.?length/.test(msg)) return 'truncated';
  return null;
}

/** A task that used every turn it was given: the owner's limit, so the owner decides. */
export class TaskTurnsSpentError extends Error {
  constructor(readonly turns: number, readonly calls: number, readonly idle = false) {
    super(idle
      ? `No progress: ${IDLE_TURNS_STOP} turns in a row changed no file after earlier changes (${turns} turns, ${calls} tool calls), and its report still names work left. Its notes are kept. Choose how it goes on.`
      : `Turns per task reached: ${turns} turns (${calls} tool calls) and the task is not finished. Its notes are kept. Choose how it goes on.`);
    this.name = 'TaskTurnsSpentError';
  }
}

// ── Before approval: does each task fit? And what will it cost? ─────────────────────────────────────────────────────

const PATH = /(?:^|[\s`'"(,])((?:[\w.@-]+\/)+[\w.@-]+\.[A-Za-z]{1,5})\b/g;
const ATTACHED = /\b[\w.-]+\.(?:md|txt|json|csv)\b/g;
/** A file named without its folder ("gemini.ts/modelCapabilities.ts" is two files, not one path). */
const BARE = /\b[\w-]+(?:\.[\w-]+)*\.(?:tsx?|mjs|cjs|jsx?|css|swift|py)\b/g;

/** The files a task names (paths in its title and detail, and named job inputs). */
export function namedFiles(task: Pick<HubTask, 'title' | 'detail'>, inputs: readonly string[] = []): string[] {
  const text = `${task.title}\n${task.detail}`;
  const out = new Set<string>();
  for (const m of text.matchAll(PATH)) if ((m[1].match(/\.[A-Za-z]{1,5}(?=\/|$)/g) ?? []).length === 1) out.add(m[1]);
  for (const m of text.matchAll(ATTACHED)) if (inputs.includes(m[0])) out.add(m[0]);
  const bases = new Set([...out].map(p => p.split('/').pop()));
  for (const m of text.matchAll(BARE)) if (!bases.has(m[0])) { bases.add(m[0]); out.add(m[0]); }
  return [...out];
}

/** The calls a task is expected to need: two a named file (a find and a read, a read in two ranges, or a read and an
 *  edit), and the report. Measured on job_mx6e5hh4_xgr2 task 1: 12 calls covered 6 of its 17 files; the L7 rehearsal's
 *  seats made 8 to 20 calls a task. */
export function taskToolPlan(task: Pick<HubTask, 'title' | 'detail'>, _writes: boolean, inputs: readonly string[] = []): { files: number; calls: number } {
  const files = namedFiles(task, inputs).length;
  return { files, calls: Math.max(3, files * 2 + 1) };
}

/* v6.8.8.5 session 5 (X6, from Ty's GPT-6.2 Sol and Astra job): the shown per-task figure was $0.61 and $0.62; the tasks
   cost $2.04 and at least $1.17. Cause: the calls a task was assumed to make came from the files its text names (at least
   three, about seven here: one turn), while a repository writing task on Ty's Mac makes 30 to 66 calls over three to eight
   turns, each re-sending the turn so far (Neon's: 42 calls in its first four turns, 66 in all; Sol's: 30 or more). The
   job-level figure in RESUME ($3.50 to $6.00) was right because it came from real turns. A writing task is now estimated on
   that basis: the median calls of the finished writing tasks this Mac has run, or, with none yet, three full turns. */
export const WRITER_DEFAULT_TURNS = 3;
type CallsTask = { status?: string; repairOfTaskId?: string; roleId?: string; toolLog?: readonly unknown[]; turnCarry?: { calls?: readonly unknown[] }; writerTurns?: ReadonlyArray<{ tools?: readonly unknown[] }> };
type CallsJob = { codeJob?: unknown; roles: ReadonlyArray<{ id: string; canWrite?: boolean }>; tasks: readonly CallsTask[] };
/** How many tool calls a finished task made: its full call list where kept, else its per-turn tool lists, else its log (kept to 30). */
export const callsMade = (t: CallsTask): number => Math.max(t.turnCarry?.calls?.length ?? 0, (t.writerTurns ?? []).reduce((n, w) => n + (w.tools?.length ?? 0), 0), t.toolLog?.length ?? 0);
/** The calls a repository writing task makes, from the finished writing tasks of earlier repository jobs (median), or null. */
export function observedWriterCalls(jobs: readonly CallsJob[]): { calls: number; samples: number } | null {
  const v = jobs.filter(j => j.codeJob).flatMap(j => j.tasks.filter(t => t.status === 'done' && !t.repairOfTaskId && j.roles.find(r => r.id === t.roleId)?.canWrite).map(callsMade)).filter(n => n > 0).sort((a, b) => a - b);
  return v.length ? { calls: v[Math.floor((v.length - 1) / 2)], samples: v.length } : null;
}
/** The calls to estimate a task at: a writing task in a repository job on the observed basis, never below what its named files need. */
export function estimatedTaskCalls(task: Pick<HubTask, 'title' | 'detail'>, writes: boolean, repository: boolean, perTurn: number, history: { calls: number } | null): number {
  const named = taskToolPlan(task, writes).calls;
  if (!writes || !repository) return named;
  return Math.max(named, history?.calls ?? WRITER_DEFAULT_TURNS * perTurn);
}

export interface TaskFit { fits: boolean; files: number; calls: number; capacity: number; turns: number; reason?: string }
export function taskFit(job: LimitJob, task: Pick<HubTask, 'title' | 'detail'>, writes: boolean, inputs: readonly string[] = []): TaskFit {
  const l = jobLimits(job), plan = taskToolPlan(task, writes, inputs), capacity = l.toolCallsPerTurn * l.turnsPerTask;
  const turns = Math.ceil(plan.calls / l.toolCallsPerTurn);
  /* A file needs at least one call: a task that names more files than it has calls cannot read them. */
  if (plan.files > capacity) {
    return { fits: false, ...plan, capacity, turns, reason: `"${task.title}" names ${plan.files} files, and a task has at most ${capacity} tool calls (${l.toolCallsPerTurn} a turn × ${l.turnsPerTask} turns). Split it, or raise "Turns per task".` };
  }
  return { fits: true, ...plan, capacity, turns };
}

/**
 * The input a task re-sends, turn by turn: every round re-sends the turn so far (its prompt, then each tool result).
 * A turn that reaches its budget continues from its notes, which start the next turn small.
 */
export function taskInputChars(a: { promptChars: number; calls: number; perTurn: number; resultChars?: number; carryChars?: number }): { inputChars: number; requests: number; turns: number; freshChars: number } {
  const g = a.resultChars ?? AVERAGE_TOOL_RESULT_CHARS;
  let left = Math.max(0, a.calls), inputChars = 0, requests = 0, turns = 0, freshChars = 0;
  do {
    const c = Math.min(left, a.perTurn), base = a.promptChars + (turns ? a.carryChars ?? 4_000 : 0);
    /* c tool rounds and the reply: c + 1 requests, the i-th carrying i results. */
    for (let i = 0; i <= c; i++) inputChars += base + i * g;
    /* v6.8.8.5 session 3 (Gate 0.4): each round re-sends the one before it, which the provider has cached; what is new to
       it in a turn is the turn's last context, once (the rest of inputChars is read from the cache). */
    freshChars += base + c * g;
    requests += c + 1; turns += 1; left -= c;
  } while (left > 0);
  return { inputChars, requests, turns, freshChars };
}
export const charsToTokens = (chars: number) => Math.ceil(chars / CHARS_PER_TOKEN);
