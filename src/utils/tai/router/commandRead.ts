// ── router/commandRead.ts (v6.8.8.7 session 4, Gates H5 and C5) — his Mac commands, read on this Mac ──
// Ty (12-08): her Mac commands (open an app, music control, a timer, one of his approved shortcuts) are read on device, not
// only by the deep brain. One small typed call to Apple's on-device model, asked beside the routing decision as the turn
// facts are, says which command his message is and its details, or none. It is not a field of the routing decision. When
// it names a command, LocAI runs it through the dispatcher (mac/commands.ts: the ability's "Asks first" or "On her own"
// pill decides) and says what it did in its own marked line; no deep brain is asked and nothing leaves the Mac, so it works
// with Zero-egress on and with the private cloud at its limit.
//   · Two candidates, measured before either is live (probe stage route-1, part `commands`, on device only, at no cost to
//     the private cloud's allowance): `own-call` (its own typed call) and `turn-facts` (its fields added to the turn-facts
//     call). LIVE_COMMAND_READ names the one in use; null: off.
//   · v6.8.8.7 s5 (F13): not set live in this build. Ty's run on 12-08 (probe stage route-1, part `commands`): its own call
//     18 of 28 right, 2 false starts of 22, 1 of 8 pairs, 878 ms added; in the turn-facts call 18, 6, 0, 1,227 ms. Live on
//     his Mac it read "30 seconds" as 30 minutes and asked "Open Notes?" after "play a song". His trial switch no longer
//     turns it on (it did as TRIAL_COMMAND_READ, retired here); the probe step stays. Her Mac commands go through the deep
//     brain's tools (turn/tools.ts). Carried to v6.8.8.8.
//   · The deep brain keeps the same tools (turn/tools.ts).
import { PERSONA_RECORD } from '../personaRecord';
import { MEDIA_APPS, MEDIA_ACTIONS, cleanAppName, timerMinutes, timerLabel, type MacCommand, type MediaAction, type MediaApp } from '../mac/macCommand';

export const COMMAND_READ_ARRANGEMENTS = Object.freeze(['own-call', 'turn-facts'] as const);
export type CommandReadArrangement = typeof COMMAND_READ_ARRANGEMENTS[number];
/** The arrangement in use; null: not read (F13: not live in this build; a winner, when one is measured, goes here). */
export const LIVE_COMMAND_READ: CommandReadArrangement | null = null;
/** Whether the command read is asked this turn, and how: only as LIVE_COMMAND_READ says (his trial switch does not turn it on). */
export const commandReadNow = (): CommandReadArrangement | null => LIVE_COMMAND_READ;

const TIA = PERSONA_RECORD.spokenName, HIM = PERSONA_RECORD.boss.name;
/** The commands the read can name (C5: and the timer's). */
export const COMMAND_KINDS = Object.freeze(['none', 'open_app', 'media', 'shortcut', 'set_timer', 'cancel_timer', 'time_left'] as const);
export type CommandKind = typeof COMMAND_KINDS[number];
/** The one instruction of its own call. */
export const COMMAND_CALL_INSTRUCTIONS = `Read ${HIM}'s message to ${TIA}. Say whether he tells her to do something on his Mac right now, and what. Use none for anything else.`;

/** The fields, for its own call or added to the turn-facts call. `shortcuts`: his approved shortcuts' exact names. Pure. */
export function commandFields(shortcuts: readonly string[] = []) {
  const kinds = COMMAND_KINDS.filter(k => k !== 'shortcut' || shortcuts.length);
  return Object.freeze([
    Object.freeze({ name: 'command', kind: 'enum', choices: [...kinds], description: `none unless ${HIM} tells ${TIA} to do one of these on his Mac now. open_app: open an app. media: play, pause, skip ahead or go back in Music, TV or Spotify.${shortcuts.length ? ' shortcut: do what one of his shortcuts in the shortcut field does.' : ''} set_timer: start a timer. cancel_timer: cancel a timer. time_left: how long is left on his timer. A question about apps, music, timers or shortcuts, something he mentions in passing, or a request for anything else is none.` }),
    Object.freeze({ name: 'app_name', kind: 'string', description: 'For open_app: the app\'s name as he said it. Otherwise empty.' }),
    Object.freeze({ name: 'media_app', kind: 'enum', choices: ['none', ...MEDIA_APPS], description: 'For media: which app; music when he names none. Otherwise none.' }),
    Object.freeze({ name: 'media_action', kind: 'enum', choices: ['none', ...MEDIA_ACTIONS], description: 'For media: play, pause, next or previous. Otherwise none.' }),
    // v6.8.8.7 s5 (F2): a string LocAI parses (mac/macCommand.ts timerMinutes): LocAI Senses' `decide` takes enum, boolean
    // and string fields only (scripts/tai-native/apple-decide-kinds.mjs); a number field failed every read on his Mac.
    Object.freeze({ name: 'minutes', kind: 'string', description: 'For set_timer: how long, in minutes, as a number written in digits (a minute and a half is 1.5). Otherwise empty.' }),
    Object.freeze({ name: 'timer_label', kind: 'string', description: 'For set_timer or cancel_timer: what the timer is for, when he says (tea, pasta). Otherwise empty.' }),
    ...(shortcuts.length ? [Object.freeze({ name: 'shortcut', kind: 'enum', choices: ['none', ...shortcuts], description: 'For shortcut: the one of his shortcuts that does what he asks. Otherwise none.' })] : []),
    /* v6.8.8.7 s5 (F6): a second command in the same message, in his order (open an app, then play in it). Its own few
       fields; a second media command uses media_app (music when none). Kept within Senses' 16 fields with the turn facts. */
    Object.freeze({ name: 'then_command', kind: 'enum', choices: [...kinds], description: `none unless the same message also tells ${TIA} to do a second one of these after the first, in his order. Otherwise none.` }),
    Object.freeze({ name: 'then_app_name', kind: 'string', description: 'For a second open_app: the app\'s name as he said it. Otherwise empty.' }),
    Object.freeze({ name: 'then_media_action', kind: 'enum', choices: ['none', ...MEDIA_ACTIONS], description: 'For a second media: play, pause, next or previous. Otherwise none.' }),
    Object.freeze({ name: 'then_minutes', kind: 'string', description: 'For a second set_timer: how long, in minutes, as a number written in digits. Otherwise empty.' }),
    ...(shortcuts.length ? [Object.freeze({ name: 'then_shortcut', kind: 'enum', choices: ['none', ...shortcuts], description: 'For a second shortcut: which of his shortcuts. Otherwise none.' })] : []),
  ]);
}
export const commandSchema = (shortcuts: readonly string[] = []) => Object.freeze({ name: 'TaiMacCommand', fields: commandFields(shortcuts) });

/** The command the values name, or null (none, or details the host cannot use). Pure. */
export function commandOf(values: unknown, shortcuts: readonly string[] = []): MacCommand | null {
  const v = (values as Record<string, unknown> | null) ?? {};
  switch (v.command) {
    case 'open_app': { const name = cleanAppName(v.app_name); return name ? { kind: 'open_app', name } : null; }
    case 'media': {
      const app = (MEDIA_APPS as readonly unknown[]).includes(v.media_app) ? v.media_app as MediaApp : 'music';
      return (MEDIA_ACTIONS as readonly unknown[]).includes(v.media_action) ? { kind: 'media', app, action: v.media_action as MediaAction } : null;
    }
    case 'shortcut': return typeof v.shortcut === 'string' && shortcuts.includes(v.shortcut) ? { kind: 'shortcut', name: v.shortcut } : null;
    case 'set_timer': { const minutes = timerMinutes(v.minutes); return minutes ? { kind: 'set_timer', minutes, label: timerLabel(v.timer_label) } : null; }
    case 'cancel_timer': return { kind: 'cancel_timer', label: timerLabel(v.timer_label) };
    case 'time_left': return { kind: 'time_left' };
    default: return null;
  }
}
/** v6.8.8.7 s5 (F6): the commands the values name, in his order: the first, then a second when the read named one (at most
 *  two). The second's details are read from its own fields (a second media command shares media_app). Pure. */
export function commandsOf(values: unknown, shortcuts: readonly string[] = []): MacCommand[] {
  const v = (values as Record<string, unknown> | null) ?? {}, first = commandOf(v, shortcuts);
  if (!first) return [];
  const then = typeof v.then_command === 'string' && v.then_command !== 'none' ? commandOf({ command: v.then_command, app_name: v.then_app_name, media_app: v.media_app, media_action: v.then_media_action, minutes: v.then_minutes, shortcut: v.then_shortcut }, shortcuts) : null;
  return then ? [first, then] : [first];
}
