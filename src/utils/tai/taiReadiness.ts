// ── taiReadiness.ts (v6.8.6.3 Gate S round 2, CORR-02) — one "Check Readiness" for TAI ──────────────────────────────
//
// The owner's decision: one action performs TAI's non-conversational startup preparation and reports, per component,
// what is ready and what is not (with what to do about it). TIA ends up ready to respond; she is NOT listening.
//
//   - LocAI Senses and LocAI Voice: started only when the selected option needs them and they are not already running.
//   - The selected local model: Qwen is launched (loading continues in the background past the deadline); Apple
//     Intelligence is asked for its availability (no session is opened).
//   - TIA's Qwen voice: warmed through the one shared warm path (voiceReadiness.ensureVoiceWarm), which the voice menu,
//     session start and each turn also use.
//   - Calendar reading consent: reported, never granted. Service availability is not permission to read.
//
// Never: the microphone, a session or a turn, a consent or grant, a cloud lane or any provider request. Every step has a
// deadline; a step that misses it is reported as still warming or unknown, never as ready.
//
// v6.8.6.5 close ("Keep TAI ready while LocAI is open"): the same pass also runs by itself, with `prepare: true`
// (keepReady.ts). It is the SAME coordinator: prepare adds only (a) Kyutai Pocket TTS loaded with the selected voice (a plain
// check, which loads nothing, when it is false), (b) Apple's on-device model prewarmed, and (c) a stagger between the heavy
// parts so startup and the UI stay responsive. The guarantees above are unchanged and stated in the report.
import { loadDeepBrain } from './brains/deepSeat';
import { seatedLocalModel } from './localModels';
import { heldByOther, seatHeldLine, seatHeldOf, seatHoldHeaders } from './brains/seatHold';   // v6.8.8.9 s10 (Z3)
import { loadCloudPrefs, cloudBlockedReason } from './cloudPrefs';
import { hybridSeat, type TaiSessionMode } from './sessionProtocol';
import { isQwenVoice, isPocketVoice } from './ttsPrefs';
import { ensureVoiceWarm, checkVoiceReadiness, type VoiceReadiness } from './voiceReadiness';
import { nativeConsent, nativeEnsure, nativeInvoke, nativeStatus, type NativeApp, type NativeAppStatus, type NativeStatus, type NativeConsentCapability } from './nativeClient';

export type ReadinessItemId = 'transport' | 'senses' | 'voice-app' | 'qwen' | 'apple' | 'tai-voice' | 'calendar' | 'microphone' | 'notifications';
export type ReadinessItemState = 'ready' | 'warming' | 'degraded' | 'unavailable' | 'not-needed' | 'unknown';
export interface ReadinessItem { id: ReadinessItemId; label: string; state: ReadinessItemState; reason?: string; action?: string; ms: number; started?: boolean }
export interface ReadinessReport {
  at: number; mode: TaiSessionMode; ms: number; items: ReadinessItem[];
  /** ready: every needed part is ready · partial: something still warming or degraded · not-ready: something needed is unavailable. */
  overall: 'ready' | 'partial' | 'not-ready';
  /** What Check Readiness never does, stated in the report itself. */
  guarantees: { microphone: 'not-opened'; conversation: 'not-started'; consent: 'not-changed'; cloud: 'not-contacted' };
}

export interface ReadinessDeps {
  nativeStatus: () => Promise<NativeStatus>;
  nativeEnsure: (app: NativeApp) => Promise<NativeAppStatus>;
  nativeConsent: () => Promise<{ capabilities: NativeConsentCapability[] }>;
  /** Qwen: current state, and launch (loading continues on the launcher after this returns). */
  qwenStatus: () => Promise<{ state?: string; configured?: { pythonExists?: boolean; modelExists?: boolean; profile?: string }; lastError?: { message?: string } | null; failedStarts?: Record<string, { message?: string; step?: string }>; /** s10 (Z3): who holds the seat for a check */ seatHold?: { by?: string } | null }>;
  /** v6.8.8.9 s5 (0.1d): launch names the seated profile (an empty body started whichever profile the launcher last held). */
  /** v6.8.8.9 s10 (Z3): 'held' when the launcher refused it because a check holds the seat (seat-held). */
  qwenLaunch: (profile: string) => Promise<void | 'held'>;
  /** 0.1d: the local model that holds (or is for) the seat: its key and label. */
  seatedLocal?: () => { key: string; label: string };
  /** v6.8.8.2 Gate B (B4): does Apple's private cloud hold the hybrid's deep seat now? Then Qwen is on demand. */
  deepIsPcc?: () => boolean;
  appleAvailability: () => Promise<{ available: boolean; reason?: string }>;
  warmVoice: (voiceId: string) => Promise<VoiceReadiness>;
  /** v6.8.6.5 close: the voice's real state, loading nothing (a manual Check Readiness reads Pocket this way). */
  checkVoice: (voiceId: string) => Promise<VoiceReadiness>;
  /** v6.8.6.5 close: ask Apple's on-device model to prewarm (the same `appleModel prewarm` the brains and the bench use). */
  prewarmApple: () => Promise<void>;
  /** Gate S round 3 (READY-01): the selected option's own availability (launcher, helper, credential), the check the
   *  composer button used to run ALONE. It is one item of this report now, never the whole answer. No provider call. */
  transportAvailability?: () => Promise<{ available: boolean | null; reason?: string; state?: string }>;
  /** v6.8.8.6 B2: macOS's notification permission for LocAI Senses (read only; asking happens on the first notification). */
  notifyPermission?: () => Promise<string>;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

const HEADERS = { 'X-LocAI-Client': 'locai-app' };
const productionDeps = (): ReadinessDeps => ({
  nativeStatus, nativeEnsure, nativeConsent,
  qwenStatus: async () => { const r = await fetch('/launcher/tai/local/status', { headers: HEADERS }); if (!r.ok) throw new Error(`Local model status HTTP ${r.status}`); return r.json(); },
  deepIsPcc: () => { try { const p = loadCloudPrefs(); return loadDeepBrain() === 'pcc' && p.appleCloud && !cloudBlockedReason(p); } catch { return false; } },
  qwenLaunch: async (profile) => { const r = await fetch('/launcher/tai/local/launch', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json', ...seatHoldHeaders() }, body: JSON.stringify(profile ? { profile } : {}) }); if (!r.ok) { const b = await r.json().catch(() => ({})); if (seatHeldOf(r.status, b)) return 'held'; throw new Error(String(b.error ?? `Local model launch HTTP ${r.status}`)); } },
  seatedLocal: () => { const p = seatedLocalModel(); return { key: p.key, label: p.label }; },
  appleAvailability: async () => {
    const { createAppleBrain } = await import('./brains/appleBrain');   // availability only: no Apple session is opened
    return createAppleBrain().availability!();
  },
  warmVoice: (voiceId) => ensureVoiceWarm(voiceId),
  checkVoice: (voiceId) => checkVoiceReadiness(voiceId),
  prewarmApple: async () => { await nativeInvoke('senses', 'appleModel', 'prewarm', {}, { deadlineMs: 5000, trace: false }); },
  notifyPermission: async () => (await nativeInvoke<{ permission: string }>('senses', 'notify', 'status', {}, { deadlineMs: 5000, trace: false })).result.permission,
  now: () => Date.now(),
  sleep: (ms) => new Promise(r => setTimeout(r, ms)),
});

const VOICE_MODES: ReadonlySet<TaiSessionMode> = new Set(['qwen-apple', 'apple-intelligence', 'qwen-local', 'macgpt', 'apple-local']);
const SENSES_MODES: ReadonlySet<TaiSessionMode> = new Set(['qwen-apple', 'apple-intelligence', 'macgpt']);
const QWEN_MODES: ReadonlySet<TaiSessionMode> = new Set(['qwen-apple', 'qwen-local', 'qwen-text']);
const APPLE_MODES: ReadonlySet<TaiSessionMode> = new Set(['qwen-apple', 'apple-intelligence', 'macgpt']);
export const READINESS_DEADLINES = Object.freeze({ nativeMs: 20_000, qwenMs: 25_000, appleMs: 15_000, voiceMs: 10_000, consentMs: 5_000, pocketMs: 30_000 });
/** v6.8.6.5 close: the pause between the heavy parts of a background prepare (Pocket, then Apple, then Qwen). */
export const READINESS_STAGGER_MS = 1500;

/** Resolve within `ms` or report a timeout (the underlying work may continue; it is never reported as done). */
async function within<T>(p: Promise<T>, ms: number): Promise<{ ok: true; value: T } | { ok: false; timeout: boolean; error?: string }> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<{ ok: false; timeout: true }>(r => { t = setTimeout(() => r({ ok: false, timeout: true }), ms); });
  try { return await Promise.race([p.then(value => ({ ok: true as const, value }), e => ({ ok: false as const, timeout: false, error: String((e as Error)?.message ?? e).slice(0, 200) })), timeout]); }
  finally { clearTimeout(t); }
}

/** One readiness pass for the selected option and voice. Never throws; never opens the microphone or starts a session. */
export async function checkTaiReadiness(opts: { mode: TaiSessionMode; voiceId: string | null | undefined; deps?: Partial<ReadinessDeps>; deadlines?: Partial<typeof READINESS_DEADLINES>;
  /** v6.8.6.5 close: "Keep TAI ready" preparing in the background (loads Pocket, prewarms Apple, staggers the heavy parts). */
  prepare?: boolean; staggerMs?: number }): Promise<ReadinessReport> {
  const d: ReadinessDeps = { ...productionDeps(), ...opts.deps };
  const dl = { ...READINESS_DEADLINES, ...opts.deadlines };
  const t0 = d.now(), mode = opts.mode;
  const timed = async (fn: () => Promise<Omit<ReadinessItem, 'ms'>>): Promise<ReadinessItem> => { const s = d.now(); const r = await fn(); return { ...r, ms: d.now() - s }; };
  // Prepare only: the heavy parts start one after another (voice app, Pocket, Apple, Qwen), not all at once.
  const stagger = opts.prepare ? (opts.staggerMs ?? READINESS_STAGGER_MS) : 0;
  let slots = 0;
  const claim = (needed: boolean) => needed ? slots++ : 0;
  const staggered = <T,>(slot: number, f: () => Promise<T>): Promise<T> => stagger && slot > 0 ? d.sleep(stagger * slot).then(f) : f();
  const notNeeded = (id: ReadinessItemId, label: string, reason: string): ReadinessItem => ({ id, label, state: 'not-needed', reason, ms: 0 });

  // Native apps first (Apple's model answers through LocAI Senses). Already running: nothing is started again.
  const status = await within(d.nativeStatus(), dl.consentMs);
  const native = async (app: NativeApp, label: string): Promise<ReadinessItem> => timed(async () => {
    const was = status.ok ? status.value.apps?.[app]?.state : undefined;
    if (was === 'ready') return { id: app === 'senses' ? 'senses' : 'voice-app', label, state: 'ready', reason: 'Already running.' };
    const r = await within(d.nativeEnsure(app), dl.nativeMs);
    const id: ReadinessItemId = app === 'senses' ? 'senses' : 'voice-app';
    if (r.ok) return r.value.state === 'ready' ? { id, label, state: 'ready', reason: 'Started now.', started: true }
      : { id, label, state: 'unavailable', reason: r.value.lastError ?? `It is ${r.value.state}.`, action: 'See Diagnostics › Native apps (it may need building on this Mac).' };
    return { id, label, state: r.timeout ? 'unknown' : 'unavailable', reason: r.timeout ? `It did not answer within ${Math.round(dl.nativeMs / 1000)} s.` : r.error,
      action: status.ok && status.value.mode === 'fixture' ? undefined : 'Open Diagnostics › Native apps; build or restart it there.' };
  });
  const senses = SENSES_MODES.has(mode) ? await native('senses', 'LocAI Senses') : notNeeded('senses', 'LocAI Senses', 'This option does not use it.');

  // v6.8.8.2 Gate B (B4): with Apple's private cloud in the hybrid's deep seat, Qwen is loaded on demand (an image turn, a
  // fallback, Ty's choice), never held ready here, and stopped after ten minutes unused (brains/deepSeat.ts).
  const qwenOnDemand = mode === 'qwen-apple' && (d.deepIsPcc?.() ?? false);
  const seat = d.seatedLocal?.() ?? { key: '', label: 'Qwen' };
  const localRow = `${seat.label} (local model)`;   // 0.1d: the row is the seated model's
  const pocketVoice = VOICE_MODES.has(mode) && isPocketVoice(opts.voiceId);
  const slotVoiceApp = claim(VOICE_MODES.has(mode)), slotVoice = claim(pocketVoice || (VOICE_MODES.has(mode) && isQwenVoice(opts.voiceId))), slotApple = claim(APPLE_MODES.has(mode)), slotQwen = claim(QWEN_MODES.has(mode) && !qwenOnDemand);
  const [voiceApp, qwen, apple, ttsVoice, calendar] = await Promise.all([
    VOICE_MODES.has(mode) ? staggered(slotVoiceApp, () => native('voice', 'LocAI Voice')) : Promise.resolve(notNeeded('voice-app', 'LocAI Voice', 'Text only: TIA does not speak in this option.')),
    qwenOnDemand ? Promise.resolve(notNeeded('qwen', localRow, "Loaded only when needed: Apple's private cloud answers deep turns.")) :
    QWEN_MODES.has(mode) ? staggered(slotQwen, () => timed(async (): Promise<Omit<ReadinessItem, 'ms'>> => {
      const s0 = await within(d.qwenStatus(), dl.consentMs);
      if (!s0.ok) return { id: 'qwen', label: localRow, state: 'unavailable', reason: s0.timeout ? 'The launcher did not answer.' : s0.error, action: 'Start LocAI with npm run dev.' };
      const mine = (v: { configured?: { profile?: string } }) => !seat.key || !v.configured?.profile || v.configured.profile === seat.key;   // 0.1d: another profile's worker is not hers
      const failed = (v: { failedStarts?: Record<string, { message?: string }> }) => v.failedStarts?.[seat.key]?.message;
      /* v6.8.8.9 s10 (Z3): a check (the probe kit, the check-up) holds the seat: it is not hers to load now. Said quietly, as a
         part not needed, so no error card and no keep-ready retry; the next light recheck after the check sees her again. */
      const quietHeld = (by?: string): Omit<ReadinessItem, 'ms'> => ({ id: 'qwen', label: localRow, state: 'not-needed', reason: seatHeldLine(by ? { by } as never : null) });
      const held0 = heldByOther(s0.value as { seatHold?: unknown });
      if (held0) return quietHeld(held0.by);
      if (mine(s0.value) && s0.value.configured && (!s0.value.configured.pythonExists || !s0.value.configured.modelExists)) return { id: 'qwen', label: localRow, state: 'unavailable', reason: `${seat.label} is not installed at the configured paths. Nothing was downloaded.` };
      if (s0.value.state === 'ready' && mine(s0.value)) return { id: 'qwen', label: localRow, state: 'ready', reason: 'Already loaded.' };
      if (!mine(s0.value) || (s0.value.state !== 'starting' && s0.value.state !== 'loading')) {
        const l = await within(d.qwenLaunch(seat.key), dl.consentMs);
        if (!l.ok) return { id: 'qwen', label: localRow, state: 'unavailable', reason: l.timeout ? 'The launch did not answer.' : l.error };
        if (l.value === 'held') return quietHeld();   // Z3: held between the status read and the launch
      }
      for (const end = d.now() + dl.qwenMs; d.now() < end; await d.sleep(250)) {
        const s = await within(d.qwenStatus(), dl.consentMs);
        if (s.ok && heldByOther(s.value as { seatHold?: unknown })) return quietHeld(heldByOther(s.value as { seatHold?: unknown })!.by);
        if (s.ok && s.value.state === 'ready' && mine(s.value)) return { id: 'qwen', label: localRow, state: 'ready', reason: 'Loaded now.', started: true };
        if (s.ok && mine(s.value) && s.value.state === 'failed') return { id: 'qwen', label: localRow, state: 'unavailable', reason: failed(s.value) ?? s.value.lastError?.message ?? `${seat.label} failed its readiness check.` };
      }
      return { id: 'qwen', label: localRow, state: 'warming', reason: `Still loading after ${Math.round(dl.qwenMs / 1000)} s; it keeps loading in the background.`, started: true };
    })) : Promise.resolve(notNeeded('qwen', localRow, mode === 'macgpt' ? 'Loaded only if MacGPT fails.' : 'This option does not use it.')),
    APPLE_MODES.has(mode) ? staggered(slotApple, () => timed(async (): Promise<Omit<ReadinessItem, 'ms'>> => {
      if (senses.state !== 'ready') return { id: 'apple', label: 'Apple Intelligence', state: 'unavailable', reason: 'It answers through LocAI Senses, which is not running.', action: 'Fix LocAI Senses first.' };
      const a = await within(d.appleAvailability(), dl.appleMs);
      if (!a.ok) return { id: 'apple', label: 'Apple Intelligence', state: a.timeout ? 'unknown' : 'unavailable', reason: a.timeout ? 'It did not answer in time.' : a.error };
      if (a.value.available && opts.prepare) {   // prewarming is an optimisation: never fatal, and never reported as more than "available"
        const w = await within(d.prewarmApple(), dl.appleMs);
        return { id: 'apple', label: 'Apple Intelligence', state: 'ready', reason: w.ok ? 'Prepared.' : 'Available; its prewarm did not complete.' };
      }
      return a.value.available ? { id: 'apple', label: 'Apple Intelligence', state: 'ready' }
        : { id: 'apple', label: 'Apple Intelligence', state: mode === 'qwen-apple' ? 'degraded' : 'unavailable', reason: a.value.reason, ...(mode === 'qwen-apple' ? { action: hybridSeat() === 'qwen' ? `${seat.label} answers every turn until Apple Intelligence is available.` : 'The deep brain answers every turn until Apple Intelligence is available.' } : {}) };
    })) : Promise.resolve(notNeeded('apple', 'Apple Intelligence', 'This option does not use it.')),
    pocketVoice ? staggered(slotVoice, () => timed(async (): Promise<Omit<ReadinessItem, 'ms'>> => {
      // v6.8.6.5 close: Kyutai Pocket TTS reports its real state (it was shown as "an Apple voice is selected" before).
      const label = 'TIA’s voice (Kyutai Pocket)';
      const r = await within(opts.prepare ? d.warmVoice(opts.voiceId!) : d.checkVoice(opts.voiceId!), dl.pocketMs);
      if (!r.ok) return opts.prepare && r.timeout ? { id: 'tai-voice', label, state: 'warming', reason: `Still loading after ${Math.round(dl.pocketMs / 1000)} s; it keeps loading in the background.`, started: true }
        : { id: 'tai-voice', label, state: 'unknown', reason: r.timeout ? 'The voice engine did not answer in time.' : r.error };
      const v = r.value;
      return v.state === 'ready' ? { id: 'tai-voice', label, state: 'ready', reason: opts.prepare ? 'Loaded: TIA’s first reply speaks in this voice.' : 'Loaded now.' }
        : v.state === 'warming' ? { id: 'tai-voice', label, state: 'warming', reason: 'Loading now.', started: true }
        : v.state === 'cold' ? { id: 'tai-voice', label, state: 'degraded', reason: 'Not loaded yet: an Apple voice speaks the first reply until it is.', action: 'Turn on “Keep TIA ready while LocAI is open” in TIA Voice, or press Check Readiness again.' }
        : v.state === 'unavailable' ? { id: 'tai-voice', label, state: 'unavailable', reason: v.reason, action: 'Run the voice setup script, or choose another voice in TIA Voice.' }
        : { id: 'tai-voice', label, state: 'unknown', reason: v.reason };
    })) : Promise.resolve(notNeeded('tai-voice', 'TIA’s voice', VOICE_MODES.has(mode) ? 'An Apple voice is selected: no load needed.' : 'Text only.')),
    timed(async (): Promise<Omit<ReadinessItem, 'ms'>> => {
      const c = await within(d.nativeConsent(), dl.consentMs);
      if (!c.ok) return { id: 'calendar', label: 'Calendar reading', state: 'unknown', reason: 'LocAI could not read its consent ledger.' };
      const row = Array.isArray(c.value?.capabilities) ? c.value.capabilities.find(x => x.id === 'calendar-read') : undefined;
      if (!row) return { id: 'calendar', label: 'Calendar reading', state: 'unknown', reason: 'No calendar consent row.' };
      return row.armed ? { id: 'calendar', label: 'Calendar reading', state: 'ready', reason: row.standing ? 'On until you turn it off.' : 'On for today.' }
        : { id: 'calendar', label: 'Calendar reading', state: 'degraded', reason: 'Off: TIA will say she cannot read your calendar.', action: 'Turn it on in Native capabilities if you want calendar answers (Check Readiness never turns it on).' };
    }),
  ]);
  const transport: ReadinessItem | null = d.transportAvailability ? await timed(async (): Promise<Omit<ReadinessItem, 'ms'>> => {
    const a = await within(d.transportAvailability!(), dl.consentMs);
    if (!a.ok) return { id: 'transport', label: 'Selected option', state: a.timeout ? 'unknown' : 'unavailable', reason: a.timeout ? 'It did not answer in time.' : a.error };
    return a.value.available === true ? { id: 'transport', label: 'Selected option', state: 'ready', ...(a.value.reason ? { reason: a.value.reason } : {}) }
      : { id: 'transport', label: 'Selected option', state: a.value.available === false ? 'unavailable' : 'unknown', reason: a.value.reason ?? a.value.state };
  }) : null;
  // v6.8.8.6 B2: TIA's notifications come from LocAI Senses. Shown for what it is; it never changes the overall answer.
  const sensesUp = senses.state === 'ready' || (status.ok && status.value.apps?.senses?.state === 'ready');
  const notifications: ReadinessItem = !d.notifyPermission ? notNeeded('notifications', 'Notifications', 'Not checked here.') : !sensesUp
    ? { id: 'notifications', label: 'Notifications', state: 'unknown', reason: 'LocAI Senses is not running, so its notification permission could not be read.', ms: 0 }
    : await timed(async (): Promise<Omit<ReadinessItem, 'ms'>> => {
      const r = await within(d.notifyPermission!(), dl.consentMs);
      if (!r.ok) return { id: 'notifications', label: 'Notifications', state: 'unknown', reason: r.timeout ? 'LocAI Senses did not answer in time.' : r.error };
      const p = r.value;
      return p === 'granted' || p === 'provisional' || p === 'ephemeral' ? { id: 'notifications', label: 'Notifications', state: 'ready', reason: 'Allowed for LocAI Senses.' }
        : p === 'not-determined' ? { id: 'notifications', label: 'Notifications', state: 'degraded', reason: 'Not asked yet: macOS asks the first time TIA shows one.' }
        : p === 'denied' ? { id: 'notifications', label: 'Notifications', state: 'degraded', reason: 'Turned off for LocAI Senses: TIA’s lines stay on Today only.', action: 'Allow them in System Settings › Notifications › LocAI Senses.' }
        : { id: 'notifications', label: 'Notifications', state: 'unknown', reason: `macOS reports “${p}”.` };
    });
  const microphone: ReadinessItem = { id: 'microphone', label: 'Microphone', state: 'not-needed', reason: 'Not opened. It starts only when you start listening.', ms: 0 };
  const items = [...(transport ? [transport] : []), senses, voiceApp, qwen, apple, ttsVoice, calendar, microphone, notifications];
  const needed = items.filter(i => i.state !== 'not-needed' && i.id !== 'calendar' && i.id !== 'notifications');
  const overall: ReadinessReport['overall'] = needed.some(i => i.state === 'unavailable' && i.id !== 'apple') || (mode === 'apple-intelligence' && apple.state === 'unavailable') ? 'not-ready'
    : items.some(i => i.id !== 'notifications' && (i.state === 'warming' || i.state === 'degraded' || i.state === 'unknown' || i.state === 'unavailable')) ? 'partial' : 'ready';
  return { at: t0, mode, ms: d.now() - t0, items, overall, guarantees: { microphone: 'not-opened', conversation: 'not-started', consent: 'not-changed', cloud: 'not-contacted' } };
}
