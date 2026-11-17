// ── sourcePolicy.ts (v6.8.6.5 Gate 4c, Astra R64-04 / PLAN01) — privacy follows the data ──────────────────────────────
//
// Replaces the v6.8.6.4 whole-conversation Mail containment. Content from a private source (Mail, Reminders; later Contacts
// and the Shelf) carries its restriction into everything made from it, and the restriction is enforced where a request is
// finally packed for an off-device model:
//   · A turn is restricted by what the host read for it (`restrictedSources`, legacy `mailDerived`).
//   · Lineage: a LOCAL answer made with a restricted turn in its context is restricted too (paraphrase never upgrades
//     permission). This is computed here from the conversation order, so it holds even when no route event was recorded.
//     A cloud answer saw only the cloud-safe history, so it is not restricted by lineage.
//   · Summaries inherit their parents' restrictions: the hybrid's `assist-summary` is restricted when any turn it stands
//     for is (and it is never sent off the Mac in this build).
//   · Private Cloud Compute is off-device. Every cloud lane packs through `cloudSafeHistory`.
//   · New source data needs its own permission: general cloud permission never covers a private source. Each source has
//     its own off-device permission, OFF by default (`cloudPrefs.sourceCloud`); nothing in this build turns one on.
//   · TAI memory is learned only from the owner's own explicit statements (memory/learner.ts), never from a source read,
//     so no recalled memory carries a private source's content.
import { explicitOnly } from '../../../scripts/tai-store/explicit-screen.mjs';
import type { TaiRestrictedSource, TaiTurnV1 } from './sessionProtocol';

export const RESTRICTED_SOURCES: readonly TaiRestrictedSource[] = Object.freeze(['mail', 'reminders', 'contacts', 'shelf', 'hands']);
const LABEL: Record<TaiRestrictedSource, string> = { mail: 'Mail', reminders: 'Reminders', contacts: 'Contacts', shelf: 'Shelf documents', hands: 'Hands task facts' };

/** The restrictions a turn carries by itself (what the host read for it). */
export function ownRestrictions(t: TaiTurnV1): TaiRestrictedSource[] {
  return [...new Set([...(t.restrictedSources ?? []), ...(t.mailDerived || (t.role === 'assistant' && t.route?.mailDerived) ? ['mail' as const] : [])])];
}

/** Every turn's effective restrictions: its own, plus lineage for local answers made after a restricted turn. */
export function effectiveRestrictions(history: readonly TaiTurnV1[]): Map<string, TaiRestrictedSource[]> {
  const out = new Map<string, TaiRestrictedSource[]>();
  const seen = new Set<TaiRestrictedSource>();
  for (const t of history) {
    const own = ownRestrictions(t);
    const lineage = t.role === 'assistant' && t.route?.answeredBy !== 'cloud' ? [...seen] : [];
    const all = [...new Set([...own, ...lineage])];
    out.set(t.id, all);
    for (const r of own) seen.add(r);
    for (const r of lineage) seen.add(r);
  }
  return out;
}

/** Sources whose content may go off-device. Empty by default: a private source needs its own permission. */
export type SourceCloudPermissions = Partial<Record<TaiRestrictedSource, boolean>>;

export interface CloudSafe { history: TaiTurnV1[]; withheld: Array<{ id: string; sources: TaiRestrictedSource[] }>; notice: string }
/** The history an off-device request may carry, and what was withheld from it and why. */
export function cloudSafeHistory(history: readonly TaiTurnV1[] | undefined, permitted: SourceCloudPermissions = {}): CloudSafe {
  const list = history ?? [];
  const eff = effectiveRestrictions(list);
  const kept: TaiTurnV1[] = [], withheld: CloudSafe['withheld'] = [];
  for (const t of list) {
    const blocked = (eff.get(t.id) ?? []).filter(r => !permitted[r]);
    // A summary of earlier turns inherits theirs; it is not sent off the Mac at all while any turn is restricted.
    const summaryBlocked = t.id === 'assist-summary' && [...eff.values()].some(v => v.some(r => !permitted[r]));
    // v6.8.7.4 Checkpoint A, decision K: a turn carried from an earlier conversation may go off the Mac only after the
    // explicit-only screen (health, money, another person, mail: the same screen memory noticing and the handover note use).
    const carriedExplicit = t.id.startsWith('carried') && !!explicitOnly(t.role === 'user' ? t.text : t.generatedText);
    if (carriedExplicit && !blocked.length) { withheld.push({ id: t.id, sources: [] }); continue; }
    if (blocked.length || summaryBlocked) withheld.push({ id: t.id, sources: blocked.length ? blocked : [...new Set([...eff.values()].flat())] });
    else kept.push(t);
  }
  const kinds = [...new Set(withheld.flatMap(w => w.sources))];
  return { history: kept, withheld, notice: kinds.length ? sourceLocalNotice(kinds) : '' };
}

/** One line for the owner: what stayed on this Mac. */
export function sourceLocalNotice(kinds: readonly TaiRestrictedSource[]): string {
  const names = kinds.map(k => LABEL[k]);
  const what = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${what} stays on this Mac, so the cloud answer did not see it.`;
}
