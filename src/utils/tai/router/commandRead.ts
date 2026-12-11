// ── router/commandRead.ts (v6.8.8.8 session 3, Gate R; session 4, Gate R) — his Mac commands, read on this Mac ──
// Ty (12-08): her Mac commands are read on device, not only by the deep brain. v6.8.8.7 built it as one typed call of
// thirteen fields; session 3 rewrote it as two small questions (first: what, if anything, he is telling her to do on his
// Mac now, and whether a second thing follows; then that kind's own few fields). On Ty's Mac (12-11) the two questions read
// 20 of 51 commands right with 7 false starts of 34 and 4 of 12 pairs, and live they named open_app "Chrome and Google
// Projectors" (session 4's kickoff).
// v6.8.8.8 s4 (Gate R): four candidates, each a reader with the same result (the commands, in his order, or none), behind one
// interface (`readCommand`), measured on his Mac before any is wired (probe stage replay-1, steps replay-commands and its
// parts, on device only):
//   plain   the two questions as session 3 built them (the baseline);
//   fewer   fewer kinds: opening an app, a page or a search is one kind, `open`, whose own question says which and what;
//   tools   Apple's on-device model with the commands as its own tools (the route the calendar read uses,
//           Senses/AppleToolCalls.swift, at most eight tools): it calls one, two, or none;
//   gated   (session 5, F7) the yes or no first, then on yes the tools session in the required mode.
// v6.8.8.8 s5 (Gate F): the read without its handicaps, measured again. On Ty's Mac (12-11) plain read 20 of 51, three 4,
// fewer 31, tools 26; a second review of the read's own text found faults that held every candidate back, fixed here:
//   F1 the first question names his approved shortcuts (it said only "one of his own shortcuts": 0 or 1 of 5 read);
//   F2 its "none" is by meaning (it called any question none, and three commands are asked as questions);
//   F3 a field he may not have named is optional, so "nothing named" is absent, never a word read as a name;
//   F4 each kind's question asks in the order he says it (the action and its target first);
//   F6 the tools candidate has five tools and room for two calls; F7 `three` is gone (rule 19) and its yes or no lives on
//   in `gated`, which asks the yes or no and only on yes opens a tools session that must call (toolCallingMode .required).
// LIVE_COMMAND_READ names the one in use; null: off. His trial switch (TIA › Check-up) reads with TRIAL_COMMAND_READ; it
// is read first under "deep brain first" (router.ts readCommandsFirst; hybridBrain.ts). What a command is lives in
// mac/macCommand.ts (its shape) and mac/commands.ts (its run), however it was asked for. No word lists read his meaning;
// every schema sent to `decide` uses enum, boolean and string fields only (scripts/tai-native/apple-decide-kinds.mjs), and
// every tool declaration keeps Apple's tool limits (scripts/tai-native/apple-tool-limits.mjs).
import { PERSONA_RECORD } from '../personaRecord';
import { deepTrialOn, arrangementHeld } from './intents';
import { MEDIA_APPS, MEDIA_ACTIONS, TIMER_UNITS, PLAY_KINDS as PLAYABLE, BROWSER_ACTIONS, amountOf, cleanAppName, playWhat, timerLength, timerLabel, engineName, type BrowserAction, type MacCommand, type MediaAction, type MediaApp, type PlayKind, type TimerUnit } from '../mac/macCommand';

export const COMMAND_READ_CANDIDATES = Object.freeze(['plain', 'fewer', 'tools', 'gated'] as const);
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
/** F1: his approved shortcuts, by name, as the first question and the tools name them (at most 20, one line). Pure. */
const shortcutNames = (names: readonly string[]) => names.slice(0, 20).map(n => n.replace(/\s+/g, ' ').trim()).filter(Boolean).join('; ').slice(0, 600);
/* v6.8.8.8 s5 (F5a, the planner's read of 6fc6ca47). Cause: the kinds said a search "in a browser he names or his own" was a
   browser command and nothing said she looks things up herself, so a request to look something up read as a browser
   search by the read's own words. A page or a search is a command only when he asks for it opened or shown in a browser:
   he names a browser or a search engine, or asks for the page or the search to be opened or shown. Asking her to look
   something up, find something out or search for something, with none of those, is hers to answer. */
const BROWSER_WORDS = 'open a web page or show a web search in a browser, only when he names a browser or a search engine, or asks for the page or the search to be opened or shown';
const LOOK_UP_WORDS = 'asks her to look something up, find something out or search for something without naming a browser or a search engine or asking for it to be opened or shown (she answers that herself)';
/* F5b: opening a browser to visit a page or search in it is one command, not two (H6 says the same to the deep brain). */
const ONE_BROWSER = (kind: string) => `Opening a browser to visit a page or search in it is one command (${kind}), not two.`;
/** What each kind is. `shortcuts`: his approved shortcuts' names (the kind is offered only when he has any). Pure. */
const KIND_WORDS = (shortcuts: readonly string[]) => `open_app: open an app. media: play, pause, skip or go back in Music, TV or Spotify, or play a song, an album, an artist or a playlist he names. timer: set or cancel a timer, or say how long is left on one.${shortcuts.length ? ` shortcut: do what one of his approved shortcuts does (${shortcutNames(shortcuts)}).` : ''} browser: ${BROWSER_WORDS}. calendar_event: add an event to his calendar. reminder: add a reminder.`;
/* F2. Cause (session 4's samples): "none" was "a question about any of these", and three of the commands are asked as
   questions (a polite "could you", and two askings of the time left). A command is told by its meaning: he is asking her
   to do it, or to tell him a timer's state, now, however he phrases it. */
const ASKING = `whether ${HIM} is asking ${TIA}, now, to do one of these or to tell him how long is left on a timer, however he phrases it (an order, a request or a polite question)`;
const NOT_A_COMMAND = `he only asks about one of these or how it works, mentions one, ${LOOK_UP_WORDS}, or asks for anything else`;
const PLAIN = `Read ${HIM}'s message to ${TIA}. Say ${ASKING}; what; and whether he asks for a second one after it. Use none when ${NOT_A_COMMAND}.`;
/** The first question's two fields (`plain`). `shortcuts`: his approved shortcuts' names. Pure. */
export function firstFields(shortcuts: readonly string[] = []) {
  const kinds = COMMAND_READ_KINDS.filter(k => k !== 'shortcut' || shortcuts.length > 0);
  return Object.freeze([
    Object.freeze({ name: 'first', kind: 'enum', choices: [...kinds], description: `What ${HIM} asks ${TIA} to do now, however he phrases it. ${KIND_WORDS(shortcuts)} none: ${NOT_A_COMMAND}.` }),
    Object.freeze({ name: 'then', kind: 'enum', choices: [...kinds], description: `none, unless the same message also asks ${TIA} to do a second one of these after the first, in his order: then that one. ${ONE_BROWSER('browser')}` }),
  ]);
}
/** The first question (`plain`), as `decide` is asked it. Pure. */
export const firstQuestion = (shortcuts: readonly string[] = []) => Object.freeze({ instructions: PLAIN, schema: Object.freeze({ name: 'TaiMacCommandKind', fields: firstFields(shortcuts) }) });
const kindOf = (v: unknown, shortcuts: boolean): CommandReadKind => ((COMMAND_READ_KINDS as readonly unknown[]).includes(v) && (v !== 'shortcut' || shortcuts) ? v as CommandReadKind : 'none');

/* ── s5 (F7) `gated`: the yes or no (it was `three`'s first question), by the concrete things she can do ── */
/** The yes or no: is he asking her, now, to do one of her commands. `shortcuts`: his approved shortcuts' names. Pure. */
export const actQuestion = (shortcuts: readonly string[] = []) => Object.freeze({ instructions: `Read ${HIM}'s message to ${TIA}. Say only ${ASKING}.`,
  schema: Object.freeze({ name: 'TaiMacCommandAct', fields: Object.freeze([Object.freeze({ name: 'act', kind: 'boolean', description: `true when ${HIM} asks ${TIA}, now, to open an app; to ${BROWSER_WORDS}; to play, pause or skip in Music, TV or Spotify, or play something he names; to set or cancel a timer or say how long is left on one;${shortcuts.length ? ` to run one of his shortcuts (${shortcutNames(shortcuts)});` : ''} or to add an event or a reminder. false when ${NOT_A_COMMAND}.` })]) }) });

/* ── s4 (R2) `fewer`: opening an app, a page or a search is one kind ── */
export const FEWER_KINDS = Object.freeze(['none', 'open', 'media', 'timer', 'shortcut', 'calendar_event', 'reminder'] as const);
export type FewerKind = typeof FEWER_KINDS[number];
const FEWER_WORDS = (shortcuts: readonly string[]) => `open: open an app; or ${BROWSER_WORDS}. media: play, pause, skip or go back in Music, TV or Spotify, or play a song, an album, an artist or a playlist he names. timer: set or cancel a timer, or say how long is left on one.${shortcuts.length ? ` shortcut: do what one of his approved shortcuts does (${shortcutNames(shortcuts)}).` : ''} calendar_event: add an event to his calendar. reminder: add a reminder.`;
/** `fewer`'s first question. Pure. */
export function fewerQuestion(shortcuts: readonly string[] = []) {
  const kinds = FEWER_KINDS.filter(k => k !== 'shortcut' || shortcuts.length > 0);
  return Object.freeze({ instructions: PLAIN, schema: Object.freeze({ name: 'TaiMacCommandKind', fields: Object.freeze([
    Object.freeze({ name: 'first', kind: 'enum', choices: [...kinds], description: `What ${HIM} asks ${TIA} to do now, however he phrases it. ${FEWER_WORDS(shortcuts)} none: ${NOT_A_COMMAND}.` }),
    Object.freeze({ name: 'then', kind: 'enum', choices: [...kinds], description: `none, unless the same message also asks ${TIA} to do a second one of these after the first, in his order: then that one. ${ONE_BROWSER('open')}` })]) }) });
}
export const OPEN_WHICH = Object.freeze(['app', 'page', 'search'] as const);
/** `fewer`'s `open` question: which, and what. Pure. */
export function openQuestion(choices: ReadChoices = {}, order?: 'first' | 'second') {
  return Object.freeze({ instructions: askLine('He asks her to open an app, a web page or a search.', order), schema: Object.freeze({ name: 'TaiOpenCommand', fields: Object.freeze([
    { name: 'which', kind: 'enum', choices: [...OPEN_WHICH], description: 'app: open an app. page: open a web address in a browser. search: search the web in a browser. A browser he names to open a page or a search in is page or search, not app.' },
    { name: 'target', kind: 'string', description: 'For app: the app\'s name as he said it. For page: the web address. For search: only the words for what he wants found, never the search engine\'s name or his word for searching.' },
    { name: 'browser', kind: 'enum', choices: ['default', ...(choices.browsers ?? [])], description: 'For page or search: default, unless he names one of these browsers.' },
    { name: 'engine', kind: 'string', optional: true, description: 'For search: the search engine he named. Leave it out when he names none.' }]) }) });
}
/** What `open`'s answer reads as: an app, or a page or a search in his browser. Pure. */
export function openReading(values: unknown, choices: ReadChoices = {}): CommandReading | null {
  const v = (values as Record<string, unknown> | null) ?? {}, which = oneOf(v.which, OPEN_WHICH);
  if (which === 'app') return readingOf('open_app', { name: v.target }, choices);
  if (which === 'page' || which === 'search') return readingOf('browser', { browser: v.browser, action: which === 'page' ? 'open' : 'search', target: v.target, engine: v.engine }, choices);
  return null;
}

/* ── 2. each kind's own question (R2: at most four fields) ── */
export const TIMER_ACTIONS = Object.freeze(['set', 'cancel', 'time_left'] as const);
/** What he named to play, as the media question chooses it (the kinds are mac/macCommand.ts's). F3: "nothing named" is the
 *  field left out, not a choice. */
export const PLAY_KINDS = PLAYABLE;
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
      { name: 'amount', kind: 'string', optional: true, description: 'For set: how long, as a number in digits, in the unit he said (thirty seconds is 30; a minute and a half is 1.5). Leave it out otherwise.' },
      { name: 'unit', kind: 'enum', choices: [...TIMER_UNITS], description: 'For set: the unit he said the length in; minutes when he said none.' },
      { name: 'label', kind: 'string', optional: true, description: 'What the timer is for, only when he says. Leave it out otherwise.' }]);
    // F3: a control (play, pause, next, previous) names nothing; a named play names what. F4: the action and what first.
    case 'media': return q('TaiMediaCommand', 'He asks her to play, pause, skip or go back in an app, or to play something he names.', [
      { name: 'action', kind: 'enum', choices: [...MEDIA_ACTIONS], description: 'play, pause, next (skip ahead) or previous (go back).' },
      { name: 'what', kind: 'string', optional: true, description: 'For play: what he named to play, as he said it (a song, an album, an artist or a playlist). Leave it out when he names nothing.' },
      { name: 'what_is', kind: 'enum', choices: [...PLAY_KINDS], optional: true, description: 'With what: artist, album, song or playlist; unsure when he does not say. Leave it out when he names nothing.' },
      { name: 'app', kind: 'enum', choices: [...MEDIA_APPS], description: 'Which app: music for Apple Music or Music, tv, or spotify; music when he names none.' }]);
    case 'open_app': return q('TaiAppCommand', 'He asks her to open an app.', [{ name: 'name', kind: 'string', description: 'The app\'s name, as he said it.' }]);
    case 'shortcut': return (choices.shortcuts ?? []).length
      ? q('TaiShortcutCommand', 'He asks her to do what one of his approved shortcuts does.', [{ name: 'shortcut', kind: 'enum', choices: [...choices.shortcuts!], description: 'Which of his shortcuts does what he asks.' }]) : null;
    // F4: the action and its target first, then the browser and the engine.
    case 'browser': return q('TaiBrowserCommand', 'He asks her to open a web page or search the web, in a browser he names or his own.', [
      { name: 'action', kind: 'enum', choices: [...BROWSER_ACTIONS], description: 'open: open a web address. search: search the web.' },
      { name: 'target', kind: 'string', description: 'For open: the web address as he said it. For search: only the words for what he wants found, never the search engine\'s name or his word for searching.' },
      { name: 'browser', kind: 'enum', choices: ['default', ...(choices.browsers ?? [])], description: 'default, unless he names one of these browsers.' },
      { name: 'engine', kind: 'string', optional: true, description: 'The search engine he named. Leave it out when he names none.' }]);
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
      return action ? { kind, app: oneOf(v.app, MEDIA_APPS) ?? 'music', action, what, whatIs: what ? is ?? 'unsure' : null } : null;
    }
    case 'timer': {
      const action = oneOf(v.action, TIMER_ACTIONS); if (!action) return null;
      return { kind, action, amount: action === 'set' ? amountOf(v.amount) : null, unit: oneOf<TimerUnit>(v.unit, TIMER_UNITS) ?? 'minutes', label: timerLabel(v.label) };
    }
    case 'shortcut': { const name = typeof v.shortcut === 'string' && (choices.shortcuts ?? []).includes(v.shortcut) ? v.shortcut : null; return name ? { kind, name } : null; }
    case 'browser': {
      const action = oneOf(v.action, BROWSER_ACTIONS), target = text(v.target, 300), b = typeof v.browser === 'string' && v.browser !== 'default' && (choices.browsers ?? []).includes(v.browser) ? v.browser : null;
      return action && target ? { kind, browser: b, action, target, engine: engineName(v.engine) } : null;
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

/* ── s4 (R2) `tools`: Apple's on-device model with the commands as its own tools; s5 (F6): five tools ── */
/** A tool as Apple's tool route takes it (capabilities/appleTools.ts AppleToolDecl): enum, boolean and string fields only. */
export interface CommandToolDecl { name: string; description: string; fields: Array<{ name: string; kind: 'string' | 'enum' | 'boolean'; description: string; choices?: string[] }> }
/** F6: what each of the five tools says (at most 200 characters each: Apple's limit). */
const TOOL_SAYS: Readonly<Record<string, string>> = Object.freeze({
  open: 'Open an app; or a web page or a search in a browser, only when he names a browser or a search engine or asks for it opened. A browser named to search in is still one call.',
  media: 'Play, pause, skip or go back in Music, TV or Spotify, or play a song, album, artist or playlist he names.',
  timer: 'Set a timer of the length he says, cancel a timer, or say how long is left on his timers.',
  shortcut: 'Run one of his approved shortcuts, by its name, when what he asks for is what it does.',
  add: 'Add an event to his calendar or a reminder. LocAI drafts it from his words and he reviews it.',
});
export const ADD_WHAT = Object.freeze(['event', 'reminder'] as const);
/** The fields of a tool: its kind's own question's (open: `fewer`'s open question; add: which of the two). Pure. */
function toolFields(name: string, choices: ReadChoices): CommandToolDecl['fields'] {
  const fields = name === 'open' ? openQuestion(choices).schema.fields : name === 'add' ? [{ name: 'what', kind: 'enum', choices: [...ADD_WHAT], description: 'event: an event on his calendar. reminder: a reminder.' }]
    : (detailQuestion(name as CommandKindRead, choices)?.schema.fields ?? []);
  return (fields as Array<{ name: string; kind: 'string' | 'enum' | 'boolean'; description: string; choices?: readonly string[] }>).map(f => ({ name: f.name, kind: f.kind, description: f.description.slice(0, 200), ...(f.choices ? { choices: [...f.choices] } : {}) }));
}
/** The tools (five, or four without his shortcuts). Pure. */
export function commandTools(choices: ReadChoices = {}): CommandToolDecl[] {
  const shortcuts = (choices.shortcuts ?? []).length > 0;
  return Object.keys(TOOL_SAYS).filter(n => n !== 'shortcut' || shortcuts).map(name => ({ name, description: TOOL_SAYS[name]!, fields: toolFields(name, choices) }));
}
/** What a tool's call reads as. Pure. */
export function toolReading(name: string, args: unknown, choices: ReadChoices = {}): CommandReading | null {
  if (name === 'open') return openReading(args, choices);
  if (name === 'add') { const w = oneOf((args as Record<string, unknown> | null)?.what, ADD_WHAT); return w === 'event' ? { kind: 'calendar_event' } : w === 'reminder' ? { kind: 'reminder' } : null; }
  return Object.prototype.hasOwnProperty.call(TOOL_SAYS, name) ? readingOf(name as CommandKindRead, args, choices) : null;
}
/** The instructions the tools session is opened with (`tools`: it may call none). */
export const TOOLS_INSTRUCTIONS = `Read ${HIM}'s message to ${TIA}. When he asks her, now, to do one of the things your tools do, however he phrases it, call the tool for it; when he asks for two, call both, in his order. Call no tool when ${NOT_A_COMMAND}. Fill in each argument from his words only. Then answer with one word: done.`;
/** F7: the instructions of `gated`'s tools session, opened only after the yes (it must call). */
export const GATED_TOOLS_INSTRUCTIONS = `${HIM} is asking ${TIA} to do one or two of the things your tools do. Call the tool for each, in his order. Fill in each argument from his words only. Then answer with one word: done.`;

/* ── which kinds a candidate's answer names, in the kinds of the samples ── */
/** R1: what each name a candidate can answer with covers, in the kinds a sample command can be (the first question, the
 *  `which` question, a tool's name). `fewer`'s `open` covers opening an app and a page or a search. Pure data. */
export const KIND_COVERS: Readonly<Record<string, readonly CommandKindRead[]>> = Object.freeze({
  open_app: ['open_app'], media: ['media'], timer: ['timer'], shortcut: ['shortcut'], browser: ['browser'], calendar_event: ['calendar_event'], reminder: ['reminder'],
  open: ['open_app', 'browser'], add: ['calendar_event', 'reminder'],
});

/* ── the read ── */
/** One `decide` call: the question's instructions and schema, asked about his message. F8: `prewarmed`, when Senses says
 *  the decision ran on a session prewarmed for its instructions. */
export type CommandAsk = (instructions: string, schema: { name: string; fields: readonly unknown[] }, signal?: AbortSignal) => Promise<{ values: Record<string, unknown>; ms?: number; prewarmed?: boolean }>;
/** R2 `tools`: one session of Apple's on-device model with these tools, asked about his message; the calls it made, in
 *  order (each answered by the asker, never run). */
export type CommandAskTools = (instructions: string, tools: readonly CommandToolDecl[], signal?: AbortSignal, /** F7: the session must call (Apple's required mode) */ o?: { required?: boolean }) => Promise<{ calls: Array<{ name: string; arguments: Record<string, unknown> }>; ms?: number; /** F7: what Senses ran ("required", or why not) */ toolMode?: string }>;
export interface CommandRead {
  /** What he named, first then second (a kind whose details could not be read is left out). */ readings: CommandReading[];
  /** The commands LocAI runs, in his order: all of them, or none when one he named has no command (the turn goes on). */ commands: MacCommand[];
  /** The kinds the reader named, in its own words (`first`, `then`; none when it named none). */ first: string; then: string;
  /** The first question's own time (the tools candidate: its one call), and the whole read's. */ firstMs: number; ms: number;
  /** F8: whether the first question ran on a prewarmed session (null: not said). F7: the gated tools session's mode. */ firstPrewarmed?: boolean | null; toolMode?: string | null;
  /** R4: what was named and could not be made a command (a length it could not read, a name not among his shortcuts), for
   *  the deep brain the turn goes on to; null when nothing was named or everything was. */ tried: string | null;
}
export interface ReadOptions { candidate: CommandReadArrangement; ask: CommandAsk; askTools?: CommandAskTools; choices?: ReadChoices; signal?: AbortSignal; now?: () => number }

/** R4: what the reader named that LocAI could not make a command of, in plain words for the deep brain, or null. Pure. */
export function triedLine(named: readonly string[], readings: readonly (CommandReading | null)[], said: string): string | null {
  const missing = named.filter((_, i) => { const r = readings[i]; return !r || !commandOfReading(r, said); });
  if (!missing.length) return null;
  return `On this Mac, LocAI read ${HIM}'s message as ${missing.map(k => kindWords(k)).join(' and ')}, but could not do it: what he named could not be read (a name, a length or an address). Nothing was done for it. Do what he asked with your tools if you can; otherwise say what you need.`;
}
const kindWords = (k: string) => ({ open_app: 'opening an app', media: 'something in Music, TV or Spotify', timer: 'a timer', shortcut: 'one of his shortcuts', browser: 'a page or a search in his browser', calendar_event: 'an event to add', reminder: 'a reminder to add', open: 'opening an app, a page or a search', add: 'an event or a reminder to add' } as Record<string, string>)[k] ?? 'a Mac command';

/** The result once the kinds are named and each one's details are read (shared by every candidate). */
function settle(said: string, named: string[], readings: Array<CommandReading | null>, firstMs: number, t0: number, now: () => number): CommandRead {
  const got = readings.filter((x): x is CommandReading => !!x), cmds = got.map(x => commandOfReading(x, said));
  // All of what he named, or none: a command named but not read, or one LocAI has no command for, leaves the turn to go on.
  const commands = got.length === named.length && cmds.every(Boolean) ? cmds as MacCommand[] : [];
  return { readings: got, commands, first: named[0] ?? 'none', then: named[1] ?? 'none', firstMs, ms: Math.round(now() - t0), tried: commands.length ? null : triedLine(named, readings, said) };
}

/** Read his message with a candidate: the commands, in his order, or none. Throws what the first question (or the tools
 *  call) throws. */
export async function readCommand(said: string, o: ReadOptions): Promise<CommandRead> {
  const now = o.now ?? (() => Date.now()), t0 = now(), choices = o.choices ?? {}, names = choices.shortcuts ?? [], sc = names.length > 0;
  const none = (firstMs: number, extra: Partial<CommandRead> = {}): CommandRead => ({ readings: [], commands: [], first: 'none', then: 'none', firstMs, ms: firstMs, tried: null, ...extra });
  /** One kind's details (a kind with no question reads as its kind alone). */
  const detail = async (kind: CommandKindRead, order?: 'first' | 'second'): Promise<CommandReading | null> => {
    const dq = detailQuestion(kind, choices, order);
    if (!dq) return readingOf(kind, {}, choices);
    const a = await o.ask(dq.instructions, dq.schema, o.signal).catch(e => { if (o.signal?.aborted) throw e; return null; });
    return a ? readingOf(kind, a.values, choices) : null;
  };
  const orderOf = (same: boolean, i: number) => (same ? (i === 0 ? 'first' : 'second') : undefined);
  /** The tools session's calls, read (the tools and gated candidates). */
  const byTools = async (instructions: string, required: boolean, firstMs: number, extra: Partial<CommandRead>): Promise<CommandRead> => {
    if (!o.askTools) throw new Error('This candidate needs Apple\'s tool route (askTools).');
    const r = await o.askTools(instructions, commandTools(choices), o.signal, required ? { required: true } : undefined);
    const fm = firstMs >= 0 ? firstMs : Math.round(now() - t0), mode = r.toolMode ?? null;
    const calls = (r.calls ?? []).filter(c => Object.prototype.hasOwnProperty.call(TOOL_SAYS, c.name) && (c.name !== 'shortcut' || sc)).slice(0, 2);
    if (!calls.length) return { ...none(fm, extra), ms: Math.round(now() - t0), toolMode: mode };
    return { ...settle(said, calls.map(c => c.name), calls.map(c => toolReading(c.name, c.arguments ?? {}, choices)), fm, t0, now), ...extra, toolMode: mode };
  };
  switch (o.candidate) {
    case 'plain': {
      const q = firstQuestion(names), r = await o.ask(q.instructions, q.schema, o.signal), firstMs = Math.round(now() - t0), warm = { firstPrewarmed: r.prewarmed ?? null };
      const first = kindOf(r.values?.first, sc), then = first === 'none' ? 'none' : kindOf(r.values?.then, sc);
      if (first === 'none') return none(firstMs, warm);
      const named = (then !== 'none' ? [first, then] : [first]) as CommandKindRead[], same = named.length === 2 && named[0] === named[1];
      return { ...settle(said, named, await Promise.all(named.map((k, i) => detail(k, orderOf(same, i)))), firstMs, t0, now), ...warm };
    }
    case 'fewer': {
      const q = fewerQuestion(names), r = await o.ask(q.instructions, q.schema, o.signal), firstMs = Math.round(now() - t0), warm = { firstPrewarmed: r.prewarmed ?? null };
      const pick = (v: unknown) => ((FEWER_KINDS as readonly unknown[]).includes(v) && (v !== 'shortcut' || sc) ? v as FewerKind : 'none');
      const first = pick(r.values?.first), then = first === 'none' ? 'none' : pick(r.values?.then);
      if (first === 'none') return none(firstMs, warm);
      const named: string[] = then !== 'none' ? [first, then] : [first], same = named.length === 2 && named[0] === named[1];
      const read = (k: string, i: number) => k === 'open'
        ? (async () => { const oq = openQuestion(choices, orderOf(same, i)); const a = await o.ask(oq.instructions, oq.schema, o.signal).catch(e => { if (o.signal?.aborted) throw e; return null; }); return a ? openReading(a.values, choices) : null; })()
        : detail(k as CommandKindRead, orderOf(same, i));
      return { ...settle(said, named, await Promise.all(named.map(read)), firstMs, t0, now), ...warm };
    }
    case 'tools': return byTools(TOOLS_INSTRUCTIONS, false, -1, {});
    case 'gated': {
      // F7: the yes or no first; only on yes, the tools session that must call.
      const yes = actQuestion(names), a = await o.ask(yes.instructions, yes.schema, o.signal), firstMs = Math.round(now() - t0), warm = { firstPrewarmed: a.prewarmed ?? null };
      if (a.values?.act !== true) return none(firstMs, warm);
      return byTools(GATED_TOOLS_INSTRUCTIONS, true, firstMs, warm);
    }
  }
}
