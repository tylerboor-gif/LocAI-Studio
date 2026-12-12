// ── CommandReadSwitch.tsx (v6.8.8.8 session 7B, Gate L, L1b; was DeepTrial.tsx, v6.8.8.7 session 4 to v6.8.8.8 session 7) ──
// His one switch on TIA › Check-up › Skills: his Mac commands read on this Mac, on by default and kept on this Mac
// (router/intents.ts commandReadOn). On, a sentence is read on this Mac first, and the kinds that are live
// (router/commandRead.ts LIVE_COMMAND_KINDS) are run by LocAI with no deep brain asked; anything else goes to the deep brain
// as before. Off, every sentence goes to the deep brain. It was a trial ("try it") until Ty's run named the kinds; it is the
// control now. Session 8 replaces it with one pill per kind.
import { useSyncExternalStore } from 'react';
import { Toggle } from '../ui';
import { commandReadOn, setCommandReadOn, subscribeCommandRead, commandReadRevision } from '../../utils/tai/router/intents';
import { LIVE_COMMAND_KINDS, type ReadKind } from '../../utils/tai/router/commandRead';

export const COMMAND_READ_LABEL = 'Read your Mac commands on this Mac';
const KIND_SAID: Readonly<Record<ReadKind, string>> = { open_app: 'opening an app', media: 'play, pause or skip in your music', play: 'playing something you name', timer: 'timers', shortcut: 'your shortcuts', browser: 'a page or a search in a browser you name', calendar_event: 'adding an event', reminder: 'adding a reminder' };
/** The switch's line, on or off, naming the kinds read on this Mac. Pure. */
export function commandReadLine(on: boolean, kinds: readonly ReadKind[] = LIVE_COMMAND_KINDS): string {
  const list = kinds.map(k => KIND_SAID[k]), said = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] ?? 'nothing';
  return on
    ? `On: ${said} are read on this Mac and done without asking the deep brain. Anything else goes to the deep brain.`
    : 'Off: every sentence goes to the deep brain, as before.';
}
export function CommandReadSwitch() {
  useSyncExternalStore(subscribeCommandRead, commandReadRevision, commandReadRevision);
  const on = commandReadOn();
  return <div className="sk-check-row" data-sk-command-read={on ? 'on' : 'off'}>
    <Toggle label={COMMAND_READ_LABEL} showLabel checked={on} onChange={setCommandReadOn} />
    <p className="ins-fine" data-sk-command-read-line>{commandReadLine(on)}</p>
  </div>;
}
