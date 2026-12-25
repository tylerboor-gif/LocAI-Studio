// v6.8.5.2 Gate D — the words that make speech over TAI "addressed" (an interruption at once), as LocAI Voice defines
// them in VoiceTurnEngine.addressed (scripts/tai-native/Voice/BargeIn.swift). The fixture twin uses this module; the
// tests compare it with the Swift sets printed by the barge-in simulator. Not speaker identification: words only.
// v6.8.8 Gate A2 (item 9, Ty 11-22): saying "TIA" interrupts her. LocAI Voice adds AmbientEngine.tiaSpellings (the persona
// record's `spellings`); this twin adds the same 'tia', and tests/live-session/v688-gate-t-identity.ts keeps it the record's.
export const ADDRESS_NAMES = ['tai', 'tie', 'tye', 'thai', 'taiy', 'tia'];
export const CORRECTION_FIRST = ['wait', 'stop', 'no', 'nope', 'actually', 'pause', 'listen', 'sorry', 'cancel', 'quiet', 'enough', 'nevermind', 'hold', 'hang'];
export const CORRECTION_PAIRS = ['never mind', 'one sec', 'one second', 'hold on', 'hang on', 'excuse me', 'hey stop', 'shut up', 'be quiet'];
export const MAX_YIELD_MS = 8000;
const names = new Set(ADDRESS_NAMES), first = new Set(CORRECTION_FIRST), pairs = new Set(CORRECTION_PAIRS);
export function addressedToTai(text) {
  const w = String(text).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!w.length) return false;
  return w.slice(0, 3).some(x => names.has(x)) || first.has(w[0]) || (w.length >= 2 && pairs.has(`${w[0]} ${w[1]}`));
}

// v6.8.7.3 Checkpoint A — recognition-led interruption, as VoiceTurnEngine.recognitionLed defines it (BargeIn.swift):
// when the energy gate or the two-word rule refuses, the recognizer's own words may carry the interruption if they are
// not TAI's. 'command': opens with a correction or names TAI (one word is enough for COMMAND_SINGLE and TAI's name).
// 'speech': four or more words, fewer than half of which TAI has just said. null: not enough.
export const COMMAND_SINGLE = ['stop', 'wait', 'pause', 'quiet', 'enough', 'cancel'];
export const RECOGNITION_LED_WORDS = 4;
const single = new Set(COMMAND_SINGLE);
const wordsOf = (text) => String(text).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
export function echoShare(heard, spoken = '') {
  const h = wordsOf(heard); if (!h.length) return 1;
  const recent = new Set(wordsOf(spoken).slice(-160));
  return h.filter(x => recent.has(x)).length / h.length;
}
/** The R2 echo rule (looksLikeEcho in VoiceModule.swift): the heard words appear in order in what was spoken, with one
 *  substitution allowed from five words up. */
export function looksLikeEcho(heard, spoken = '') {
  const h = wordsOf(heard).slice(-128), s = wordsOf(spoken).slice(-1024);
  if (!h.length || h.length > s.length) return false;
  const allowance = h.length >= 5 ? 1 : 0;
  for (let start = 0; start <= s.length - h.length; start++) {
    let miss = 0;
    for (let i = 0; i < h.length && miss <= allowance; i++) if (h[i] !== s[start + i]) miss++;
    if (miss <= allowance) return true;
  }
  return false;
}
export function recognitionLed(text, spoken = '') {
  const w = wordsOf(text);
  if (!w.length || looksLikeEcho(text, spoken)) return null;
  const share = echoShare(text, spoken);
  if (addressedToTai(text)) {
    if (w.length === 1) return single.has(w[0]) || names.has(w[0]) ? 'command' : null;
    return w.length >= 3 && share >= 0.6 ? null : 'command';
  }
  return w.length >= RECOGNITION_LED_WORDS && share < 0.5 ? 'speech' : null;
}

// v6.8.8.13 session 1 (A4): what the words alone may not carry, as VoiceTurnEngine's `peakMilli`, `soundsLike` and
// `recentlyHers` say it (BargeIn.swift has the cause; the barge-in simulation prints both sides' answers and a test holds
// them equal). `recent` is the words she said in the last RECENT_SPEECH_MS.
export const RECENT_SPEECH_MS = 3000;
export const peakMilli = (peak) => (Number.isFinite(peak) ? Math.round(peak * 1000) : 0);
export function soundsLike(heard, hers) {
  if (heard === hers) return true;
  const least = Math.min(heard.length, hers.length);
  if (least >= 3 && (hers.startsWith(heard) || heard.startsWith(hers))) return true;
  if (least < 4) return false;
  const allowed = least >= 7 ? 2 : 1;
  if (Math.abs(heard.length - hers.length) > allowed) return false;
  let row = Array.from({ length: hers.length + 1 }, (_, i) => i);
  for (let i = 1; i <= heard.length; i++) {
    const next = [i];
    for (let j = 1; j <= hers.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (heard[i - 1] === hers[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[hers.length] <= allowed;
}
const STOP = new Set(['stop', 'stop please', 'please stop']);
export function recentlyHers(text, recent) {
  const h = wordsOf(text), said = recent.map((w) => String(w).toLowerCase());
  if (!h.length || !said.length || STOP.has(h.join(' '))) return false;
  const hers = h.map((w) => said.some((s) => soundsLike(w, s)));
  const share = (from) => (from >= h.length ? 0 : hers.slice(from).filter(Boolean).length / (h.length - from));
  if (!addressedToTai(text)) return share(0) >= 0.5;
  const named = h.slice(0, 3).findIndex((w) => names.has(w));
  const pair = h.length >= 2 && pairs.has(`${h[0]} ${h[1]}`);
  const opening = named >= 0 ? named : pair ? 1 : 0, rest = opening + 1, left = h.length - rest;
  const openingHers = pair && named < 0 ? said.some((s, i) => s === h[0] && said[i + 1] === h[1]) : said.includes(h[opening]);
  if (openingHers) return left === 0 || share(rest) >= 0.5;
  const strong = named >= 0 || pair || single.has(h[0]);
  return left >= (strong ? 3 : 1) && share(rest) >= 0.75;
}
