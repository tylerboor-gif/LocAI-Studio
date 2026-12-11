// ── router/commandRead.ts (v6.8.8.8 session 3, Gate R) — his Mac commands, read on this Mac as small questions ──
// Ty (12-08): her Mac commands are read on device, not only by the deep brain. v6.8.8.7 built it as one typed call of
// thirteen fields (or those fields inside the turn-facts call); on his Mac it read 18 of 28 commands right, 2 false starts
// of 22, 1 of 8 two-command sentences, and added about 880 ms to a turn that was not a command; live it set 30 minutes for
// "30 seconds" and asked "Open Notes?" after "play a song". It is rewritten here as two small questions (R1):
//   1. one small `decide`: what, if anything, he is telling her to do on his Mac now, and whether a second thing follows
//      (two enum fields, `first` and `then`, over the kinds). A turn that is not a command pays for this question only.
//   2. only for a kind that is not none, that kind's own question, with its few fields (R2: at most four each). An event or
//      a reminder has none: the turn goes to the exact draft (senses/calendarDraft.ts, senses/reminderCreate.ts).
// Two candidates of the first question are measured before either is live (probe stage replay-1, step replay-commands, on
// device only): `plain` (its instruction) and `examples` (the same, with two worked examples). LIVE_COMMAND_READ names the
// one in use; null: off. R4: his trial switch (TIA › Check-up) turns it on for his own conversations, as TRIAL_COMMAND_READ,
// until Ty's run picks one; it is read first under "deep brain first" (router.ts readCommandsFirst; hybridBrain.ts): a
// command is run by LocAI and no deep brain is asked, and anything else goes on to the deep brain, never both at once.
// What a command is lives in mac/macCommand.ts (its shape) and mac/commands.ts (its run), however it was asked for: this
// read, a deep brain's tool, or on_this_mac. No word lists read his meaning; every schema sent to `decide` uses enum and
// string fields only (scripts/tai-native/apple-decide-kinds.mjs).
import { PERSONA_RECORD } from '../personaRecord';
import { deepTrialOn, arrangementHeld } from './intents';
import { MEDIA_APPS, MEDIA_ACTIONS, TIMER_UNITS, PLAY_KINDS as PLAYABLE, BROWSER_ACTIONS, amountOf, cleanAppName, playWhat, timerLength, timerLabel, type BrowserAction, type MacCommand, type MediaAction, type MediaApp, type PlayKind, type TimerUnit } from '../mac/macCommand';

export const COMMAND_READ_CANDIDATES = Object.freeze(['plain', 'examples'] as const);
export type CommandReadArrangement = typeof COMMAND_READ_CANDIDATES[number];
/** The candidate in use; null: not read (not live until Ty's run picks one; Gate L). */
export const LIVE_COMMAND_READ: CommandReadArrangement | null = null;
/** R4: the candidate his trial switch reads with until one is live (the shorter question: less added to every turn). */
export const TRIAL_COMMAND_READ: CommandReadArrangement = 'plain';
/** R4: whether his trial switch turns the read on now (on, and the read is not yet live). */
export const commandTrialApplies = (): boolean => LIVE_COMMAND_READ == null && deepTrialOn();
/** Whether the command read is asked this turn, and how: the live candidate, else his trial's. A conversation replay holds
 *  the live settings for its whole run (router/intents.ts arrangementHeld), so his trial never colours "As she is" (as
 *  v6.8.8.7 M5 holds the deep brain's settings). */
export const commandReadNow = (): CommandReadArrangement | null => LIVE_COMMAND_READ ?? (deepTrialOn() && !arrangementHeld() ? TRIAL_COMMAND_READ : null);

const TIA = PERSONA_RECORD.spokenName, HIM = PERSONA_RECORD.boss.name;
/** The kinds the first question chooses from. */
export const COMMAND_READ_KINDS = Object.freeze(['none', 'open_app', 'media', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder'] as const);
export type CommandReadKind = typeof COMMAND_READ_KINDS[number];
export type CommandKindRead = Exclude<CommandReadKind, 'none'>;

/* ── 1. the first question ── */
const KIND_WORDS = (shortcuts: boolean) => `open_app: open an app. media: play, pause, skip or go back in Music, TV or Spotify, or play a song, an album, an artist or a playlist he names. timer: set or cancel a timer, or say how long is left on one.${shortcuts ? ' shortcut: do what one of his own shortcuts does.' : ''} browser: open a web page, or search the web, in his browser. calendar_event: add an event to his calendar. reminder: add a reminder.`;
const PLAIN = `Read ${HIM}'s message to ${TIA}. Say whether he is telling her to do something on his Mac right now, and what, and whether he tells her to do a second thing after it. Use none for anything else.`;
/** The two candidates' instructions. `examples`: the same, with two worked examples (made up; not in the probe's samples). */
export const FIRST_QUESTION_INSTRUCTIONS: Readonly<Record<CommandReadArrangement, string>> = Object.freeze({
  plain: PLAIN,
  examples: `${PLAIN} Two examples. "Open Calendar, then start a timer for an hour": first is open_app, then is timer. "Would a timer help me focus when I write?": first is none, then is none.`,
});
/** The first question's two fields. `shortcuts`: whether he has approved any (the kind is offered only then). Pure. */
export function firstFields(shortcuts = false) {
  const kinds = COMMAND_READ_KINDS.filter(k => k !== 'shortcut' || shortcuts);
  return Object.freeze([
    Object.freeze({ name: 'first', kind: 'enum', choices: [...kinds], description: `What ${HIM} tells ${TIA} to do on his Mac now. ${KIND_WORDS(shortcuts)} none: a question about any of these, something he mentions in passing, or a request for anything else.` }),
    Object.freeze({ name: 'then', kind: 'enum', choices: [...kinds], description: `none, unless the same message also tells ${TIA} to do a second one of these after the first, in his order: then that one.` }),
  ]);
}
/** The first question, as `decide` is asked it. Pure. */
export const firstQuestion = (candidate: CommandReadArrangement, shortcuts = false) => Object.freeze({ instructions: FIRST_QUESTION_INSTRUCTIONS[candidate], schema: Object.freeze({ name: 'TaiMacCommandKind', fields: firstFields(shortcuts) }) });
const kindOf = (v: unknown, shortcuts: boolean): CommandReadKind => ((COMMAND_READ_KINDS as readonly unknown[]).includes(v) && (v !== 'shortcut' || shortcuts) ? v as CommandReadKind : 'none');

/* ── 2. each kind's own question (R2: at most four fields) ── */
export const TIMER_ACTIONS = Object.freeze(['set', 'cancel', 'time_left'] as const);
/** What he named to play, as the media question chooses it (none: he named nothing; the kinds are mac/macCommand.ts's). */
export const PLAY_KINDS = Object.freeze(['none', ...PLAYABLE] as const);
/** What his message named, read by its kind's question. Pure data. */
export type CommandReading =
  | { kind: 'open_app'; name: string }
  | { kind: 'media'; app: MediaApp; action: MediaAction; what: string | null; whatIs: PlayKind | null }
  | { kind: 'timer'; action: typeof TIMER_ACTIONS[number]; amount: number | null; unit: TimerUnit; label: string | null }
  | { kind: 'shortcut'; name: string }
  | { kind: 'browser'; browser: string | null; action: BrowserAction; target: string; engine: string | null }
  | { kind: 'calendar_event' } | { kind: 'reminder' };
/** What the kind's question may choose from: his approved shortcuts' names and the browsers on this Mac. */
export interface ReadChoices { shortcuts?: readonly string[]; browsers?: readonly string[] }
const ORDER_LINE = { first: ' He asks for two of these; answer about the first one.', second: ' He asks for two of these; answer about the second one.' } as const;
const askLine = (what: string, order?: keyof typeof ORDER_LINE) => `Read ${HIM}'s message to ${TIA}. ${what} Fill in each field from his words only.${order ? ORDER_LINE[order] : ''}`;
/** The kind's question, or null for a kind with none (an event or a reminder: the exact draft reads his words). Pure. */
export function detailQuestion(kind: CommandKindRead, choices: ReadChoices = {}, order?: 'first' | 'second'): { instructions: string; schema: { name: string; fields: readonly unknown[] } } | null {
  const q = (name: string, what: string, fields: readonly unknown[]) => Object.freeze({ instructions: askLine(what, order), schema: Object.freeze({ name, fields: Object.freeze(fields) }) });
  switch (kind) {
    case 'timer': return q('TaiTimerCommand', 'He asks her about a timer.', [
      { name: 'action', kind: 'enum', choices: [...TIMER_ACTIONS], description: 'set: start a timer. cancel: cancel one. time_left: say how long is left.' },
      { name: 'amount', kind: 'string', description: 'For set: how long, as a number in digits, in the unit he said (thirty seconds is 30; a minute and a half is 1.5). Otherwise empty.' },
      { name: 'unit', kind: 'enum', choices: [...TIMER_UNITS], description: 'For set: the unit he said the length in; minutes when he said none.' },
      { name: 'label', kind: 'string', description: 'What the timer is for, when he says (tea, pasta). Otherwise empty.' }]);
    case 'media': return q('TaiMediaCommand', 'He asks her to play, pause, skip or go back in an app, or to play something.', [
      { name: 'app', kind: 'enum', choices: [...MEDIA_APPS], description: 'Which app: music for Apple Music or Music, tv, or spotify; music when he names none.' },
      { name: 'action', kind: 'enum', choices: [...MEDIA_ACTIONS], description: 'play, pause, next (skip ahead) or previous (go back).' },
      { name: 'what', kind: 'string', description: 'For play: what to play, as he said it (a song, an album, an artist or a playlist). Empty when he names nothing to play.' },
      { name: 'what_is', kind: 'enum', choices: [...PLAY_KINDS], description: 'What that is: artist, album, song or playlist; unsure when he does not say; none when he names nothing to play.' }]);
    case 'open_app': return q('TaiAppCommand', 'He asks her to open an app.', [{ name: 'name', kind: 'string', description: 'The app\'s name, as he said it.' }]);
    case 'shortcut': return (choices.shortcuts ?? []).length
      ? q('TaiShortcutCommand', 'He asks her to do what one of his shortcuts does.', [{ name: 'shortcut', kind: 'enum', choices: [...choices.shortcuts!], description: 'Which of his shortcuts does what he asks.' }]) : null;
    case 'browser': return q('TaiBrowserCommand', 'He asks her to open a web page or search the web in his browser.', [
      { name: 'browser', kind: 'enum', choices: ['default', ...(choices.browsers ?? [])], description: 'default, unless he names one of these browsers.' },
      { name: 'action', kind: 'enum', choices: [...BROWSER_ACTIONS], description: 'open: open a web address. search: search the web.' },
      { name: 'target', kind: 'string', description: 'For open: the web address as he said it. For search: the words to search for, not his whole sentence.' },
      { name: 'engine', kind: 'string', description: 'The search engine he named (Google, Bing, DuckDuckGo and so on). Empty when he names none.' }]);
    default: return null;   // calendar_event, reminder
  }
}
const text = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const oneOf = <T extends string>(v: unknown, xs: readonly T[]): T | null => ((xs as readonly unknown[]).includes(v) ? v as T : null);
/** What the kind's answer reads as, or null when its details cannot be used. Pure. */
export function readingOf(kind: CommandKindRead, values: unknown, choices: ReadChoices = {}): CommandReading | null {
  const v = (values as Record<string, unknown> | null) ?? {};
  switch (kind) {
    case 'open_app': { const name = cleanAppName(v.name); return name ? { kind, name } : null; }
    case 'media': {
      const action = oneOf(v.action, MEDIA_ACTIONS), what = action === 'play' ? playWhat(v.what) : null, is = oneOf(v.what_is, PLAY_KINDS);
      return action ? { kind, app: oneOf(v.app, MEDIA_APPS) ?? 'music', action, what, whatIs: what ? (is && is !== 'none' ? is : 'unsure') : null } : null;
    }
    case 'timer': {
      const action = oneOf(v.action, TIMER_ACTIONS); if (!action) return null;
      return { kind, action, amount: action === 'set' ? amountOf(v.amount) : null, unit: oneOf<TimerUnit>(v.unit, TIMER_UNITS) ?? 'minutes', label: timerLabel(v.label) };
    }
    case 'shortcut': { const name = typeof v.shortcut === 'string' && (choices.shortcuts ?? []).includes(v.shortcut) ? v.shortcut : null; return name ? { kind, name } : null; }
    case 'browser': {
      const action = oneOf(v.action, BROWSER_ACTIONS), target = text(v.target, 300), b = typeof v.browser === 'string' && v.browser !== 'default' && (choices.browsers ?? []).includes(v.browser) ? v.browser : null;
      return action && target ? { kind, browser: b, action, target, engine: text(v.engine, 40) || null } : null;
    }
    case 'calendar_event': return { kind };
    case 'reminder': return { kind };
  }
}
/** The command LocAI runs for a reading, or null when it has none for it (the turn then goes on to the deep brain).
 *  `said`: his words (an event or a reminder is drafted from them). Pure. */
export function commandOfReading(r: CommandReading, said = ''): MacCommand | null {
  switch (r.kind) {
    case 'open_app': return { kind: 'open_app', name: r.name };
    // C2: something he named to play is its own command (TV is not offered for it); a plain play, pause, next or previous.
    case 'media': return r.what ? (r.app === 'tv' ? null : { kind: 'play', app: r.app, what: r.what, whatIs: r.whatIs ?? 'unsure' }) : { kind: 'media', app: r.app, action: r.action };
    case 'timer': {
      if (r.action === 'cancel') return { kind: 'cancel_timer', label: r.label };
      if (r.action === 'time_left') return { kind: 'time_left' };
      const len = timerLength(r.amount, r.unit);   // C1: in his unit, 5 seconds to 24 hours
      return len ? { kind: 'set_timer', ...len, label: r.label } : null;
    }
    case 'shortcut': return { kind: 'shortcut', name: r.name };
    case 'browser': return { kind: 'browser', browser: r.browser, action: r.action, target: r.target, engine: r.engine };
    // C5: the exact drafts read the day, the time and the title from his words, as today.
    case 'calendar_event': return said.trim() ? { kind: 'add_event', said: said.trim().slice(0, 500) } : null;
    case 'reminder': return said.trim() ? { kind: 'add_reminder', said: said.trim().slice(0, 500) } : null;
  }
}

/* ── the read: the first question, then each named kind's own ── */
/** One `decide` call: the question's instructions and schema, asked about his message. */
export type CommandAsk = (instructions: string, schema: { name: string; fields: readonly unknown[] }, signal?: AbortSignal) => Promise<{ values: Record<string, unknown>; ms?: number }>;
export interface CommandRead {
  /** What he named, first then second (a kind whose details could not be read is left out). */ readings: CommandReading[];
  /** The commands LocAI runs, in his order: all of them, or none when one he named has no command (the turn goes on). */ commands: MacCommand[];
  /** The first question's answer. */ first: CommandReadKind; then: CommandReadKind;
  /** The first question's own time, and the whole read's. */ firstMs: number; ms: number;
}
/** Read his message: the first question, then each kind's own, in his order. Throws what `ask` throws on the first. */
export async function readCommand(said: string, o: { candidate: CommandReadArrangement; ask: CommandAsk; choices?: ReadChoices; signal?: AbortSignal; now?: () => number }): Promise<CommandRead> {
  const now = o.now ?? (() => Date.now()), t0 = now(), choices = o.choices ?? {}, sc = (choices.shortcuts ?? []).length > 0;
  const q = firstQuestion(o.candidate, sc);
  const r = await o.ask(q.instructions, q.schema, o.signal);
  const firstMs = Math.round(now() - t0), first = kindOf(r.values?.first, sc), thenRaw = kindOf(r.values?.then, sc), then: CommandReadKind = first === 'none' ? 'none' : thenRaw;
  if (first === 'none') return { readings: [], commands: [], first, then, firstMs, ms: firstMs };
  const same = then !== 'none' && then === first;
  const detail = async (kind: CommandKindRead, order?: 'first' | 'second'): Promise<CommandReading | null> => {
    const dq = detailQuestion(kind, choices, order);
    if (!dq) return readingOf(kind, {}, choices);
    const a = await o.ask(dq.instructions, dq.schema, o.signal).catch(e => { if (o.signal?.aborted) throw e; return null; });
    return a ? readingOf(kind, a.values, choices) : null;
  };
  const [a, b] = await Promise.all([detail(first, same ? 'first' : undefined), then !== 'none' ? detail(then, same ? 'second' : undefined) : Promise.resolve(null)]);
  const readings = [a, b].filter((x): x is CommandReading => !!x);
  const named = then !== 'none' ? 2 : 1, cmds = readings.map(x => commandOfReading(x, said));
  // All of what he named, or none: a command named but not read, or one LocAI has no command for, leaves the turn to go on.
  const commands = readings.length === named && cmds.every(Boolean) ? cmds as MacCommand[] : [];
  return { readings, commands, first, then, firstMs, ms: Math.round(now() - t0) };
}
