// ── tai/backgroundLook.ts (v6.8.8.11 session 2, Gate A; Ty 12-22, locked) — her background work: its words, colours and clocks ──
// Three looks for work she does by herself: Dreaming (the sleep pass; its loop is dreaming.ts), Check-up running, and the
// Handover note. Each has a scene state, a node on her network and its words. Anything live (speaking, listening, a turn,
// minutes, a document, her hands, a look) is drawn instead of them; TaiCompanion decides that. Pure; imports nothing.

export type BackgroundLook = 'dreaming' | 'checkup-running' | 'handover-note';
export const BACKGROUND_LOOKS: readonly BackgroundLook[] = Object.freeze(['dreaming', 'checkup-running', 'handover-note'] as const);
export const isBackgroundLook = (s: string): s is BackgroundLook => (BACKGROUND_LOOKS as readonly string[]).includes(s);
/** What her node and her status say. [Ty, 12-22, locked: while Sleep runs they read "Dreaming", never "processing".] */
export const BACKGROUND_LABEL: Readonly<Record<BackgroundLook, string>> = Object.freeze({ dreaming: 'Dreaming', 'checkup-running': 'Check-up running', 'handover-note': 'Handover note' });
/** Each look's own colour: violet, emerald, warm amber (deeper than the ideas neuron's). */
export const BACKGROUND_COLOR: Readonly<Record<BackgroundLook, readonly [number, number, number]>> = Object.freeze({ dreaming: [0.62, 0.45, 1], 'checkup-running': [0.18, 0.92, 0.54], 'handover-note': [1, 0.6, 0.16] });
/** v6.8.8.11 s3 (Gate 0.1): the emerald and the amber as her scene draws them: linear light, deeper than they look on screen
 *  (as the Dreaming palette is); the plain ones came out mint and cream once lit. */
export const SCENE_COLOR: Readonly<Record<Exclude<BackgroundLook, 'dreaming'>, readonly [number, number, number]>> = Object.freeze({ 'checkup-running': [0.02, 0.84, 0.24], 'handover-note': [1, 0.36, 0.04] });
/** And what her bloom gives up while one is on, so the colours stay deep on a dark stage. */
export const WORK_BLOOM_LESS = 0.45;
/** The cluster (taiModel TAI_CLUSTERS id) whose region each node sits in. The note is kept in Projects (its Memory role). */
export const BACKGROUND_CLUSTER = Object.freeze({ dreaming: 'generate', 'checkup-running': 'hub', 'handover-note': 'projects' } as const);

/* ── Check-up running: a diagnostic sweep, one cluster after another ── */
export const SWEEP_STEP_S = 1.15;
/** Which cluster the sweep is on, how many it has visited, and how lit cluster `c` is now (0..1). Pure. */
export function sweepAt(t: number, clusters: number): { cluster: number; visit: number; lit: (c: number) => number } {
  const x = Math.max(0, t) / SWEEP_STEP_S, visit = Math.floor(x), pos = x % clusters;
  return { cluster: visit % clusters, visit, lit: c => { const raw = Math.abs(pos - (c + 0.5)), d = Math.min(raw, clusters - raw); return Math.max(0, 1 - d) ** 1.5; } };
}
/* v6.8.8.11 s3 (Gate 0.1) [Ty, 12-22: "The Handover Note and Check-up Running visualization states are too subtle."]: a crisp
   emerald band also passes down the whole network, top to bottom, at one steady speed, with a short wake behind it: the look
   reads from any side, whatever she is turned to. Heights are in view, -1 (bottom) to 1 (top). */
export const BAND_PASS_S = 3.2;
const BAND_REACH = 1.25, BAND_HALF = 0.1, BAND_WAKE = 0.7;
/** The band's height at a time: it enters above her and leaves below. Pure. */
export const bandAt = (t: number): number => BAND_REACH - 2 * BAND_REACH * ((Math.max(0, t) / BAND_PASS_S) % 1);
/** How lit a height is by a band at `at`: its crisp front, and the wake above it (0..1 each). Pure. */
export function bandLit(height: number, at: number): { front: number; wake: number } {
  const d = height - at;
  return { front: Math.exp(-((d / BAND_HALF) ** 2)), wake: d > 0 && d < BAND_WAKE ? (1 - d / BAND_WAKE) ** 2 : 0 };
}
/* ── Handover note: a slow pulse on Projects, streams running home to the note's node ── */
export const NOTE_TRACE_EVERY_S = 0.24;
/** The pulse of the note's cluster, 0..1, one breath every 4.2 s. Pure. */
export const notePulse = (t: number): number => 0.5 - 0.5 * Math.cos((2 * Math.PI * Math.max(0, t)) / 4.2);
