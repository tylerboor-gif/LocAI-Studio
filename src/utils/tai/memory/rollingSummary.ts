// ── memory/rollingSummary.ts (v6.8.7.4 Checkpoint A, decision J) — the in-conversation summary, kept for the end ──
// While a long conversation runs, Apple's on-device model keeps a rolling summary of its older turns for Qwen
// (brains/hybridBrain.ts). It used to vanish when the conversation ended, and the saved summary a later conversation
// carries was written afresh. Now the latest rolling summary is noted here, and when the conversation ends it is what
// gets saved (memory/observer.ts), followed by the turns it does not cover yet.
// It is used only when every turn it covers belongs to that conversation and none of them was made from a private
// source; otherwise nothing is passed and the Mac-side noticer writes the summary as before (leaving restricted turns out).
export interface RollingSummary { ids: string[]; summary: string }
let latest: RollingSummary | null = null;
export function noteRollingSummary(s: RollingSummary | null): void { latest = s && s.summary.trim() ? { ids: [...s.ids], summary: s.summary.trim() } : null; }
/** The latest rolling summary, removed. */
export function takeRollingSummary(): RollingSummary | null { const s = latest; latest = null; return s; }

/** The summary to save for an ended conversation, or undefined. `turns`: its turns in order, with what was delivered.
 *  `leaveOut`: turns that are not added after the summary (v6.8.7.5 Gate A: a user turn that was her own reply heard back). */
export function summaryToSave(rolling: RollingSummary | null, turns: ReadonlyArray<{ id: string; role: string; text: string; restricted?: boolean }>, max = 2000, leaveOut: ReadonlySet<string> = new Set()): string | undefined {
  if (!rolling || !rolling.ids.length) return undefined;
  const byId = new Map(turns.map(t => [t.id, t]));
  if (!rolling.ids.every(id => byId.has(id) && !byId.get(id)!.restricted)) return undefined;
  const covered = new Set(rolling.ids);
  const after = turns.filter(t => !covered.has(t.id) && !leaveOut.has(t.id) && !t.restricted && t.text.trim()).map(t => `${t.role === 'user' ? 'Ty' : 'TIA'}: ${t.text.replace(/\s+/g, ' ').trim().slice(0, 240)}`);
  const text = after.length ? `${rolling.summary} After that: ${after.join(' ')}` : rolling.summary;
  return text.slice(0, max);
}
