/* ── taiHostBridge (v6.8.5.3 Gate A) — Test Lab ⇄ the persistent TAI host ─────────────────────────────────────────
 * Plain mutable state, no React (same shape as horizonBus). Test Lab publishes where it is and what is selected; the
 * app-shell host (TaiAppHost) reads it and publishes back only what Test Lab shows about TAI (a start error, the two
 * slots its context and owner-evaluation panes portal into). Nothing here starts, stops, routes, speaks or spends.
 */

/** What Test Lab tells the host. Elements are where the host renders TAI's Test Lab presentation. */
export interface TaiTestLabFacts {
  /** Test Lab is the visible page. Ambient listening, rail controls and readiness probes exist only while it is. */
  active: boolean;
  /** The TAI experiment tab is selected (its full stage is the Test Lab view). */
  selected: boolean;
  /** TAI Tuning is the selected Test Lab view. */
  tuningView: boolean;
  /** The TAI experiment is the immersive stage (not archived, record loaded). */
  stageMode: boolean;
  /** The TAI experiment exists and is not archived; null while Test Lab's records load. */
  taiMounted: boolean | null;
  stageEl: HTMLElement | null; tuningEl: HTMLElement | null;
  settingsRailEl: HTMLElement | null; usageRailEl: HTMLElement | null;
  /** Switch Test Lab to a view (the rail's "Open diagnostics"). */
  requestView: ((id: 'tai-tuning') => void) | null;
}
/** What the host tells Test Lab. */
export interface TaiHostFacts {
  error: string;
  contextEl: HTMLElement | null; lifecycleEl: HTMLElement | null;
  refreshComposer: (() => Promise<void>) | null;
}

export const TEST_LAB_DEFAULTS: Readonly<TaiTestLabFacts> = Object.freeze({
  active: false, selected: false, tuningView: false, stageMode: false, taiMounted: null,
  stageEl: null, tuningEl: null, settingsRailEl: null, usageRailEl: null, requestView: null,
});
const HOST_DEFAULTS: Readonly<TaiHostFacts> = Object.freeze({ error: '', contextEl: null, lifecycleEl: null, refreshComposer: null });

function store<T extends object>(initial: T) {
  let snap = initial;
  const fns = new Set<() => void>();
  return {
    get: () => snap,
    set(p: Partial<T>) {
      if (!(Object.keys(p) as (keyof T)[]).some(k => snap[k] !== p[k])) return;
      snap = { ...snap, ...p }; for (const f of fns) f();
    },
    subscribe(f: () => void) { fns.add(f); return () => { fns.delete(f); }; },
    reset(v: T) { snap = v; for (const f of fns) f(); },
  };
}

export const testLabFacts = store<TaiTestLabFacts>({ ...TEST_LAB_DEFAULTS });
export const hostFacts = store<TaiHostFacts>({ ...HOST_DEFAULTS });

/** Tests only. */
export function __resetTaiHostBridgeForTests(): void { testLabFacts.reset({ ...TEST_LAB_DEFAULTS }); hostFacts.reset({ ...HOST_DEFAULTS }); }

/* v6.8.5.3 Gate D2 — the shell asks whether a navigation will play TAI's Hex Tunnel (the host answers from the horizon
   bus) so it can use the short crossfade instead. The shell never imports TAI's renderer. */
let passageProbe: (() => boolean) | null = null;
export function setTaiPassageProbe(fn: (() => boolean) | null): () => void { passageProbe = fn; return () => { if (passageProbe === fn) passageProbe = null; }; }
export const taiPassageAvailable = (): boolean => { try { return !!passageProbe?.(); } catch { return false; } };
