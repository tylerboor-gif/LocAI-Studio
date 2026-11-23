// v6.8.7.5 Gate 8 — stage hub-tai, part `answer`: a crew member's question was relayed to Ty by TAI, and Ty's spoken answer
// reached the member once. Read from the row TAI's Hub bridge wrote for this commit (hub-tai-lib.mjs). One instruction,
// one "y". A job in which nobody asked is a FAIL with a code (the row explains it), never "not run".
import { askAndRead, freezesOf, notRunOf, say } from './hub-rows.mjs';
import { SUITE, WHERE, metricsOf } from './hub-tai-lib.mjs';

export const OWNER_TIME = 'Expected owner time: under a minute (after you answered a question by voice in Checkpoint 4).';
export const ASK = `Answer: in LocAI keep ${WHERE} open on the same “Hub job: …” row, after you answered TIA’s relayed question by voice. Answer y when it is showing.`;

export function classifyAnswer(row, rows = row ? 1 : 0) {
  const metrics = metricsOf(row, rows);
  if (!row) return { status: 'not-run', code: 'NO_TAI_HUB_ROW', metrics };
  const fail = !metrics.startedByTai ? 'NO_JOB_STARTED_BY_TAI'
    : !metrics.questionsAsked ? 'NO_QUESTION_WAS_ASKED'
      : !metrics.questionsRelayed ? (metrics.answeredFromFact ? 'TAI_ANSWERED_ITSELF_NOTHING_RELAYED' : 'QUESTION_NOT_RELAYED')
        : !metrics.answersCarried ? (metrics.questionsOpen ? 'QUESTION_STILL_WAITING_ON_YOU' : 'ANSWER_NOT_CARRIED_BY_TAI')
          : metrics.answersReachedTwice ? 'ANSWER_REACHED_THE_MEMBER_TWICE'
            : !metrics.answersReachedOnce ? 'ANSWER_DID_NOT_REACH_THE_MEMBER'
              : !metrics.answersSpoken ? 'ANSWER_WAS_TYPED_NOT_SPOKEN' : null;
  if (fail) return { status: 'fail', code: fail, metrics };
  return { status: 'pass', code: 'SPOKEN_ANSWER_REACHED_THE_MEMBER_ONCE', metrics };
}

export async function run(ctx) {
  say(ctx, OWNER_TIME);
  const r = await askAndRead(ctx, { suite: SUITE, ask: ASK, ready: m => m?.startedByTai === true && (m?.answersCarried ?? 0) > 0, waitingFor: 'TIA’s counts for a Hub job in which TIA carried your answer back' });
  const nr = notRunOf(r); if (nr) return nr;
  const out = classifyAnswer(r.row, r.rows);
  return { ...out, metrics: { ...out.metrics, waitedMs: r.waitedMs }, ...freezesOf(r.row) };
}
