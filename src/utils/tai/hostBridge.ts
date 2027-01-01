import { requestLabView } from './insights/labNav';
/* ── taiHostBridge (v6.8.5.3 Gate A) — Test Lab ⇄ the persistent TAI host ─────────────────────────────────────────
 * Plain mutable state, no React (same shape as horizonBus). Test Lab publishes where it is and what is selected; the
 * app-shell host (TaiAppHost) reads it and publishes back only what Test Lab shows about TAI (a start error, the two
 * slots its context and owner-evaluation panes portal into). Nothing here starts, stops, routes, speaks or spends.
 */

/** v6.8.6.3 Stage 2 Gate C — Test Lab's header pills are TIA's settings home. Every pill after the first is one area of
 *  the same settings view (the former TAI Tuning). Ids are stable; `tai-tuning` (the retired pill) maps to TIA Voice.
 *  v6.8.8 Gate A item 9 (Ty's ruling, 11-22): her spaces read TIA (TIA Companion, Today, TIA Voice, What TIA can do,
 *  TIA Activity, What TIA may do without asking). Only the names changed: ids, routes and saved views keep theirs. */
export type TaiSettingsArea = 'today' | 'voice' | 'capabilities' | 'activity' | 'memory' | 'native' | 'desk-lab';
export const TAI_SETTINGS_VIEWS = [
  // v6.8.7.4 Gate 6: the first thing shown when TAI opens (inside TAI's area; not a new top-level space).
  { id: 'tai-today', area: 'today', name: 'Today', description: "Today's brief, what is still open, suggestions, what TIA is working on, and what happened since last time." },
  { id: 'tai-voice', area: 'voice', name: 'Voice', description: 'How TIA sounds and listens: voice calibration, voice engines, voice delivery and the voice studio.' },
  { id: 'tai-capabilities', area: 'capabilities', name: 'Abilities', description: 'Everything TIA can do for you, what she may do without asking, her automations and the files she can read.' },
  { id: 'tai-activity', area: 'activity', name: 'Activity', description: 'What TIA created, sent or deleted for you, whether it was checked, and how to undo it.' },
  { id: 'tai-memory', area: 'memory', name: 'Memory', description: 'What TIA knows about you, the conversations she can recall, and your own copy of it all.' },
  { id: 'tai-native', area: 'native', name: 'System & Remote', description: "TIA's senses and permissions on this Mac: macOS permission, LocAI consent, last used and one-tap revoke." },
  // v6.8.6.6 Gate 6: Ty's workbench for hand tracking, ahead of the projected desk. Not TIA watching: TIA has no access.
  { id: 'tai-desk-lab', area: 'desk-lab', name: 'Desk Lab', description: 'Track your hands with Apple Vision on the camera you choose, and lift a copy of an object you hold up onto the stage. Frames stay on this Mac and aren’t saved; TIA sees a still only when you enlarge an object.' },
] as const satisfies ReadonlyArray<{ id: string; area: TaiSettingsArea; name: string; description: string }>;
export type TaiSettingsViewId = (typeof TAI_SETTINGS_VIEWS)[number]['id'];
/** Retired ids (deep links, saved navigation) → their new home. Unknown ids → null (the caller keeps its default).
 *  v6.8.7.2 D9: `tai-diagnostics` is retired; model health is in the Decision Lab (insights/labNav.ts resolves it). */
const RETIRED_VIEWS: Record<string, TaiSettingsViewId> = { 'tai-tuning': 'tai-voice', 'tai-personality': 'tai-voice', 'tai-appearance': 'tai-voice',
  // v6.8.8.3 Gate B: "What TIA may do without asking" is part of Abilities.
  'tai-allowed': 'tai-capabilities' };
export function resolveTestLabView(id: string | null | undefined): string | null {
  if (!id) return null;
  if (id === 'tai-companion' || TAI_SETTINGS_VIEWS.some(v => v.id === id)) return id;
  return RETIRED_VIEWS[id] ?? null;
}
/* ── v6.8.8.3 Gate B: TIA's own top-bar tab ──────────────────────────────────────────────────────────────────────────
   Each of her pages is a real page id (stable, ready for her future commands). The view ids above stay as they were, so
   every old id, deep link and saved key still resolves: a view id maps to its page here, and the two retired Hub pages
   (`hub-test-lab`, and `hub-decision-lab` on its "TIA's models" lens) redirect in App's navigate(). */
export const TIA_PAGES = [
  { page: 'tia-companion', view: 'tai-companion', label: 'Companion', icon: '◉', hint: 'Talk or type to TIA. Nothing sends, spends or acts on its own.' },
  { page: 'tia-today', view: 'tai-today', label: 'Today', icon: '☼', hint: 'Today’s brief, what is still open, suggestions, what TIA is working on, and what happened since last time.' },
  { page: 'tia-activity', view: 'tai-activity', label: 'Activity', icon: '≡', hint: 'Your conversations, what TIA did and the receipts. Model costs stay in the Global Ledger.' },
  { page: 'tia-memory', view: 'tai-memory', label: 'Memory', icon: '❖', hint: 'What TIA knows about you, the conversations she can recall, and your own copy of it all.' },
  { page: 'tia-abilities', view: 'tai-capabilities', label: 'Abilities', icon: '✦', hint: 'Everything TIA can do for you, what she may do without asking, her automations and the files she can read.' },
  { page: 'tia-voice', view: 'tai-voice', label: 'Voice', icon: '◍', hint: 'Live signal, interruption, engines and voice creation. Calibration applies without restarting capture.' },
  { page: 'tia-mac', view: 'tai-native', label: 'System & Remote', icon: '⌂', hint: 'What TIA can sense on this Mac, what macOS allows, and what you’ve switched on. Remote access from your phone is here too.' },
  { page: 'tia-desk-lab', view: 'tai-desk-lab', label: 'Desk Lab', icon: '⌁', hint: 'Your workbench for hand tracking on the desk. Nothing is saved, nothing leaves this Mac, and TIA has no access.' },
  { page: 'tia-checkup', view: null, label: 'Check-up', icon: '◈', hint: 'How TIA’s models are doing: a scoreboard of her brains, this Mac and what they cost, and a lab for the tools behind them.' },
] as const;
export type TiaPageId = (typeof TIA_PAGES)[number]['page'];
export const TIA_HOME: TiaPageId = 'tia-companion';
export const TIA_CHECKUP: TiaPageId = 'tia-checkup';
export const isTiaPage = (page: string | null | undefined): page is TiaPageId => TIA_PAGES.some(p => p.page === page);
/** The view a TIA page shows (null for Check-up, which is the models lens, and for a page that is not hers). */
export const viewForTiaPage = (page: string | null | undefined): string | null => TIA_PAGES.find(p => p.page === page)?.view ?? null;
/** Any view id, current or retired, to its page. An unknown id opens the Companion; the retired diagnostics view opens Check-up. */
export function tiaPageForView(id: string | null | undefined): TiaPageId {
  if (isRetiredDiagnostics(id)) return TIA_CHECKUP;
  const view = resolveTestLabView(id);
  // An unknown or empty id has no view: the Companion (never Check-up, whose own entry has no view).
  return view == null ? TIA_HOME : TIA_PAGES.find(p => p.view === view)?.page ?? TIA_HOME;
}
export const settingsAreaFor = (id: string | null | undefined): TaiSettingsArea | null => TAI_SETTINGS_VIEWS.find(v => v.id === id)?.area ?? null;
export const settingsViewFor = (area: TaiSettingsArea): TaiSettingsViewId => TAI_SETTINGS_VIEWS.find(v => v.area === area)!.id;
/** Saved navigation (this browser): the last Test Lab view. Storage failures never break navigation. */
const VIEW_KEY = 'test-lab:view:v1';
export function loadTestLabView(): string | null { try { return resolveTestLabView(globalThis.localStorage?.getItem(VIEW_KEY)); } catch { return null; } }
export function saveTestLabView(id: string): void { try { globalThis.localStorage?.setItem(VIEW_KEY, id); } catch { /* per-browser convenience only */ } }
/** A cross-page request ("Open in Test Lab" from Decision Lab): Test Lab takes it when it is next active. */
let pendingView: string | null = null;
export function requestTestLabView(id: string): void {
  if (isRetiredDiagnostics(id)) { requestLabView(id); return; }   // v6.8.7.2 D9: opens Decision Lab › TAI's models › Health
  pendingView = resolveTestLabView(id); saveTestLabView(pendingView ?? id);
  for (const l of testLabListeners) l();   // v6.8.7.2: the app opens Test Lab for a request made from another page
}
const testLabListeners = new Set<() => void>();
export function subscribeTestLabRequests(fn: () => void): () => void { testLabListeners.add(fn); return () => { testLabListeners.delete(fn); }; }
/** The retired TAI Diagnostics view: its links now open the Decision Lab. */
export const isRetiredDiagnostics = (id: string | null | undefined) => id === 'tai-diagnostics';
/** The view a request is waiting to open, without taking it (App reads it to choose the page). */
export const peekRequestedTestLabView = (): string | null => pendingView;
export function takeRequestedTestLabView(): string | null { const v = pendingView; pendingView = null; return v; }

/** What Test Lab tells the host. Elements are where the host renders TAI's Test Lab presentation. */
export interface TaiTestLabFacts {
  /** Test Lab is the visible page. Ambient listening, rail controls and readiness probes exist only while it is. */
  active: boolean;
  /** The TAI experiment tab is selected (its full stage is the Test Lab view). */
  selected: boolean;
  /** A TAI settings pill (TAI Voice … Native capabilities) is the selected Test Lab view. */
  tuningView: boolean;
  /** Gate C: which settings area that pill shows (null when the TAI Companion is selected). */
  settingsArea: TaiSettingsArea | null;
  /** The TAI experiment is the immersive stage (not archived, record loaded). */
  stageMode: boolean;
  /** The TAI experiment exists and is not archived; null while Test Lab's records load. */
  taiMounted: boolean | null;
  stageEl: HTMLElement | null; tuningEl: HTMLElement | null;
  /** v6.9 s7 (B4): the seat for her readout in the Companion's header row; null where there is no header (the readout stays on the stage). */
  stageHeaderEl: HTMLElement | null;
  settingsRailEl: HTMLElement | null; usageRailEl: HTMLElement | null;
  /** Switch Test Lab to a view (the rail's "Open diagnostics", a turn chip opening TAI Activity). */
  requestView: ((id: TaiSettingsViewId | 'tai-tuning' | 'tai-allowed') => void) | null;
}
/** What the host tells Test Lab. */
export interface TaiHostFacts {
  error: string;
  contextEl: HTMLElement | null; lifecycleEl: HTMLElement | null;
  refreshComposer: (() => Promise<void>) | null;
}

export const TEST_LAB_DEFAULTS: Readonly<TaiTestLabFacts> = Object.freeze({
  active: false, selected: false, tuningView: false, settingsArea: null, stageMode: false, taiMounted: null,
  stageEl: null, tuningEl: null, stageHeaderEl: null, settingsRailEl: null, usageRailEl: null, requestView: null,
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
