// v6.8.7.5 Gate 3 — stage hub-1, part `talk`: after Ty runs one small job (Go, Steer now, Ask now, Accept), read the Hub
// page's numbers-and-flags row for that job (suite `hub-talk`, src/utils/hubProbeRows.ts talkRow). Counts only.
import { askAndRead, notRunOf, say, count } from './hub-rows.mjs';

export const SUITE = 'hub-talk';
export const OWNER_TIME = 'Expected owner time: under a minute (after the ten-minute job in Checkpoint 1).';
export const ASK = 'Talk: in LocAI open Hub › Mission Control › the "Tiny stateful website" job you just ran and accepted, so it is selected. Answer y when it is showing.';

const METRICS = ['go', 'steer', 'queue', 'ask', 'askReplied', 'askFailed', 'accept', 'notesSent', 'notesDelivered', 'notesUndelivered', 'notesDeliveredOnce', 'memberQuestions', 'memberAnswered', 'memberOpen', 'tasks', 'tasksDone'];

export function classifyTalk(row, rows = row ? 1 : 0) {
  const m = row?.metrics ?? {};
  const metrics = { rows, ...Object.fromEntries(METRICS.map(k => [k, count(m[k])])), finished: m.finished === true, benchmark: m.benchmark === true };
  if (!row) return { status: 'not-run', code: 'NO_TALK_ROW', metrics };
  if (!metrics.finished || !metrics.accept) return { status: 'not-run', code: 'JOB_NOT_FINISHED', metrics };
  const fail = !metrics.go ? 'NO_GO' : !metrics.steer ? 'NO_STEER' : !metrics.ask ? 'NO_ASK'
    : metrics.askReplied < metrics.ask ? 'ASK_NOT_ANSWERED'
    : metrics.notesUndelivered ? 'NOTE_NOT_DELIVERED'
    : metrics.notesDeliveredOnce < metrics.notesDelivered ? 'NOTE_DELIVERY_UNRECORDED'
    : metrics.memberOpen ? 'QUESTION_LEFT_OPEN' : null;
  return fail ? { status: 'fail', code: fail, metrics } : { status: 'pass', code: 'TALK_COMPLETE', metrics };
}

export async function run(ctx) {
  say(ctx, OWNER_TIME);
  const r = await askAndRead(ctx, { suite: SUITE, ask: ASK, ready: m => m.finished === true && count(m.accept) > 0, waitingFor: 'the Hub page’s conversation counts for the accepted job' });
  const nr = notRunOf(r); if (nr) return nr;
  const out = classifyTalk(r.row, r.rows);
  return { ...out, metrics: { ...out.metrics, waitedMs: r.waitedMs } };
}
