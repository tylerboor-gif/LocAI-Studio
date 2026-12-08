// ── TaiPaidSight (v6.8.8.7 session 4, Gate P5; session 3 L2.2 put a toggle on every source card) — what the paid brain may see ──
// One place (Ty, 12-08: the toggles inside every card "landed kind of sloppily"): one card, "What the paid brain may see", in
// Abilities › Brains and the Hub: one sentence, one control for all at the top, then one row per source (its name and a
// toggle; all off). A source's own card carries only a small tag, "Paid brain: off" or "on", that leads to this card, so every
// card keeps its row's height. Off means the paid brain is never sent that source; Apple's private cloud and Cloud Pro are
// untouched. P6: turning a source on while Zero-egress is on turns Zero-egress off, and this card says so in one line.
import { useState, useSyncExternalStore } from 'react';
import { Card, Toggle } from './ui';
import { loadPaidSight, setPaidMaySee, setAllPaidSight, subscribePaidSight, paidSightRevision, ZERO_EGRESS_OFF_LINE } from '../utils/tai/brains/paidSight';
import { PAID_SEEABLE, paidSourceLabel, type PaidSeeable } from '../utils/tai/sourcePolicy';
import { requestTestLabView } from '../utils/tai/hostBridge';

/* ── the way to the card: a tag on a source's card, or "What it may see" under the paid card, asks for it ── */
let pending = false;
const asks = new Set<() => void>();
/** Open Abilities on Brains and the Hub, at this card. */
export function requestPaidSightCard(): void { pending = true; requestTestLabView('tai-capabilities'); for (const f of [...asks]) f(); }
/** Abilities' workspace listens; `take` says whether a request is waiting (and clears it). */
export const subscribePaidSightRequests = (f: () => void) => { asks.add(f); return () => { asks.delete(f); }; };
export const takePaidSightRequest = (): boolean => { const p = pending; pending = false; return p; };
/** Bring the card into view once it is on screen. */
export const scrollToPaidSightCard = () => { try { requestAnimationFrame(() => document.querySelector('[data-tai-paid-sight-card]')?.scrollIntoView({ block: 'start', behavior: 'smooth' })); } catch { /* no screen */ } };

const capital = (s: string) => `${s[0]!.toUpperCase()}${s.slice(1)}`;
/** The small tag on a source's own card. */
export function PaidSightTag({ source }: { source: PaidSeeable }) {
  useSyncExternalStore(subscribePaidSight, paidSightRevision, paidSightRevision);
  const on = loadPaidSight()[source] === true;
  return <button type="button" className={`tai-chip tai-paid-sight-tag${on ? ' is-on' : ''}`} data-tai-paid-sight-tag={source} data-on={on ? 'on' : 'off'}
    title={`Whether a paid model you choose may be sent ${paidSourceLabel(source)}. Change it in What the paid brain may see.`} onClick={() => requestPaidSightCard()}>Paid brain: {on ? 'on' : 'off'}</button>;
}

/** The one card. */
export function TaiPaidSightCard() {
  useSyncExternalStore(subscribePaidSight, paidSightRevision, paidSightRevision);
  const [note, setNote] = useState('');
  const row = loadPaidSight(), count = PAID_SEEABLE.filter(x => row[x.source] === true).length, all = count === PAID_SEEABLE.length;
  const said = (r: { zeroEgressOff: boolean }) => setNote(r.zeroEgressOff ? ZERO_EGRESS_OFF_LINE : '');
  return <Card className="tai-capability-row" data-tai-paid-sight-card title={<span className="tai-capability-title">What the paid brain may see</span>}
    status={<span className="tai-chip" data-state={count ? 'ready' : 'unknown'}>{count} of {PAID_SEEABLE.length} on</span>}
    control={<Toggle label="Every source" checked={all} showState={false} onChange={v => said(setAllPaidSight(v))} data-tai-paid-sight-all />}
    description="When you choose Apple + Paid Cloud, the paid model is sent only what is on here; everything is off until you turn it on.">
    {note && <p className="tai-fine" role="status" data-tai-paid-sight-zero>{note}</p>}
    <div className="tai-paid-sight-rows">{PAID_SEEABLE.map(x => <div key={x.source} className="tai-paid-sight-row" data-tai-paid-sight={x.source} data-on={row[x.source] === true ? 'on' : 'off'}>
      <Toggle label={capital(x.label)} showLabel checked={row[x.source] === true} onChange={v => said(setPaidMaySee(x.source, v))} />
    </div>)}</div>
  </Card>;
}
