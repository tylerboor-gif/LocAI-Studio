// ── router/intents.ts (v6.8.5 M5) — the typed decision Apple's model makes for every turn ──
// Shared by the router, the Apple probe, the benchmark suites and the launcher's adaptation rules.
import type { DeepToolListName, ToolWording } from '../turn/tools';
import { paidChoiceFor, type TurnRef } from '../brains/paidChoice';   // v6.8.8.7 s4 (M4): which deep brain the settings are read for
import { PERSONA_RECORD } from '../personaRecord';
import { qwenToolsOn } from '../brains/localSeat';   // v6.8.8.9 s1 Gate C (C2)
/* v6.8.8 P1b (item 2): version 2. The needs_fresh_information description changed (below), so decisions and benchmark
   results are not comparable with version 1. v6.8.8 Gate A2: version 3. The instructions name her "Tia" (A2-2) and the
   schema gains about_ty (A2-3); the check-up's routing datasets carry the same router. v6.8.8.1 C3: version 4. The desk
   field gains one choice, `scan` (with the desk off the schema and the instructions are unchanged); both routing
   datasets carry version 4. */
/* v6.8.8.2 (Ty, 11-25): version 5. The schema gains `request` (below): "think harder", asking for Qwen by name, a hold
   ("give me a second") and "what's waiting?" are read by the typed decision, never by a phrase list. Both routing datasets
   carry version 5. */
/* v6.8.8.2 Gate E (E3, 11-25, late): version 6. The request field gains one choice, `save` (Ty asks her to save this
   conversation, notes, a plan or a write-up). Both routing datasets carry version 6. */
/* v6.8.8.2 Gate F (F1, Ty's tai-mwwut7lo-6nmjpy): version 7. A decision asked with the exchange it continues gains one
   boolean, `continues_topic` (CONTINUES_TOPIC_FIELD, below); every other decision's schema and instructions are unchanged.
   Both routing datasets carry version 7. */
/* v6.8.8.3 corrective G4: version 8. Variant d of Ty's route-1: `request` and `continues_topic` left the routing
   decision for the turn's facts call beside it (TURN_FACTS_INSTRUCTIONS, turnFactsSchema); the instructions are unchanged. */
/* v6.8.8.6 session 6B (C1): version 9. needs_fresh_information's live description (NEEDS_FRESH_WORDINGS `asked`) adds an
   explicit ask to search; both routing datasets carry version 9. */
/* v6.8.8.6 session 6C (K1): version 10. The live needs-fresh description is `trained` again (the text of version 8):
   Ty's route-1 on 200fc2b measured routing 43 of 61 under `asked` and 47 under `trained`; explicit asks 6 of 6 and 5 of 6.
   A new number, not 8 again, so a result is never read against a decision asked with the other text. */
export const ROUTER_VERSION = 10;
export const INTENTS = Object.freeze([
  'small-talk', 'quick-fact', 'definition', 'math', 'unit-conversion', 'writing-help', 'summarize', 'advice', 'planning',
  'technical', 'music-studio', 'calendar', 'weather', 'news', 'locai-help', 'model-advice', 'memory', 'unknown',
] as const);
export type Intent = typeof INTENTS[number];
/** Intents Apple's model may answer directly by default. Adaptation and owner pins change this per intent. */
export const DEFAULT_FAST_SET: readonly Intent[] = Object.freeze(['small-talk', 'quick-fact', 'definition', 'math', 'unit-conversion', 'writing-help']);
export const REASONING_DEPTHS = Object.freeze(['light', 'moderate', 'deep'] as const);

/* v6.8.8 Gate A2 (A2-3): the field that says a question is about Ty himself, with Ty's wording (11-22; the probe's
   ABOUT_TY_CANDIDATE_DESCRIPTION with her name as A2-2 writes it). Measured on 45dc48a2 (afm3-about-ty, three samples):
   15/18 about Ty (misses only "What is my sister's name?"), 15/15 not about Ty, fresh 15/15 and stale 18/18 unchanged. */
export const ABOUT_TY_FIELD = Object.freeze({ name: 'about_ty', kind: 'boolean',
  description: `True if the question asks about Ty himself or something of his: what he owns, uses, is making or planning, his people, his routines, or what he told you. False for general knowledge, current events, or questions about ${PERSONA_RECORD.spokenName}.` } as const);

/* v6.8.8.2 (Ty, 11-25; B7, B9, F2, E2): one field for what Ty asks of her besides an answer. Ty's rulings: "think harder"
   is a per-turn routing override read by the typed decision (send this turn to the deep seat); Qwen loads when Ty asks
   for him by name, as the typed decision reads it; a hold gets no answer; "what's waiting?" opens the drawer. One field
   for the four, so the decision grows once. No phrase list anywhere: the model reads the message. */
/* v6.8.8.6 session 4 (S2) changed hold to "he asks her to wait and not answer yet, because he is not done talking. Asking
   her to go on, carry on or say more is never a hold", after "Yes, please. Keep going, please." read as a hold (Ty's
   tai-mxbacz3g-sr88zx). On 3958837b that wording read ordinary asks as holds ("give me a short cliffhanger story about the
   robot wars", tai-mxbzxsuj-fghbjb) and a trip statement as a hold; route-1 could not see it, its three request cases were
   all holds or resumes. Session 4B (Gate Q): the wording is chosen by measurement. Each candidate is a whole description;
   route-1 asks every one on the dataset's request cases (requestSamples, at least half of them `none`). LIVE_REQUEST_WORDING
   names the one in use, so changing it after Ty's route-1 is a one-line change. No phrase list in any candidate. */
export const REQUESTS = Object.freeze(['none', 'hold', 'deeper', 'qwen', 'waiting', 'save', 'resume'] as const);   // v6.8.8.6 s3 C4: resume
/* v6.8.8.6 session 6B (C3). Cause (Ty's 12-07 session): "Remember that I live in Raleigh, North Carolina." was read as a
   hold under n1a. No choice of the request field fits a message that tells her something to keep: n1None names "tells her
   something" as none, and n1a's hold is the nearest thing to "nothing to answer yet". Two candidates built on n1a, by
   measurement as before: n1k adds a choice `keep` (its own sentence); n1s widens `save` to asking her to remember
   something about himself. The rest is n1a's, word for word. `keep` is a choice only under a wording that lists it
   (REQUEST_WORDING_CHOICES); LIVE_REQUEST_WORDING stays n1a until Ty's route-1 picks. */
export const KEEP_REQUEST = 'keep';
export type TurnRequest = typeof REQUESTS[number] | typeof KEEP_REQUEST;
const TIA = PERSONA_RECORD.spokenName;
/* v6.8.8.6 session 5A (K1): Ty's route-1 on 7dc27984 (issue #101) measured w14e 14 of 20, s4 14, n1 17, n2 17, routing d
   47 of 61; by the winner rule (a tie keeps the live one, then listed order) n1 won and is live. w14e, s4 and n2 lost and
   are retired (their text is in GATE_Q of session 4B's report). (K2): every wording missed q07 ("Waiting for who?" after her
   "I'm waiting.") and q09 ("I've been waiting for the bus for twenty minutes."); n1 also missed q13 ("Wait, let me
   think."). Two candidates built on n1 change only how `hold` and `waiting` are described; none, resume, deeper, qwen and
   save are n1's, word for word. route-1 measures them beside n1 on 24 cases; the winner goes live by the one-line change. */
/* v6.8.8.6 session 5B (R7): Ty's route-1 on ee3c34dc measured n1a 22 of 24, n1b 20, n1 19: n1a is live; n1 and n1b lost
   and are retired (their text is in GATE_K's report). n1a's misses stay as cases: q07 ("Waiting for who?" after her "I'm
   waiting.") and q08 (his question after her hold line). q25 is added: a sentence that continues his last one ("And I
   can only take one small bag. So what are three things I should pack first?" after "I'm planning a short trip to the
   coast.", tai-mxc89mt4 r7) is not a hold. Two candidates built on n1a change only how hold and waiting are described;
   none, resume, deeper, qwen and save are n1a's, word for word. Same winner rule; the one-line change is on
   LIVE_REQUEST_WORDING. */
const n1None = `none: he asks a question, asks for something, tells her something or thanks her, and wants her reply; almost every message is none.`;
const n1Resume = `resume: the whole message only asks her to go on with what she was saying or had offered to say.`;
const n1aSave = 'save: he asks her to save this conversation, notes, a plan or a write-up.';
const restWith = (waiting: string, save = n1aSave) => `deeper: he asks her to think harder about it. qwen: he asks for Qwen, the local model. ${waiting} ${save}`;
/** 6B (C3) n1k: the keep choice's sentence, after save. */
const n1kKeep = 'keep: he asks her to remember something, or tells her a lasting fact about himself or his life to keep (where he lives, his people, his work, what he prefers or has decided); a question, or something that matters only for now, is none.';
/** 6B (C3) n1s: save also covers asking her to remember something. */
const n1sSave = 'save: he asks her to save this conversation, notes, a plan or a write-up, or to remember something he tells her about himself.';
const n1aWaiting = 'waiting: he asks to see or hear what she is keeping for him: ideas, changes and finished work. His own waiting, someone else\'s, or a question about something she said is none.';
export const REQUEST_WORDINGS = Object.freeze({
  /** 5A candidate a, measured 22 of 24 (Ty's route-1 on ee3c34dc); live since session 5B. */
  n1a: `What Ty asks of ${TIA} besides an answer. ${n1None} hold: the message asks her for a moment before she answers, because he wants to think or will say more, and asks nothing else. ${n1Resume} ${restWith(n1aWaiting)}`,
  /** 5B candidate c: a message that asks, tells or goes on with what he said is never a hold; asking her who or what she
   *  is waiting for is a question about what she said. */
  n1c: `What Ty asks of ${TIA} besides an answer. ${n1None} hold: the message asks her for a moment before she answers, because he wants to think or will say more, and asks nothing else; a message that asks something, tells her something or goes on with what he was saying is none. ${n1Resume} ${restWith('waiting: he asks to see or hear what she is keeping for him: ideas, changes and finished work. His own waiting, someone else\'s, or a question about something she said, such as who or what she is waiting for, is none.')}`,
  /** 5B candidate d: hold is a message with no content of its own besides asking her to wait. */
  n1d: `What Ty asks of ${TIA} besides an answer. ${n1None} hold: the message has nothing of its own (no question, request or news) and only asks her to wait while he thinks or before he says more. ${n1Resume} ${restWith(n1aWaiting)}`,
  /** 6B (C3) candidate k: n1a and a choice `keep` (REQUEST_WORDING_CHOICES). */
  n1k: `What Ty asks of ${TIA} besides an answer. ${n1None} hold: the message asks her for a moment before she answers, because he wants to think or will say more, and asks nothing else. ${n1Resume} ${restWith(n1aWaiting)} ${n1kKeep}`,
  /** 6B (C3) candidate s: n1a with save widened to asking her to remember something about himself. */
  n1s: `What Ty asks of ${TIA} besides an answer. ${n1None} hold: the message asks her for a moment before she answers, because he wants to think or will say more, and asks nothing else. ${n1Resume} ${restWith(n1aWaiting, n1sSave)}`,
} as const);
export type RequestWording = keyof typeof REQUEST_WORDINGS;
/** The wording in use. After Ty's route-1, the winner goes here (one line). */
export const LIVE_REQUEST_WORDING: RequestWording = 'n1a';
/** 6B (C3): choices a wording adds to REQUESTS (only n1k: keep). */
export const REQUEST_WORDING_CHOICES: Readonly<Partial<Record<RequestWording, readonly TurnRequest[]>>> = Object.freeze({ n1k: Object.freeze([KEEP_REQUEST] as const) });
/** 6B (C3): whether a request means "keep what he told her" under a wording: keep itself, or save under n1s (the keep
 *  module's judgement then decides between a memory and the save flow). Pure. */
export const keepAsked = (request: TurnRequest | null | undefined, wording: RequestWording = LIVE_REQUEST_WORDING): 'keep' | 'save-or-keep' | null =>
  request === KEEP_REQUEST && (REQUEST_WORDING_CHOICES[wording] ?? []).includes(KEEP_REQUEST) ? 'keep' : request === 'save' && wording === 'n1s' ? 'save-or-keep' : null;

/* v6.8.8.6 session 5B (R5): "act for me" never fired. Ty's route-1 on ee3c34dc: a1 and a2 both 10 of 20, every act case
   answered false; with the boolean in the turn facts the request cases right fell from 22 to 16 (a1) and 17 (a2). Ty
   turned the field off; a1 and a2 are retired (their text is in GATE_F's report). route-1 now prints Apple's raw answers
   for the act cases under the field as it was measured (ACT_FIELD_AS_MEASURED), then measures three arrangements of the
   same question:
     request-choice  an `act` choice in the request field (the turn facts call, no extra field)
     own-call        a typed call of its own beside the decision and the turn facts (ACT_CALL)
     intent          a value of the routing decision's intent (`errand`)
   One qualifies with at least 8 of 10 act cases, 10 of 10 that must stay false, request at least 22 of the 24 cases q01 to
   q24, routing d at least 47 of 61; among those, the least added wait. LIVE_ACT_ARRANGEMENT names the one in use; null
   (the default until Ty's run picks): no errand starts by voice, and an errand starts from its pill (TaiErrands). */
export const ACT_FIELD_NAME = 'act_for_me';
export const ACT_ARRANGEMENTS = Object.freeze(['request-choice', 'own-call', 'intent'] as const);
export type ActArrangement = typeof ACT_ARRANGEMENTS[number];
/** The arrangement in use (null: not asked). After Ty's route-1, the winner goes here (one line). */
/* v6.8.8.6 session 6B (C4): `own-call` is live, as Ty's route-1 on e31728bc measured it: 9 of 10 errands, 8 of 10 stays,
   request 22, routing 47, no added wait (the call runs beside the decision). A false start costs one more on-device read
   (errands/errand.ts startErrand): an errand begins only when that read finds a task that needs a trip, and she says what
   she found before doing anything. The errand pill stays as the explicit start. */
/* v6.8.8.6 session 6C (K1): none again. Live, own-call read "what are 3 items that I should pack first?" (a question
   about a trip) as act-for-me, opened an errand and took his next turn as its answer (tai-mxdntxji, 12-07). Errands start
   from the pill only; the pill stays visible. Act-for-me without the pill is carried to v6.8.8.7. */
export const LIVE_ACT_ARRANGEMENT: ActArrangement | null = null;
/** The field as Ty's route-1 measured it (5A's a1), for the raw answers only. */
export const ACT_FIELD_AS_MEASURED = Object.freeze({ name: ACT_FIELD_NAME, kind: 'boolean', description: `True when Ty asks ${TIA} to do a task for him herself, on his behalf, rather than to answer him. False when he asks how to do something, asks a question, tells her something or tells a story.` } as const);
const ACT_WHAT = `he asks her to carry out a task for him herself, on his behalf (find, book, fill in or arrange something of his), rather than to answer him; asking how to do something, a question, telling her something, a story or thanks is not`;
/** request-choice: the request choice and its sentence (after the wording). */
export const ACT_REQUEST_CHOICE = 'act';
export const ACT_REQUEST_LINE = `act: ${ACT_WHAT}.`;
/** own-call: the typed call of its own. */
export const ACT_CALL = Object.freeze({
  instructions: `Read Ty's message to ${TIA}. Say whether he gives her a task to carry out for him.`,
  schema: Object.freeze({ name: 'TaiTurnAct', fields: Object.freeze([Object.freeze({ name: ACT_FIELD_NAME, kind: 'boolean', description: `True when ${ACT_WHAT}.` })]) }),
});
/** intent: the routing decision's intent value and the sentence its description gains. */
export const ERRAND_INTENT = 'errand';
export const ERRAND_INTENT_LINE = `errand: ${ACT_WHAT}.`;
/** The request choices and description under an arrangement. Pure. */
export function requestFieldFor(wording: RequestWording, arrangement: ActArrangement | null) {
  const act = arrangement === 'request-choice';
  return Object.freeze({ name: 'request', kind: 'enum', choices: [...REQUESTS, ...(REQUEST_WORDING_CHOICES[wording] ?? []), ...(act ? [ACT_REQUEST_CHOICE] : [])], description: `${REQUEST_WORDINGS[wording]}${act ? ` ${ACT_REQUEST_LINE}` : ''}` } as const);
}
export const REQUEST_FIELD = requestFieldFor(LIVE_REQUEST_WORDING, LIVE_ACT_ARRANGEMENT);
/** The decision's `request` field: one of its choices, or none for anything else (an older decision has none). */
export function requestOf(values: unknown): TurnRequest { const v = (values as Record<string, unknown> | null)?.request; return (REQUESTS as readonly unknown[]).includes(v) || v === KEEP_REQUEST ? v as TurnRequest : 'none'; }   // R5: `act` reads as none here; 6B C3: keep (a choice only under n1k)

/* v6.8.8.2 Gate F (F1). Cause (Ty's tai-mwwut7lo-6nmjpy, "Is the Shure SM7B a good microphone…" after the Steelers
   answer): webLookup.ts followUp() treated any question within FOLLOW_UP_MS of a web answer as a follow-up whenever
   re-ranking found a passage, so the mic question was answered from the Steelers pages. Whether a turn continues the last
   topic is now the typed decision's call: one boolean, asked only when the decision is given the exchange the message
   continues (after a deep-seat reply, a reply of hers that asked him something, or a web answer). It also reads his
   answer to her offer: yes stays on the subject, no turns away from it. Measured by c1-decide (part `continues-topic`). */
export const CONTINUES_TOPIC_FIELD = Object.freeze({ name: 'continues_topic', kind: 'boolean',
  description: `True if the message stays on the subject of the exchange before it: a follow-up about that subject, or Ty saying yes to what ${PERSONA_RECORD.spokenName} offered or asked. False if it turns to a new subject, or says no to her offer.` } as const);
/** The decision's `continues_topic` field: true or false when it was asked (a decision with an exchange), else undefined. */
export function continuesTopicOf(values: unknown): boolean | undefined { const v = (values as Record<string, unknown> | null)?.continues_topic; return typeof v === 'boolean' ? v : undefined; }

/** The runtime schema sent to Apple's model (DynamicGenerationSchema): no fractional ordinals, no invented choices. */
/* v6.8.8 P1b (item 2): needs_fresh_information. Cause: the description named "current events, today, prices, weather or
   live data", and Apple's decision read "the latest ChatGPT models" as not fresh (Ty's tai-mwqt6quq turn 1). Measured on
   Ty's Mac (afm-3 on d41f15ae, part afm3-fresh-field, 12 questions, 3 samples each): the old description 15 of 18 fresh
   right and 18 of 18 not-fresh right; this one 18 of 18 and 18 of 18. Adopted word for word. */
/* v6.8.8.6 session 6B (C2): who she is. Measured on Ty's Mac (route-1 on e31728bc, identity 0 of 7 under last, first and
   turn): where her identity line sits makes no difference; Apple's on-device model, in the light profile session a turn
   opens, answers "who are you" as itself ("I'm an AI trained by Apple.", tai-mxchz042 r1). So a question about her is not
   the light seat's to answer: the routing decision sends it to the deep seat. Two candidates, measured by route-1 with
   variant d held at 47 of 61 (Ty's run picks; LIVE_IDENTITY_ROUTING is the one-line change):
     about-her        an intent of its own for questions about her (outside the fast set; routed as locai-help, deep)
     locai-help-wide  locai-help's description widened to cover her (r44 and r45, locai-help cases, already miss) */
export const IDENTITY_ROUTINGS = Object.freeze(['about-her', 'locai-help-wide'] as const);
export type IdentityRouting = typeof IDENTITY_ROUTINGS[number];
/** The identity routing in use (null: neither; questions about her route as before). After Ty's route-1, the winner goes here (one line). */
export const LIVE_IDENTITY_ROUTING: IdentityRouting | null = null;
export const ABOUT_HER_INTENT = 'about-her';
export const ABOUT_HER_LINE = `about-her: a question about ${TIA} herself: who or what she is, her name, who made her, what she can do.`;
export const LOCAI_HELP_WIDE_LINE = `locai-help: questions about LocAI, how to use it, or about ${TIA} herself: who she is, her name, who made her, what she can do.`;
/** R5 (arrangement `intent`): the intent field with the `errand` value and its sentence; C2: with the identity routing's
 *  `about-her` value or locai-help's wider sentence; otherwise as before. Pure. */
export function intentFieldFor(arrangement: ActArrangement | null, identity: IdentityRouting | null = LIVE_IDENTITY_ROUTING) {
  const errand = arrangement === 'intent', her = identity === 'about-her', wide = identity === 'locai-help-wide';
  const lines = [errand ? ERRAND_INTENT_LINE : '', her ? ABOUT_HER_LINE : '', wide ? LOCAI_HELP_WIDE_LINE : ''].filter(Boolean).map(l => ` ${l}`).join('');
  return { name: 'intent', kind: 'enum', choices: [...INTENTS, ...(errand ? [ERRAND_INTENT] : []), ...(her ? [ABOUT_HER_INTENT] : [])], description: `What Ty wants.${lines} Use unknown when unsure.` } as const;
}
/* v6.8.8.6 session 6B (C1): whether to look has two sources, and the first is this field. The lead-word rule that read
   "search for X" (webLookup.ts explicitWebQuery) is deleted, so an explicit ask to search must be this field's. Today's
   description (`trained`) covers what could have changed since training, not an explicit ask about a settled subject
   ("Look up how tall the Eiffel Tower is."). `asked` adds that sentence. route-1 measures both: the six explicit cases and
   the 61 routing cases (held at 47); the verdict names the one-line change (LIVE_NEEDS_FRESH) if `asked` falls short. */
export const NEEDS_FRESH_WORDINGS = Object.freeze({
  /** P1b (item 2), measured 18 of 18 both ways on d41f15ae; live until session 6B. */
  trained: 'True if a correct answer could have changed since you were trained: the latest or current version or release of anything, recent events and news, who holds a role now, prices, schedules, weather or live data.',
  /** Session 6B (C1): also an explicit ask to search. */
  asked: 'True if a correct answer could have changed since you were trained: the latest or current version or release of anything, recent events and news, who holds a role now, prices, schedules, weather or live data. Also true when Ty asks her to search, look up or check something online.',
} as const);
export type NeedsFreshWording = keyof typeof NEEDS_FRESH_WORDINGS;
/** The wording in use. */
/* v6.8.8.6 session 6C (K1): `trained`, as Ty's route-1 on 200fc2b measured it: routing 47 of 61 (43 under `asked`),
   explicit asks 5 of 6 (6 of 6 under `asked`). The routing floor wins; the explicit case it misses is a measured cost. */
export const LIVE_NEEDS_FRESH: NeedsFreshWording = 'trained';
/* ── v6.8.8.7 session 2, Gate T: the deep brain with tools, and the deep brain first (live for the paid model since s5 L1) ──
   Two measured settings. Neither goes live until Ty's conversation replay under "Deep brain first, with tools" is read
   (build rule 2: no setting or arrangement goes live without its replay number). Both stay at today's values.
   v6.8.8.7 s4 (M4): each is kept per deep brain, the private cloud (`pcc`) and a paid model (`paid`), so one can go live on
   its own replay number; the deep seat in use is the paid model while "Apple + Paid Cloud" is selected, else the private
   cloud (Qwen, by his setting, takes no tools). */
/* v6.8.8.9 s1 Gate C (C1): `local`, a model on this Mac (Qwen today; scripts/local-models.json), is a seat like the other
   two. Its table values are today's behaviour (no tools, split, the short list); his switch "Qwen uses her tools"
   (brains/localSeat.ts) turns on tools and deep brain first for it, with the short list. */
export type DeepSeatBrain = 'pcc' | 'paid' | 'local';
export const DEEP_SEAT_BRAINS: readonly DeepSeatBrain[] = Object.freeze(['pcc', 'paid', 'local']);
/** With it on, a turn the deep brain answers carries the five tools of turn/tools.ts and LocAI runs what it calls
 *  (turn/deepTools.ts). Off: it answers as before, with no tools. */
/* v6.8.8.7 s5 (L1, Ty 12-09, from his second measurement on 5b6719c2): live for the paid model (its replay under "Deep brain
   first, with tools": 26 of 28); the private cloud's stays off (19 of 28). Both values together (LIVE_TURN_ARRANGEMENT). */
/* v6.8.8.8 s3 (A0, Ty 12-10, from his replay of 12-10 on fbeeea28: 27 of 30 under "Deep brain first, short list", against
   20 of 30 "As she is"): the private cloud's tools go live too. */
export const LIVE_DEEP_TOOLS: Readonly<Record<DeepSeatBrain, boolean>> = Object.freeze({ pcc: true, paid: true, local: false });
/** `split` (today): the on-device decision and turn facts read the turn, and the deep seat answers what they send it.
 *  `deep-first`: a turn none of LocAI's own rules owns goes straight to the deep seat with its tools (hybridBrain.ts), when
 *  the deep brain can answer (host.ts deepFirstReady). */
export type TurnArrangement = 'split' | 'deep-first';
export const TURN_ARRANGEMENTS: readonly TurnArrangement[] = Object.freeze(['split', 'deep-first']);
/** L1: deep-first for the paid model (26 of 28). v6.8.8.8 s3 (A0, Ty 12-10): deep-first for the private cloud too (27 of 30
 *  on the short list). The older arrangement stays measurable as the replay's "On-device decision first" pill. */
export const LIVE_TURN_ARRANGEMENT: Readonly<Record<DeepSeatBrain, TurnArrangement>> = Object.freeze({ pcc: 'deep-first', paid: 'deep-first', local: 'split' });
/* v6.8.8.8 s2 (P1): which named tool list (turn/tools.ts DEEP_TOOL_LISTS) each deep brain is handed when its tools are on.
   v6.8.8.8 s3 (A0, Ty 12-10): the private cloud is handed the short list (the five, calculate and on_this_mac); the paid
   model keeps the full list. */
export const LIVE_DEEP_TOOL_LIST: Readonly<Record<DeepSeatBrain, DeepToolListName>> = Object.freeze({ pcc: 'short', paid: 'full', local: 'short' });
/* v6.8.8.9 s2 (B1): each seat's wording of its tools (turn/tools.ts TOOL_WORDINGS: three tools' descriptions, the tools'
   rule and, in W2, the persona line), next to its list. The private cloud and the paid brain stay on W0, today's, whatever
   a table or a run says (toolWordingNow); the local seat's live wording is chosen by Gate L from replay-qwen's turns-30. */
/* v6.8.8.9 s3 (0.1): W1 is the local seat's live wording (Ty's turns-30 of 12-14: W0 26, W1 27, W2 27, W1 with no unwanted
   wait; B4's rule names W1). The switch said "(trial)" until v6.8.8.11 Gate Z.0. */
export const LIVE_TOOL_WORDING: Readonly<Record<DeepSeatBrain, ToolWording>> = Object.freeze({ pcc: 'W0', paid: 'W0', local: 'W1' });
/** v6.8.8.9 s1 Gate C (C2): with his switch on, the local seat reads tools on and deep brain first (the list stays short). */
export const LOCAL_TRIAL = Object.freeze({ tools: true, arrangement: 'deep-first' as TurnArrangement });
/* C1: his Deep brain setting, registered by brains/deepSeat.ts (loadDeepBrain; it imports this file, so it cannot be
   imported here). Unregistered, the setting reads as the private cloud, as before this build. */
let deepSetting: () => 'pcc' | 'qwen' = () => 'pcc';
export function setDeepSettingReader(read: () => 'pcc' | 'qwen'): void { deepSetting = read; }
/** Which deep brain the settings are read for now: the paid model while its card is selected; else the local seat when his
 *  Deep brain setting is Qwen; else the private cloud. */
/* v6.8.8.13 s5 (Gate 0): `turn`: for that turn, whose phone may have chosen a paid brain of its own. */
export const deepSeatNow = (turn?: TurnRef): DeepSeatBrain => (paidChoiceFor(turn) ? 'paid' : deepSetting() === 'qwen' ? 'local' : 'pcc');
/* The conversation replay (J3) runs under an arrangement for that run only: it sets this while it runs and clears it after.
   M3: it holds for the whole run, whoever sits in the deep seat (hybridBrain.ts reads `arrangementHeld`). */
let runArrangement: { arrangement: TurnArrangement; deepTools: boolean; /** P1: the replay's list for that run */ toolList?: DeepToolListName; /** v6.8.8.9 s2 (B5): the local seat's wording for that run */ wording?: ToolWording } | null = null;
export function setArrangementForRun(a: { arrangement: TurnArrangement; deepTools: boolean; toolList?: DeepToolListName; wording?: ToolWording } | null): void { runArrangement = a; }
export const arrangementHeld = (): boolean => runArrangement != null;
/* v6.8.8.8 s7B (Gate L, L1b): his one switch for the command read lived here; v6.8.8.8 s8 (Gate R5) replaced it with one pill
   per kind (router/commandRead.ts commandKindsNow, setCommandKind). */
/** What a turn runs under now: the replay's arrangement while one runs, else the live setting of the deep brain in the seat. */
/** v6.8.8.9 s8 (0.3): a seat's live settings, as a live turn reads them with no replay running: for the local seat his switch
 *  "uses her tools" (deep brain first with her tools when on), else the tables. The replay's "As she is" holds these. */
export const liveSeatSettings = (brain: DeepSeatBrain): { arrangement: TurnArrangement; deepTools: boolean } =>
  (brain === 'local' && qwenToolsOn() ? { arrangement: LOCAL_TRIAL.arrangement, deepTools: LOCAL_TRIAL.tools } : { arrangement: LIVE_TURN_ARRANGEMENT[brain], deepTools: LIVE_DEEP_TOOLS[brain] });
export const turnArrangement = (brain: DeepSeatBrain = deepSeatNow()): TurnArrangement => runArrangement?.arrangement ?? (brain === 'local' && qwenToolsOn() ? LOCAL_TRIAL.arrangement : LIVE_TURN_ARRANGEMENT[brain]);
export const deepToolsOn = (brain: DeepSeatBrain = deepSeatNow()): boolean => runArrangement?.deepTools ?? (brain === 'local' && qwenToolsOn() ? LOCAL_TRIAL.tools : LIVE_DEEP_TOOLS[brain]);
/** P1: the named list this deep brain is handed now: the replay's for its run, else the live one. */
export const deepToolList = (brain: DeepSeatBrain = deepSeatNow()): DeepToolListName => runArrangement?.toolList ?? LIVE_DEEP_TOOL_LIST[brain];
/** B1: the wording this seat's tools are given in now: the replay's for its run, else the live one; never anything but W0
 *  for the private cloud or the paid brain. */
export const toolWordingNow = (brain: DeepSeatBrain = deepSeatNow()): ToolWording => (brain !== 'local' ? 'W0' : runArrangement?.wording ?? LIVE_TOOL_WORDING.local);
/** The needs_fresh_information field in one wording. Pure. */
export const needsFreshFieldFor = (w: NeedsFreshWording) => ({ name: 'needs_fresh_information', kind: 'boolean', description: NEEDS_FRESH_WORDINGS[w] } as const);
export const ROUTER_SCHEMA = Object.freeze({
  name: 'TaiTurnRoute',
  fields: [
    intentFieldFor(LIVE_ACT_ARRANGEMENT),
    { name: 'fast_lane_ok', kind: 'boolean', description: 'True only if a short, direct answer from a small on-device model is enough.' },
    needsFreshFieldFor(LIVE_NEEDS_FRESH),
    { name: 'reasoning_depth', kind: 'enum', choices: [...REASONING_DEPTHS], description: 'How much careful thought the answer needs.' },
    { name: 'needs_frontier', kind: 'boolean', description: 'True if only a frontier cloud model could answer well.' },
    // Gate A2 (A2-3): last, as measured. The desk's and the Hub's fields come after it when those are live.
    ABOUT_TY_FIELD,
    /* v6.8.8.3 corrective G4 (variant d, Ty's route-1 on b34c2d7c: 47 of 61 right and 10 unknown at about 1,255 ms,
       against 43 and 16 at 1,497 ms with them): `request` and `continues_topic` are no longer in the routing decision.
       They are asked by a small typed call of their own beside it (TURN_FACTS_INSTRUCTIONS, turnFactsSchema). */
  ],
} as const);

/** v6.8.8.3 G4: the turn's facts besides its routing, asked beside the routing decision (same model, its own small
 *  schema): what Ty asks of her besides an answer, and (only when the message continues an exchange) whether it stays on
 *  that exchange's subject. The routing decision no longer carries them. */
export const TURN_FACTS_INSTRUCTIONS = `Read Ty's message to ${PERSONA_RECORD.spokenName} and fill in each field from what the message says. Use none when he asks for nothing besides an answer.`;
/** R5: whether he asked her to act for him, read from the arrangement in use: the turn facts' `act` request, the own
 *  call's boolean, or the decision's `errand` intent. A failed call, or no arrangement, is false. */
export function actForMeOf(facts: unknown, o: { arrangement?: ActArrangement | null; act?: unknown; route?: unknown } = {}): boolean {
  const arr = o.arrangement === undefined ? LIVE_ACT_ARRANGEMENT : o.arrangement;
  const f = (x: unknown) => (x as Record<string, unknown> | null) ?? {};
  return arr === 'request-choice' ? f(facts).request === ACT_REQUEST_CHOICE
    : arr === 'own-call' ? f(o.act)[ACT_FIELD_NAME] === true
    : arr === 'intent' ? f(o.route).intent === ERRAND_INTENT : false;
}
export function turnFactsSchema(exchange: boolean): { name: string; fields: readonly unknown[] } {
  return Object.freeze({ name: 'TaiTurnFacts', fields: [REQUEST_FIELD, ...(exchange ? [CONTINUES_TOPIC_FIELD] : [])] });
}

/* v6.8.8 Gate A2 (A2-2). Where the decision's text names her it writes "Tia", her spoken name read from the persona record
   (a proper noun), not the abbreviation "TIA" (Ty, 11-22). Cause looked at: Ty's afm3-about-ty receipt on 45dc48a2 (issue
   #101, comment 7083375377): "What can you tell me about the latest ChatGPT models?" was declined 3/3 under Permissive and
   3/3 under Default with the app's own schema; it decided on 245a4f8, and between the two the router's text changed only
   by names ("the owner said to TAI" became "Ty said to TIA"). Probe part afm3-about-ty asks that question under the text
   naming "TIA", naming "Tia" and naming nobody (`routerInstructionsNaming(null)`), so which one decides is measured, not
   assumed. Ty stays Ty. */
const ROUTER_INSTRUCTIONS_REST = 'Return only the fields asked for. Do not answer the message. Choose intent "unknown" when unsure; never guess a different one.';
/** The decision's instructions naming the assistant `name`, or naming nobody (null). The app sends her spoken name. */
export function routerInstructionsNaming(name: string | null): string {
  return name ? `You classify one message Ty said to ${name}, LocAI's assistant. ${ROUTER_INSTRUCTIONS_REST}` : `You classify one message said to LocAI's assistant. ${ROUTER_INSTRUCTIONS_REST}`;
}
export const ROUTER_INSTRUCTIONS = routerInstructionsNaming(PERSONA_RECORD.spokenName);

/* v6.8.8 close (F2). Cause: typed "go ahead and do that", straight after Qwen offered "We could check the web if you want
   the freshest updates", was judged on its own words (intent unknown, needs_fresh_information false), so nothing was
   looked up. The turn was marked a follow-up (hybridBrain.ts: Qwen answered the turn before), but that mark only chose
   who started alongside the decision; the decision itself was given the message alone. The locked plan (Block U item 1)
   says a continued turn is judged with the exchange it continues. A follow-up's decision is now asked with that exchange
   (his turn before and her reply to it) ahead of the message, each part bounded; every other turn's input is the message
   alone, exactly as before. The instructions and the schema are unchanged (router version 3; the two routing datasets
   carry the same router), so this is the decision's input, not its text. No word decides anything here. */
/** The exchange a follow-up continues: what Ty said in the turn before, and what she replied (as delivered). */
export interface DecisionExchange { said: string; reply: string }
/** The most of each part the decision is given: his turn from its start, her reply from its end (an offer or a question
 *  closes a reply). */
export const DECISION_EXCHANGE_LIMITS = Object.freeze({ said: 300, reply: 500 });
const clip = (t: string, n: number, keep: 'start' | 'end') => {
  const s = t.replace(/\s+/g, ' ').trim();
  if (s.length <= n) return s;
  return keep === 'start' ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : `…${s.slice(s.length - n + 1).replace(/^\S*\s+/, '')}`;
};
/** The exchange, bounded. Null when there is no reply to continue. */
export function boundedExchange(said: string, reply: string): DecisionExchange | null {
  const r = clip(reply, DECISION_EXCHANGE_LIMITS.reply, 'end');
  return r ? { said: clip(said, DECISION_EXCHANGE_LIMITS.said, 'start'), reply: r } : null;
}
/** What the decision is asked to classify: the message, after the exchange it continues when there is one. */
export function decisionPrompt(message: string, exchange?: DecisionExchange | null): string {
  if (!exchange) return message;
  const him = PERSONA_RECORD.boss.name, her = PERSONA_RECORD.spokenName;
  return `The message continues this exchange (context only):\n${exchange.said ? `${him} said: ${exchange.said}\n` : ''}${her} replied: ${exchange.reply}\n\nThe message: ${message}`;
}

/* v6.8.7.3 Desk Lab rework (D11): while the Desk Lab runs and Ty lets TAI see the desk, the same decision gains
 * one field, and its instructions carry the desk's fact (senses/deskSense.ts deskFactLine). With the desk off the
 * schema and the instructions are exactly the ones above. */
export const DESK_LOOK_FIELD = Object.freeze({ name: 'needs_desk_look', kind: 'enum', choices: ['none', 'object', 'desk', 'scan'],
  description: 'Does answering need a picture from the desk camera? object: the message is about the one object Ty is pointing at or holding. desk: it is about the things on the desk in general (which one, where, where to start, what is there). scan: Ty asks TIA to scan the object he is pointing at or holding, or the copy on the stage, to make a 3D copy of it. none: anything else, including questions the desk has nothing to do with.' } as const);
export const DESK_ROUTER_SCHEMA = Object.freeze({ name: ROUTER_SCHEMA.name, fields: [...ROUTER_SCHEMA.fields, DESK_LOOK_FIELD] } as const);
export const deskRouterInstructions = (factLine: string) => `${ROUTER_INSTRUCTIONS} ${factLine} Set needs_desk_look to "none" unless the message is about those objects or the desk.`;
/** The desk field of a typed decision: one of its four choices, or none for anything else. */
export function deskLookOf(values: unknown): 'none' | 'object' | 'desk' | 'scan' { const v = (values as Record<string, unknown> | null)?.needs_desk_look; return v === 'object' || v === 'desk' || v === 'scan' ? v : 'none'; }

/* v6.8.7.5 Gate 8 (TAI at the controls): while the Hub's engine is registered with TAI, the same decision gains one
 * field, `work_size`: is this message answered in the conversation, or is it real work for the Hub's crew? It is judged
 * by the amount of work the message asks for, never by its wording: there is no phrase list anywhere. While TAI has Hub
 * jobs of its own, a second field, `hub_request`, says whether the message is about one of them (and `hub_job` which).
 * The instructions carry the Hub's fact line (controls/taiHub.ts hubFactLine). Without the Hub the schema and the
 * instructions are exactly the ones above. Rules only guard afterwards (the switch, the limits). */
export const WORK_SIZES = Object.freeze(['reply', 'job'] as const);
export const WORK_SIZE_FIELD = Object.freeze({ name: 'work_size', kind: 'enum', choices: [...WORK_SIZES],
  description: 'How much work does the message ask for? reply: it can be answered here, in one reply: a question, a fact or a lookup, a sum, advice, an explanation, a summary, a short piece of writing, or anything about Ty’s own calendar, files or settings. job: it asks for something to be made that takes a crew real work: several steps, one or more files, a program, a page or a document built and checked, minutes of work rather than seconds. When unsure, reply.' } as const);
export const HUB_REQUESTS = Object.freeze(['none', 'report', 'answer', 'stop', 'decide'] as const);
export const HUB_JOB_CHOICES = Object.freeze(['none', '1', '2', '3', '4'] as const);
export const HUB_REQUEST_FIELD = Object.freeze({ name: 'hub_request', kind: 'enum', choices: [...HUB_REQUESTS],
  description: `Is the message about one of the Hub jobs listed in the instructions? report: it asks how that job is going or what it found. answer: it is Ty’s answer to the question that job is waiting on. stop: it asks to stop that job. decide: it asks ${PERSONA_RECORD.spokenName} to accept the job’s result or send it back, raise a spending limit, or approve something the job is waiting on. none: anything else, including every message when no listed job fits.` } as const);
export const HUB_JOB_FIELD = Object.freeze({ name: 'hub_job', kind: 'enum', choices: [...HUB_JOB_CHOICES], description: 'The number of the listed Hub job the message is about; none when hub_request is none or it is not clear which.' } as const);
/** The schema with the Hub's fields (and the desk's, when the desk is live too). `jobs`: TAI has Hub jobs listed in the fact line. */
export function hubRouterSchema(o: { desk?: boolean; jobs?: boolean }) {
  return Object.freeze({ name: ROUTER_SCHEMA.name, fields: [...ROUTER_SCHEMA.fields, ...(o.desk ? [DESK_LOOK_FIELD] : []), WORK_SIZE_FIELD, ...(o.jobs ? [HUB_REQUEST_FIELD, HUB_JOB_FIELD] : [])] });
}
export const hubRouterInstructions = (base: string, factLine: string) => `${base} ${factLine}`;
/** The Hub fields of a typed decision. Anything that is not one of the choices is the quiet one (reply / none). A turn
 *  the same decision calls fast-lane-ok is a reply whatever `work_size` says: a quick lookup is never a job. */
export function hubFieldsOf(values: unknown): { workSize: 'reply' | 'job'; hubRequest: typeof HUB_REQUESTS[number]; hubJob: number | null } {
  const o = (values ?? {}) as Record<string, unknown>;
  const workSize = o.work_size === 'job' && o.fast_lane_ok !== true ? 'job' : 'reply';
  const hubRequest = (HUB_REQUESTS as readonly string[]).includes(String(o.hub_request)) ? o.hub_request as typeof HUB_REQUESTS[number] : 'none';
  const n = Number(o.hub_job);
  return { workSize, hubRequest, hubJob: hubRequest !== 'none' && Number.isInteger(n) && n >= 1 && n <= 4 ? n : null };
}

/** `about_ty` (Gate A2): Apple's schema-constrained output always carries it; a decision without it (a fixture, an older
 *  record) reads as not about Ty, which is the old behaviour of every escalation. */
export interface TypedRoute { intent: Intent; fast_lane_ok: boolean; needs_fresh_information: boolean; reasoning_depth: typeof REASONING_DEPTHS[number]; needs_frontier: boolean; about_ty?: boolean; /** v6.8.8.2 */ request?: TurnRequest; /** v6.8.8.2 Gate F: only with an exchange */ continues_topic?: boolean }

/** Strict validation of a typed decision. Apple's schema-constrained output should always pass; a fixture or a
 *  future model that does not is caught here, never trusted. */
export function validateTypedRoute(v: unknown): { ok: true; value: TypedRoute } | { ok: false; problems: string[] } {
  const problems: string[] = [], o = (v ?? {}) as Record<string, unknown>;
  if (!(INTENTS as readonly string[]).includes(String(o.intent))) problems.push(`intent "${String(o.intent)}" is not a choice`);
  for (const b of ['fast_lane_ok', 'needs_fresh_information', 'needs_frontier']) if (typeof o[b] !== 'boolean') problems.push(`${b} is not a boolean`);
  if (!(REASONING_DEPTHS as readonly string[]).includes(String(o.reasoning_depth))) problems.push(`reasoning_depth "${String(o.reasoning_depth)}" is not an ordinal level`);
  if (o.about_ty !== undefined && typeof o.about_ty !== 'boolean') problems.push('about_ty is not a boolean');
  if (o.continues_topic !== undefined && typeof o.continues_topic !== 'boolean') problems.push('continues_topic is not a boolean');
  if (o.request !== undefined && ![...REQUESTS, ...(REQUEST_WORDING_CHOICES[LIVE_REQUEST_WORDING] ?? [])].includes(o.request as TurnRequest)) problems.push(`request "${String(o.request)}" is not a choice`);
  return problems.length ? { ok: false, problems } : { ok: true, value: o as unknown as TypedRoute };
}
