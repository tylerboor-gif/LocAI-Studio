// ── senses/replicaCue.ts (v6.8.7.3 D7) — the quiet sound when a copy is lifted ──
// Two soft notes made in the browser (no file, nothing recorded). Off when the Desk Lab's "Sound on a lift" is off.
const KEY = 'locai.deskLab.liftSound';
export function liftCueOn(): boolean { try { return globalThis.localStorage?.getItem(KEY) !== 'off'; } catch { return true; } }
export function setLiftCue(on: boolean): void { try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, 'off'); } catch { /* a convenience */ } }
let ctx: AudioContext | null = null;
/** Plays only when the setting is on. Returns whether a sound was started. */
export function playLiftCue(): boolean {
  if (!liftCueOn()) return false;
  try {
    const AC = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
    if (!AC) return false;
    ctx ??= new AC();
    const t = ctx.currentTime;
    for (const [i, hz] of [660, 990].entries()) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = hz;
      gain.gain.setValueAtTime(0, t + i * 0.09); gain.gain.linearRampToValueAtTime(0.04, t + i * 0.09 + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.28);
      osc.connect(gain).connect(ctx.destination); osc.start(t + i * 0.09); osc.stop(t + i * 0.09 + 0.3);
    }
    return true;
  } catch { return false; }
}
