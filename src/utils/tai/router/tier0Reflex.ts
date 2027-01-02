// ── router/tier0Reflex.ts (v6.9.1 session 1, Gate C) — what LocAI does at a word, before any model is asked ──
// Cause (Ty's turns of 30 December to 2 January): the on-device command read sat in front of the deep brain on nearly every
// turn and took 2.4 to 5.4 seconds to guess "open" or "add", then mostly handed the turn on. It is off by default now
// (router/commandRead.ts LIVE_COMMAND_KINDS), and a turn goes straight to the one brain with her tools (turn/tools.ts). What is
// left in front of it is this: a few whole sentences that can mean one thing only, read here in no time, with no model and no
// network. A sentence is matched whole or not at all: "Pause." is one, "Pause before you answer" is not; "Stop talking about
// that" and "Skip to the second option" are hers to read. Anything that repeats, joins two things or names a length LocAI
// cannot hold goes on to her.
// It grants nothing: what it reads runs as any command does (mac/commands.ts: the dispatcher, his pills, LocAI's own line).
// Pure.
import { personaNamePattern } from '../personaRecord';
import { COUNT_WORDS, timerRepeats } from '../senses/reminderDraft';
import { timerLabel, timerLength, type MacCommand, type MediaAction, type MediaApp } from '../mac/macCommand';

const HER = personaNamePattern();
/* v6.9 s5 (Gate B3): her names, as he says or types them, are the persona record's. Moved here from triggers/nextConversation.ts:
   "Good morning, TIA" opens his morning brief when one waits. */
const GREETING = new RegExp(`^\\s*(?:(?:hey|hi|hello|good (?:morning|afternoon|evening)|morning|yo)\\b[\\s,!.]*(?:(?:${HER})\\b)?|${HER})[\\s,!.?]*$`, 'i');
/** A greeting and nothing else. Pure. */
export const greetsHer = (text: string): boolean => GREETING.test(text);

/** What a whole sentence of his is, read with no model. `command`: what LocAI does. `bare`: the word alone ("Pause."), which is the
 *  player's only while something is playing. `app`: the player he named, when he named one. A greeting is no command: the morning brief is
 *  triggers/nextConversation.ts's, which reads it here. */
export type Reflex = { kind: 'greeting' } | { kind: 'command'; command: MacCommand; bare?: 'stop' | 'pause' | 'resume' | 'next' | 'previous'; app?: MediaApp };

const LEAD = new RegExp(`^(?:(?:hey|hi|ok|okay)[\\s,]+)?(?:(?:${HER})[\\s,!.]+)?(?:please[\\s,]+)?(?:(?:can|could|would|will) you (?:please )?)?`, 'i');
const TAIL = new RegExp(`(?:[\\s,]+(?:please|now|for me|thanks|thank you|${HER}))+$`, 'i');
/** His sentence without her name, the courtesies round it and its closing marks. Pure. */
const plain = (text: string): string => text.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().replace(/[\s.!?]+$/, '').replace(LEAD, '').replace(TAIL, '').replace(/[\s,.!?]+$/, '').toLowerCase();

/** The players he names. "Music" alone is what is playing ("Pause music"), whichever player plays it. */
const APPS: Readonly<Record<string, MediaApp | null>> = Object.freeze({ music: null, 'apple music': 'music', spotify: 'spotify', tv: 'tv', 'apple tv': 'tv' });
const APP = '(spotify|apple music|apple tv|music|tv)', SONG = '(?:song|track)';
const MEDIA: ReadonlyArray<readonly [RegExp, MediaAction, 'stop' | 'pause' | 'resume' | 'next' | 'previous']> = Object.freeze([
  [new RegExp(`^stop(?: the music| (?:the|this) ${SONG}| playing| playback| ${APP})?$`), 'pause', 'stop'],
  [new RegExp(`^pause(?: the music| (?:the|this) ${SONG}| playback| ${APP})?$`), 'pause', 'pause'],
  [new RegExp(`^(?:resume|unpause)(?: the music| (?:the|this) ${SONG}| playback| ${APP})?$`), 'play', 'resume'],
  [new RegExp(`^(?:next(?: ${SONG})?|skip(?: (?:the|this) ${SONG}| to the next ${SONG})?)(?: (?:on|in) ${APP})?$`), 'next', 'next'],
  [new RegExp(`^(?:previous(?: ${SONG})?|go back (?:a|one) ${SONG})(?: (?:on|in) ${APP})?$`), 'previous', 'previous'],
] as const);

const NUM = '(\\d{1,4}(?:\\.\\d{1,2})?|[a-z]+(?:[- ][a-z]+)?)', UNIT = '(seconds?|secs?|minutes?|mins?|hours?|hrs?)', LABEL = "([a-z][a-z']*(?: [a-z][a-z']*){0,3})";
const SET_A = new RegExp(`^(?:set|start)(?: me)? (?:an? |another )?${NUM}[- ]${UNIT} timer(?: for ${LABEL})?$`), SET_B = new RegExp(`^(?:set|start)(?: me)? (?:a |another )?timer for ${NUM} ${UNIT}(?: for ${LABEL})?$`), SET_C = new RegExp(`^(?:an? )?${NUM}[- ]${UNIT} timer$`);
const CANCEL = new RegExp(`^(?:cancel|stop|clear|turn off) (?:my|the|that) (?:${LABEL} )?timer$`);
const LEFT = /^how (?:much (?:time|longer)|long)(?: is|'s)?(?: left| remaining| do i have(?: left)?)?(?: is(?: left| remaining)?)? (?:on|in) (?:my|the) timers?$/;
/** Words that make a label a sentence of its own: then it is hers to read. */
const NOT_A_LABEL = /\b(?:and|then|or|but|every|each|again|to|in|at|on|if|when|until|after|before|with|repeat|tomorrow|tonight|today|minutes?|seconds?|hours?)\b/;
/** A count he says in digits or words ("5", "thirty", "twenty five", "an"), or null. Pure. */
function countOf(w: string): number | null {
  if (/^\d/.test(w)) return Number(w);
  if (COUNT_WORDS[w] != null) return COUNT_WORDS[w]!;
  const [t, u, more] = w.split(/[- ]/), tens = t ? COUNT_WORDS[t] : undefined, ones = u ? COUNT_WORDS[u] : undefined;
  return more === undefined && tens != null && ones != null && tens >= 20 && tens % 10 === 0 && ones < 10 ? tens + ones : null;
}
const label = (said: string | undefined): { ok: boolean; value: string | null } => (!said ? { ok: true, value: null } : NOT_A_LABEL.test(said) ? { ok: false, value: null } : { ok: true, value: timerLabel(said.replace(/^(?:the|my|a|an) /, '')) });

/** The reflex his whole sentence is, or null: then the brain with her tools reads it. Pure. */
export function tier0Reflex(text: string): Reflex | null {
  if (text.length > 90) return null;
  if (greetsHer(text)) return { kind: 'greeting' };
  const t = plain(text);
  if (!t) return null;
  for (const [form, action, word] of MEDIA) {
    const m = form.exec(t);
    if (!m) continue;
    const app = (m[1] ? APPS[m[1]] : null) ?? undefined, bare = /^\w+$/.test(t);
    return { kind: 'command', command: { kind: 'media', app: app ?? 'music', action }, ...(bare ? { bare: word } : {}), ...(app ? { app } : {}) };
  }
  const set = SET_A.exec(t) ?? SET_B.exec(t) ?? SET_C.exec(t);
  if (set) {
    const n = countOf(set[1]!), length = n == null ? null : timerLength(n, set[2]!), l = label(set[3]);
    return length && l.ok && !timerRepeats(text, length.ms) ? { kind: 'command', command: { kind: 'set_timer', ...length, label: l.value } } : null;
  }
  const cancel = CANCEL.exec(t);
  if (cancel) { const l = label(cancel[1]); return l.ok ? { kind: 'command', command: { kind: 'cancel_timer', label: l.value } } : null; }
  return LEFT.test(t) ? { kind: 'command', command: { kind: 'time_left' } } : null;
}
