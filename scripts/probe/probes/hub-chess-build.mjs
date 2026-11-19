// v6.8.7.5 Gate 5 — stage hub-chess, part `build`: after Ty starts a job from the one box ("What do you want?"), presses Go
// and it ends, read the Hub page's numbers-and-flags row for that job (suite `hub-build`, src/utils/hubProbeRows.ts
// buildRow). Counts and flags only: never the ask, a question, an answer or a file. It also carries the most launcher
// connections held at one moment during the run (openWorst and what they were), for Gate 10. Gate 6c adds openHub (the
// Hub's own provider streams at that moment) and launcherWaitWorstMs (the longest a launcher request waited in the
// browser before it was sent). They are reported, never judged: no pass or fail turns on them.
import { askAndRead, freezesOf, notRunOf, say, count } from './hub-rows.mjs';

export const SUITE = 'hub-build';
export const OWNER_TIME = 'Expected owner time: under a minute (after the job in Checkpoint 2).';
export const ASK = 'Build: in LocAI open Hub › Mission Control › the job you just made from "What do you want?", so it is selected. It can be finished, stopped or waiting for your decision. Answer y when it is showing.';

const COUNTS = ['briefLines', 'questionsAsked', 'questionsAnswered', 'tasks', 'tasksDone', 'repairs', 'go', 'steer', 'notesDeliveredOnce', 'liveModels', 'criteria', 'provenLive', 'rehearsed', 'reviewed', 'notProven', 'failedOrNotRun', 'openWorst', 'openEvents', 'openReply', 'openDesk', 'openPoll', 'openWarm', 'openCall', 'openHub', 'launcherWaitWorstMs',
  // v6.8.8 Gate 0: screen freezes during the job (long tasks on the page, and the longest in ms). Reported, never judged.
  'longTasks', 'longTaskWorstMs'];
const FLAGS = ['fromBrief', 'planCheckOk', 'liveApproved', 'liveDeclined', 'finished', 'stopped', 'pausedForDecision', 'accepted'];

export const ended = m => m?.finished === true || m?.stopped === true || m?.pausedForDecision === true;

export function classifyBuild(row, rows = row ? 1 : 0) {
  const m = row?.metrics ?? {};
  const metrics = { rows, ...Object.fromEntries(COUNTS.map(k => [k, count(m[k])])), ...Object.fromEntries(FLAGS.map(k => [k, m[k] === true])) };
  if (!row) return { status: 'not-run', code: 'NO_BUILD_ROW', metrics };
  if (!ended(metrics)) return { status: 'not-run', code: 'JOB_NOT_ENDED', metrics };
  /* Pass: it started from the brief, the plan passed its check, one Go ran it, and every question asked was answered. */
  const fail = !metrics.fromBrief ? 'NOT_FROM_BRIEF' : !metrics.go ? 'NO_GO' : !metrics.planCheckOk ? 'PLAN_CHECK_FAILED'
    : metrics.questionsAnswered < metrics.questionsAsked ? 'QUESTION_NOT_ANSWERED' : !metrics.tasksDone ? 'NOTHING_BUILT'
      : metrics.liveModels && !metrics.liveApproved && !metrics.liveDeclined ? 'LIVE_PROOF_NOT_ASKED' : null;
  if (fail) return { status: 'fail', code: fail, metrics };
  return { status: 'pass', code: metrics.liveModels ? (metrics.liveApproved ? 'BUILT_LIVE_PROOF_APPROVED' : 'BUILT_LIVE_PROOF_DECLINED') : 'BUILT', metrics };
}

export async function run(ctx) {
  say(ctx, OWNER_TIME);
  const r = await askAndRead(ctx, { suite: SUITE, ask: ASK, ready: ended, waitingFor: 'the Hub page’s counts for a job that started from the box and is finished, stopped or waiting for your decision' });
  const nr = notRunOf(r); if (nr) return nr;
  const out = classifyBuild(r.row, r.rows);
  return { ...out, metrics: { ...out.metrics, waitedMs: r.waitedMs }, ...freezesOf(r.row) };
}
