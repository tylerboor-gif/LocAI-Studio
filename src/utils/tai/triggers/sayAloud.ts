// ── triggers/sayAloud.ts (v6.8.7.3 D4) — an automation's "Say": TAI speaks the owner's words aloud ─────────────────────
// No conversation needed. The LocAI window (the always-mounted app shell runs the trigger runner) asks LocAI Voice, through
// the launcher, to speak the words in TAI's current voice, then follows that one sentence to its end:
//   · LocAI Voice is started if it is not running (starting it never opens the microphone);
//   · the words are cleaned for speech first (speakable.ts: never a web address);
//   · a conversation already listening to LocAI Voice keeps its stream: this reads the sentence's events through it
//     (speechTap.ts). With none open, this borrows the stream for the one sentence and gives it up at once if a
//     conversation starts;
//   · Stop (the banner's Stop button, Ctrl+Alt+., or any of TAI's Stop controls) cuts it: LocAI Voice is interrupted, the
//     launcher remembers the sentence as stopped (nothing of it plays later), and a Say that was already queued when Stop
//     was pressed is not spoken afterwards (house rule 3).
// The outcome is what LocAI Voice reported, never assumed (house rule 4): spoken, stopped, held (TAI's voice was not ready),
// unavailable (LocAI Voice could not start or refused), or unconfirmed (no end was reported in time).
import { launcherSpeechBridge, speechVoiceFields, type SpeechBridge, type HelperEvent } from '../appleSpeechAdapter';
import { isGeneratedVoice, isPocketVoice, loadTtsPrefs } from '../ttsPrefs';
import { speakable, heardAsWritten } from '../speakable';
import { onSpeechEvent, holdSpeechStream } from '../speechTap';

export type SayOutcome = 'spoken' | 'stopped' | 'held' | 'unavailable' | 'unconfirmed' | 'nothing-to-say';
export interface SayResult { outcome: SayOutcome; heard: string; detail?: string;
  /** v6.8.8 Gate T: set when an Apple voice spoke the sentence in place of the voice asked for; the reason LocAI Voice gave
   *  (a short code such as `not-ready` or `slow-first-audio`). Absent when the voice asked for spoke. */
  fallback?: string;
  /** v6.8.8 Gate T (`warmFirst` only): the voice asked for could not be loaded; the sentence was not spoken. */
  voiceFailed?: boolean }
export interface SayingNow { id: string; name: string; text: string; startedAt: number }
export interface SayDeps {
  bridge?: SpeechBridge;
  /** TAI's current voice (the one his conversations use). Null: LocAI Voice's default Apple voice. */
  voiceId?: () => string | null;
  /** How long to wait for LocAI Voice to start, and for the sentence to end. */
  readyTimeoutMs?: number; speakTimeoutMs?: number; pollMs?: number;
  /** v6.8.8 Gate T: load a Kyutai Pocket voice before speaking, and do not speak if it cannot load (a voice audition must
   *  never be an Apple voice passing for the one chosen). Without it a voice that is not loaded falls to Apple at once. */
  warmFirst?: boolean;
  now?: () => number;
}

let saying: SayingNow | null = null, current: { abort: () => void } | null = null, lastStopAt = 0;
const listeners = new Set<() => void>();
const changed = () => { for (const f of [...listeners]) f(); };
/** What TAI is saying for an automation right now (null when nothing). */
export const sayingNow = (): SayingNow | null => saying;
export const subscribeSaying = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** When the owner last pressed Stop (ms). A Say queued before then is not spoken. */
export const lastSayStopAt = () => lastStopAt;
/** The owner's Stop: cut a Say being spoken, and keep any Say queued before now from starting. True if one was cut. */
export function stopSaying(at = Date.now()): boolean {
  lastStopAt = Math.max(lastStopAt, at);
  const c = current;
  c?.abort();
  return !!c;
}
export function resetSayForTests() { saying = null; current = null; lastStopAt = 0; changed(); }

const sleep = (ms: number, signal: AbortSignal) => new Promise<void>(r => { const t = setTimeout(r, ms); signal.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); });

/** Speak `text` aloud now. Never throws. */
/* v6.8.8.10 s5 (Gate Z0.5) [Ty, 12-21, image_19a521 and image_19a884: the start brief was said, "TIA is saying…" stayed up
   30 to 45 s, then the brief came again as a banner]. Cause: when LocAI Voice's "sentence ended" event does not reach the
   page, a Say waited out a flat 60 s with its line up, then reported `unconfirmed`, which the start brief read as not said.
   A Say now waits about as long as its sentence takes to say (her voice's pace with room for its start), at most 60 s, so
   the line clears soon after she stops; the start brief counts `unconfirmed` as said (standing/live.ts). Pure. */
export const SAY_WAIT_BASE_MS = 6_000, SAY_WAIT_PER_CHAR_MS = 80, SAY_WAIT_MAX_MS = 60_000;
export const sayWaitMs = (spokenText: string): number => Math.min(SAY_WAIT_MAX_MS, SAY_WAIT_BASE_MS + Math.ceil(spokenText.length * SAY_WAIT_PER_CHAR_MS));
export async function sayAloud(text: string, o: { id: string; name: string }, d: SayDeps = {}): Promise<SayResult> {
  const bridge = d.bridge ?? launcherSpeechBridge(), now = d.now ?? (() => Date.now()), pollMs = d.pollMs ?? 500;
  const spoken = speakable(text);
  if (!spoken.text.trim()) return { outcome: 'nothing-to-say', heard: '' };
  const ac = new AbortController();
  const me = { abort: () => ac.abort() };
  if (current) current.abort();   // one Say at a time
  current = me; saying = { id: o.id, name: o.name, text, startedAt: now() }; changed();
  const utteranceId = `say-${String(o.id).replace(/[^\w.:-]/g, '').slice(0, 40)}-${Math.random().toString(36).slice(2, 8)}`;
  let ended: HelperEvent | null = null, wake: () => void = () => {}, fallback: string | null = null;
  const onEvent = (e: HelperEvent) => {
    if (e.utteranceId !== utteranceId) return;
    if (e.type === 'ttsFallback') fallback = typeof e.reason === 'string' && /^[a-z:-]{1,40}$/.test(e.reason) ? e.reason : 'other';
    if (e.type === 'ttsEnded') { ended = e; wake(); }
  };
  const fell = (): { fallback?: string } => (fallback ? { fallback } : {});
  const offTap = onSpeechEvent(onEvent);
  const own = new AbortController();
  let release: () => void = () => {};
  try {
    // 1. LocAI Voice running. Starting it never opens the microphone.
    const launched = await bridge.post('/tai/speech/launch').catch(e => ({ ok: false, status: 0, body: { error: String((e as Error)?.message ?? e) } as Record<string, unknown> }));
    if (!launched.ok) return { outcome: 'unavailable', heard: '', detail: String(launched.body.error ?? `LocAI Voice did not start (HTTP ${launched.status}).`) };
    let st = await bridge.get('/tai/speech/status').catch(() => null);
    const readyBy = now() + (d.readyTimeoutMs ?? 20_000);
    while (st?.body.state !== 'running') {
      if (ac.signal.aborted) return { outcome: 'stopped', heard: '' };
      if (now() > readyBy) return { outcome: 'unavailable', heard: '', detail: st?.body.building ? 'LocAI Voice is still being built.' : 'LocAI Voice did not start in time.' };
      await sleep(pollMs, ac.signal);
      st = await bridge.get('/tai/speech/status').catch(() => null);
    }
    if (ac.signal.aborted) return { outcome: 'stopped', heard: '' };
    // 2. Follow the sentence: through a conversation's stream when one listens, else on our own short hold.
    if (st.body.subscribed !== true) {
      release = holdSpeechStream(() => own.abort());
      void bridge.events(e => onEvent(e), own.signal).catch(() => undefined);   // refused (a conversation took it): the tap carries the events
    }
    // 3. Say it, in TAI's current voice.
    const voiceId = d.voiceId?.() ?? null;
    let generated = isGeneratedVoice(voiceId) && spoken.text.length <= 400;
    if (d.warmFirst && generated && isPocketVoice(voiceId)) {
      const warm = bridge.post('/tai/pocket/warm', { voiceId, keepWarm: loadTtsPrefs().keepReady }).catch(e => ({ ok: false, status: 0, body: { reason: String((e as Error)?.message ?? e) } as Record<string, unknown> }));
      const w = await warm;
      if (ac.signal.aborted) return { outcome: 'stopped', heard: '' };
      // v6.8.8.9 s5 (0.1e): her voice did not load: the sentence is not spoken (an Apple voice never stands in; the
      // "warm or Apple" wait of v6.8.8 Gate T is removed).
      if (!(w.ok && w.body.ok === true)) return { outcome: 'unavailable', heard: '', voiceFailed: true, detail: String(w.body.reason ?? w.body.error ?? `The voice did not load (HTTP ${w.status}).`) };
    }
    const sent = await bridge.post('/tai/speech/command', { cmd: generated ? 'speakGenerated' : 'speak', utteranceId, replyId: utteranceId, text: spoken.text, final: true, ...speechVoiceFields(voiceId, generated) })
      .catch(e => ({ ok: false, status: 0, body: { error: String((e as Error)?.message ?? e) } as Record<string, unknown> }));
    if (!sent.ok) return { outcome: 'unavailable', heard: '', detail: String(sent.body.error ?? `LocAI Voice refused it (HTTP ${sent.status}).`) };
    // 4. Wait for its end, Stop, or the deadline.
    const deadline = d.speakTimeoutMs ?? sayWaitMs(spoken.text);   // Z0.5
    await new Promise<void>(resolve => {
      const t = setTimeout(resolve, deadline);
      wake = () => { clearTimeout(t); resolve(); };
      if (ended) wake();
      ac.signal.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
    });
    if (ac.signal.aborted) {
      await bridge.post('/tai/speech/command', { cmd: 'interrupt', cause: 'stop-control' }).catch(() => undefined);
      const e = ended as HelperEvent | null;
      return { outcome: 'stopped', heard: e ? heardAsWritten(spoken, String(e.heardText ?? '')) : '', ...fell() };
    }
    const e = ended as HelperEvent | null;
    if (!e) return { outcome: 'unconfirmed', heard: '', detail: 'LocAI Voice did not report the end of the sentence in time.' };
    if (e.held === true) return { outcome: 'held', heard: '', detail: 'TIA’s voice was not ready in time.' };
    const heard = heardAsWritten(spoken, String(e.heardText ?? ''));
    return e.completed === true ? { outcome: 'spoken', heard: heard || text, ...fell() } : { outcome: 'stopped', heard, ...fell() };
  } finally {
    await bridge.post('/tai/speech/command', { cmd: 'replyEnd', replyId: utteranceId }).catch(() => undefined);
    offTap(); release(); own.abort();
    if (current === me) { current = null; saying = null; changed(); }
  }
}
