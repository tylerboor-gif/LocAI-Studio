/** Sentence-sized queue for already-safe generated text. Does not infer playback. */
export class SpeechSegments {
  private pending = '';
  push(delta: string): string[] {
    this.pending += delta;
    const result: string[] = [];
    for (;;) {
      const end = /[.!?]\s|\n/.exec(this.pending);
      // Bound one native utterance below its 4,000-character limit.
      let size = end ? end.index + end[0].length : this.pending.length > 1800 ? this.pending.lastIndexOf(' ', 1800) : 0;
      if (size <= 0 && this.pending.length > 1800) size = 1800;
      if (size <= 0) break;
      const piece = this.pending.slice(0, size); this.pending = this.pending.slice(size);
      if (piece.trim()) result.push(piece);
    }
    return result;
  }
  finish(): string[] { const s = this.pending; this.pending = ''; return s.trim() ? [s] : []; }
}
