// ── DeepTrial.tsx (v6.8.8.7 session 4, Gate M5) — Ty's own trial of "deep brain first, with tools" ──
// v6.8.8.7 s5 (L4): live for the paid model since L1, so the trial is now for the private cloud only (intents.ts
// deepTrialApplies), and its line says so.
// One toggle in TIA › Check-up, off, for this run of LocAI only (router/intents.ts setDeepTrial; never saved). On, his own
// conversations run the way the replay's "Deep brain first, with tools" runs: a turn none of LocAI's own rules owns goes
// straight to the deep brain in the seat (the private cloud, or the paid model while "Apple + Paid Cloud" is selected),
// with her tools. It is his choice on his Mac; it changes no default, and the chip on TIA's tab says while it is on.
import { useSyncExternalStore } from 'react';
import { Toggle } from '../ui';
import { deepTrialOn, setDeepTrial, subscribeDeepTrial, deepTrialRevision } from '../../utils/tai/router/intents';

export const DEEP_TRIAL_LABEL = 'Deep brain first, with tools: try it';
export function DeepTrialSwitch() {
  useSyncExternalStore(subscribeDeepTrial, deepTrialRevision, deepTrialRevision);
  const on = deepTrialOn();
  return <div className="sk-check-row" data-sk-deep-trial={on ? 'on' : 'off'}>
    <Toggle label={DEEP_TRIAL_LABEL} showLabel checked={on} onChange={setDeepTrial} />
    {/* v6.8.8.7 s5 (L4): for the private cloud only; with "Apple + Paid Cloud" this is already how she runs (L1). */}
    <p className="ins-fine" data-sk-deep-trial-line>{on
      ? 'On until LocAI restarts, for the private cloud only: with "Apple + Private Cloud" your own conversations go to the deep brain first, with her tools. The chip at the top says so. With "Apple + Paid Cloud" she already works this way.'
      : 'Off. For the private cloud only: on, your conversations with "Apple + Private Cloud" go to the deep brain first, with her tools, until LocAI restarts. With "Apple + Paid Cloud" she already works this way.'}</p>
  </div>;
}
