// ── brains/paidSight.ts (v6.8.8.7 session 3, Gate L2) — what the paid deep brain may see ──
// Every source the paid brain could see is off until Ty turns it on. v6.8.8.7 s4 (P5): one card, "What the paid brain may
// see", in Abilities › Permissions & Sources, with one row per source and one control for all; each source's own card
// carries only a tag that leads there. The private cloud and Cloud Pro are untouched.
//   · This turn: the sources LocAI read for it (`context.readFrom`, set where the host reads them). A turn that needs one he
//     has left off is answered by the next brain in the chart that may see it, and LocAI says so once (deepSeat.ts).
//   · Earlier turns that carried a withheld source are left out of what the paid brain is sent (sourcePolicy.ts
//     cloudSafeHistory with this row and `paid`), and so is her memory pack while memory is off (qwenResponder.ts).
//   · The toggles are kept on this Mac (prefsStore), never sent anywhere.
import { taiPrefGet, taiPrefSet } from '../prefsStore';
import { saveCloudPrefs, zeroEgressChosen } from '../cloudPrefs';
import { selectPaidCard } from './paidChoice';
import { PAID_SEEABLE, paidSourceLabel, type PaidSeeable, type SourceCloudPermissions } from '../sourcePolicy';

export const PAID_SIGHT_KEY = 'locai:tai:paid-sight:v1';
const ALL = new Set<string>(PAID_SEEABLE.map(x => x.source));
let revision = 0;
const listeners = new Set<() => void>();
export const subscribePaidSight = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const paidSightRevision = () => revision;

/** His toggles: the sources the paid brain may see. Anything unreadable reads all off. */
export function loadPaidSight(): SourceCloudPermissions {
  try {
    const v = JSON.parse(taiPrefGet(PAID_SIGHT_KEY) ?? '{}') as Record<string, unknown>;
    return Object.fromEntries(Object.entries(v ?? {}).filter(([k, on]) => ALL.has(k) && on === true).map(([k]) => [k, true])) as SourceCloudPermissions;
  } catch { return {}; }
}
const writeSight = (next: SourceCloudPermissions) => {
  try { taiPrefSet(PAID_SIGHT_KEY, JSON.stringify(next)); } catch { /* the earlier choice stands */ }
  revision++; for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks the toggle */ } }
};
/* v6.8.8.7 s4 (P6): Zero-egress and the paid brain agree, both ways, here and only here. Turning a source on turns
   Zero-egress off (the caller says so in one line where he did it: `zeroEgressOff`); turning Zero-egress on turns every
   source off, and leaves the paid card, and the sources stay off when Zero-egress is turned off again. */
/** One source on or off. `zeroEgressOff`: turning it on turned Zero-egress off. */
export function setPaidMaySee(source: PaidSeeable, on: boolean): { zeroEgressOff: boolean } {
  if (!ALL.has(source)) return { zeroEgressOff: false };
  const next = { ...loadPaidSight(), [source]: on };
  if (!on) delete (next as Record<string, unknown>)[source];
  const zeroEgressOff = on && zeroEgressChosen();   // v6.8.8.13 s1: his choice only; damaged settings keep everything on the Mac until he chooses
  if (zeroEgressOff) saveCloudPrefs({ zeroEgress: false });
  writeSight(next);
  return { zeroEgressOff };
}
/** P5: the one control at the top of the card: every source on, or every source off. */
export function setAllPaidSight(on: boolean): { zeroEgressOff: boolean } {
  const zeroEgressOff = on && zeroEgressChosen();
  if (zeroEgressOff) saveCloudPrefs({ zeroEgress: false });
  writeSight(on ? Object.fromEntries([...ALL].map(k => [k, true])) as SourceCloudPermissions : {});
  return { zeroEgressOff };
}
/** The Zero-egress switch: on turns every paid source off and leaves the paid card ("Apple + Private Cloud" is selected). */
export function setZeroEgress(on: boolean): void {
  if (on) { writeSight({}); selectPaidCard(false); }
  saveCloudPrefs({ zeroEgress: on });
}
/** The line LocAI says where he turned a source on while Zero-egress was on. */
export const ZERO_EGRESS_OFF_LINE = 'Zero-egress is off now, because the paid brain may see this.';
/** The paid lane's row for cloudSafeHistory. */
export const paidLaneRow = (): SourceCloudPermissions => loadPaidSight();
export const paidMaySee = (s: PaidSeeable): boolean => loadPaidSight()[s] === true;
/** Of this turn's sources, the ones he has left off, in words ("your calendar and your Mail"), or null. Pure over the row. */
export function withheldOf(sources: readonly PaidSeeable[] | undefined, row: SourceCloudPermissions = loadPaidSight()): { sources: PaidSeeable[]; words: string } | null {
  const off = [...new Set(sources ?? [])].filter(s => row[s] !== true);
  if (!off.length) return null;
  const names = off.map(paidSourceLabel);
  return { sources: off, words: names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` };
}

/** Which ability card carries which source's toggle (Abilities). */
export const PAID_SIGHT_OF_CAPABILITY: Readonly<Record<string, PaidSeeable>> = Object.freeze({
  'sense.calendar.read': 'calendar', 'sense.mail.read': 'mail', 'sense.reminders.read': 'reminders', 'sense.contacts.read': 'contacts',
  'notes.read': 'notes', 'sense.spotlight.search': 'spotlight', 'sense.desk.look': 'desk', 'sense.look': 'look', 'memory.recall': 'memory',
  /* v6.8.8.10 s2 (Gate A) */ 'sense.desktop.finder': 'desktop', 'sense.desktop.browser': 'desktop', 'sense.desktop.clipboard': 'desktop',
  /* v6.8.8.13 s5 (Gate A) */ 'locai.code.read': 'locaiCode',
});
