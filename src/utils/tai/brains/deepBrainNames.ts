// ── brains/deepBrainNames.ts (v6.8.8.2 Gate F, F4) — the one place the deep seat's stored values become the brain's name ──
/* Cause (Ty's 11-26 pass): the deep seat reuses Qwen's responder slot, so receipts and screens said "Qwen" when Apple's
   private cloud answered: "Qwen + Apple Intelligence" on every TIA Activity conversation and in the big stage's
   transcript, "Rules → Qwen" chips, route reasons such as "Qwen answers from them", and receipts with a `qwen-` request id
   and `runtime: mlx-vlm 0.7.8` on private-cloud turns.
   The mapping (the stored values stay: telemetry, `isDeep` and every lab filter rely on them):
   - `answeredBy: 'qwen'` (and 'apple-then-qwen') means THE DEEP SEAT answered; who sat in it is `deepBrain`:
       'pcc' → Apple's private cloud, 'qwen' → Qwen, 'apple' → Apple on device (the private cloud's fallback).
     A record without `deepBrain` names no brain (v6.8.8.4 B3): a deep turn that ended before its seat reported was
     shown as "Qwen" by default, which was wrong on every private-cloud turn cut short. No seat recorded, no brain shown.
   - session mode 'qwen-apple' is the hybrid (Apple decides and answers light turns; the deep seat answers the rest); its
     name follows the Deep brain setting: "Apple Intelligence + private cloud" or "Qwen + Apple Intelligence".
   - turn source 'qwen-local' and the internal names stay (out of scope: about 30 files).
   Every display and receipt reads the brain through the functions below. */
import { seatedName, localNameOfKey, nameOf, LOCAL_MODEL_PROFILES } from '../localModels';   // v6.8.8.9 s5 (0.3)
export type DeepBrainValue = 'pcc' | 'qwen' | 'apple' | 'cloud-pro' | /** v6.8.8.7 s3 (L1): the paid model he chose; its name is the route's `paidModel` */ 'paid';   // v6.8.8.7 s2 (D1): Cloud Pro; 'apple' stays for older records and pictures
/** The brain's name, as a label ("Private cloud") and in a sentence ("Apple's private cloud"). */
/* v6.8.8.9 s5 (0.3): `qwen` is the local seat; its name is the local model's in (or for) the seat now (localModels.ts
   seatedName: "Qwen", "Gemma"). A stored turn names the local model that answered it (deepLabelOf, its `localModel`). */
export const DEEP_BRAIN_LABEL: Readonly<Record<DeepBrainValue, string>> = Object.freeze({ pcc: 'Private cloud', get qwen() { return seatedName(); }, apple: 'Apple on device', 'cloud-pro': 'Cloud Pro', paid: 'Paid brain' });
export const DEEP_BRAIN_SENTENCE: Readonly<Record<DeepBrainValue, string>> = Object.freeze({ pcc: "Apple's private cloud", get qwen() { return seatedName(); }, apple: "Apple's on-device model", 'cloud-pro': 'Cloud Pro', paid: 'the paid brain' });
const valid = (v: unknown): v is DeepBrainValue => v === 'pcc' || v === 'qwen' || v === 'apple' || v === 'cloud-pro' || v === 'paid';
/** Who sat in the deep seat for a route: its `deepBrain`, else `fallback` (the setting, for a turn still deciding), else
 *  null: nothing recorded says who (never a guess). */
export function deepBrainOf(route: { deepBrain?: unknown } | null | undefined, fallback?: DeepBrainValue | null): DeepBrainValue | null {
  return valid(route?.deepBrain) ? route!.deepBrain as DeepBrainValue : fallback ?? null;
}
export const deepLabelOf = (route: { deepBrain?: unknown; paidModel?: unknown; localModel?: unknown } | null | undefined, fallback?: DeepBrainValue | null): string | null => { const b = deepBrainOf(route, fallback);
  // 0.3/0.4: a turn the local seat answered names its local model (a recorded one with no key is Qwen's: only Qwen existed)
  if (b === 'qwen' && valid(route?.deepBrain)) return localNameOfKey(typeof route?.localModel === 'string' ? route.localModel : null);
  return b === 'paid' && typeof route?.paidModel === 'string' && route.paidModel ? route.paidModel : b ? DEEP_BRAIN_LABEL[b] : null; };
/* v6.8.8.8 s7B (F7): a turn LocAI ran a Mac command on says who read it and who did it. TIA › Activity said "Rules only"
   for a turn a deep brain read and LocAI ran (answeredBy "none", with a deepBrain): her deep brain read his sentence and
   called the tool; LocAI ran it and said what happened. One label, read by the Turns tab, Conversations and the session's
   evidence, for the private cloud, Cloud Pro, the paid brain and the on-device read. */
/** F7: who read a turn and who did it, when LocAI did it ("Private cloud read it; LocAI did it"; the on-device read: "Apple
 *  on device read it; LocAI did it"); null for any other turn. Pure. */
export function whoReadLabel(t: { answeredBy?: string | null; route?: { answeredBy?: string; deepBrain?: unknown; paidModel?: unknown; macCommand?: { by?: unknown } | null } | null }): string | null {
  if ((t.answeredBy ?? t.route?.answeredBy) !== 'none') return null;
  const by = t.route?.macCommand?.by, deep = deepLabelOf(t.route);
  if (by === 'command-read') return 'Apple on device read it; LocAI did it';
  if (deep) return `${deep} read it; LocAI did it`;
  if (by === 'deep-brain') return 'The deep brain read it; LocAI did it';
  return null;
}
/** The hybrid's name for the deep brain setting. v6.8.8.7 s5 (U2): with "Apple + Paid Cloud" selected (`paid`, the model's
 *  name), it names the paid model, never the private cloud. */
/** v6.8.8.9 s5 (0.3): is a brain label one of the local models' names (a conversation's dot, the usage pane)? Pure. */
export const isLocalName = (label: string | null | undefined): boolean => !!label && LOCAL_MODEL_PROFILES.some(p => nameOf(p) === label);
export function hybridLabel(setting: 'pcc' | 'qwen', paid?: string | null): string { return paid ? `Apple Intelligence + ${paid}` : setting === 'pcc' ? 'Apple Intelligence + private cloud' : `${seatedName()} + Apple Intelligence`; }
/** LocAI's own reason text (never her words) in the brain's terms: "Qwen" names the deep seat in reasons written before
 *  the brain was known; on a turn the private cloud or Apple on device answered it is shown as that brain. Pure. */
export function reasonInBrainTerms(reason: string, route: { deepBrain?: unknown; localModel?: unknown } | null | undefined): string {
  const b = deepBrainOf(route);
  if (!b || !reason) return reason;
  // v6.8.8.9 s5 (0.3): the local seat's reasons name the local model that answered (a record with no key is Qwen's)
  if (b === 'qwen') { const n = localNameOfKey(typeof route?.localModel === 'string' ? route.localModel : null); return n === 'Qwen' ? reason : reason.replace(/\bQwen\b/g, n); }
  const name = DEEP_BRAIN_SENTENCE[b];
  return reason.replace(/(^|[.:;]\s+)Qwen\b/g, (_m, lead: string) => `${lead}${name[0]!.toUpperCase()}${name.slice(1)}`).replace(/\bQwen\b/g, name);
}
/** The request id prefix and runtime a deep-seat receipt names. v6.8.8.7 s5 (U2): a paid turn's receipt names its provider's
 *  API (`paid-` id, runtime `provider`, its provider as the version), never fm serve or a `pcc-` id. */
export function deepReceiptRuntime(pcc: boolean, paid?: 'gemini' | 'anthropic' | null): { prefix: 'pcc' | 'qwen' | 'paid'; runtime: 'fm-serve' | 'mlx-vlm' | 'provider'; runtimeVersion: 'macos-27' | '0.7.8' | 'gemini' | 'anthropic' } {
  if (paid) return { prefix: 'paid', runtime: 'provider', runtimeVersion: paid };
  return pcc ? { prefix: 'pcc', runtime: 'fm-serve', runtimeVersion: 'macos-27' } : { prefix: 'qwen', runtime: 'mlx-vlm', runtimeVersion: '0.7.8' };
}
