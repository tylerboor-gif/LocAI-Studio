/** Sentence-sized queue for already-safe generated text. Does not infer playback. */
export class SpeechSegments {
  private pending = '';
  constructor(private readonly maxChars = 1800) {}
  push(delta: string): string[] {
    this.pending += delta;
    const result: string[] = [];
    for (;;) {
      const end = /[.!?]\s|\n/.exec(this.pending);
      // Bound one native utterance below its 4,000-character limit.
      let size = end && end.index + end[0].length <= this.maxChars ? end.index + end[0].length : this.pending.length > this.maxChars ? this.pending.lastIndexOf(' ', this.maxChars) : 0;
      if (size <= 0 && this.pending.length > this.maxChars) size = this.maxChars;
      if (size <= 0) break;
      const piece = this.pending.slice(0, size); this.pending = this.pending.slice(size);
      if (piece.trim()) result.push(piece);
    }
    return result;
  }
  finish(): string[] { const s = this.pending; this.pending = ''; return s.trim() ? [s] : []; }
}
