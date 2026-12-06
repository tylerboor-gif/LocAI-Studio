/**
 * v6.8.8.6 session 5B (R5) — the errand pill, beside TIA's composer and on Today. Shown only while no "act for me"
 * arrangement is live (router/intents.ts LIVE_ACT_ARRANGEMENT is null): pressing it makes his next message an errand
 * (errands/armed.ts); pressing it again takes that back.
 */
import { useSyncExternalStore } from 'react';
import { armErrand, errandArmed, errandArmedRevision, subscribeErrandArmed } from '../utils/tai/errands/armed';
import { LIVE_ACT_ARRANGEMENT } from '../utils/tai/router/intents';

export function ErrandPill({ where }: { where: 'composer' | 'today' }) {
  useSyncExternalStore(subscribeErrandArmed, errandArmedRevision);
  if (LIVE_ACT_ARRANGEMENT !== null) return null;
  const on = errandArmed();
  return (
    <button type="button" className="btn btn-ghost taui-voice-pill" aria-pressed={on} data-tai-errand-pill={where} onClick={() => armErrand(!on)}
      title={on ? 'Your next message to TIA is an errand. Press again to take it back.' : 'Make your next message to TIA an errand she carries for you.'}>
      {on ? 'Errand · your next message' : 'Start an errand'}
    </button>
  );
}
