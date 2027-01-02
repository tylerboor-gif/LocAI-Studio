// ── errands/yes.ts (v6.9 session 6) — is this a plain yes to what she has just read? ──
// Apple's on-device read says whether his reply answers a booking's step and how. It calls "Yes, one more day", "Yes, if it is refundable" and once
// "Find my Chicago trip" a yes, and no list of buts holds every way to say more than yes. So a button is pressed only when his words are a yes and nothing
// else: each one is a word a yes is made of, a name she had just read to him, the price she had just read, or this booking's own days or site.
// This never makes a yes: it only holds back what Apple's read called one (house rule 4: what he means is Apple's to read). Pure; no imports.

const AGREES = new Set('yes yeah yep yup yea ya aye sure ok okay correct right exactly absolutely definitely certainly affirmative indeed confirm confirmed approve approved agreed perfect great good fine alright works happy proceed agree totally'.split(' '));
/** To act on what she read, with no yes beside it: "Do it", "Go ahead", "Press Reserve". "Book parking on the practice site" asks for a booking and answers none. */
const ACTS = /\b(?:go ahead|go for it|please do|do (?:it|that|this|so)|let's (?:do|go)|(?:book|reserve|press|order|submit|complete|finish) (?:it|that|this|reserve|the button))\b/, ONE_ACT = /^(?:please )?(?:book|reserve|press|go)(?: please| now)?$|^please$/;
const FILLER = new Set(('please it this that the a an my our for to with on in now then so and all is are looks sounds sound work me us i you we it\'s that\'s let\'s i\'d like would should ahead thanks thank very much still those these tia tai boss sir ma\'am '
  + 'wonderful lovely nice awesome excellent cool everything booking reservation parking spot space button step price total one go do book reserve press order submit complete finish click tap hit select '
  + 'uh um oh ah well hmm that\'ll it\'ll').split(' '));
const DAY = /^(?:\d{1,2}(?:st|nd|rd|th)?|20\d\d|jan\w*|feb\w*|mar(?:ch)?|apr\w*|may|june?|july?|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*|(?:mon|tues|wednes|thurs|fri|satur|sun)day|leaving|leave|returning|return|coming|back|from|through|until|till|of|those|these|dates?|days?)$/;
const SITE = /^(?:park|rdu|parkrdu|practice|site|page)$/;
/** Never let through because she happened to say it. */
const TAKES_BACK = /^(?:cancel|stop|wait|hold|no|not|never|don't|change|edit|show|free|look|yes)$/;
/** A question, what he will do or see to himself, or the "yeah, right" that means no. */
const NO_ANSWER = new RegExp("\\?\\s*$|(?:^|[.!,]\\s*)\\s*(?:(?:ok|okay|so|and|well|wait|tia|tai|yes|yeah|yea|yep|yup|sure|right|correct|please|thanks)\\b[\\s,.!]*)*(?:is|are|am|was|were|does|did|do (?:i|you|we|they)|should|shall|may|might|would|will|can|could|have|has|what|which|how|why|when|where|who)\\b|^\\s*(?:yeah|yea|sure|ok|okay)[\\s,]+right[\\s.!]*$|\\bi(?:'ll| will| can| could|'m going| am going|'m gonna)\\b", 'i');

/** Thanks, praise and "no rush" beside a yes take nothing back and add nothing to it. */
const KIND = /\b(?:you're|you are) (?:the best|amazing|awesome|great|wonderful|a (?:star|lifesaver|legend|gem)|so (?:good|helpful|kind))\b|\b(?:no (?:rush|hurry)|take your time|let me know (?:when|once) (?:it's|it is|that's|you're|you are) (?:done|finished|through|ready)|just do it|(?:i )?(?:really )?appreciate (?:it|that|you)|love it|much appreciated)\b/gi;
const plain = (t: string): string => t.replace(/’/g, "'").replace(KIND, m => (/do it/i.test(m) ? ' do it ' : ' ')).replace(/\bi'm (?:happy|good|fine|okay|ok) with (?:it|that|this|everything)\b/gi, ' yes ').replace(/\bi'm sure\b|\bmake (?:the|this|that|my) (?:booking|reservation)\b/gi, ' yes ').replace(/\byou (?:can|may|could)\b/gi, 'you').replace(/\b(?:of course|by all means|sure thing|you got it|why not|no (?:problem|worries))\b/gi, m => (/^(?:no|why)/i.test(m) ? ' ' : ' yes '));
const tokens = (t: string): string[] => t.match(/[\p{L}\p{N}]+(?:'\p{L}+)*/gu) ?? [];

/** What a reply that Apple's read calls a yes is by its words: `yes` alone, `more` than a yes, or `none` at all. `line`: what she read to him.
 *  `own`: his words name this booking's own days, each as what it is, or its own site. */
export function plainYes(text: string, line: string, own: { days?: boolean; site?: boolean } = {}): 'yes' | 'more' | 'none' {
  // The price counts as she read it ("$42 is fine"); any other number is something he adds.
  const said = plain(text).replace(/\$\s?\d[\d,]*(?:\.\d+)?/g, m => (line.replace(/\s/g, '').includes(m.replace(/\s/g, '')) ? ' it ' : ' other ')).replace(/(?<![\d$.])\d[\d,]*\.\d\d(?!\d)(?: dollars)?/g, m => (line.replace(/\s/g, '').includes(`$${m.replace(/ dollars$/, '')}`) ? ' it ' : ' other ')), low = said.toLowerCase().replace(/[^\p{L}\p{N}']+/gu, ' ').trim();
  const names = new Set(tokens(line).filter(w => /^\p{Lu}\p{L}*$/u.test(w)).map(w => w.toLowerCase()).filter(w => !TAKES_BACK.test(w) && !DAY.test(w))), words = tokens(low);
  if (!words.some(w => AGREES.has(w)) && !ACTS.test(low) && !ONE_ACT.test(low)) return 'none';
  return !NO_ANSWER.test(said) && words.every(w => AGREES.has(w) || FILLER.has(w) || names.has(w) || (own.days === true && DAY.test(w)) || (own.site === true && SITE.test(w))) ? 'yes' : 'more';
}
