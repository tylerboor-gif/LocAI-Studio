// ── controls/speed.ts (v6.8.7.5 Gate 8) — what the Hub's routing decision costs a turn, measured ──
//
// With the Hub registered, a turn Ty makes at the Mac that LocAI's own rules have not recognized takes the routing
// decision before anyone answers (brains/hybridBrain.ts). This file keeps the numbers that say what that costs, from the
// turn records LocAI already makes: the time from the end of Ty's speech to TAI's first sound, kept apart for turns taken
// with the Hub's switch on and with it off, and the time each of those turns waited for the decision. Turns that took no
// decision are counted too. Milliseconds and counts only, on this Mac; probe stage `hub-tai` reports them, never judges.
import { taiPrefGet, taiPrefSet } from '../prefsStore';
import { onTurnRecorded } from '../telemetry/turnRecorder';
import type { TaiTurnRecord } from '../telemetry/types';

/* v6.8.8 Gate 0 (issue 66) — v1 counted every spoken turn, and a host line (TAI's own job update) is recorded with the
   end of Ty's LAST sentence as its speech end, so each update became another "reply" to that one sentence (82,211 ms
   reported where the reply took about 7,400). Now only the first sound after each end of Ty's speech counts. The key
   moved to v2 so the wrong samples already stored on the Mac are not reported again. */
const KEY = 'locai:tai:hub-speed:v2', KEEP = 20;
export interface HubSpeedSide { sound: number[]; decision: number[]; skipped: number }
export interface HubSpeed { on: HubSpeedSide; off: HubSpeedSide; /** the end of Ty's speech the last counted turn answered */ lastEnd?: number }
const blank = (): HubSpeed => ({ on: { sound: [], decision: [], skipped: 0 }, off: { sound: [], decision: [], skipped: 0 } });
const nums = (v: unknown) => (Array.isArray(v) ? v.filter((n): n is number => Number.isFinite(n) && n >= 0).slice(-KEEP) : []);
let speed: HubSpeed | null = null;
function load(): HubSpeed {
  if (speed) return speed;
  try { const v = JSON.parse(taiPrefGet(KEY) ?? 'null') as Partial<HubSpeed> | null; const side = (s?: Partial<HubSpeedSide>): HubSpeedSide => ({ sound: nums(s?.sound), decision: nums(s?.decision), skipped: Math.max(0, Math.round(Number(s?.skipped) || 0)) }); speed = { on: side(v?.on), off: side(v?.off), ...(Number.isFinite(v?.lastEnd) ? { lastEnd: Number(v!.lastEnd) } : {}) }; }
  catch { speed = blank(); }
  return speed!;
}
export const hubSpeed = (): HubSpeed => load();
export function resetHubSpeedForTests(): void { speed = blank(); try { taiPrefSet(KEY, null); } catch { /* none */ } }

/** One finished turn. Counted only when it was spoken and heard (it has an end of speech and a first sound) on the brain
 *  that takes the decision, and only once per end of Ty's speech: the first sound after he stopped speaking is the reply;
 *  anything TAI says later against the same end (a Hub job update, another host line) is not. `hubOn`: the Hub's switch
 *  as the turn finished. */
export function noteTurnSpeed(r: Pick<TaiTurnRecord, 'mode' | 'stages' | 'waits'>, hubOn: boolean): boolean {
  const end = r.stages?.speechEnd, sound = r.stages?.firstAudioOut;
  if (r.mode !== 'qwen-apple' || end == null || sound == null || sound <= end) return false;
  const s = load(), side = hubOn ? s.on : s.off;
  if (s.lastEnd === end) return false;
  s.lastEnd = end;
  const waited = (r.waits ?? []).filter(w => w.name === 'routing-decision' || w.name === 'desk-decision');
  side.sound = [...side.sound, Math.round(sound - end)].slice(-KEEP);
  if (waited.length) side.decision = [...side.decision, waited.reduce((n, w) => n + w.ms, 0)].slice(-KEEP); else side.skipped++;
  try { taiPrefSet(KEY, JSON.stringify(s)); } catch { /* kept for this session */ }
  return true;
}
/** Start measuring. Returns the stop function. */
export function startHubSpeed(hubOn: () => boolean, changed?: () => void): () => void {
  return onTurnRecorded(r => { if (noteTurnSpeed(r, hubOn())) changed?.(); });
}

export const median = (a: readonly number[]): number => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2); };
/** The probe row's numbers: for each side, how many turns were heard, the median and the last speech-end-to-first-sound,
 *  how many waited for the decision and that wait's median, and how many took no decision. */
export function hubSpeedRow(s: HubSpeed = load()) {
  return {
    soundOnTurns: s.on.sound.length, soundOnMedianMs: median(s.on.sound), soundOnLastMs: s.on.sound.at(-1) ?? 0, decidedOnTurns: s.on.decision.length, decisionOnMedianMs: median(s.on.decision), undecidedOnTurns: s.on.skipped,
    soundOffTurns: s.off.sound.length, soundOffMedianMs: median(s.off.sound), soundOffLastMs: s.off.sound.at(-1) ?? 0, decidedOffTurns: s.off.decision.length, decisionOffMedianMs: median(s.off.decision), undecidedOffTurns: s.off.skipped,
  };
}
