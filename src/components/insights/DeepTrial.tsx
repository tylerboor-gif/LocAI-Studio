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
import { TRIAL_COMMAND_KINDS, type ReadKind } from '../../utils/tai/router/commandRead';

/** R4: the switch now tries what is left: her Mac commands read on this Mac. */
export const DEEP_TRIAL_LABEL = 'Your Mac commands, read on this Mac first: try it';
/* v6.8.8.8 s7 (A8): the line says what the switch does now. The read acts only on the kinds his run left with no false start
   and no wrong action (commandRead.ts TRIAL_COMMAND_KINDS); with none yet, it reads and runs nothing itself. */
const KIND_SAID: Readonly<Record<ReadKind, string>> = { open_app: 'opening an app', media: 'play, pause or skip in your music', play: 'playing something you name', timer: 'a timer', shortcut: 'your shortcuts', browser: 'a page or a search in a browser you name', calendar_event: 'adding an event', reminder: 'adding a reminder' };
/** The switch's line, on or off, for the kinds the read may act on. Pure. */
export function deepTrialLine(on: boolean, kinds: readonly ReadKind[] = TRIAL_COMMAND_KINDS): string {
  if (!kinds.length) return on
    ? 'On until LocAI restarts: each sentence is read on this Mac first, but none of your Mac commands is run from that read yet, so every sentence still goes to the deep brain. The chip at the top says so.'
    : 'Off. On, each sentence is read on this Mac first, but none of your Mac commands is run from that read yet: every sentence still goes to the deep brain. Until LocAI restarts.';
  const list = kinds.map(k => KIND_SAID[k]), said = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]!;
  return on
    ? `On until LocAI restarts: ${said} are read on this Mac and run without asking the deep brain; anything else goes to the deep brain as before. The chip at the top says so.`
    : `Off. On, ${said} are read on this Mac and run without asking the deep brain, until LocAI restarts; anything else goes to the deep brain as before.`;
}
export function DeepTrialSwitch() {
  useSyncExternalStore(subscribeDeepTrial, deepTrialRevision, deepTrialRevision);
  const on = deepTrialOn();
  return <div className="sk-check-row" data-sk-deep-trial={on ? 'on' : 'off'}>
    <Toggle label={DEEP_TRIAL_LABEL} showLabel checked={on} onChange={setDeepTrial} />
    {/* v6.8.8.8 s3 (A0): both deep brains are live on deep brain first, with tools. (R4): what is left to try is her Mac
        commands read on this Mac first (router/commandRead.ts commandReadNow). s7 (A8): it says which it runs. */}
    <p className="ins-fine" data-sk-deep-trial-line>{deepTrialLine(on)}</p>
  </div>;
}
