// ── heard.ts (v6.8.8.9 session 8, Gate A) — the local model hears him when the words look unsure ──
// [Ty, 12-18: Gemma's audio comes into v6.8.8.9; only when the words look unsure. The transcriber stays the ears that run the
// conversation; nothing of echo, barge-in or turn-ending changes.]
// A4: a turn's clip is sent only on a turn the local model with `audio: true` answers, with his switch on, never in a replay,
//     and only when the transcriber was unsure: its own least confidence for the turn's final words (LocAI Voice's
//     `wordsConfidence`, read only when build.mjs proved the SDK's spelling) under HEARD_UNSURE_BELOW. No list of words.
//     When the SDK gives no confidence, nothing is sent (why `no-confidence`): another sign is chosen only from his exports.
// A5: what she is told (HEARD_CLIP_LINE). A6: the clip sits in the turn's own message, after her stable start.
// A7: the switch, off by default, per local model.
import { seatedLocalModel, type LocalModelProfile } from './localModels';
import { taiPrefGet, taiPrefSet } from './prefsStore';

/** A4: under this least confidence the words look unsure. Provisional until his `hear-me` numbers set it (GATE_S8.md). */
export const HEARD_UNSURE_BELOW = 0.5;
/** A5: what she is told on a turn that carries his recording (a slot of the turn's note; never his words). */
export const HEARD_CLIP_LINE = 'The recording of him saying this is attached. His words above are how the transcriber heard them: where the recording and the words differ, trust the recording. Do not remark on how he sounds unless he asks.';

/* A7: his switch, per local model, off by default. */
const keyOf = (k: string) => `locai:tai:local-listens:${k}:v1`;
// v6.8.8.13 s3 (Gate A1): through prefsStore.ts, so TIA Home reads the choice he made in a window (localStorage was the browser's alone).
const listeners = new Set<(on: boolean) => void>();
export const listensLabel = (p: Pick<LocalModelProfile, 'label'> = seatedLocalModel()) => `${p.label} listens when the words look unsure`;
export const listensLine = 'When the transcriber is unsure of your words, she is given the recording of that turn as well. It stays on this Mac and is dropped when her reply ends.';
export function localListensOn(key: string = seatedLocalModel().key): boolean { try { return taiPrefGet(keyOf(key)) === 'on'; } catch { return false; } }
export function setLocalListens(on: boolean, key: string = seatedLocalModel().key): void {
  try { taiPrefSet(keyOf(key), on ? 'on' : null); } catch { /* refused: stays off */ }
  for (const l of [...listeners]) { try { l(on); } catch { /* a reader never breaks it */ } }
  void pushListens(on);
}
export const onLocalListens = (l: (on: boolean) => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** Whether the seated profile can hear a clip (scripts/local-models.json `audio`). */
export const seatHears = (p: LocalModelProfile = seatedLocalModel()): boolean => (p as { audio?: boolean }).audio === true;

/* The launcher keeps the 30 s ring only while the switch is on (LocAI Voice `turnClips`), and drops a turn's clip at its reply's end. */
type Post = (path: string, body: unknown) => Promise<unknown>;
let post: Post = (path, body) => fetch(`/launcher${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-LocAI-Client': 'locai-app' }, body: JSON.stringify(body) });
export const setHeardPostForTests = (p: Post | null) => { post = p ?? ((path, body) => fetch(`/launcher${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-LocAI-Client': 'locai-app' }, body: JSON.stringify(body) })); };
export const pushListens = (on: boolean = localListensOn() && seatHears()) => post('/tai/speech/turn-clips', { enabled: on }).catch(() => undefined);
export const dropClip = () => post('/tai/speech/turn-clips', { drop: true }).catch(() => undefined);

/* A4: the transcriber's least confidence for each of his turns, and the length of the clip to ask for. */
const confidence = new Map<string, number>(), spans = new Map<string, number>();
let open: number | null = null;
/** LocAI Voice said how sure it was of a final result's words (the turn they belong to is the next one closed). */
export function noteWordsConfidence(c: number): void { if (Number.isFinite(c)) open = open == null ? c : Math.min(open, c); }
/* v6.8.8.9 s10 (Z7). Cause (GATE_S9 Lane H, read in code): the page asked for his words' span (last word's end less first
   word's start); LocAI Voice keeps the clip at the turn's close and hands over that length plus half a second counted back
   from its END (VoiceModule.swift `turnClip`), so the silence that closes his turn pushed the cut past his first word.
   The length asked is now from his first word's start to the turn's close, both on LocAI Voice's audio clock, so Voice's
   half second lies before his first word. The close is the final's own stamp: BargeIn.swift closeTurn emits the final and
   keeps the clip (`onClose`) in one call, and the page puts that stamp on the audio clock as it puts her playback there
   (appleSpeechAdapter.ts THE CLOCK: `micAudioMs` when Voice sends one, else Voice's event clock from micStarted, within
   VOICE_CLOCK_ERROR_MS; a pause of the audio clock reads the close later, so the clip only starts earlier). No Swift changed. */
/** Z7: the clip's length to ask for, from the final's word range `audioMs` [first word's start, last word's end] and the
 *  turn's close `closeMs`, both on LocAI Voice's audio clock. No word range: null (no length is sent, as before). No close
 *  on that clock, or one before his first word (the clock restarted): his words' span, as before. Pure. */
export function clipSpanMs(audioMs: readonly number[] | null | undefined, closeMs: number | null | undefined): number | null {
  if (!audioMs || audioMs.length !== 2 || !audioMs.every(Number.isFinite)) return null;
  const [first, last] = audioMs as [number, number];
  if (typeof closeMs === 'number' && Number.isFinite(closeMs) && closeMs >= first) return Math.max(last, closeMs) - first;
  return last - first;
}
/** His turn closed: its words' least confidence (if any was said) and the clip's length to ask for (clipSpanMs). */
export function noteTurnHeard(turnId: string, clipMs: number | null): void {
  if (open != null) confidence.set(turnId, open); open = null;
  if (clipMs != null && Number.isFinite(clipMs)) spans.set(turnId, Math.max(0, Math.round(clipMs)));
  while (confidence.size > 50) confidence.delete(confidence.keys().next().value!);
  while (spans.size > 50) spans.delete(spans.keys().next().value!);
}
export function resetHeardForTests(): void { confidence.clear(); spans.clear(); open = null; }

export type HeardWhy = 'unsure' | 'sure' | 'no-confidence' | 'switch-off' | 'no-audio' | 'not-local' | 'replay' | 'typed';
/** A4: whether this turn's clip is sent, and why. Pure over its inputs and the turn's notes. */
export function heardDecision(o: { turnId: string | undefined; local: boolean; hears: boolean; on: boolean; replay: boolean; spoken: boolean }): { sent: boolean; why: HeardWhy; ms?: number; confidence?: number } {
  if (!o.local) return { sent: false, why: 'not-local' };
  if (!o.hears) return { sent: false, why: 'no-audio' };
  if (!o.on) return { sent: false, why: 'switch-off' };
  if (o.replay) return { sent: false, why: 'replay' };
  if (!o.spoken || !o.turnId) return { sent: false, why: 'typed' };
  const c = confidence.get(o.turnId);
  if (c == null) return { sent: false, why: 'no-confidence' };
  return c < HEARD_UNSURE_BELOW ? { sent: true, why: 'unsure', confidence: c, ...(spans.has(o.turnId) ? { ms: spans.get(o.turnId)! } : {}) } : { sent: false, why: 'sure', confidence: c };
}
