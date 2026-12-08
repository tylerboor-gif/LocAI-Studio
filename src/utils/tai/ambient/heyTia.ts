// ── ambient/heyTia.ts (v6.8.8.7 session 4, Gate D3) — "Hey TIA" while LocAI is open ──
// One toggle in TIA › Voice: "Listen for 'Hey TIA' while LocAI is open". On (after his one yes, kept as a standing consent in
// LocAI's consent ledger, `hey-tia`), ambient listening (ambient.ts) is armed when LocAI starts and kept armed while LocAI is
// open, instead of 30 minutes at a time: when its time or the day ends, when he leaves TIA's pages, or when a conversation
// he had ends, it is armed again (TaiAppHost). The microphone's state on screen stays true (ambient's own indicator), and
// everything not addressed to her is still dropped inside LocAI Voice. He turning ambient listening off himself leaves it
// off until LocAI starts again. Off: today's behaviour (he arms it each time, 30 minutes by default).
import { nativeConsent, nativeConsentArm, nativeConsentDisarm } from '../nativeClient';
import type { AmbientEndReason } from './ambient';

export const HEY_TIA_CONSENT = 'hey-tia';
export const HEY_TIA_LABEL = 'Listen for “Hey TIA” while LocAI is open';
/** How long each arming asks for; it is armed again when it ends (the ledger also ends it at the end of the day). */
export const HEY_TIA_MINUTES = 240;
let on = false, known = false, heldByOwner = false, revision = 0;
const listeners = new Set<() => void>();
const changed = () => { revision++; for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks it */ } } };
export const subscribeHeyTia = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const heyTiaRevision = () => revision;
export const heyTiaOn = () => on;
export const heyTiaKnown = () => known;
/** Read his standing yes from the ledger (at start, and after a change). */
export async function readHeyTia(): Promise<boolean> {
  try { const c = await nativeConsent(); on = !!c.capabilities.find(x => x.id === HEY_TIA_CONSENT)?.armed; } catch { /* unknown stays off */ }
  known = true; changed(); return on;
}
/** His toggle: on keeps his yes as a standing consent; off removes it (and stops listening, through the caller). */
export async function setHeyTia(next: boolean): Promise<void> {
  if (next) await nativeConsentArm(HEY_TIA_CONSENT, { standing: true }); else await nativeConsentDisarm(HEY_TIA_CONSENT);
  on = next; heldByOwner = false; known = true; changed();
}
/** Ambient listening ended: should LocAI arm it again now? Only while his toggle is on, and never after he turned it off
 *  himself (until LocAI starts again). Pure over the state. */
export function heyTiaRearms(reason: AmbientEndReason): boolean {
  if (reason === 'owner' || reason === 'disarmed') heldByOwner = true;
  return on && !heldByOwner;
}
/** May LocAI arm it now (at start, or after a conversation ended)? */
export const heyTiaWantsListening = () => on && !heldByOwner;
/** While it is on, leaving TIA's pages does not end it (it listens while LocAI is open). */
export const heyTiaKeepsAcrossPages = () => on && !heldByOwner;
export function resetHeyTiaForTests(): void { on = false; known = false; heldByOwner = false; revision = 0; }
