// ── errands/sites.ts (v6.9 session 6) — the sites she can book on, by the names he calls them ──
// LocAI's own two names, not a reading of what he means. Pure; types only.
import type { BookingSite } from '../standing/client';
import { namesDay } from './days';

const PARKRDU = /\bpark[\s-]?r[\s.]?d[\s.]?u\b/i, PRACTICE = /\bpractice (?:site|page|booking|parking)\b/i;
/** v6.9 session 7 (0.1): a site he names only to turn it down ("the practice site, not ParkRDU") is not the one he names. */
const TURNED_DOWN = /\b(?:not|instead of|rather than|isn(?:'|’)t|no longer|don(?:'|’)t (?:use|want|mean|book(?: it)? (?:on|at))) (?:(?:on|at|the|that|to|use|with) )*(?:park[\s-]?r[\s.]?d[\s.]?u|practice (?:site|page|booking|parking))\b/gi;
const oneOf = (text: string, parkrdu: RegExp, practice: RegExp): BookingSite | null => {
  const t = text.replace(TURNED_DOWN, ' '), a = parkrdu.test(t), b = practice.test(t);
  return a === b ? null : a ? 'parkrdu' : 'practice';   // both: he has not said which
};
/** The site a text names, or null. */
export const siteNamed = (text: string): BookingSite | null => oneOf(text, PARKRDU, PRACTICE);
/** v6.9 session 7 (0.1): his answer to "ParkRDU, or the practice site on this Mac?", by what he calls either of the two she has just named. Cause (Ty, 1 January): his words named no site,
 *  Apple's read had to fill its `site` and gave the first of its choices, and his booking on the practice site became one on ParkRDU. So a site is only ever his own word for it: one of the two
 *  names anywhere, and a short name for one right after she asked which, when it is his whole answer. "Give me a second" opened the practice site, and "leaving on February first" ParkRDU
 *  (found by a review). A word that is only ever one of the two (RDU, the airport, practice, this Mac) also counts in a short answer that says nothing of a day or of himself ("Just the
 *  practice one.", "At RDU.", "The practice one, not RDU."). Pure. */
const ONE = /\b(?:rdu|raleigh|airport)\b/i, OTHER = /\bpractice\b|\b(?:this|my|the) mac\b/i;
const NOT_IT = /\b(?:not|isn(?:'|’)?t|don(?:'|’)?t (?:use|want)|instead of|rather than) (?:(?:on|at|the|that|to|use|with) )*(?:rdu|raleigh|airport|practice|(?:this|my|the) mac)\b/gi;
const OF_HIM = /\b(?:i(?:'|’)?m|i am|i was|i have|i had|i need|we(?:'|’)?re|to practice|let me|hang on|hold on|wait|heading|later|first)\b|\?\s*$/i;
const inShort = (text: string): BookingSite | null => (text.length > 60 || OF_HIM.test(text) || namesDay(text) ? null : oneOf(text.replace(NOT_IT, ' '), ONE, OTHER));
const CHOSEN = /^(?:(?:um+|uh+|oh|well|ok(?:ay)?|yes|yeah|sure|boss|tia|please|let(?:'|’)?s (?:do|use|go with|take)|use|try|go with|pick|book it on|i(?:'|’)?ll (?:take|use|go with|do)|i(?:'|’)?d like|i (?:want|prefer|choose|pick|meant?)|it(?:'|’)?s|on|the)\b[\s,.!]*)*(rdu|raleigh|airport|first|former|practice|test|this mac|second|latter)(?:\s+(?:one|site|page|option|choice))?(?:[\s,.!]+(?:please|boss|tia|thanks|thank you))*[\s.!]*$/i;
export const siteAnswered = (text: string): BookingSite | null => { const named = siteNamed(text), its = named ? null : CHOSEN.exec(text.trim())?.[1]?.toLowerCase(); return named ?? (!its ? inShort(text) : /^(?:rdu|raleigh|airport|first|former)$/.test(its) ? 'parkrdu' : 'practice'); };
