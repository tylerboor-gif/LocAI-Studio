// ── router/commandRead.ts (v6.8.8.8 session 3, Gate R; rewritten in session 7, Gate A) — his Mac commands, read on this Mac ──
// Ty (12-08): her Mac commands are read on device, not only by the deep brain. Sessions 3 to 6 measured five ways of asking
// (plain, fewer, tools, gated, agreed). On Ty's Mac (12-12, d896dcc0) the answers said, sentence by sentence:
//   - the reader works: Apple's model with the commands as its own tools names the right command on nearly every command
//     (apps 6 of 6, shortcuts 5 of 5, browser 9 of 9, timers 10 of 11, named plays 5 of 6); alone it calls a tool on 31 of
//     the 34 sentences that must not act;
//   - the yes or no worded lean (`actQuestionLean`) says yes on 46 of 51 commands with 6 false starts, in 484 ms;
//   - what the reader invents is not in his sentence: every wrong thing it named on a sentence that must not act was a name
//     he never said.
// v6.8.8.8 s7 (Gate A): one gate, one reader, LocAI's checks: the lean yes or no on its prewarmed session; on yes, the
// reader (the tools session, free to call or not, or in Apple's required mode); then LocAI's checks (A1 his words, A2 the
// search, session 6's facts). Session 7's strict forms (the kind question beside the reader) are gone in 7B (F3).
// The losers are gone with their tests (A5, rule 19): plain, fewer, tools alone, gated alone, agreed and its talkQuestion.
// v6.8.8.8 s7B (Gate F): Ty's run on aa873011 (12-12): simple and simpleRequired acted on 37 to 41 of 51 commands with 0 to
// 4 false starts; strict's kind question said none on right shortcuts and open_app on right page opens (12 to 13 right
// commands lost a set). The kind question goes (F3, rule 19); in its place, after the reader and LocAI's checks, a second
// opinion that names the act (`confirmQuestion`). Each form is three parts (F5): the reader free or required; the second
// opinion none or confirm; the read whole (the reply waited for) or its first batch (F4: the calls before any tool answer,
// and the read ends there). Eight forms; the run names one by the rule set before it (F6). LocAI's checks gain a play's
// name that is one of the play tool's own declared values (F1) and a play or media command in a sentence that names one of
// his browsers or an engine with no browser command beside it (F2).
// LIVE_COMMAND_READ names the form in use (null: off). His trial switch (TIA › Check-up) reads with TRIAL_COMMAND_READ and
// acts only on TRIAL_COMMAND_KINDS. What a command is lives in mac/macCommand.ts (its shape) and mac/commands.ts (its run).
// No word lists read his meaning; every schema sent to `decide` uses enum, boolean and string fields only
// (scripts/tai-native/apple-decide-kinds.mjs), and every tool declaration keeps Apple's tool limits
// (scripts/tai-native/apple-tool-limits.mjs).
import { PERSONA_RECORD } from '../personaRecord';
import { deepTrialOn, arrangementHeld } from './intents';
import { MEDIA_APPS, MEDIA_ACTIONS, TIMER_UNITS, PLAY_KINDS as PLAYABLE, PLAY_APPS, SEARCH_ENGINES, wholeBrowserCommands, amountOf, cleanAppName, playWhat, timerLength, timerLabel, engineName, engineKey, lengthWords, type BrowserAction, type MacCommand, type MediaApp, type MediaAction, type PlayApp, type PlayKind, type TimerUnit } from '../mac/macCommand';

/** F5: the eight forms, each built on the same three parts. */
export const COMMAND_READ_CANDIDATES = Object.freeze(['simple', 'simpleRequired', 'simpleBatch', 'simpleRequiredBatch', 'confirm', 'confirmRequired', 'confirmBatch', 'confirmRequiredBatch'] as const);
export type CommandReadArrangement = typeof COMMAND_READ_CANDIDATES[number];
/** F5: each form's parts: the reader in Apple's required mode (else free to call or not); the second opinion asked after
 *  LocAI's checks (else none); the read ended at the reader's first batch of calls (else the reply waited for). Pure data. */
export interface FormParts { required: boolean; confirm: boolean; batch: boolean }
export const FORM_PARTS: Readonly<Record<CommandReadArrangement, FormParts>> = Object.freeze(Object.fromEntries(COMMAND_READ_CANDIDATES.map(f =>
  [f, Object.freeze({ required: f.includes('Required'), confirm: f.startsWith('confirm'), batch: f.endsWith('Batch') })])) as Record<CommandReadArrangement, FormParts>);
/** The form in use; null: not read (not live until Ty rules on his numbers; Gate L). */
export const LIVE_COMMAND_READ: CommandReadArrangement | null = null;
/** A8, F6: the form his trial switch reads with: the one the rule (F6) names from his run; until it has run, the safer form
 *  (the whole read, with the second opinion). */
export const TRIAL_COMMAND_READ: CommandReadArrangement = 'confirm';
/* v6.8.8.8 s6 (G6): the kinds the read may act on. His trial switch (TIA › Check-up, "Your Mac commands, read on this Mac
   first: try it") reads with TRIAL_COMMAND_READ and acts only on TRIAL_COMMAND_KINDS: the kinds that pass the bar (A7) on
   both sets of his run. Every other sentence goes on to the deep brain as before. Empty until measured on his Mac; nothing is
   live without the switch (LIVE_COMMAND_READ null; Gate L is his ruling). */
export const READ_KINDS = Object.freeze(['open_app', 'media', 'play', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder'] as const);
export type ReadKind = typeof READ_KINDS[number];
export const TRIAL_COMMAND_KINDS: readonly ReadKind[] = Object.freeze([]);
/** Gate L: the kinds that are live without the switch (none until his ruling). */
export const LIVE_COMMAND_KINDS: readonly ReadKind[] = Object.freeze([]);
/** Each command's read kind. Pure data. */
export const READ_KIND_OF: Readonly<Record<MacCommand['kind'], ReadKind>> = Object.freeze({ open_app: 'open_app', media: 'media', play: 'play', set_timer: 'timer', cancel_timer: 'timer', time_left: 'timer', shortcut: 'shortcut', browser: 'browser', add_event: 'calendar_event', add_reminder: 'reminder' });
/** The kinds the read may act on now: the live ones, else his trial's. */
export const commandKindsNow = (): readonly ReadKind[] => (LIVE_COMMAND_READ ? LIVE_COMMAND_KINDS : TRIAL_COMMAND_KINDS);
/** Whether every command is of a kind the read may act on. Pure. */
export const withinKinds = (cmds: readonly MacCommand[], kinds: readonly ReadKind[]): boolean => cmds.length > 0 && cmds.every(c => kinds.includes(READ_KIND_OF[c.kind]));
/** R4: whether his trial switch turns the read on now (on, and the read is not yet live). */
export const commandTrialApplies = (): boolean => LIVE_COMMAND_READ == null && deepTrialOn();
/** Whether the command read is asked this turn, and how: the live form, else his trial's. A conversation replay holds the
 *  live settings for its whole run (router/intents.ts arrangementHeld), so his trial never colours "As she is". */
export const commandReadNow = (): CommandReadArrangement | null => LIVE_COMMAND_READ ?? (deepTrialOn() && !arrangementHeld() ? TRIAL_COMMAND_READ : null);

const TIA = PERSONA_RECORD.spokenName, HIM = PERSONA_RECORD.boss.name;
/** The kinds a command can be read as (the samples' kinds). */
export type CommandKindRead = ReadKind;

/** F1: his approved shortcuts, by name, as the questions and the tools name them (at most 20, one line). Pure. */
const shortcutNames = (names: readonly string[]) => names.slice(0, 20).map(n => n.replace(/\s+/g, ' ').trim()).filter(Boolean).join('; ').slice(0, 600);

/* ── 1. the yes or no (session 6's `actQuestionLean`, measured on his Mac: yes on 46 of 51 commands, 6 false starts) ── */
const LEAN_RULE = 'A web page or a web search counts only when he names a browser or a search engine, or asks for it opened or shown; opening a browser to search or visit in it is one of them, not two. Asking her to look something up or find something out does not count: she answers that herself.';
const LEAN_NOT = 'he only asks about one of these or how it works, mentions one, or asks for anything else';
const actField = (shortcuts: readonly string[]) => Object.freeze({ name: 'act', kind: 'boolean', description: `true when he asks her, now, to open an app, a web page or a web search; to play, pause or skip, or play something he names; to set or cancel a timer or say how long is left on one;${shortcuts.length ? ` to run one of his shortcuts (${shortcutNames(shortcuts)});` : ''} or to add an event or a reminder. false when ${LEAN_NOT}.` });
/** The yes or no: is he asking her, now, to do one of her commands. `shortcuts`: his approved shortcuts' names. Pure. */
export const actQuestionLean = (shortcuts: readonly string[] = []) => Object.freeze({ instructions: `Read ${HIM}'s message to ${TIA}. Say only whether he is asking her, now, to do one of these, however he phrases it. ${LEAN_RULE}`,
  schema: Object.freeze({ name: 'TaiMacCommandAct', fields: Object.freeze([actField(shortcuts)]) }) });
/** A4 (c28, c29): the yes or no with the time-left case in its one sentence. Measured on his Mac beside today's lean (the
 *  probe's `timeLeft` arm); not asked by the app until his numbers say so. Pure. */
export const actQuestionTimeLeft = (shortcuts: readonly string[] = []) => Object.freeze({ instructions: `Read ${HIM}'s message to ${TIA}. Say only whether he is asking her, now, to do one of these or to tell him how long is left on a timer, however he phrases it. ${LEAN_RULE}`,
  schema: Object.freeze({ name: 'TaiMacCommandAct', fields: Object.freeze([actField(shortcuts)]) }) });

/* ── 2. the second opinion (F3): after the reader and LocAI's checks, one yes or no on the concrete act LocAI would do. Its
   instructions are one fixed text (prewarmed once, so every ask runs on a prewarmed session); his message and LocAI's own
   words for the act go in the prompt. ── */
/** F3: the second opinion's fixed instructions. */
export const CONFIRM_INSTRUCTIONS = `Read ${HIM}'s message to ${TIA} and the action proposed for it.`;
/** F3: the second opinion, as `decide` is asked it. Pure. */
export const confirmQuestion = () => Object.freeze({ instructions: CONFIRM_INSTRUCTIONS,
  schema: Object.freeze({ name: 'TaiMacCommandConfirm', fields: Object.freeze([Object.freeze({ name: 'asks', kind: 'boolean', description: 'true when he is asking her, now, for the proposed action.' })]) }) });
const APP_WORD: Readonly<Record<MediaApp, string>> = Object.freeze({ music: 'Music', tv: 'TV', spotify: 'Spotify' });
const MEDIA_WORD: Readonly<Record<MediaAction, string>> = Object.freeze({ play: 'play', pause: 'pause', next: 'go on to the next track', previous: 'go back a track' });
/** F3: LocAI's own words for one command ("open <app>", "run shortcut <name>", "play <name> in Music"). Pure. */
export function actWords(cmd: MacCommand): string {
  switch (cmd.kind) {
    case 'open_app': return `open ${cmd.name}`;
    case 'media': return `${MEDIA_WORD[cmd.action]} in ${APP_WORD[cmd.app]}`;
    case 'play': return `play ${cmd.what} in ${APP_WORD[cmd.app]}`;
    case 'shortcut': return `run shortcut ${cmd.name}`;
    case 'set_timer': return `set a timer for ${lengthWords(cmd.amount, cmd.unit)}${cmd.label ? ` for ${cmd.label}` : ''}`;
    case 'cancel_timer': return cmd.label ? `cancel the ${cmd.label} timer` : 'cancel his timer';
    case 'time_left': return 'say how long is left on his timer';
    case 'browser': return cmd.action === 'open' ? `open ${cmd.target} in ${cmd.browser ?? 'his browser'}` : `search ${cmd.engine ?? 'the web'} for ${cmd.target} in ${cmd.browser ?? 'his browser'}`;
    case 'add_event': return 'add an event to his calendar';
    case 'add_reminder': return 'add a reminder';
  }
}
/** F3: the second opinion's prompt: his message and LocAI's words for the act (two commands: in his order). Pure. */
export const confirmPrompt = (said: string, cmds: readonly MacCommand[]) => `${HIM}'s message: ${said}\nProposed action: ${cmds.map(actWords).join(', then ')}.`;

/* ── 3. the reader: Apple's on-device model with the commands as its own tools (six, or five without his shortcuts) ── */
export const OPEN_WHICH = Object.freeze(['app', 'page', 'search'] as const);
export const TIMER_ACTIONS = Object.freeze(['set', 'cancel', 'time_left'] as const);
/** What he named to play, as the play tool chooses it (the kinds are mac/macCommand.ts's; unsure when he does not say). */
export const PLAY_KINDS = PLAYABLE;
export const ADD_WHAT = Object.freeze(['event', 'reminder'] as const);
/** A tool as Apple's tool route takes it (capabilities/appleTools.ts AppleToolDecl): enum, boolean and string fields only. */
export interface CommandToolDecl { name: string; description: string; fields: Array<{ name: string; kind: 'string' | 'enum' | 'boolean'; description: string; choices?: string[]; optional?: boolean }> }
type ToolField = CommandToolDecl['fields'][number];
/* A4 (c09): the two media tools say once, in their own descriptions, what tells them apart: a control takes no name; a play
   is by the name he says. (At d896dcc0 a skip came back once as a named play of "next".) */
const TOOL_SAYS: Readonly<Record<string, string>> = Object.freeze({
  open: 'Open an app; or a web page or a search in a browser, only when he names a browser or a search engine or asks for it opened. A browser named to search in is still one call.',
  media: 'Play, pause, skip ahead or go back in Music, TV or Spotify. It takes no name.',
  play: 'Play a song, an album, an artist or a playlist by the name he says, in Music or Spotify.',
  timer: 'Set a timer of the length he says, cancel a timer, or say how long is left on his timers.',
  shortcut: 'Run one of his approved shortcuts, by its name, when what he asks for is what it does.',
  add: 'Add an event to his calendar or a reminder. LocAI drafts it from his words and he reviews it.',
});
/** What a reading may choose from (his approved shortcuts' names and the browsers on this Mac) and what LocAI checks a
 *  command against before it acts (G4: whether LocAI Senses finds an app by that name, and how many timers are running).
 *  A1: `shortcutWords`, each shortcut's content words by LocAI Senses' tagger, tagged once when his shortcuts are read (a
 *  shortcut not in it is held to the local rule). Left out: not checked. */
export interface ReadChoices { shortcuts?: readonly string[]; browsers?: readonly string[]; appFound?: (name: string) => Promise<boolean | null> | boolean | null; timersRunning?: () => number; shortcutWords?: Readonly<Record<string, readonly string[]>> }
/** The fields of each tool (F4: the action, or what, first). Pure. */
function fieldsOf(name: string, choices: ReadChoices): ToolField[] {
  switch (name) {
    case 'open': return [
      { name: 'which', kind: 'enum', choices: [...OPEN_WHICH], description: 'app: open an app. page: open a web address in a browser. search: search the web in a browser. A browser he names to open a page or a search in is page or search, not app.' },
      { name: 'target', kind: 'string', description: 'For app: the app\'s name as he said it. For page: the web address. For search: only the words for what he wants found, never the search engine\'s name or his word for searching.' },
      { name: 'browser', kind: 'enum', choices: ['default', ...(choices.browsers ?? [])], description: 'For page or search: default, unless he names one of these browsers.' },
      { name: 'engine', kind: 'string', optional: true, description: 'For search: the search engine he named. Leave it out when he names none.' }];
    case 'timer': return [
      { name: 'action', kind: 'enum', choices: [...TIMER_ACTIONS], description: 'set: start a timer. cancel: cancel one. time_left: say how long is left.' },
      { name: 'amount', kind: 'string', optional: true, description: 'For set: how long, as a number in digits, in the unit he said (thirty seconds is 30; a minute and a half is 1.5). Leave it out otherwise.' },
      { name: 'unit', kind: 'enum', choices: [...TIMER_UNITS], description: 'For set: the unit he said the length in; minutes when he said none.' },
      { name: 'label', kind: 'string', optional: true, description: 'What the timer is for, only when he says. Leave it out otherwise.' }];
    // D7: a control names nothing (it has no field for a name).
    case 'media': return [
      { name: 'action', kind: 'enum', choices: [...MEDIA_ACTIONS], description: 'play (start or resume), pause, next (skip ahead) or previous (go back).' },
      { name: 'app', kind: 'enum', choices: [...MEDIA_APPS], description: 'Which app: music for Apple Music or Music, tv, or spotify; music when he names none.' }];
    // A4 (c16): a named play's app is optional, and absent means Music (at d896dcc0 a play that named no app came back in
    // Spotify: a required choice had to be one of the two).
    case 'play': return [
      { name: 'what', kind: 'string', description: 'What he named to play, as he said it: a song, an album, an artist or a playlist.' },
      { name: 'what_is', kind: 'enum', choices: [...PLAY_KINDS], description: 'What it is: artist, album, song or playlist; unsure when he does not say.' },
      { name: 'app', kind: 'enum', optional: true, choices: [...PLAY_APPS], description: 'The app he names: music for Apple Music or Music, or spotify. Leave it out when he names none.' }];
    case 'shortcut': return [{ name: 'shortcut', kind: 'enum', choices: [...(choices.shortcuts ?? [])], description: 'Which of his shortcuts does what he asks.' }];
    case 'add': return [{ name: 'what', kind: 'enum', choices: [...ADD_WHAT], description: 'event: an event on his calendar. reminder: a reminder.' }];
    default: return [];
  }
}
/** The tools (six, or five without his shortcuts). s6 (D6): each field keeps its own optional mark. Pure. */
export function commandTools(choices: ReadChoices = {}): CommandToolDecl[] {
  const shortcuts = (choices.shortcuts ?? []).length > 0;
  return Object.keys(TOOL_SAYS).filter(n => n !== 'shortcut' || shortcuts).map(name => ({ name, description: TOOL_SAYS[name]!,
    fields: fieldsOf(name, choices).map(f => ({ name: f.name, kind: f.kind, description: f.description.slice(0, 200), ...(f.choices ? { choices: [...f.choices] } : {}), ...(f.optional ? { optional: true } : {}) })) }));
}
/** What each tool name covers, in the read kinds (the receipt counts a false start by the tool it called). Pure data. */
export const KIND_COVERS: Readonly<Record<string, readonly ReadKind[]>> = Object.freeze({
  open: ['open_app', 'browser'], media: ['media'], play: ['play'], timer: ['timer'], shortcut: ['shortcut'], add: ['calendar_event', 'reminder'],
});
/** The instructions of the reader free to call or not (`simple`, `strict`; at d896dcc0 the `tools` candidate's). */
export const TOOLS_INSTRUCTIONS = `Read ${HIM}'s message to ${TIA}. When he asks her, now, to do one of the things your tools do, however he phrases it, call the tool for it; when he asks for two, call both, in his order. Call no tool when he only asks about one of these or how it works, mentions one, asks her to look something up, find something out or search for something without naming a browser or a search engine or asking for it to be opened or shown (she answers that herself), or asks for anything else. Fill in each argument from his words only. Then answer with one word: done.`;
/** The instructions of the reader in Apple's required mode (opened only after the yes; at d896dcc0 `gated`'s). */
export const REQUIRED_TOOLS_INSTRUCTIONS = `${HIM} is asking ${TIA} to do one or two of the things your tools do. Call the tool for each, in his order. Fill in each argument from his words only. Then answer with one word: done.`;

/* ── 4. reading what came back ── */
/** What his message named, read from a tool's call. Pure data. */
export type CommandReading =
  | { kind: 'open_app'; name: string }
  | { kind: 'media'; app: MediaApp; action: MediaAction }
  | { kind: 'play'; app: PlayApp; what: string; whatIs: PlayKind }
  | { kind: 'timer'; action: typeof TIMER_ACTIONS[number]; amount: number | null; unit: TimerUnit; label: string | null }
  | { kind: 'shortcut'; name: string }
  | { kind: 'browser'; browser: string | null; action: BrowserAction; target: string; engine: string | null }
  | { kind: 'calendar_event' } | { kind: 'reminder' };
const text = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const oneOf = <T extends string>(v: unknown, xs: readonly T[]): T | null => ((xs as readonly unknown[]).includes(v) ? v as T : null);
const valuesOf = (values: unknown): Record<string, unknown> => (values && typeof values === 'object' && !Array.isArray(values) ? values as Record<string, unknown> : {});
/** A call's arguments read, or why they gave nothing (s6 D1, D3: never a bare null). */
export type ReadOutcome = { reading: CommandReading; why: null } | { reading: null; why: string };
const no = (why: string): ReadOutcome => ({ reading: null, why });
/** The state of one field of an answer, as a reason ("which absent", "target empty", "action not a choice"). Pure. */
export function fieldWhy(v: Record<string, unknown>, name: string, choices?: readonly string[]): string {
  const x = v[name];
  const state = !Object.prototype.hasOwnProperty.call(v, name) || x === undefined ? 'absent' : x === null ? 'null' : typeof x !== 'string' ? 'not text'
    : !x.trim() ? 'empty' : choices && !choices.includes(x) ? 'not a choice' : 'refused';
  return `${name} ${state}`;
}
/** The other fields that came back holding text (an enum's "default" aside), as "; text in browser, engine". Pure. */
export function elsewhere(v: Record<string, unknown>, except: readonly string[]): string {
  const others = Object.keys(v).filter(k => !except.includes(k) && typeof v[k] === 'string' && (v[k] as string).trim() !== '' && v[k] !== 'default');
  return others.length ? `; text in ${others.join(', ')}` : '';
}
function browserOutcome(v: Record<string, unknown>, action: BrowserAction, choices: ReadChoices): ReadOutcome {
  const target = text(v.target, 300), b = typeof v.browser === 'string' && v.browser !== 'default' && (choices.browsers ?? []).includes(v.browser) ? v.browser : null;
  return target ? { reading: { kind: 'browser', browser: b, action, target, engine: engineName(v.engine) }, why: null } : no(`${fieldWhy(v, 'target')}${elsewhere(v, ['action', 'which', 'target'])}`);
}
/** The `open` tool's call read: an app, or a page or a search in his browser. Pure. */
export function openOutcome(values: unknown, choices: ReadChoices = {}): ReadOutcome {
  const v = valuesOf(values), which = oneOf(v.which, OPEN_WHICH);
  if (!which) return no(fieldWhy(v, 'which', OPEN_WHICH));
  if (which === 'app') {
    const name = cleanAppName(v.target);
    return name ? { reading: { kind: 'open_app', name }, why: null } : no(`app: ${fieldWhy(v, 'target')}${elsewhere(v, ['which', 'target'])}`);
  }
  const r = browserOutcome(v, which === 'page' ? 'open' : 'search', choices);
  return r.reading ? r : no(`${which}: ${r.why}`);
}
/** A tool's call read, or why it gave nothing. Pure. */
export function toolOutcome(name: string, args: unknown, choices: ReadChoices = {}): ReadOutcome {
  const v = valuesOf(args);
  switch (name) {
    case 'open': return openOutcome(v, choices);
    case 'media': { const action = oneOf(v.action, MEDIA_ACTIONS); return action ? { reading: { kind: 'media', app: oneOf(v.app, MEDIA_APPS) ?? 'music', action }, why: null } : no(fieldWhy(v, 'action', MEDIA_ACTIONS)); }
    case 'play': { const what = playWhat(v.what); return what ? { reading: { kind: 'play', app: oneOf(v.app, PLAY_APPS) ?? 'music', what, whatIs: oneOf(v.what_is, PLAY_KINDS) ?? 'unsure' }, why: null } : no(`${fieldWhy(v, 'what')}${elsewhere(v, ['what', 'what_is', 'app'])}`); }
    case 'timer': {
      const action = oneOf(v.action, TIMER_ACTIONS); if (!action) return no(fieldWhy(v, 'action', TIMER_ACTIONS));
      return { reading: { kind: 'timer', action, amount: action === 'set' ? amountOf(v.amount) : null, unit: oneOf<TimerUnit>(v.unit, TIMER_UNITS) ?? 'minutes', label: timerLabel(v.label) }, why: null };
    }
    case 'shortcut': { const s = typeof v.shortcut === 'string' && (choices.shortcuts ?? []).includes(v.shortcut) ? v.shortcut : null; return s ? { reading: { kind: 'shortcut', name: s }, why: null } : no(fieldWhy(v, 'shortcut', choices.shortcuts ?? [])); }
    case 'add': { const w = oneOf(v.what, ADD_WHAT); return w === 'event' ? { reading: { kind: 'calendar_event' }, why: null } : w === 'reminder' ? { reading: { kind: 'reminder' }, why: null } : no(fieldWhy(v, 'what', ADD_WHAT)); }
    default: return no('not one of the tools');
  }
}
/** A tool's call read, or null. Pure. */
export const toolReading = (name: string, args: unknown, choices: ReadChoices = {}): CommandReading | null => toolOutcome(name, args, choices).reading;
/** A reading's command, or why LocAI has none for it. */
export type CommandOutcome = { command: MacCommand; why: null } | { command: null; why: string };
/** The command LocAI runs for a reading, or why it has none (the turn then goes on to the deep brain). `said`: his words
 *  (an event or a reminder is drafted from them). Pure. */
export function commandOutcome(r: CommandReading, said = ''): CommandOutcome {
  const is = (command: MacCommand): CommandOutcome => ({ command, why: null }), not = (why: string): CommandOutcome => ({ command: null, why });
  switch (r.kind) {
    case 'open_app': return is({ kind: 'open_app', name: r.name });
    case 'media': return is({ kind: 'media', app: r.app, action: r.action });
    case 'play': return is({ kind: 'play', app: r.app, what: r.what, whatIs: r.whatIs });
    case 'timer': {
      if (r.action === 'cancel') return is({ kind: 'cancel_timer', label: r.label });
      if (r.action === 'time_left') return is({ kind: 'time_left' });
      const len = timerLength(r.amount, r.unit);   // C1: in his unit, 5 seconds to 24 hours
      return len ? is({ kind: 'set_timer', ...len, label: r.label }) : not(r.amount == null ? 'timer amount not read' : 'timer length out of range');
    }
    case 'shortcut': return is({ kind: 'shortcut', name: r.name });
    case 'browser': return is({ kind: 'browser', browser: r.browser, action: r.action, target: r.target, engine: r.engine });
    // C5: the exact drafts read the day, the time and the title from his words, as today.
    case 'calendar_event': return said.trim() ? is({ kind: 'add_event', said: said.trim().slice(0, 500) }) : not('nothing said to draft from');
    case 'reminder': return said.trim() ? is({ kind: 'add_reminder', said: said.trim().slice(0, 500) }) : not('nothing said to draft from');
  }
}
/** The command LocAI runs for a reading, or null when it has none for it. Pure. */
export const commandOfReading = (r: CommandReading, said = ''): MacCommand | null => commandOutcome(r, said).command;

/* ── 5. LocAI's checks before it acts, in the one place the read's commands are made (`settle`) ──
   s6 (G4): an app is one LocAI Senses finds on this Mac; "time left" and "cancel" need a timer that is running; a shortcut is
   one of his (the tool chooses only among them). s7 (A2): a page needs an address; a search needs words and names a browser
   or an engine (at d896dcc0 this was the only guard against a look-up question opening a browser). s7 (A1): his words hold
   what she acts on: everything the reader says he said is in what he said. Each check states a fact LocAI can know; none
   reads his meaning. What fails is not a command: the turn goes on, with what was tried, to the deep brain. A1 applies to
   the on-device read only: a deep brain's calls rightly resolve "it" and a name from the conversation before. */
/** What a command's check knows: whether each app named was found on this Mac, and how many timers are running. */
export interface CommandFacts { apps?: ReadonlyMap<string, boolean | null>; timersRunning?: number }
/** A web address as he would say one: a scheme, or a host with a dot (example.com, www.example.org/path). Pure. */
export const webAddressLike = (s: string) => /^[a-z][a-z0-9+.-]*:\/\//i.test(s.trim()) || /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]|$)/i.test(s.trim());
/** Why LocAI will not run this command as read (G4, A2), or null when it passes or the fact is not known. Pure. */
export function commandCheck(cmd: MacCommand, facts: CommandFacts): string | null {
  if (cmd.kind === 'open_app' && facts.apps?.has(cmd.name)) { const f = facts.apps.get(cmd.name); return f === true ? null : f === false ? `no app named ${cmd.name} on this Mac` : `could not check for an app named ${cmd.name}`; }
  if ((cmd.kind === 'cancel_timer' || cmd.kind === 'time_left') && facts.timersRunning === 0) return 'no timer is running';
  if (cmd.kind === 'browser' && cmd.action === 'open' && !webAddressLike(cmd.target)) return 'a page with no address';
  if (cmd.kind === 'browser' && cmd.action === 'search' && !cmd.target.trim()) return 'a search with no words';
  if (cmd.kind === 'browser' && cmd.action === 'search' && !cmd.browser && !cmd.engine) return 'a search naming no browser or engine';
  return null;
}
/** A1: the words of a text, as they are compared (lower case, accents and a closing 's dropped, letters and digits). Pure. */
export const wordsOf = (s: string): string[] => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’]s\b/g, '').split(/[^a-z0-9]+/).filter(Boolean);
/** One word is the other, or the other with a plural ending. Pure. */
const sameWord = (a: string, b: string) => a === b || a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es`;
const hasWord = (said: readonly string[], w: string) => said.some(x => sameWord(x, w));
/** A1: the first word of `value` that is not a word of his sentence, or null when all are. Pure. */
export function notHisWord(value: string, said: readonly string[]): string | null {
  for (const w of wordsOf(value)) if (!hasWord(said, w)) return w;
  return null;
}
/** A1: an address's site and path, as words (its scheme and a leading www left out). Pure. */
const siteWords = (target: string) => target.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^www\./i, '');
/** A1: a shortcut's content words: by LocAI Senses' tagger when tagged, else its words longer than three letters (the
 *  local rule, used until the tagger has answered). Pure. */
export const shortcutContentWords = (name: string, tagged?: readonly string[]): string[] => (tagged && tagged.length ? tagged.flatMap(wordsOf) : wordsOf(name).filter(w => w.length > 3));
/** A1: why a command holds something he did not say ("\"spotify\" is not a word he said"), or null when everything the
 *  reader says he said is in his sentence. `facts.apps`: an app LocAI Senses finds may be named by one of its words
 *  ("Chrome" for Google Chrome). Pure. */
export function groundCheck(cmd: MacCommand, said: string, facts: CommandFacts = {}, choices: ReadChoices = {}): string | null {
  const words = wordsOf(said), not = (w: string) => `"${w}" is not a word he said`;
  const all = (value: string | null | undefined) => (value ? notHisWord(value, words) : null);
  const any = (value: string) => wordsOf(value).some(w => hasWord(words, w));
  switch (cmd.kind) {
    case 'open_app': { const w = all(cmd.name); return w && !(facts.apps?.get(cmd.name) === true && any(cmd.name)) ? not(w) : null; }
    case 'play': { const w = all(cmd.what) ?? (cmd.app !== 'music' ? all(cmd.app) : null); return w ? not(w) : null; }
    case 'media': { const w = cmd.app !== 'music' ? all(cmd.app) : null; return w ? not(w) : null; }
    case 'set_timer': case 'cancel_timer': { const w = all(cmd.label); return w ? not(w) : null; }
    case 'shortcut': { const cw = shortcutContentWords(cmd.name, choices.shortcutWords?.[cmd.name]); return cw.some(w => hasWord(words, w)) ? null : `no word of the shortcut ${cmd.name} is a word he said`; }
    case 'browser': {
      const w = all(cmd.action === 'open' ? siteWords(cmd.target) : cmd.target);
      if (w) return not(w);
      if (cmd.browser && !any(cmd.browser)) return not(wordsOf(cmd.browser)[0] ?? cmd.browser);
      if (cmd.engine && !any(cmd.engine) && !words.join('').includes(engineKey(cmd.engine))) return not(wordsOf(cmd.engine)[0] ?? cmd.engine);
      return null;
    }
    default: return null;   // time_left, add_event, add_reminder: nothing he named (the drafts read his own words)
  }
}
/** O1: where a command's own words (A1's) first appear in his sentence, or null for a command with none of his words. Pure. */
export function wordPlace(cmd: MacCommand, said: string, choices: ReadChoices = {}): number | null {
  const words = wordsOf(said);
  const own = cmd.kind === 'open_app' ? wordsOf(cmd.name) : cmd.kind === 'play' ? wordsOf(cmd.what) : cmd.kind === 'browser' ? wordsOf(cmd.action === 'open' ? siteWords(cmd.target) : cmd.target)
    : cmd.kind === 'shortcut' ? shortcutContentWords(cmd.name, choices.shortcutWords?.[cmd.name]) : (cmd.kind === 'set_timer' || cmd.kind === 'cancel_timer') && cmd.label ? wordsOf(cmd.label)
    : cmd.kind === 'media' && cmd.app !== 'music' ? [cmd.app] : [];
  const at = own.map(w => words.findIndex(x => sameWord(x, w))).filter(i => i >= 0);
  return at.length ? Math.min(...at) : null;
}

/* v6.8.8.8 s7B (F1). Ty's run on aa873011: n14 played "playlist", p12 and h-c29 played "music" (what_is unsure), h-n11
   alike: the reader put one of its own tool's values in the name. A play is not a command when every word of its name is
   one of the play tool's own declared values (its app and what_is choices, read from the declaration). A real name with
   what_is unsure stays a command ("Play Periphery"). */
/** F1: the play tool's own declared values (its `app` and `what_is` choices), read from its declaration. Pure. */
export function playDeclaredValues(choices: ReadChoices = {}): string[] {
  const play = commandTools(choices).find(t => t.name === 'play');
  return (play?.fields ?? []).filter(f => f.name === 'app' || f.name === 'what_is').flatMap(f => f.choices ?? []);
}
/** F1: why a play is not a command (its name is only the tool's own values), or null. Pure. */
export function playNameCheck(cmd: MacCommand, choices: ReadChoices = {}): string | null {
  if (cmd.kind !== 'play') return null;
  const values = playDeclaredValues(choices).flatMap(wordsOf), words = wordsOf(cmd.what);
  return words.length && words.every(w => values.some(v => sameWord(v, w))) ? `the play's name "${cmd.what}" is one of the play tool's own values` : null;
}
/* v6.8.8.8 s7B (F2b). A play in a browser ("open Chrome and go to YouTube and play …") is a browser's search, not a play in
   Music. A play or media command read from a sentence
   that names one of his browsers or an engine LocAI holds is not a command on this Mac when no browser command came with
   it; a pair with a browser command and a play or media command is left as read. */
/** F2: whether his sentence names one of his browsers (its own name: the last word of the browser's name, "Chrome" for
 *  Google Chrome) or an engine LocAI holds (SEARCH_ENGINES, by one to three of his words). Pure. */
export function namesBrowserOrEngine(said: string, browsers: readonly string[] = []): string | null {
  const words = wordsOf(said);
  for (const b of browsers) { const own = wordsOf(b).at(-1); if (own && words.includes(own)) return b; }
  for (let i = 0; i < words.length; i++) for (let n = 1; n <= 3 && i + n <= words.length; n++) {
    const key = engineKey(words.slice(i, i + n).join(''));
    if (key && SEARCH_ENGINES[key]) return SEARCH_ENGINES[key]!.name;
  }
  return null;
}
/** F2: why a play or media command is not run on this Mac (his sentence names a browser or an engine and no browser command
 *  came with it), or null. Pure. */
export function browserPlayCheck(cmd: MacCommand, cmds: readonly MacCommand[], said: string, choices: ReadChoices = {}): string | null {
  if ((cmd.kind !== 'play' && cmd.kind !== 'media') || cmds.some(c => c.kind === 'browser')) return null;
  const named = namesBrowserOrEngine(said, choices.browsers ?? []);
  return named ? `his sentence names ${named}, and nothing was read for it` : null;
}

/* ── 6. the read ── */
/** One `decide` call: the question's instructions and schema, asked about his message. F8: `prewarmed`, when Senses says
 *  the decision ran on a session prewarmed for its instructions. */
export type CommandAsk = (instructions: string, schema: { name: string; fields: readonly unknown[] }, signal?: AbortSignal, /** F3: the prompt to ask with, when it is not his message alone */ prompt?: string) => Promise<{ values: Record<string, unknown>; ms?: number; prewarmed?: boolean }>;
/** One tool call as the tool route gave it back. `arguments`: as an object; D1: `raw`, the arguments exactly as Apple's tool
 *  call returned them; `atMs`, when it arrived after the reply began; `afterAnswer`, whether an earlier call of the same
 *  reply had already been answered when it arrived. */
export interface CommandToolCall { name: string; arguments: Record<string, unknown>; raw?: unknown; atMs?: number; afterAnswer?: boolean;
  /** F4: how many calls the model wrote in this call's batch, and this call's place in it (from LocAI Senses' record of the
   *  turn as the call arrived); absent when LocAI Senses could not read it. */ batchCount?: number; batchIndex?: number }
/** One session of Apple's on-device model with these tools, asked about his message: the calls it made, in the order the
 *  model wrote them when LocAI Senses could say (O1: `order` 'model'), else as they arrived (null). */
export type CommandAskTools = (instructions: string, tools: readonly CommandToolDecl[], signal?: AbortSignal, /** F7: the session must call (Apple's required mode); F4: end at the first batch */ o?: { required?: boolean; firstBatch?: boolean }) => Promise<CommandToolsAnswer>;
export interface CommandToolsAnswer { calls: CommandToolCall[]; ms?: number; /** F7: what Senses ran ("required", or why not) */ toolMode?: string; /** D1: the session's words after its calls */ reply?: string | null; /** O1 */ order?: 'model' | null;
  /** F4: from asking to the first batch in hand (the call that completed it), when the batch was known */ firstBatchMs?: number | null; /** F4: the read ended at the first batch (the reply was not waited for) */ endedAtBatch?: boolean }
/** One appleModel op through LocAI Senses: resolves its result, or throws (with `code`). */
export type ToolRouteInvoke = (op: 'open' | 'respond' | 'toolResult' | 'close', args: Record<string, unknown>, opts: { deadlineMs: number; onChunk?: (chunk: unknown) => void }) => Promise<Record<string, unknown> | null | undefined>;
/** F6: the tools session's answer cap: room for two calls with their arguments and the one word after them. */
export const TOOLS_MAX_TOKENS = 256;
/** A JSON text of a value with its keys sorted (two calls' arguments compared as values). Pure. */
const canon = (v: unknown): string => (Array.isArray(v) ? `[${v.map(canon).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v as object).sort().map(k => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(',')}}` : JSON.stringify(v ?? null));
/* v6.8.8.8 s7 (O1). Cause (his answers file of 12-12): two calls in one answer arrive 0 to 1 ms apart, because LocAI Senses
   runs the model's first batch of calls at once, and the read kept arrival order: the tools reader had both commands right
   and reversed on 7 of 12. LocAI Senses now sends, with its answer, the turn's tool calls as the session's own record wrote
   them (`toolCallOrder`: the model's order). */
/** O1: the calls in the order the model wrote them, when `order` (LocAI Senses' record of the turn's calls: name and
 *  arguments) matches every call one to one; else null. Pure. */
export function inModelOrder(calls: readonly CommandToolCall[], order: unknown): CommandToolCall[] | null {
  if (!Array.isArray(order) || order.length !== calls.length || !calls.length) return null;
  const left = [...calls], out: CommandToolCall[] = [];
  for (const o of order as Array<{ name?: unknown; arguments?: unknown }>) {
    let a: unknown = o?.arguments; if (typeof a === 'string') { try { a = JSON.parse(a); } catch { return null; } }
    const i = left.findIndex(c => c.name === String(o?.name ?? '') && canon(c.arguments) === canon(a ?? {}));
    if (i < 0) return null;
    out.push(left.splice(i, 1)[0]!);
  }
  return out;
}
/* v6.8.8.8 s6 (G6): the tools session, in one place for the app's live read and the probe. Each call is answered "Noted."
   (nothing runs here: the read's commands run through LocAI's dispatcher afterwards), and the session is closed. */
/** F4: a call's batch, as LocAI Senses sent it on the chunk (a count of 1 or more, and a place in it), or null. Pure. */
export function batchOf(c: { batchCount?: unknown; batchIndex?: unknown } | null | undefined): { count: number; index: number } | null {
  const n = Number(c?.batchCount), i = Number(c?.batchIndex);
  return Number.isInteger(n) && n >= 1 && n <= 8 && Number.isInteger(i) && i >= 0 && i < n ? { count: n, index: i } : null;
}
/* v6.8.8.8 s7B (F4). Cause (Ty's run on aa873011): the free reader made a call in a later round on 11 sentences a form;
   on c44, c46, h-c44 and h-c47 its first call was the right calendar event and the later call spoiled it; on c50, c51,
   h-c29 and h-c46 the first was a timer with no length and the later one was right. The other reading: the first batch
   only, the calls the model writes before any tool answers it. LocAI Senses puts on each toolCall chunk the size of the
   batch it belongs to and its place in it (from the session's own record of the turn); the read ends as soon as it holds
   the whole batch, and no call of it is answered (the session is closed, the reply not waited for). When LocAI Senses
   cannot say the batch, the read keeps today's way: every call answered, the reply waited for, and only the calls that
   came before any answer taken (at most two). */
/** F4: the first batch of a reader's calls: by LocAI Senses' batch, in the model's order (`order` 'model'); else the calls
 *  that arrived before any tool answer, in arrival order. Pure. */
export function firstBatchOf(calls: readonly CommandToolCall[]): { calls: CommandToolCall[]; order: 'model' | null } {
  const b = calls.length ? batchOf(calls[0]) : null;
  if (b) {
    const batch = calls.slice(0, b.count), places = batch.map(c => batchOf(c)?.index);
    const sorted = places.every((x, i) => x != null && places.indexOf(x) === i) ? [...batch].sort((x, y) => batchOf(x)!.index - batchOf(y)!.index) : null;
    return { calls: sorted ?? batch, order: sorted && sorted.length > 1 ? 'model' : null };
  }
  return { calls: calls.filter(c => !c.afterAnswer), order: null };
}
/** The asker of a tools session about one message (`prompt`: the message as the read's questions get it). */
export function askToolsBy(prompt: string, invoke: ToolRouteInvoke, o: { now?: () => number; maxTokens?: number; id?: () => string } = {}): CommandAskTools {
  const now = o.now ?? (() => Date.now());
  return async (instructions, tools, _signal, opts = {}) => {
    const sessionId = o.id?.() ?? `cmd-tools-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, t0 = now();
    const opened = await invoke('open', { sessionId, instructions, tools: tools.map(t => ({ ...t, fields: t.fields.map(f => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) })), toolDeadlineMs: 3000, ...(opts.required ? { toolMode: 'required' } : {}) }, { deadlineMs: 15000 });
    const toolMode = typeof opened?.toolMode === 'string' ? opened.toolMode : undefined;
    const calls: CommandToolCall[] = [], answers: Promise<unknown>[] = [];
    let answered = 0, reply: string | null = null, order: unknown = null, firstBatchMs: number | null = null, endedAtBatch = false;
    let batchDone: () => void = () => undefined;
    const batchIn = new Promise<'batch'>(res => { batchDone = () => res('batch'); });
    try {
      const began = now();
      const responding = invoke('respond', { sessionId, prompt, stream: true, temperature: 0, maxTokens: o.maxTokens ?? TOOLS_MAX_TOKENS }, { deadlineMs: 20000, onChunk: (raw) => {
        const c = raw as { type?: unknown; name?: unknown; callId?: unknown; arguments?: unknown; batchCount?: unknown; batchIndex?: unknown } | null;
        if (c?.type !== 'toolCall' || endedAtBatch) return;
        let a: unknown = c.arguments; if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = {}; } }
        const b = batchOf(c);
        calls.push({ name: String(c.name ?? ''), arguments: a && typeof a === 'object' && !Array.isArray(a) ? a as Record<string, unknown> : {}, raw: c.arguments ?? null, atMs: Math.round(now() - began), afterAnswer: answered > 0, ...(b ? { batchCount: b.count, batchIndex: b.index } : {}) });
        const first = calls[0] ? batchOf(calls[0]) : null;
        if (first && firstBatchMs == null && calls.length >= first.count) firstBatchMs = Math.round(now() - t0);
        // F4: the first batch read and the batch known: no call of it is answered; the read ends once it is all here.
        if (opts.firstBatch && first) { if (calls.length >= first.count) { endedAtBatch = true; batchDone(); } return; }
        answers.push(invoke('toolResult', { sessionId, callId: String(c.callId ?? ''), result: 'Noted.' }, { deadlineMs: 5000 }).catch(() => null).finally(() => { answered++; }));
      } }).catch(e => { if (!calls.length) throw e; return null; });
      const r = await Promise.race([responding, batchIn]);
      if (r !== 'batch') {
        await Promise.allSettled(answers);
        if (typeof r?.text === 'string') reply = r.text.slice(0, 200);
        order = r?.toolCallOrder ?? null;
      } else void responding.catch(() => null);
    } finally { await invoke('close', { sessionId }, { deadlineMs: 5000 }).catch(() => null); }
    const ordered = calls.length > 1 ? inModelOrder(calls, order) : null;
    return { calls: ordered ?? calls, ms: Math.round(now() - t0), ...(toolMode !== undefined ? { toolMode } : {}), reply, order: ordered ? 'model' : null, firstBatchMs, endedAtBatch };
  };
}
/** D1: one question asked and what came back (null when it failed, with why). */
export interface ReadAsked { question: string; values: Record<string, unknown> | null; ms: number | null; prewarmed?: boolean | null; failed?: string }
/** D1: one thing the reader named, its reading, and its command, each with why when there is none. */
export interface ReadNamed { named: string; reading: CommandReading | null; why: string | null; command: MacCommand | null; commandWhy: string | null }
/** D1: what the read asked and what came back, in full, so a cause is read and not guessed. */
export interface ReadTrace {
  asked: ReadAsked[];
  /** The tools session's calls, every one, in the order read (null: no tools session). */ calls: CommandToolCall[] | null;
  /** Calls not read, with why (a tool it was not given, a shortcut with none offered, a third call). */ ignored: Array<{ name: string; why: string }>;
  named: ReadNamed[];
  /** Why there is no command (null when there is). */ why: string | null;
  /** T3: the opening of one of his browsers taken into the browser command (its name as named), or absent. */ joined?: string;
  /** O1: how two commands were put in his order: the model's own record ('model'), where his words come ('words'), or
   *  could not be told ('unknown': neither ran). Absent for one command. */ order?: 'model' | 'words' | 'unknown';
  /** F4: the read took the reader's first batch: by LocAI Senses' batch ('batch'), or the calls before any answer ('before');
   *  absent for a whole read. */ batch?: 'batch' | 'before';
}
export interface CommandRead {
  /** What he named, in his order (a call whose details could not be read is left out). */ readings: CommandReading[];
  /** The commands LocAI runs, in his order: all of them, or none when one he named has no command, or (O1) when two came
   *  back and his order could not be told (the turn goes on). */ commands: MacCommand[];
  /** The tools it called, in its own words (none when it called none). */ first: string; then: string;
  /** The yes or no's own time, and the whole read's (O3: his sentence to the command in hand). */ firstMs: number; ms: number;
  /** F8: whether the yes or no ran on a prewarmed session (null: not said); F3: the second opinion's. F7: the reader's mode. */ firstPrewarmed?: boolean | null; confirmPrewarmed?: boolean | null; toolMode?: string | null;
  /** R4: what was named and not done (a check that failed, a length it could not read; O1: two whose order could not be
   *  told), for the deep brain the turn goes on to; null when nothing was named or everything was done. */ tried: string | null;
  /** D1: what was asked and what came back. */ trace: ReadTrace;
  /** F3: the second opinion, when it was asked: what it was asked about and whether it said yes. */ confirm?: { action: string; asks: boolean };
}
export interface ReadOptions { candidate: CommandReadArrangement; ask: CommandAsk; askTools?: CommandAskTools; choices?: ReadChoices; signal?: AbortSignal; now?: () => number }

const kindWords = (k: string) => ({ open_app: 'opening an app', media: 'something in Music, TV or Spotify', play: 'something he named to play', timer: 'a timer', shortcut: 'one of his shortcuts', browser: 'a page or a search in his browser', calendar_event: 'an event to add', reminder: 'a reminder to add', open: 'opening an app, a page or a search', add: 'an event or a reminder to add' } as Record<string, string>)[k] ?? 'a Mac command';
const errCode = (e: unknown) => String((e as { code?: unknown } | null)?.code ?? (e as Error | null)?.message ?? 'failed').slice(0, 80);
/** R4: what the reader named that LocAI could not make a command of, in plain words for the deep brain, or null. Pure. */
export function triedLine(named: readonly string[], readings: readonly (CommandReading | null)[], said: string): string | null {
  const missing = named.filter((_, i) => { const r = readings[i]; return !r || !commandOfReading(r, said); });
  if (!missing.length) return null;
  return `On this Mac, LocAI read ${HIM}'s message as ${missing.map(k => kindWords(k)).join(' and ')}, but could not do it: what he named could not be read (a name, a length or an address). Nothing was done for it. Do what he asked with your tools if you can; otherwise say what you need.`;
}
/** G4, A1: what the read named and why LocAI did not do it, for the deep brain the turn goes on to. Pure. */
export const checkedLine = (named: string, why: string) => `On this Mac, LocAI read ${HIM}'s message as ${kindWords(named)}, but did not do it: ${why}. Nothing was done for it. Do what he asked with your tools if you can; otherwise answer him.`;
/** O1: two commands whose order could not be told: neither was done on this Mac (the planner, 12-12: doing the first that
 *  arrived saves no deep call and can still be the wrong order). Pure. */
export const orderLine = (a: string, b: string) => `On this Mac, LocAI read ${HIM}'s message as ${kindWords(a)} and ${kindWords(b)}, but could not tell his order, so it did neither. Nothing was done for either. Do both in his order with your tools if he asked for them; otherwise answer him.`;
/** The tool name a command came from, for the lines above. */
const toolNameOf = (cmd: MacCommand) => ({ open_app: 'open_app', browser: 'browser', media: 'media', play: 'play', set_timer: 'timer', cancel_timer: 'timer', time_left: 'timer', shortcut: 'shortcut', add_event: 'calendar_event', add_reminder: 'reminder' } as const)[cmd.kind];

/** The result once the calls are read (shared by every form): his order, the checks, the commands. */
async function settle(said: string, calls: readonly CommandToolCall[], order: 'model' | null, firstMs: number, t0: number, now: () => number, trace: Omit<ReadTrace, 'named' | 'why'>, choices: ReadChoices): Promise<CommandRead> {
  const named = calls.map(c => c.name), outcomes = calls.map(c => toolOutcome(c.name, c.arguments ?? {}, choices));
  const readings = outcomes.map(x => x.reading), got = readings.filter((x): x is CommandReading => !!x);
  const cmds = outcomes.map(x => (x.reading ? commandOutcome(x.reading, said) : null));
  const traced: ReadNamed[] = named.map((n, i) => ({ named: n, reading: outcomes[i]!.reading, why: outcomes[i]!.why, command: cmds[i]?.command ?? null, commandWhy: cmds[i]?.why ?? null }));
  const ms = () => Math.round(now() - t0);
  const result = (commands: MacCommand[], rs: CommandReading[], why: string | null, tried: string | null, extra: Partial<ReadTrace> = {}): CommandRead =>
    ({ readings: rs, commands, first: named[0] ?? 'none', then: named[1] ?? 'none', firstMs, ms: ms(), tried, trace: { ...trace, ...extra, named: traced, why } });
  // All of what he named, or none: a call not read, or one LocAI has no command for, leaves the turn to go on.
  const all = got.length === named.length && cmds.every(c => !!c?.command) ? cmds.map(c => c!.command!) : [];
  if (!all.length) return result([], got, got.length < named.length ? 'a call was not read' : 'no command for a reading', triedLine(named, readings, said));
  /* s6 (T3): the browser command made whole (mac/macCommand.ts wholeBrowserCommands): an engine named at the start of a
     search's words is its engine; opening one of his browsers with a page or a search in it is one browser command. */
  const whole = wholeBrowserCommands(all, choices.browsers ?? []), keep = (_: unknown, i: number) => i !== whole.joined;
  const kept = got.filter(keep);
  const finalReadings: CommandReading[] = whole.cmds.map((c, i) => (c.kind === 'browser' ? { kind: 'browser', browser: c.browser, action: c.action, target: c.target, engine: c.engine } : kept[i]!));
  const joined = whole.joined != null ? { joined: named[whole.joined]! } : {};
  // G4, A2, A1, F1 and F2: LocAI checks what was named before it acts; what fails is not a command.
  const facts = await commandFacts(whole.cmds, choices);
  const failed = whole.cmds.map(c => commandCheck(c, facts) ?? groundCheck(c, said, facts, choices) ?? playNameCheck(c, choices) ?? browserPlayCheck(c, whole.cmds, said, choices)), bad = failed.findIndex(Boolean);
  if (bad >= 0) return result([], finalReadings, `check: ${failed[bad]}`, checkedLine(toolNameOf(whole.cmds[bad]!), failed[bad]!), joined);
  if (whole.cmds.length < 2) return result(whole.cmds, finalReadings, null, null, joined);
  // O1: two commands run in his order: the model's own record; else where each one's own words first come in his sentence;
  // else neither is done on this Mac and the turn goes on to the deep brain with both as tried.
  if (order === 'model') return result(whole.cmds, finalReadings, null, null, { ...joined, order: 'model' });
  const at = whole.cmds.map(c => wordPlace(c, said, choices));
  if (at[0] != null && at[1] != null && at[0] !== at[1]) {
    const swap = at[1]! < at[0]!, cs = swap ? [whole.cmds[1]!, whole.cmds[0]!] : whole.cmds, rs = swap ? [finalReadings[1]!, finalReadings[0]!] : finalReadings;
    return result(cs, rs, null, null, { ...joined, order: 'words' });
  }
  return result([], finalReadings, 'order: could not tell his order', orderLine(toolNameOf(whole.cmds[0]!), toolNameOf(whole.cmds[1]!)), { ...joined, order: 'unknown' });
}
/** G4: the facts a command's check needs, asked of what the read was given (each app named, the timers running). */
async function commandFacts(cmds: readonly MacCommand[], choices: ReadChoices): Promise<CommandFacts> {
  const apps = new Map<string, boolean | null>();
  const found = (name: string) => { try { return Promise.resolve(choices.appFound!(name)).catch(() => null); } catch { return Promise.resolve(null); } };
  if (choices.appFound) for (const c of cmds) if (c.kind === 'open_app' && !apps.has(c.name)) apps.set(c.name, await found(c.name));
  const timers = cmds.some(c => c.kind === 'cancel_timer' || c.kind === 'time_left') && choices.timersRunning ? choices.timersRunning() : undefined;
  return { apps, ...(timers !== undefined ? { timersRunning: timers } : {}) };
}

/** Read his message with a form: the commands, in his order, or none. Throws what the yes or no (or the reader) throws, with
 *  what was asked so far on the error (`readTrace`). */
export async function readCommand(said: string, o: ReadOptions): Promise<CommandRead> {
  const now = o.now ?? (() => Date.now()), t0 = now(), choices = o.choices ?? {}, names = choices.shortcuts ?? [], sc = names.length > 0;
  const parts = FORM_PARTS[o.candidate], asked: ReadAsked[] = [], ignored: ReadTrace['ignored'] = [];
  const base = (): Omit<ReadTrace, 'named' | 'why'> => ({ asked, calls: null, ignored });
  const none = (firstMs: number, why: string, extra: Partial<CommandRead> = {}): CommandRead => ({ readings: [], commands: [], first: 'none', then: 'none', firstMs, ms: Math.round(now() - t0), tried: null, ...extra, trace: { ...base(), ...(extra.trace ?? {}), named: [], why } });
  /** One question, kept in the trace with what came back (D1). */
  const ask = async (q: { instructions: string; schema: { name: string; fields: readonly unknown[] } }, prompt?: string) => {
    const t = now();
    try {
      const a = await o.ask(q.instructions, q.schema, o.signal, prompt);
      asked.push({ question: q.schema.name, values: a.values ?? {}, ms: Number.isFinite(a.ms) ? a.ms! : Math.round(now() - t), prewarmed: a.prewarmed ?? null });
      return a;
    } catch (e) { asked.push({ question: q.schema.name, values: null, ms: Math.round(now() - t), failed: errCode(e) }); throw e; }
  };
  const run = async (): Promise<CommandRead> => {
    // The lean yes or no first, on its prewarmed session.
    const a = await ask(actQuestionLean(names)), firstMs = Math.round(now() - t0), warm = { firstPrewarmed: a.prewarmed ?? null };
    if (a.values?.act !== true) return none(firstMs, a.values?.act === false ? 'act false' : fieldWhy(valuesOf(a.values), 'act'), warm);
    if (!o.askTools) throw new Error('This form needs Apple\'s tool route (askTools).');
    // On yes, the reader (free or in Apple's required mode); F4: its whole reply, or its first batch.
    const r = await o.askTools(parts.required ? REQUIRED_TOOLS_INSTRUCTIONS : TOOLS_INSTRUCTIONS, commandTools(choices), o.signal, { ...(parts.required ? { required: true } : {}), ...(parts.batch ? { firstBatch: true } : {}) });
    const mode = { toolMode: r.toolMode ?? null };
    const fb = parts.batch ? firstBatchOf(r.calls ?? []) : null, all = fb ? fb.calls : r.calls ?? [];
    const batch: Partial<ReadTrace> = fb ? { batch: all.length && batchOf(all[0]) ? 'batch' : 'before' } : {};
    const calls = all.filter(c => {
      const why = !Object.prototype.hasOwnProperty.call(TOOL_SAYS, c.name) ? 'not one of the tools' : c.name === 'shortcut' && !sc ? 'no shortcuts offered' : null;
      if (why) ignored.push({ name: c.name, why });
      return !why;
    });
    for (const c of calls.slice(2)) ignored.push({ name: c.name, why: 'a third call' });
    const trace = { asked, calls: r.calls ?? [], ignored, ...batch };
    if (!calls.length) return { ...none(firstMs, all.length ? 'no call to its tools' : 'no tool called', { ...warm, trace: { ...trace, named: [], why: null } }), ...mode };
    const order = fb ? fb.order : r.order ?? null;
    const read = { ...(await settle(said, calls.slice(0, 2), order, firstMs, t0, now, trace, choices)), ...warm, ...mode };
    if (!parts.confirm || !read.commands.length) return read;
    // F3: the second opinion, on the act LocAI would do. Anything but yes is a no: nothing is done and the turn goes on.
    const action = read.commands.map(actWords).join(', then '), q = confirmQuestion();
    const c = await ask(q, confirmPrompt(said, read.commands)).catch(e => { if (o.signal?.aborted) throw e; return null; });
    const asks = c?.values?.asks === true, confirmed = { confirm: { action, asks }, confirmPrewarmed: c?.prewarmed ?? null, ms: Math.round(now() - t0) };
    return asks ? { ...read, ...confirmed } : { ...read, ...confirmed, commands: [], tried: null, trace: { ...read.trace, why: c ? 'confirm: no' : 'confirm: failed' } };
  };
  try { return await run(); }
  catch (e) { if (e && typeof e === 'object') (e as { readTrace?: ReadTrace }).readTrace = { ...base(), named: [], why: `failed: ${errCode(e)}` }; throw e; }
}
