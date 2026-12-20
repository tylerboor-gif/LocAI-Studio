/**
 * v6.8.8.6 session 5B (R5) — the errand pill, beside TIA's composer and on Today: pressing it makes his next message an
 * errand (errands/armed.ts); pressing it again takes that back. Session 6B (C4, E4): it stays with an "act for me"
 * arrangement live; it is the explicit start, and a message after it is never answered as any turn.
 * Session 6C (K3a): on Today it is the shared Button block. It wore the composer's own pill class, whose width is capped
 * at 60% of its box; in Today's section header that box is the pill itself, so it showed "tart an erran". Session 6C (K1):
 * with no arrangement live, the pill is the only way an errand starts.
 * v6.8.8.9 s9 (C1) [Ty, 12-13, 12-18]: "Start an errand" has left the composer. An errand starts when he asks for one, by
 * the tool that starts it today (turn/tools.ts start_errand → errands/errand.ts startErrand, unchanged). The composer's
 * pill renders nothing; Today keeps its pill.
 */
import { useSyncExternalStore } from 'react';
import { Button } from './ui';
import { armErrand, errandArmed, errandArmedRevision, subscribeErrandArmed } from '../utils/tai/errands/armed';

export function ErrandPill({ where }: { where: 'composer' | 'today' }) {
  useSyncExternalStore(subscribeErrandArmed, errandArmedRevision);
  const on = errandArmed();
  const words = on ? 'Errand · your next message' : 'Start an errand';
  const title = on ? 'Your next message to TIA is an errand. Press again to take it back.' : 'Make your next message to TIA an errand she carries for you.';
  if (where === 'composer') return null;
  return <Button size="sm" variant={on ? 'primary' : 'secondary'} aria-pressed={on} data-tai-errand-pill={where} onClick={() => armErrand(!on)} title={title}>{words}</Button>;
}
