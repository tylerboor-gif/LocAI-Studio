// ── DeepTrial.tsx (v6.8.8.7 session 4, Gate M5) — Ty's own trial of "deep brain first, with tools" ──
// v6.8.8.7 s5 (L4): live for the paid model since L1, so the trial is now for the private cloud only (intents.ts
// deepTrialApplies), and its line says so. v6.8.8.8 s3 (A0): live for the private cloud too; (R4) the switch now turns on
// what is left to try, the on-device command read (router/commandRead.ts).
// One toggle in TIA › Check-up, off, for this run of LocAI only (router/intents.ts setDeepTrial; never saved). On, his own
// conversations run the way the replay's "Deep brain first, with tools" runs: a turn none of LocAI's own rules owns goes
// straight to the deep brain in the seat (the private cloud, or the paid model while "Apple + Paid Cloud" is selected),
// with her tools. It is his choice on his Mac; it changes no default, and the chip on TIA's tab says while it is on.
import { useSyncExternalStore } from 'react';
import { Toggle } from '../ui';
import { deepTrialOn, setDeepTrial, subscribeDeepTrial, deepTrialRevision } from '../../utils/tai/router/intents';

/** R4: the switch now tries what is left: her Mac commands read on this Mac. */
export const DEEP_TRIAL_LABEL = 'Your Mac commands, read on this Mac first: try it';
export function DeepTrialSwitch() {
  useSyncExternalStore(subscribeDeepTrial, deepTrialRevision, deepTrialRevision);
  const on = deepTrialOn();
  return <div className="sk-check-row" data-sk-deep-trial={on ? 'on' : 'off'}>
    <Toggle label={DEEP_TRIAL_LABEL} showLabel checked={on} onChange={setDeepTrial} />
    {/* v6.8.8.8 s3 (A0): both deep brains are live on deep brain first, with tools. (R4): what is left to try is her Mac
        commands read on this Mac first (router/commandRead.ts commandReadNow): a command she reads is run by LocAI and no
        deep brain is asked, so it spends no private-cloud call. */}
    <p className="ins-fine" data-sk-deep-trial-line>{on
      ? 'On until LocAI restarts: your Mac commands (open an app, music, a timer, your shortcuts) are read on this Mac first and run without asking the deep brain. The chip at the top says so.'
      : 'Off. On, your Mac commands (open an app, music, a timer, your shortcuts) are read on this Mac first and run without asking the deep brain, until LocAI restarts.'}</p>
  </div>;
}
