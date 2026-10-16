/* ── Surface tiers (v5.0) ─────────────────────────────────────────────────────
 *
 * The Surface field renders at one of three tiers, it demotes itself
 * automatically, and it always says which tier it is on and why.
 *
 * THE HONESTY REQUIREMENT IS THE POINT (C14). This project has an entire
 * HISTORY section about defaults that cannot be distinguished from real values:
 * `Math.max(240, wallW)` turning a missing measurement into a confident wrong
 * layout, an unknown model inheriting the quality tier's price, a registry
 * falling through to whichever branch happened to be last. A background effect
 * that quietly halves itself on a slow machine is the same bug wearing a nicer
 * coat — the user sees something subtly worse than what was designed and has no
 * way to learn that, or why. So: `DiagnosticsPanel` reads `describeTier()`, and
 * every demotion carries a plain-sentence reason.
 *
 * TIERS
 *   living  WebGL2. Full field: lattice, breathing, swirl, cursor light, ripples.
 *   lit     Canvas2D. Static lattice, cursor light, no per-frame warp.
 *   calm    No animation at all. A single lattice paint, hover as colour only.
 *
 * FOUR THINGS CAN DEMOTE, and three of them are not the user's doing:
 *
 *   1. capability   no WebGL2 → lit.  No canvas at all → calm.
 *   2. reduced      `prefers-reduced-motion` → calm, permanently, no override.
 *   3. watchdog     p95 frame cost over 2s exceeds budget → drop one tier and
 *                   REMEMBER IT. Re-testing every load would mean re-stuttering
 *                   every load.
 *   4. gpu          a local backend is generating → calm for the duration only,
 *                   never persisted.
 *
 * (4) IS THE ONE WORTH DEFENDING. ARCHITECTURE is explicit that this machine may
 * be holding twelve gigabytes of model weights on the GPU. Forge and unComfy are
 * competing for the same silicon this shader draws on, and a background
 * decoration must never take frames from the thing the user actually asked for.
 * The field stands down while a generation is in flight and comes back after.
 */

export type Tier = 'living' | 'lit' | 'calm';

export type TierReason =
  | 'best-available'
  | 'no-webgl2'
  | 'no-canvas'
  | 'reduced-motion'
  | 'frame-watchdog'
  | 'gpu-busy'
  | 'user-choice';

const ORDER: Tier[] = ['living', 'lit', 'calm'];
const rank = (t: Tier) => ORDER.indexOf(t);

/** Persisted so a machine that stuttered once does not stutter on every load. */
const FLOOR_KEY = 'locai-surface-floor';
/** Persisted user override from Diagnostics. Wins over everything but reduced motion. */
const CHOICE_KEY = 'locai-surface-choice';

const REASON_COPY: Record<TierReason, string> = {
  'best-available': 'running at the best tier this browser supports',
  'no-webgl2': 'WebGL2 unavailable in this browser',
  'no-canvas': 'no canvas rendering available',
  'reduced-motion': 'your system asks for reduced motion',
  'frame-watchdog': 'reduced automatically — frames were taking too long',
  'gpu-busy': 'a local generation is using the GPU',
  'user-choice': 'set by you in Diagnostics',
};

interface TierState {
  tier: Tier;
  reason: TierReason;
  /** The best tier the hardware could do, before any demotion. */
  ceiling: Tier;
  /** Rolling p95 frame cost in ms, or -1 before enough samples exist. */
  p95: number;
}

const state: TierState = { tier: 'calm', reason: 'best-available', ceiling: 'calm', p95: -1 };

let capability: Tier = 'calm';
let reduced = false;
let gpuBusy = false;
let initialised = false;

const listeners = new Set<() => void>();
function notify() { for (const fn of listeners) fn(); }

/** Diagnostics and any other readout subscribes here. */
export function subscribeTier(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function readStored(key: string): Tier | null {
  try {
    const v = localStorage.getItem(key);
    return v === 'living' || v === 'lit' || v === 'calm' ? v : null;
  } catch { return null; }
}
function writeStored(key: string, v: Tier | null) {
  try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v); } catch { /* private mode */ }
}

/**
 * What can this browser actually do?
 *
 * The probe context is created and immediately released. Safari has a hard
 * ceiling on live WebGL contexts (historically around sixteen) and we intend to
 * spend exactly one of them on the real field — so the detector must not sit on
 * a second. `loseContext()` returns it deterministically rather than waiting for
 * the collector to notice.
 */
function detectCapability(): Tier {
  if (typeof document === 'undefined') return 'calm';
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (gl) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return 'living';
    }
  } catch { /* fall through */ }
  try {
    const probe = document.createElement('canvas');
    if (probe.getContext('2d')) return 'lit';
  } catch { /* fall through */ }
  return 'calm';
}

function recompute() {
  // Reduced motion is absolute. It is an accessibility preference, not a
  // performance hint, so no stored choice may climb back over it.
  if (reduced) {
    apply('calm', 'reduced-motion');
    return;
  }
  if (gpuBusy) {
    apply('calm', 'gpu-busy');
    return;
  }
  const floor = readStored(FLOOR_KEY);
  const choice = readStored(CHOICE_KEY);

  let tier = capability;
  let reason: TierReason = capability === 'living' ? 'best-available'
    : capability === 'lit' ? 'no-webgl2' : 'no-canvas';

  if (floor && rank(floor) > rank(tier)) { tier = floor; reason = 'frame-watchdog'; }
  if (choice && rank(choice) > rank(tier)) { tier = choice; reason = 'user-choice'; }

  apply(tier, reason);
}

function apply(tier: Tier, reason: TierReason) {
  if (state.tier === tier && state.reason === reason) return;
  state.tier = tier;
  state.reason = reason;
  // Exposed as an attribute so CSS can respond without a React render — the
  // glass and nav rules use it to drop their own motion at `calm`.
  document.documentElement.setAttribute('data-surface', tier);
  notify();
}

export function initTier(): void {
  if (initialised) return;
  initialised = true;
  reduced = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  capability = detectCapability();
  state.ceiling = capability;

  // Honour a live change of the OS setting without a reload.
  try {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    mq.addEventListener('change', e => { reduced = e.matches; recompute(); });
  } catch { /* older Safari: addListener only. Not worth a shim. */ }

  window.addEventListener('locai-gpu-busy', (e: Event) => {
    setGpuBusy(!!(e as CustomEvent).detail);
  });

  recompute();
}

export function getTier(): Tier { return state.tier; }
export function getTierState(): Readonly<TierState> { return state; }

/**
 * Called when a local backend starts or finishes work. Not persisted: this is a
 * momentary condition, and writing it would leave the field permanently calm if
 * the app were closed mid-generation.
 */
export function setGpuBusy(busy: boolean): void {
  if (gpuBusy === busy) return;
  gpuBusy = busy;
  recompute();
}

/** Convenience for callers that would rather not import this module. */
export function announceGpuBusy(busy: boolean): void {
  window.dispatchEvent(new CustomEvent('locai-gpu-busy', { detail: busy }));
}

/** Diagnostics: let the user pin a tier, or clear both the pin and the floor. */
export function setUserTier(t: Tier | null): void {
  writeStored(CHOICE_KEY, t);
  if (t === null) writeStored(FLOOR_KEY, null);
  recompute();
}

// ── Frame-time watchdog ────────────────────────────────────────────────────
//
// Rolling window of frame costs. p95 rather than a mean, because a mean hides
// exactly the periodic hitches a person actually perceives as jank; and p95
// rather than a max, because one long frame during a route change is normal and
// should not cost anybody their animation.
//
// The budget is 12ms of OUR time — not total frame time. At 60Hz the browser
// has 16.7ms for everything, and this is a decoration.

const WINDOW_MS = 2000;
const BUDGET_MS = 12;
const MIN_SAMPLES = 45;

let framesDrawn = 0;
/** Frames actually rendered. A mounted canvas that never drew is a silent failure. */
export function getFramesDrawn(): number { return framesDrawn; }

let samples: number[] = [];
let sampleTimes: number[] = [];

export function feedFrameCost(ms: number): void {
  const now = performance.now();
  framesDrawn++;
  samples.push(ms);
  sampleTimes.push(now);

  // Drop anything older than the window. The two arrays stay in lockstep.
  let drop = 0;
  while (drop < sampleTimes.length && now - sampleTimes[drop] > WINDOW_MS) drop++;
  if (drop > 0) {
    samples = samples.slice(drop);
    sampleTimes = sampleTimes.slice(drop);
  }
  if (samples.length < MIN_SAMPLES) return;

  const sorted = [...samples].sort((a, b) => a - b);
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  state.p95 = p95;

  if (p95 > BUDGET_MS) {
    const next = ORDER[Math.min(ORDER.length - 1, rank(state.tier) + 1)];
    if (next !== state.tier) {
      writeStored(FLOOR_KEY, next);
      samples = []; sampleTimes = [];
      recompute();
    }
  }
}

/** Plain-sentence readout for `DiagnosticsPanel`. Never a bare enum. */
export function describeTier(): { label: string; detail: string; p95: string } {
  const label = state.tier === 'living' ? 'Living'
    : state.tier === 'lit' ? 'Lit' : 'Calm';
  return {
    label,
    detail: REASON_COPY[state.reason],
    p95: state.p95 < 0 ? 'not yet measured' : `${state.p95.toFixed(1)} ms`,
  };
}
