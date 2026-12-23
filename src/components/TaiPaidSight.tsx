// ── TaiPaidSight (v6.8.8.7 session 4, Gate P5; session 3 L2.2 put a toggle on every source card) — what the paid brain may see ──
// v6.8.8.11 s5 (Gate C2; Ty 12-22, locked): each source's switch is on its own row in Abilities › Permissions & Sources, beside its
// On and its Ask first; all of them together are Overview's "What cloud brains may see". The card that listed them a third time is
// gone. Off means a paid or realtime brain is never sent that source; Apple's private cloud and Cloud Pro are untouched. P6: turning
// one on while Zero-egress is on turns Zero-egress off, and the row says so.
import { useState, useSyncExternalStore } from 'react';
import { Toggle } from './ui';
import { loadPaidSight, setPaidMaySee, subscribePaidSight, paidSightRevision, ZERO_EGRESS_OFF_LINE } from '../utils/tai/brains/paidSight';
import { paidSourceLabel, type PaidSeeable } from '../utils/tai/sourcePolicy';
import { requestTestLabView } from '../utils/tai/hostBridge';

/* ── the way to them all: "What it may see" under the paid card asks for it ── */
let pending = false;
const asks = new Set<() => void>();
/** Open Abilities on Overview, at "What cloud brains may see". */
export function requestPaidSightCard(): void { pending = true; requestTestLabView('tai-capabilities'); for (const f of [...asks]) f(); }
/** Abilities' workspace listens; `take` says whether a request is waiting (and clears it). */
export const subscribePaidSightRequests = (f: () => void) => { asks.add(f); return () => { asks.delete(f); }; };
export const takePaidSightRequest = (): boolean => { const p = pending; pending = false; return p; };
/** Bring the card into view once it is on screen. */
export const scrollToPaidSightCard = () => { try { requestAnimationFrame(() => document.querySelector('[data-tai-control-master="cloud-see"]')?.scrollIntoView({ block: 'start', behavior: 'smooth' })); } catch { /* no screen */ } };

/** v6.8.8.11 s5 (Gate C2): a source's own "Cloud may see", in its row. The same switch as its pill under Overview › What cloud
 *  brains may see. Apple's private cloud is not one of these brains: it reads what she reads. */
export function CloudMaySee({ source }: { source: PaidSeeable }) {
  useSyncExternalStore(subscribePaidSight, paidSightRevision, paidSightRevision);
  const [note, setNote] = useState(''), on = loadPaidSight()[source] === true, name = paidSourceLabel(source);
  return <><Toggle label={`Cloud may see ${name}`} checked={on} onChange={v => setNote(setPaidMaySee(source, v).zeroEgressOff ? ZERO_EGRESS_OFF_LINE : '')} data-tai-cloud-may-see={source} />
    {note && <span className="ui-note" role="status" data-tai-paid-sight-zero>{note}</span>}</>;
}
