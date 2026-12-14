// ── speakable.ts (v6.8.7.3 D5) — TIA never speaks a web address ─────────────────────────────────────────────────────────
// Deterministic, and applied only to SPEECH. The transcript keeps what the model wrote; this returns the words LocAI Voice
// should say plus a map from every spoken character back to the written text, so "what you heard" (heardText) stays in
// the written text's terms: a part heard of a cleaned sentence is the matching part of the sentence as written.
//
// Removed from speech:
//   · web addresses: http(s):// and ftp:// links, www.… and bare domains with a known ending (example.com, bbc.co.uk/news),
//     with a short lead-in word that only pointed at them ("at", "on", "from", "via", "see", "visit", "to");
//   · markdown links: [the words](https://…) are spoken as "the words"; <https://…> autolinks are dropped;
//   · LocAI's source markers [W1], [W2], also grouped ([W1, W2]) (the pills show the sources).
// Said differently (v6.8.8 Gate T corrective): her written name is said in its spoken form (personaRecord.ts spokenName).
// v6.8.8 U3 (item 6), also removed from speech (the transcript keeps them, and the map stays exact):
//   · emphasis marks: runs of * or _ around words ("**Canberra**", "_not_ Sydney"). A sentence may hold only one half of
//     a pair (replies are spoken a sentence at a time), so a run is judged by its neighbours, not by its partner: it stays
//     between two letters or digits ("2*3", "snake_case") and when it stands alone between spaces ("3 * 4");
//   · heading marks: "#" to "######" at the start of a line;
//   · list marks at the start of a line: "1." / "2)" numbering and "*", "-", "+", "•" bullets.
// v6.8.8 Gate A (item 8): a reply is spoken as prose. Cause: Ty's "Why does a minor key make the listener feel sadness?"
// was answered with a numbered markdown list and spoken for 73 s; what U3 left in speech were code marks, quote marks,
// rule lines and table pipes ("| Model | Price |" is read out). Also removed from speech:
//   · code marks: backticks ("`npm test`" is said "npm test") and a code fence's own line ("```js");
//   · a quote mark (">") at the start of a line, and a rule line ("---", "***", "___");
//   · a markdown link's address whatever it is ("[the guide](/docs/guide)" is "the guide"), and an image's "!";
// and said as sentences (the map stays monotonic; an added character maps to the written character before it):
//   · a list item is a sentence: the item's text in order, with a full stop added when it ends without one. Every item is
//     spoken (nothing is dropped; U3 drops only the marks). A heading is said as written;
//   · a markdown table row is a sentence: its cells joined by commas, with a full stop ("| Opus | $15 |" → "Opus, $15.");
//     the separator row ("|---|---|") is not said.
// Kept (not addresses): "e.g.", "i.e.", "3.5", "Dr. Smith", "node.js", "Next.js" (".js" is no web ending), e-mail
// addresses (ty@example.com), and words whose ending has a capital letter ("ASP.NET", a missing space as in "done.It").
import { PERSONA_RECORD } from './personaRecord';

const ENDINGS = 'com|org|net|edu|gov|mil|int|io|ai|co|dev|app|info|biz|me|tv|fm|ly|gg|xyz|news|blog|site|online|tech|us|uk|ca|au|nz|ie|de|fr|nl|eu|es|it|se|no|dk|fi|ch|at|be|jp|cn|in|br|ru';
const URL = /\b(?:https?|ftp):\/\/[^\s<>"'`]+/gi;
const WWW = /\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s<>"'`]*)?/gi;
const BARE = new RegExp(`(?<![@\\w./:-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+(${ENDINGS})(?![\\w-])(?:\\/[^\\s<>"'\`]*)?`, 'gi');
const MD_LINK = /\[([^\]\n]{1,300})\]\(\s*<?(?:(?:https?|ftp):\/\/[^)\s]+|[/#.][^)\s]*|[^)\s]*[./][^)\s]*)>?\s*\)/gi;
const AUTO = /<(?:https?|ftp):\/\/[^>\s]+>/gi;
/* v6.8.8 Gate T corrective (item 7): source labels were spoken (Ty's Checkpoint P). A single "[W6]" was already removed;
   what was not: several labels in one pair of brackets ("[W6, W3]", "[W1-W3]"), and such a group cut in two by the
   reply's first natural break (speechSegments.ts FIRST_BREAK cuts after a comma), which left "[W6," at the end of one
   spoken piece and "W3]" at the start of the next. All three are removed from speech; the text keeps them. */
const LABELS = 'W\\d{1,2}(?:\\s*(?:[,;&]|-|–|and)\\s*W?\\d{1,2})*';
const MARKER = new RegExp(`[ \\t]?\\[${LABELS}\\]`, 'g');
const MARKER_HEAD = new RegExp(`[ \\t]?\\[${LABELS}[,;]?\\s*$`, 'g');   // the first half of a group, at the end of a piece
const MARKER_TAIL = new RegExp(`^\\s*${LABELS}\\][ \\t]?`, 'g');        // the second half, at the start of the next
const LEAD_IN = /(?<=^|[\s(])(?:at|on|from|via|see|visit|to)\s+$/i;

export interface Speakable {
  /** What LocAI Voice says. Equal to the written text when nothing needed cleaning. */
  text: string;
  /** The written text. */
  original: string;
  /** map[i]: the written index of spoken character i; map[text.length] = original.length. */
  map: number[];
  changed: boolean;
}

type Range = [number, number];
/** Trailing punctuation that ends a sentence, not an address (and a closing bracket the address did not open). */
function trimAddress(s: string): number {
  let end = s.length;
  for (;;) {
    const c = s[end - 1];
    if (c && '.,;:!?\'"'.includes(c)) { end--; continue; }
    if (c === ')' && (s.slice(0, end).match(/\(/g)?.length ?? 0) < (s.slice(0, end).match(/\)/g)?.length ?? 0)) { end--; continue; }
    if (c === ']' && !s.slice(0, end - 1).includes('[')) { end--; continue; }
    break;
  }
  return end;
}
function merge(ranges: Range[]): Range[] {
  const sorted = ranges.filter(([s, e]) => e > s).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const out: Range[] = [];
  for (const r of sorted) { const last = out[out.length - 1]; if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else out.push([r[0], r[1]]); }
  return out;
}
function cut(text: string, ranges: Range[]): { text: string; map: number[] } {
  const merged = merge(ranges);
  let out = ''; const map: number[] = []; let i = 0;
  for (const [s, e] of merged) { for (; i < s; i++) { out += text[i]; map.push(i); } i = Math.max(i, e); }
  for (; i < text.length; i++) { out += text[i]; map.push(i); }
  map.push(text.length);
  return { text: out, map };
}
function addressRanges(text: string): Range[] {
  const ranges: Range[] = [], taken: Range[] = [];
  const free = (s: number, e: number) => !taken.some(([a, b]) => s < b && e > a);
  // markdown links: keep the words, drop the brackets and the address
  for (const m of text.matchAll(MD_LINK)) {
    const s = m.index!, e = s + m[0].length, words = m[1];
    ranges.push([s, s + 1], [s + 1 + words.length, e]); taken.push([s, e]);
    if (text[s - 1] === '!') ranges.push([s - 1, s]);   // an image: ![the words](address)
  }
  const address = (s: number, e: number) => {
    // a lead-in that only pointed at the address goes with it ("available at example.com." → "available.")
    const lead = LEAD_IN.exec(text.slice(Math.max(0, s - 12), s));
    let start = lead ? s - lead[0].length : s;
    if (!lead) { if (start > 0 && /[ \t]/.test(text[start - 1])) start--; else if (/[ \t]/.test(text[e] ?? '')) e++; }
    // wrapped in brackets with nothing else inside: "(example.com)" goes entirely
    const before = text.slice(0, start).match(/\s*\(\s*$/), after = text.slice(e).match(/^\s*\)/);
    if (before && after) { start -= before[0].length; e += after[0].length; }
    ranges.push([start, e]); taken.push([s, e]);
  };
  for (const m of text.matchAll(AUTO)) { const s = m.index!, e = s + m[0].length; if (free(s, e)) address(s, e); }
  for (const re of [URL, WWW]) for (const m of text.matchAll(re)) { const s = m.index!, e = s + trimAddress(m[0]); if (free(s, e)) address(s, e); }
  for (const m of text.matchAll(BARE)) {
    const s = m.index!, raw = m[0], e = s + trimAddress(raw);
    if (!free(s, e)) continue;
    if (/[A-Z]/.test(m[1])) continue;   // "ASP.NET", "done.It": a name or a missing space, not an address
    address(s, e);
  }
  for (const re of [MARKER, MARKER_HEAD, MARKER_TAIL]) for (const m of text.matchAll(re)) { const s = m.index!, e = s + m[0].length; if (e > s && free(s, e)) { ranges.push([s, e]); taken.push([s, e]); } }
  return ranges;
}
const EMPHASIS = /[*_]+/g;
const HEADING = /^[ \t]*#{1,6}[ \t]+/gm;
const LIST_MARK = /^[ \t]*(?:\d{1,2}[.)]|[-*+•])[ \t]+(?=\S)/gm;
// v6.8.8 Gate A (item 8): code, quote and rule marks.
const FENCE_LINE = /^[ \t]*(?:```|~~~)[^\n]*(?:\n|$)/gm;
const RULE_LINE = /^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*(?:\n|$)/gm;
const QUOTE_MARK = /^[ \t]*(?:>[ \t]?)+/gm;
const BACKTICKS = /`+/g;
const wordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);
const blank = (c: string | undefined) => c === undefined || /\s/.test(c);
/** v6.8.8 U3 (item 6): emphasis marks, heading marks and list marks, as ranges of the written text. */
/** V3: the double quote marks left out of what is spoken: straight, curly open and close, and low (U+0022, U+201C, U+201D, U+201E). */
const DOUBLE_QUOTES = /[\u0022\u201C\u201D\u201E]/g;
function markRanges(text: string): Range[] {
  const r: Range[] = [];
  for (const m of text.matchAll(HEADING)) r.push([m.index!, m.index! + m[0].length]);
  for (const m of text.matchAll(LIST_MARK)) r.push([m.index!, m.index! + m[0].length]);
  for (const re of [FENCE_LINE, RULE_LINE, QUOTE_MARK, BACKTICKS]) for (const m of text.matchAll(re)) r.push([m.index!, m.index! + m[0].length]);
  // v6.8.8.9 s1 Gate V (V3): double quote marks (straight and curly) are not said: a voice read "Paul" with them around it
  // (12-12). Apostrophes and single quotes stay (it's, Ty’s). Each is cut as one character, so the map stays monotonic.
  for (const m of text.matchAll(DOUBLE_QUOTES)) r.push([m.index!, m.index! + 1]);
  for (const m of text.matchAll(EMPHASIS)) {
    const s = m.index!, e = s + m[0].length, before = text[s - 1], after = text[e];
    if (wordChar(before) && wordChar(after)) continue;   // 2*3, snake_case
    if (blank(before) && blank(after)) continue;         // 3 * 4, a line of its own
    r.push([s, e]);
  }
  return r;
}
/** Tidy what the cuts left: doubled spaces, a space before punctuation, empty brackets, ", ." */
function tidyRanges(text: string): Range[] {
  const r: Range[] = [];
  for (const m of text.matchAll(/\(\s*\)|\[\s*\]/g)) { let s = m.index!; if (s > 0 && text[s - 1] === ' ') s--; r.push([s, m.index! + m[0].length]); }
  for (const m of text.matchAll(/[ \t]+(?=[.,;:!?])/g)) r.push([m.index!, m.index! + m[0].length]);
  for (const m of text.matchAll(/(?<=[ \t])[ \t]+/g)) r.push([m.index!, m.index! + m[0].length]);
  for (const m of text.matchAll(/[,;:](?=[ \t]*[.!?])/g)) r.push([m.index!, m.index! + 1]);
  for (const m of text.matchAll(/^[ \t]+/gm)) r.push([m.index!, m.index! + m[0].length]);
  return r;
}

/* v6.8.8 Gate A (item 8): list items and table rows said as sentences. Works on the cleaned text and its map; each edit
   replaces [s, e) of the cleaned text with `put`, whose characters map to the written character before the edit (or the
   first one), so the map never goes backwards and "what you heard" stays a prefix of the reply as written. */
interface Edit { s: number; e: number; put: string }
function applyEdits(text: string, map: number[], edits: Edit[]): { text: string; map: number[] } {
  if (!edits.length) return { text, map };
  edits.sort((a, b) => a.s - b.s);
  let out = '', i = 0; const m2: number[] = [];
  for (const ed of edits) {
    if (ed.s < i) continue;
    for (; i < ed.s; i++) { out += text[i]; m2.push(map[i]); }
    const anchor = ed.s > 0 ? map[ed.s - 1] : map[0];
    for (const c of ed.put) { out += c; m2.push(anchor); }
    i = ed.e;
  }
  for (; i < text.length; i++) { out += text[i]; m2.push(map[i]); }
  m2.push(map[text.length]);
  return { text: out, map: m2 };
}
const TABLE_ROW = /^[ \t]*\|(.*)\|[ \t]*$/gm;
const ENDS_SENTENCE = /[.!?:;,…]["'”’)\]]*$/;
function sentenceEdits(text: string, map: number[], items: ReadonlyArray<readonly [number, number]>): Edit[] {
  const edits: Edit[] = [];
  for (const m of text.matchAll(TABLE_ROW)) {
    const ls = m.index!, le = ls + m[0].length;
    const cells: Array<[number, number]> = [];
    let cs = text.indexOf('|', ls) + 1;
    for (let k = cs; k <= le; k++) {
      if (k < le && text[k] !== '|') continue;
      let a = cs, b = k; while (a < b && /\s/.test(text[a])) a++; while (b > a && /\s/.test(text[b - 1])) b--;
      if (b > a) cells.push([a, b]);
      cs = k + 1;
    }
    if (!cells.length || cells.every(([a, b]) => /^:?-+:?$/.test(text.slice(a, b)))) {   // the separator row, or nothing to say
      edits.push({ s: ls, e: text[le] === '\n' ? le + 1 : le, put: '' }); continue;
    }
    edits.push({ s: ls, e: cells[0][0], put: '' });
    for (let k = 1; k < cells.length; k++) edits.push({ s: cells[k - 1][1], e: cells[k][0], put: ', ' });
    const [, end] = cells[cells.length - 1];
    edits.push({ s: end, e: le, put: ENDS_SENTENCE.test(text.slice(0, end)) ? '' : '.' });
  }
  // A list item that ends without a stop gets one: the last character said on a line that was written as a list item.
  if (!items.length) return edits;
  const taken = (k: number) => edits.some(ed => k >= ed.s && k < ed.e);
  for (let k = 0; k < text.length; k++) {
    if (/\s/.test(text[k]) || !/^[ \t]*(?:\n|$)/.test(text.slice(k + 1, k + 200)) || taken(k)) continue;
    if (!items.some(([a, b]) => map[k] >= a && map[k] < b)) continue;
    if (!ENDS_SENTENCE.test(text.slice(0, k + 1))) edits.push({ s: k + 1, e: k + 1, put: '.' });
  }
  return edits;
}
/** The written lines that are list items: [start, end) of each, without its new line. */
function itemLines(original: string): Array<[number, number]> {
  return [...original.matchAll(LIST_MARK)].map(m => { const nl = original.indexOf('\n', m.index!); return [m.index!, nl < 0 ? original.length : nl]; });
}

/* v6.8.8 Gate T corrective (item 2): she said her name letter by letter ("T-I-A", Ty's check on 245a4f8c). Cause: the
   persona record's spoken form was read by the voice audition only; every other spoken line handed the voice her name
   as written, in capitals. Here, on the one path all speech takes, her written name becomes the record's spoken form
   (a whole word only; "TIA's" becomes "Tia's"). The text keeps her name as written, and the map stays exact. */
const NAME = new RegExp(`(?<![\\p{L}\\p{N}_])${PERSONA_RECORD.writtenName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])`, 'gu');
function sayName(text: string, map: number[]): { text: string; map: number[] } {
  const said = PERSONA_RECORD.spokenName;
  let out = '', i = 0; const m2: number[] = [];
  for (const m of text.matchAll(NAME)) {
    const s = m.index!, e = s + m[0].length;
    for (; i < s; i++) { out += text[i]; m2.push(map[i]); }
    for (let j = 0; j < said.length; j++) { out += said[j]; m2.push(map[Math.min(s + j, e - 1)]); }
    i = e;
  }
  if (!m2.length && !out) return { text, map };
  for (; i < text.length; i++) { out += text[i]; m2.push(map[i]); }
  m2.push(map[text.length]);
  return { text: out, map: m2 };
}

/* v6.8.8 close (F14): her replies never start with her own name as a speaker label. In run c Apple's reply to an echoed
   turn began "TIA:" (the cause, the script-style history Apple was given, is fixed at appleBrain.ts appleCatchUpDetail).
   This is the guard: a label at the very start of a reply that is her own name (the persona record's written or spoken
   form, any case, bold or not) followed by a colon. Nothing else: no word list, and her name anywhere else is untouched.
   appleBrain.ts takes it off Apple's reply before it is shown; speech (below) never says it, from any brain. */
const OWN_NAMES = [...new Set([PERSONA_RECORD.writtenName, PERSONA_RECORD.spokenName].map(n => n.toLowerCase()))];
const OWN_LABEL = new RegExp(`^[ \\t]*(?:\\*\\*)?(?:${OWN_NAMES.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?:\\*\\*)?[ \\t]*:[ \\t]*`, 'i');
/** The length of her own speaker label at the start of `text` (to take off), 0 when it does not start with one, or null
 *  while the start could still become one (a reply streamed a few characters at a time: "T", "TI", "TIA", "TIA "). */
export function ownSpeakerLabel(text: string): number | null {
  const m = OWN_LABEL.exec(text);
  if (m) return m[0].length;
  const head = text.replace(/^[ \t]*(?:\*\*?)?/, '').toLowerCase();
  for (const n of OWN_NAMES) {
    if (n.startsWith(head)) return null;
    if (head.startsWith(n) && /^(?:\*\*?)?[ \t]*$/.test(head.slice(n.length))) return null;
  }
  return 0;
}
/** `text` without her own speaker label at its start (a finished reply). */
export const withoutOwnSpeakerLabel = (text: string): string => { const n = ownSpeakerLabel(text); return n ? text.slice(n) : text; };

/** The words to say for `text`, and how they map back to it. */
export function speakable(text: string): Speakable {
  const original = String(text ?? '');
  const label = ownSpeakerLabel(original);
  const first = [...(label ? [[0, label] as Range] : []), ...addressRanges(original), ...markRanges(original)];
  let cleaned = { text: original, map: [...Array(original.length + 1).keys()] };
  if (first.length) {
    const a = cut(original, first);
    const b = cut(a.text, tidyRanges(a.text));
    cleaned = { text: b.text, map: b.map.map(i => a.map[i]) };
  }
  cleaned = applyEdits(cleaned.text, cleaned.map, sentenceEdits(cleaned.text, cleaned.map, itemLines(original)));
  const said = sayName(cleaned.text, cleaned.map);
  return { text: said.text, original, map: said.map, changed: said.text !== original };
}
/** Speech text only (for callers that keep no heard ranges). */
export const speechText = (text: string) => speakable(text).text;

/**
 * What was heard, in the written text's terms. `heardSpoken` is what LocAI Voice reported hearing of `s.text` (a prefix).
 * Nothing cleaned: returned unchanged. All of it heard: the whole written text. Part of it: the written text up to the
 * last heard character (an address after that point was never reached).
 */
export function heardAsWritten(s: Speakable, heardSpoken: string): string {
  if (!s.changed) return heardSpoken;
  const h = String(heardSpoken ?? '');
  if (!h) return '';
  if (h === s.text || h.trim() === s.text.trim()) return s.original;
  let n = s.text.startsWith(h) ? h.length : s.text.startsWith(h.trimEnd()) ? h.trimEnd().length : Math.min(h.length, s.text.length);
  if (n >= s.text.length) return s.original;
  while (n > 0 && /\s/.test(s.text[n - 1])) n--;
  return n === 0 ? '' : s.original.slice(0, s.map[n - 1] + 1);
}
