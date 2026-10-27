/** v6.8.6 Gate E — TAI's microphone choice and the echo-cancellation test, kept locally. Applies at the next microphone
 *  start (LocAI Voice sets the device on its own engine; the macOS system input setting is never changed). Also keeps
 *  what the last capture actually used, combinations LocAI Voice reported it could not honour, and the fallback log.
 *  Storage failures degrade to "System default, echo cancellation off", never throw. */
import { nativeInvoke } from './nativeClient';

export interface MicInput { uid: string; name: string; kind: 'iphone' | 'built-in' | 'usb' | 'bluetooth' | 'virtual' | 'aggregate' | 'other'; transport?: string; isDefault: boolean; channels: number }
/** v6.8.6 round 5: `route` is how LocAI Voice reached it (system-default · preferred-is-default · explicit); `streaming`
 *  turns true only when real audio reached the recognizer (micStreaming), never at engine start. */
export interface MicCapture { at: number; requested: string | null; uid: string | null; name: string | null; reason: string; route?: string; streaming?: boolean; voiceProcessing: { requested: boolean; enabled: boolean; overridesDevice?: boolean; reason?: string; error?: string } }
export interface MicPrefs {
  /** null = System default. */
  inputUID: string | null; inputName: string | null; echoCancellation: boolean;
  /** Mic UID → why echo cancellation can't be combined with it on this Mac (reported by LocAI Voice). */
  blockedWithEcho: Record<string, string>;
  lastCapture: MicCapture | null;
  fallbacks: Array<{ at: number; from: string; reason: string }>;
  /** The last inputs LocAI Voice listed (names only; used for "use my iPhone mic"). */
  known: MicInput[];
}
const KEY = 'locai:tai:mic:v1';
const DEFAULTS: MicPrefs = { inputUID: null, inputName: null, echoCancellation: false, blockedWithEcho: {}, lastCapture: null, fallbacks: [], known: [] };
const listeners = new Set<() => void>();
let revision = 0, memory: MicPrefs | null = null;

export function loadMicPrefs(): MicPrefs {
  if (memory) return memory;
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null') as Partial<MicPrefs> | null;
    memory = v && typeof v === 'object' ? { ...DEFAULTS, ...v, inputUID: typeof v.inputUID === 'string' && v.inputUID.length <= 200 ? v.inputUID : null, echoCancellation: v.echoCancellation === true,
      fallbacks: Array.isArray(v.fallbacks) ? v.fallbacks.slice(-20) : [], known: Array.isArray(v.known) ? v.known.slice(0, 40) : [], blockedWithEcho: v.blockedWithEcho && typeof v.blockedWithEcho === 'object' ? v.blockedWithEcho : {} } : { ...DEFAULTS };
  } catch { memory = { ...DEFAULTS }; }
  return memory;
}
function save(next: MicPrefs) {
  memory = next; revision++;
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
  for (const f of listeners) f();
}
export const subscribeMicPrefs = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const micPrefsRevision = () => revision;
export function resetMicPrefsForTests() { memory = null; revision++; try { globalThis.localStorage?.removeItem(KEY); } catch { /* none */ } }

export function chooseMic(uid: string | null, name: string | null = null) { save({ ...loadMicPrefs(), inputUID: uid, inputName: uid ? name : null }); }
export function setEchoCancellation(on: boolean) { save({ ...loadMicPrefs(), echoCancellation: on }); }
/** Why this mic and echo cancellation can't be used together here, if LocAI Voice said so. */
export const echoBlockedFor = (uid: string | null) => (uid ? loadMicPrefs().blockedWithEcho[uid] ?? null : null);

/** What LocAI Voice should start with now: the chosen input, and voice processing unless that combination is blocked. */
export function micStartFields(): { inputUID?: string; voiceProcessing?: true } {
  const p = loadMicPrefs();
  return { ...(p.inputUID ? { inputUID: p.inputUID } : {}), ...(p.echoCancellation && !echoBlockedFor(p.inputUID) ? { voiceProcessing: true as const } : {}) };
}
/** Record what LocAI Voice reported at micStarted (and remember a combination it could not honour). */
export function noteMicCapture(c: MicCapture) {
  const p = loadMicPrefs();
  const blocked = c.voiceProcessing.overridesDevice && c.requested ? { ...p.blockedWithEcho, [c.requested]: c.voiceProcessing.reason ?? 'Echo cancellation replaced this microphone on this Mac.' } : p.blockedWithEcho;
  save({ ...p, lastCapture: c, blockedWithEcho: blocked });
}
/** The chosen microphone was not there (or went away): this capture used the system default, said once. v6.8.6 round 5:
 *  the owner's preference is KEPT, so TAI tries that microphone again at the next start (e.g. when the iPhone is back). */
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
