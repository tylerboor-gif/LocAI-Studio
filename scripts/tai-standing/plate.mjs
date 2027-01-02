// A licence plate as he gives it, said or typed (v6.9 session 7). The page reads it from his words (src/utils/tai/errands/errand.ts) and the launcher checks it again before it is kept
// (booking.mjs checkValue), by this one rule. Cause (found by a review): each had its own, and both cut at sixteen signs, so "one two three D M O" became "ONE TWO THREE D" and
// "123 DMO North Carolina" became "123 DMO NORTH CA". A plate is never cut: with more signs than a plate has, it is none, and he is asked again. Pure.
const DIGITS = { zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' };
const STATES = 'alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|district of columbia|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming';
const ASIDE = new RegExp(`\\b(?:uh+|um+|er+|hmm+|okay|please|thanks|thank you|by the way|that(?:'|’)?s it|(?:an?|the)? ?(?:${STATES})(?: (?:plates?|tags?))?)\\b|\\b(?:as in|like in) [a-z]{3,}\\b`, 'gi');
/** The most signs on a plate, without its spaces. */
export const PLATE_MAX = 8;
/** Upper case, letters, digits, spaces and dashes; null when it is no plate. */
export function plateOf(said) {
  let words = String(said ?? '').replace(ASIDE, ' ').replace(/[^\p{L}\p{N}\s-]+/gu, ' ').trim().split(/\s+/);
  const number = (w) => DIGITS[w.toLowerCase()], spoken = words.filter(number).length, counts = spoken >= 2 || (spoken === 1 && words.some((w) => !number(w) && (/\d/.test(w) || w.length === 1)));   // "one" alone can be a word
  words = words.filter((w) => w.length > 0).map((w) => (counts ? number(w) ?? (w === 'oh' || w === 'Oh' ? '0' : w) : w)).filter((w) => w !== 'oh' && w !== 'Oh');
  const p = words.join(' ').toUpperCase().replace(/[^A-Z0-9 -]/g, '').replace(/\s+/g, ' ').replace(/^[\s-]+|[\s-]+$/g, ''), bare = p.replace(/[^A-Z0-9]/g, '');
  return bare && bare.length <= PLATE_MAX ? p : null;
}
