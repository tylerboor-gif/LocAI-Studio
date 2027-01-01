// ── errands/sites.ts (v6.9 session 6) — the sites she can book on, by the names he calls them ──
// LocAI's own two names, not a reading of what he means. Pure; types only.
import type { BookingSite } from '../standing/client';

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
 *  names anywhere, and a short name for one right after she asked which. Pure. */
export const siteAnswered = (text: string): BookingSite | null => siteNamed(text) ?? oneOf(text, /\b(?:rdu|airport|raleigh|first(?: one)?|former)\b/i, /\b(?:practice|test(?: (?:one|site))?|this mac|second(?: one)?|latter)\b/i);
