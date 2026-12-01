// v6.8.7.5 Gate 7 — stage hub-build, part `run`: after Ty starts a job from a GitHub ticket (Work › the ticket › Fix with
// the Hub), presses Go, approves the sheet and the run ends, read the Hub page's numbers-and-flags row for that job
// (suite `hub-build`, src/utils/hubProbeRows.ts buildRow). Counts and flags only: never the issue, the plan, a path or a
// reply. The probe never spends, creates or sends.
//
// v6.8.8.4 Gate E (E3): any repository job counts (from a ticket, from "Integrate with the Hub", or from the box with LocAI's
// code on): `repositoryJob`. On the CI Mac lane a check is the sandbox CI run for the pushed commit (the page's row counts it
// with the same rule the job uses), and no pack is sent, so the transfer cap is not judged there.
//
// "Not run" is kept for the cases with nothing to read (LocAI not running, nobody at the keyboard, a skip, no row for
// this commit). Everything the row can explain is a FAIL with a code, including a job that is still working.
// The connection counts (openWorst and its kinds, openHub, launcherWaitWorstMs) are reported, never judged.
import { askAndRead, notRunOf, say, count } from './hub-rows.mjs';

export const SUITE = 'hub-build';
export const OWNER_TIME = 'Expected owner time: under a minute (after the job in Checkpoint 3).';
export const ASK = 'Run: in LocAI open Hub › Mission Control › the repository job (from Integrate with the Hub, or from a ticket with Fix with the Hub), so it is selected. It can be finished, stopped or waiting for your decision. Answer y when it is showing.';

export const COUNTS = ['tasks', 'tasksDone', 'repairs', 'go', 'writingOverlaps', 'remoteChecksPassed', 'remoteChecksFailed', 'packEntries', 'packCap', 'providerCopiesDeleted', 'providerCopiesNotDeleted', 'stoppedAtProvider', 'stopUnconfirmed',
  'diffFiles', 'diffAdded', 'diffRemoved',
  /* Gate 7 corrective 2: money in thousandths of a dollar; the largest single file-tool result in tokens. Reported, and judged only where a code below says so. */
  'planningCostMilliUsd', 'planningEstimateMilliUsd', 'planningLimitMilliUsd', 'largestToolResultTokens', 'toolResultsCut', 'planningToolCalls', 'remoteCallsShown', 'remoteCallsNotSent', 'remoteCallEstimateMilliUsd', 'openWorst', 'openEvents', 'openReply', 'openDesk', 'openPoll', 'openWarm', 'openCall', 'openHub', 'launcherWaitWorstMs'];
export const FLAGS = ['repositoryJob', 'ciLane', 'fromTicket', 'consentApproved', 'grantApproved', 'lastRemoteCheckPushed', 'finished', 'stopped', 'pausedForDecision', 'prExists', 'ticketInReview'];

export const ended = m => m?.finished === true || m?.stopped === true || m?.pausedForDecision === true;
/** A row of a job started from a ticket is preferred; any hub-build row is still read, so the wrong job selected is named. */
export const metricsOf = (row, rows = row ? 1 : 0) => ({ rows, ...Object.fromEntries(COUNTS.map(k => [k, count(row?.metrics?.[k])])), ...Object.fromEntries(FLAGS.map(k => [k, row?.metrics?.[k] === true])) });

export function classifyRun(row, rows = row ? 1 : 0) {
  const metrics = metricsOf(row, rows);
  if (!row) return { status: 'not-run', code: 'NO_BUILD_ROW', metrics };
  const fail = !metrics.repositoryJob ? 'NOT_A_REPOSITORY_JOB'
    : !ended(metrics) ? 'JOB_STILL_WORKING'
      : !metrics.consentApproved ? 'CONSENT_SHEET_NOT_APPROVED'
        : !metrics.grantApproved ? 'PUBLISHING_GRANT_NOT_APPROVED'
          : metrics.planningLimitMilliUsd > 0 && metrics.planningCostMilliUsd > metrics.planningLimitMilliUsd + 1 ? 'PLANNING_COST_OVER_ITS_LIMIT'
          : metrics.remoteCallsNotSent > 0 ? 'REMOTE_CALL_OVER_THE_CEILING'
          : metrics.writingOverlaps > 0 ? 'WRITERS_OVERLAPPED'
            : !metrics.ciLane && metrics.packCap > 0 && metrics.packEntries > metrics.packCap ? 'PACK_OVER_THE_CAP'
              : metrics.stopped ? (metrics.stopUnconfirmed ? 'STOPPED_PROVIDER_NOT_CONFIRMED' : 'STOPPED_BEFORE_A_RESULT')
                : metrics.remoteChecksPassed + metrics.remoteChecksFailed === 0 ? 'NO_REMOTE_CHECK_RETURNED'
                  : !metrics.lastRemoteCheckPushed ? (metrics.remoteChecksPassed ? 'LAST_REMOTE_CHECK_NOT_PUSHED' : 'REMOTE_CHECK_FAILED')
                    : !metrics.tasksDone ? 'NOTHING_BUILT'
                      : metrics.pausedForDecision ? 'WAITING_FOR_YOUR_DECISION' : null;
  if (fail) return { status: 'fail', code: fail, metrics };
  return { status: 'pass', code: metrics.providerCopiesNotDeleted ? 'RESULT_REACHED_PROVIDER_COPY_NOT_DELETED' : 'RESULT_REACHED', metrics };
}

export async function run(ctx) {
  say(ctx, OWNER_TIME);
  const r = await askAndRead(ctx, { suite: SUITE, ask: ASK, ready: m => m?.repositoryJob === true && ended(m), waitingFor: 'the Hub page’s counts for a repository job that is finished, stopped or waiting for your decision' });
  const nr = notRunOf(r); if (nr) return nr;
  const out = classifyRun(r.row, r.rows);
  return { ...out, metrics: { ...out.metrics, waitedMs: r.waitedMs } };
}
