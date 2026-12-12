// ── MacCommandPills.tsx (v6.8.8.8 session 8, Gate R5) — Abilities › This Mac › "Mac commands": one pill per kind ──
// Each kind of Mac command is read "On this Mac" (Apple's on-device read; LocAI runs it with no deep brain asked) or by the
// "Deep brain". It starts from the kinds Ty ruled live (router/commandRead.ts LIVE_COMMAND_KINDS) and is changed only by
// him; sleep scores each kind on his own sentences (Check-up › Health) and never turns one on or off. It replaces session
// 7B's one switch on Check-up › Skills.
import { useSyncExternalStore } from 'react';
import { Card, Segmented } from './ui';
import { ALL_READ_KINDS, commandKindsNow, commandKindsRevision, setCommandKind, subscribeCommandKinds, type ReadKind } from '../utils/tai/router/commandRead';

export const KIND_SAID: Readonly<Record<ReadKind, string>> = Object.freeze({ open_app: 'Open an app', media: 'Play, pause or skip', play: 'Play something you name', timer: 'Timers', shortcut: 'Your shortcuts', browser: 'A page or a search', calendar_event: 'Add an event', reminder: 'Add a reminder' });
export const PILL_ON = 'On this Mac', PILL_DEEP = 'Deep brain';
type Where = 'mac' | 'deep';
const TABS: ReadonlyArray<{ id: Where; label: string }> = [{ id: 'mac', label: PILL_ON }, { id: 'deep', label: PILL_DEEP }];

/** The card's line: how many kinds are read on this Mac. Pure. */
export function macCommandsLine(on: readonly ReadKind[]): string {
  if (!on.length) return 'Every command goes to the deep brain.';
  return `${on.length} of ${ALL_READ_KINDS.length} kinds are read on this Mac and done without asking the deep brain; the rest go to the deep brain.`;
}
export function MacCommandPills() {
  useSyncExternalStore(subscribeCommandKinds, commandKindsRevision, commandKindsRevision);
  const on = commandKindsNow();
  return <Card title="Mac commands" description={macCommandsLine(on)} data-tai-mac-command-pills>
    <ul className="ui-list" aria-label="Where each kind of Mac command is read">
      {ALL_READ_KINDS.map(k => <li key={k} className="ui-list-row" data-tai-mac-kind={k} data-where={on.includes(k) ? 'mac' : 'deep'}>
        <span className="ui-list-title">{KIND_SAID[k]}</span>
        <Segmented<Where> label={KIND_SAID[k]} tabs={TABS} value={on.includes(k) ? 'mac' : 'deep'} onChange={w => setCommandKind(k, w === 'mac')} />
      </li>)}
    </ul>
  </Card>;
}
