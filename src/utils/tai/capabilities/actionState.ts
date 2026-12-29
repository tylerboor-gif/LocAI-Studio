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
