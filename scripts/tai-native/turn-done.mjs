// v6.8.8.8 session 1 (B3, D2) — what LocAI did on a turn, read from the turn's own record (its route). The one rule, read
// by the action-truth guard (src/utils/tai/capabilities/actionTruth.ts: "nothing was actually done" is said only when this
// finds nothing) and by the conversation replay's judge (scripts/probe/probes/replay-lib.mjs: a reply that said it on a
// turn where this finds something misses). Pure: no Node and no browser API, no import.

/** LocAI's own words when a claim of an action had nothing behind it (actionTruth.ts NOTHING_DONE is built from them). */
export const NOTHING_DONE_WORDS = 'nothing was actually done on this turn';
/** v6.8.8.8 s3 (A2): LocAI's words for an action that ran with no automatic check (capabilities/actionState.ts
 *  actionSentence, state unknown). */
export const UNCONFIRMED_WORDS = 'it ran, but LocAI hasn’t confirmed the result';

/** Deep-brain tools whose result is recorded in its own field (a keep, an errand, a Mac command), so the call alone is not
 *  something done: a keep the keeper refused, an errand she could not read, a command that asked first did nothing. */
const RESULT_ELSEWHERE = new Set(['remember', 'start_errand', 'answer_errand', 'open_app', 'control_media', 'run_shortcut', 'set_timer', 'cancel_timer', 'time_left', /* v6.8.8.8 s2 (P2): the same commands by one tool */ 'on_this_mac', /* v6.8.8.8 s3 (C3, C5) */ 'open_in_browser', 'add_event', 'add_reminder', /* v6.9.1 s1: recorded by their own names for every brain now */ 'type_in_app', 'press_in_app']);

/**
 * What LocAI did on a turn, from its route, or null when the record shows nothing done: a memory kept (or corrected, or
 * already there), an errand or a booking moved, a Mac command done, a deep-brain tool LocAI ran (a look-up, the calendar
 * read, a calculation, a hold), the turn held, LocAI's own open or save. Pure.
 */
export function doneOnRoute(route) {
  const r = route && typeof route === 'object' ? route : {};
  if (['kept', 'corrected', 'already'].includes(r.kept?.outcome)) return 'kept';
  if (r.errand && typeof r.errand === 'object' && r.errand.id) return 'errand';
  if (r.booking && typeof r.booking === 'object' && r.booking.id) return 'booking';
  if (r.webErrand && typeof r.webErrand === 'object' && r.webErrand.state) return 'web-errand';   // v6.9 s6 (C1): one worked in LocAI Browser
  if (r.macCommand?.outcome === 'done' || r.macCommand?.then?.outcome === 'done') return 'mac-command';
  const ran = r.deepTool?.ran;
  if (typeof ran === 'string' && ran && !RESULT_ELSEWHERE.has(ran)) return `tool:${ran}`;
  if (r.request === 'hold') return 'hold';
  if (r.hostAction) return 'host-action';
  return null;
}
