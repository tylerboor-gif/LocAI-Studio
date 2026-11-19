// v6.8.7.5 Gate 3 — stage hub-1, part `talk`: after Ty runs one small job (Go, Steer now, Ask now), read the Hub page's
// numbers-and-flags row for that job (suite `hub-talk`, src/utils/hubProbeRows.ts talkRow). Counts only.
// Gate 3b — the job need not be accepted: it is ready once it is finished, stopped or paused for your decision. The end
// state and the accept count are reported as metrics only.
import { askAndRead, notRunOf, say, count } from './hub-rows.mjs';

export const SUITE = 'hub-talk';
export const OWNER_TIME = 'Expected owner time: under a minute (after the ten-minute job in Checkpoint 1).';
export const ASK = 'Talk: in LocAI open Hub › Mission Control › the "Tiny stateful website" job you just ran, so it is selected. It can be finished, stopped or waiting for your decision. Answer y when it is showing.';

const METRICS = ['go', 'steer', 'queue', 'ask', 'askReplied', 'askFailed', 'accept', 'notesSent', 'notesDelivered', 'notesUndelivered', 'notesDeliveredOnce', 'memberQuestions', 'memberAnswered', 'memberOpen', 'tasks', 'tasksDone'];

/** Finished, stopped or paused for a decision: the conversation is over for this check. */
export const ended = m => m?.finished === true || m?.stopped === true || m?.pausedForDecision === true;

export function classifyTalk(row, rows = row ? 1 : 0) {
  const m = row?.metrics ?? {};
  const metrics = { rows, ...Object.fromEntries(METRICS.map(k => [k, count(m[k])])), finished: m.finished === true, stopped: m.stopped === true, pausedForDecision: m.pausedForDecision === true, benchmark: m.benchmark === true };
  if (!row) return { status: 'not-run', code: 'NO_TALK_ROW', metrics };
  if (!ended(metrics)) return { status: 'not-run', code: 'JOB_NOT_ENDED', metrics };
  /* Pass when go >= 1, steer >= 1, notesDeliveredOnce >= 1 and askReplied >= ask >= 1. */
  const fail = !metrics.go ? 'NO_GO' : !metrics.steer ? 'NO_STEER' : !metrics.notesDeliveredOnce ? 'NOTE_NOT_DELIVERED'
    : !metrics.ask ? 'NO_ASK' : metrics.askReplied < metrics.ask ? 'ASK_NOT_ANSWERED' : null;
  return fail ? { status: 'fail', code: fail, metrics } : { status: 'pass', code: 'TALK_COMPLETE', metrics };
}

export async function run(ctx) {
  say(ctx, OWNER_TIME);
  const r = await askAndRead(ctx, { suite: SUITE, ask: ASK, ready: ended, waitingFor: 'the Hub page’s conversation counts for a job that is finished, stopped or waiting for your decision' });
  const nr = notRunOf(r); if (nr) return nr;
  const out = classifyTalk(r.row, r.rows);
  return { ...out, metrics: { ...out.metrics, waitedMs: r.waitedMs } };
}
