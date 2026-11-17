/** Sentence-sized queue for already-safe generated text. Does not infer playback.
 *
 *  v6.8.7.4 (C2, the close): the reply's FIRST piece may end at the first natural break, not only at a sentence end. Ty's
 *  onit-b receipts showed Qwen's first sentence doubled (median 91 → 182 characters) and the voice waiting for all of it
 *  (LARGEST_FIRST_SENTENCE_BEING_WRITTEN). A natural break is a comma, semicolon or colon followed by a space, or a dash
 *  between spaces, once the piece has at least `firstBreakMinChars` characters (so "Well," alone is never a piece). Only the
 *  first piece: every later piece still ends at a sentence, so the voice speaks whole sentences once it has started. */
export type FirstCut = 'sentence' | 'break' | 'size' | 'end';
export const FIRST_BREAK = /[,;:](?=\s)|\s[–—-](?=\s)/g;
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
      if (cut >= min && cut <= this.maxChars) return cut;
    }
    return -1;
  }
  push(delta: string): string[] {
    this.pending += delta;
    const result: string[] = [];
    for (;;) {
      const end = /[.!?]\s|\n/.exec(this.pending);
      const sentence = end && end.index + end[0].length <= this.maxChars ? end.index + end[0].length : 0;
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
