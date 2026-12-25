// ── scripts/tai-store/explicit-screen.mjs (v6.8.7.3 D2; shared in v6.8.7.4 D3) — the explicit-only screen ──
// Health, money, other people's private details and anything from Mail are explicit-only: TAI keeps them only when the
// owner says "remember…". The noticer screens turns with it (noticer.mjs), and the handover note screens every line it
// would carry (src/utils/tai/memory/handoverNote.ts). Pure: no Node imports, so the browser bundle can load it.

/** The explicit-only categories (a memory whose category is one of these never goes into the handover note). */
export const EXPLICIT_ONLY_CATEGORIES = Object.freeze(['health', 'money', 'other-person', 'mail']);
const HEALTH = /\b(doctor|dr\.|physician|therapist|therapy|psychiatr\w*|diagnos\w*|medication|medicine|meds|prescri\w*|dosage|\d+\s?mg|surgery|hospital|clinic|symptom\w*|illness|disease|cancer|diabet\w*|asthma|allerg\w*|depress\w*|anxiety|adhd|autis\w*|pregnan\w*|blood pressure|cholesterol|injur\w*|chronic|migraine\w*|insomnia|rehab|sober|sobriety|disorder|mental health|my weight|blood test|biopsy|chemo\w*|insulin|antidepress\w*)\b/i;
const MONEY = /(\$\s?\d|£\s?\d|€\s?\d|\b\d[\d,.]*\s?(dollars|bucks|usd|grand|k a year|k per year)\b|\b(salary|income|paycheck|wage|bonus|debt|loan|mortgage|rent is|credit card|bank account|account number|routing number|savings|net worth|invest\w*|stocks?|crypto|bitcoin|tax(es)?|irs|owe|owes|owed|budget is|afford|bankrupt\w*|insurance premium|pay(ing)? off|my bank|401k|ira|pension|inheritance|lawsuit|settlement)\b)/i;
const OTHER_PERSON = /\b(my (wife|husband|partner|girlfriend|boyfriend|fianc[eé]e?|ex|mom|mum|mother|dad|father|son|daughter|kid|kids|child|children|brother|sister|sibling|uncle|aunt|cousin|grand(ma|pa|mother|father|son|daughter)|niece|nephew|in-laws?|friend|buddy|neighbou?r|boss|manager|coworker|colleague|client|landlord|roommate|bandmate|drummer|bassist|guitarist|singer)\w*|(he|she|they)('s| is| was| has| had| said| told| thinks?| wants?| needs?)|(his|her|their) (health|money|job|marriage|divorce|problem|secret|address|number))\b/i;
const NAMED_PERSON = /(?:^|[\s,;])(?!(?:I|I'm|I've|I'll|I'd|Today|Tomorrow|Yesterday|Tonight|This|That|These|Those|There|Here|What|Which|Everything|Something|Nothing|Everyone|Someone|The|Then|Now|Also|Well|And|But|Its|Our|Your|Their|His|Her|She|They|You|One|Each|Most|Some|Maybe|Music|Work|Home|Studio|TAI|LocAI|Mac|MacBook|iPhone|iPad|Apple|Qwen|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Logic|Ableton|Pro|Tools|GitHub|Chrome|Safari|Xcode|Desk|Lab)\b)[A-Z][a-z]{2,}\b(?:\s+(?:said|told|thinks|wants|needs|is|was|has|had|and I|and me)\b|'s\b)/;
const MAIL = /\b(e-?mail|inbox|the message from|that message|wrote to me|sent me)\b/i;
/** Why this turn can only be remembered when the owner says "remember…", or null when it clears the screen. */
export function explicitOnly(text) {
  const t = String(text ?? '');
  if (HEALTH.test(t)) return 'health';
  if (MONEY.test(t)) return 'money';
  if (OTHER_PERSON.test(t) || NAMED_PERSON.test(t)) return 'other-person';
  if (MAIL.test(t)) return 'mail';
  return null;
}

const PRIVATE_REF = /^(restricted:session|mail[:-]|source:mail)/;
/** Learned from Mail, or the summary of a conversation that read a private source (the noticer's mark). Pure. */
export const privateSourced = (m) => (m?.sourceRefs ?? []).some(r => PRIVATE_REF.test(String(r)));
/** v6.8.8.13 s5 (Gate A): the summary of a conversation in which she answered from LocAI's own source. The model on this Mac and the private cloud
 *  may read it as any other; a paid brain only while it may see that source (recallPast.ts), so it stays off the note and the Briefing Card,
 *  which every brain reads. */
export const OWN_SOURCE_REF = 'paid-off:locaiCode';
export const ownSourced = (m) => (m?.sourceRefs ?? []).includes(OWN_SOURCE_REF);
/** v6.8.7.4 D3, one rule for the note, the Briefing Card and what a cloud's recall_past is given (moved here in v6.8.8.11 s4
 *  so the launcher reads it too): a memory may go there when it is not deleted, not LocAI's own action record, not learned
 *  from a test run, not explicit-only (by its category or its words) and not from a private source. Pure. */
export function noteEligible(m) {
  if (m.deletedAt || m.kind === 'handover' || m.source === 'tai-verified' || m.testRun || !String(m.text ?? '').trim()) return false;
  if (m.category && EXPLICIT_ONLY_CATEGORIES.includes(m.category)) return false;
  return !explicitOnly(m.text) && !privateSourced(m) && !ownSourced(m);
}
