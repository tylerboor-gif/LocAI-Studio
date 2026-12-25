// ── openaiLiveTurns.ts (v6.8.8.13 session 5, Gate B2) — who said what, from a voice that has no turns ──
// GPT Live is one continuous conversation: no response ids, no "his turn is over", no "she is done". What it sends is two
// streams of words, his and hers, each piece with its place on the session's clock. The conversation LocAI keeps has turns,
// so they are made here, by the policy of OpenAI's own SDK (lib/live/transcript-grouping.mjs, 7.82.1):
//   · her reply is over when he speaks half a second after it, or after two quiet seconds;
//   · his turn is over when she starts to answer, or when a task of his is handed on (what a tool is asked is his whole sentence);
//   · "mhm" said while she keeps talking is not a turn; "yes" said when she has stopped for him is.
// Words he says over her are held until one of two things is known: she stopped (he interrupted her) or she went on (they are
// his next turn). Nothing else he says is dropped. A piece that arrives late joins the turn it belongs to. Timers and events
// only; no audio, no network.
export const TURN_GAP_MS = 500;
export const REPLY_QUIET_MS = 2000;
const NODS = new Set(['aha', 'alright', 'gotcha', 'hm', 'hmm', 'mhm', 'mm', 'mm hmm', 'okay', 'ok', 'right', 'sure', 'uh huh', 'yeah', 'yep', 'yes']);
/** Only a word that says "I am listening". Pure. */
export const isNod = (text: string): boolean => NODS.has(text.toLowerCase().replace(/-/g, ' ').replace(/[.,!?;:"'()[\]{}]/g, '').trim().split(/\s+/).join(' '));

export interface LiveTurnSink {
  userPartial(id: string, text: string): void;
  userFinal(id: string, text: string, revision: boolean): void;
  replyStarted(id: string): void;
  replyText(id: string, text: string, ms: number): void;
  /** `cut`: he spoke over her and she stopped, or Stop; otherwise she finished. */
  replyEnded(id: string, text: string, ms: number, how: 'finished' | 'spoken-over' | 'stopped'): void;
}
interface Said { id: string; text: string; start: number; end: number }
export interface LiveTimers { set: (fn: () => void, ms: number) => unknown; clear: (id: unknown) => void }
const realTimers: LiveTimers = { set: (fn, ms) => setTimeout(fn, ms), clear: id => clearTimeout(id as ReturnType<typeof setTimeout>) };

export function createLiveTurns(sink: LiveTurnSink, timers: LiveTimers = realTimers) {
  let seq = 0, his: Said | null = null, hisLast: Said | null = null, hers: Said | null = null, over: Said | null = null, timer: unknown = null, hushed = false;
  /** She has replied since his last finished turn; and whether the reply she is speaking answers that turn. */
  let repliedSince = true, answering = false;
  const join = (s: Said, text: string, end: number) => { s.text += text; s.end = Math.max(s.end, end); };
  const ms = (s: Said) => Math.max(0, s.end - s.start);
  const quiet = () => { if (timer != null) timers.clear(timer); timer = null; };
  const settleHis = () => {
    if (!his) return;
    const s = his; his = null;
    if (s.text.trim()) { hisLast = s; repliedSince = false; sink.userFinal(s.id, s.text.trim(), false); }
  };
  /** Only "I am listening", said while she was still speaking: never a turn of its own. */
  const nodOver = () => !!over && !!hers && isNod(over.text) && over.start < hers.end;
  /** His words become his turn (still open: he may go on). */
  const open = (s: Said) => { his = s; sink.userPartial(s.id, s.text.trim()); };
  const endHers = (how: 'finished' | 'spoken-over' | 'stopped') => {
    if (!hers) return;
    const s = hers; hers = null; quiet();
    sink.replyEnded(s.id, s.text.trim(), ms(s), how);
  };
  /** She is no longer talking: her reply ends, and what he said over it or after it is his turn. */
  const giveHim = () => {
    const words = over; over = null;
    // cut short only when she stopped by the time he had finished; past that, she had talked on over him
    const cut = !!words && !!hers && !isNod(words.text) && words.start < hers.end && hers.end <= words.end + TURN_GAP_MS;
    endHers(cut ? 'spoken-over' : 'finished');
    if (words?.text.trim()) open(words);
  };
  const wait = (after: number) => { quiet(); timer = timers.set(() => { timer = null; giveHim(); }, after); };

  return {
    /** A piece of his words. */
    heard(text: string, start: number, end: number) {
      if (!text) return;
      if (hers) {
        if (start < hers.start && !over) {   // it was said before she began, and arrives late
          if (answering && hisLast) { join(hisLast, text, end); sink.userFinal(hisLast.id, hisLast.text.trim(), true); return; }   // the rest of what she is answering
          if (end <= hers.start) { his = { id: `openai-user-${++seq}`, text, start, end }; settleHis(); repliedSince = answering = true; return; }   // all of what she is answering: his turn, not the last one's
        }
        if (over) join(over, text, end); else over = { id: `openai-user-${++seq}`, text, start, end };
        if (over.start - hers.end >= TURN_GAP_MS) giveHim(); else wait(isNod(over.text) ? REPLY_QUIET_MS : TURN_GAP_MS + ms(over));
        return;
      }
      if (his) { join(his, text, end); sink.userPartial(his.id, his.text.trim()); return; }
      if (hisLast && start - hisLast.end < REPLY_QUIET_MS && !repliedSince) { join(hisLast, text, end); sink.userFinal(hisLast.id, hisLast.text.trim(), true); return; }   // his sentence went on after a task was handed on
      open({ id: `openai-user-${++seq}`, text, start, end });
    },
    /** A piece of hers. */
    spoke(text: string, start: number, end: number) {
      if (!text || hushed) return;
      if (hers && over && isNod(over.text) && over.end <= hers.end) over = null;   // said wholly under her words, and she went on, after a pause or not
      if (hers && over && start - hers.end >= TURN_GAP_MS) giveHim();   // she stopped for him; this is her answer
      if (hers && over && isNod(over.text) && end > over.start) over = null;   // she went on
      if (!hers) {
        settleHis(); answering = !repliedSince;
        hers = { id: `openai-${++seq}`, text: '', start, end };
        repliedSince = true; sink.replyStarted(hers.id);
      }
      join(hers, text, end); sink.replyText(hers.id, hers.text.trim(), ms(hers));
      wait(REPLY_QUIET_MS + Math.max(0, end - start));
    },
    /** A task of his was handed on, or he typed: what he said until now is his whole turn. */
    settle() { if (over && !nodOver()) giveHim(); settleHis(); },
    /** Stop: her reply ends here, and nothing more of it is taken until `unhush`. */
    hush() { const words = nodOver() ? null : over; over = null; endHers('stopped'); hushed = true; if (words?.text.trim()) open(words); },
    /** He spoke or typed after Stop: she may speak again. */
    unhush() { hushed = false; },
    /** The conversation ends: what is open is kept as it stands. */
    end() { const words = nodOver() ? null : over; over = null; endHers('stopped'); settleHis(); if (words?.text.trim()) { his = words; settleHis(); } quiet(); },
    get reply(): string | null { return hers?.id ?? null; },
    get lastWords(): { id: string; text: string } | null { return hisLast ? { id: hisLast.id, text: hisLast.text.trim() } : null; },
  };
}
