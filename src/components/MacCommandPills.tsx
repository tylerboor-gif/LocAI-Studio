// ── MacCommandPills.tsx (v6.8.8.8 session 8, Gate R5) — Abilities › Automations & Retention › Advanced › "Mac commands": one pill per kind ──
// Each kind of Mac command is read "On this Mac" (Apple's on-device read; LocAI runs it with no deep brain asked) or by the
// "Deep brain". It starts from router/commandRead.ts LIVE_COMMAND_KINDS (none since v6.9.1 session 1: a turn goes straight to the
// brain with her tools) and is changed only by him; sleep scores each kind on his own sentences (Check-up › System & Spend) and never turns one on or off. It replaces session
// 7B's one switch on Check-up › Skills.
// v6.8.8.9 session 10 (Z2, PLAN session 6: "The Mac commands card joins the stacked cards"): the card was a list of eight
// setting rows, each with its own two-way choice, three to seven times the height of its neighbours on This Mac, so the stack of
// cards beside it broke into a gap. It is now a card like them: its title line with its count, its line, and the eight kinds as
// one row of pills, as the masters on Controls have them. A lit pill (the black pill) is a kind read on this Mac; the others go
// to the deep brain. The same store as before (commandRead.ts setCommandKind); nothing about where a kind is read changed.
import { useSyncExternalStore } from 'react';
import { Badge, Card, Toggle } from './ui';
import { ALL_READ_KINDS, commandKindsNow, commandKindsRevision, setCommandKind, subscribeCommandKinds, type ReadKind } from '../utils/tai/router/commandRead';
import { MUSIC_LIBRARY_PILL, musicLibraryLine, musicLibraryOn, musicLibraryReady, musicLibraryRevision, musicLibraryState, setMusicLibraryOn, subscribeMusicLibrary } from '../utils/tai/mac/musicLibrary';

export const KIND_SAID: Readonly<Record<ReadKind, string>> = Object.freeze({ open_app: 'Open an app', media: 'Play, pause or skip', play: 'Play something you name', timer: 'Timers', shortcut: 'Your shortcuts', browser: 'A page or a search', calendar_event: 'Add an event', reminder: 'Add a reminder' });
export const PILL_ON = 'On this Mac', PILL_DEEP = 'Deep brain';
/** The card's foot: what a lit pill means. */
export const MAC_COMMANDS_FOOT = `A lit pill: ${PILL_ON}. The others: ${PILL_DEEP}.`;

/** The card's line: how many kinds are read on this Mac. Pure. */
export function macCommandsLine(on: readonly ReadKind[]): string {
  if (!on.length) return 'Every command goes straight to the deep brain. “Pause” and a plain timer are done at once, with no model.';
  return `${on.length} of ${ALL_READ_KINDS.length} kinds are read on this Mac first, which adds 2 to 5 seconds to most turns; the rest go straight to the deep brain.`;
}
/** The card's status chip: the count on this Mac (grey: where a command is read is not news). Pure. */
export function macCommandsChip(on: readonly ReadKind[]): string {
  return on.length === 0 ? 'All to the deep brain' : `${on.length} of ${ALL_READ_KINDS.length} on this Mac`;
}
/** s9 (Y3): why a play he put on this Mac goes to the deep brain all the same (his Music library not read). Pure. */
export const PLAY_NEEDS_LIBRARY = `Goes to the deep brain until “${MUSIC_LIBRARY_PILL}” is on and macOS allows it: a play on this Mac is only of a name in your library.`;
export function MacCommandPills() {
  useSyncExternalStore(subscribeCommandKinds, commandKindsRevision, commandKindsRevision);
  useSyncExternalStore(subscribeMusicLibrary, musicLibraryRevision, musicLibraryRevision);
  const on = commandKindsNow(), library = musicLibraryReady();
  return <Card title="Mac commands" status={<Badge tone="neutral" data-tai-mac-commands-chip>{macCommandsChip(on)}</Badge>} description={macCommandsLine(on)} foot={MAC_COMMANDS_FOOT} data-tai-mac-command-pills>
    <div className="ui-chipfilter tai-controls-pills" role="group" aria-label="Where each kind of Mac command is read: a lit pill on this Mac, the others by the deep brain">
      {ALL_READ_KINDS.map(k => { const here = on.includes(k);
        return <button key={k} type="button" className={`ui-chip${here ? ' is-selected' : ''}`} aria-pressed={here} data-tai-mac-kind={k} data-where={here ? 'mac' : 'deep'}
          title={here ? PILL_ON : PILL_DEEP} onClick={() => setCommandKind(k, !here)}>{KIND_SAID[k]}</button>; })}
    </div>
    {on.includes('play') && !library && <p className="tai-fine tai-controls-line" data-tai-play-needs-library>{KIND_SAID.play}: {PLAY_NEEDS_LIBRARY}</p>}
  </Card>;
}

/** v6.8.8.8 s9 (Y5): Abilities › Automations & Retention › Advanced › "Use my Music library's names": off until he turns it on; on, LocAI Senses
 *  reads his library on this Mac (macOS asks once). Its line says how many names were read, never a name. */
export function MusicLibraryPill() {
  useSyncExternalStore(subscribeMusicLibrary, musicLibraryRevision, musicLibraryRevision);
  const on = musicLibraryOn();
  return <Card title={MUSIC_LIBRARY_PILL} description={musicLibraryLine(on, musicLibraryState())} control={<Toggle checked={on} onChange={setMusicLibraryOn} label={MUSIC_LIBRARY_PILL} />} data-tai-music-library-pill />;
}
