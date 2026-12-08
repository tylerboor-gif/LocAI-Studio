// ── TaiPaidSight (v6.8.8.7 session 3, Gate L2.2) — "The paid brain may see this", one toggle per source, all off ──
// On each source's ability card in Abilities (calendar, Mail, reminders, contacts, notes, files, desk, looks, memory), and,
// for the sources that have no card of their own (Shelf documents, Hands, errands), on one card in Brains & Hub. Off means
// the paid deep brain is never sent that source: a turn that needs it is answered by the next brain in the chart, and
// earlier turns that carried it are left out. Apple's private cloud and Cloud Pro are untouched by these.
import { useSyncExternalStore } from 'react';
import { Card, Toggle } from './ui';
import { loadPaidSight, setPaidMaySee, subscribePaidSight, paidSightRevision } from '../utils/tai/brains/paidSight';
import { paidSourceLabel, type PaidSeeable } from '../utils/tai/sourcePolicy';

export const PAID_SIGHT_LABEL = 'The paid brain may see this';
export function PaidSightToggle({ source }: { source: PaidSeeable }) {
  useSyncExternalStore(subscribePaidSight, paidSightRevision, paidSightRevision);
  const on = loadPaidSight()[source] === true;
  return <div className="taui-control" data-tai-paid-sight={source} data-on={on ? 'on' : 'off'}>
    <Toggle label={source === 'memory' ? 'The paid brain may see her memory of you' : PAID_SIGHT_LABEL} showLabel checked={on} onChange={v => setPaidMaySee(source, v)} />
    <p className="tai-fine">{on ? `A paid deep brain you choose is sent ${paidSourceLabel(source)} when a question needs it.` : `Off: a paid deep brain is never sent ${paidSourceLabel(source)}; Apple's private cloud answers those questions.`}</p>
  </div>;
}
/** The sources with no ability card of their own, on one card in Brains & Hub. */
export function TaiPaidSightCard() {
  return <Card className="tai-capability-row" data-tai-paid-sight-card title={<span className="tai-capability-title">What a paid deep brain may see</span>}
    description="Every source is off until you turn it on, each on its own card in Abilities. These three have no card of their own.">
    {(['shelf', 'hands', 'errand'] as const).map(s => <div key={s}><p className="tai-fine"><strong>{paidSourceLabel(s)[0]!.toUpperCase() + paidSourceLabel(s).slice(1)}</strong></p><PaidSightToggle source={s} /></div>)}
  </Card>;
}
