/* ── TAI event horizon V4 — state bus + controller ───────────────────────────
 *
 * Owned by the persistent TAI host (app-wide since v6.8.5.3); nothing under src/surface/ is
 * changed. TaiCompanion WRITES facts it already has (mode, the existing runtime
 * projection, energy, Calm/reduced, theme, owner settings, its own FLIP
 * animation, real playback marks). The horizon canvas READS. Nothing here can
 * start, stop, route, speak or spend.
 *
 * Plain mutable state, no React (same shape as LocAI's pointerBus/impulses).
 */

export type HorizonState = 'rest' | 'listening' | 'transcribing' | 'processing' | 'deliberating' | 'speaking' | 'interrupted' | 'error' | 'ambient' | 'scribing' | /** v6.8.8.10 s5 (Gate C): a document tool is running */ 'document-edit'
  | /** v6.8.8.14 s2 (Gate 0.4): a turn from his iPhone (mobileWork.ts) */ 'remote-mobile'
  | /** v6.8.8.11 s2 (Gate A): her background work (backgroundLook.ts) */ 'dreaming' | 'checkup-running' | 'handover-note';
/** v6.8.5.1 (#59) — TIA's own vision response at her photon ring: the camera lens (v6.8.5.3: TIA is the lens) or a screen frame
 *  and scan. It follows the real look lifecycle (senses/look.ts) and nothing else: no stage means no vision drawn. */
/** v6.8.6.6 — `desk`: a camera still of the owner's desk, drawn as an amber tabletop scan (related to, but distinct from, the screen look). */
export type HorizonVisionKind = 'camera' | 'screen' | 'desk' | /** v6.8.8.2 R2: a picture Ty gave her */ 'given' | null;
export type HorizonVisionStage = 'none' | 'requested' | 'selecting' | 'capturing' | 'holding' | 'armed' | 'sending' | 'examining' | 'responding' | 'done' | 'refused' | 'cancelled' | 'failed';
export type HorizonMode = 'full' | 'expanded' | 'minimized' | 'closed';
export interface HorizonAnchor { x: number; y: number; radius: number }
export interface HorizonRect { x: number; y: number; w: number; h: number }

export interface HorizonSource {
  /** TAI's neural shell in viewport CSS px, from the live host rect (correct mid-FLIP). */
  anchor(): HorizonAnchor | null;
  /** The stage frame. Its left/right edges bound the lensing so it fades before the rails. */
  stage(): HorizonRect | null;
  /** v6.8.5.3 Gate S — TaiScene's live energy, 0..1, read once per frame (continuous; no publish, no re-measure). */
  energy?(): number;
}

export interface HorizonSettings {
  enabled: boolean;
  /** Macro: bend, drag, line contrast, ring together. 0..1.5 */
  intensity: number;
  /** Whole effect, so TAI stays dominant. 0..1 */
  opacity: number;
  /** The disc behind TAI's soft fade. 0..1 */
  depth: number;
  /** Independent interior darkening; 0 preserves the accepted R1 appearance. */
  blackPoint: number;
  /** External speech ripples — light only, never displacement. 0..1 */
  speechRipples: number;
  /** Minimize/restore gravitational warp. 0..1 */
  warp: number;
  /** Breath of the hexes around the horizon. 0..1 */
  hexBreath: number;
  restFps:30|60;
  /* Advanced */
  bend: number; size: number; drag: number; ring: number;
  /* v6.8.5.3 Gate D — the Hex Tunnel ("TIA opens a passage"). Read per frame, so a change applies to a running tunnel. */
  /** Total duration for menu / manual navigation, ms. */
  tunnelQuickMs: number;
  /** Total duration when TIA was asked to navigate, ms. */
  tunnelAskMs: number;
  /** Depth of the corridor (inward travel). 0..1.5 */
  tunnelDepth: number;
  /** How hard it accelerates into the passage. 0..1.5 */
  tunnelAccel: number;
  /** Restrained rotational shear. 0..1.5 */
  tunnelShear: number;
  /** Directional highlights / brightness. 0..1.5 */
  tunnelGlow: number;
  /* v6.8.8.11 s2 (Gate A, Ty 12-22): the Dreaming look's three sliders (dreaming.ts), each 100% by default. Read by her scene;
     they are kept here because this is the look he saves (TaiAppearance). */
  /** Shapeshift depth: how far her network changes shape while she dreams. 0..1 */
  dreamShape: number;
  /** Chromatophore richness: how much of the colour waves shows. 0..1 */
  dreamChroma: number;
  /** Camouflage fade: how far she sinks into the dark between them. 0..1 */
  dreamFade: number;
}

export const HORIZON_DEFAULTS: Readonly<HorizonSettings> = Object.freeze({
  enabled: true, intensity: 1, opacity: 1, depth: 0.92, blackPoint: 0, speechRipples: 0, warp: 0.9, hexBreath: 0.04, restFps:60,
  bend: 1, size: 1, drag: 0.45, ring: 1,
  tunnelQuickMs: 500, tunnelAskMs: 700, tunnelDepth: 1, tunnelAccel: 1, tunnelShear: 0.6, tunnelGlow: 0.8,
  dreamShape: 1, dreamChroma: 1, dreamFade: 1,
});

export const GEOMETRY = Object.freeze({
  /** Horizon radius / TAI shell radius (TaiScene.restScale: shell = 0.38 of the host's shorter side). */
  horizonToShell: 1.22,
  /** Window radius / horizon radius, before the stage bound. */
  windowToHorizon: 2.6,
  /** Handoff band to the Living Surface: V4 fades out over e ∈ [HANDOFF, 1]. */
  handoff: 0.78,
});

/** V2's phase profiles, mapped onto TAI's seven runtime states. Every state breathes. */
export interface StateProfile {
  lens: number; size: number; drag: number; osc: number; ring: number; ringWidth: number;
  beam: number; inflow: number; breathMs: number;
}
export const STATE_PROFILES: Readonly<Record<HorizonState, StateProfile>> = Object.freeze({
  rest:         { lens: 1.00, size: 1.00, drag: 1.0, osc: 0.04, ring: 1.12, ringWidth: 1.0,  beam: 0.12, inflow: 0, breathMs: 5600 },
  listening:    { lens: 1.05, size: 1.04, drag: 0.7, osc: 0.30, ring: 1.15, ringWidth: 0.85, beam: 0.20, inflow: 1, breathMs: 3400 },
  transcribing: { lens: 1.05, size: 1.04, drag: 0.7, osc: 0.30, ring: 1.15, ringWidth: 0.85, beam: 0.20, inflow: 1, breathMs: 2800 },
  processing:   { lens: 1.12, size: 1.02, drag: 1.7, osc: 0.20, ring: 1.10, ringWidth: 1.1,  beam: 1.20, inflow: 0, breathMs: 1900 },
  /* v6.8.6 Gate C — deliberating: a cloud lane (Apple Cloud, MacGPT) or an owner shortcut is running, kept alive by real
     heartbeats. Clearly not processing: a slower, deeper breath, a stronger gravitational pull (drag) with little
     oscillation, a slow beam orbit and a wider ring in a cooler tint. */
  deliberating: { lens: 1.16, size: 1.05, drag: 2.3, osc: 0.08, ring: 1.18, ringWidth: 1.3,  beam: 0.32, inflow: 0.2, breathMs: 4800 },
  speaking:     { lens: 1.06, size: 1.01, drag: 1.0, osc: 0.06, ring: 1.12, ringWidth: 1.0,  beam: 0.50, inflow: 0, breathMs: 2600 },
  interrupted:  { lens: 1.00, size: 1.00, drag: 1.0, osc: 0.40, ring: 0.70, ringWidth: 1.0,  beam: 0.35, inflow: 0, breathMs: 2000 },
  error:        { lens: 0.90, size: 1.00, drag: 0.6, osc: 0.20, ring: 0.45, ringWidth: 1.0,  beam: 0.10, inflow: 0, breathMs: 5600 },
  /* v6.8.5 M9 — ambient listening: calmer and wider than live listening; a slow, broad breath says "I can hear you
     if you call me", not "I am taking this down". */
  ambient:      { lens: 1.02, size: 1.03, drag: 0.8, osc: 0.10, ring: 1.24, ringWidth: 1.4,  beam: 0.06, inflow: 0.35, breathMs: 7400 },
  /* v6.8.6.1 Gate D — scribing: TIA is taking minutes. Quieter than ambient and clearly not deliberating: a very slow,
     shallow breath, almost no drag, oscillation, beam or inflow, a slim ring in its own tint. Drawn at the resting
     cadence (the owner's rest fps), static under reduced motion. A 12 fps cap read as chunky on the owner's Mac. */
  scribing:     { lens: 1.01, size: 1.00, drag: 0.6, osc: 0.03, ring: 1.08, ringWidth: 0.9,  beam: 0.03, inflow: 0.1,  breathMs: 9600 },
  /* v6.8.8.10 s5 (Gate C, Ty 12-21 locked: Measured pacing, Pronounced cascade): a document tool is running. The horizon
     breathes with the web's two phases (the word, then the cascade: one breath ~ one phase pair, 5.4 s), a warm steady ring
     and a gentle beam; clearly work, quieter than processing. */
  'document-edit': { lens: 1.08, size: 1.03, drag: 1.3, osc: 0.12, ring: 1.14, ringWidth: 1.15, beam: 0.42, inflow: 0.15, breathMs: 5400 },
  /* v6.8.8.14 s2 (Gate 0.4): she answers his iPhone. One breath to two beams of the bars (mobileWork.ts BEAM_CYCLE_S), an even ring, no pull: she is
     sending, not thinking. */
  'remote-mobile': { lens: 1.05, size: 1.02, drag: 1.1, osc: 0.08, ring: 1.2, ringWidth: 1.1, beam: 0.3, inflow: 0, breathMs: 3600 },
  /* v6.8.8.11 s2 (Gate A, Ty 12-22 locked): her background work. Dreaming: the slowest breath she has, a wide dim ring, almost
     no pull. Check-up running: even and watchful, a steady beam in step with the sweep. Handover note: near rest, a soft
     inward draw, as if gathering. */
  dreaming:          { lens: 1.03, size: 1.02, drag: 0.5, osc: 0.03, ring: 0.82, ringWidth: 1.5,  beam: 0.04, inflow: 0.05, breathMs: 11200 },
  // v6.8.8.11 s3 (Gate 0.1): both rings brighter and wider; the note's breath is its lobe's (4.2 s), and it gathers more.
  'checkup-running': { lens: 1.06, size: 1.02, drag: 1.2, osc: 0.08, ring: 1.30, ringWidth: 1.15, beam: 0.85, inflow: 0,    breathMs: 3200 },
  'handover-note':   { lens: 1.04, size: 1.01, drag: 0.9, osc: 0.05, ring: 1.28, ringWidth: 1.25, beam: 0.16, inflow: 0.55, breathMs: 4200 },
});
/** v6.8.8.10 s5 (Gate C): the Document work tint (warm parchment gold, distinct from speaking amber and scribing rose). */
export const DOCUMENT_TINT: [number, number, number] = [1.0, 0.82, 0.52];
/** v6.8.8.14 s2 (Gate 0.4): the phone's tint, between the bars' cyan and blue-violet. */
export const MOBILE_TINT: [number, number, number] = [0.34, 0.68, 1];
/** v6.8.8.11 s2 (Gate A): the background work's tints (backgroundLook.ts BACKGROUND_COLOR; a test keeps them equal). */
export const BACKGROUND_TINT: Readonly<Record<'dreaming' | 'checkup-running' | 'handover-note', [number, number, number]>> = Object.freeze({ dreaming: [0.62, 0.45, 1], 'checkup-running': [0.18, 0.92, 0.54], 'handover-note': [1, 0.6, 0.16] });
/** v6.8.6.1 — the scribing tint (a soft rose, distinct from listening red, ambient teal, deliberating blue, speaking amber). */
export const SCRIBING_TINT: [number, number, number] = [0.94, 0.58, 0.82];

/** 15% toward the core colour TaiScene already uses for the state (taiScene.ts `rc`). */
/** v6.8.5.3 Gate E reissue (E): ambient listening whose microphone is actually capturing ("hot"). Armed ambient with the
 *  microphone off is not hot; live conversational listening (not ambient) is not ambient. Presentation only. */
export const ambientHot = (state: HorizonState, micOn: boolean) => state === 'ambient' && micOn;
/** v6.8.6 Gate C (hot-mic precedence) — live listening's microphone is still capturing while TIA transcribes, processes,
 *  deliberates, speaks or is interrupted. Those states keep their own tint and motion; this restrained marker (the same
 *  12 o'clock dot as ambient's, without ambient's red ring) shows the microphone is live. Pure listening keeps its look;
 *  ambient is unchanged (ambientHot). */
export const liveMicMarker = (state: HorizonState, micOn: boolean) => micOn && state !== 'rest' && state !== 'listening' && state !== 'ambient';
export function ringTint(state: HorizonState, micOn: boolean): [number, number, number] {
  // Ambient armed with the microphone off keeps its calm teal. A HOT ambient microphone is shown by the ring itself (a
  // restrained red ring and a 12 o'clock dot, shader `u_hot`); the core stays calm (TaiCompanion), unlike live listening.
  // v6.8.6: the live microphone's red applies only to listening (and rest); every other state shows its own tint.
  const rc: [number, number, number] = state === 'ambient' ? [0.25, 0.95, 0.72] : state === 'scribing' ? SCRIBING_TINT : state === 'document-edit' ? DOCUMENT_TINT /* s5 (Gate C) */ : state === 'remote-mobile' ? MOBILE_TINT : state in BACKGROUND_TINT ? BACKGROUND_TINT[state as keyof typeof BACKGROUND_TINT] /* v6.8.8.11 s2 */ : micOn && (state === 'listening' || state === 'rest') ? [1, 0.04, 0.09] : state === 'speaking' ? [1, 0.72, 0.2]
    : state === 'deliberating' ? [0.28, 0.66, 1] : state === 'processing' ? [0.75, 0.4, 1] : state === 'transcribing' ? [0.2, 1, 0.85]
    : state === 'interrupted' ? [1, 0.48, 0.15] : state === 'error' ? [0.4, 0.42, 0.48] : [0.42, 0.62, 1];
  return [0.85 + rc[0] * 0.15, 0.85 + rc[1] * 0.15, 0.85 + rc[2] * 0.15];
}

/** Per vision stage: lens presence and rack-focus error (camera), frame presence and sweep speed (screen). The shutter
 *  is not here: it fires only when a capture has actually come back (capturing → holding).
 *  v6.8.5.3 Gate E (owner direction): TIA herself is the lens. No hardware is drawn over her core: the photon ring tightens
 *  and goes crisp, the honeycomb around her is soft while she is still finding the subject (`defocus`) and snaps sharp on
 *  the real shutter, and while Qwen examines the still she makes only tiny, slow focus corrections. The screen frame and
 *  sweep values are the owner-accepted v6.8.5.1 ones, unchanged. */
/** The ring tightens this much while a camera look is present, and contracts this much more for the real shutter. */
export const LENS_TIGHTEN = 0.03, SHUTTER_CONTRACT = 0.05;
/** Shutter timing: the ring contracts over ~90 ms, then releases; the flash decays with it. */
export const SHUTTER_IN_MS = 90, SHUTTER_OUT_MS = 160;
export const VISION_PROFILES: Readonly<Record<HorizonVisionStage, { aperture: number; defocus: number; frame: number; sweep: number; focus: number }>> = Object.freeze({
  none:       { aperture: 0,    defocus: 0,    frame: 0,    sweep: 0,    focus: 0 },
  requested:  { aperture: 0.45, defocus: 0.6,  frame: 0.4,  sweep: 0,    focus: 0 },
  selecting:  { aperture: 0.6,  defocus: 0.75, frame: 0.6,  sweep: 0,    focus: 0 },
  capturing:  { aperture: 1,    defocus: 0.85, frame: 1,    sweep: 0,    focus: 1 },
  holding:    { aperture: 0.8,  defocus: 0,    frame: 0.7,  sweep: 0,    focus: 0 },
  armed:      { aperture: 0.8,  defocus: 0,    frame: 0.8,  sweep: 0,    focus: 0 },
  sending:    { aperture: 0.8,  defocus: 0,    frame: 0.8,  sweep: 0,    focus: 0 },
  examining:  { aperture: 1,    defocus: 0.04, frame: 1,    sweep: 0.45, focus: 1 },
  responding: { aperture: 0.55, defocus: 0,    frame: 0.5,  sweep: 0,    focus: 0 },
  done:       { aperture: 0,    defocus: 0,    frame: 0,    sweep: 0,    focus: 0 },
  refused:    { aperture: 0,    defocus: 0,    frame: 0,    sweep: 0,    focus: 0 },
  cancelled:  { aperture: 0,    defocus: 0,    frame: 0,    sweep: 0,    focus: 0 },
  failed:     { aperture: 0,    defocus: 0,    frame: 0,    sweep: 0,    focus: 0 },
});
/** v6.8.8.1 re-check (Ty, 11-24: "Mini TIA's orb itself morphs"). How far Mini takes the "reading my screen" shape: the
 *  full horizon's own box (horizonShader, u_scanDetail.x = the screen frame), 0 (her circle) to 1 (the box). Only a screen
 *  look (a scan is one: deskScan SCAN_VISION) morphs her; the camera and desk looks keep their own marks. */
export function lookMorph(kind: HorizonVisionKind, stage: HorizonVisionStage): number { return kind === 'screen' ? VISION_PROFILES[stage].frame : 0; }


interface Published {
  mode: HorizonMode; state: HorizonState; micOn: boolean; energy: number;
  reduced: boolean; dark: boolean; settings: HorizonSettings;
  visionKind: HorizonVisionKind; visionStage: HorizonVisionStage;
}
const pub: Published = { mode: 'closed', state: 'rest', micOn: false, energy: 0, reduced: false, dark: false, settings: { ...HORIZON_DEFAULTS }, visionKind: null, visionStage: 'none' };
let source: HorizonSource | null = null;
let transitioning = false;
let tracked: Animation | null = null;
let endTransition: (() => void) | null = null;
function clearTransition(): void {
  if (tracked && endTransition) { tracked.removeEventListener('finish', endTransition); tracked.removeEventListener('cancel', endTransition); }
  tracked = null; endTransition = null; transitioning = false;
}
/* v6.8.5.3 Gate D — the Hex Tunnel. One run at a time: a new one replaces the old (no stacked effects). Duration and
   shape are read from the settings every frame; `hold` may extend it by at most 250 ms while a destination settles. */
export type TunnelKind = 'quick' | 'ask';
interface TunnelRun { id: number; kind: TunnelKind; startedAt: number | null; holdMs: number; preview: boolean; arrive: boolean }
let tunnelRun: TunnelRun | null = null, tunnelSeq = 0;
export const TUNNEL_MAX_HOLD_MS = 250;
let drawable = false;
let dirty = true;
const listeners = new Set<() => void>();
const markListeners = new Set<(s: number) => void>();
const notify = () => { for (const fn of listeners) fn(); };

/** His Horizon size setting (v6.9 s4: First Light ends on her horizon as it is). */
export const horizonSizeNow = (): number => pub.settings.size;
export function subscribeHorizon(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function subscribeMarks(fn: (s: number) => void): () => void { markListeners.add(fn); return () => { markListeners.delete(fn); }; }

interface Ripple { x: number; y: number; t0: number; s: number; kind: 0 | 1 }
const sim = {
  on: 0, lastMs: -1, time: 0, prof: { ...STATE_PROFILES.rest } as StateProfile, dark: 0, ringF: 1,
  anchor: null as HorizonAnchor | null, stage: null as HorizonRect | null,
  px: NaN, py: NaN, vx: 0, vy: 0, moving: false, peak: 0, ripples: [] as Ripple[], level: 0, flash: 0,
  breathT0: 0, breathMs: STATE_PROFILES.rest.breathMs,
  aperture: 0, defocus: 0, shutterAt: -1e9, frame: 0, sweep: 0, sweepRate: 0, focus: 0, shutter: 0, lastVisionStage: 'none' as HorizonVisionStage, visionAt: 0, lastVisionKind: null as HorizonVisionKind, hot: 0, mic: 0,
  /* v6.8.5.3 Gate S — smoothed energy and CPU-integrated phases. `sin(time * speed)` with a changing speed jumps the
     phase by elapsed × Δspeed (worse with uptime); integrating dt × speed keeps every frame-to-frame step small. */
  E: 0, oscPhase: 0, beamPhase: 0,
  /* v6.8.5.3 Gate D — tunnel envelope, CPU-integrated inward travel, and the one arrival reaction. */
  tunnelA: 0, tunnelFlow: 0, tunnelT: 0, arrival: 0, tunnelMouth: 0, tunnelExit: 0, miniHold: 0,
};

export const horizon = {
  attach(src: HorizonSource): () => void {
    source = src; dirty = true; notify();
    return () => { if (source === src) { source = null; pub.mode = 'closed'; clearTransition(); sim.on = 0; sim.anchor = null; sim.lastMs = -1; sim.ripples = []; dirty = true; notify(); } };
  },
  publish(p: Partial<Omit<Published, 'settings'>> & { settings?: Partial<HorizonSettings> }): void {
    let changed = false;
    const rec = pub as unknown as Record<string, unknown>;
    for (const [k, v] of Object.entries(p)) {
      if (k === 'settings') continue;
      // Energy is sampled per frame; it changes no geometry, so it never re-measures the anchor or wakes listeners.
      if (rec[k] !== v) { rec[k] = v; if (k !== 'energy') changed = true; }
    }
    if (p.settings) for (const [k, v] of Object.entries(p.settings)) {
      const s = pub.settings as unknown as Record<string, unknown>;
      if (s[k] !== v) { s[k] = v; changed = true; }
    }
    if (changed) { dirty = true; notify(); }
  },
  invalidate(): void { dirty = true; notify(); },
  /** A real playback progress receipt (a newly heard word). Ring first; external ripples are light only. */
  mark(strength = 0.6): void {
    if (pub.reduced || !pub.settings.enabled) return;
    sim.flash = Math.max(sim.flash, Math.min(1, strength));
    for (const fn of markListeners) fn(strength);
    if (pub.mode === 'full' && pub.settings.speechRipples > 0 && sim.anchor) {
      pushRipple(sim.anchor.x, sim.anchor.y, Math.min(0.999, strength * pub.settings.speechRipples), 1);
    }
    dirty = true;
  },
  /** Wrap TaiCompanion's existing FLIP animation. Warp fires only while it runs. */
  trackTransition(anim: Animation | null | undefined): void {
    clearTransition();
    if (!anim) { dirty = true; notify(); return; }
    tracked = anim; transitioning = true; dirty = true; notify();
    const done = () => { if (tracked !== anim) return; clearTransition(); dirty = true; notify(); };
    endTransition = done;
    anim.addEventListener('finish', done, { once: true });
    anim.addEventListener('cancel', done, { once: true });
  },
  /** v6.8.5.3 Gate D — open the Hex Tunnel around TAI's real position (`quick`: menu/manual, `ask`: TAI-requested).
   *  Visual only: it routes, spends and captures nothing. Reduced motion: no tunnel (the host crossfades). Returns its id. */
  tunnel(kind: TunnelKind = 'quick', opts: { preview?: boolean } = {}): number {
    const id = ++tunnelSeq;
    if (!tunnelRun) sim.tunnelFlow = 0;            // a fresh passage; a replacing run continues the same travel
    tunnelRun = pub.reduced ? null : { id, kind, startedAt: null, holdMs: 0, preview: !!opts.preview, arrive: false };
    dirty = true; notify(); return id;
  },
  /** The destination is not ready yet: extend this run, at most TUNNEL_MAX_HOLD_MS in total. */
  tunnelHold(id: number, ms: number): void { if (tunnelRun?.id === id) tunnelRun.holdMs = Math.min(TUNNEL_MAX_HOLD_MS, tunnelRun.holdMs + Math.max(0, ms)); },
  /** Navigation really committed: one restrained arrival reaction, as the destination emerges (the end of this run, or
   *  now if it already ended). A failed or superseded one gets none. */
  tunnelArrive(id: number, ok: boolean): void {
    if (!ok || id !== tunnelSeq || pub.reduced) return;
    if (tunnelRun?.id === id) tunnelRun.arrive = true; else { sim.arrival = 1; dirty = true; notify(); }
  },
  tunnelCancel(id?: number): void { if (tunnelRun && (id === undefined || tunnelRun.id === id)) { tunnelRun = null; dirty = true; notify(); } },
  get tunnelActive(): boolean { return !!tunnelRun; },
  /** The running tunnel's kind ('quick' menu/manual, 'ask' TAI-requested), or null. */
  get tunnelKind(): TunnelKind | null { return tunnelRun?.kind ?? null; },
  /** The horizon canvas reports whether it can draw (mounted, shader built, context not lost). */
  setDrawable(ok: boolean): void { if (drawable !== ok) { drawable = ok; if (!ok) tunnelRun = null; dirty = true; notify(); } },
  /** v6.8.5.3 Gate D2 — can a navigation play the Hex Tunnel right now? TAI open (Full or Mini), the horizon enabled and
   *  drawable, motion allowed. Otherwise the host uses the short accessible crossfade. */
  get passageAvailable(): boolean {
    const S = pub.settings;
    return !!source && drawable && !pub.reduced && S.enabled && S.opacity > 0 && S.intensity > 0 && (pub.mode === 'full' || pub.mode === 'minimized');
  },
  get state(): Readonly<Published> { return pub; },
  get transitioning(): boolean { return transitioning; },
  get attached(): boolean { return !!source; },
  /** Live anchor for event-driven readers (the dock ring). */
  anchor(): HorizonAnchor | null { return source?.anchor() ?? null; },
};

function pushRipple(x: number, y: number, s: number, kind: 0 | 1) {
  if (s <= 0.01) return;
  sim.ripples.push({ x, y, t0: sim.time, s, kind });
  if (sim.ripples.length > 4) sim.ripples.shift();
}

/** Breath level 0..1 in step for the canvas and the dock ring (same period, same phase). */
export function breathLevel(now: number): number {
  const p = STATE_PROFILES[pub.state].breathMs;
  if (p !== sim.breathMs) {
    // keep phase continuous across a period change
    const ph = ((now - sim.breathT0) / sim.breathMs) % 1;
    sim.breathMs = p; sim.breathT0 = now - ph * p;
  }
  if (pub.reduced) return 0.5;
  return 0.5 + 0.5 * Math.cos((2 * Math.PI * (now - sim.breathT0)) / sim.breathMs);
}
export function breathClock(): { t0: number; periodMs: number } { return { t0: sim.breathT0, periodMs: sim.breathMs }; }

/* ── canvas side ────────────────────────────────────────────────────────── */

export interface HorizonUniforms {
  c: [number, number]; rh: number; win: [number, number]; on: number; lens: number; depth: number; blackPoint: number; restExterior: number;
  ring: number; ringW: number; drag: number; osc: number; beam: number; inflow: number; time: number;
  /** v6.8.5.3 Gate S — integrated swirl/beam phases (radians, wrapped); the shader reads these, not time × speed. */
  oscPhase: number; beamPhase: number;
  energy: number; dark: number; opacity: number; dir: [number, number]; stretch: number;
  rip: Float32Array; ripGain: [number, number]; breath: number; breathV: number; ringTint: [number, number, number];
  /** Stage left/right edges and taper width; ±1e6 in transit (V2's full warp). */
  stage: [number, number, number];
  /** Camera look (v6.8.5.3 Gate E — TIA is the lens): [presence, photon-ring scale (1 = resting; tightens, contracts for the
   *  real shutter), shutter flash]; screen look: [presence, sweep position 0–1, sweep strength]. */
  aperture: [number, number, number];
  /** v6.8.5.3 Gate E reissue (E) — ambient microphone actually capturing: 0..1 (eased; immediate under reduced motion). */
  hot: number;
  /** v6.8.6 — the live microphone marker (12 o'clock dot only), 0..1. */
  mic: number;
  scan: [number, number, number];
  /** Rack-focus error 0..1 (camera), shutter pulse, one-shot camera request (the sensor tally), kind (camera=1/screen=2). */
  sight: [number, number, number, number];
  /** Frame morph, schematic region reveal, attention phase, actual examination activity. */
  scanDetail: [number, number, number, number];
  /** v6.8.5.3 Gate D — Hex Tunnel: presence, travel (cells), rotational shear, glow. */
  tunnel: [number, number, number, number];
  /** Mouth radius and exit radius (CSS px), perspective exponent, isotropic radius r0 (CSS px). */
  tunnelB: [number, number, number, number];
  /** The resting window radii (lens and line style), unchanged by the tunnel's grown window. */
  win0: [number, number];
}
export interface HorizonFrame {
  u: HorizonUniforms;
  /** Draw at all? False once fully faded out (mini settled, closed, expanded, disabled). */
  active: boolean;
  /** Lattice drawn (full or in transit) → the Living Surface hole is needed. */
  lattice: boolean;
  targetFps: number;
  bounds: { x: number; y: number; w: number; h: number };
  settled: boolean;
  /** v6.8.5.3 Gate D2 — while a tunnel runs: its centre, the radius inside which the workspace is fully shown (TAI's
   *  disc, then the emerging destination) and the mouth radius. The host dims the workspace between the two. */
  passage: { x: number; y: number; inner: number; mouth: number } | null;
}

const ease = (c: number, t: number, r: number, dt: number) => c + (t - c) * (1 - Math.exp(-r * dt));
const smooth01 = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const KEYS: (keyof StateProfile)[] = ['lens', 'size', 'drag', 'osc', 'ring', 'ringWidth', 'beam', 'inflow'];

/** v6.8.6.3 Stage 3 U.4: where the photon ring is on screen (CSS px, viewport), from the last drawn frame; null when the
 *  horizon is not drawn in full (Mini, reduced/static rendering, off). Read-only presentation geometry. */
let lastRing: { cx: number; cy: number; rh: number } | null = null;
export const horizonRingGeometry = () => lastRing;
/** v6.8.8.7 s5 (U4): Calm motion or the system's reduced-motion setting: what moves on her is still. */
export const horizonStill = () => pub.reduced;
export function horizonFrame(now: number): HorizonFrame {
  const dt = sim.lastMs < 0 ? 0 : Math.min(0.05, Math.max(0, (now - sim.lastMs) / 1000));
  sim.lastMs = now;
  const S = pub.settings, rm = pub.reduced;
  if (dirty || transitioning || !sim.anchor) { sim.anchor = source?.anchor() ?? null; sim.stage = source?.stage() ?? null; }
  dirty = false;
  const a = sim.anchor;
  sim.time += dt * (rm ? 0 : 1);

  // Lattice presence: full mode, or carried along while a FLIP is genuinely running.
  // v6.8.5.3 Gate D — the Hex Tunnel. Shape and travel advance here from the LIVE settings (sliders apply to a running
  // tunnel). The passage's mouth opens from the photon ring outward over the first third; travel accelerates (the
  // acceleration slider sets how late and how hard), then eases; from 56 % the destination emerges from the ring outward
  // until it covers the screen, so the run ends on the flat lattice. A newer run replaces this one; reduced motion never
  // starts one.
  let tunnelOn = false, tunnelTwist = 0, tunnelGlow = 0, mouthP = 0, exitP = 0;
  if (tunnelRun && rm) tunnelRun = null;
  if (tunnelRun) {
    if (tunnelRun.startedAt === null) tunnelRun.startedAt = now;
    const total = (tunnelRun.kind === 'ask' ? S.tunnelAskMs : S.tunnelQuickMs) + tunnelRun.holdMs;
    const t = Math.min(1, (now - tunnelRun.startedAt) / Math.max(120, total));
    sim.tunnelA = smooth01(t / 0.05); sim.tunnelT = t;
    mouthP = 1 - Math.pow(1 - Math.min(1, t / 0.4), 2.2);
    exitP = smooth01((t - 0.56) / 0.44);
    const accel = Math.max(0, S.tunnelAccel);
    const speed = (8 + 10 * accel) * Math.pow(smooth01(t / 0.62), 1 + 2 * accel) * (1 - 0.8 * smooth01((t - 0.62) / 0.38));
    sim.tunnelFlow += dt * speed * (1000 / Math.max(120, total)) * 0.5;   // same travel whatever the duration
    tunnelTwist = Math.max(0, S.tunnelShear) * 0.6 * Math.sin(Math.PI * t);
    tunnelGlow = Math.max(0, S.tunnelGlow);
    tunnelOn = true;
    if (t >= 1) { if (tunnelRun.arrive) sim.arrival = 1; tunnelRun = null; sim.tunnelA = 0; tunnelOn = false; }
  } else sim.tunnelA = 0;
  sim.arrival = Math.max(0, sim.arrival - dt * 2.2);
  const onT = source && S.enabled && S.opacity > 0 && S.intensity > 0 && a && (pub.mode === 'full' || ((transitioning || tunnelOn) && pub.mode === 'minimized')) ? 1 : 0;
  // A tunnel in Mini lights the lattice at once (it is the passage, not a fade-in); the minimize/restore FLIP keeps its ease.
  // v6.8.5.3 (D2 finding 2) — in Mini the horizon's own disc, ring and lens exist only while a real FLIP flies the orb
  // (miniHold), easing off just after it lands. A mode change WITHOUT a FLIP (leaving Test Lab docks TAI) used to fade the
  // full horizon out around the dock for ~1.5 s — a delayed second "arrival", tinted by the ring colour (red-pink with the
  // mic on). Now nothing of the full horizon is drawn at the dock, and the remaining flat lattice fades in ~250 ms.
  sim.miniHold = transitioning ? 1 : rm ? 0 : Math.max(0, sim.miniHold - dt * 4);
  const miniFast = pub.mode === 'minimized' && !transitioning;
  sim.on = rm || pub.mode === 'expanded' || pub.mode === 'closed' ? onT : ease(sim.on, onT, onT ? (tunnelOn ? 30 : 4) : miniFast ? 12 : 2.6, dt);
  if (Math.abs(sim.on - onT) < 0.003) sim.on = onT;
  const darkT = pub.dark ? 1 : 0;
  sim.dark = ease(sim.dark, darkT, 5, dt); if (Math.abs(sim.dark - darkT) < 0.003) sim.dark = darkT;
  const target = STATE_PROFILES[pub.state];
  let profDelta = 0;
  for (const k of KEYS) {
    sim.prof[k] = rm ? target[k] : ease(sim.prof[k], target[k], 3, dt);
    if (Math.abs(sim.prof[k] - target[k]) < 0.002) sim.prof[k] = target[k];
    profDelta = Math.max(profDelta, Math.abs(sim.prof[k] - target[k]));
  }

  // Velocity → V2 warp (stretch, lag, drag, departure + arrival ripples), only during the real FLIP.
  let speed: number;
  if (a && transitioning && !rm && dt > 0 && Number.isFinite(sim.px)) {
    sim.vx = ease(sim.vx, (a.x - sim.px) / dt, 14, dt);
    sim.vy = ease(sim.vy, (a.y - sim.py) / dt, 14, dt);
    speed = Math.hypot(sim.vx, sim.vy);
    if (!sim.moving && speed > 300) { sim.moving = true; sim.peak = speed; pushRipple(sim.px, sim.py, Math.min(0.999, 0.5 * S.warp), 0); }
    else if (sim.moving) sim.peak = Math.max(sim.peak, speed);
  } else { sim.vx = ease(sim.vx, 0, 10, dt); sim.vy = ease(sim.vy, 0, 10, dt); speed = Math.hypot(sim.vx, sim.vy); }
  if (sim.moving && (!transitioning || speed < 40)) {
    sim.moving = false;
    if (a) pushRipple(a.x, a.y, Math.min(0.999, Math.min(1, sim.peak / 1600) * S.warp), 0);
  }
  if (a) { sim.px = a.x; sim.py = a.y; }

  // Speaking baseline is a state accent, not audio amplitude; additional flashes are real playback marks only.
  sim.flash = Math.max(0, sim.flash - dt * 2.6);
  sim.level = ease(sim.level, pub.state === 'speaking' ? Math.max(0.25, sim.flash) : 0, 14, dt);
  if (rm) sim.ripples = [];
  sim.ripples = sim.ripples.filter(r => sim.time - r.t0 < 2.2);
  sim.ringF = ease(sim.ringF, S.enabled ? 1 : 0, 5, dt);

  // v6.8.5.1 vision: ease toward the stage's profile; the shutter flashes only once a capture has come back.
  const vk = pub.visionKind, vs = vk ? pub.visionStage : 'none', vp = VISION_PROFILES[vs];
  if (sim.lastVisionStage === 'capturing' && vs === 'holding' && vk === 'camera' && !rm) { sim.shutter = 1; sim.shutterAt = now; }
  if (sim.lastVisionStage !== vs || pub.visionKind && pub.visionKind !== sim.lastVisionKind) sim.visionAt = now;
  sim.lastVisionStage = vs; if (pub.visionKind) sim.lastVisionKind = pub.visionKind;
  const visionAge = Math.max(0, (now - sim.visionAt) / 1000);
  // Bounded, damped focus hunting while the subject is found (no invented lock before the capture returns), and tiny,
  // slow, infrequent corrections while Qwen examines the still. Never a large or continuous open/close cycle.
  const focusHunt = rm || vk !== 'camera' ? 0 : vs === 'capturing' ? 0.12 * Math.exp(-visionAge * 1.4) * Math.sin(visionAge * 5)
    : vs === 'examining' ? 0.05 * Math.max(0, Math.sin(visionAge * 0.9)) ** 3 : 0;
  const apT = vk === 'camera' ? vp.aperture : 0, frT = vk === 'screen' || vk === 'desk' ? vp.frame : 0;
  const vease = (c: number, t: number, r: number) => { const n = rm ? t : ease(c, t, r, dt); return Math.abs(n - t) < 0.003 ? t : n; };
  sim.aperture = vease(sim.aperture, apT, vs === 'capturing' ? 9 : 4);
  // Rack focus: soften while hunting, SNAP sharp on the real shutter (holding), ease otherwise. Reduced motion: always sharp.
  const dfT = rm || vk !== 'camera' ? 0 : Math.min(1, Math.max(0, vp.defocus + focusHunt));
  sim.defocus = vease(sim.defocus, dfT, vs === 'holding' ? 22 : dfT > sim.defocus ? 5 : 8);
  sim.frame = vease(sim.frame, frT, 4);
  sim.focus = vease(sim.focus, vk ? vp.focus : 0, 3);
  sim.sweepRate = rm || (vk !== 'screen' && vk !== 'desk') ? 0 : vp.sweep;
  sim.sweep = sim.sweepRate > 0 ? (sim.sweep + dt * sim.sweepRate * 0.6) % 1 : sim.sweep;
  sim.shutter = Math.max(0, sim.shutter - dt * 9);   // a short flash (~110 ms)
  // The real shutter: one brief contraction of the photon ring (SHUTTER_CONTRACT over ~90 ms), then release.
  const sAge = now - sim.shutterAt;
  const shutterPulse = rm ? 0 : sAge < 0 ? 0 : sAge < SHUTTER_IN_MS ? smooth01(sAge / SHUTTER_IN_MS) : 1 - smooth01((sAge - SHUTTER_IN_MS) / SHUTTER_OUT_MS);

  // Ambient hot microphone: on quickly, and OFF promptly when capture stops (never lingers past the real microphone).
  const hotT = ambientHot(pub.state, pub.micOn) ? 1 : 0;
  sim.hot = rm ? hotT : Math.abs(sim.hot - hotT) < 0.01 ? hotT : ease(sim.hot, hotT, hotT > sim.hot ? 8 : 16, dt);
  // v6.8.6: the live microphone marker (dot only) follows the real capture just as promptly.
  const micT = liveMicMarker(pub.state, pub.micOn) ? 1 : 0;
  sim.mic = rm ? micT : Math.abs(sim.mic - micT) < 0.01 ? micT : ease(sim.mic, micT, micT > sim.mic ? 8 : 16, dt);
  const rawE = Math.min(1, Math.max(0, source?.energy?.() ?? pub.energy));
  sim.E = rm ? rawE : ease(sim.E, rawE, 10, dt);
  const I = Math.max(0, S.intensity), E = sim.E;
  const osc = sim.prof.osc + E * S.hexBreath * 0.8, beam = sim.prof.beam;
  if (!rm) { sim.oscPhase = (sim.oscPhase + dt * osc) % TAU; sim.beamPhase = (sim.beamPhase + dt * beam) % TAU; }
  const shell = a?.radius ?? 0;
  const rh = shell * GEOMETRY.horizonToShell * S.size * sim.prof.size * (1 + 0.03 * E + 0.012 * sim.level);
  const stretch = rm ? 0 : Math.min(0.45, speed / 2500);
  const dir: [number, number] = speed > 1 ? [sim.vx / speed, sim.vy / speed] : [1, 0];
  const lag = rm ? 0 : Math.min(rh * 0.35, speed * 0.035);
  const cx = (a?.x ?? -1e5) - dir[0] * lag, cy = (a?.y ?? -1e5) - dir[1] * lag;

  // Window: V2's circle (2.6 Rh), only flattened vertically if the viewport is short. Distortion
  // inside it is tapered to zero at the stage frame's left/right edges (shader `u_stage`), so the
  // rails only ever show the backdrop's own undistorted lattice. In transit the taper is off: the
  // minimize/restore warp travels with TAI, as in V2.
  const st = sim.stage;
  // During a tunnel the window grows with its envelope to cover the whole viewport (the Surface Field hole follows, so the
  // passage owns the screen), the stage taper is off, and the scissor covers everything; all of it returns on settle.
  const reach = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) * 1.08;
  const wx0 = rh * GEOMETRY.windowToHorizon;
  const wy0 = Math.max(rh * 1.3, Math.min(wx0, Math.max(cy, innerHeight - cy)));
  // The resting window keeps the lens and line style (u_win0), so growing it changes no resting pixel.
  const grow = tunnelOn ? 1 : 0;
  const wx = wx0 + (Math.max(reach, wx0) - wx0) * grow, wy = wy0 + (Math.max(reach, wy0) - wy0) * grow;
  sim.tunnelMouth = tunnelOn ? rh + (reach - rh) * mouthP : 0;
  sim.tunnelExit = tunnelOn && exitP > 0 ? rh + (reach * 1.04 - rh) * exitP : 0;
  const stage: [number, number, number] = st && !transitioning && pub.mode === 'full'
    ? [st.x, st.x + st.w, Math.max(40, rh * 0.45)] : [-1e6, 1e6, 1];

  // Mini not flying (resting, docking without a FLIP, or in a tunnel): the orb keeps its own ring and core, so the horizon
  // draws only the lattice/passage around it — no second disc, ring or lens under the Mini orb.
  const miniKeep = pub.mode === 'minimized' ? sim.miniHold : 1;
  const rip = new Float32Array(16);
  sim.ripples.forEach((r, i) => rip.set([r.x, r.y, sim.time - r.t0, r.kind + Math.min(0.999, r.s)], i * 4));

  lastRing = sim.on > 0.05 && pub.mode === 'full' ? { cx, cy, rh } : null;   // v6.8.6.3 U.4: for the remote glyph overlay
  const u: HorizonUniforms = {
    c: [cx, cy], rh, win: [wx, wy], on: sim.on,
    lens: S.bend * I * sim.prof.lens * (1 + 0.1 * E) * sim.on * miniKeep,
    depth: Math.min(1, S.depth * Math.min(I, 1.25)) * miniKeep,
    blackPoint: Math.min(1,Math.max(0,S.blackPoint)), restExterior: pub.state === 'rest' && !transitioning ? 1 : 0,
    ring: miniKeep * sim.ringF * sim.prof.ring * (0.85 + 0.4 * E) * Math.min(1, I * 1.2) * S.ring + 0.6 * sim.level + 0.45 * sim.arrival,
    ringW: sim.prof.ringWidth * (1 + 0.5 * sim.level),
    drag: S.drag * I * sim.prof.drag + Math.min(speed / 1500, 1) * 0.6 * S.warp,
    osc, beam, inflow: sim.prof.inflow, oscPhase: sim.oscPhase, beamPhase: sim.beamPhase,
    time: sim.time, energy: E, dark: sim.dark, opacity: Math.min(1, Math.max(0, S.opacity)),
    dir, stretch, rip, ripGain: [18, 0.6], breath: S.hexBreath, breathV: breathLevel(now),
    ringTint: ringTint(pub.state, pub.micOn), stage,
    aperture: [sim.aperture * sim.on, 1 - LENS_TIGHTEN * sim.aperture - SHUTTER_CONTRACT * shutterPulse, sim.shutter * sim.on],
    hot: sim.hot * sim.on * miniKeep,
    mic: sim.mic * sim.on * miniKeep,
    scan: [sim.frame * sim.on, sim.sweep, sim.sweepRate > 0 ? sim.frame * sim.on : 0],
    sight: [sim.defocus * sim.aperture, shutterPulse, vk === 'camera' && vs === 'capturing' ? 1 : 0, sim.lastVisionKind === 'camera' ? 1 : sim.lastVisionKind === 'screen' ? 2 : sim.lastVisionKind === 'desk' ? 3 : 0],
    tunnel: [sim.tunnelA * sim.on, sim.tunnelFlow % (Math.sqrt(3) * 200), tunnelTwist, tunnelGlow],
    tunnelB: [sim.tunnelMouth, sim.tunnelExit, 0.12 + 0.78 * Math.max(0, S.tunnelDepth), Math.max(rh * 1.2, 0.42 * Math.min(innerWidth, innerHeight), 0.4 * reach)],
    win0: [wx0, wy0],
    scanDetail: [sim.frame, vs === 'examining' ? (rm ? 1 : Math.min(1, visionAge / 2.2)) : vs === 'responding' ? 1 : 0, rm ? 0 : visionAge, vs === 'examining' ? 1 : 0],
  };

  const visible = sim.on > 0.002 || onT === 1;
  const visionSettled = sim.aperture === apT && sim.frame === frT && sim.sweepRate === 0 && sim.shutter === 0 && shutterPulse <= 0 && sim.defocus === dfT && (vs !== 'capturing' || visionAge > 3 || rm)
    && (rm || vk !== 'camera' || vs !== 'examining');   // the slow refocus needs frames while Qwen examines
  const settled = sim.on === onT && sim.dark === darkT && profDelta < 0.002 && speed < 5 && sim.ripples.length === 0 && !transitioning && visionSettled && sim.hot === hotT && sim.mic === micT && !tunnelOn && sim.arrival === 0 && sim.miniHold === 0;
  // R1: compare 30/60 resting draw cadence with identical continuous simulation/shader sampling. Adaptive/reduced caps stay authoritative.
  const targetFps = !visible ? 0 : rm ? (settled ? 0 : 60) : (pub.state === 'scribing' || pub.state in BACKGROUND_TINT /* v6.8.8.11 s2: hours of sleep keep his resting cadence */) && !transitioning && !tunnelOn ? (S.restFps===30?30:60) : settled && pub.state === 'rest' && sim.level < 0.01 ? (S.restFps===30?30:60) : 60;
  const pad = Math.max(wx, wy) + Math.abs(lag);
  return {
    u, active: visible, lattice: visible, targetFps,
    bounds: { x: cx - pad, y: cy - pad, w: pad * 2, h: pad * 2 }, settled,
    passage: tunnelOn && sim.on > 0.01 ? { x: cx, y: cy, inner: Math.max(sim.tunnelExit, rh * 1.12), mouth: sim.tunnelMouth } : null,
  };
}

export function horizonDebug() {
  return { on: sim.on, anchor: sim.anchor && { ...sim.anchor }, stage: sim.stage && { ...sim.stage }, ripples: sim.ripples.length,
    transitioning, mode: pub.mode, state: pub.state, attached: !!source,
    // v6.8.6: what the renderer is showing now (read by the Gate S smoke check; no side effects).
    micOn: pub.micOn, hot: sim.hot, mic: sim.mic, breathMs: sim.breathMs, ringTint: ringTint(pub.state, pub.micOn), reduced: pub.reduced };
}
export function __resetHorizonForTests(): void {
  source = null; clearTransition(); dirty = true;
  Object.assign(pub, { mode: 'closed', state: 'rest', micOn: false, energy: 0, reduced: false, dark: false, settings: { ...HORIZON_DEFAULTS }, visionKind: null, visionStage: 'none' });
  Object.assign(sim, { on: 0, lastMs: -1, time: 0, prof: { ...STATE_PROFILES.rest }, dark: 0, ringF: 1, anchor: null, stage: null,
    px: NaN, py: NaN, vx: 0, vy: 0, moving: false, peak: 0, ripples: [], level: 0, flash: 0, breathT0: 0, breathMs: STATE_PROFILES.rest.breathMs,
    aperture: 0, defocus: 0, shutterAt: -1e9, frame: 0, sweep: 0, sweepRate: 0, focus: 0, shutter: 0, lastVisionStage: 'none', visionAt: 0, lastVisionKind: null, hot: 0, mic: 0,
    E: 0, oscPhase: 0, beamPhase: 0, tunnelA: 0, tunnelFlow: 0, tunnelT: 0, arrival: 0, tunnelMouth: 0, tunnelExit: 0, miniHold: 0 });
  tunnelRun = null; tunnelSeq = 0;
}
/** Test hook: start the horizon clock at an arbitrary uptime (phase continuity must not depend on it). */
export function __setHorizonTimeForTests(seconds: number): void { sim.time = seconds; }

/* ── v6.8.5.1 #57 — the companion's saved-appearance schema (pure; the host owns storage) ── */
export type TaiQualityChoice = 'auto' | 'high' | 'balanced' | 'low';
/** v6.8.5.1 #57 — the owner's chosen look, shared by mini and full TAI. Not adaptive quality, mode, session or authority. */
export interface TaiAppearance { quality: TaiQualityChoice; volatility: number; calm: boolean; horizon: HorizonSettings }
/** The ranges of this component's own controls (the launcher store keeps the same table; a test compares them). */
export const TAI_APPEARANCE_LIMITS = Object.freeze({
  volatility: [0, 1] as const,
  horizon: Object.freeze({ intensity: [0, 1.5], opacity: [0, 1], depth: [0, 1], blackPoint: [0, 1], speechRipples: [0, 1], warp: [0, 1], hexBreath: [0, 1], bend: [0, 1.6], size: [0.85, 1.3], drag: [0, 1.2], ring: [0, 1.5],
    tunnelQuickMs: [300, 900], tunnelAskMs: [400, 1400], tunnelDepth: [0, 1.5], tunnelAccel: [0, 1.5], tunnelShear: [0, 1.5], tunnelGlow: [0, 1.5],
    dreamShape: [0, 1], dreamChroma: [0, 1], dreamFade: [0, 1] } as const),
});
const QUALITY_CHOICES: readonly TaiQualityChoice[] = ['auto', 'high', 'balanced', 'low'];
/** A saved look made safe to apply: known, well-typed values clamped to the controls' ranges; anything else keeps the
 *  current value. Tolerates fields added or removed by other versions. */
export function sanitizeTaiAppearance(raw: unknown, base: TaiAppearance): TaiAppearance {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, h = (r.horizon && typeof r.horizon === 'object' ? r.horizon : {}) as Record<string, unknown>;
  const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
  const horizon = { ...base.horizon };
  if (typeof h.enabled === 'boolean') horizon.enabled = h.enabled;
  if (h.restFps === 30 || h.restFps === 60) horizon.restFps = h.restFps;
  for (const [k, range] of Object.entries(TAI_APPEARANCE_LIMITS.horizon) as Array<[keyof typeof TAI_APPEARANCE_LIMITS.horizon, readonly [number, number]]>) { const v = h[k]; if (fin(v)) horizon[k] = clamp(v, range); }
  return {
    quality: QUALITY_CHOICES.includes(r.quality as TaiQualityChoice) ? r.quality as TaiQualityChoice : base.quality,
    volatility: fin(r.volatility) ? clamp(r.volatility, TAI_APPEARANCE_LIMITS.volatility) : base.volatility,
    calm: typeof r.calm === 'boolean' ? r.calm : base.calm,
    horizon,
  };
}
export const sameAppearance = (a: TaiAppearance, b: TaiAppearance) => JSON.stringify(a) === JSON.stringify(b);

/* Dev builds only: the evidence harness (Playwright) previews the tunnel in Mini/Full contexts without navigation. */
if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) (globalThis as { __taiHorizon?: typeof horizon }).__taiHorizon = horizon;
