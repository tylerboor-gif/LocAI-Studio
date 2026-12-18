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
export type WarmPartState = 'waiting' | 'warming' | 'ready' | 'failed' | 'not-needed';
export interface WarmWalkState { parts: Record<WarmPart, WarmPartState>; modelLabel: string | null; done: boolean; startedAt: number | null; endedAt: number | null; reasons: Partial<Record<WarmPart, string>>; order: WarmPart[] }
export interface WarmWalkDeps {
  /** LocAI Voice running, and her voice loaded in it (her Pocket voice; an Apple voice needs no load). */
  voice: () => Promise<{ ok: boolean; reason?: string }>;
  senses: () => Promise<{ ok: boolean; reason?: string }>;
  /** The local model in the Deep brain seat, or null when the seat is Apple's cloud. */
  seatedModel: () => { key: string; label: string } | null;
  /** Load that model and read its stable start; resolves with the warm read's state. */
  model: (signal: AbortSignal) => Promise<string>;
  now?: () => number;
}

const initial = (): WarmWalkState => ({ parts: { voice: 'waiting', senses: 'waiting', model: 'waiting' }, modelLabel: null, done: false, startedAt: null, endedAt: null, reasons: {}, order: [] });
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
    const step = async (part: WarmPart, f: () => Promise<{ ok: boolean; reason?: string }>) => {
      if (signal.aborted) return;
      set({ parts: { [part]: 'warming' } as Record<WarmPart, WarmPartState>, order: [...state.order, part] });
      let r: { ok: boolean; reason?: string };
      try { r = await f(); } catch (e) { r = { ok: false, reason: String((e as Error)?.message ?? e).slice(0, 200) }; }
      set({ parts: { [part]: r.ok ? 'ready' : 'failed' } as Record<WarmPart, WarmPartState>, ...(r.ok ? {} : { reasons: { ...state.reasons, [part]: r.reason ?? 'It did not start.' } }) });
    };
    await step('voice', d.voice);
    await step('senses', d.senses);
    if (seat) { await step('model', async () => { const w = await d.model(signal); return { ok: w !== 'failed' && w !== 'not-local', ...(w === 'failed' ? { reason: 'Her stable start was not read.' } : {}) }; }); }
    set({ done: true, endedAt: now() });
    return state;
  })();
  return running;
}
/** Resolves when the walk is over (at once when none was started). A voice start waits on this; typing never does. */
export const warmWalkDone = (): Promise<unknown> => running ?? Promise.resolve();
/** The composer's line while something is still warming, else null. Pure. */
export function warmingLine(s: WarmWalkState): string | null {
  if (s.done || s.startedAt == null) return null;
  const left = (['voice', 'senses', 'model'] as const).filter(p => s.parts[p] === 'waiting' || s.parts[p] === 'warming');
  const name = (p: WarmPart) => (p === 'voice' ? 'her voice' : p === 'senses' ? 'LocAI Senses' : s.modelLabel ?? 'the model');
  return left.length ? `Getting ready: ${left.map(name).join(', ')}` : null;
}
/** Tests only. */
export function __resetWarmWalkForTests(): void { state = initial(); running = null; revision++; }
