// ── pocket/earsWorklet.ts (v6.8.8.14 session 1, Gate B) — his voice as her ears take it: 16 kHz, one channel, 16 bits ──
//
// Runs on the phone's own audio thread, so a busy screen never leaves a gap. It gives a piece every tenth of a second, as the Mac's microphone
// does (Voice/VoiceModule.swift reads the phone's sound in the same steps), with how loud it was. It keeps nothing.
import { PcmResampler } from '../utils/tai/pcmResampler';

export const PIECE = 1600;   // a tenth of a second at 16 kHz
declare const sampleRate: number;
declare const registerProcessor: (name: string, c: unknown) => void;
declare class AudioWorkletProcessor { readonly port: MessagePort }

/** Turns blocks of a microphone's floats into pieces. A running mean over the samples that become one takes off what 16 kHz cannot hold. */
export class Pieces {
  private readonly to16: PcmResampler; private readonly span: number; private readonly last: number[] = []; private sum = 0;
  private piece = new Int16Array(PIECE); private at = 0; private power = 0;
  constructor(rate: number, private readonly give: (pcm: Int16Array, level: number) => void) { this.to16 = new PcmResampler(rate, 16_000); this.span = Math.max(1, Math.round(rate / 16_000)); }
  push(block: Float32Array): void {
    const s = new Int16Array(block.length);
    for (let i = 0; i < block.length; i++) { const v = block[i]!; this.last.push(v); this.sum += v; if (this.last.length > this.span) this.sum -= this.last.shift()!; s[i] = Math.max(-32768, Math.min(32767, Math.round(this.sum / this.last.length * 32767))); }
    for (const v of this.to16.push(s)) { this.piece[this.at++] = v; this.power += v * v; if (this.at === PIECE) this.flush(); }
  }
  private flush(): void { const p = this.piece, level = Math.sqrt(this.power / PIECE) / 32768; this.piece = new Int16Array(PIECE); this.at = 0; this.power = 0; this.give(p, level); }
}

if (typeof registerProcessor === 'function') registerProcessor('tia-ears', class extends AudioWorkletProcessor {
  private readonly pieces = new Pieces(sampleRate, (pcm, level) => this.port.postMessage({ pcm, level }, [pcm.buffer]));
  process(inputs: Float32Array[][]): boolean { const c = inputs[0]?.[0]; if (c?.length) this.pieces.push(c); return true; }
});
