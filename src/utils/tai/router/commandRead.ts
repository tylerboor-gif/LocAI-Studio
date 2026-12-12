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
//   F6 the tools candidate has five tools (s6 D7: six, media as a control and a named play) and room for two calls; F7 `three` is gone (rule 19) and its yes or no lives on
//   in `gated`, which asks the yes or no and only on yes opens a tools session that must call (toolCallingMode .required).
// LIVE_COMMAND_READ names the one in use; null: off. His trial switch (TIA › Check-up) reads with TRIAL_COMMAND_READ; it
// is read first under "deep brain first" (router.ts readCommandsFirst; hybridBrain.ts). What a command is lives in
// mac/macCommand.ts (its shape) and mac/commands.ts (its run), however it was asked for. No word lists read his meaning;
// every schema sent to `decide` uses enum, boolean and string fields only (scripts/tai-native/apple-decide-kinds.mjs), and
// every tool declaration keeps Apple's tool limits (scripts/tai-native/apple-tool-limits.mjs).
import { PERSONA_RECORD } from '../personaRecord';
import { deepTrialOn, arrangementHeld } from './intents';
import { MEDIA_APPS, MEDIA_ACTIONS, TIMER_UNITS, PLAY_KINDS as PLAYABLE, PLAY_APPS, BROWSER_ACTIONS, wholeBrowserCommands, amountOf, cleanAppName, playWhat, timerLength, timerLabel, engineName, type BrowserAction, type MacCommand, type MediaAction, type MediaApp, type PlayApp, type PlayKind, type TimerUnit } from '../mac/macCommand';

/* v6.8.8.8 s6 (G3): `agreed`, gated with a second opinion: two yes-or-no questions framed from either side, asked at the
   same moment on their own prewarmed sessions; it acts only when they agree he is asking her to do one of these now. */
export const COMMAND_READ_CANDIDATES = Object.freeze(['plain', 'fewer', 'tools', 'gated', 'agreed'] as const);
export type CommandReadArrangement = typeof COMMAND_READ_CANDIDATES[number];
/** The candidate in use; null: not read (not live until Ty's run picks one; Gate L). */
export const LIVE_COMMAND_READ: CommandReadArrangement | null = null;
/** R4: the candidate his trial switch reads with until one is live (the shorter question: less added to every turn). */
export const TRIAL_COMMAND_READ: CommandReadArrangement = 'plain';
/* v6.8.8.8 s6 (G6): the kinds the read may act on. His trial switch (TIA › Check-up, "Your Mac commands, read on this Mac
   first: try it") reads with TRIAL_COMMAND_READ and acts only on TRIAL_COMMAND_KINDS: the kinds the session's last
   measurement on his Mac left with no wrong action and no false start naming them (the probe's bar, G7). Every other
   sentence goes on to the deep brain as before. Empty until measured on his Mac; nothing is live without the switch
   (LIVE_COMMAND_READ null; Gate L is his ruling). Named in the read kinds (the samples' kinds). */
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
/** Whether the command read is asked this turn, and how: the live candidate, else his trial's. A conversation replay holds
 *  the live settings for its whole run (router/intents.ts arrangementHeld), so his trial never colours "As she is" (as
 *  v6.8.8.7 M5 holds the deep brain's settings). */
export const commandReadNow = (): CommandReadArrangement | null => LIVE_COMMAND_READ ?? (deepTrialOn() && !arrangementHeld() ? TRIAL_COMMAND_READ : null);

const TIA = PERSONA_RECORD.spokenName, HIM = PERSONA_RECORD.boss.name;
/** The kinds the first question chooses from. */
/* v6.8.8.8 s6 (D7): media is two kinds, as session 5's F3 asked: a control (play, pause, next, previous; no name at all) and
   a named play (what and what it is, both required). One question with an optional name let a control carry a name and a
   named play drop it; now each kind's own question has only its own fields. */
export const COMMAND_READ_KINDS = Object.freeze(['none', 'open_app', 'media', 'play', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder'] as const);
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
const KIND_WORDS = (shortcuts: readonly string[]) => `open_app: open an app. media: play, pause, skip or go back in Music, TV or Spotify, with nothing named. play: play a song, an album, an artist or a playlist he names, in Music or Spotify. timer: set or cancel a timer, or say how long is left on one.${shortcuts.length ? ` shortcut: do what one of his approved shortcuts does (${shortcutNames(shortcuts)}).` : ''} browser: ${BROWSER_WORDS}. calendar_event: add an event to his calendar. reminder: add a reminder.`;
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

/* ── s5 (F7) `gated`: the yes or no (it was `three`'s first question), by the concrete things she can do ── */
/** The yes or no: is he asking her, now, to do one of her commands. `shortcuts`: his approved shortcuts' names. Pure. */
export const actQuestion = (shortcuts: readonly string[] = []) => Object.freeze({ instructions: `Read ${HIM}'s message to ${TIA}. Say only ${ASKING}.`,
  schema: Object.freeze({ name: 'TaiMacCommandAct', fields: Object.freeze([Object.freeze({ name: 'act', kind: 'boolean', description: `true when ${HIM} asks ${TIA}, now, to open an app; to ${BROWSER_WORDS}; to play, pause or skip in Music, TV or Spotify, or play something he names; to set or cancel a timer or say how long is left on one;${shortcuts.length ? ` to run one of his shortcuts (${shortcutNames(shortcuts)});` : ''} or to add an event or a reminder. false when ${NOT_A_COMMAND}.` })]) }) });

/* ── s6 (D2): the collapse, measured apart. Probe-only arrangements of the first question, never offered to the app (the
   live path asks firstQuestion and actQuestion above; G1 rules on these from Ty's numbers). On c4e3e32f plain and fewer
   answered the first kind after none to nearly everything (34 and 30 false starts of 34) where on 0a94d4ad they had 7 and
   11; the yes or no, with the same new words and prewarm, did not collapse. The probe (replay-commands-collapse) also asks
   today's text with no prewarm and 0a94d4ad's text, which it keeps itself. ── */
/** `noneFirst`: today's first question with `none` described first and the kinds after. Pure. */
export function firstQuestionNoneFirst(shortcuts: readonly string[] = []) {
  const q = firstQuestion(shortcuts), [first, then] = q.schema.fields;
  return Object.freeze({ instructions: q.instructions, schema: Object.freeze({ name: q.schema.name, fields: Object.freeze([
    Object.freeze({ ...first!, description: `What ${HIM} asks ${TIA} to do now, however he phrases it. none: ${NOT_A_COMMAND}. ${KIND_WORDS(shortcuts)}` }), then!]) }) });
}
/* `lean` (the planner's addendum to D2): the browser and look-up rule said once, short, in the instructions, and not again in
   the fields; the field's own description names the kinds and nothing else. */
const LEAN_RULE = 'A web page or a web search counts only when he names a browser or a search engine, or asks for it opened or shown; opening a browser to search or visit in it is one of them, not two. Asking her to look something up or find something out does not count: she answers that herself.';
const LEAN_NOT = 'he only asks about one of these or how it works, mentions one, or asks for anything else';
const LEAN_KINDS = (shortcuts: readonly string[]) => `open_app: open an app. media: play, pause, skip or go back in Music, TV or Spotify, with nothing named. play: play something he names, in Music or Spotify. timer: set or cancel a timer, or say how long is left on one.${shortcuts.length ? ` shortcut: run one of his shortcuts (${shortcutNames(shortcuts)}).` : ''} browser: open a web page or show a web search in a browser. calendar_event: add an event to his calendar. reminder: add a reminder.`;
/** `lean`: plain's first question with the browser and look-up rule once, in the instructions. Pure. */
export function firstQuestionLean(shortcuts: readonly string[] = []) {
  const kinds = COMMAND_READ_KINDS.filter(k => k !== 'shortcut' || shortcuts.length > 0);
  return Object.freeze({ instructions: `Read ${HIM}'s message to ${TIA}. Say whether he is asking her, now, to do one of these, however he phrases it, and which; and whether he asks for a second one after it. ${LEAN_RULE} Use none when ${LEAN_NOT}.`,
    schema: Object.freeze({ name: 'TaiMacCommandKind', fields: Object.freeze([
      Object.freeze({ name: 'first', kind: 'enum', choices: [...kinds], description: `What he asks her to do now. ${LEAN_KINDS(shortcuts)} none: anything else.` }),
      Object.freeze({ name: 'then', kind: 'enum', choices: [...kinds], description: 'none, unless he also asks her to do a second one of these after the first: then that one.' })]) }) });
}
/** `leanAct`: the yes or no worded the same lean way. Pure. */
export const actQuestionLean = (shortcuts: readonly string[] = []) => Object.freeze({ instructions: `Read ${HIM}'s message to ${TIA}. Say only whether he is asking her, now, to do one of these, however he phrases it. ${LEAN_RULE}`,
  schema: Object.freeze({ name: 'TaiMacCommandAct', fields: Object.freeze([Object.freeze({ name: 'act', kind: 'boolean', description: `true when he asks her, now, to open an app, a web page or a web search; to play, pause or skip, or play something he names; to set or cancel a timer or say how long is left on one;${shortcuts.length ? ` to run one of his shortcuts (${shortcutNames(shortcuts)});` : ''} or to add an event or a reminder. false when ${LEAN_NOT}.` })]) }) });

/* ── s6 (G3) `agreed`'s second opinion: the yes or no framed from the other side ── */
/** Is this only talk about one of these, a question about how it works, or something for her to answer? `shortcuts`: his
 *  approved shortcuts' names. Pure. */
export const talkQuestion = (shortcuts: readonly string[] = []) => Object.freeze({ instructions: `Read ${HIM}'s message to ${TIA}. Say only whether it is talk about these things or something for her to answer, rather than a request to do one of them now.`,
  schema: Object.freeze({ name: 'TaiMacCommandTalk', fields: Object.freeze([Object.freeze({ name: 'talk', kind: 'boolean', description: `true when ${HIM} only talks about opening an app, a web page or a web search, music, a timer,${shortcuts.length ? ` one of his shortcuts (${shortcutNames(shortcuts)}),` : ''} an event or a reminder; asks how one of them works; or asks ${TIA} for something she answers herself (a question, a fact, something to look up or find out, a chat). false when he asks her, now, to do one of them, however he phrases it.` })]) }) });

/* ── s4 (R2) `fewer`: opening an app, a page or a search is one kind ── */
export const FEWER_KINDS = Object.freeze(['none', 'open', 'media', 'play', 'timer', 'shortcut', 'calendar_event', 'reminder'] as const);
export type FewerKind = typeof FEWER_KINDS[number];
const FEWER_WORDS = (shortcuts: readonly string[]) => `open: open an app; or ${BROWSER_WORDS}. media: play, pause, skip or go back in Music, TV or Spotify, with nothing named. play: play a song, an album, an artist or a playlist he names, in Music or Spotify. timer: set or cancel a timer, or say how long is left on one.${shortcuts.length ? ` shortcut: do what one of his approved shortcuts does (${shortcutNames(shortcuts)}).` : ''} calendar_event: add an event to his calendar. reminder: add a reminder.`;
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
export const openReading = (values: unknown, choices: ReadChoices = {}): CommandReading | null => openOutcome(values, choices).reading;
/** D3: `open`'s answer read, or why it gave nothing, field by field (the tools route's arguments are all optional, so an app
 *  may come back with `which` left out, its name in no field or in another one). Pure. */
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

/* ── 2. each kind's own question (R2: at most four fields) ── */
export const TIMER_ACTIONS = Object.freeze(['set', 'cancel', 'time_left'] as const);
/** What he named to play, as the play question chooses it (the kinds are mac/macCommand.ts's; unsure when he does not say). */
export const PLAY_KINDS = PLAYABLE;
/** What his message named, read by its kind's question. Pure data. */
export type CommandReading =
  | { kind: 'open_app'; name: string }
  | { kind: 'media'; app: MediaApp; action: MediaAction }
  | { kind: 'play'; app: PlayApp; what: string; whatIs: PlayKind }
  | { kind: 'timer'; action: typeof TIMER_ACTIONS[number]; amount: number | null; unit: TimerUnit; label: string | null }
  | { kind: 'shortcut'; name: string }
  | { kind: 'browser'; browser: string | null; action: BrowserAction; target: string; engine: string | null }
  | { kind: 'calendar_event' } | { kind: 'reminder' };
/** What the kind's question may choose from: his approved shortcuts' names and the browsers on this Mac. G4: what LocAI
 *  checks a command against before it acts: whether LocAI Senses finds an app by that name on this Mac (`appFound`: true,
 *  false, or null when it could not say), and how many of his timers are running (`timersRunning`). Left out: not checked. */
export interface ReadChoices { shortcuts?: readonly string[]; browsers?: readonly string[]; appFound?: (name: string) => Promise<boolean | null> | boolean | null; timersRunning?: () => number }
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
    // D7: a control names nothing (it has no field for a name); a named play has what and what_is, both required. F4: the
    // action, or what, first.
    case 'media': return q('TaiMediaCommand', 'He asks her to play, pause, skip or go back in an app.', [
      { name: 'action', kind: 'enum', choices: [...MEDIA_ACTIONS], description: 'play (start or resume), pause, next (skip ahead) or previous (go back).' },
      { name: 'app', kind: 'enum', choices: [...MEDIA_APPS], description: 'Which app: music for Apple Music or Music, tv, or spotify; music when he names none.' }]);
    case 'play': return q('TaiPlayCommand', 'He asks her to play something he names.', [
      { name: 'what', kind: 'string', description: 'What he named to play, as he said it: a song, an album, an artist or a playlist.' },
      { name: 'what_is', kind: 'enum', choices: [...PLAY_KINDS], description: 'What it is: artist, album, song or playlist; unsure when he does not say.' },
      { name: 'app', kind: 'enum', choices: [...PLAY_APPS], description: 'Which app: music for Apple Music or Music, or spotify; music when he names none.' }]);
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
const valuesOf = (values: unknown): Record<string, unknown> => (values && typeof values === 'object' && !Array.isArray(values) ? values as Record<string, unknown> : {});

/* ── v6.8.8.8 s6 (D1, D3): why an answer gave no reading, or a reading no command, said as its own reason ──
   Session 5's run on Ty's Mac had the `open` tool right for an app 6 of 6 times and acted on none, and its receipt held counts
   only, so the cause could not be read. Every reader now says why it gave nothing: which field, and what was in it (left
   out, null, empty, not text, not one of its choices), and where text came back instead. Never a bare null. */
/** A kind's answer read, or why it gave nothing. */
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
/** What the kind's answer reads as, or why its details cannot be used. Pure. */
export function readingOutcome(kind: CommandKindRead, values: unknown, choices: ReadChoices = {}): ReadOutcome {
  const v = valuesOf(values);
  switch (kind) {
    case 'open_app': { const name = cleanAppName(v.name); return name ? { reading: { kind, name }, why: null } : no(`${fieldWhy(v, 'name')}${elsewhere(v, ['name'])}`); }
    case 'media': {
      const action = oneOf(v.action, MEDIA_ACTIONS);
      return action ? { reading: { kind, app: oneOf(v.app, MEDIA_APPS) ?? 'music', action }, why: null } : no(fieldWhy(v, 'action', MEDIA_ACTIONS));
    }
    case 'play': {
      const what = playWhat(v.what);
      return what ? { reading: { kind, app: oneOf(v.app, PLAY_APPS) ?? 'music', what, whatIs: oneOf(v.what_is, PLAY_KINDS) ?? 'unsure' }, why: null } : no(`${fieldWhy(v, 'what')}${elsewhere(v, ['what', 'what_is', 'app'])}`);
    }
    case 'timer': {
      const action = oneOf(v.action, TIMER_ACTIONS); if (!action) return no(fieldWhy(v, 'action', TIMER_ACTIONS));
      return { reading: { kind, action, amount: action === 'set' ? amountOf(v.amount) : null, unit: oneOf<TimerUnit>(v.unit, TIMER_UNITS) ?? 'minutes', label: timerLabel(v.label) }, why: null };
    }
    case 'shortcut': {
      const name = typeof v.shortcut === 'string' && (choices.shortcuts ?? []).includes(v.shortcut) ? v.shortcut : null;
      return name ? { reading: { kind, name }, why: null } : no(fieldWhy(v, 'shortcut', choices.shortcuts ?? []));
    }
    case 'browser': {
      const action = oneOf(v.action, BROWSER_ACTIONS);
      return action ? browserOutcome(v, action, choices) : no(fieldWhy(v, 'action', BROWSER_ACTIONS));
    }
    case 'calendar_event': return { reading: { kind }, why: null };
    case 'reminder': return { reading: { kind }, why: null };
  }
}
/** What the kind's answer reads as, or null when its details cannot be used. Pure. */
export const readingOf = (kind: CommandKindRead, values: unknown, choices: ReadChoices = {}): CommandReading | null => readingOutcome(kind, values, choices).reading;
/** A reading's command, or why LocAI has none for it. */
export type CommandOutcome = { command: MacCommand; why: null } | { command: null; why: string };
/** The command LocAI runs for a reading, or why it has none (the turn then goes on to the deep brain). `said`: his words
 *  (an event or a reminder is drafted from them). Pure. */
export function commandOutcome(r: CommandReading, said = ''): CommandOutcome {
  const is = (command: MacCommand): CommandOutcome => ({ command, why: null }), not = (why: string): CommandOutcome => ({ command: null, why });
  switch (r.kind) {
    case 'open_app': return is({ kind: 'open_app', name: r.name });
    // C2, D7: a plain play, pause, next or previous; something he named to play (Music or Spotify) is its own command.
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
/* ── v6.8.8.8 s6 (G4): LocAI checks what was named before it acts ──
   For every candidate and the live path, in the one place the read's commands are made (settle, after T3 makes the browser
   command whole, so an engine taken from the words counts): an app is one LocAI Senses finds on this Mac; "time left" and
   "cancel" need a timer that is running; a shortcut is one of his (its question chooses only among them); a page has an
   address, or a page or a search names a browser or an engine. What fails is not a command: the turn goes on, with what
   was tried, to the deep brain. Checks only what LocAI can know; it reads nothing of his meaning. */
/** What a command's check knows: whether each app named was found on this Mac, and how many timers are running. */
export interface CommandFacts { apps?: ReadonlyMap<string, boolean | null>; timersRunning?: number }
/** Why LocAI will not run this command as read (G4), or null when it passes or the fact is not known. Pure. */
export function commandCheck(cmd: MacCommand, facts: CommandFacts): string | null {
  if (cmd.kind === 'open_app' && facts.apps?.has(cmd.name)) { const f = facts.apps.get(cmd.name); return f === true ? null : f === false ? `no app named ${cmd.name} on this Mac` : `could not check for an app named ${cmd.name}`; }
  if ((cmd.kind === 'cancel_timer' || cmd.kind === 'time_left') && facts.timersRunning === 0) return 'no timer is running';
  if (cmd.kind === 'browser' && !cmd.browser && !cmd.engine && !(cmd.action === 'open' && webAddressLike(cmd.target))) return cmd.action === 'open' ? 'a page with no address' : 'a search naming no browser or engine';
  return null;
}
/** A web address as he would say one: a scheme, or a host with a dot (example.com, www.example.org/path). Pure. */
export const webAddressLike = (s: string) => /^[a-z][a-z0-9+.-]*:\/\//i.test(s.trim()) || /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]|$)/i.test(s.trim());
/** The command LocAI runs for a reading, or null when it has none for it. Pure. */
export const commandOfReading = (r: CommandReading, said = ''): MacCommand | null => commandOutcome(r, said).command;

/* ── s4 (R2) `tools`: Apple's on-device model with the commands as its own tools; s5 (F6): five tools; s6 (D7): six ── */
/** A tool as Apple's tool route takes it (capabilities/appleTools.ts AppleToolDecl): enum, boolean and string fields only. */
export interface CommandToolDecl { name: string; description: string; fields: Array<{ name: string; kind: 'string' | 'enum' | 'boolean'; description: string; choices?: string[]; optional?: boolean }> }
/** F6, D7: what each of the six tools says (at most 200 characters each: Apple's limit). */
const TOOL_SAYS: Readonly<Record<string, string>> = Object.freeze({
  open: 'Open an app; or a web page or a search in a browser, only when he names a browser or a search engine or asks for it opened. A browser named to search in is still one call.',
  media: 'Play, pause, skip or go back in Music, TV or Spotify, when he names nothing to play.',
  play: 'Play a song, an album, an artist or a playlist he names, in Music or Spotify.',
  timer: 'Set a timer of the length he says, cancel a timer, or say how long is left on his timers.',
  shortcut: 'Run one of his approved shortcuts, by its name, when what he asks for is what it does.',
  add: 'Add an event to his calendar or a reminder. LocAI drafts it from his words and he reviews it.',
});
export const ADD_WHAT = Object.freeze(['event', 'reminder'] as const);
/** The fields of a tool: its kind's own question's (open: `fewer`'s open question; add: which of the two). Pure. */
function toolFields(name: string, choices: ReadChoices): CommandToolDecl['fields'] {
  const fields = name === 'open' ? openQuestion(choices).schema.fields : name === 'add' ? [{ name: 'what', kind: 'enum', choices: [...ADD_WHAT], description: 'event: an event on his calendar. reminder: a reminder.' }]
    : (detailQuestion(name as CommandKindRead, choices)?.schema.fields ?? []);
  // s6 (D6): each field keeps its own optional mark (it was dropped here, and Senses made every tool argument optional, so
  // through a tool the model could leave out `which` and `target`, which `decide` must fill in).
  return (fields as Array<{ name: string; kind: 'string' | 'enum' | 'boolean'; description: string; choices?: readonly string[]; optional?: boolean }>).map(f => ({ name: f.name, kind: f.kind, description: f.description.slice(0, 200), ...(f.choices ? { choices: [...f.choices] } : {}), ...(f.optional ? { optional: true } : {}) }));
}
/** The tools (six, or five without his shortcuts). Pure. */
export function commandTools(choices: ReadChoices = {}): CommandToolDecl[] {
  const shortcuts = (choices.shortcuts ?? []).length > 0;
  return Object.keys(TOOL_SAYS).filter(n => n !== 'shortcut' || shortcuts).map(name => ({ name, description: TOOL_SAYS[name]!, fields: toolFields(name, choices) }));
}
/** What a tool's call reads as. Pure. */
export const toolReading = (name: string, args: unknown, choices: ReadChoices = {}): CommandReading | null => toolOutcome(name, args, choices).reading;
/** D1: what a tool's call reads as, or why it gave nothing. Pure. */
export function toolOutcome(name: string, args: unknown, choices: ReadChoices = {}): ReadOutcome {
  if (name === 'open') return openOutcome(args, choices);
  if (name === 'add') { const v = valuesOf(args), w = oneOf(v.what, ADD_WHAT); return w === 'event' ? { reading: { kind: 'calendar_event' }, why: null } : w === 'reminder' ? { reading: { kind: 'reminder' }, why: null } : no(fieldWhy(v, 'what', ADD_WHAT)); }
  return Object.prototype.hasOwnProperty.call(TOOL_SAYS, name) ? readingOutcome(name as CommandKindRead, args, choices) : no('not one of the tools');
}
/** The instructions the tools session is opened with (`tools`: it may call none). */
export const TOOLS_INSTRUCTIONS = `Read ${HIM}'s message to ${TIA}. When he asks her, now, to do one of the things your tools do, however he phrases it, call the tool for it; when he asks for two, call both, in his order. Call no tool when ${NOT_A_COMMAND}. Fill in each argument from his words only. Then answer with one word: done.`;
/** F7: the instructions of `gated`'s tools session, opened only after the yes (it must call). */
export const GATED_TOOLS_INSTRUCTIONS = `${HIM} is asking ${TIA} to do one or two of the things your tools do. Call the tool for each, in his order. Fill in each argument from his words only. Then answer with one word: done.`;

/* ── which kinds a candidate's answer names, in the kinds of the samples ── */
/** R1: what each name a candidate can answer with covers, in the kinds a sample command can be (the first question, the
 *  `which` question, a tool's name). `fewer`'s `open` covers opening an app and a page or a search. Pure data. */
export const KIND_COVERS: Readonly<Record<string, readonly CommandKindRead[]>> = Object.freeze({
  open_app: ['open_app'], media: ['media'], play: ['play'], timer: ['timer'], shortcut: ['shortcut'], browser: ['browser'], calendar_event: ['calendar_event'], reminder: ['reminder'],
  open: ['open_app', 'browser'], add: ['calendar_event', 'reminder'],
});

/* ── the read ── */
/** One `decide` call: the question's instructions and schema, asked about his message. F8: `prewarmed`, when Senses says
 *  the decision ran on a session prewarmed for its instructions. */
export type CommandAsk = (instructions: string, schema: { name: string; fields: readonly unknown[] }, signal?: AbortSignal) => Promise<{ values: Record<string, unknown>; ms?: number; prewarmed?: boolean }>;
/** One tool call as the tool route gave it back. `arguments`: as an object; D1: `raw`, the arguments exactly as Apple's tool
 *  call returned them (before any reading); `atMs`, when it arrived after the reply began; `afterAnswer`, whether an
 *  earlier call of the same reply had already been answered when it arrived (D4: a second call in the first batch arrives
 *  before the first is answered). */
export interface CommandToolCall { name: string; arguments: Record<string, unknown>; raw?: unknown; atMs?: number; afterAnswer?: boolean }
/** R2 `tools`: one session of Apple's on-device model with these tools, asked about his message; the calls it made, in
 *  order (each answered by the asker, never run). */
export type CommandAskTools = (instructions: string, tools: readonly CommandToolDecl[], signal?: AbortSignal, /** F7: the session must call (Apple's required mode) */ o?: { required?: boolean }) => Promise<{ calls: CommandToolCall[]; ms?: number; /** F7: what Senses ran ("required", or why not) */ toolMode?: string; /** D1: the session's words after its calls */ reply?: string | null }>;
/* ── v6.8.8.8 s6 (G6): the tools session, in one place for the app's live read and the probe ──
   Session 5 had this in the probe only (replay-commands-lib.mjs toolsAsk), so the tool-route candidates could not run in
   the app. One session of Apple's on-device model with the command tools, asked his message; each call it makes is
   answered "Noted." (nothing runs here: the read's commands run through LocAI's dispatcher afterwards), and the session is
   closed (Apple's guidance for the required mode). `invoke` reaches LocAI Senses' appleModel module (the app's
   nativeInvoke, the probe's launcher call); it resolves an op's result or throws with its code. */
/** One appleModel op through LocAI Senses: resolves its result, or throws (with `code`). */
export type ToolRouteInvoke = (op: 'open' | 'respond' | 'toolResult' | 'close', args: Record<string, unknown>, opts: { deadlineMs: number; onChunk?: (chunk: unknown) => void }) => Promise<Record<string, unknown> | null | undefined>;
/** F6: the tools session's answer cap: room for two calls with their arguments and the one word after them. */
export const TOOLS_MAX_TOKENS = 256;
/** The asker of a tools session about one message (`prompt`: the message as the read's questions get it). D1: each call
 *  keeps its arguments as the chunk carried them (`raw`), when it arrived (`atMs`) and whether an earlier call had been
 *  answered by then (`afterAnswer`, D4); the session's words after its calls are `reply`. */
export function askToolsBy(prompt: string, invoke: ToolRouteInvoke, o: { now?: () => number; maxTokens?: number; id?: () => string } = {}): CommandAskTools {
  const now = o.now ?? (() => Date.now());
  return async (instructions, tools, _signal, opts = {}) => {
    const sessionId = o.id?.() ?? `cmd-tools-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, t0 = now();
    const opened = await invoke('open', { sessionId, instructions, tools: tools.map(t => ({ ...t, fields: t.fields.map(f => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) })), toolDeadlineMs: 3000, ...(opts.required ? { toolMode: 'required' } : {}) }, { deadlineMs: 15000 });
    const toolMode = typeof opened?.toolMode === 'string' ? opened.toolMode : undefined;
    const calls: CommandToolCall[] = [], answers: Promise<unknown>[] = [];
    let answered = 0, reply: string | null = null;
    try {
      const began = now();
      const r = await invoke('respond', { sessionId, prompt, stream: true, temperature: 0, maxTokens: o.maxTokens ?? TOOLS_MAX_TOKENS }, { deadlineMs: 20000, onChunk: (raw) => {
        const c = raw as { type?: unknown; name?: unknown; callId?: unknown; arguments?: unknown } | null;
        if (c?.type !== 'toolCall') return;
        let a: unknown = c.arguments; if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = {}; } }
        calls.push({ name: String(c.name ?? ''), arguments: a && typeof a === 'object' && !Array.isArray(a) ? a as Record<string, unknown> : {}, raw: c.arguments ?? null, atMs: Math.round(now() - began), afterAnswer: answered > 0 });
        answers.push(invoke('toolResult', { sessionId, callId: String(c.callId ?? ''), result: 'Noted.' }, { deadlineMs: 5000 }).catch(() => null).finally(() => { answered++; }));
      } }).catch(e => { if (!calls.length) throw e; return null; });
      await Promise.allSettled(answers);
      if (typeof r?.text === 'string') reply = r.text.slice(0, 200);
    } finally { await invoke('close', { sessionId }, { deadlineMs: 5000 }).catch(() => null); }
    return { calls, ms: Math.round(now() - t0), ...(toolMode !== undefined ? { toolMode } : {}), reply };
  };
}
/** D1: one question asked and what came back (null when it failed, with why). */
export interface ReadAsked { question: string; order?: 'first' | 'second'; values: Record<string, unknown> | null; ms: number | null; prewarmed?: boolean | null; failed?: string }
/** D1: one thing the reader named, its reading, and its command, each with why when there is none. */
export interface ReadNamed { named: string; reading: CommandReading | null; why: string | null; command: MacCommand | null; commandWhy: string | null }
/** D1: what the read asked and what came back, in full, so a cause is read and not guessed. */
export interface ReadTrace {
  asked: ReadAsked[];
  /** The tools session's calls, every one, as the route gave them back (null: no tools session). */ calls: CommandToolCall[] | null;
  /** Calls not read, with why (a tool it was not given, a shortcut with none offered, a third call). */ ignored: Array<{ name: string; why: string }>;
  named: ReadNamed[];
  /** Why there is no command (null when there is). */ why: string | null;
  /** T3: the opening of one of his browsers taken into the browser command (its name as named), or absent. */ joined?: string;
}
export interface CommandRead {
  /** What he named, first then second (a kind whose details could not be read is left out). */ readings: CommandReading[];
  /** The commands LocAI runs, in his order: all of them, or none when one he named has no command (the turn goes on). */ commands: MacCommand[];
  /** The kinds the reader named, in its own words (`first`, `then`; none when it named none). */ first: string; then: string;
  /** The first question's own time (the tools candidate: its one call), and the whole read's. */ firstMs: number; ms: number;
  /** F8: whether the first question ran on a prewarmed session (null: not said). F7: the gated tools session's mode. */ firstPrewarmed?: boolean | null; toolMode?: string | null;
  /** R4: what was named and could not be made a command (a length it could not read, a name not among his shortcuts), for
   *  the deep brain the turn goes on to; null when nothing was named or everything was. */ tried: string | null;
  /** D1: what was asked and what came back. */ trace: ReadTrace;
  /** G3 (`agreed`): the two questions agreed he asks her to act now, agreed it is talk, or disagreed (a no). */ agreement?: 'act' | 'talk' | 'disagreed';
}
export interface ReadOptions { candidate: CommandReadArrangement; ask: CommandAsk; askTools?: CommandAskTools; choices?: ReadChoices; signal?: AbortSignal; now?: () => number }

/** R4: what the reader named that LocAI could not make a command of, in plain words for the deep brain, or null. Pure. */
export function triedLine(named: readonly string[], readings: readonly (CommandReading | null)[], said: string): string | null {
  const missing = named.filter((_, i) => { const r = readings[i]; return !r || !commandOfReading(r, said); });
  if (!missing.length) return null;
  return `On this Mac, LocAI read ${HIM}'s message as ${missing.map(k => kindWords(k)).join(' and ')}, but could not do it: what he named could not be read (a name, a length or an address). Nothing was done for it. Do what he asked with your tools if you can; otherwise say what you need.`;
}
const kindWords = (k: string) => ({ open_app: 'opening an app', media: 'something in Music, TV or Spotify', play: 'something he named to play', timer: 'a timer', shortcut: 'one of his shortcuts', browser: 'a page or a search in his browser', calendar_event: 'an event to add', reminder: 'a reminder to add', open: 'opening an app, a page or a search', add: 'an event or a reminder to add' } as Record<string, string>)[k] ?? 'a Mac command';
const errCode = (e: unknown) => String((e as { code?: unknown } | null)?.code ?? (e as Error | null)?.message ?? 'failed').slice(0, 80);

/** The result once the kinds are named and each one's details are read (shared by every candidate). */
async function settle(said: string, named: string[], outcomes: ReadOutcome[], firstMs: number, t0: number, now: () => number, trace: Omit<ReadTrace, 'named' | 'why'>, choices: ReadChoices = {}): Promise<CommandRead> {
  const browsers = choices.browsers ?? [];
  const readings = outcomes.map(x => x.reading), got = readings.filter((x): x is CommandReading => !!x);
  const cmds = outcomes.map(x => (x.reading ? commandOutcome(x.reading, said) : null));
  const traced: ReadNamed[] = named.map((n, i) => ({ named: n, reading: outcomes[i]!.reading, why: outcomes[i]!.why, command: cmds[i]?.command ?? null, commandWhy: cmds[i]?.why ?? null }));
  // All of what he named, or none: a command named but not read, or one LocAI has no command for, leaves the turn to go on.
  const all = got.length === named.length && cmds.every(c => !!c?.command) ? cmds.map(c => c!.command!) : [];
  const why = all.length ? null : got.length < named.length ? 'a kind named was not read' : 'no command for a reading';
  if (!all.length) return { readings: got, commands: [], first: named[0] ?? 'none', then: named[1] ?? 'none', firstMs, ms: Math.round(now() - t0), tried: triedLine(named, readings, said), trace: { ...trace, named: traced, why } };
  /* v6.8.8.8 s6 (T3): the browser command made whole, as for a deep brain's calls (mac/macCommand.ts wholeBrowserCommands):
     an engine named at the start of a search's words is its engine; opening one of his browsers with a page or a search in
     it is one browser command in that browser. What it read is kept in the trace as it came. */
  const whole = wholeBrowserCommands(all, browsers), keep = (_: unknown, i: number) => i !== whole.joined;
  const kept = got.filter(keep), names = named.filter(keep);
  const finalReadings: CommandReading[] = whole.cmds.map((c, i) => (c.kind === 'browser' ? { kind: 'browser', browser: c.browser, action: c.action, target: c.target, engine: c.engine } : kept[i]!));
  const joined = whole.joined != null ? { joined: named[whole.joined]! } : {};
  // G4: LocAI checks what was named before it acts; what fails is not a command, and the turn goes on with what was tried.
  const facts = await commandFacts(whole.cmds, choices), failed = whole.cmds.map(c => commandCheck(c, facts)), bad = failed.findIndex(Boolean);
  if (bad >= 0) return { readings: finalReadings, commands: [], first: names[0] ?? 'none', then: names[1] ?? 'none', firstMs, ms: Math.round(now() - t0), tried: checkedLine(names[bad] ?? 'command', failed[bad]!),
    trace: { ...trace, named: traced, why: `check: ${failed[bad]}`, ...joined } };
  return { readings: finalReadings, commands: whole.cmds, first: names[0] ?? 'none', then: names[1] ?? 'none', firstMs, ms: Math.round(now() - t0), tried: null,
    trace: { ...trace, named: traced, why: null, ...joined } };
}
/** G4: the facts a command's check needs, asked of what the read was given (each app named, the timers running). */
async function commandFacts(cmds: readonly MacCommand[], choices: ReadChoices): Promise<CommandFacts> {
  const apps = new Map<string, boolean | null>();
  const found = (name: string) => { try { return Promise.resolve(choices.appFound!(name)).catch(() => null); } catch { return Promise.resolve(null); } };
  if (choices.appFound) for (const c of cmds) if (c.kind === 'open_app' && !apps.has(c.name)) apps.set(c.name, await found(c.name));
  const timers = cmds.some(c => c.kind === 'cancel_timer' || c.kind === 'time_left') && choices.timersRunning ? choices.timersRunning() : undefined;
  return { apps, ...(timers !== undefined ? { timersRunning: timers } : {}) };
}
/** G4: what the read named and why LocAI did not do it, for the deep brain the turn goes on to. Pure. */
export const checkedLine = (named: string, why: string) => `On this Mac, LocAI read ${HIM}'s message as ${kindWords(named)}, but did not do it: ${why}. Nothing was done for it. Do what he asked with your tools if you can; otherwise answer him.`;

/** Read his message with a candidate: the commands, in his order, or none. Throws what the first question (or the tools
 *  call) throws, with what was asked so far on the error (`readTrace`). */
export async function readCommand(said: string, o: ReadOptions): Promise<CommandRead> {
  const now = o.now ?? (() => Date.now()), t0 = now(), choices = o.choices ?? {}, names = choices.shortcuts ?? [], sc = names.length > 0;
  const asked: ReadAsked[] = [], ignored: ReadTrace['ignored'] = [];
  const base = (): Omit<ReadTrace, 'named' | 'why'> => ({ asked, calls: null, ignored });
  const none = (firstMs: number, why: string, extra: Partial<CommandRead> = {}): CommandRead => ({ readings: [], commands: [], first: 'none', then: 'none', firstMs, ms: firstMs, tried: null, ...extra, trace: { ...base(), ...(extra.trace ?? {}), named: [], why } });
  /** One question, kept in the trace with what came back (D1). */
  const ask = async (q: { instructions: string; schema: { name: string; fields: readonly unknown[] } }, order?: 'first' | 'second') => {
    const t = now();
    try {
      const a = await o.ask(q.instructions, q.schema, o.signal);
      asked.push({ question: q.schema.name, ...(order ? { order } : {}), values: a.values ?? {}, ms: Number.isFinite(a.ms) ? a.ms! : Math.round(now() - t), prewarmed: a.prewarmed ?? null });
      return a;
    } catch (e) { asked.push({ question: q.schema.name, ...(order ? { order } : {}), values: null, ms: Math.round(now() - t), failed: errCode(e) }); throw e; }
  };
  /** One kind's details (a kind with no question reads as its kind alone); a question that failed is its own reason. */
  const detail = async (kind: string, order?: 'first' | 'second'): Promise<ReadOutcome> => {
    if (kind === 'open') { const oq = openQuestion(choices, order); const a = await ask(oq, order).catch(e => { if (o.signal?.aborted) throw e; return null; }); return a ? openOutcome(a.values, choices) : no('question failed'); }
    const dq = detailQuestion(kind as CommandKindRead, choices, order);
    if (!dq) return readingOutcome(kind as CommandKindRead, {}, choices);
    const a = await ask(dq, order).catch(e => { if (o.signal?.aborted) throw e; return null; });
    return a ? readingOutcome(kind as CommandKindRead, a.values, choices) : no('question failed');
  };
  const orderOf = (same: boolean, i: number) => (same ? (i === 0 ? 'first' : 'second') : undefined);
  /** The tools session's calls, read (the tools and gated candidates). */
  const byTools = async (instructions: string, required: boolean, firstMs: number, extra: Partial<CommandRead>): Promise<CommandRead> => {
    if (!o.askTools) throw new Error('This candidate needs Apple\'s tool route (askTools).');
    const r = await o.askTools(instructions, commandTools(choices), o.signal, required ? { required: true } : undefined);
    const fm = firstMs >= 0 ? firstMs : Math.round(now() - t0), mode = r.toolMode ?? null, all = r.calls ?? [];
    const calls = all.filter(c => {
      const why = !Object.prototype.hasOwnProperty.call(TOOL_SAYS, c.name) ? 'not one of the tools' : c.name === 'shortcut' && !sc ? 'no shortcuts offered' : null;
      if (why) ignored.push({ name: c.name, why });
      return !why;
    });
    for (const c of calls.slice(2)) ignored.push({ name: c.name, why: 'a third call' });
    const trace = { asked, calls: all, ignored };
    if (!calls.length) return { ...none(fm, all.length ? 'no call to its tools' : 'no tool called', { trace: { ...trace, named: [], why: null } }), ...extra, ms: Math.round(now() - t0), toolMode: mode };
    const read = calls.slice(0, 2);
    return { ...(await settle(said, read.map(c => c.name), read.map(c => toolOutcome(c.name, c.arguments ?? {}, choices)), fm, t0, now, trace, choices)), ...extra, toolMode: mode };
  };
  const run = async (): Promise<CommandRead> => {
    switch (o.candidate) {
      case 'plain': case 'fewer': {
        const q = o.candidate === 'plain' ? firstQuestion(names) : fewerQuestion(names), kinds: readonly string[] = o.candidate === 'plain' ? COMMAND_READ_KINDS : FEWER_KINDS;
        const r = await ask(q), firstMs = Math.round(now() - t0), warm = { firstPrewarmed: r.prewarmed ?? null };
        const pick = (v: unknown) => (kinds.includes(v as string) && (v !== 'shortcut' || sc) ? v as string : 'none');
        const first = pick(r.values?.first), then = first === 'none' ? 'none' : pick(r.values?.then);
        if (first === 'none') return none(firstMs, r.values?.first === 'none' ? 'first none' : fieldWhy(valuesOf(r.values), 'first', kinds.filter(k => k !== 'none' && (k !== 'shortcut' || sc))), warm);
        const named = then !== 'none' ? [first, then] : [first], same = named.length === 2 && named[0] === named[1];
        return { ...(await settle(said, named, await Promise.all(named.map((k, i) => detail(k, orderOf(same, i)))), firstMs, t0, now, base(), choices)), ...warm };
      }
      case 'tools': return byTools(TOOLS_INSTRUCTIONS, false, -1, {});
      case 'gated': {
        // F7: the yes or no first; only on yes, the tools session that must call.
        const yes = actQuestion(names), a = await ask(yes), firstMs = Math.round(now() - t0), warm = { firstPrewarmed: a.prewarmed ?? null };
        if (a.values?.act !== true) return none(firstMs, a.values?.act === false ? 'act false' : fieldWhy(valuesOf(a.values), 'act'), warm);
        return byTools(GATED_TOOLS_INSTRUCTIONS, true, firstMs, warm);
      }
      case 'agreed': {
        // G3: both yes-or-no questions at the same moment, each on its own prewarmed session; it acts only when they agree.
        const [a, t] = await Promise.all([ask(actQuestion(names)), ask(talkQuestion(names))]), firstMs = Math.round(now() - t0);
        const warm = { firstPrewarmed: a.prewarmed === true && t.prewarmed === true ? true : a.prewarmed == null && t.prewarmed == null ? null : false };
        const act = a.values?.act === true, talk = t.values?.talk;
        const agreement: CommandRead['agreement'] = act && talk === false ? 'act' : !act && talk === true ? 'talk' : 'disagreed';
        if (agreement !== 'act') return none(firstMs, agreement === 'talk' ? 'act false' : `disagreed: act ${String(a.values?.act)}, talk ${String(talk)}`, { ...warm, agreement });
        return { ...(await byTools(GATED_TOOLS_INSTRUCTIONS, true, firstMs, warm)), agreement };
      }
    }
  };
  try { return await run(); }
  catch (e) { if (e && typeof e === 'object') (e as { readTrace?: ReadTrace }).readTrace = { ...base(), named: [], why: `failed: ${errCode(e)}` }; throw e; }
}
