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
import type { TaiPaidSource, TaiRestrictedSource, TaiTurnV1 } from './sessionProtocol';

export const RESTRICTED_SOURCES: readonly TaiRestrictedSource[] = Object.freeze(['mail', 'reminders', 'contacts', 'shelf', 'hands']);
const LABEL: Record<TaiRestrictedSource, string> = { mail: 'Mail', reminders: 'Reminders', contacts: 'Contacts', shelf: 'Shelf documents', hands: 'Hands task facts' };

/* v6.8.8.7 s3 (Gate L2): the paid deep brain's lane. Every source it could see is off until Ty turns it on (Abilities: "The
   paid brain may see this", one toggle per source, and one for her memory of him). The five private sources keep their
   policy for every lane; the other seven (sessionProtocol `TaiPaidSource`) are counted ONLY for the paid lane, so nothing
   changes for the private cloud, Cloud Pro, MacGPT, memory noticing or the web's ask-first rule. */
export type PaidSeeable = TaiRestrictedSource | TaiPaidSource;
export const PAID_SEEABLE: ReadonlyArray<{ source: PaidSeeable; label: string }> = Object.freeze([
  { source: 'calendar', label: 'your calendar' }, { source: 'mail', label: 'your Mail' }, { source: 'reminders', label: 'your reminders' },
  { source: 'contacts', label: 'your contacts' }, { source: 'notes', label: 'your notes' }, { source: 'spotlight', label: 'your files (Spotlight results)' },
  { source: 'shelf', label: 'your Shelf documents' }, { source: 'hands', label: 'what Hands is doing' }, { source: 'desk', label: 'your desk and screen descriptions' },
  { source: 'look', label: 'pictures and looks' }, { source: 'errand', label: 'your errands' }, { source: 'memory', label: 'her memory of you' },
  /* v6.8.8.9 s3 (D3.4): a document's text (the parts of a file he has open with her); off by default, as every switch here */ { source: 'documents', label: 'your documents' },
  /* v6.8.8.10 s2 (Gate A): what the Desktop Bridge read (Finder selection, the tab in front, the clipboard); off by default */ { source: 'desktop', label: 'what you have open (Finder, the tab in front, the clipboard)' },
  /* v6.8.8.13 s5 (Gate A): what her locai_code tool read of LocAI's own files; off by default */ { source: 'locaiCode', label: "LocAI's own source code" }]);
export const paidSourceLabel = (s: PaidSeeable) => PAID_SEEABLE.find(x => x.source === s)?.label ?? s;

/** The restrictions a turn carries by itself (what the host read for it). With `paid`, also its paid-brain sources, and a
 *  turn carried from an earlier conversation counts as her memory of him. */
export function ownRestrictions(t: TaiTurnV1, o: { paid?: boolean } = {}): PaidSeeable[] {
  const base: PaidSeeable[] = [...(t.restrictedSources ?? []), ...(t.mailDerived || (t.role === 'assistant' && t.route?.mailDerived) ? ['mail' as const] : [])];
  if (o.paid) base.push(...(t.paidSources ?? []), ...(t.id.startsWith('carried') || t.id === 'assist-summary' ? ['memory' as const] : []));
  return [...new Set(base)];
}

/** Every turn's effective restrictions: its own, plus lineage for local answers made after a restricted turn. With `paid`,
 *  the paid-brain sources count too (for that lane's packing only). */
export function effectiveRestrictions(history: readonly TaiTurnV1[]): Map<string, TaiRestrictedSource[]>;
export function effectiveRestrictions(history: readonly TaiTurnV1[], o: { paid: true }): Map<string, PaidSeeable[]>;
export function effectiveRestrictions(history: readonly TaiTurnV1[], o: { paid?: boolean } = {}): Map<string, PaidSeeable[]> {
  const out = new Map<string, PaidSeeable[]>();
  const seen = new Set<PaidSeeable>();
  for (const t of history) {
    const own = ownRestrictions(t, o);
    // v6.8.8.7 s5 (F1): for the paid lane, a reply the paid brain itself wrote was packed through this same policy, so it
    // was sent nothing withheld and inherits nothing; what it saw was already the paid brain's to see.
    const paidWrote = !!o.paid && t.role === 'assistant' && t.route?.deepBrain === 'paid';
    // v6.8.8.13 s5: a carried turn's marks were worked out in its own conversation (memory/thread.ts), lineage included; the carried summary before it
    // stands for the whole of that conversation and says nothing about this one turn.
    const lineage = t.role === 'assistant' && t.route?.answeredBy !== 'cloud' && !paidWrote && !t.id.startsWith('carried') ? [...seen] : [];
    const all = [...new Set([...own, ...lineage])];
    out.set(t.id, all);
    for (const r of own) seen.add(r);
    for (const r of lineage) seen.add(r);
  }
  return out;
}

/** v6.8.8.13 s5: the marks a turn takes with it into another conversation, or a summary takes from the turns it stands for. Cause: only the five private
 *  sources went along, so an answer made from what a paid brain may not see (LocAI's source, what he had open, his calendar) lost its mark there, and
 *  the paid brain was sent it. `memory` is not one of them: a carried turn and a summary count as her memory of him by what they are. Pure. */
export function sourceMarks(sources: readonly PaidSeeable[], paid: readonly PaidSeeable[] = []): { restrictedSources?: TaiRestrictedSource[]; paidSources?: TaiPaidSource[] } {
  const five = (x: PaidSeeable): x is TaiRestrictedSource => (RESTRICTED_SOURCES as readonly string[]).includes(x);
  const own = sources.filter(five), more = paid.filter((x): x is TaiPaidSource => !five(x) && x !== 'memory');
  return { ...(own.length ? { restrictedSources: own } : {}), ...(more.length ? { paidSources: more } : {}) };
}
/** Sources whose content may go off-device. Empty by default: a private source needs its own permission. */
export type SourceCloudPermissions = Partial<Record<PaidSeeable, boolean>>;

export interface CloudSafe { history: TaiTurnV1[]; withheld: Array<{ id: string; sources: PaidSeeable[] }>; notice: string }
/** The history an off-device request may carry, and what was withheld from it and why. v6.8.8.7 s3 (L2.3): `paid` packs
 *  for the paid deep brain: its row is Ty's toggles, and the paid-brain sources count as well. */
export function cloudSafeHistory(history: readonly TaiTurnV1[] | undefined, permitted: SourceCloudPermissions = {}, o: { paid?: boolean } = {}): CloudSafe {
  const list = history ?? [];
  const eff: Map<string, PaidSeeable[]> = o.paid ? effectiveRestrictions(list, { paid: true }) : effectiveRestrictions(list);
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
export function sourceLocalNotice(kinds: readonly PaidSeeable[]): string {
  const names = kinds.map(k => (k in LABEL ? LABEL[k as TaiRestrictedSource] : paidSourceLabel(k)));
  const what = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${what} stays on this Mac, so the cloud answer did not see it.`;
}
