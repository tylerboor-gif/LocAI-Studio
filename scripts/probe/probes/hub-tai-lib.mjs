// v6.8.7.5 Gate 8 — stage hub-tai, shared by its two parts (`hub-tai-start`, `hub-tai-answer`): the numbers-and-flags row
// TAI's Hub bridge wrote for this exact commit (suite `hub-tai`, src/utils/hubProbeRows.ts taiRow) about the newest Hub job
// TAI started. Counts and flags only: never Ty's words, a question, an answer or a name. The probe never spends, creates
// or sends; Ty did the paid step in the app himself (Checkpoint 4).
//
// The connection counts (openWorst with each kind, openHub, launcherWaitWorstMs) are reported, never judged. So are the
// switch and limits as they are NOW: Checkpoint 4 switches the Hub off before this stage runs.
import { count } from './hub-rows.mjs';

export const SUITE = 'hub-tai';
export const COUNTS = ['refusedWhileOff', 'estimateCents', 'perJobCents', 'todayCents', 'perDayCents', 'questionsAsked', 'questionsOpen', 'questionsRelayed', 'answersCarried', 'answersSpoken', 'answeredFromFact',
  'answersReachedOnce', 'answersReachedTwice',
  // What the routing decision costs a spoken turn, Hub on and off: end of speech to first sound (ms), reported, never judged.
  'soundOnTurns', 'soundOnMedianMs', 'soundOnLastMs', 'decidedOnTurns', 'decisionOnMedianMs', 'undecidedOnTurns', 'soundOffTurns', 'soundOffMedianMs', 'soundOffLastMs', 'decidedOffTurns', 'decisionOffMedianMs', 'undecidedOffTurns',
  'openWorst', 'openEvents', 'openReply', 'openDesk', 'openPoll', 'openWarm', 'openCall', 'openHub', 'launcherWaitWorstMs',
  // v6.8.8 Gate 0: screen freezes during the job (long tasks on the page, and the longest in ms). Reported, never judged.
  'longTasks', 'longTaskWorstMs'];
export const FLAGS = ['hubOn', 'perJobSet', 'perDaySet', 'startedByTai', 'startedSwitchOn', 'startedLimitsSet', 'planning', 'planReady', 'estimateKnown', 'estimateInsidePerJob', 'todayInsidePerDay', 'planCheckOk',
  'goPressed', 'goByTai', 'waitingOnYou', 'accepted', 'stopped'];
export const metricsOf = (row, rows = row ? 1 : 0) => ({ rows, ...Object.fromEntries(COUNTS.map(k => [k, count(row?.metrics?.[k])])), ...Object.fromEntries(FLAGS.map(k => [k, row?.metrics?.[k] === true])) });
/** The full path to TAI's view of the job, the same in both parts. */
export const WHERE = 'TIA › Today › What TIA is working on';
