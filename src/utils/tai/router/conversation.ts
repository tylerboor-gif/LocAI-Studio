// ── router/conversation.ts (v6.8.7.3 D1) — the deterministic parts of conversation routing ──
// Apple answers quick things, Qwen anything that needs explaining, Apple's private cloud only when Qwen is not enough.
// This file holds what needs no model: the conversation-state rules around the typed decision, Apple's exit sentinel,
// the non-answer catch (run before a word is shown or spoken), and the gate that holds a reply's first words.
// It grants no tool, egress or execution authority.

/** How the typed decision is taken on macOS 27: alongside the brain most likely to answer, whose first words wait for it.
 *  v6.8.8 P1b (item 3): `parallel` is the only arrangement. `prescreen` (only turns a word-list pre-screen flagged were
 *  decided; every other turn went straight to Apple with no decision) is removed with the word lists it depended on. */
export type RoutingArrangement = 'parallel';
export const ROUTING_ARRANGEMENTS: readonly RoutingArrangement[] = Object.freeze(['parallel']);
/* Apple's first words are held for the typed decision at most this long.
   v6.8.8 P1b (item 3): 2,500 ms (was 600). Cause: every light turn's judgement now comes from the typed decision, and on
   Ty's Mac the decision takes 1,083 ms standalone (afm-3 on d41f15ae), 1,134 ms alongside Apple's answer
   (pickup-routing-cost on 9ea94cd6) and 2,067 to 2,364 ms in his 11-21 conversations. At 600 ms the hold ran out on
   every turn and the decision was never used. When it still runs out, Apple's answer goes ahead and the record says the
   decision was late; he can still hand the question up. */
export const DECISION_HOLD_MS = 2500;
/** v6.8.8.2 Gate C (C1): a decision that missed the hold is still waited for, while Apple's answer begun alongside it has
 *  been neither shown nor spoken, up to this long in all (her acknowledgement covers the wait). */
export const LATE_DECISION_CAP_MS = 4000;

/** The one exact reply Apple gives when a question is beyond a sentence or two. Never shown, never spoken. */
export const APPLE_EXIT_SENTINEL = 'PASS_TO_QWEN';
/* v6.8.8 U2 (item 1b): the hand-up also covers what Apple's model cannot know: current or online facts. Cause:
   a question about a model released that week reached the light lane and was answered from nothing ("Nope, nothing about
   it anywhere"). He says what to hand up by its kind, in his own judgement; LocAI holds no list of such questions. */
/* v6.8.8 U4 (items 1 and 2): a second, typed hand-up, for a question that needs current or online facts.
   Cause (item 1): LocAI looked something up only when the typed decision set needs_fresh_information; a turn LocAI's own
   rules sent on without that decision (the follow-up rule, the remark rule, the light pre-screen) had no way to the web,
   and neither model could ask for one. Either model now replies with this exact word; nothing of it is shown or spoken,
   and LocAI runs the lookup it already has (hybridBrain.ts). No list of such questions: the model says so by the kind
   of fact, in its own judgement.
   Cause (item 2, unproven; the probe part `light-facts` counts it): the U2 line gave ONE exit for "reasoning, or
   current or online facts", and on Ty's Mac Apple's model handed up a plain fact (the capital of Australia) with it.
   The line now gives each kind its own exit: the plain one for reasoning only, the typed one for current facts. It
   does not also say "answer a plain fact yourself": a light turn's prompt must stay shorter than a full one
   (v6874.g1.light_turn_tool_less_session_caught_up_and_warm), which leaves this line room for 12 characters more than its U2 length (it uses 10). */
export const CURRENT_FACTS_SENTINEL = 'NEEDS_WEB';
/** The hand-up line as it was on dc5be44f (U2). Sent by nothing in the app: the probe part `light-facts` asks under it
 *  and under the line below, to count what the wording changes. */
export const APPLE_EXIT_LINE_BEFORE_U4 = `If a good answer needs more than a sentence or two of reasoning, or current or online facts, reply with exactly ${APPLE_EXIT_SENTINEL} and nothing else. If the owner's message is a complete question, answer it; do not ask what they mean.`;
export const APPLE_EXIT_LINE = `If a good answer needs more than a sentence or two of reasoning, reply with only ${APPLE_EXIT_SENTINEL}; if it needs current or online facts, with only ${CURRENT_FACTS_SENTINEL}. If Ty's message is a complete question, answer it; do not ask what they mean.`;
/** Qwen's side of the typed hand-up. It rides with the turn (qwenResponder.ts qwenTurnNote), never in the fixed layer,
 *  and only on a turn LocAI could look up (hybridBrain.ts). */
/* v6.8.8 close (F3). Cause (Ty's typed conversation tai-mwsktxqp-ogw6bf): Qwen offered "We could check the web if you want
   the freshest updates"; Ty said "go ahead and do that", and nothing in the line said his yes to her offer was a reason to
   hand up, so Qwen answered the turn note instead ("Got it, Sunday, November 22, 2026…"). His yes to a lookup she
   offered now hands up too; the lookup asks his earlier question (webLookup.ts handUpQuestion), never "go ahead". */
/* v6.8.8.2 Gate F (F1.4, Ty's tai-mwwut7lo-6nmjpy: "It's a Shure SM7B." answered "I don't know that mic—my notes don't
   mention it." by the private cloud). "Current or online facts" read to a frontier-class model as anything one could look
   up online, a well-known microphone included. The line now names facts that change over time, and says that what she
   knows she answers herself. Only the instruction changed; nothing about her reply is scripted. */
export const QWEN_CURRENT_FACTS_LINE = `If answering correctly needs facts that change over time and that you do not have (the latest version or release of something, news, who holds a role now, prices, schedules, live data), or Ty says yes to a web lookup you offered, reply with exactly ${CURRENT_FACTS_SENTINEL} and nothing else: LocAI then looks it up on the web. Anything you know, answer yourself from your own knowledge.`;
/** v6.8.8.6 session 5B (R4c): tai-mxc8s1ad r6 and r8, "I'll search the web… and report back", on turns where nothing was
 *  searched and nothing could run after her reply. The deep seat is told so on a turn it is not offered the hand-up. An
 *  instruction to the model; nothing reads her words for it. */
export const NO_LATER_LINE = 'Nothing runs after this reply: you cannot search the web or check anything later on this turn, so never say you will look something up, get back to him or report back. Answer now from what you know. If a right answer needs current or online facts you do not have, say so in a few words and offer to look it up; he can say yes.';

const norm = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const words = (s: string) => norm(s).split(' ').filter(Boolean);

/* v6.8.8 P1b (item 3): QUESTION_WORD, SPECIALIST and the 12-word length rule are removed, with preScreen and followUpKind
   that read them. Cause: they were trigger-word lists (Ty has ruled those out), and a turn they did not flag went to
   Apple with no decision at all, so a current question was never looked up and multi-step arithmetic stayed in the light
   lane. Which turns take the typed decision is no longer read from the turn's words: every turn LocAI's own rules have
   not recognised takes it (brains/hybridBrain.ts). */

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

/** v6.8.8 P1b (item 3): is this turn a follow-up, by the conversation's state: the turn before it was answered by Qwen
 *  or the cloud, who then holds the thread. Nothing about the turn's words. */
export function followsQwen(previousAnsweredBy: string | null | undefined): boolean {
  return previousAnsweredBy === 'qwen' || previousAnsweredBy === 'apple-then-qwen' || previousAnsweredBy === 'cloud';
}

/** v6.8.8 U2 (item 1): said with a turn whose words continue the one before it (responder.ts `continues`). The model is
 *  given the whole sentence; this says why, and that what was already said is not said again. */
export const CONTINUED_TURN_LINE = 'Ty paused and then went on, so the message below is the whole of what was said, earlier words included. Answer it as one message, and do not repeat what you already said in reply to its first part.';

/** v6.8.8 U2 (item 1b/1c), P1b (item 3): after a turn Qwen (or the cloud) answered, does the thread stay with Qwen
 *  whatever the typed decision says about this turn's own words? Read from the conversation's state only: the words
 *  continue a sentence TAI was still answering, the reply before was cut short (Ty talked over it: he is
 *  correcting or going on), or that reply asked him something (his words are the answer). Otherwise the typed decision
 *  says who answers. (Before P1b a word list, followUpKind, also read the turn's wording here; it is removed.) */
export function staysWithThread(state: { continues?: boolean; previousCutShort?: boolean; previousAsked?: boolean }): boolean {
  return !!(state.continues || state.previousCutShort || state.previousAsked);
}

/** A request that lacks nothing a clarifying question could supply: a real question or instruction of some length.
 *  "Remind me" or "Voice test" are not; "What about a minor chord progression makes us feel sad" is. */
export function completeRequest(text: string): boolean {
  const t = norm(text), n = words(t).length;
  if (n < 5) return false;
  // P1b (item 3): grammar only: it ends in a question mark, opens as a question, or opens as an instruction to explain.
  return /\?\s*$/.test(t) || opensQuestion(t) || /^(explain|describe|compare|tell me)\b/.test(t);
}

const NON_ANSWER_WORDING = /\b(not sure what you mean|not sure what you('re| are) (asking|referring to)|i('m| am) not sure i understand|i don't understand (what|the|your)|could you (please )?(clarify|rephrase|be more specific)|can you (please )?(clarify|rephrase|be more specific)|what do you mean( by)?|i can('t|not) help with that|i('m| am) (unable|not able) to (help|assist) with that|i can('t|not) assist with that|please provide more (context|details|information))\b/;
const sentences = (s: string) => s.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map(x => x.trim()).filter(Boolean) ?? [];

/** A reply made only of questions back to Ty (short, every sentence a question). */
/** v6.8.8.2 R5: her reply ended by asking Ty something (a question or an offer: its last sentence is a question). Form
 *  only, never words: his next turn answers it. */
export function endsAsking(reply: string | null | undefined): boolean {
  const s = sentences(String(reply ?? '').replace(/["”’)\]]+\s*$/, ''));
  return s.length > 0 && s[s.length - 1]!.endsWith('?');
}
export function clarifyingReply(reply: string): boolean {
  const s = sentences(reply);
  return s.length > 0 && reply.trim().length <= 280 && s.every(x => x.endsWith('?'));
}

export type NonAnswerKind = 'sentinel' | 'current-facts' | 'wording' | 'clarifying' | 'clarifying-twice' | 'aside' | 'repeat' | 'his-words';
/* v6.8.8.2 Gate C (C3). Cause (turn apple-r2-aa4rci, 11-24, typed "Give me a second."): Apple's reply was
   "(No information available at the moment. Please check later.)". No such text is in LocAI (searched src and scripts):
   it is Apple's own output. The turn was a late decision's placeholder (C1), so Apple answered as a light turn with its
   own session's four retained turns (the Steelers question it had answered from nothing just before) and the hand-up
   line, which tells it how to say a question needs current facts. It wrote a status note for a lookup instead of either
   answering or handing up, and the gate passed it: it judged only the hand-up words, a fixed wording list and questions
   back. A reply made only of a note in brackets is not something she says to Ty; it is now judged by its form (the
   whole reply is one bracketed aside), not its words, as a non-answer: not shown or spoken, and the turn goes on as any
   caught reply does. Her words are never rewritten. */
export const isAside = (reply: string): boolean => { const r = reply.trim(); return r.length > 2 && ((r.startsWith('(') && r.endsWith(')')) || (r.startsWith('[') && r.endsWith(']'))) && !/[)\]]/.test(r.slice(1, -1)); };
const ASIDE: NonAnswer = Object.freeze({ kind: 'aside', reason: 'wrote only a note in brackets, not an answer' });
export interface NonAnswer { kind: NonAnswerKind; reason: string }
const isSentinel = (reply: string) => reply.toUpperCase().replace(/[^A-Z_]/g, '') === APPLE_EXIT_SENTINEL;
const CURRENT_FACTS: NonAnswer = Object.freeze({ kind: 'current-facts', reason: 'handed the question up: it needs current or online facts' });
/** v6.8.8 U4: the typed hand-up, wherever it sits in the reply (a small model may wrap it in a word or a full stop). */
const asksForWeb = (reply: string) => reply.toUpperCase().includes(CURRENT_FACTS_SENTINEL);

/** Whether a whole reply is a non-answer to this message. `sentinel`: the model may use Apple's exit.
 *  `currentFacts` (v6.8.8 U4): it may use the typed hand-up. `only: 'hand-ups'`: nothing but a hand-up is caught.
 *  `previousWasClarifying`: TAI's last reply was already a clarifying question (never two in a row). */
/* v6.8.8.2 Gate F (F1.5, Ty's tai-mwwut7lo-6nmjpy: "Okay." answered with her previous line word for word). Cause, from
   the code: "Okay." is a turn LocAI's own rule calls small talk, so Apple's light lane answers it with no router model; the
   reply before was the deep seat's, so Apple's catch-up (brains/appleBrain.ts appleCatchUpDetail) ends with "You replied:
   <that line>" and the prompt goes on "Ty says: Okay.". A bare acknowledgement gives the small model nothing to answer
   but the context, and it said the last line of it again. The gate was released at the first sentence and judged hand-up
   words only on such a turn. A reply that is, word for word, the line she said last is now a non-answer (`repeat`): held
   while it could still become that line, caught at its end, never shown or spoken. Her own two lines are compared; no
   word list. */
export const REPEAT: NonAnswer = Object.freeze({ kind: 'repeat', reason: 'said one of her earlier lines again, word for word, to a different message' });
/* v6.8.8.6 session 5B R2c: tai-mxc8s1ad r1 "I'm an AI trained by Apple." came back word for word to r4, r9 and r11; the
   check above caught r2 only, because it compared her previous line alone. Every earlier line of hers in this conversation
   that answered a different message is now compared (`earlierLines`); the caller leaves out a line that answered the same
   words again. Still her own lines against her own line; no word list. */
/* v6.8.8.6 session 6B (C3). Cause (Ty's 12-07 session, "Remember that I live in Raleigh, North Carolina." on the light
   seat): her reply opened with his own sentence, word for word, and went on with a calendar line. The light profile keeps
   only the last eight turns and may call no tool, so a message that only tells her something gives the small model
   nothing to answer but the message itself, which it said back. A reply whose opening sentences are, as sameLine judges
   them, the whole of his message (at least HIS_WORDS_MIN words, so a "Good morning." said back is still a greeting) is
   now a non-answer (`his-words`), caught where her own earlier line is caught; the deep seat answers. A reply that quotes
   some of his words inside an answer is not his message and is not caught. His words against her words; no word list. */
export const HIS_WORDS: NonAnswer = Object.freeze({ kind: 'his-words', reason: 'said his own message back to him, word for word' });
export const HIS_WORDS_MIN = 4;
/** Whether a reply (or the reply so far) opens with his whole message, word for word. Pure. */
export function opensWithHisWords(reply: string, his: string | undefined): boolean {
  if (!his || norm(his).split(' ').filter(Boolean).length < HIS_WORDS_MIN) return false;
  const k = sentences(his).length, r = sentences(reply);
  return k > 0 && r.length >= k && sameLine(r.slice(0, k).join(' '), his);
}
/** R2c: her earlier lines, each with what it answered: the ones a repeat is judged against for this message. */
export function earlierLinesFor(message: string, exchanges: ReadonlyArray<{ asked: string; line: string }>): string[] {
  return exchanges.filter(x => x.line.trim() && !sameLine(x.asked, message)).map(x => x.line);
}
/** Two lines of hers are the same words (case, spacing and the closing stop aside). */
export const sameLine = (a: string, b: string) => { const x = norm(a).replace(/[.!?…\s]+$/, ''), y = norm(b).replace(/[.!?…\s]+$/, ''); return !!x && x === y; };
/** The reply so far could still be her previous line (a prefix of it, or all of it: held to the end, where it is judged). */
const mayRepeatOne = (held: string, previous: string) => { const h = norm(held), p = norm(previous); return h.length > 0 && p.startsWith(h) && h.length <= p.length; };
const mayRepeat = (held: string, lines: readonly string[]) => lines.some(p => mayRepeatOne(held, p));
const linesOf = (o: { previousLine?: string; earlierLines?: readonly string[] }) => [...(o.earlierLines ?? []), ...(o.previousLine ? [o.previousLine] : [])];
export function nonAnswer(question: string, reply: string, o: { sentinel?: boolean; currentFacts?: boolean; only?: 'hand-ups'; previousWasClarifying?: boolean; /** Gate F (F1.5) */ previousLine?: string; /** R2c */ earlierLines?: readonly string[]; /** 6B C3: judge his message said back */ hisWords?: boolean } = {}): NonAnswer | null {
  const r = reply.trim();
  if (!r) return null;
  if (linesOf(o).some(l => sameLine(r, l))) return REPEAT;
  if (o.hisWords && opensWithHisWords(r, question)) return HIS_WORDS;
  if (o.currentFacts && asksForWeb(r)) return CURRENT_FACTS;
  if (o.sentinel && (isSentinel(r) || r.toUpperCase().includes(APPLE_EXIT_SENTINEL))) return { kind: 'sentinel', reason: 'handed the question up: it needs more than a short answer' };
  if (o.only === 'hand-ups') return null;
  if (isAside(r)) return ASIDE;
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
/* v6.8.8 U4: `currentFacts` also catches the typed hand-up. `only: 'hand-ups'` is the gate on a reply that was not held
   before U4 (Qwen's, when the private cloud is not in play): it holds the first characters only while they could still
   become a hand-up word, releases the moment they cannot, and judges nothing else. */
export function createReplyGate(o: { question: string; sentinel?: boolean; currentFacts?: boolean; only?: 'hand-ups'; previousWasClarifying?: boolean; /** Gate F (F1.5): her last delivered line */ previousLine?: string; /** R2c: her earlier lines that answered other messages */ earlierLines?: readonly string[]; /** 6B C3: catch his message said back */ hisWords?: boolean; emit: (delta: string) => void }): ReplyGate {
  let held = '', open = false, caught: NonAnswer | null = null;
  const lines = linesOf(o), his = o.hisWords && norm(o.question).split(' ').filter(Boolean).length >= HIS_WORDS_MIN ? o.question : '';
  const complete = completeRequest(o.question);
  const release = () => { open = true; if (held) o.emit(held); held = ''; };
  const judgeEarly = () => {
    const h = held.trim();
    if (!h) return;
    const letters = h.toUpperCase().replace(/[^A-Z_]/g, '');
    if (o.currentFacts) {
      if (asksForWeb(h)) { caught = CURRENT_FACTS; return; }
      if (CURRENT_FACTS_SENTINEL.startsWith(letters) && h.length <= CURRENT_FACTS_SENTINEL.length + 4) return;   // may still become the typed hand-up
    }
    if (o.sentinel) {
      if (letters === APPLE_EXIT_SENTINEL || h.toUpperCase().includes(APPLE_EXIT_SENTINEL)) { caught = { kind: 'sentinel', reason: 'handed the question up: it needs more than a short answer' }; return; }
      if (APPLE_EXIT_SENTINEL.startsWith(letters) && h.length <= APPLE_EXIT_SENTINEL.length + 4) return;   // may still become the sentinel
    }
    if (mayRepeat(h, lines)) return;   // F1.5, R2c: may still be one of her earlier lines, word for word (judged at its end)
    if (his) {   // 6B C3: his message said back is caught once its sentences are out; held while it could still be that
      if (opensWithHisWords(h, his)) { caught = HIS_WORDS; return; }
      if (mayRepeatOne(h, his)) return;
    }
    if (o.only === 'hand-ups') { release(); return; }
    // C3: a reply that opens a bracket is held while it could still be only a bracketed note (judged at its end).
    if ((h.startsWith('(') || h.startsWith('[')) && h.length < GATE_MAX_HOLD_CHARS) {
      const close = h.startsWith('(') ? ')' : ']', at = h.indexOf(close);
      if (at < 0 || !h.slice(at + 1).trim()) return;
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
      caught = nonAnswer(o.question, text, { sentinel: o.sentinel, currentFacts: o.currentFacts, only: o.only, previousWasClarifying: o.previousWasClarifying, earlierLines: lines, hisWords: !!his });
      if (caught) return caught;
      if (held) release(); else open = true;
      return null;
    },
  };
}

/* v6.8.8 Gate A2 (A2-3): on a turn the routing decision calls a question about Ty himself (about_ty, and not fresh), Qwen
   and Apple each get this one line for that turn. Cause: ownThings was "nothing recalled, not fresh, not frontier", so it
   was true on every general question (Ty's conversation tai-mws71spg-aqgq49: all six turns, octopuses and the sky
   included) and kept the cloud and the clarifying escalation away from them. Now only an about-Ty turn is answered from
   what Ty told her, and there a don't-know or a question back is the answer. */
/* v6.8.8.2 Gate F (F1.4). Cause (Ty's "It's a Shure SM7B." in tai-mwwut7lo-6nmjpy): the decision's about_ty covers "what he
   owns, uses", so naming his microphone made the turn about Ty, and this line said "Answer only from what he told you…
   If those don't answer it, say you don't know": the deep seat (Apple's private cloud) obeyed and said "my notes don't
   mention it" about a microphone it knows well. The line now keeps the rule where it belongs (facts about Ty and his
   things come only from what he told her) and leaves general knowledge about the things he owns or uses to her own. */
export const ABOUT_TY_TURN_LINE = "Ty is asking about himself or something of his. Facts about him and his things (what he has, does or plans, his people, what he told you) come only from what he told you: the memory lines, this conversation, your note; if those don't say, tell him you don't know, or ask him. What a thing he owns or uses is and how good it is, answer from your own knowledge.";
