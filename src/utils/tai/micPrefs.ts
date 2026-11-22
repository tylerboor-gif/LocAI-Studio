/** v6.8.6 Gate E — TAI's microphone choice and the echo-cancellation test, kept locally. Applies at the next microphone
 *  start (LocAI Voice sets the device on its own engine; the macOS system input setting is never changed). Also keeps
 *  what the last capture actually used and the fallback log. Storage failures degrade to "System default, echo
 *  cancellation off", never throw.
 *  v6.8.8 Gate A2 (A2-5): no stored lock. A mic + echo-cancellation combination is never remembered as blocked: LocAI
 *  Voice reported every mic chosen by name that was not the Mac's input as "overridden" (voice processing makes the engine
 *  report Apple's own device), so `blockedWithEcho` locked the switch for good (Ty's Yeti and webcam). Echo cancellation
 *  is asked for at every start while it is on; LocAI Voice says per capture whether it is on (`notEnabledReason`). */
import { taiPrefGet, taiPrefSet } from './prefsStore';
import { nativeInvoke } from './nativeClient';

export interface MicInput { uid: string; name: string; kind: 'iphone' | 'built-in' | 'usb' | 'bluetooth' | 'virtual' | 'aggregate' | 'other'; transport?: string; isDefault: boolean; channels: number }
/** v6.8.6 round 5: `route` is how LocAI Voice reached it (system-default · preferred-is-default · explicit); `streaming`
 *  turns true only when real audio reached the recognizer (micStreaming), never at engine start. */
export interface MicCapture { at: number; requested: string | null; uid: string | null; name: string | null; reason: string; route?: string; streaming?: boolean; voiceProcessing: { requested: boolean; enabled: boolean;
  /** Why it was asked for and is not on for this capture, as a code (e.g. `chosen-mic-not-mac-input`). Never stored as a lock. */
  notEnabledReason?: string; reason?: string; error?: string;
  /** @deprecated Retired in A2-5: LocAI Voice no longer reports it and nothing here reads it. Kept only while
   *  appleSpeechAdapter's micStarted parser still names it; delete with that line. */
  overridesDevice?: boolean } }
export interface MicPrefs {
  /** null = System default. */
  inputUID: string | null; inputName: string | null; echoCancellation: boolean;
  lastCapture: MicCapture | null;
  fallbacks: Array<{ at: number; from: string; reason: string }>;
  /** The last inputs LocAI Voice listed (names only; used for "use my iPhone mic"). */
  known: MicInput[];
}
const KEY = 'locai:tai:mic:v1';
const DEFAULTS: MicPrefs = { inputUID: null, inputName: null, echoCancellation: false, lastCapture: null, fallbacks: [], known: [] };
const listeners = new Set<() => void>();
let revision = 0, memory: MicPrefs | null = null;

export function loadMicPrefs(): MicPrefs {
  if (memory) return memory;
  try {
    const v = JSON.parse(taiPrefGet(KEY) ?? 'null') as (Partial<MicPrefs> & { blockedWithEcho?: unknown }) | null;
    // v6.8.8 A2-5: an older save's `blockedWithEcho` locks are dropped here (and never written again).
    const { blockedWithEcho: _retired, ...kept } = v && typeof v === 'object' ? v : {};
    memory = v && typeof v === 'object' ? { ...DEFAULTS, ...kept, inputUID: typeof v.inputUID === 'string' && v.inputUID.length <= 200 ? v.inputUID : null, echoCancellation: v.echoCancellation === true,
      fallbacks: Array.isArray(v.fallbacks) ? v.fallbacks.slice(-20) : [], known: Array.isArray(v.known) ? v.known.slice(0, 40) : [] } : { ...DEFAULTS };
    if (v && typeof v === 'object' && 'blockedWithEcho' in v) { try { taiPrefSet(KEY, JSON.stringify(memory)); } catch { /* private mode */ } }   // the stored lock is dropped from storage too
  } catch { memory = { ...DEFAULTS }; }
  return memory;
}
function save(next: MicPrefs) {
  memory = next; revision++;
  try { taiPrefSet(KEY, JSON.stringify(next)); } catch { /* private mode */ }
  for (const f of listeners) f();
}
export const subscribeMicPrefs = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const micPrefsRevision = () => revision;
export function resetMicPrefsForTests() { memory = null; revision++; try { taiPrefSet(KEY, null); } catch { /* none */ } }

export function chooseMic(uid: string | null, name: string | null = null) { save({ ...loadMicPrefs(), inputUID: uid, inputName: uid ? name : null }); }
export function setEchoCancellation(on: boolean) { save({ ...loadMicPrefs(), echoCancellation: on }); }
/** The chosen microphone is not the Mac's input: a mic chosen by name whose entry in the last listed inputs is not the
 *  system default. Echo cancellation listens through the Mac's input, so with this mic it stays off (LocAI never changes
 *  the Mac's input). Its name, for the picker's one line; null for System default, the default mic, or an unlisted one. */
export function micNotMacInput(p: Pick<MicPrefs, 'inputUID' | 'inputName' | 'known'> = loadMicPrefs()): string | null {
  if (!p.inputUID) return null;
  const known = p.known.find(i => i.uid === p.inputUID);
  return known && !known.isDefault ? known.name || p.inputName || 'this microphone' : null;
}

/** What LocAI Voice should start with now: the chosen input, and voice processing whenever echo cancellation is on. */
export function micStartFields(): { inputUID?: string; voiceProcessing?: true } {
  const p = loadMicPrefs();
  return { ...(p.inputUID ? { inputUID: p.inputUID } : {}), ...(p.echoCancellation ? { voiceProcessing: true as const } : {}) };
}
/** Record what LocAI Voice reported at micStarted. Nothing is remembered as a lock: the next start asks again. */
export function noteMicCapture(c: MicCapture) {
  save({ ...loadMicPrefs(), lastCapture: c });
}
/** The chosen microphone was not there (or went away): this capture used the system default, said once. v6.8.6 round 5:
 *  the owner's preference is KEPT, so TIA tries that microphone again at the next start (e.g. when the iPhone is back). */
export function noteMicFallback(from: string, reason: string, at = Date.now()) {
  const p = loadMicPrefs();
  save({ ...p, fallbacks: [...p.fallbacks, { at, from, reason }].slice(-20) });
}
/** Real audio from the capture reached the recognizer (LocAI Voice micStreaming). */
export function noteMicStreaming() {
  const p = loadMicPrefs();
  if (p.lastCapture && !p.lastCapture.streaming) save({ ...p, lastCapture: { ...p.lastCapture, streaming: true } });
}

/** The inputs LocAI Voice can capture from (reads only; never opens the microphone). */
export async function listMicInputs(): Promise<{ inputs: MicInput[]; systemDefault: string | null }> {
  const { result } = await nativeInvoke<{ inputs: MicInput[]; systemDefault: string | null }>('voice', 'voice', 'inputs', {}, { deadlineMs: 8000 });
  const inputs = (result.inputs ?? []).filter(i => typeof i.uid === 'string' && i.channels > 0).slice(0, 40);
  save({ ...loadMicPrefs(), known: inputs });
  return { inputs, systemDefault: result.systemDefault ?? null };
}
