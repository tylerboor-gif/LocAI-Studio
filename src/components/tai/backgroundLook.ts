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
/** The cluster (taiModel TAI_CLUSTERS id) whose region each node sits in. The note is kept in Projects (its Memory role). */
export const BACKGROUND_CLUSTER = Object.freeze({ dreaming: 'generate', 'checkup-running': 'hub', 'handover-note': 'projects' } as const);

/* ── Check-up running: a diagnostic sweep, one cluster after another ── */
export const SWEEP_STEP_S = 1.15;
/** Which cluster the sweep is on, how many it has visited, and how lit cluster `c` is now (0..1). Pure. */
export function sweepAt(t: number, clusters: number): { cluster: number; visit: number; lit: (c: number) => number } {
  const x = Math.max(0, t) / SWEEP_STEP_S, visit = Math.floor(x), pos = x % clusters;
  return { cluster: visit % clusters, visit, lit: c => { const raw = Math.abs(pos - (c + 0.5)), d = Math.min(raw, clusters - raw); return Math.max(0, 1 - d) ** 1.5; } };
}
/* ── Handover note: a slow pulse on Projects, traces running to the note's node ── */
export const NOTE_TRACE_EVERY_S = 0.9;
/** The pulse of the note's cluster, 0..1, one breath every 4.2 s. Pure. */
export const notePulse = (t: number): number => 0.5 - 0.5 * Math.cos((2 * Math.PI * Math.max(0, t)) / 4.2);
