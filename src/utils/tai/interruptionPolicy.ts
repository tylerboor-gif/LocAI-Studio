/**
 * v6.8.5.2 Gate D — the owner's choice for talking over TIA in the LOCAL voice options (LocAI Voice). Conversational:
 * speech TIA cannot attribute makes it finish the sentence, wait, and resume; "TAI…", a correction ("wait", "no",
 * "hold on", "actually…") or Stop still interrupt at once. Immediate cutoff: any qualified speech stops the reply (the
 * v6.8.5 behaviour). Grok and Gemini Live keep their providers' own turn-taking. A browser preference; applied from the
 * next decision LocAI Voice makes (it never cuts a sentence that is already playing).
 */
import { taiPrefGet, taiPrefSet } from './prefsStore';
export type LocalInterruptionPolicy = 'conversational' | 'immediate';
const KEY = 'locai.tai.interruptionPolicy.v1';
const listeners = new Set<() => void>(); let version = 0;
export function loadInterruptionPolicy(): LocalInterruptionPolicy {
  try { const v = taiPrefGet(KEY); return v === 'immediate' ? 'immediate' : 'conversational'; } catch { return 'conversational'; }
}
export function saveInterruptionPolicy(p: LocalInterruptionPolicy) {
  if (p !== 'conversational' && p !== 'immediate') throw new Error('Unknown interruption policy');
  try { taiPrefSet(KEY, p); } catch { /* the choice still applies to this page */ }
  version++; for (const f of listeners) f();
}
export const subscribeInterruptionPolicy = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const interruptionPolicyVersion = () => version;
