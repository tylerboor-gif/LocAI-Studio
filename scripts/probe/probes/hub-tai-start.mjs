// v6.8.7.5 Gate 8 — stage hub-tai, part `start`: a Hub job exists that TAI started from Ty's words, the switch was on and
// both limits were set when it started, and the plan's estimate is inside the per-job limit. Read from the row TAI's Hub
// bridge wrote for this commit (hub-tai-lib.mjs). One instruction, one "y".
//
// "Not run" is kept for the cases with nothing to read (LocAI not running, nobody at the keyboard, a skip, no row for
// this commit). Everything the row can explain is a FAIL with a code, including a plan that is still being made.
import { askAndRead, freezesOf, notRunOf, say } from './hub-rows.mjs';
import { SUITE, WHERE, metricsOf } from './hub-tai-lib.mjs';

export const OWNER_TIME = 'Expected owner time: under a minute (after the job in Checkpoint 4).';
export const ASK = `Start: in LocAI open ${WHERE}, so the row “Hub job: …” for the job you asked TAI for by voice is showing. Answer y when it is showing.`;

export function classifyStart(row, rows = row ? 1 : 0) {
  const metrics = metricsOf(row, rows);
  if (!row) return { status: 'not-run', code: 'NO_TAI_HUB_ROW', metrics };
  const fail = !metrics.startedByTai ? 'NO_JOB_STARTED_BY_TAI'
    : !metrics.startedSwitchOn ? 'STARTED_WITH_THE_SWITCH_OFF'
      : !metrics.startedLimitsSet ? 'STARTED_WITHOUT_BOTH_LIMITS'
        : metrics.planning || !metrics.planReady ? (metrics.stopped ? 'STOPPED_BEFORE_A_PLAN' : metrics.questionsOpen ? 'PLAN_WAITING_ON_YOUR_ANSWER' : 'PLAN_NOT_READY_YET')
          : !metrics.estimateKnown ? 'PLAN_HAS_NO_ESTIMATE'
            : !metrics.estimateInsidePerJob ? (metrics.goByTai ? 'TAI_PRESSED_GO_OVER_THE_PER_JOB_LIMIT' : 'ESTIMATE_OVER_THE_PER_JOB_LIMIT')
              : metrics.goByTai && !metrics.planCheckOk ? 'TAI_PRESSED_GO_WITH_A_FAILED_PLAN_CHECK' : null;
  if (fail) return { status: 'fail', code: fail, metrics };
  return { status: 'pass', code: metrics.goByTai ? 'STARTED_AND_TAI_PRESSED_GO' : metrics.goPressed ? 'STARTED_AND_YOU_PRESSED_GO' : 'STARTED_PLAN_WAITING_ON_YOU', metrics };
}

export async function run(ctx) {
  say(ctx, OWNER_TIME);
  const r = await askAndRead(ctx, { suite: SUITE, ask: ASK, ready: m => m?.startedByTai === true && m?.planReady === true && m?.planning !== true, waitingFor: 'TAI’s counts for a Hub job TAI started whose plan is ready' });
  const nr = notRunOf(r); if (nr) return nr;
  const out = classifyStart(r.row, r.rows);
  return { ...out, metrics: { ...out.metrics, waitedMs: r.waitedMs }, ...freezesOf(r.row) };
}
