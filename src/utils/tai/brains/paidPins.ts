// ── brains/paidPins.ts (v6.8.8.11 session 5, Gate B; Ty 12-22, Option 1 locked) — the paid models he keeps one tap away ──
// Up to three per provider, never mixed. Until he pins or unpins one himself, a provider's pins are the first three it offers
// (brains/paidChoice.ts paidModels: a newly added model comes first), so a new model shows up by itself. Kept on this Mac; a pin
// for a model LocAI no longer holds a record for is skipped, not deleted. This decides what is shown, never who answers.
import { taiPrefGet, taiPrefSet } from '../prefsStore';
import { paidModels, type PaidModel, type PaidProvider } from './paidChoice';

export const PAID_PINS_KEY = 'locai:tai:paid-pinned:v1', PAID_PINS_MAX = 3;
let revision = 0; const listeners = new Set<() => void>();
export const paidPinsRevision = () => revision;
export const subscribePaidPins = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
type Stored = Partial<Record<PaidProvider, string[]>>;
function stored(): Stored {
  try { const v = JSON.parse(taiPrefGet(PAID_PINS_KEY) ?? '{}') as Record<string, unknown>; const ids = (x: unknown) => (Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string') : undefined);
    const g = ids(v?.gemini), a = ids(v?.anthropic); return { ...(g ? { gemini: g } : {}), ...(a ? { anthropic: a } : {}) }; } catch { return {}; }
}
export const modelsOf = (provider: PaidProvider): PaidModel[] => paidModels().filter(m => m.provider === provider);
/** The provider's pinned models, in the order its list has them. */
export function pinnedModels(provider: PaidProvider): PaidModel[] {
  const all = modelsOf(provider), mine = stored()[provider];
  return (mine ? all.filter(m => mine.includes(m.id)) : all).slice(0, PAID_PINS_MAX);
}
/** Pin or unpin. A fourth pin is refused with why, never swapped for one of his. */
export function togglePaidPin(provider: PaidProvider, id: string): { ok: boolean; why?: string } {
  const now = pinnedModels(provider).map(m => m.id), on = now.includes(id);
  if (!on && !modelsOf(provider).some(m => m.id === id)) return { ok: false, why: 'LocAI holds no record for that model.' };
  if (!on && now.length >= PAID_PINS_MAX) return { ok: false, why: `${PAID_PINS_MAX} are pinned already. Unpin one first.` };
  const kept = stored(), mine = kept[provider] ?? now;   // a pin whose record is gone stays in the list, unseen, for when it is back
  try { taiPrefSet(PAID_PINS_KEY, JSON.stringify({ ...kept, [provider]: on ? mine.filter(x => x !== id) : [...mine, id] })); } catch { return { ok: false, why: 'The pin could not be saved.' }; }
  revision++; for (const f of [...listeners]) f();
  return { ok: true };
}
