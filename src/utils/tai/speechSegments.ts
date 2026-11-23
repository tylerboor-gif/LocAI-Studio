/** Sentence-sized queue for already-safe generated text. Does not infer playback.
 *
 *  v6.8.7.4 (C2, the close): the reply's FIRST piece may end at the first natural break, not only at a sentence end. Ty's
 *  onit-b receipts showed Qwen's first sentence doubled (median 91 → 182 characters) and the voice waiting for all of it
 *  (LARGEST_FIRST_SENTENCE_BEING_WRITTEN). A natural break is a comma, semicolon or colon followed by a space, or a dash
 *  between spaces, once the piece has at least `firstBreakMinChars` characters (so "Well," alone is never a piece). Only the
 *  first piece: every later piece still ends at a sentence, so the voice speaks whole sentences once it has started. */
export type FirstCut = 'sentence' | 'break' | 'size' | 'end';
export const FIRST_BREAK = /[,;:](?=\s)|\s[–—-](?=\s)/g;
/* v6.8.8 Gate A (item 8): a numbered list's numeral is not a sentence. Cause: "1. The minor third…" ended a "sentence" at
   "1. ", so the piece "1. " went to the voice on its own; speakable.ts removes a list mark only when the item's words
   follow it in the same piece, so the numeral was said ("one"). A full stop after a number of one or two digits that is all
   of its line so far is not an end. Nor is one inside a markdown table row (a line that starts with "|"): the row ends at
   its new line, so it reaches speakable.ts whole and is said as one sentence. */
const SENTENCE_END = /[.!?]\s|\n/g;
const LIST_NUMERAL = /^[ \t]*\d{1,2}[.)]$/;
/** Where the first sentence of `text` ends (the index just after it), or 0. */
export function sentenceEndIn(text: string): number {
  SENTENCE_END.lastIndex = 0;
  for (let m = SENTENCE_END.exec(text); m; m = SENTENCE_END.exec(text)) {
    const line = text.slice(text.lastIndexOf('\n', m.index) + 1, m.index + 1);
    if (m[0] !== '\n' && (LIST_NUMERAL.test(line) || /^[ \t]*\|/.test(line))) continue;
    return m.index + m[0].length;
  }
  return 0;
}
export class SpeechSegments {
  private pending = '';
  private emitted = 0;
  /** How the first piece was cut (null until there is one). */
  firstCut: FirstCut | null = null;
  constructor(private readonly maxChars = 1800, private readonly opts: { firstBreakMinChars?: number } = {}) {}
  /** Where the first piece may end at a natural break: the index just after the break, or -1. */
  private firstBreakAt(): number {
    const min = this.opts.firstBreakMinChars;
    if (min == null || this.emitted > 0) return -1;
    FIRST_BREAK.lastIndex = 0;
    for (let m = FIRST_BREAK.exec(this.pending); m; m = FIRST_BREAK.exec(this.pending)) {
      const cut = m.index + m[0].length;
      if (/^[ \t]*\|/.test(this.pending.slice(this.pending.lastIndexOf('\n', m.index) + 1))) continue;   // Gate A: a table row stays whole
      if (cut >= min && cut <= this.maxChars) return cut;
    }
    return -1;
  }
  push(delta: string): string[] {
    this.pending += delta;
    const result: string[] = [];
    for (;;) {
      const end = sentenceEndIn(this.pending);
      const sentence = end && end <= this.maxChars ? end : 0;
      const brk = this.firstBreakAt();
      // Bound one native utterance below its 4,000-character limit.
      let size = sentence, how: FirstCut = 'sentence';
      if (brk > 0 && (!sentence || brk < sentence)) { size = brk; how = 'break'; }
      if (size <= 0 && this.pending.length > this.maxChars) { size = this.pending.lastIndexOf(' ', this.maxChars); how = 'size'; }
      if (size <= 0 && this.pending.length > this.maxChars) size = this.maxChars;
      if (size <= 0) break;
      const piece = this.pending.slice(0, size); this.pending = this.pending.slice(size);
      if (piece.trim()) { if (!this.emitted) this.firstCut = how; this.emitted++; result.push(piece); }
    }
    return result;
  }
  finish(): string[] {
    const s = this.pending; this.pending = '';
    if (!s.trim()) return [];
    if (!this.emitted) this.firstCut = 'end';
    this.emitted++;
    return [s];
  }
}
