// ── DeepTrial.tsx (v6.8.8.7 session 4, Gate M5) — Ty's own trial of "deep brain first, with tools" ──
// v6.8.8.7 s5 (L4): live for the paid model since L1, so the trial is now for the private cloud only (intents.ts
// deepTrialApplies), and its line says so. v6.8.8.8 s3 (A0): live for the private cloud too; nothing is left for it to try.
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
    {/* v6.8.8.8 s3 (A0): both deep brains are live on deep brain first, with tools, so the trial turns nothing on (intents.ts
        deepTrialApplies reads false for both); its line says so. */}
    <p className="ins-fine" data-sk-deep-trial-line>{on
      ? 'On until LocAI restarts. Both "Apple + Private Cloud" and "Apple + Paid Cloud" already go to the deep brain first, with her tools, so this changes nothing now.'
      : 'Off. Both "Apple + Private Cloud" and "Apple + Paid Cloud" already go to the deep brain first, with her tools, so this changes nothing now.'}</p>
  </div>;
}
