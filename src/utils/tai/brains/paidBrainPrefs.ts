// ── brains/paidBrainPrefs.ts (v6.8.8.10 session 5, Gate 0.1) — his standing permission for the paid brain ──
// [Ty, 12-21: turning "Paid brain" on in Abilities › Overview selected Apple + Paid Cloud at once and took TIA off the local
// brain she was on.] Cause: the Controls row was the card itself (`selectPaidCard`). The permission and the card are now two
// things: this switch says the paid card may be chosen (off by default, kept locally: a choice, never content); choosing
// the card is still his click on it (brains/paidChoice.ts, this run only). Switching this off (or Zero-egress on, which
// turns it off and restores it: capabilities/controls.ts) leaves the paid card if it was chosen, and the card stays
// blocked with the Controls hint until he turns it back on. Unreadable or damaged: off (fail closed).
import { taiPrefGet, taiPrefSet } from '../prefsStore';
import { loadCloudPrefs } from '../cloudPrefs';
import { selectPaidCard, paidCardBlocked } from './paidChoice';

export const PAID_BRAIN_ALLOWED_KEY = 'locai:tai:paid-brain-allowed:v1';
const listeners = new Set<() => void>();
let revision = 0;
/** His saved choice (absent, damaged or unreadable: off). Pure over storage. */
export function paidBrainAllowed(): boolean {
  try { const raw = taiPrefGet(PAID_BRAIN_ALLOWED_KEY); if (raw == null) return false; const o = JSON.parse(raw) as { on?: unknown }; return !!o && typeof o === 'object' && o.on === true; } catch { return false; }
}
/** On unlocks the paid card and selects nothing; off also leaves the paid card if it was chosen. */
export function setPaidBrainAllowed(on: boolean): void {
  try { taiPrefSet(PAID_BRAIN_ALLOWED_KEY, JSON.stringify({ on: on === true })); } catch { /* storage refused: the next read says off */ }
  if (!on) { try { selectPaidCard(false); } catch { /* the card is left as it was */ } }
  revision++; for (const f of [...listeners]) { try { f(); } catch { /* one reader never stops the rest */ } }
}
/** The hint the paid card shows while the switch is off. */
export const PAID_BRAIN_OFF_LINE = 'Paid brain is off. Turn it on in Abilities › Overview › Spending money to choose a paid model.';
/* v6.8.8.10 s5 (Gate Z0.2) [Ty, 12-21: the Apple + Paid Cloud card went grey and could not be clicked until he turned
   Paid brain on]. The card is always clickable and its settings always open (as Gemini Live's and Grok's are); what the
   switch (and Zero-egress) gates is answering: the paid brain's readiness says so (paidBrain.ts paidReadiness 'switch-off')
   and the turn goes to the next brain in line with LocAI's one line. The card shows this note while it cannot answer. */
export const PAID_CARD_OFF_NOTE = 'Paid brain is off — turn it on under Abilities › Overview › Spending money to answer with this model';
export const PAID_CARD_ZERO_EGRESS_NOTE = 'Zero-egress is on — turn it off under Abilities › Overview to answer with this model';
/** The card's standing note while the paid brain may not answer (Zero-egress first, then his switch), or null. Pure over prefs. */
export function paidCardStandingNote(): string | null {
  if (loadCloudPrefs().zeroEgress === true) return PAID_CARD_ZERO_EGRESS_NOTE;
  return paidBrainAllowed() ? null : PAID_CARD_OFF_NOTE;
}
/** Why the paid card cannot be chosen now (Zero-egress first, then his switch), or null. */
export function paidCardBlockedNow(): string | null {
  return paidCardBlocked({ zeroEgress: loadCloudPrefs().zeroEgress === true }) ?? (paidBrainAllowed() ? null : PAID_BRAIN_OFF_LINE);
}
export const subscribePaidBrainAllowed = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const paidBrainAllowedRevision = () => revision;
