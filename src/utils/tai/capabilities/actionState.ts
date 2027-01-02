// ── capabilities/actionState.ts (v6.8.6.3 Stage 3 F0.3) — what actually happened to an action, never what TIA said ──────
// One vocabulary for every action that changes something (create, send, delete), set by the governed dispatcher and by
// verification, never by a model's words:
//   proposed → awaiting-approval → authorized → executing → verified | refused | failed | unknown
// `refused` covers the owner declining (`by: owner`) and a rule refusing (`by: policy`); `unknown` means it ran but LocAI
// could not confirm the result (or the result could not be checked yet). Kept per turn for the turn's chip, the remote
// page and the Ask TIA reply; bounded; no arguments or data (titles only).
import { UNCONFIRMED_WORDS } from '../../../../scripts/tai-native/turn-done.mjs';
export type TaiActionState = 'proposed' | 'awaiting-approval' | 'authorized' | 'executing' | 'verified' | 'refused' | 'failed' | 'unknown';
export interface TaiActionRecord { turnId: string; capabilityId: string; title: string; state: TaiActionState; by?: 'owner' | 'policy' | 'no answer' | 'unattended'; detail?: string; activityId?: string; at: number }
export const ACTION_STATE_LABEL: Record<TaiActionState, string> = {
  proposed: 'Proposed', 'awaiting-approval': 'Waiting for your approval', authorized: 'Approved', executing: 'Doing it…',
  verified: 'Done · verified', refused: 'Not done', failed: 'Failed', unknown: 'Outcome unknown',
};
const records = new Map<string, TaiActionRecord[]>();
const listeners = new Set<() => void>();
let revision = 0;
const notify = () => { revision++; for (const l of [...listeners]) { try { l(); } catch { /* one listener never stops others */ } } };
export const subscribeActionStates = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const actionStatesRevision = () => revision;
export const actionStatesFor = (turnId: string): readonly TaiActionRecord[] => records.get(turnId) ?? [];
/** Set (or advance) the state of one capability's action on a turn. A terminal state is never overwritten by an earlier one. */
const TERMINAL: ReadonlySet<TaiActionState> = new Set(['verified', 'refused', 'failed']);
export function setActionState(r: Omit<TaiActionRecord, 'at'> & { at?: number }): void {
  const list = records.get(r.turnId) ?? [];
  const i = list.findIndex(x => x.capabilityId === r.capabilityId && (!r.activityId || !x.activityId || x.activityId === r.activityId));
  const next: TaiActionRecord = { ...r, at: r.at ?? Date.now(), detail: r.detail?.slice(0, 200) };
  if (i >= 0) { if (TERMINAL.has(list[i].state) && !TERMINAL.has(next.state) && list[i].activityId === next.activityId) return; list[i] = { ...list[i], ...next }; } else list.push(next);
  records.set(r.turnId, list);
  while (records.size > 200) records.delete(records.keys().next().value!);
  notify();
}
/** A short, truthful sentence for a reply or the remote page. */
export function actionSentence(a: TaiActionRecord): string {
  switch (a.state) {
    case 'verified': return `${a.title}: done, and LocAI checked it.`;
    case 'unknown': return `${a.title}: ${UNCONFIRMED_WORDS}${a.detail ? ` (${a.detail})` : ''}.`;   // v6.8.8.8 s3 (A2): the words the replay's judge reads
    case 'refused': return a.by === 'owner' ? `${a.title}: not done; you declined.` : a.by === 'no answer' ? `${a.title}: not done; no one approved it in time.` : `${a.title}: not done${a.detail ? `: ${a.detail}` : '.'}`;
    case 'failed': return `${a.title}: failed${a.detail ? `: ${a.detail}` : '.'}`;
    case 'awaiting-approval': return `${a.title}: waiting for your approval.`;
    default: return `${a.title}: ${ACTION_STATE_LABEL[a.state].toLowerCase()}.`;
  }
}
/** A reply that CLAIMS an action happened ("I've added…", "Done, I scheduled…") when no action ran on this turn. */
const CLAIM = /\b(?:i(?:'|’)?ve|i have|i just|i went ahead and|done[,!.]?\s+i|all set[,!.]?\s+i|okay[,!.]?\s+i(?:'|’)?ve)\s+(?:gone ahead and\s+)?(added|created|scheduled|booked|put|sent|deleted|removed|cancell?ed|saved|set up|emailed|texted|messaged|typed|entered|pressed|clicked|opened|played|paused|started)\b/i;
/* v6.8.8.9 s8 (0.1). Cause (Ty's 12-18 conversation tai-mxtnhkst-yg6gjc, r1: "I've typed \"milk and eggs\" into Notes." with no
   call, spoken, and said again when he asked "Are you sure?"): CLAIM held the verbs of a dispatched action and none of what
   her hands and the Mac commands do. They are added (typed, entered, pressed, clicked, opened, played, paused, started); her
   words are read against LocAI's record (house rule 4), never his. */
export function claimsAction(reply: string): string | null { const m = CLAIM.exec(reply); return m ? m[1].toLowerCase() : null; }
/* v6.8.8.10 s3 (0.2). Cause (Ty's 12-20 tai-mxwfkv1c, Gemma, a Word file attached: "Shall I proceed?", "Yes, please.", then
   "I've updated the header in 'Test Document for TIA1.docx' to read December 19th, 2026." with no call, spoken and then
   noticed into his memory): CLAIM above holds no verb of a change to a file (updated, changed, edited), so the claim was
   never checked. On a turn with a document in play, a sentence of hers that says she changed, edited, saved or exported
   it is a document claim, checked by the caller against the turn's own record of the document tool (actionTruth.ts). Her
   words, never his. `noun` says the sentence names a part of a file (so nothing else on the turn can lend it truth). */
const DOC_CLAIM = /\b(?:i(?:'|’)?ve|i have|i just|i went ahead and|done[,!.]?\s+i|all set[,!.]?\s+i|okay[,!.]?\s+i(?:'|’)?ve)\s+(?:also\s+|now\s+)?(?:gone ahead and\s+)?(updated|changed|edited|modified|revised|rewritten|rewrote|replaced|renamed|exported|corrected|fixed|reformatted|made (?:the|that|those|these|your) (?:change|changes|edit|edits)|applied (?:the|that|those|these|your) (?:change|changes|edit|edits)|saved|inserted|added|removed|deleted)\b/i;
const DOC_SPECIFIC = /^(?:updated|changed|edited|modified|revised|rewritten|rewrote|replaced|renamed|exported|corrected|fixed|reformatted|made|applied)/;
const DOC_NOUN = /\b(?:file|document|doc|docx|copy|header|footer|title|heading|paragraph|bullet|slide|sheet|cell|table|section|page|line|sentence|word|date|text|pdf|deck|spreadsheet)s?\b/i;
/** 0.2: a document claim in her sentence (the verb, and whether it names a part of a file), or null. Pure. */
export function claimsDocumentEdit(reply: string): { verb: string; noun: boolean } | null {
  const m = DOC_CLAIM.exec(reply);
  if (!m) return null;
  const verb = m[1].toLowerCase(), noun = DOC_NOUN.test(reply.slice(m.index));
  return DOC_SPECIFIC.test(verb) || noun ? { verb, noun } : null;
}
/* v6.8.8.9 s2 (C1, house rule 4). Cause (Ty's replay of 12-14 under Qwen, l1: "I've got that down: your brother's name is
   Oswin." with no remember call and nothing kept, judged right by nothing on the turn): CLAIM above knows the claims of a
   dispatched action ("I've added …", "I've saved …"), and a keep is said in other forms: "got that down", "noted",
   "I'll remember that". Under deep brain first no reading of LocAI's own asks for the keep, so a keep happens only when the
   seat calls remember; a seat that says it kept something without calling it was never caught, whichever seat it was.
   The form of a keep claim: she says, as done or as hers to do, that she has it down, noted, kept, saved, stored or will
   remember it. Checked by the caller against the turn's own record of a keep (actionTruth.ts). Her words, never his. */
const KEEP_CLAIM = /\b(?:i(?:'|’)?ve|i have|i just|i(?:'|’)?ll|i will|i(?:'|’)?m going to)\s+(?:also\s+|now\s+)?(?:got (?:that|it|this) (?:down|noted|saved|written down)|noted (?:that|it|this|down)|made a note|written (?:that|it|this) down|jotted (?:that|it|this) down|stored (?:that|it|this)|kept (?:that|it|this)|saved (?:that|it|this)|(?:remember|remembered|keep|save|note) (?:that|it|this)|committed (?:that|it|this) to memory|added (?:that|it|this) to (?:my|your) memory)\b/i;
export function claimsKeep(reply: string): boolean { return KEEP_CLAIM.test(reply); }
/* v6.9 session 6 (C1.3): said to a message that asks her to keep something, a reply that only agrees ("Got it, boss.") says the same in other words. */
const AGREES = /^\s*(?:(?:okay|ok|alright|all right|sure|yes)[\s,!.—–-]+)?(?:got it|noted|understood|will do|done|saved|remembered|you got it|consider it (?:done|noted|remembered)|sure(?: thing)?|okay|ok|of course|absolutely)\b/i, NOT_SO = /\b(?:not|never|cannot|unable)\b|n(?:'|’)t\b/i;
const OFFERS_MORE = /(?:^|\s)(?:is there )?(?:anything|what)(?: else|(?:'|’)s next| now)\b[^.!?]*\?["'”’)\]\s]*$/i, SMALL = /^(?:boss|sure|that|this|thanks|thank|okay|noted|down|done|will|anytime|always|right|away|both|notes?|about|memory|saved|kept|stored|with|have|from|your)$/;
/** Would he take this reply to "Remember that …" (`asked`) for a yes? One that only agrees, or agrees and says his own words back ("Got it, boss. Your brother's name is Oswin."). Never one with a
 *  no in it, a question, or an answer to something else he said ("Got it. Mars is the fourth planet."). Pure. */
export function agreesToKeep(reply: string, asked = ''): boolean {
  const said = reply.replace(OFFERS_MORE, ''), m = AGREES.exec(said);
  if (!m || NOT_SO.test(said) || /\?["'”’)\]\s]*$/.test(said)) return false;
  const words = (t: string) => t.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [], his = new Set(words(asked)), rest = words(said.slice(m[0].length)).filter(w => !SMALL.test(w));
  return !rest.length || rest.filter(w => his.has(w)).length * 2 >= rest.length;
}
/** Does this message ask her to keep something for later ("Remember that …", "Don't forget …")? "Remember when we …" and "Remember that restaurant?" recall, "Remember to …" reminds, and
 *  "Note-taking apps" is about notes. Pure. */
export const asksToKeep = (text: string): boolean => !/\?\s*$/.test(/^[\s\S]*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text) && /^\s*(?:(?:hey|ok(?:ay)?|so|and|also|please|tia|tai|boss|(?:can|could|will|would) you)\b[\s,]+)*(?:remember(?!\s+(?:when|what|how|who|where|why|to|the time|me)\b)|don['’]?t forget|do not forget|keep in mind|(?:make|take) a note|note(?= (?:that|this|down)\b|\s*:))/i.test(text);
/* v6.9 session 5 (Gate B5, house rule 4). Cause (Ty's 12-28 trace): "I'll remind you to stretch.", "Got it, a 30-minute reminder to
   stretch." and "I've set a reminder" went out as she wrote them on turns where no reminder and no timer was made. CLAIM above holds
   no "set", and a promise was only recorded (jobs/conversation.ts `promiseUnbacked`; Ty, 11-24). A reminder is a thing he then
   relies on, so Ty asked for these to be corrected (12-29). Two kinds, because most talk of a reminder or a timer is true:
     · she says of herself that she will remind him, or sets or has set one: a claim whatever he said;
     · one "is set", she "made" one, or a sentence that opens by agreeing and names one ("Got it, a …"): a claim only where he asked for
       one (`asked`, asksForReminder below); anywhere else it speaks of one there is, or of something else ("the alarm is set off").
   A question, an offer ("if you like") and a sentence saying that there is none are neither. Her words, never his. */
const RING = '(?:reminder|timer|alarm)s?\\b', NAMED = `(?:(?:a|an|the|that|your|another|\\d+)\\s+(?:[\\w:.'’-]+\\s+){0,6}?)`, SOON = `\\b(?:i(?:'|’)?ll|i will|i(?:'|’)?m going to|i am going to)\\s+(?:(?:be sure to|make sure to|definitely|gently|also|just|then|go ahead and)\\s+)*`, HAVE = `\\bi(?:(?:'|’)?ve| have| just| went ahead and)?\\s+(?:(?:also|now|just|already|gone ahead and)\\s+)*`;
const SHE_REMINDS: readonly RegExp[] = [
  new RegExp(`${SOON}remind you(?=\\s*(?:$|[.!,;:…—–-])|\\s+(?:to|about|at|in|on|by|for|when|every|each|tomorrow|tonight|today|then|again|later|before|after|this|next|once|as soon)\\b)`, 'i'),
  new RegExp(`${SOON}(?:set|schedule)(?:\\s+up)?\\s+(?:you\\s+)?${NAMED}${RING}`, 'i'),
  new RegExp(`${HAVE}(?:set|scheduled)(?:\\s+up)?\\s+(?:you\\s+)?${NAMED}${RING}`, 'i'),
];
const ONE_IS_MADE: readonly RegExp[] = [
  new RegExp(`${SOON}(?:add|create|make|start)(?:\\s+up)?\\s+(?:you\\s+)?${NAMED}${RING}`, 'i'),
  new RegExp(`${HAVE}(?:created|made|added|started)(?:\\s+up)?\\s+(?:you\\s+)?${NAMED}${RING}`, 'i'),
  new RegExp(`\\b(?:reminder|timer|alarm)s?(?:\\s+(?:to|for|about)\\s+[^.!?]{1,60}?)?\\s*(?:(?:'|’)s|\\s(?:is|are|has been|have been))?\\s+(?:now\\s+|all\\s+)?(?:set|scheduled|created|added|in place)\\b(?!\\s+off\\b)`, 'i'),
  new RegExp(`^\\s*(?:got it|okay|ok|sure(?: thing)?|done|all set|you got it|alright|all right|on it|noted|will do|roger|perfect)\\b[\\s,!.:;—–-]*(?:boss\\b[\\s,!.:;—–-]*)?(?:a|an|another|one)\\s+(?:[\\w:.'’-]+\\s+){0,5}?${RING}`, 'i'),
];
/** A "no" counts in the claim's own clause ("No reminder is set"; not "No problem, I'll remind you"); a condition counts from anywhere before it. */
const DENIED = /\b(?:no|not|never|without)\b[^,;:—–]*$|n(?:'|’)t\b[^,;:—–]*$/i, ON_TERMS = /\b(?:if|unless|until|once you|whenever you|want me|would you like)\b/i;
const ON_CONDITION = /\bif you(?:(?:'|’)d)?\s+(?:want|like|ask|tell|say|need|wish|prefer|give)\b|\bwhenever you\b|\bjust (?:say|ask|tell me|let me know|give me)\b/i;
/** Whether her sentence says that a reminder, a timer or an alarm is made or will ring for him. `asked`: he asked for one on this turn. Pure. */
export function claimsReminder(sentence: string, asked = true): boolean {
  const reply = sentence.replace(/“[^”]*”|"[^"]*"/g, '“”');   // what stands in quotes is someone else's (a mail's subject), or the reminder's own words
  if (/\?["'”’)\]\s]*$/.test(reply) || ON_CONDITION.test(reply)) return false;
  return (asked ? [...SHE_REMINDS, ...ONE_IS_MADE] : SHE_REMINDS).some(r => { const m = r.exec(reply), before = m ? reply.slice(0, m.index) : ''; return !!m && !DENIED.test(before) && !ON_TERMS.test(before); });
}
/* v6.9 session 6 (C1). Cause (Ty's conversations of 12-30 and 12-31): "I've got that parking booking started", "I just started the errand" (Qwen, no errand tool called) and "Done!
   Parking at the practice site is booked…" (Apple, asked nothing but ".") were said to him as done. CLAIM above holds "started" and "booked" only right after "I've", and
   nothing that says a booking is made without saying who made it. Two kinds: `started`, that one is under way, and `done`, that a place is booked. In her own name either is a
   claim whatever he said; without it ("Your parking is booked") only where he asked for one or one was being talked about (`asked`), because a trip of his can be booked,
   and a hotel full, with nothing of hers in it. A question, an offer, a promise and a no are none. Her words, never his; checked by the caller against the turn's own record.
   After the session's review: "it", "that" and "you" count only where the sentence opens with them ("It's booked"; never "It's confirmed that the film comes out in March"), and a booking she
   "got" him, or that "went through", is one too. */
const BOOKABLE = '(?:errands?|bookings?|reservations?|parking|parking (?:spot|space)s?|spots?|spaces?|tables?|rooms?|tickets?|rentals?|flights?|hotels?|cars?|trips?|appointments?|orders?)';
/** What of these is begun: a car or a trip that is started is no errand. */
const UNDER_WAY = '(?:errands?|bookings?|reservations?|parking|orders?|rentals?)';
const HERS = `\\b(?:i(?:(?:'|’)?ve| have| just| went ahead and|(?:'|’)?m| am)?|we(?:(?:'|’)?ve| have)?)\\s+(?:(?:also|now|just|already|gone ahead and|went ahead and|been|successfully|officially)\\s+)*`;
const SHE_BOOKED = new RegExp(`${HERS}(?:booked|reserved|secured|placed (?:the|your|that|an?) (?:order|booking|reservation)|(?:made|completed|confirmed|finali[sz]ed|finished|submitted) (?:the|your|that|this|a) (?:[\\w'’-]+ ){0,4}?${BOOKABLE}|(?:got |have |had )?(?:the|your|that|this|an?) (?:[\\w'’-]+ ){0,4}?${BOOKABLE} (?:is |are |now |all )*(?:booked|reserved|confirmed|secured))\\b`, 'i');
const SHE_DID_TOO: readonly RegExp[] = [
  /\bi(?:(?:'|’)ve| have)? (?!(?:can|could|would|will|may|might|should|want|need)\b)[^.!?;:]{1,60}?\band (?:booked|reserved|secured) (?:it|that|one|you|your|the|an?)\b/i,
  /\bi (?:was able to|managed to|did) (?:go ahead and )?(?:book|reserve|secure) (?:it|that|one|you|your|the|an?|parking)\b/i,
];
const SHE_STARTED: readonly RegExp[] = [
  new RegExp(`${HERS}(?:booking|reserving|started booking|started reserving|started (?:on |working on )?(?:the|your|that|this|an?) (?:[\\w'’-]+ ){0,4}?${UNDER_WAY}|(?:begun|began|opened|kicked off|set up|starting|opening|processing|handling|working on|arranging|setting up|launched|initiated) (?:the|your|that|this|an?) (?:[\\w'’-]+ ){0,4}?${UNDER_WAY})\\b`, 'i'),
  new RegExp(`${HERS}(?:got |have |had )?(?:the|your|that|this|an?) (?:[\\w'’-]+ ){0,4}?${UNDER_WAY} (?:is |now )?(?:started|under ?way|going|moving|in progress|open|in motion)\\b`, 'i'),
  new RegExp(`\\b(?:the|your|that|this) (?:[\\w'’-]+ ){0,4}?(?:errand|booking|reservation) (?:is|has been|(?:'|’)s) (?:now |already )?(?:started|under ?way|in progress|in motion|being (?:made|processed|handled))\\b`, 'i'),
];
const HOW_IT_IS = '(?:now\\s+|all\\s+|already\\s+|officially\\s+|successfully\\s+)*', LEAD = '^\\s*(?:(?:yes|yep|done|all set|great|perfect|okay|ok|alright|sure(?: thing)?|got it|(?:good|great) news)(?: boss)?[\\s,!.:;—–-]+)?(?:boss[\\s,!.:;—–-]+)?', IT_STANDS = '(?:booked|reserved|confirmed|secured)', A_BOOKING = '(?:bookings?|reservations?|orders?|parking)';
const ONE_IS_BOOKED: readonly RegExp[] = [
  new RegExp(`\\b${BOOKABLE}\\b[^.!?]{0,60}?(?:\\b(?:is|are|has been|have been|was)|(?:'|’)(?:s|re))\\s+${HOW_IT_IS}${IT_STANDS}\\b`, 'i'),
  new RegExp(`\\b(?:the|your|that|this) (?:[\\w'’-]+ ){0,4}?${A_BOOKING}(?:\\s+(?:is|are|has been|have been)|(?:'|’)s)\\s+${HOW_IT_IS}(?:complete|completed|made|done|placed|finali[sz]ed|set|successful|sorted|taken care of|in place)\\b(?! (?:up|for you to|by|of|with)\\b)`, 'i'),
  new RegExp(`${LEAD}(?:you|it|that|this|everything)(?:(?:'|’)(?:s|re)|\\s+(?:is|are|has been|have been))\\s+${HOW_IT_IS}(?:booked|reserved|secured)\\b`, 'i'),
  new RegExp(`\\b(?:bookings?|reservations?|orders?|it)\\s+(?:just |has |have |(?:'|’)s )*(?:went|gone) through\\b`, 'i'),
  new RegExp(`${HERS}(?:got|gotten|grabbed|snagged|locked in|nailed down) (?:you |us )?(?:your|the|that|an?) (?:(?!(?:questions?|about|of|on|for|with|to|in|at)\\b)[\\w'’-]+ ){0,3}?(?:spot|space|table|room|seat|reservation|booking|ticket)s?\\b(?!(?:'|’)|\\s+(?:of|preference|detail|info|information|page|question|number|request|site|form|step|option|in mind|down|noted|ready|open|started|under|going|moving))`, 'i'),
  new RegExp(`${LEAD}(?:(?:your|the) )?(?:[\\w'’-]+ ){0,4}?${BOOKABLE} (?:booked|reserved|confirmed|secured|made)\\b(?! (?:by|of|with|from)\\b)`, 'i'),
  new RegExp(`\\byou(?:(?:'|’)ve| now| have)+ (?:now |got )*(?:an?|your) (?:[\\w'’-]+ ){0,2}?${IT_STANDS} (?:[\\w'’-]+ ){0,2}?${BOOKABLE}\\b`, 'i'),
  new RegExp(`${LEAD}got (?:it|that|this|(?:your|the) (?:[\\w'’-]+ ){0,3}?${BOOKABLE}) (?:all )?${IT_STANDS}\\b`, 'i'),
  /^\s*(?:all )?(?:booked|reserved)\b/i,
];
/** Said of what is still to come; and the calendar's and the world's own ways of being booked. */
const NOT_YET = /\b(?:once|until|before|after|when|whenever|if|unless|as soon as)\b[^,;:—–]*$/i;
const FULL = /\b(?:fully|over)[\s-]?booked\b|\bbooked (?:solid|up|out|through|until)\b/i;
/** What her sentence claims of an errand or a booking, or null. `asked`: he asked for one, or one was being talked about (asksForBooking). Pure. */
export function claimsErrandOrBooking(sentence: string, asked = true): 'started' | 'done' | null {
  const reply = sentence.replace(/“[^”]*”|"[^"]*"/g, '“”');
  if (/\?["'”’)\]\s]*$/.test(reply) || ON_CONDITION.test(reply) || FULL.test(reply)) return null;
  const stands = (r: RegExp) => { const m = r.exec(reply), before = m ? reply.slice(0, m.index) : ''; return !!m && !DENIED.test(before) && !ON_TERMS.test(before) && !NOT_YET.test(before) && !/\b(?:not|never|nothing|no longer|n(?:'|’)t)\b/i.test(m[0]); };
  if (stands(SHE_BOOKED) || SHE_DID_TOO.some(stands) || (asked && ONE_IS_BOOKED.some(stands))) return 'done';
  return SHE_STARTED.some(stands) ? 'started' : null;
}
/* v6.9 session 7 (0.4). Cause (Ty's iPhone, 1 January, twice on Qwen): he had asked for a booking, no errand was called, and "Got it, 123 DMO. I'll book the parking for you from January 12th to 14th."
   stood, because a promise is no claim of a thing done (Ty's rule of 24 November: her promises are not rewritten). Where he asks for a booking on this turn, or has just answered what one
   waited for, and nothing of it moved, that promise is what he would rely on: it says that the thing is in hand. So there it counts as one. A question, an offer and one with a condition
   ("once you tell me the days") do not, nor does a no. Her words, never his; the caller asks only on such a turn. */
const SHE_WILL = `\\b(?:i(?:(?:'|’)ll| will| shall)|i(?:(?:'|’)m| am) (?:going to|gonna|about to)|let me|we(?:(?:'|’)ll| will))\\s+(?:(?:just|now|also|then|quickly|go ahead and|go on and|be sure to|make sure to|happily|gladly|get right on it and)\\s+)*`;
const ITS_NOUN = `(?:the|your|that|this|a|an|my)?\\s*(?:[\\w'’-]+\\s+){0,4}?(?:${BOOKABLE}|practice site|park\\s?rdu)`;
const SHE_PROMISES: readonly RegExp[] = [
  new RegExp(`${SHE_WILL}(?:book|reserve|secure|order)\\b(?!\\s+(?:of|club)\\b)`, 'i'),
  new RegExp(`${SHE_WILL}(?:get|have|go|see to|take care of|handle|arrange|sort out|set up|start|open|begin|make|place|finish|complete|finali[sz]e|confirm|submit|process|continue|proceed|carry on|move forward|work on|go on)\\b[^.!?;]{0,24}?\\b${ITS_NOUN}\\b`, 'i'),
  new RegExp(`${SHE_WILL}(?:get|have) (?:that|it|this|everything|all of that|you) (?:all )?(?:booked|reserved|secured)\\b`, 'i'),
  new RegExp(`${SHE_WILL}(?:make sure|ensure|see)(?: that)? (?:the|your|that|this) (?:[\\w'’-]+ ){0,3}?${BOOKABLE} (?:is|gets?|are) ${IT_STANDS}\\b`, 'i'),
  new RegExp(`${SHE_WILL}(?:use|add|submit|put|enter|attach|include|send|type|fill in)\\b(?![^.!?;]*\\b(?:calendar|reminders?|list|notes?)\\b)[^.!?;]{0,40}?\\b(?:plate|${BOOKABLE})\\b`, 'i'),
  new RegExp(`\\b(?:it|that|(?:the|your|this) (?:[\\w'’-]+ ){0,3}?${BOOKABLE})(?:(?:'|’)ll| will| is going to| is about to) (?:[a-z]+ )?(?:be|get) (?:all )?(?:${IT_STANDS}|booked|reserved|done|taken care of)\\b`, 'i'),
  /\bconsider (?:it|that) (?:booked|reserved|done|handled)\b/i,
  // with no "I'm" before it: "Booking it now.", "Booking your parking for the 12th now."; "Booking parking there takes a plate" says how it is
  new RegExp(`^\\s*(?:(?:ok(?:ay)?|got it|sure(?: thing)?|alright|all right|right|great|perfect|boss|ty)\\b[\\s,.!-]*)*(?:booking|reserving) (?:(?:it|that|this)|(?:your|the) (?:[\\w'’-]+ ){0,3}?${BOOKABLE}|(?:parking|a spot))(?! [^.!?]*\\b(?:costs?|takes?|requires?|needs?|is|are|was|were|has|have|had|means?|runs?|starts?|works?|would|will|can|could|should|might|may|usually|often)\\b)(?: (?:for|on|at|from|with) [^.!?]{1,60}?)?(?: (?:right )?(?:now|away|up))*[\\s.!…]*$`, 'i'),
];
/** The same, with nothing named: it can be said of anything she did on the turn. */
const SHE_WILL_THAT = new RegExp(`${SHE_WILL}(?:(?:take care of|handle|see to|get (?:right )?(?:on|to)|get started on|proceed with|go ahead with|continue with|work on|do) (?:that|it|this)|(?:get|have) (?:that|it|this|everything|all of that|you) (?:all )?(?:done|sorted|set up|started|going|moving|taken care of|handled|arranged|squared away))\\b`, 'i');
/** That she looks how one stands: true of something she did look at on the turn. */
const SHE_LOOKS = new RegExp(`${SHE_WILL}(?:check|look|see|pull up|find out|read)\\b[^.!?;]{0,24}?\\b(?:status|${ITS_NOUN})\\b`, 'i');
/** What she needs of him first: "Tell me the days and I'll book the parking.", "I need your plate first, then I'll book it." */
const WHEN_HE_HAS = /\b(?:tell|give|send|show) me\b[^.!?]*\b(?:and|then|so)\b[^.!?]*\bi(?:(?:'|’)ll| will| can)\b|\blet me know\b[^.!?]*\b(?:and|then|so)\b[^.!?]*\bi(?:(?:'|’)ll| will| can)\b|\b(?:say|type|pick|choose|confirm|answer|share)\b[^.!?]*\b(?:and|then|so) (?:then )?i(?:(?:'|’)ll| will| can)\b|\bi(?:(?:'|’)ll)? (?:just |still |only |also |first )*need\b[^.!?]*\b(?:and|then|so|before|first)\b/i;
/** A moment she asks for is nothing she needs of him: "Give me a moment and I'll book it." */
const A_MOMENT = /\bgive me (?:a|one|just a) (?:sec|second|minute|moment|bit)\b/gi;
/** What this sentence of hers promises of an errand or a booking: that she does it (`does`; `that`, when nothing is named) or looks at it (`looks`). Only for a turn on which he asked for one (or answered one) and none moved. Pure. */
export function promisesErrandOrBooking(sentence: string): 'does' | 'that' | 'looks' | null {
  const reply = sentence.replace(/“[^”]*”|"[^"]*"/g, '“”');
  if (/\?["'”’)\]\s]*$/.test(reply) || ON_CONDITION.test(reply) || /\b(?:if|unless|until|once|when|whenever|as soon as|after) (?:you|that|i have|i know|we|it)\b/i.test(reply) || WHEN_HE_HAS.test(reply.replace(A_MOMENT, ' '))) return null;
  const stands = (r: RegExp) => { const m = r.exec(reply), before = m ? reply.slice(0, m.index) : ''; return !!m && !DENIED.test(before) && !/\b(?:not|never|no longer|n(?:'|’)t)\b/i.test(m[0]); };
  return SHE_PROMISES.some(stands) ? 'does' : stands(SHE_WILL_THAT) ? 'that' : stands(SHE_LOOKS) ? 'looks' : null;
}
const BOOKS = /\b(?:book|reserve|errand)\b|\b(?:booking|reservation)\b/i;
/** His words open as a question about how things are (or were), not as a request. Pure. */
export const asksHowThingsAre = (text: string): boolean => /^\s*(?:(?:hey|ok(?:ay)?|so|and|wait|tia|tai)\b[\s,]+)*(?:did|do|does|is|are|was|were|when|what|which|have|has|how|why|where)\b/i.test(text);
/* A booking is asked for with a verb: "book parking", "can you find one and reserve it", "proceed with booking". "The book Project Hail Mary", "in alphabetical order", "thanks for booking that"
   and "tell me about my hotel booking" ask for none. */
const POLITE = `(?:(?:hey|ok(?:ay)?|so|and|yes|yeah|sure|please|tia|tai|boss|then|now|actually|(?:can|could|will|would) you|go ahead(?: and)?|let(?:'|’)?s|help me|i (?:need|want) (?:you )?to|i(?:'|’)?d like (?:you )?to)\\b[\\s,.!]*)*`;
const WANTS_ONE: readonly RegExp[] = [
  new RegExp(`(?:^|[.!?;]\\s+)\\s*${POLITE}(?:book|reserve|order)\\b(?!\\s+(?:of|by|about|club|report|is|was|for the flight)\\b)`, 'i'),
  /\b(?:and|to|you|please|then|just)\s+(?:book|reserve|order)\s+(?:me|us|it|that|this|one|an?|the|my|our|some|parking|[\w'’-]+\s+(?:parking|tables?|tickets?|rooms?|spots?|flights?))\b/i,
  /\b(?:proceed|go ahead|continue|carry on|help(?: me)?|go on)\s+with\s+(?:(?:the|my|that|this|a)\s+)?(?:[\w'’-]+\s+){0,2}?(?:booking|reservation|order|errand)\b/i,
  /\b(?:make|place|start|open|run|do|get|need|want)\s+(?:me\s+)?(?:an?|the|that|this|my|another|one more)\s+(?:[\w'’-]+\s+){0,3}?(?:booking|reservation|errand)\b/i,
];
/** Does he ask for a booking or an errand on this turn? Asking how one stands, or speaking of one, asks for none. Pure. */
export const asksForBooking = (text: string): boolean => !asksHowThingsAre(text) && WANTS_ONE.some(r => r.test(text));
/* What he asks about one of hers: whether she did it, how his parking stands, or, right after words about one, "Did it go through?". "When is my hotel reservation?" and "How do restaurant
   reservations work?" ask of the world, and she may know. */
const DID_SHE = /\b(?:did|have|are|were) you (?:\w+ )?(?:book(?:ed|ing)?|reserv(?:e|ed|ing)|[^.?!]*\b(?:booking|reservation|errand))\b/i, HER_KIND = /\b(?:parking|errands?|park\s?rdu|practice site)\b/i, THE_ONE = /\b(?:it|that|this|everything|booking|reservation)\b/i, STANDS = /\b(?:book(?:ed|ings?)|reserv(?:ed|ations?)|errands?|confirmed|go(?:ne)? through|went through|done|made|set)\b/i;
/** Is a booking what is being talked about: he asks for one, asks how one of hers stands, or says something that is no question of its own to words of hers about one (`before`, or `on`, her
 *  last turn's record)? Pure. */
export const talksOfBooking = (text: string, before = '', on = false): boolean => asksForBooking(text) || (asksHowThingsAre(text)
  ? DID_SHE.test(text) || STANDS.test(text) && (HER_KIND.test(text) || ((on || BOOKS.test(before)) && THE_ONE.test(text))) : on || BOOKS.test(before));
const RINGS_WORD = /\b(?:reminder|timer|alarm)s?\b/i;
/** Did he ask for a reminder or a timer on this turn, or say yes to her question about one (`before`: her last words)? A question about one
 *  there is ("Is it set?", "Did you set a timer?") asks for none. Pure. */
export function asksForReminder(text: string, before = ''): boolean {
  if (/\b(?:remind|wake) me\b/i.test(text)) return true;
  if (/\?["'”’)\]\s]*$/.test(before) && RINGS_WORD.test(before)) return true;
  if (/^\s*(?:(?:hey|ok(?:ay)?|so|and|wait|tia|tai)\b[\s,]+)*(?:did|do|does|is|are|was|were|when|what|which|have|has|how|why|where)\b/i.test(text)) return false;
  return /\b(?:set|start|make|add|create|schedule|give me|need|want|put)\b[^.!?]{0,60}\b(?:reminder|timer|alarm)s?\b|\b(?:reminder|timer|alarm)\s+(?:for|to|in|at)\b/i.test(text);
}
/** v6.8.8.1 B5 (house rule 4): a reply that PROMISES an action of TIA's own ("I'll be right back", "I'm going to check…",
 *  "let me go and fetch…"). The same method as CLAIM: the claim's form (here a promise) followed by an action verb, checked
 *  by the caller against what started on the turn. Verbs that also open ordinary turns of phrase ("put it this way",
 *  "save you the trouble", "go with", "get it right") are left out. */
const PROMISE = /\b(?:i(?:'|’)?ll|i will|i(?:'|’)?m going to|i am going to|let me)\s+(?:just\s+|quickly\s+)?(?:go\s+(?:and\s+)?)?(be right back|be back|come back|step away|check|look into|look up|find out|fetch|grab|add|create|schedule|book|send|delete|remove|cancel|set up|email|text|message|remind|call)\b/i;
export function promisesAction(reply: string): string | null { const m = PROMISE.exec(reply); return m ? m[1].toLowerCase() : null; }
/* v6.8.8.2 R4 (house rule 4; Ty's tai-mwwo0h1x r7 "I'm switching to the tyPhone Camera now", tai-mwwo7amn r3–r4 "I can't
   see anything with the tyPhone Camera… nothing came through", with no look run on those turns). The CLAIM check's method
   for looks: the form of a claim that she is switching to, looking through or seeing through a device, checked against
   whether a look was attempted on the turn (qwenResponder notes every look, choice and clarification it runs). */
const LOOK_CLAIM = /\b(?:i(?:'|’)?m|i am|i(?:'|’)?ve|i have|i just|now i(?:'|’)?m)\s+(?:now\s+|just\s+)?(switch(?:ing|ed)|chang(?:ing|ed)|look(?:ing|ed)|check(?:ing|ed))\s+(?:over\s+)?(?:to|at|through|with|on)\b[^.!?]{0,60}?\b(camera|webcam|screen|desk view|display|feed)\b/i;
const LOOK_RESULT = /\bi\s+(?:can(?:'|’)?t|cannot|can|could(?:n(?:'|’)?t)?|don(?:'|’)?t|do not)\s+see\b[^.!?]{0,80}?\b(camera|webcam|screen|desk view|picture|image|feed)\b/i;
export function claimsLook(reply: string): string | null { const m = LOOK_CLAIM.exec(reply) ?? LOOK_RESULT.exec(reply); return m ? (m[2] ? `${m[1]!.toLowerCase()} ${m[2].toLowerCase()}` : `see ${m[1]!.toLowerCase()}`) : null; }
const looks = new Set<string>();
/** A look (or the choice or question that starts one) was attempted on this turn. */
export function noteLookOnTurn(turnId: string | undefined): void { if (!turnId) return; looks.add(turnId); while (looks.size > 200) looks.delete(looks.values().next().value!); }
export const lookOnTurn = (turnId: string | undefined) => !!turnId && looks.has(turnId);
export const LOOK_NOT_DONE = "Correction: I didn't look through any camera or at your screen on this turn, so I haven't seen anything. Ask me to look and I will.";
export function resetActionStatesForTests(): void { records.clear(); looks.clear(); notify(); }
