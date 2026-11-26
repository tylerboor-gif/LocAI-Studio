/**
 * v6.8.5 voice closure — TAI Tuning · Voice Calibration: the owner-facing description of the values LocAI Voice lets
 * the owner change while it runs. Keys, safe ranges and defaults mirror VoiceTurnEngine.parameters
 * (scripts/tai-native/Voice/BargeIn.swift) and scripts/tai-native/voice-tuning.mjs; tests/live-session/tai-voice-tuning.ts
 * compares all three. Labels, units, steps and the "recommended" band are presentation only: the launcher and LocAI Voice
 * validate every value again, and nothing here can change consent, echo rejection, the device or TAI's authority.
 */
export type VoiceTuningKey =
  | 'speechHoldMs' | 'dipToleranceMs' | 'relativeThreshold' | 'noiseFloorMultiplier' | 'startThresholdMilli' | 'minimumThresholdMilli'
  | 'partialTurnDelayMs' | 'finalTurnDelayMs' | 'sentenceGraceMs';

export interface VoiceTuningControl {
  key: VoiceTuningKey;
  group: 'interrupt' | 'threshold' | 'turns';
  label: string;
  /** One plain sentence: what it does. */
  description: string;
  /** Which way to move it, in the owner's terms. */
  hint: string;
  unit: 'ms' | 'ratio' | 'times' | 'milli';
  min: number; max: number; default: number; step: number; integer: boolean;
  /** Values inside this band are the recommended range; outside it the control is marked experimental. */
  recommended: [number, number];
}

export const VOICE_TUNING_CONTROLS: readonly VoiceTuningControl[] = [
  { key: 'speechHoldMs', group: 'interrupt', label: 'Speech energy hold', unit: 'ms', min: 80, max: 600, default: 200, step: 10, integer: true, recommended: [150, 300],
    description: 'How long your voice must stay above the threshold before it counts as talking over TIA.',
    hint: 'Shorter interrupts sooner; too short lets a cough or a click count as speech (two recognised words are still required).' },
  { key: 'dipToleranceMs', group: 'interrupt', label: 'Quiet-gap tolerance', unit: 'ms', min: 0, max: 400, default: 180, step: 10, integer: true, recommended: [120, 240],
    description: 'Short quiet moments between syllables that do not restart the hold.',
    hint: 'Raise it if your interruptions are loud enough but never sustained. It can never exceed the speech hold.' },
  { key: 'relativeThreshold', group: 'threshold', label: 'Relative microphone threshold', unit: 'ratio', min: 0.2, max: 0.9, default: 0.5, step: 0.05, integer: false, recommended: [0.4, 0.6],
    description: 'Once your speaking level is measured, the threshold is this share of it.',
    hint: 'Lower makes TIA easier to interrupt at a quieter voice.' },
  { key: 'noiseFloorMultiplier', group: 'threshold', label: 'Noise-floor multiplier', unit: 'times', min: 1.5, max: 6, default: 3, step: 0.25, integer: false, recommended: [2.5, 4],
    description: 'The threshold never goes below the room’s noise floor times this.',
    hint: 'Raise it in a noisy room; lower it only in a quiet one.' },
  { key: 'startThresholdMilli', group: 'threshold', label: 'Starting threshold', unit: 'milli', min: 4, max: 40, default: 20, step: 1, integer: false, recommended: [12, 25],
    description: 'Used until LocAI Voice has measured your speaking level (about half a second of your speech outside TIA’s replies).',
    hint: 'Lower it if your microphone is quiet and TIA cannot be interrupted early in a session.' },
  // v6.8.8.2 Gate F (F2): 2 (was 6). The floor that keeps her own voice out is now her measured echo × 1.5 (BargeIn.swift echoFloor).
  { key: 'minimumThresholdMilli', group: 'threshold', label: 'Lowest threshold', unit: 'milli', min: 1, max: 20, default: 2, step: 0.5, integer: false, recommended: [2, 6],
    description: 'The lowest the threshold may go, however quiet your measured voice. Her own voice is kept out by its measured echo level, which the threshold never goes below.',
    hint: 'Only for a genuinely quiet microphone. It can never exceed the starting threshold.' },
  { key: 'partialTurnDelayMs', group: 'turns', label: 'Partial-turn completion delay', unit: 'ms', min: 800, max: 4000, default: 1600, step: 100, integer: true, recommended: [1200, 2200],
    description: 'How long TIA waits after the last provisional words before treating your turn as finished.',
    hint: 'Raise it if TIA answers while you are pausing mid-thought.' },
  { key: 'finalTurnDelayMs', group: 'turns', label: 'Final-turn completion delay', unit: 'ms', min: 400, max: 3000, default: 900, step: 50, integer: true, recommended: [700, 1500],
    description: 'How long TIA waits after the recognizer finalises a phrase before answering.',
    hint: 'Raise it if TIA starts answering before you have finished; lower it for snappier replies.' },
  { key: 'sentenceGraceMs', group: 'turns', label: 'Between-sentence playback grace', unit: 'ms', min: 200, max: 1500, default: 600, step: 50, integer: true, recommended: [400, 900],
    description: 'The pause between two of TIA’s sentences still counts as TIA speaking, so you can interrupt in the gap.',
    hint: 'Raise it if interruptions in the pause between sentences are missed.' },
];

export const VOICE_TUNING_GROUPS: ReadonlyArray<{ id: VoiceTuningControl['group']; title: string; summary: string }> = [
  { id: 'interrupt', title: 'Talking over TIA', summary: 'How sustained your voice must be.' },
  { id: 'threshold', title: 'Microphone threshold', summary: 'How loud your voice must be.' },
  { id: 'turns', title: 'Turn-taking', summary: 'When TIA decides you have finished.' },
];

export type VoiceTuningValues = Record<VoiceTuningKey, number>;
export const VOICE_TUNING_DEFAULTS: VoiceTuningValues = Object.fromEntries(VOICE_TUNING_CONTROLS.map(c => [c.key, c.default])) as VoiceTuningValues;

export const clampTuning = (c: VoiceTuningControl, v: number) => {
  const n = Math.min(c.max, Math.max(c.min, Number.isFinite(v) ? v : c.default));
  return c.integer ? Math.round(n) : Math.round(n * 100) / 100;
};
export const isExperimental = (c: VoiceTuningControl, v: number) => v < c.recommended[0] || v > c.recommended[1];

/** The same cross-rules the launcher and LocAI Voice enforce, for an inline explanation before Apply. */
export function tuningProblems(v: VoiceTuningValues): string[] {
  const out: string[] = [];
  if (v.dipToleranceMs > v.speechHoldMs) out.push('Quiet-gap tolerance cannot be longer than the speech energy hold.');
  if (v.minimumThresholdMilli > v.startThresholdMilli) out.push('Lowest threshold cannot be higher than the starting threshold.');
  return out;
}

/** "18 ms", "0.50 ×", "6.0 ‰ (−44 dBFS)". */
export function formatTuning(c: VoiceTuningControl, v: number): string {
  if (c.unit === 'ms') return `${Math.round(v)} ms`;
  if (c.unit === 'ratio') return `${Math.round(v * 100)} %`;
  if (c.unit === 'times') return `× ${v.toFixed(2).replace(/0$/, '')}`;
  return `${v.toFixed(1)} ‰ · ${milliToDbfs(v)}`;
}
/** Thousandths of full-scale RMS → dBFS, for owners who think in meters. */
export const milliToDbfs = (milli: number) => (milli > 0 ? `${Math.round(20 * Math.log10(milli / 1000))} dBFS` : '−∞ dBFS');
