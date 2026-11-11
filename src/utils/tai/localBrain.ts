// ── localBrain.ts (v6.8.7 decision 4) — TAI's local brain preference and the AFM-first rule ──
// Deterministic: no model call decides who answers. On macOS 27 (LocAI Senses reports Apple's context window at runtime)
// Automatic makes Apple's on-device model TAI's default local brain. Qwen answers a turn that carries an image, a packed
// request over Apple's window, when the owner chose Qwen, or when Apple is unavailable or fails — always stated on the
// reply's route receipt. On macOS 26 (no runtime-reported window) Automatic keeps the existing typed route.
// This is a routing preference only: it grants no tool, egress or execution authority.
export const LOCAL_BRAIN_OPTIONS = [
  { value: 'automatic', label: 'Automatic' }, { value: 'apple-first', label: 'Apple first' }, { value: 'qwen-first', label: 'Qwen first' },
] as const;
export type LocalBrainPreference = typeof LOCAL_BRAIN_OPTIONS[number]['value'];
export type AppleWindowBasis = 'runtime-reported' | 'fallback';
export interface LocalBrainPolicy { preference: LocalBrainPreference; windowBasis: AppleWindowBasis }

const KEY = 'locai:tai:local-brain:v1';
let revision = 0; const listeners = new Set<() => void>();
export const localBrainRevision = () => revision;
export const subscribeLocalBrain = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const valid = (v: unknown): v is LocalBrainPreference => LOCAL_BRAIN_OPTIONS.some(o => o.value === v);
export function loadLocalBrainPreference(): LocalBrainPreference {
  try { const v = localStorage.getItem(KEY); return valid(v) ? v : 'automatic'; } catch { return 'automatic'; }
}
export function saveLocalBrainPreference(value: LocalBrainPreference) {
  if (!valid(value)) throw new Error('Choose Automatic, Apple first or Qwen first.');
  localStorage.setItem(KEY, value); revision++; for (const fn of listeners) fn();
}

/** Apple answers by default: the owner chose Apple first, or Automatic on a build that reports Apple's window (macOS 27). */
export const appleFirstActive = (p: LocalBrainPolicy) => p.preference === 'apple-first' || (p.preference === 'automatic' && p.windowBasis === 'runtime-reported');

/** Who answers an ordinary turn (after LocAI's image, file and calendar rules). `null`: the existing typed route decides. */
export function localBrainChoice(p: LocalBrainPolicy, turn: { appleReady: boolean; ownerAskedQwen?: boolean }): { answer: 'apple' | 'qwen'; reason: string } | null {
  if (p.preference === 'qwen-first') return { answer: 'qwen', reason: "Qwen first (your setting for TAI's local brain): Qwen answers." };
  if (!appleFirstActive(p)) return null;
  if (turn.ownerAskedQwen) return { answer: 'qwen', reason: 'You asked for Qwen for this turn.' };
  if (!turn.appleReady) return { answer: 'qwen', reason: 'Apple Intelligence is unavailable, so Qwen answered.' };
  return { answer: 'apple', reason: p.preference === 'apple-first'
    ? 'Apple first (your setting): Apple Intelligence answers on this Mac.'
    : 'Automatic: Apple Intelligence is the default local brain on this Mac; Qwen takes images, oversized requests and fallbacks.' };
}
