// ── router/conversation.ts (v6.8.7.3 D1) — the deterministic parts of conversation routing ──
// Apple answers quick things, Qwen anything that needs explaining, Apple's private cloud only when Qwen is not enough.
// This file holds what needs no model: the pre-screen that flags a turn for the typed decision, Apple's exit sentinel,
// the non-answer catch (run before a word is shown or spoken), and the gate that holds a reply's first words.
// It grants no tool, egress or execution authority.

/** How the typed decision is taken on macOS 27. `parallel`: alongside Apple's answer, whose first words wait for it
 *  (at most DECISION_HOLD_MS). `prescreen`: only turns the pre-screen flags are decided; light turns go straight to Apple. */
export type RoutingArrangement = 'parallel' | 'prescreen';
export const ROUTING_ARRANGEMENTS: readonly RoutingArrangement[] = Object.freeze(['parallel', 'prescreen']);
/** Apple's first words are held for the typed decision at most this long. */
export const DECISION_HOLD_MS = 600;

/** The one exact reply Apple gives when a question is beyond a sentence or two. Never shown, never spoken. */
export const APPLE_EXIT_SENTINEL = 'PASS_TO_QWEN';
/* v6.8.8 U2 (item 1b): the hand-up also covers what Apple's model cannot know: current or online facts. Cause:
   a question about a model released that week reached the light lane and was answered from nothing ("Nope, nothing about
   it anywhere"). He says what to hand up by its kind, in his own judgement; LocAI holds no list of such questions. */
export const APPLE_EXIT_LINE = `If a good answer needs more than a sentence or two of reasoning, or current or online facts, reply with exactly ${APPLE_EXIT_SENTINEL} and nothing else. If the owner's message is a complete question, answer it; do not ask what they mean.`;

const norm = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const words = (s: string) => norm(s).split(' ').filter(Boolean);

const QUESTION_WORD = /\b(why|how|explain|what about|what makes|what causes|what happens|compare|difference between|walk me through|tell me about|describe)\b/;
const SPECIALIST = /\b(chords?|progression|scales?|minor|major|key of|keys?|melody|harmony|tempo|bpm|mix(ing)?|master(ing)?|compress(or|ion)|eq|reverb|synth|daw|tracks?|songs?|lyrics|guitar|piano|bass|drums?|vocals?|microphone|code|function|bug|error|compile|script|api|server|database|regex|python|swift|javascript|typescript|git|terminal|command line|should i|advice|recommend\w*|plan(ning)?|roadmap|strategy|steps to|schedule for|budget for)\b/;
export const PRESCREEN_MIN_WORDS = 12;

/* v6.8.8 U3 (item 5): the words an English question opens with, as one closed grammatical class: the interrogative
   words and the auxiliary verbs that invert with the subject, with their negative contractions. Cause: followUpKind and
   completeRequest each carried part of this set (has, have, had, am, may, might, must, shall and every contraction were
   in neither), so "Has Apple released a new MacBook", closed on provisional words with no "?", read as a remark.
   It is grammar, not a phrase list: nothing else is added to it. */
export const QUESTION_OPENERS: readonly string[] = Object.freeze([
  'what', 'which', 'who', 'whom', 'whose', 'where', 'when', 'why', 'how',
  'am', 'is', 'are', 'was', 'were', 'do', 'does', 'did', 'has', 'have', 'had',
  'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  "isn't", "aren't", "wasn't", "weren't", "don't", "doesn't", "didn't", "hasn't", "haven't", "hadn't",
  "can't", "couldn't", "won't", "wouldn't", "shan't", "shouldn't", "mightn't", "mustn't",
]);
const OPENS_QUESTION = new RegExp(`^(?:${QUESTION_OPENERS.join('|')})(?![\\w'])`);
/** Does the sentence open with one of QUESTION_OPENERS? (`t` is already normalised: lower case, straight apostrophes.) */
const opensQuestion = (t: string) => OPENS_QUESTION.test(t);

/** Flags a turn for the typed decision before anyone answers: a question word, a long turn, a specialist keyword, or a
 *  follow-up to a turn Qwen (or the cloud) answered. Clearly light turns are not flagged. */
export function preScreen(text: string, o: { previousAnsweredBy?: string | null } = {}): { flagged: boolean; why?: 'question-word' | 'long' | 'specialist' | 'follow-up' } {
  const t = norm(text);
  if (o.previousAnsweredBy === 'qwen' || o.previousAnsweredBy === 'apple-then-qwen' || o.previousAnsweredBy === 'cloud') return { flagged: true, why: 'follow-up' };
  if (QUESTION_WORD.test(t)) return { flagged: true, why: 'question-word' };
  if (words(t).length > PRESCREEN_MIN_WORDS) return { flagged: true, why: 'long' };
  if (SPECIALIST.test(t)) return { flagged: true, why: 'specialist' };
  return { flagged: false };
}

/** v6.8.8 U2 (item 1): said with a turn whose words continue the one before it (responder.ts `continues`). The model is
 *  given the whole sentence; this says why, and that what was already said is not said again. */
export const CONTINUED_TURN_LINE = 'The owner paused and then went on, so the message below is the whole of what was said, earlier words included. Answer it as one message, and do not repeat what you already said in reply to its first part.';

/** v6.8.8 U2 (item 1b/1c): whether the turn after one Qwen (or the cloud) answered may take the light lane, from the
 *  conversation's state and not from more wording. A remark is a few words said AFTER an answer was heard. So it is not
 *  one when the words continue a sentence TAI was still answering, when the reply before it was cut short (the owner
 *  talked over it: he is correcting or going on, not remarking), or when that reply asked him something (his words are
 *  the answer). Otherwise followUpKind's reading stands. Anything that is not plainly a remark stays with the brain that
 *  held the thread. */
export function staysWithThread(text: string, state: { continues?: boolean; previousCutShort?: boolean; previousAsked?: boolean }): boolean {
  if (state.continues || state.previousCutShort || state.previousAsked) return true;
  return followUpKind(text) === 'question';
}

/** v6.8.7.4 D1.1: the turn after one Qwen (or the cloud) answered, sorted by LocAI's own rule, no model. `question`:
 *  it asks or continues something, so Qwen keeps the thread. `remark`: a few words that ask nothing ("Thanks, that
 *  helps."), light enough for Apple. */
export function followUpKind(text: string): 'question' | 'remark' {
  const t = norm(text), n = words(t).length;
  const asks = /\?\s*$/.test(t) || completeRequest(t) || QUESTION_WORD.test(t) || SPECIALIST.test(t)
    || opensQuestion(t) || /^(and|but|so|then|also|or|give|show|make|write|list|try|now|ok(ay)? (so|now|and|but))\b/.test(t);
  return asks || n > 8 ? 'question' : 'remark';
}

/** A request that lacks nothing a clarifying question could supply: a real question or instruction of some length.
 *  "Remind me" or "Voice test" are not; "What about a minor chord progression makes us feel sad" is. */
export function completeRequest(text: string): boolean {
  const t = norm(text), n = words(t).length;
  if (n < 5) return false;
  return /\?\s*$/.test(t) || opensQuestion(t) || /^(explain|describe|compare|tell me)\b/.test(t) || QUESTION_WORD.test(t);
}

const NON_ANSWER_WORDING = /\b(not sure what you mean|not sure what you('re| are) (asking|referring to)|i('m| am) not sure i understand|i don't understand (what|the|your)|could you (please )?(clarify|rephrase|be more specific)|can you (please )?(clarify|rephrase|be more specific)|what do you mean( by)?|i can('t|not) help with that|i('m| am) (unable|not able) to (help|assist) with that|i can('t|not) assist with that|please provide more (context|details|information))\b/;
const sentences = (s: string) => s.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map(x => x.trim()).filter(Boolean) ?? [];

/** A reply made only of questions back to the owner (short, every sentence a question). */
export function clarifyingReply(reply: string): boolean {
  const s = sentences(reply);
  return s.length > 0 && reply.trim().length <= 280 && s.every(x => x.endsWith('?'));
}

export type NonAnswerKind = 'sentinel' | 'wording' | 'clarifying' | 'clarifying-twice';
export interface NonAnswer { kind: NonAnswerKind; reason: string }
const isSentinel = (reply: string) => reply.toUpperCase().replace(/[^A-Z_]/g, '') === APPLE_EXIT_SENTINEL;

/** Whether a whole reply is a non-answer to this message. `sentinel`: the model may use Apple's exit.
 *  `previousWasClarifying`: TAI's last reply was already a clarifying question (never two in a row). */
export function nonAnswer(question: string, reply: string, o: { sentinel?: boolean; previousWasClarifying?: boolean } = {}): NonAnswer | null {
  const r = reply.trim();
  if (!r) return null;
  if (o.sentinel && (isSentinel(r) || r.toUpperCase().includes(APPLE_EXIT_SENTINEL))) return { kind: 'sentinel', reason: 'handed the question up: it needs more than a short answer' };
  const complete = completeRequest(question);
  if (NON_ANSWER_WORDING.test(norm(sentences(r).slice(0, 2).join(' '))) && (complete || o.previousWasClarifying)) return { kind: 'wording', reason: 'said it could not answer or did not understand a complete question' };
  if (clarifyingReply(r)) {
    if (o.previousWasClarifying) return { kind: 'clarifying-twice', reason: 'asked a second clarifying question in a row' };
    if (complete) return { kind: 'clarifying', reason: 'asked a clarifying question in reply to a complete question' };
  }
  return null;
}

/** Holds a streamed reply's first words until they can be judged, so a non-answer is caught before it is shown or
 *  spoken. Released as soon as a first sentence is complete and is neither the sentinel, non-answer wording nor (for a
 *  complete question) a question back; a reply that is still only questions is held to its end (GATE_MAX_HOLD_CHARS). */
export const GATE_MAX_HOLD_CHARS = 280;
export interface ReplyGate { push(delta: string): void; end(full?: string): NonAnswer | null; readonly caught: NonAnswer | null; readonly released: boolean }
export function createReplyGate(o: { question: string; sentinel?: boolean; previousWasClarifying?: boolean; emit: (delta: string) => void }): ReplyGate {
  let held = '', open = false, caught: NonAnswer | null = null;
  const complete = completeRequest(o.question);
  const release = () => { open = true; if (held) o.emit(held); held = ''; };
  const judgeEarly = () => {
    const h = held.trim();
    if (!h) return;
    if (o.sentinel) {
      const letters = h.toUpperCase().replace(/[^A-Z_]/g, '');
      if (letters === APPLE_EXIT_SENTINEL || h.toUpperCase().includes(APPLE_EXIT_SENTINEL)) { caught = { kind: 'sentinel', reason: 'handed the question up: it needs more than a short answer' }; return; }
      if (APPLE_EXIT_SENTINEL.startsWith(letters) && h.length <= APPLE_EXIT_SENTINEL.length + 4) return;   // may still become the sentinel
    }
    const s = sentences(h), firstDone = s.length > 1 || /[.!?]\s*$/.test(h);
    if (!firstDone && h.length < GATE_MAX_HOLD_CHARS) return;
    if ((complete || o.previousWasClarifying) && NON_ANSWER_WORDING.test(norm(s.slice(0, 2).join(' ')))) { caught = { kind: 'wording', reason: 'said it could not answer or did not understand a complete question' }; return; }
    const done = /[.!?]\s*$/.test(h) ? s : s.slice(0, -1);
    const onlyQuestions = done.length > 0 && done.every(x => x.endsWith('?'));
    if (onlyQuestions && (complete || o.previousWasClarifying) && h.length < GATE_MAX_HOLD_CHARS) return;   // judged at the end
    release();
  };
  return {
    get caught() { return caught; },
    get released() { return open; },
    push(delta) {
      if (caught) return;
      if (open) { o.emit(delta); return; }
      held += delta; judgeEarly();
    },
    end(full) {
      if (caught) return caught;
      if (open) return null;
      const text = held || full || '';
      caught = nonAnswer(o.question, text, { sentinel: o.sentinel, previousWasClarifying: o.previousWasClarifying });
      if (caught) return caught;
      if (held) release(); else open = true;
      return null;
    },
  };
}
