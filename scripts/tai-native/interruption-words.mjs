// v6.8.5.2 Gate D — the words that make speech over TAI "addressed" (an interruption at once), as LocAI Voice defines
// them in VoiceTurnEngine.addressed (scripts/tai-native/Voice/BargeIn.swift). The fixture twin uses this module; the
// tests compare it with the Swift sets printed by the barge-in simulator. Not speaker identification: words only.
export const ADDRESS_NAMES = ['tai', 'tie', 'tye', 'thai', 'taiy'];
export const CORRECTION_FIRST = ['wait', 'stop', 'no', 'nope', 'actually', 'pause', 'listen', 'sorry', 'cancel', 'quiet', 'enough', 'nevermind', 'hold', 'hang'];
export const CORRECTION_PAIRS = ['never mind', 'one sec', 'one second', 'hold on', 'hang on', 'excuse me', 'hey stop', 'shut up', 'be quiet'];
export const MAX_YIELD_MS = 8000;
const names = new Set(ADDRESS_NAMES), first = new Set(CORRECTION_FIRST), pairs = new Set(CORRECTION_PAIRS);
export function addressedToTai(text) {
  const w = String(text).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!w.length) return false;
  return w.slice(0, 3).some(x => names.has(x)) || first.has(w[0]) || (w.length >= 2 && pairs.has(`${w[0]} ${w[1]}`));
}
