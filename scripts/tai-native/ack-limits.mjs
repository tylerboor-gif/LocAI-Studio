// ── tai-native/ack-limits.mjs (v6.8.8.10 session 2, Gate 0.2) — the one bound on preparing her acknowledgment lines ──
//
// Cause (Ty's 12-20 records tai-mxw7df8f and tai-mxw7ucne: 0 acknowledgments said across two spoken sessions, even on
// 15 s waits): session 1 (A1) grew the lines to 33 while the launcher's `ackPrepare` refused any list over 16, so the
// whole warm-up was refused (422) and no line was ever held in his Pocket voice. The launcher's check and the page's
// warm-up (floor/ackVoice.ts, appleSpeechAdapter.ts prepareAckLines) read this one file, so they cannot disagree again
// (house rule 22); a stand-in launcher reads it too.
/** The most lines one `ackPrepare` asks for (the page sends its lines in batches of at most this). */
export const ACK_PREPARE_MAX_LINES = 48;
/** The longest acknowledgment line, in characters (the launcher refuses a longer one). */
export const ACK_LINE_MAX_CHARS = 80;
/** Why the launcher refuses a list, or null when it accepts it. Pure. */
export function ackPrepareProblem(lines) {
  if (!Array.isArray(lines) || !lines.length || lines.length > ACK_PREPARE_MAX_LINES) return `ackPrepare needs 1–${ACK_PREPARE_MAX_LINES} short lines`;
  if (!lines.every(l => typeof l === 'string' && l.trim() && l.length <= ACK_LINE_MAX_CHARS)) return `ackPrepare needs lines of 1–${ACK_LINE_MAX_CHARS} characters`;
  return null;
}
