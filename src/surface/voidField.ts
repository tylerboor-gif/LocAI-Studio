/* ── The composer void (v6.8.5.2 Gate E) ─────────────────────────────────────────────────────────────
 *
 * ONE active composer opening, as viewport-aligned rounded-rectangle geometry, handed to the existing Surface Field. The
 * field shader (field.glsl.ts `warpAndPulse`) displaces its hex SAMPLE COORDINATES around this shape before the lattice is
 * evaluated, so the honeycomb itself bends into the opening. There is no second canvas, context, pass or per-pixel JS.
 *
 * Geometry changes only when the composer opens, closes, resizes, docks or moves (ResizeObserver, window resize/scroll):
 * never per keystroke or pointer move. The amount eases in when a composer claims the void and out when it releases it.
 *
 * v6.8.5.3 Gate P: the bend reaches about 2.5 cells beyond the edge with about 0.4 cell of inward pull (cell-relative,
 * voidLattice.ts cellRelativeVoid), so the honeycomb visibly rolls over 2–3 rows into the opening; it fades to zero with
 * zero slope at the outer edge. The TAI horizon and the Surface Field draw it with one shared envelope (voidGlsl.ts).
 * Living uses the shader's eased warp. Lit caches bounded displaced Canvas2D paths on layout changes, without a moving
 * field. Calm, reduced motion and GPU-busy use the static carved opening, reported honestly as `static`.
 */

export interface VoidGeometry { x: number; y: number; w: number; h: number; r: number }
export const VOID_ENVELOPE = Object.freeze({ bandPx: 85, pushPx: 14, maxBandPx: 96, maxPushPx: 18, emergeMs: 420 });
export type VoidRenderMode = 'live' | 'geometry' | 'static';

interface Claim { owner: symbol; geom: VoidGeometry; band: number; push: number }
const clampBand = (n: number) => Math.max(0, Math.min(VOID_ENVELOPE.maxBandPx, n));
const clampPush = (n: number) => Math.max(0, Math.min(VOID_ENVELOPE.maxPushPx, n));
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const same = (a: VoidGeometry, b: VoidGeometry) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5 && Math.abs(a.r - b.r) < 0.5;
let version = 0;
let renderMode: VoidRenderMode = 'static';
const listeners = new Set<() => void>();
const notify = () => { version++; for (const f of listeners) f(); };

/* One opening per channel: `composer` (the active composer, last claimant wins) and, v6.8.5.3 D2 (owner), `orb` — the
   Mini TAI's photon ring, a circle the honeycomb falls into the same way. Same envelope, same easing, same shader code. */
function channel() {
  let claim: Claim | null = null;       // the active claimant
  let shown: Claim | null = null;       // what the field draws (kept while the amount fades out)
  let amount = 0, from = 0, aim = 0, changedAt = 0;
  return {
    claim(owner: symbol, geom: VoidGeometry, opts: { band?: number; push?: number } = {}): boolean {
      if (!(geom.w > 0 && geom.h > 0) || ![geom.x, geom.y, geom.w, geom.h, geom.r].every(Number.isFinite)) return this.release(owner);
      const next: Claim = { owner, geom: { ...geom, r: Math.max(0, Math.min(geom.r, geom.w / 2, geom.h / 2)) }, band: clampBand(opts.band ?? VOID_ENVELOPE.bandPx), push: clampPush(opts.push ?? VOID_ENVELOPE.pushPx) };
      if (claim && claim.owner === owner && same(claim.geom, next.geom) && claim.band === next.band && claim.push === next.push) return false;
      const emerging = !claim || claim.owner !== owner;
      claim = next; shown = next;
      if (emerging || aim !== 1) { from = amount; aim = 1; changedAt = now(); }
      notify(); return true;
    },
    release(owner: symbol): boolean {
      if (!claim || claim.owner !== owner) return false;
      claim = null; from = amount; aim = 0; changedAt = now();
      notify(); return true;
    },
    frame(t = now()): { geom: VoidGeometry | null; band: number; push: number; amount: number; animating: boolean } {
      if (amount !== aim) {
        const k = Math.min(1, Math.max(0, (t - changedAt) / VOID_ENVELOPE.emergeMs));
        const eased = 1 - Math.pow(1 - k, 3);                 // ease-out: the opening settles, it does not bounce
        amount = k >= 1 ? aim : from + (aim - from) * eased;
        if (amount === 0 && aim === 0) shown = null;
      }
      return { geom: shown?.geom ?? null, band: shown?.band ?? 0, push: shown?.push ?? 0, amount, animating: amount !== aim };
    },
    current: () => (claim ? { geom: { ...claim.geom }, band: claim.band, push: claim.push } : null),
    reset() { claim = null; shown = null; amount = 0; from = 0; aim = 0; changedAt = 0; },
  };
}
const composer = channel(), orb = channel();

/** A composer opens (or moves): it becomes the one void. Returns whether anything changed. */
export const claimVoid = (owner: symbol, geom: VoidGeometry, opts: { band?: number; push?: number } = {}) => composer.claim(owner, geom, opts);
/** The composer closed or stopped being the active one. The field eases the deformation out. */
export const releaseVoid = (owner: symbol) => composer.release(owner);
/** Called once per drawn frame by the WebGL renderer. `animating` asks for the next frame. */
export const voidFrame = (t?: number) => composer.frame(t);
/** v6.8.5.3 D2 — the Mini orb's opening (a circle at its photon ring) while it rests docked. */
export const claimOrbVoid = (owner: symbol, geom: VoidGeometry) => orb.claim(owner, geom);
export const releaseOrbVoid = (owner: symbol) => orb.release(owner);
export const orbVoidFrame = (t?: number) => orb.frame(t);
export const voidVersion = () => version;
export const subscribeVoid = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** Actual capability: WebGL live warp, cached Lit geometry, or a static carved opening. */
export function setVoidRenderMode(mode: VoidRenderMode) { if (mode !== renderMode) { renderMode = mode; notify(); } }
export const voidRenderMode = () => renderMode;
/** Diagnostics and tests: the current claim, without its owner token. */
export const currentVoid = () => composer.current();
export const currentOrbVoid = () => orb.current();
export function __resetVoidForTests() { composer.reset(); orb.reset(); renderMode = 'static'; listeners.clear(); }
