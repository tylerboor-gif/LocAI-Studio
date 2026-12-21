// ── warmWalk.ts (v6.8.8.9 session 5, 0.1e) — everything warm before he speaks ─────────────────────────────────────────
//
// Cause (Ty's run of 12-17): her Pocket voice loaded with the first voice session by default, a conversation's start asked
// for it without waiting, the local model loaded when the conversation started, and an Apple voice could speak a whole reply
// while hers warmed. So at his first words the voice, the model and the on-device decision all loaded at once, on a Mac short
// of memory, and LocAI Voice died under Gemma.
//
// At LocAI's start, in this order, each ready (or failed, said) before the next begins:
//   1. LocAI Voice with her voice loaded,
//   2. LocAI Senses,
//   3. when a local model holds the Deep brain, that model with its stable start read (left loaded for his first conversation).
// The voice is up before the model loads, so the model's load cannot starve the voice's start. The composer says what is
// still warming ("Getting ready: her voice", "Getting ready: Gemma 4 E4B"); a voice start waits for the walk; typing never does.
// No microphone is opened here, no session started, no cloud called.

export type WarmPart = 'voice' | 'senses' | 'model';
/* v6.8.8.9 s6 (0.3). Cause: no part of the walk had a time limit, and a voice start waits on the walk, so one part that
   never answered held the microphone for ever. Each part has its limit: her voice 30 s, LocAI Senses 20 s, the seated model
   150 s (the launcher's 120 s loading deadline plus her stable start). A part that runs out is `failed` with its reason in
   the composer's line, the walk goes on, and the microphone opens. Typing is never held. */
export const WARM_PART_LIMIT_MS: Readonly<Record<WarmPart, number>> = Object.freeze({ voice: 30_000, senses: 20_000, model: 150_000 });
const PART_NAME: Record<WarmPart, string> = { voice: 'Her voice', senses: 'LocAI Senses', model: 'The model' };
export type WarmPartState = 'waiting' | 'warming' | 'ready' | 'failed' | 'not-needed';
export interface WarmWalkState { parts: Record<WarmPart, WarmPartState>; modelLabel: string | null; done: boolean; startedAt: number | null; endedAt: number | null; reasons: Partial<Record<WarmPart, string>>; order: WarmPart[];
  /** 0.3: how long each part took (ms), and the parts that ran out of time. */ partMs: Partial<Record<WarmPart, number>>; outOfTime: WarmPart[] }
export interface WarmWalkDeps {
  /** LocAI Voice running, and her voice loaded in it (her Pocket voice; an Apple voice needs no load). */
  voice: () => Promise<{ ok: boolean; reason?: string }>;
  senses: () => Promise<{ ok: boolean; reason?: string }>;
  /** The local model in the Deep brain seat, or null when the seat is Apple's cloud. */
  seatedModel: () => { key: string; label: string } | null;
  /** Load that model and read its stable start; resolves with the warm read's state. */
  model: (signal: AbortSignal) => Promise<string>;
  now?: () => number;
  /** Tests only: shorter limits. */ limits?: Partial<Record<WarmPart, number>>;
}

const initial = (): WarmWalkState => ({ parts: { voice: 'waiting', senses: 'waiting', model: 'waiting' }, modelLabel: null, done: false, startedAt: null, endedAt: null, reasons: {}, order: [], partMs: {}, outOfTime: [] });
let state: WarmWalkState = initial();
let running: Promise<WarmWalkState> | null = null, revision = 0;
const listeners = new Set<() => void>();
const set = (patch: Partial<WarmWalkState>) => { state = { ...state, ...patch, parts: { ...state.parts, ...(patch.parts ?? {}) } }; revision++; for (const f of [...listeners]) f(); };
export const warmWalkState = (): WarmWalkState => state;
export const warmWalkRevision = () => revision;
export const subscribeWarmWalk = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** The walk, once per LocAI start (a second call returns the first). Never throws. */
export function runWarmWalk(d: WarmWalkDeps, signal: AbortSignal = new AbortController().signal): Promise<WarmWalkState> {
  if (running) return running;
  const now = d.now ?? Date.now;
  running = (async () => {
    const seat = d.seatedModel();
    set({ startedAt: now(), modelLabel: seat?.label ?? null, ...(seat ? {} : { parts: { model: 'not-needed' } as Record<WarmPart, WarmPartState> }) });
    const step = async (part: WarmPart, f: (partSignal: AbortSignal) => Promise<{ ok: boolean; reason?: string }>) => {
      if (signal.aborted) return;
      set({ parts: { [part]: 'warming' } as Record<WarmPart, WarmPartState>, order: [...state.order, part] });
      const limit = d.limits?.[part] ?? WARM_PART_LIMIT_MS[part], t0 = now(), part$ = new AbortController();
      const onAbort = () => part$.abort(); signal.addEventListener('abort', onAbort, { once: true });
      let timer: ReturnType<typeof setTimeout> | undefined, timedOut = false;
      const out = new Promise<{ ok: boolean; reason: string }>(resolve => { timer = setTimeout(() => { timedOut = true; part$.abort(); resolve({ ok: false, reason: `${part === 'model' ? seat?.label ?? PART_NAME.model : PART_NAME[part]} was not ready within ${Math.round(limit / 1000)} s` }); }, limit); });
      let r: { ok: boolean; reason?: string };
      try { r = await Promise.race([f(part$.signal), out]); } catch (e) { r = { ok: false, reason: String((e as Error)?.message ?? e).slice(0, 200) }; }
      finally { clearTimeout(timer); signal.removeEventListener('abort', onAbort); }
      set({ parts: { [part]: r.ok ? 'ready' : 'failed' } as Record<WarmPart, WarmPartState>, partMs: { ...state.partMs, [part]: Math.max(0, now() - t0) }, ...(timedOut ? { outOfTime: [...state.outOfTime, part] } : {}),
        ...(r.ok ? {} : { reasons: { ...state.reasons, [part]: r.reason ?? 'It did not start.' } }) });
    };
    await step('voice', () => d.voice());
    await step('senses', () => d.senses());
    if (seat) { await step('model', async (partSignal) => { const w = await d.model(partSignal); return { ok: w !== 'failed' && w !== 'not-local', ...(w === 'failed' ? { reason: 'Her stable start was not read.' } : {}) }; }); }
    set({ done: true, endedAt: now() });
    return state;
  })();
  return running;
}
/* v6.8.8.9 s6 (0.5): he chose another local model in the side rail. Only the seated model is loaded at LocAI's start; a choice
   made after that loads the new one (the launcher stops the first and waits for its process to be gone before the second
   loads) with its stable start read, and the composer says "Getting ready: <model>" until it is. The same limit as the walk's
   model part; a voice start waits for it as it waits for the walk. Never throws. */
let rewarm: Promise<WarmWalkState> | null = null, rewarmKey: string | null = null;
export function warmSeatedModel(seat: { key: string; label: string }, model: (signal: AbortSignal) => Promise<string>, o: { now?: () => number; limitMs?: number; signal?: AbortSignal } = {}): Promise<WarmWalkState> {
  if (rewarm && rewarmKey === seat.key) return rewarm;
  const now = o.now ?? Date.now, limit = o.limitMs ?? WARM_PART_LIMIT_MS.model;
  const before = running ?? Promise.resolve(state);
  rewarmKey = seat.key;
  const mine: Promise<WarmWalkState> = (async () => {
    await before;
    if (rewarmKey !== seat.key) return state;
    const reasons = { ...state.reasons }; delete reasons.model;
    set({ done: false, modelLabel: seat.label, parts: { model: 'warming' } as Record<WarmPart, WarmPartState>, reasons, startedAt: state.startedAt ?? now(), outOfTime: state.outOfTime.filter(p => p !== 'model') });
    const ac = new AbortController(), onAbort = () => ac.abort(); o.signal?.addEventListener('abort', onAbort, { once: true });
    const t0 = now(); let timer: ReturnType<typeof setTimeout> | undefined, timedOut = false;
    let w: string;
    try { w = await Promise.race([model(ac.signal), new Promise<string>(r => { timer = setTimeout(() => { timedOut = true; ac.abort(); r('failed'); }, limit); })]); }
    catch { w = 'failed'; }
    finally { clearTimeout(timer); o.signal?.removeEventListener('abort', onAbort); }
    if (rewarmKey !== seat.key) return state;   // he chose again meanwhile: the newer choice says how it went
    const ok = w !== 'failed' && w !== 'not-local' && w !== 'not-seated';
    set({ done: true, endedAt: now(), parts: { model: ok ? 'ready' : 'failed' } as Record<WarmPart, WarmPartState>, partMs: { ...state.partMs, model: Math.max(0, now() - t0) },
      ...(timedOut ? { outOfTime: [...state.outOfTime, 'model'] } : {}), ...(ok ? {} : { reasons: { ...state.reasons, model: timedOut ? `${seat.label} was not ready within ${Math.round(limit / 1000)} s` : `${seat.label} did not load.` } }) });
    return state;
  })().finally(() => { if (rewarm === mine) { rewarm = null; rewarmKey = null; } });
  rewarm = mine;
  return mine;
}
/* v6.8.8.10 s5 (0.2) [Ty, 12-21: back on Qwen + Apple or Gemma + Apple after a Live or Paid card, the composer never said
   "Loading <model>"]. Cause: the walk runs at LocAI's start only when the chosen card is a local one, and the seat's re-warm
   only when he chose another local model; switching back onto the local card with the worker unloaded let keep-ready start
   it silently. Whether switching onto the local card should load the seated model through warmSeatedModel (so the composer
   says "Loading <model>"): not while the start walk is still to reach it or it is loading already, and never when the
   worker already runs that model (`workerReady`; null when the launcher could not be read). Pure. */
export function seatWarmNeeded(o: { seat: { key: string; label: string } | null; walk: WarmWalkState; workerReady: boolean | null }): boolean {
  if (!o.seat || o.workerReady === true) return false;
  const w = o.walk, same = w.modelLabel === o.seat.label;
  if (same && w.parts.model === 'warming') return false;
  if (w.startedAt != null && !w.done && same && w.parts.model === 'waiting') return false;   // the start walk loads it next
  return true;
}
/** Resolves when the walk is over (at once when none was started). A voice start waits on this; typing never does. */
export const warmWalkDone = (): Promise<unknown> => Promise.all([running ?? Promise.resolve(), rewarm ?? Promise.resolve()]);
/** The composer's line while something is still warming, else null. Pure. */
/** v6.8.8.9 s7 (G4) [Ty, 12-18: "he saw no loading sign"; "Getting ready" was on the composer's status line only]: the word
 *  that takes the place of "Resting" in "Mic off · Resting" while the seated local model loads ("Loading Gemma 4 E4B", the
 *  profile's label), and when it did not load ("Gemma 4 E4B did not load", with the reason for its title). Null otherwise:
 *  "Resting" stands. Pure. */
export function modelPostureWord(s: WarmWalkState): { word: string; title?: string } | null {
  if (!s.modelLabel) return null;
  if (s.parts.model === 'warming') return { word: `Loading ${s.modelLabel}` };
  if (s.parts.model === 'failed') return { word: `${s.modelLabel} did not load`, ...(s.reasons.model ? { title: s.reasons.model } : {}) };
  return null;
}
export function warmingLine(s: WarmWalkState): string | null {
  if (s.startedAt == null) return null;
  const failed = (['voice', 'senses', 'model'] as const).filter(p => s.parts[p] === 'failed' && s.reasons[p]).map(p => s.reasons[p]!);
  if (s.done) return failed.length ? `${failed.join('. ')}. Typing to her works.` : null;   // 0.3: a part that failed says why
  const left = (['voice', 'senses', 'model'] as const).filter(p => s.parts[p] === 'waiting' || s.parts[p] === 'warming');
  const name = (p: WarmPart) => (p === 'voice' ? 'her voice' : p === 'senses' ? 'LocAI Senses' : s.modelLabel ?? 'the model');
  return left.length ? `Getting ready: ${left.map(name).join(', ')}${failed.length ? ` (${failed.join('; ')})` : ''}` : null;
}
/** Tests only. */
export function __resetWarmWalkForTests(): void { state = initial(); running = null; rewarm = null; rewarmKey = null; revision++; }
