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
// reader (the tools session); then LocAI's checks (A1 his words, A2 the search, session 6's facts). The losers of sessions
// 4 to 7 are gone with their tests (rule 19): plain, fewer, tools alone, gated alone, agreed, talkQuestion, strict.
// v6.8.8.8 s7B (Gate F): measured beside it on aa873011's lessons: a second opinion naming the act, the reader in Apple's
// required mode, and the read ended at the model's first batch (eight forms in all); and two checks that stay: a play whose
// name is only one of the play tool's own declared values is not a command (F1), nor is a play or media command in a
// sentence that names one of his browsers or an engine with no browser command beside it (F2).
// v6.8.8.8 s7B (Gate L, Ty 12-12): his run on 7332773a named `simple` by the rule (F6): 39 right commands in its clean kinds
// on both sets (timer, browser, calendar event, reminder), tied with `confirm` and faster (2.4 to 2.6 s to the command in
// hand). Ty ruled open_app and play live too. `simple` is live; the other seven forms are gone with their code and tests
// (rule 19): the second opinion (it said yes on every false start), the required reader, and the first-batch reading (it
// let n19 through). Session 8 (R5): one pill per kind on Abilities › Automations & Retention › Advanced (commandKindsNow,
// setCommandKind), starting from LIVE_COMMAND_KINDS; a kind on the deep brain goes there as before.
// LIVE_COMMAND_READ names the form in use; it acts only on the kinds his pills put on this Mac. What a command is lives in mac/macCommand.ts (its shape) and mac/commands.ts (its run).
// No word lists read his meaning; every schema sent to `decide` uses enum, boolean and string fields only
// (scripts/tai-native/apple-decide-kinds.mjs), and every tool declaration keeps Apple's tool limits
// (scripts/tai-native/apple-tool-limits.mjs).
import { PERSONA_RECORD } from '../personaRecord';
import { subscribeTaiPrefs, taiPrefGet, taiPrefSet } from '../prefsStore';
import { nameFold } from '../../../../scripts/tai-native/music-library.mjs';
import { timesOf, draftCalendarEvent } from '../senses/calendarDraft';
import { draftReminder, repeatsEvery, timerRepeats, COUNT_WORDS } from '../senses/reminderDraft';
import type { DraftFields } from '../senses/draftFields';   // v6.8.8.9 s6 (Gate E)
import { MEDIA_APPS, MEDIA_ACTIONS, TIMER_UNITS, PLAY_KINDS as PLAYABLE, PLAY_APPS, SEARCH_ENGINES, wholeBrowserCommands, amountOf, cleanAppName, playWhat, timerLength, timerLabel, engineName, engineKey, type BrowserAction, type MacCommand, type MediaApp, type MediaAction, type PlayApp, type PlayKind, type TimerUnit } from '../mac/macCommand';

/** The form: `simple` (Gate L): the lean yes or no; on yes, the reader free to call or not; then LocAI's checks. */
export const COMMAND_READ_CANDIDATES = Object.freeze(['simple'] as const);
export type CommandReadArrangement = typeof COMMAND_READ_CANDIDATES[number];
/** Gate L: the form in use, live (his switch can turn the read off). */
export const LIVE_COMMAND_READ: CommandReadArrangement | null = 'simple';
/* Gate L (Ty 12-12): the kinds the read acts on: those clean on both sets of his run under `simple` (timer, browser,
   calendar event, reminder) and the two he ruled live knowing each had one false start on the held set (open_app: h-n03;
   play: h-n19). Media (c07 paused on a resume) and shortcut (h-n12 ran one on a remark) stay on the deep brain. */
export const READ_KINDS = Object.freeze(['open_app', 'media', 'play', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder'] as const);
export type ReadKind = typeof READ_KINDS[number];
/** Gate L: the kinds the read acts on. */
/* v6.8.8.9 s6 (R8): media (pause, skip, go back, resume) goes live: the fixture's replay with it on adds no false start (0 and
   2, as with it off). Shortcuts stay on the deep brain: on the held set the reader ran one on a story (h-n12), a false start
   of that kind; it goes live when his Mac's read of the changed question (R1, R6) shows none. His pill decides either way. */
/* v6.9.1 s1 (Gate C): none. Cause (Ty's turns of 30 December to 2 January): this read stood in front of the deep brain on nearly
   every turn and took 2.4 to 5.4 s, mostly to hand the turn on. His whole-sentence reflexes ("Pause.", "Set a 5 minute timer") are
   done with no model at all (router/tier0Reflex.ts), and everything else is read once, by the brain that has her tools. The read
   itself stays, for a kind he puts on this Mac himself and for the probes that compare it. */
export const LIVE_COMMAND_KINDS: readonly ReadKind[] = Object.freeze([]);
/** v6.8.8.8 s9 (H1, H2): the command kinds the read can name; reading a window and typing are the deep brain's only. */
export type ReadCommandKind = Exclude<MacCommand['kind'], 'read_window' | 'type_text' | /** s10 (H1): pressing is the deep brain's only too */ 'press'>;
/** Each command's read kind (a kind the read cannot name has none). Pure data. */
export const READ_KIND_OF: Readonly<Record<ReadCommandKind, ReadKind>> & Readonly<Partial<Record<MacCommand['kind'], ReadKind>>> = Object.freeze({ open_app: 'open_app', media: 'media', play: 'play', set_timer: 'timer', cancel_timer: 'timer', time_left: 'timer', shortcut: 'shortcut', browser: 'browser', add_event: 'calendar_event', add_reminder: 'reminder' });
/* v6.8.8.8 s8 (Gate R5). Session 7B's one switch (Check-up › Skills, "Read your Mac commands on this Mac") is gone: his
   control is one pill per kind on Abilities › Automations & Retention › Advanced › Mac commands, "On this Mac" or "Deep brain", kept on this Mac and
   changed only by him. It starts from LIVE_COMMAND_KINDS (none since v6.9.1 s1). Sleep
   scores every kind on his own sentences and turns nothing on or off (scripts/tai-store/sleepRead.mjs). */
export const ALL_READ_KINDS: readonly ReadKind[] = Object.freeze(['open_app', 'media', 'play', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder']);
/* v6.9.1 s1 (Gate C): a new key, so each Mac starts from the new default once: what was kept under the old keys (the kinds read on
   this Mac before, his or the defaults of the day) is not carried over. What he lights from now on is kept and holds. */
const KINDS_KEY = 'locai.tai.commandReadKinds.v2';
const storedKinds = (): ReadKind[] => {
  try {
    const raw = taiPrefGet(KINDS_KEY);
    if (raw != null) { const v = JSON.parse(raw); if (Array.isArray(v)) return ALL_READ_KINDS.filter(k => v.includes(k)); }
  } catch { /* nothing kept: the live kinds */ }
  return [...LIVE_COMMAND_KINDS];
};
let kindsOn = storedKinds(), kindsRevision = 0;
const kindListeners = new Set<() => void>();
/** The kinds read on this Mac now (his pills). */
export const commandKindsNow = (): readonly ReadKind[] => kindsOn;
/** His pill for one kind: on this Mac (true) or the deep brain (false). Kept on this Mac. */
export function setCommandKind(kind: ReadKind, onThisMac: boolean): void {
  if (!ALL_READ_KINDS.includes(kind)) return;
  kindsOn = ALL_READ_KINDS.filter(k => (k === kind ? onThisMac : kindsOn.includes(k)));
  kindsRevision++;
  try { taiPrefSet(KINDS_KEY, JSON.stringify(kindsOn)); } catch { /* not kept: it holds for this run */ }
  for (const f of [...kindListeners]) { try { f(); } catch { /* a reader never breaks the pill */ } }
}
export const subscribeCommandKinds = (f: () => void) => { kindListeners.add(f); return () => { kindListeners.delete(f); }; };
export const commandKindsRevision = () => kindsRevision;
// v6.8.8.13 s3 (Gate A1): read again once the Mac's copy is there (this module is read before it is), and when a window changes it.
subscribeTaiPrefs((key, elsewhere) => { if (key === '*' || (elsewhere && key === KINDS_KEY)) { kindsOn = storedKinds(); kindsRevision++; for (const f of [...kindListeners]) { try { f(); } catch { /* a reader never breaks it */ } } } });
export function resetCommandKindsForTests(kinds: readonly ReadKind[] = LIVE_COMMAND_KINDS): void { kindsOn = [...kinds]; kindsRevision++; }
/* s9 (Y3): a play is read on this Mac only with his Music library read (Abilities › "Use my Music library's names"; macOS
   allowed it). Without it the play pill holds his choice, and the read leaves plays to the deep brain. */
let libraryReady: () => boolean = () => false;
/** Registered by mac/musicLibrary.ts's reader (the router), so this module stays free of LocAI Senses. */
export function setLibraryReady(f: () => boolean): void { libraryReady = f; }
/** The kinds the read acts on now: his pills, less a play when his Music library is not read. */
export const readKindsNow = (): readonly ReadKind[] => (libraryReady() ? kindsOn : kindsOn.filter(k => k !== 'play'));
/** Whether every command is of a kind the read may act on. Pure. */
export const withinKinds = (cmds: readonly MacCommand[], kinds: readonly ReadKind[]): boolean => cmds.length > 0 && cmds.every(c => { const k = READ_KIND_OF[c.kind]; return !!k && kinds.includes(k); });
/* v6.9.1 s1 (Gate C): the read stands in front of no brain that has her tools. A turn that does not go straight to one (none can answer: the
   private cloud limited, off or under Zero-egress, and the model on this Mac without her tools; or the desk or the Hub is in play) is
   read by the on-device decision, and Apple's light seat may answer it: there this read is the only way "Open Safari" is still done,
   so it is asked beside that decision, as before, for the kinds it was live for (router/router.ts). */
export const ALONE_COMMAND_KINDS: readonly ReadKind[] = Object.freeze(['timer', 'browser', 'calendar_event', 'reminder', 'open_app', 'play', 'media']);
export const readKindsAlone = (): readonly ReadKind[] => ALL_READ_KINDS.filter(k => (ALONE_COMMAND_KINDS.includes(k) || kindsOn.includes(k)) && (k !== 'play' || libraryReady()));
/** Whether the command read is asked this turn: the live form while any kind is on this Mac (R5), else null. */
export const commandReadNow = (): CommandReadArrangement | null => (kindsOn.length ? LIVE_COMMAND_READ : null);

const TIA = PERSONA_RECORD.spokenName, HIM = PERSONA_RECORD.boss.name;
/** The kinds a command can be read as (the samples' kinds). */
export type CommandKindRead = ReadKind;

/** F1: his approved shortcuts, by name, as the questions and the tools name them (at most 20, one line). Pure. */
const shortcutNames = (names: readonly string[]) => names.slice(0, 20).map(n => n.replace(/\s+/g, ' ').trim()).filter(Boolean).join('; ').slice(0, 600);

/* ── 1. the yes or no (session 6's `actQuestionLean`, measured on his Mac: yes on 46 of 51 commands, 6 false starts) ── */
const LEAN_RULE = 'A web page or a web search counts only when he names a browser or a search engine, or asks for it opened or shown; opening a browser to search or visit in it is one of them, not two. Asking her to look something up or find something out does not count: she answers that herself.';
/* v6.8.8.9 s6 (R1, R6). Cause (Ty's answers of 12-14: ten real commands answered no, c10 and h-c32 "previous track", c12 a
   resume, c24 a count-down; two stories answered yes, h-n12 and h-n19): the question listed less than the tools do (the media
   tool goes back and resumes; the timer tool starts a timer of a length), and it did not say that telling her of something
   done or seen is no ask. Its list is now the tools' own (TOOL_SAYS), and a story is a "no". One change, for that cause.
   Before: "to play, pause or skip, or play something he names; to set or cancel a timer or say how long is left on one;"
   and "false when he only asks about one of these or how it works, mentions one, or asks for anything else". */
const LEAN_NOT = 'he only asks about one of these or how it works, mentions one, tells her of something that was done or happened, asks her to keep or remember a fact, or asks for anything else';   // s8 (0.4): a fact to keep is not a reminder
const actField = (shortcuts: readonly string[]) => Object.freeze({ name: 'act', kind: 'boolean', description: `true when he asks her, now, to open an app, a web page or a web search; to play, resume, pause, skip ahead or go back, or play something he names; to start a timer of a length, cancel a timer or say how long is left on one;${shortcuts.length ? ` to run one of his shortcuts (${shortcutNames(shortcuts)});` : ''} or to add an event, or a reminder of something he is to be told of later. false when ${LEAN_NOT}.` });
/** The yes or no: is he asking her, now, to do one of her commands. `shortcuts`: his approved shortcuts' names. Pure. */
export const actQuestionLean = (shortcuts: readonly string[] = []) => Object.freeze({ instructions: `Read ${HIM}'s message to ${TIA}. Say only whether he is asking her, now, to do one of these, however he phrases it. ${LEAN_RULE}`,
  schema: Object.freeze({ name: 'TaiMacCommandAct', fields: Object.freeze([actField(shortcuts)]) }) });
/* v6.8.8.9 s8 (0.4). Cause (Ty's 12-18 conversation, r5: "Resume." after "Pause.", the yes or no said no act, Gemma called
   `wait` and said "Waiting."; Music stayed paused): the yes or no reads his message alone, so a bare "Resume." has nothing
   to resume. It may be asked with one line of what LocAI last did on this Mac in this conversation, taken from the turns'
   records (route.macCommand.steps[].line of a done step), never from his words, as context in the prompt (its instructions,
   and so its prewarmed session, are the same). It goes live only when his Mac's measure of both sets with and without the
   line (replay-commands-lib.mjs, `LineYes`) shows no sentence that must not act answered yes with it that was no without. */
/* v6.8.8.10 s1 (A2, Ty 12-19: "Pause.", "Resume.", "Skip." and "Stop." after a play went to the deep brain, slow, and Gemma's
   "Pause." ended silent): the line goes live for one kind of turn only. His 12-19 measure gave every sentence the line and
   it added false starts; live, the line is given only on a turn after a play or a media command that LocAI did
   (lastMediaDidOf: the last done step's command is of LAST_DID_KINDS), and a yes asked with it may act only as one of those
   kinds (readCommand: anything else read with it goes on to the deep brain). His 12-14 answers file holds no answer asked
   with the line, so its replay cannot show the line's effect; the Mac's `replay-commands-line` step measures it. */
export const LAST_DID_LIVE = true;
/** A2: the kinds of done command whose line the yes or no may be asked with, and the only kinds such a yes may act as. */
export const LAST_DID_KINDS: readonly string[] = Object.freeze(['play', 'media']);
/** The made-up line the measure asks every sentence with (a deed line of LocAI's own form). */
export const LAST_DID_SAMPLE = 'Paused Music.';
/** The yes or no's prompt with what LocAI last did (context only). Pure. */
export const lastDidPrompt = (said: string, lastDid: string) => `What LocAI last did on this Mac in this conversation (context only): ${lastDid}\n\nThe message: ${said}`;
/** The last done Mac command's line in this conversation, from the turns' records; null when none. Pure. */
export function lastDidOf(history: ReadonlyArray<{ role: string; id?: string; route?: unknown }> | undefined, currentTurnId?: string): string | null {
  for (const t of [...(history ?? [])].reverse()) {
    if (t.role !== 'assistant' || (currentTurnId && t.id === currentTurnId)) continue;
    const steps = ((t.route ?? {}) as { macCommand?: { steps?: Array<{ line?: unknown; outcome?: unknown }> } }).macCommand?.steps ?? [];
    const done = steps.filter(x => x?.outcome === 'done' && typeof x.line === 'string' && x.line.trim());
    if (done.length) return String(done[done.length - 1]!.line).replace(/\s+/g, ' ').trim().slice(0, 200);
  }
  return null;
}
/** A2: the line of the last done Mac command in this conversation when that command was a play or a media control
 *  (LAST_DID_KINDS); null when none, or when the last done command was of another kind. Pure. */
export function lastMediaDidOf(history: ReadonlyArray<{ role: string; id?: string; route?: unknown }> | undefined, currentTurnId?: string): string | null {
  for (const t of [...(history ?? [])].reverse()) {
    if (t.role !== 'assistant' || (currentTurnId && t.id === currentTurnId)) continue;
    const steps = ((t.route ?? {}) as { macCommand?: { steps?: Array<{ line?: unknown; outcome?: unknown; cmd?: { kind?: unknown } }> } }).macCommand?.steps ?? [];
    const done = steps.filter(x => x?.outcome === 'done' && typeof x.line === 'string' && x.line.trim());
    if (!done.length) continue;
    const last = done[done.length - 1]!;
    return LAST_DID_KINDS.includes(String(last.cmd?.kind ?? '')) ? String(last.line).replace(/\s+/g, ' ').trim().slice(0, 200) : null;
  }
  return null;
}
/** v6.9.1 s1 (Gate C): the player LocAI last did something with in this conversation, when that was the last thing it did; else null. Pure. */
export function lastMediaAppOf(history: ReadonlyArray<{ role: string; id?: string; route?: unknown }> | undefined, currentTurnId?: string): MediaApp | null {
  for (const t of [...(history ?? [])].reverse()) {
    if (t.role !== 'assistant' || (currentTurnId && t.id === currentTurnId)) continue;
    const done = (((t.route ?? {}) as { macCommand?: { steps?: Array<{ outcome?: unknown; cmd?: { kind?: unknown; app?: unknown } }> } }).macCommand?.steps ?? []).filter(x => x?.outcome === 'done');
    if (!done.length) continue;
    const cmd = done[done.length - 1]!.cmd;
    return LAST_DID_KINDS.includes(String(cmd?.kind ?? '')) ? oneOf(cmd?.app, MEDIA_APPS) ?? 'music' : null;
  }
  return null;
}
/** v6.8.8.9 s9 (0.4). Cause (Ty's 12-19 records: "Yes." read as opening Messages, "Yes, make that change on this turn." as
 *  opening Calendar, each right after her own question, refused only by the word check after 2.8 s and 5.3 s): a turn that
 *  answers her question was read for a Mac command. When her last reply in this conversation ended on a question mark and
 *  nothing has run since (it is the last reply in the conversation: anything LocAI ran would have a reply after it), the
 *  read is skipped and the turn goes to the brain that asked. This reads her reply's last mark, never his words. Pure.
 *  v6.9 s6: until now it never held in the app, whose history ended with her empty reply (sessionProtocol.ts `turnsBefore`). Now that it does, an offer of more ("Anything else?") is no
 *  question: "Play some jazz" after it is a command, and is read for one. */
const OFFERS_MORE = /(?:\b(?:anything|something|what) else\b[^.!?]*|\bwhat(?:(?:'|’)s| is) next[^.!?]*|\b(?:how|what) (?:else )?(?:can|may) i (?:help|do for you|do)\b[^.!?]*)\?$/i;
export function answersHerQuestion(history: ReadonlyArray<{ role: string; id?: string; heardText?: string; generatedText?: string; route?: unknown }> | undefined, currentTurnId?: string): boolean {
  for (const t of [...(history ?? [])].reverse()) {
    if (t.id && currentTurnId && t.id === currentTurnId) continue;
    if (t.role === 'user') continue;
    if (t.role !== 'assistant') return false;
    const said = String((t.heardText && t.heardText.trim()) ? t.heardText : t.generatedText ?? '').replace(/[\s"'’”»)\]]+$/u, '');
    return said.endsWith('?') && !OFFERS_MORE.test(said);
  }
  return false;
}
/* ── 2. (Gate L) the second opinion of 7B (F3) is gone: on his run it said yes on every false start and no on one right
   command a set, so it changed nothing it was there for. ── */

/* ── 3. the reader: Apple's on-device model with the commands as its own tools (six, or five without his shortcuts) ── */
export const OPEN_WHICH = Object.freeze(['app', 'page', 'search'] as const);
export const TIMER_ACTIONS = Object.freeze(['set', 'cancel', 'time_left'] as const);
/** What he named to play, as the play tool chooses it (the kinds are mac/macCommand.ts's; unsure when he does not say). */
export const PLAY_KINDS = PLAYABLE;
export const ADD_WHAT = Object.freeze(['event', 'reminder'] as const);
/** v6.8.8.9 s6 (R5): the read's media choices: Mac's own, with resume (run as play). */
export const READ_MEDIA_ACTIONS = Object.freeze(['play', 'resume', ...MEDIA_ACTIONS.filter(a => a !== 'play')] as const);
/** s10 (A1): what he asks her to do inside an app (the deep brain's hands do it). */
export const IN_APP_ACTS = Object.freeze(['type', 'read', 'press'] as const);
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
  /* v6.8.8.9 s8 (0.4). Cause (Ty's replay of 12-18 under Qwen, c1 "I need you to remember that my sister's name is
     Marigold." read as a reminder and made in his Reminders): the tool said what it adds, not what a reminder is for. A
     reminder is something he is told of at a later time; a fact he asks her to keep is hers to remember (the deep brain's
     `remember`), not a reminder. Said where the tool says what it does (R1), no word list. */
  add: 'Add an event to his calendar, or a reminder: something he is to be told of at a later time. A fact he asks her to keep or remember is not a reminder. LocAI drafts it from his words and he reviews it.',
  /* v6.8.8.8 s10 (A1). Ty's run of 12-13: "Type session 9 works in text edit." had no tool of its own, so the reader named
     open (TextEdit) and add (an event): TextEdit opened and an event was asked for. Acting inside an app has a place here;
     a read that names it does nothing on this Mac (settle below): the whole turn goes to the deep brain with its hands. */
  in_app: 'Do something inside an app he names or the one in front: type text in it, read what is in its window, or press a button or menu in it.',
});
/** What a reading may choose from (his approved shortcuts' names and the browsers on this Mac) and what LocAI checks a
 *  command against before it acts (G4: whether LocAI Senses finds an app by that name, and how many timers are running).
 *  A1: `shortcutWords`, each shortcut's content words by LocAI Senses' tagger, tagged once when his shortcuts are read (a
 *  shortcut not in it is held to the local rule). Left out: not checked. */
export interface ReadChoices { shortcuts?: readonly string[]; browsers?: readonly string[]; appFound?: (name: string) => Promise<boolean | null> | boolean | null; timersRunning?: () => number; shortcutWords?: Readonly<Record<string, readonly string[]>>;
  /** s9 (Y3): whether a name is in his Music library (LocAI Senses' media.library); null when it was not read. */ libraryHas?: (name: string) => Promise<boolean | null> | boolean | null;
  /** s9A (C1, C2): the play's name found in his library from his words (the runs of his sentence that hold or extend the
   *  reader's name; mac/musicLibrary.ts musicLibraryFind): `canonical` is the library's own spelling. Used before libraryHas. */
  libraryFind?: (what: string, said: string) => Promise<{ has: boolean | null; canonical?: string }> | { has: boolean | null; canonical?: string };
  /** s10 (A2): the day and time an event's or a reminder's draft is read against (left out: now). */ today?: () => Date }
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
      // R2 (c23, c25, h-c06: "for the bread" and no label came back): the label is what the timer is for, in his words.
      { name: 'label', kind: 'string', optional: true, description: 'What the timer is for, in his words, whenever he says (for the bread: bread). Leave it out when he does not say.' }];
    // D7: a control names nothing (it has no field for a name).
    case 'media': return [
      /* v6.8.8.9 s6 (R5). Cause (c07 "Resume the music." came back pause): resume was folded into play's description, and pause
         was the choice that reads as "the pause/resume button". Resume is a choice of its own; LocAI runs it as play. */
      { name: 'action', kind: 'enum', choices: [...READ_MEDIA_ACTIONS], description: 'play: start playing. resume: carry on after a pause. pause: stop for now. next: skip ahead. previous: go back.' },
      { name: 'app', kind: 'enum', choices: [...MEDIA_APPS], description: 'Which app: music for Apple Music or Music, tv, or spotify; music when he names none.' }];
    // A4 (c16): a named play's app is optional, and absent means Music (at d896dcc0 a play that named no app came back in
    // Spotify: a required choice had to be one of the two).
    case 'play': return [
      { name: 'what', kind: 'string', description: 'What he named to play, as he said it: a song, an album, an artist or a playlist, with the artist when he names one (Song by Artist).' },
      { name: 'what_is', kind: 'enum', choices: [...PLAY_KINDS], description: 'What it is: artist, album, song or playlist; unsure when he does not say.' },
      { name: 'app', kind: 'enum', optional: true, choices: [...PLAY_APPS], description: 'The app he names: music for Apple Music or Music, or spotify. Leave it out when he names none.' }];
    case 'shortcut': return [{ name: 'shortcut', kind: 'enum', choices: [...(choices.shortcuts ?? [])], description: 'Which of his shortcuts does what he asks.' }];
    /* v6.8.8.9 s6 (E1, E2): the title, day and time as fields (each checked against his words in the draft, draftFields.ts). */
    case 'add': return [{ name: 'what', kind: 'enum', choices: [...ADD_WHAT], description: 'event: an event on his calendar. reminder: something to be told of at a later time.' },
      { name: 'title', kind: 'string', optional: true, description: 'What it is called or should say, in his words.' },
      { name: 'day', kind: 'string', optional: true, description: 'The day he said: today, tomorrow, a weekday or a date. Leave it out when he says none.' },
      { name: 'time', kind: 'string', optional: true, description: 'The clock time he said, as hour:minute with AM or PM (at ten tomorrow morning: 10:00 AM). Leave it out when he gives no hour.' }];
    /* v6.8.8.9 s9 (0.3). Cause (Ty's 12-19 "Type milk and eggs in notes." with Music in front: Gemma's `type_text` came with no
       app and LocAI typed toward Music): the read's in_app carried no app, so nothing LocAI knew of his words reached the
       hands. The app he names is a field, checked against his words as open's app is (inAppNamed); empty when he names none. */
    case 'in_app': return [{ name: 'act', kind: 'enum', choices: [...IN_APP_ACTS], description: 'type: type text in it. read: read what is in its window. press: press a button or a menu item in it.' },
      { name: 'app', kind: 'string', optional: true, description: 'The app he names to do it in, as he said it. Leave it out when he names none.' }];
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
  /* s10 (A1): acting in an app is no read kind: nothing runs on this Mac for it, so it is never a false start */ in_app: [],
});
/** The instructions of the reader free to call or not (`simple`, `strict`; at d896dcc0 the `tools` candidate's). */
export const TOOLS_INSTRUCTIONS = `Read ${HIM}'s message to ${TIA}. When he asks her, now, to do one of the things your tools do, however he phrases it, call the tool for it; when he asks for two, call both, in his order. Call no tool when he only asks about one of these or how it works, mentions one, asks her to look something up, find something out or search for something without naming a browser or a search engine or asking for it to be opened or shown (she answers that herself), or asks for anything else. Fill in each argument from his words only. Then answer with one word: done.`;

/* ── 4. reading what came back ── */
/** What his message named, read from a tool's call. Pure data. */
export type CommandReading =
  | { kind: 'open_app'; name: string }
  | { kind: 'media'; app: MediaApp; action: MediaAction }
  | { kind: 'play'; app: PlayApp; what: string; whatIs: PlayKind }
  | { kind: 'timer'; action: typeof TIMER_ACTIONS[number]; amount: number | null; unit: TimerUnit; label: string | null }
  | { kind: 'shortcut'; name: string }
  | { kind: 'browser'; browser: string | null; action: BrowserAction; target: string; engine: string | null }
  | { kind: 'calendar_event'; fields?: DraftFields } | { kind: 'reminder'; fields?: DraftFields }
  | /** s10 (A1): acting inside an app (no command on this Mac); s9 (0.3): the app he named, checked against his words */ { kind: 'in_app'; act: typeof IN_APP_ACTS[number]; app?: string | null };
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
/* v6.8.8.8 s10Z (F5g). Ty's replay of 12-14 (h-p09): `open` search with engine "Spotify", then `play` in Spotify, and both
   ran; "Spotify" is no engine LocAI holds, so the search went to Google. An engine is one LocAI holds (SEARCH_ENGINES): a
   name it does not hold is no engine, and a search with no browser named is then "a search naming no browser or engine"
   (commandCheck), which is not run. */
/** F5g: the engine he named, when it is one LocAI holds (SEARCH_ENGINES), else null. Pure. */
export function heldEngine(v: unknown): string | null {
  const e = engineName(v);
  return e && SEARCH_ENGINES[engineKey(e)] ? e : null;
}
function browserOutcome(v: Record<string, unknown>, action: BrowserAction, choices: ReadChoices): ReadOutcome {
  const target = text(v.target, 300), b = typeof v.browser === 'string' && v.browser !== 'default' && (choices.browsers ?? []).includes(v.browser) ? v.browser : null;
  return target ? { reading: { kind: 'browser', browser: b, action, target, engine: heldEngine(v.engine) }, why: null } : no(`${fieldWhy(v, 'target')}${elsewhere(v, ['action', 'which', 'target'])}`);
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
    case 'media': { const a = oneOf(v.action, READ_MEDIA_ACTIONS), action = a === 'resume' ? 'play' : a; return action ? { reading: { kind: 'media', app: oneOf(v.app, MEDIA_APPS) ?? 'music', action }, why: null } : no(fieldWhy(v, 'action', READ_MEDIA_ACTIONS)); }
    case 'play': { const what = playWhat(v.what); return what ? { reading: { kind: 'play', app: oneOf(v.app, PLAY_APPS) ?? 'music', what, whatIs: oneOf(v.what_is, PLAY_KINDS) ?? 'unsure' }, why: null } : no(`${fieldWhy(v, 'what')}${elsewhere(v, ['what', 'what_is', 'app'])}`); }
    case 'timer': {
      const action = oneOf(v.action, TIMER_ACTIONS); if (!action) return no(fieldWhy(v, 'action', TIMER_ACTIONS));
      return { reading: { kind: 'timer', action, amount: action === 'set' ? amountOf(v.amount) : null, unit: oneOf<TimerUnit>(v.unit, TIMER_UNITS) ?? 'minutes', label: timerLabel(v.label) }, why: null };
    }
    case 'shortcut': { const s = typeof v.shortcut === 'string' && (choices.shortcuts ?? []).includes(v.shortcut) ? v.shortcut : null; return s ? { reading: { kind: 'shortcut', name: s }, why: null } : no(fieldWhy(v, 'shortcut', choices.shortcuts ?? [])); }
    case 'add': { const w = oneOf(v.what, ADD_WHAT), f = { title: text(v.title, 200) || null, day: text(v.day, 60) || null, time: text(v.time, 30) || null }, fields = f.title || f.day || f.time ? { fields: f } : {};
      return w === 'event' ? { reading: { kind: 'calendar_event', ...fields }, why: null } : w === 'reminder' ? { reading: { kind: 'reminder', ...fields }, why: null } : no(fieldWhy(v, 'what', ADD_WHAT)); }
    case 'in_app': return { reading: { kind: 'in_app', act: oneOf(v.act, IN_APP_ACTS) ?? 'type', app: cleanAppName(v.app) }, why: null };
    default: return no('not one of the tools');
  }
}
/** A tool's call read, or null. Pure. */
export const toolReading = (name: string, args: unknown, choices: ReadChoices = {}): CommandReading | null => toolOutcome(name, args, choices).reading;
/** A reading's command, or why LocAI has none for it. */
export type CommandOutcome = { command: MacCommand; why: null } | { command: null; why: string; /** v6.8.8.10 s1 (0.1): not a command he gave, so the deep brain is told nothing of it */ quiet?: true };
/** The command LocAI runs for a reading, or why it has none (the turn then goes on to the deep brain). `said`: his words
 *  (an event or a reminder is drafted from them). Pure. */
export function commandOutcome(r: CommandReading, said = '', today: Date = new Date()): CommandOutcome {
  const is = (command: MacCommand): CommandOutcome => ({ command, why: null }), not = (why: string): CommandOutcome => ({ command: null, why });
  switch (r.kind) {
    case 'open_app': return is({ kind: 'open_app', name: r.name });
    case 'media': return is({ kind: 'media', app: r.app, action: r.action });
    case 'play': return is({ kind: 'play', app: r.app, what: r.what, whatIs: r.whatIs });
    case 'timer': {
      if (r.action === 'cancel') return is({ kind: 'cancel_timer', label: r.label });
      if (r.action === 'time_left') return is({ kind: 'time_left' });
      /* v6.8.8.9 s6 (R2). Cause (h-c07, a timer with its length in words, came back with no amount): the reader left the field empty though
         his sentence states one number. LocAI's own number reader (numbersSaid, the one table COUNT_WORDS) gives it, only when
         his sentence states exactly one number other than "a" or "an"; anything else is not guessed. */
      const amount = r.amount ?? oneNumberSaid(said);
      const len = timerLength(amount, r.unit);   // C1: in his unit, 5 seconds to 24 hours
      // v6.9 s5 (B1): "every 30 minutes" read as one timer of 30 minutes would ring once and say nothing of the rest: his words go to
      // the reminder's draft, which says that it cannot repeat and offers the single one.
      if (timerRepeats(said, len?.ms ?? null)) return is({ kind: 'add_reminder', said: said.trim().slice(0, 500) });
      return len ? is({ kind: 'set_timer', ...len, label: r.label }) : not(amount == null ? 'timer amount not read' : 'timer length out of range');
    }
    case 'shortcut': return is({ kind: 'shortcut', name: r.name });
    case 'browser': return is({ kind: 'browser', browser: r.browser, action: r.action, target: r.target, engine: r.engine });
    // C5: the exact drafts read the day, the time and the title from his words, as today.
    /* v6.8.8.8 s10 (A2). Ty's run of 12-13: "Type session 9 works in text edit." was read as an event too, and its card asked
       for a title and a day. An event or a reminder is a command here only when LocAI's own draft of his words is whole
       (senses/calendarDraft.ts draftCalendarEvent: a title, a day and a start time; senses/reminderDraft.ts draftReminder:
       a title, and a time that is clear and not past). Otherwise the turn goes on to the deep brain. */
    /* v6.8.8.8 s10Z (F5a, session 10's question 1 at the planner's default): an event or a reminder whose draft read any one
       of a title, a day or a time stays on this Mac; her line says what she read and what she needs, as before session 10
       (calendarIntent.ts, reminderCreate.ts). It goes on to the deep brain only when the draft read none of the three. */
    /* v6.8.8.10 s1 (0.1). Cause (Ty's replays of 12-20: g1 "I want to bake bread this weekend. What flour should I buy?" was
       made an event on both; "Type milk and eggs in notes." became a reminder titled with his whole sentence on Gemma): F5a
       kept any draft that read one part, and a title alone is any sentence. An event or a reminder stays on this Mac when his
       sentence names the kind by the add tool's own words (addNamed), or its draft read a day, a time or a length from now;
       a question (his sentence's last mark) that names neither kind needs a whole draft with its day or time. Otherwise the
       turn goes on to the deep brain, which has add_event and add_reminder and answers a question. */
    case 'calendar_event': case 'reminder': {
      if (!said.trim()) return not('nothing said to draft from');
      const fields = r.fields && !(r.kind === 'reminder' && repeatsEvery(said)) ? { fields: r.fields } : {}, noun = r.kind === 'calendar_event' ? 'event' : 'reminder';
      const d = draftOf(r.kind, said, today, r.fields), cmd: MacCommand = r.kind === 'calendar_event' ? { kind: 'add_event', said: said.trim().slice(0, 500), ...fields } : { kind: 'add_reminder', said: said.trim().slice(0, 500), ...fields };
      const quiet = (why: string): CommandOutcome => ({ command: null, why, quiet: true }), named = addNamed(r.kind, said);
      // A draft that read nothing is never a command; it is told to the deep brain only when he named the kind (0.1).
      if (!d.whole && d.read === 0) return named ? not(`the ${noun}'s draft read no title, day or time`) : quiet(`the ${noun}'s draft read no title, day or time, and he names no ${noun}`);
      if (named) return is(cmd);
      /* v6.8.8.11 s3 (Gate 0.4). Cause (g1's family: "I want to bake bread on Saturday at 10 AM. What flour should I buy?"): the
         gate judged his whole message with the reader's fields, so a day and a time from the sentence beside his question, and
         a title the reader made of it, passed as a whole draft; and a question he asked first ("What flour should I buy? I'm
         baking on Saturday.") was not seen as one. When he asks a question and names neither kind, the asking is the add only
         when the question's own words draft it whole ("Could you book lunch with Sam on Friday at noon?"). */
      const asks = questionsOf(said);
      if (asks.length) return asks.some(q => { const own = draftOf(r.kind as 'calendar_event' | 'reminder', q, today); return own.whole && own.when; }) ? is(cmd) : quiet(`a question that names no ${noun}, and its own words draft none`);
      return d.when ? is(cmd) : quiet(`the ${noun}'s draft read no day or time, and he names no ${noun}`);
    }
    case 'in_app': return not('acting inside an app is the deep brain\'s');
  }
}
/** s10Z (F5a, F5i): what LocAI's own draft of his words makes of an event or a reminder: whole, or how many of a title, a day
 *  and a time it read (readOf); v6.8.8.10 s1 (0.1): `when`, whether it read a day, a time or a length from now (a whole
 *  event always has both; a whole reminder may be a title alone). Pure. */
export function draftOf(kind: 'calendar_event' | 'reminder', said: string, today: Date = new Date(), fields?: DraftFields | null): { whole: boolean; read: number; when: boolean } {
  if (kind === 'calendar_event') { const d = draftCalendarEvent(said, today, fields); return d.kind === 'draft' ? { whole: true, read: 3, when: true } : { whole: false, read: d.read.length, when: d.when ?? true }; }
  const d = draftReminder(said, today, fields);
  return d.kind === 'draft' ? { whole: true, read: 3, when: d.due != null } : { whole: false, read: d.read.length, when: d.when ?? true };
}
/** v6.8.8.10 s1 (0.1): the add tool's own words for each kind (its `what` choice, and the word its description and the
 *  kind's own command use: "an event on his calendar", "a reminder", "remind"). Not a reading of his meaning: whether his
 *  sentence names the kind he would be adding, as F5h asks whether it names the timer tool or one of its units. */
export const ADD_OWN_WORDS: Readonly<Record<'calendar_event' | 'reminder', readonly string[]>> = Object.freeze({ calendar_event: Object.freeze(['event', 'calendar']), reminder: Object.freeze(['reminder', 'remind']) });
/** 0.1: whether his sentence names the kind by the add tool's own words (singular or plural, as every word here). Pure. */
export const addNamed = (kind: 'calendar_event' | 'reminder', said: string): boolean => { const w = wordsOf(said); return ADD_OWN_WORDS[kind].some(k => hasWord(w, k)); };
/** 0.1: whether his sentence ends on a question mark (its last mark, closing quotes and brackets aside), as
 *  answersHerQuestion reads hers. Pure. */
export const endsAsQuestion = (said: string): boolean => String(said ?? '').replace(/[\s"'’”»)\]]+$/u, '').endsWith('?');
/** v6.8.8.11 s3 (0.4): the questions in his message: its sentences that end on a question mark. "3 p.m." ends no sentence. Pure. */
export const questionsOf = (said: string): string[] => String(said ?? '').split(/(?<=[.!?]["'’”»)\]]*)(?<!\b[ap]\.m\.)\s+/iu).map(x => x.trim()).filter(endsAsQuestion);
/* v6.8.8.8 s10Z (F5i). Ty's replay of 12-14 (h-c54, a reminder with a day and a clock time; held sentences are named by id only, v6.8.8.9 s1): the reader called
   `add` event; the event's draft lacks a title, and the reminder's draft of the same words is whole. An `add` call's kind
   is decided by LocAI's own drafts, in this order: the named kind's draft is whole: that kind; else, when it is the answer's
   only `add` call and the other kind's draft is whole: the other kind (the trace says so); else F5a: the named kind stands
   when its draft read any one of a title, a day or a time; else the turn goes on. An answer with both an event and a
   reminder (p09) keeps both as named. */
/** F5i: the kind an `add` reading is taken as, and how (`named`, `other`: the other kind's draft was whole). Pure. */
export function addKindOf(kind: 'calendar_event' | 'reminder', said: string, today: Date | undefined, onlyAdd: boolean): { kind: 'calendar_event' | 'reminder'; by: 'named' | 'other' } {
  // v6.9 s5 (B1): a reminder he wants again and again is no event, however whole an event's draft of one time in it is.
  if (addNamed('reminder', said) && repeatsEvery(said)) return { kind: 'reminder', by: kind === 'reminder' || !onlyAdd ? 'named' : 'other' };
  if (!said.trim() || draftOf(kind, said, today).whole || !onlyAdd) return { kind, by: 'named' };
  const other = kind === 'calendar_event' ? 'reminder' : 'calendar_event';
  return draftOf(other, said, today).whole ? { kind: other, by: 'other' } : { kind, by: 'named' };
}
/** The command LocAI runs for a reading, or null when it has none for it. Pure. */
export const commandOfReading = (r: CommandReading, said = '', today?: Date): MacCommand | null => commandOutcome(r, said, today).command;

/* ── 5. LocAI's checks before it acts, in the one place the read's commands are made (`settle`) ──
   s6 (G4): an app is one LocAI Senses finds on this Mac; "time left" and "cancel" need a timer that is running; a shortcut is
   one of his (the tool chooses only among them). s7 (A2): a page needs an address; a search needs words and names a browser
   or an engine (at d896dcc0 this was the only guard against a look-up question opening a browser). s7 (A1): his words hold
   what she acts on: everything the reader says he said is in what he said. Each check states a fact LocAI can know; none
   reads his meaning. What fails is not a command: the turn goes on, with what was tried, to the deep brain. A1 applies to
   the on-device read only: a deep brain's calls rightly resolve "it" and a name from the conversation before. */
/** What a command's check knows: whether each app named was found on this Mac, and how many timers are running. */
export interface CommandFacts { apps?: ReadonlyMap<string, boolean | null>; timersRunning?: number; /** s9 (Y3): each Music play's name: in his library, not, or not read (null) */ library?: ReadonlyMap<string, boolean | null>;
  /** s9A (C2): a Music play's name as his library spells it (found from his words), by the reader's name */ canonical?: ReadonlyMap<string, string> }
/** A web address as he would say one: a scheme, or a host with a dot (example.com, www.example.org/path). Pure. */
export const webAddressLike = (s: string) => /^[a-z][a-z0-9+.-]*:\/\//i.test(s.trim()) || /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]|$)/i.test(s.trim());
/** Why LocAI will not run this command as read (G4, A2), or null when it passes or the fact is not known. Pure. */
export function commandCheck(cmd: MacCommand, facts: CommandFacts): string | null {
  if (cmd.kind === 'open_app' && facts.apps?.has(cmd.name)) { const f = facts.apps.get(cmd.name); return f === true ? null : f === false ? `no app named ${cmd.name} on this Mac` : `could not check for an app named ${cmd.name}`; }
  if ((cmd.kind === 'cancel_timer' || cmd.kind === 'time_left') && facts.timersRunning === 0) return 'no timer is running';
  /* s9 (Y3): a play in Music is of something he has. "Short trip" were his words and not in his library: Music's search
     opened on a question. Asked of his whole library by LocAI Senses; not read (his pill off, macOS refused): no command. */
  if (cmd.kind === 'play' && cmd.app === 'music' && facts.library?.has(cmd.what)) { const f = facts.library.get(cmd.what); return f === true ? null : f === false ? `"${cmd.what}" is not in his Music library` : 'his Music library was not read'; }
  if (cmd.kind === 'browser' && cmd.action === 'open' && !webAddressLike(cmd.target)) return 'a page with no address';
  if (cmd.kind === 'browser' && cmd.action === 'search' && !cmd.target.trim()) return 'a search with no words';
  if (cmd.kind === 'browser' && cmd.action === 'search' && !cmd.browser && !cmd.engine) return 'a search naming no browser or engine';
  return null;
}
/** A1: the words of a text, as they are compared (lower case, accents and a closing 's dropped, letters and digits). Pure. */
export const wordsOf = (s: string): string[] => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’]s\b/g, '').split(/[^a-z0-9]+/).filter(Boolean);
/** C1: whether a name, by the one rule (nameFold), is a run of his sentence's words ("text edit" holds "TextEdit"). Pure. */
export function foldedRunOf(said: string, name: string): boolean {
  const key = nameFold(name), folds = said.split(/[^\p{L}\p{N}'\u2019&]+/u).map(nameFold).filter(Boolean);
  if (!key) return false;
  for (let a = 0; a < folds.length; a++) { let f = ''; for (let b = a; b < folds.length && f.length < key.length; b++) { f += folds[b]; if (f === key) return true; } }
  return false;
}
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
    // s9A (C1): or the name, by the one rule, is a run of his words ("TextEdit" for "text edit").
    case 'open_app': { const w = all(cmd.name); return w && !(facts.apps?.get(cmd.name) === true && any(cmd.name)) && !foldedRunOf(said, cmd.name) ? not(w) : null; }
    case 'play': { const w = all(cmd.what) ?? (cmd.app !== 'music' ? all(cmd.app) : null); return w ? not(w) : null; }
    case 'media': { const w = cmd.app !== 'music' ? all(cmd.app) : null; return w ? not(w) : null; }
    /* v6.8.8.8 s9 (Y2, Ty 12-12): a timer's unit is his word. "Remind me … tomorrow at 8 PM" was read as a timer of 8 hours
       and set: "hours" was not a word he said. A timer set on this Mac needs its unit in his sentence (singular or plural,
       as every word here); otherwise the turn goes on to the deep brain. Known cost: "2 hours" read as 120 minutes goes on too. */
    case 'set_timer': { const w = all(cmd.label); return w ? not(w) : hasWord(words, cmd.unit) ? null : `the timer's unit "${cmd.unit}" is not a word he said`; }
    case 'cancel_timer': { const w = all(cmd.label); return w ? not(w) : null; }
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
/** v6.8.8.9 s9 (0.3): the app an in_app reading names, kept only when it passes the check open_app's name passes (groundCheck:
 *  his words, a run of them, or one word of an app LocAI Senses finds); null when he named none or it is not his. */
export async function inAppNamed(app: string | null | undefined, said: string, choices: ReadChoices = {}): Promise<string | null> {
  if (!app) return null;
  const found = choices.appFound ? await Promise.resolve().then(() => choices.appFound!(app)).catch(() => null) : null;
  return groundCheck({ kind: 'open_app', name: app }, said, { apps: new Map([[app, found]]) }, choices) === null ? app : null;
}
/** v6.8.8.9 s9 (0.3): the app of a read's in_app, for the deep seat beside `actExpected`; null when none was named. Pure. */
export const inAppOf = (readings: readonly CommandReading[] | null | undefined): string | null => {
  for (const r of readings ?? []) if (r.kind === 'in_app' && r.app) return r.app;
  return null;
};
/* v6.8.8.8 s10Z (F5b, Ty 12-12: "we continue to tune it"). Session 9's unit check refuses "a two hour timer" read as 120
   minutes, the cost its own comment names; the held set showed one right command refused by it (h-c03). The rule added,
   with its guard: when the reader's unit is not a word he said, exactly one of the timer tool's units is (TIMER_UNITS,
   singular or plural as sameWord), the length is a whole number of that unit, and that number is in his sentence (as
   digits, or as a count word from senses/reminderDraft.ts COUNT_WORDS, one table for both), the timer is set in his unit.
   Anything else is refused as today: 300 seconds against "a three minute timer" (5 is not in his sentence), and "…
   tomorrow at 8 PM" (no unit of the tool's is his word). */
const UNIT_SECONDS: Readonly<Record<TimerUnit, number>> = Object.freeze({ seconds: 1, minutes: 60, hours: 3600 });
/** F5b: the numbers his sentence says: digits, count words, and a tens word with a unit word ("twenty five"). Pure. */
export function numbersSaid(words: readonly string[]): Set<number> {
  const out = new Set<number>();
  words.forEach((w, i) => {
    if (/^\d{1,4}$/.test(w)) out.add(Number(w));
    const n = COUNT_WORDS[w];
    if (n != null) { out.add(n); const u = COUNT_WORDS[words[i + 1] ?? '']; if (n >= 20 && n % 10 === 0 && u != null && u < 10) out.add(n + u); }
  });
  return out;
}
/** R2: the one number his sentence states (digits or a count word; "a" and "an" left out), else null. Pure. */
export function oneNumberSaid(said: string): number | null {
  const n = [...numbersSaid(wordsOf(said).filter(w => w !== 'a' && w !== 'an'))];
  return n.length === 1 ? n[0]! : null;
}
/** F5b: the timer set in his unit when the reader's unit is not his word and the guard holds, else null. Pure. */
export function timerInHisUnit(cmd: MacCommand, said: string): Extract<MacCommand, { kind: 'set_timer' }> | null {
  if (cmd.kind !== 'set_timer') return null;
  const words = wordsOf(said);
  if (hasWord(words, cmd.unit)) return null;
  const his = TIMER_UNITS.filter(u => hasWord(words, u));
  if (his.length !== 1) return null;
  const unit = his[0]!, amount = cmd.ms / 1000 / UNIT_SECONDS[unit];
  if (!Number.isInteger(amount) || amount <= 0 || !numbersSaid(words).has(amount)) return null;
  const len = timerLength(amount, unit);
  return len && len.ms === cmd.ms ? { kind: 'set_timer', ...len, label: cmd.label } : null;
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
export type CommandAsk = (instructions: string, schema: { name: string; fields: readonly unknown[] }, signal?: AbortSignal, /** s8 (0.4): a prompt of its own (the yes or no with what LocAI last did) */ prompt?: string) => Promise<{ values: Record<string, unknown>; ms?: number; prewarmed?: boolean }>;
/** One tool call as the tool route gave it back. `arguments`: as an object; D1: `raw`, the arguments exactly as Apple's tool
 *  call returned them; `atMs`, when it arrived after the reply began; `afterAnswer`, whether an earlier call of the same
 *  reply had already been answered when it arrived. */
export interface CommandToolCall { name: string; arguments: Record<string, unknown>; raw?: unknown; atMs?: number; afterAnswer?: boolean }
/** One session of Apple's on-device model with these tools, asked about his message: the calls it made, in the order the
 *  model wrote them when LocAI Senses could say (O1: `order` 'model'), else as they arrived (null). */
export type CommandAskTools = (instructions: string, tools: readonly CommandToolDecl[], signal?: AbortSignal) => Promise<CommandToolsAnswer>;
export interface CommandToolsAnswer { calls: CommandToolCall[]; ms?: number; /** D1: the session's words after its calls */ reply?: string | null; /** O1 */ order?: 'model' | null;
  /** v6.8.8.9 s1 Gate E (E2): the read reached COMMAND_READ_BOUND_MS; the calls are those received by then */ bound?: true }
/** v6.8.8.9 s1 Gate E (E1): the whole tools read, open and respond together, is bounded. Source: Ty's answers file of 12-14
 *  (scripts/probe/fixtures/command-read-28c70b47.jsonl, 222 reads): the longest read took 5,042 ms and the last call
 *  arrived by 3,352 ms. Before, it waited up to 15,000 ms to open and 20,000 ms to answer; on 12-14 one plain question sat
 *  in the read for 21,496 ms and her first sound came at 27.7 s. */
export const COMMAND_READ_BOUND_MS = 6000;
/** E2: the code a read that reached the bound with no call is refused with (it gives no command; the turn goes on). */
export const READ_BOUND_CODE = 'read-bound';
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
/* v6.8.8.8 s6 (G6): the tools session, in one place for the app's live read and the probe. Each call is answered "Noted."
   (nothing runs here: the read's commands run through LocAI's dispatcher afterwards), and the session is closed. (7B's
   first-batch reading, which ended the read at the model's first batch, is gone with its forms: Gate L.) */
/** The asker of a tools session about one message (`prompt`: the message as the read's questions get it). */
export function askToolsBy(prompt: string, invoke: ToolRouteInvoke, o: { now?: () => number; maxTokens?: number; id?: () => string } = {}): CommandAskTools {
  const now = o.now ?? (() => Date.now());
  return async (instructions, tools) => {
    const sessionId = o.id?.() ?? `cmd-tools-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, t0 = now();
    // E1: what is left of the read's bound (never less than 1 ms).
    const left = () => Math.max(1, Math.round(COMMAND_READ_BOUND_MS - (now() - t0)));
    await invoke('open', { sessionId, instructions, tools: tools.map(t => ({ ...t, fields: t.fields.map(f => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) })), toolDeadlineMs: 3000 }, { deadlineMs: Math.min(15000, left()) });
    const calls: CommandToolCall[] = [], answers: Promise<unknown>[] = [];
    let answered = 0, reply: string | null = null, order: unknown = null, bound = false;
    try {
      const respondMs = left(), began = now();   // E1: what is left of the bound, taken once, before the reply's clock starts
      const responding = invoke('respond', { sessionId, prompt, stream: true, temperature: 0, maxTokens: o.maxTokens ?? TOOLS_MAX_TOKENS }, { deadlineMs: Math.min(20000, respondMs), onChunk: (raw) => {
        const c = raw as { type?: unknown; name?: unknown; callId?: unknown; arguments?: unknown } | null;
        if (c?.type !== 'toolCall') return;
        let a: unknown = c.arguments; if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = {}; } }
        calls.push({ name: String(c.name ?? ''), arguments: a && typeof a === 'object' && !Array.isArray(a) ? a as Record<string, unknown> : {}, raw: c.arguments ?? null, atMs: Math.round(now() - began), afterAnswer: answered > 0 });
        answers.push(invoke('toolResult', { sessionId, callId: String(c.callId ?? ''), result: 'Noted.' }, { deadlineMs: 5000 }).catch(() => null).finally(() => { answered++; }));
      } });
      responding.catch(() => null);   // E1: once the bound has passed, its late end is not waited for
      // E1, E2: the answer, or the bound, whichever comes first. At the bound, the calls already received are used, as on an error.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const limit = new Promise<'bound'>(resolve => { timer = setTimeout(() => resolve('bound'), respondMs); });
      const r = await Promise.race([responding.then(x => x, e => { if (!calls.length) throw e; return null; }), limit]).finally(() => clearTimeout(timer));
      if (r === 'bound') {
        bound = true;
        if (!calls.length) throw Object.assign(new Error('The read on this Mac reached its limit with no call.'), { code: READ_BOUND_CODE });
      } else {
        await Promise.allSettled(answers);
        if (typeof r?.text === 'string') reply = r.text.slice(0, 200);
        order = r?.toolCallOrder ?? null;
      }
    } finally {
      const closing = invoke('close', { sessionId }, { deadlineMs: 5000 }).catch(() => null);
      if (!bound) await closing;   // E1: past the bound, the session is closed without waiting for it
    }
    const ordered = calls.length > 1 ? inModelOrder(calls, order) : null;
    return { calls: ordered ?? calls, ms: Math.round(now() - t0), reply, order: ordered ? 'model' : null, ...(bound ? { bound: true as const } : {}) };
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
  /** v6.8.8.9 s1 Gate E (E2): the read reached its bound (COMMAND_READ_BOUND_MS) */ bound?: true;
  /** Calls not read, with why (a tool it was not given, a shortcut with none offered, a third call). */ ignored: Array<{ name: string; why: string }>;
  named: ReadNamed[];
  /** Why there is no command (null when there is). */ why: string | null;
  /** T3: the opening of one of his browsers taken into the browser command (its name as named), or absent. */ joined?: string;
  /** O1: how two commands were put in his order: the model's own record ('model'), where his words come ('words'), or
   *  could not be told ('unknown': neither ran). Absent for one command. */ order?: 'model' | 'words' | 'unknown';
  /** s9A (C5): the reader was asked once more without the timer tool (a timer's unit he never said, and a clock time in his
   *  sentence): why, and what the first reading named. */ retried?: { why: string; first: string[] };
  /** s10Z (F5i): an `add` call taken as the other kind, because the other kind's draft was whole. */ addKind?: Array<{ named: string; as: string }>;
  /** s10Z (F5e): a page with no address and no browser named, taken as opening the app of that name. */ pageIsApp?: string[];
  /** s10Z (F5b): a timer set in his unit: the length as read and as set. */ timerUnit?: { read: string; set: string };
  /** s10Z (F5f): two commands that were the same command, made one. */ sameCommand?: boolean;
}
export interface CommandRead {
  /** What he named, in his order (a call whose details could not be read is left out). */ readings: CommandReading[];
  /** The commands LocAI runs, in his order: all of them, or none when one he named has no command, or (O1) when two came
   *  back and his order could not be told (the turn goes on). */ commands: MacCommand[];
  /** The tools it called, in its own words (none when it called none). */ first: string; then: string;
  /** The yes or no's own time, and the whole read's (O3: his sentence to the command in hand). */ firstMs: number; ms: number;
  /** F8: whether the yes or no ran on a prewarmed session (null: not said). */ firstPrewarmed?: boolean | null;
  /** R4: what was named and not done (a check that failed, a length it could not read; O1: two whose order could not be
   *  told), for the deep brain the turn goes on to; null when nothing was named or everything was done. */ tried: string | null;
  /** D1: what was asked and what came back. */ trace: ReadTrace;
}
export interface ReadOptions { candidate: CommandReadArrangement; ask: CommandAsk; askTools?: CommandAskTools; choices?: ReadChoices; signal?: AbortSignal; now?: () => number;
  /** s8 (0.4): what LocAI last did on this Mac in this conversation (lastDidOf); asked with only while LAST_DID_LIVE */ lastDid?: string | null }

const kindWords = (k: string) => ({ in_app: 'acting inside an app', open_app: 'opening an app', media: 'something in Music, TV or Spotify', play: 'something he named to play', timer: 'a timer', shortcut: 'one of his shortcuts', browser: 'a page or a search in his browser', calendar_event: 'an event to add', reminder: 'a reminder to add', open: 'opening an app, a page or a search', add: 'an event or a reminder to add' } as Record<string, string>)[k] ?? 'a Mac command';
const errCode = (e: unknown) => String((e as { code?: unknown } | null)?.code ?? (e as Error | null)?.message ?? 'failed').slice(0, 80);
/** R4: what the reader named that LocAI could not make a command of, in plain words for the deep brain, or null. Pure. */
export function triedLine(named: readonly string[], readings: readonly (CommandReading | null)[], said: string, today?: Date): string | null {
  const missing = named.filter((_, i) => { const r = readings[i]; return !r || !commandOfReading(r, said, today); });
  if (!missing.length) return null;
  return `On this Mac, LocAI read ${HIM}'s message as ${missing.map(k => kindWords(k)).join(' and ')}, but could not do it: what he named could not be read (a name, a length or an address). Nothing was done for it. Do what he asked with your tools if you can; otherwise say what you need.`;
}
/** G4, A1: what the read named and why LocAI did not do it, for the deep brain the turn goes on to. Pure. */
export const checkedLine = (named: string, why: string) => `On this Mac, LocAI read ${HIM}'s message as ${kindWords(named)}, but did not do it: ${why}. Nothing was done for it. Do what he asked with your tools if you can; otherwise answer him.`;
/** O1: two commands whose order could not be told: neither was done on this Mac (the planner, 12-12: doing the first that
 *  arrived saves no deep call and can still be the wrong order). Pure. */
export const orderLine = (a: string, b: string) => `On this Mac, LocAI read ${HIM}'s message as ${kindWords(a)} and ${kindWords(b)}, but could not tell his order, so it did neither. Nothing was done for either. Do both in his order with your tools if he asked for them; otherwise answer him.`;
/** The tool name a command came from, for the lines above. */
const TOOL_NAME_OF: Readonly<Record<string, string>> = Object.freeze({ open_app: 'open_app', browser: 'browser', media: 'media', play: 'play', set_timer: 'timer', cancel_timer: 'timer', time_left: 'timer', shortcut: 'shortcut', add_event: 'calendar_event', add_reminder: 'reminder' });
/* s10: a kind the read never names (reading, typing, pressing: the deep brain's hands) is named as itself. */
const toolNameOf = (cmd: MacCommand): string => TOOL_NAME_OF[cmd.kind] ?? cmd.kind;

/** The result once the calls are read (shared by every form): his order, the checks, the commands. */
async function settle(said: string, calls: readonly CommandToolCall[], order: 'model' | null, firstMs: number, t0: number, now: () => number, trace: Omit<ReadTrace, 'named' | 'why'>, choices: ReadChoices): Promise<CommandRead> {
  const named = calls.map(c => c.name), outcomes = calls.map(c => toolOutcome(c.name, c.arguments ?? {}, choices));
  const today = choices.today?.();
  // s10Z (F5i): an `add` call's kind, by LocAI's own drafts (the answer's only `add` call may be the other kind).
  const adds = outcomes.filter(x => x.reading?.kind === 'calendar_event' || x.reading?.kind === 'reminder').length, addKind: Array<{ named: string; as: string }> = [];
  outcomes.forEach((x, i) => {
    const r = x.reading;
    if (r?.kind !== 'calendar_event' && r?.kind !== 'reminder') return;
    const k = addKindOf(r.kind, said, today, adds === 1);
    if (k.by === 'other') { outcomes[i] = { reading: { kind: k.kind }, why: null }; addKind.push({ named: r.kind, as: k.kind }); }
  });
  const readings = outcomes.map(x => x.reading), got = readings.filter((x): x is CommandReading => !!x);
  const cmds = outcomes.map(x => (x.reading ? commandOutcome(x.reading, said, today) : null));
  // R2: a timer's amount read from his own number is the reading's too (the trace and the record say what ran).
  cmds.forEach((c, i) => { const r = outcomes[i]!.reading; if (r?.kind === 'timer' && r.amount == null && c?.command?.kind === 'set_timer') r.amount = c.command.amount; });
  const traced: ReadNamed[] = named.map((n, i) => ({ named: n, reading: outcomes[i]!.reading, why: outcomes[i]!.why, command: cmds[i]?.command ?? null, commandWhy: cmds[i]?.why ?? null }));
  const ms = () => Math.round(now() - t0);
  const tuned: Partial<ReadTrace> = addKind.length ? { addKind } : {};
  const result = (commands: MacCommand[], rs: CommandReading[], why: string | null, tried: string | null, extra: Partial<ReadTrace> = {}): CommandRead =>
    ({ readings: rs, commands, first: named[0] ?? 'none', then: named[1] ?? 'none', firstMs, ms: ms(), tried, trace: { ...trace, ...tuned, ...extra, named: traced, why } });
  // All of what he named, or none: a call not read, or one LocAI has no command for, leaves the turn to go on.
  const all = got.length === named.length && cmds.every(c => !!c?.command) ? cmds.map(c => c!.command!) : [];
  if (!all.length) {
    // s10 (A2): an event or a reminder whose draft is not whole says what it lacks, for the deep brain the turn goes on to.
    const draft = got.length === named.length ? cmds.findIndex((c, i) => !c?.command && (readings[i]!.kind === 'calendar_event' || readings[i]!.kind === 'reminder')) : -1;
    // v6.8.8.10 s1 (0.1): a draft that was no command he gave (a question, or no day or time in a sentence naming no event or
    // reminder) goes on with nothing said of it, so the deep brain is not steered to add what he did not ask for.
    if (draft >= 0) { const c = cmds[draft] as Extract<CommandOutcome, { command: null }>; return result([], got, `draft: ${c.why}`, c.quiet ? null : checkedLine(readings[draft]!.kind, c.why)); }
    return result([], got, got.length < named.length ? 'a call was not read' : 'no command for a reading', triedLine(named, readings, said, today));
  }
  /* s6 (T3): the browser command made whole (mac/macCommand.ts wholeBrowserCommands): an engine named at the start of a
     search's words is its engine; opening one of his browsers with a page or a search in it is one browser command. */
  const whole = wholeBrowserCommands(all, choices.browsers ?? []), keep = (_: unknown, i: number) => i !== whole.joined;
  const kept = got.filter(keep);
  const finalReadings: CommandReading[] = whole.cmds.map((c, i) => (c.kind === 'browser' ? { kind: 'browser', browser: c.browser, action: c.action, target: c.target, engine: c.engine } : kept[i]!));
  const joined = whole.joined != null ? { joined: named[whole.joined]! } : {};
  /* v6.8.8.8 s10Z (F5e). Ty's replay of 12-14 (c01, p01, h-c22; and p06, h-c26, h-p05 since 7B): an app's name
     alone, or with "bring up" (held sentences are named by id only, v6.8.8.9 s1): the reader called `open` with which page and an app's name as the target, no browser named, and LocAI refused
     it as "a page with no address". A browser `open` with no browser named, whose target is not a web address and is the
     name of an app LocAI Senses finds on this Mac (choices.appFound), is `open_app` of that name; the trace says so. A
     target that is no app stays refused as today. */
  const pageApps: string[] = [];
  if (choices.appFound) for (let i = 0; i < whole.cmds.length; i++) {
    const c = whole.cmds[i]!;
    if (c.kind !== 'browser' || c.action !== 'open' || c.browser || webAddressLike(c.target)) continue;
    const name = cleanAppName(c.target);
    if (!name || (await Promise.resolve(choices.appFound(name)).catch(() => null)) !== true) continue;
    whole.cmds[i] = { kind: 'open_app', name }; finalReadings[i] = { kind: 'open_app', name }; pageApps.push(name);
  }
  if (pageApps.length) Object.assign(tuned, { pageIsApp: pageApps });
  // s10Z (F5b): a timer set in his unit when the reader's unit is not his word and the guard holds; the trace says so.
  for (let i = 0; i < whole.cmds.length; i++) {
    const t = timerInHisUnit(whole.cmds[i]!, said);
    if (!t) continue;
    const was = whole.cmds[i] as Extract<MacCommand, { kind: 'set_timer' }>;
    whole.cmds[i] = t; const r = finalReadings[i];
    if (r?.kind === 'timer') finalReadings[i] = { ...r, amount: t.amount, unit: t.unit };
    Object.assign(tuned, { timerUnit: { read: `${was.amount} ${was.unit}`, set: `${t.amount} ${t.unit}` } });
  }
  /* v6.8.8.9 s6 (R4). Causes (Ty's answers of 12-14): c16 "Play my Sunday Slow playlist." came back in Spotify, a word he did not
     say, and the whole command was refused; h-c28, a play pressed in Spotify, came back as opening Spotify and a play of "music" (the
     tool's own word), refused whole; h-c44 an event and a shortcut he never named, refused whole. (1) An app he did not name
     on a play or a control is left empty: LocAI's default (Music) applies. (2) Opening an app and then playing in that same
     app is one command, the play (a play starts its app). (3) A second call that names nothing he said is dropped, and the
     first stands; the trace says which. No list of his words: his words are the check (notHisWord), as A1. */
  const ownWords = wordsOf(said), r4: string[] = [];
  whole.cmds = whole.cmds.map((c, i) => {
    if ((c.kind === 'play' || c.kind === 'media') && c.app !== 'music' && notHisWord(c.app, ownWords)) { r4.push(`app ${c.app} left out`); const r = finalReadings[i]; if (r && (r.kind === 'play' || r.kind === 'media')) finalReadings[i] = { ...r, app: 'music' } as CommandReading; return { ...c, app: 'music' } as MacCommand; }
    return c;
  });
  if (whole.cmds.length === 2 && whole.cmds[0]!.kind === 'open_app') {
    const open = whole.cmds[0] as Extract<MacCommand, { kind: 'open_app' }>, then = whole.cmds[1]!;
    const sameApp = (then.kind === 'play' || then.kind === 'media') && nameFold(open.name) === nameFold(then.app);
    if (sameApp && then.kind === 'play' && playNameCheck(then, choices)) { whole.cmds = [{ kind: 'media', app: then.app, action: 'play' }]; finalReadings.splice(0, 2, { kind: 'media', app: then.app, action: 'play' }); r4.push('open and a play naming only the tool\'s values: a play press'); }
    else if (sameApp) { whole.cmds = [then]; finalReadings.splice(0, 1); r4.push('open of the app the play uses: one command'); }
  }
  if (whole.cmds.length === 2) {
    const second = whole.cmds[1]!, own = groundCheck(second, said, {}, choices) ?? playNameCheck(second, choices);
    // Only after an event or a reminder: their content is LocAI's own draft of his words, so an invented second call does not
    // taint it (n19: a search before an invented shortcut is the reader's, and is refused whole as before).
    const drafted = whole.cmds[0]!.kind === 'add_event' || whole.cmds[0]!.kind === 'add_reminder';
    if (own && drafted) { whole.cmds = [whole.cmds[0]!]; finalReadings.splice(1); r4.push(`second call dropped: ${own}`); }
  }
  if (r4.length) Object.assign(tuned, { r4 });
  // G4, A2, A1, F1 and F2: LocAI checks what was named before it acts; what fails is not a command.
  const facts = await commandFacts(whole.cmds, choices, said);
  const failed = whole.cmds.map(c => commandCheck(c, facts) ?? groundCheck(c, said, facts, choices) ?? playNameCheck(c, choices) ?? browserPlayCheck(c, whole.cmds, said, choices)), bad = failed.findIndex(Boolean);
  if (bad >= 0) return result([], finalReadings, `check: ${failed[bad]}`, checkedLine(toolNameOf(whole.cmds[bad]!), failed[bad]!), joined);
  // s9A (C2): every check passed on the reader's name (his words); the play is of the library's own spelling of what he said.
  if (facts.canonical?.size) {
    whole.cmds = whole.cmds.map(c => (c.kind === 'play' && facts.canonical!.has(c.what) ? { ...c, what: facts.canonical!.get(c.what)! } : c));
    finalReadings.forEach((r, i) => { if (r.kind === 'play' && facts.canonical!.has(r.what)) finalReadings[i] = { ...r, what: facts.canonical!.get(r.what)! }; });
  }
  /* s10Z (F5f). Ty's replay of 12-14 (c59, h-c59): two `play` calls, one for each half of the name ("moss" and "lantern"); the
     library gave both its own spelling, and the same play ran twice. Two commands that are the same command are one. */
  if (whole.cmds.length === 2 && canon(whole.cmds[0]) === canon(whole.cmds[1])) {
    whole.cmds = [whole.cmds[0]!]; finalReadings.splice(1); Object.assign(tuned, { sameCommand: true });
  }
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
async function commandFacts(cmds: readonly MacCommand[], choices: ReadChoices, said = ''): Promise<CommandFacts> {
  const apps = new Map<string, boolean | null>();
  const found = (name: string) => { try { return Promise.resolve(choices.appFound!(name)).catch(() => null); } catch { return Promise.resolve(null); } };
  if (choices.appFound) for (const c of cmds) if (c.kind === 'open_app' && !apps.has(c.name)) apps.set(c.name, await found(c.name));
  const timers = cmds.some(c => c.kind === 'cancel_timer' || c.kind === 'time_left') && choices.timersRunning ? choices.timersRunning() : undefined;
  const library = new Map<string, boolean | null>();
  const has = (name: string) => { try { return Promise.resolve(choices.libraryHas!(name)).catch(() => null); } catch { return Promise.resolve(null); } };
  const canonical = new Map<string, string>();
  const find = (what: string) => { try { return Promise.resolve(choices.libraryFind!(what, said)).catch(() => ({ has: null })); } catch { return Promise.resolve({ has: null }); } };
  for (const c of cmds) {
    if (c.kind !== 'play' || c.app !== 'music' || library.has(c.what)) continue;
    // s9A (C2): from his words first (one question), the library's own spelling kept; else the reader's name alone (Y3).
    if (choices.libraryFind) { const f = await find(c.what); library.set(c.what, typeof f?.has === 'boolean' ? f.has : null); if (f?.has === true && f.canonical) canonical.set(c.what, f.canonical); }
    else if (choices.libraryHas) library.set(c.what, await has(c.what));
  }
  return { apps, ...(timers !== undefined ? { timersRunning: timers } : {}), ...(library.size ? { library } : {}), ...(canonical.size ? { canonical } : {}) };
}

/** Read his message with the form: the commands, in his order, or none. Throws what the yes or no (or the reader) throws,
 *  with what was asked so far on the error (`readTrace`). */
export async function readCommand(said: string, o: ReadOptions): Promise<CommandRead> {
  const now = o.now ?? (() => Date.now()), t0 = now(), choices = o.choices ?? {}, names = choices.shortcuts ?? [], sc = names.length > 0;
  const asked: ReadAsked[] = [], ignored: ReadTrace['ignored'] = [];
  const base = (): Omit<ReadTrace, 'named' | 'why'> => ({ asked, calls: null, ignored });
  const none = (firstMs: number, why: string, extra: Partial<CommandRead> = {}): CommandRead => ({ readings: [], commands: [], first: 'none', then: 'none', firstMs, ms: Math.round(now() - t0), tried: null, ...extra, trace: { ...base(), ...(extra.trace ?? {}), named: [], why } });
  /** One question, kept in the trace with what came back (D1). */
  const ask = async (q: { instructions: string; schema: { name: string; fields: readonly unknown[] } }, prompt?: string) => {
    const t = now();
    try {
      const a = await (prompt ? o.ask(q.instructions, q.schema, o.signal, prompt) : o.ask(q.instructions, q.schema, o.signal));
      asked.push({ question: q.schema.name, values: a.values ?? {}, ms: Number.isFinite(a.ms) ? a.ms! : Math.round(now() - t), prewarmed: a.prewarmed ?? null });
      return a;
    } catch (e) { asked.push({ question: q.schema.name, values: null, ms: Math.round(now() - t), failed: errCode(e) }); throw e; }
  };
  const run = async (): Promise<CommandRead> => {
    // The lean yes or no first, on its prewarmed session.
    const withLine = LAST_DID_LIVE && !!o.lastDid;
    const a = await ask(actQuestionLean(names), withLine ? lastDidPrompt(said, o.lastDid!) : undefined), firstMs = Math.round(now() - t0), warm = { firstPrewarmed: a.prewarmed ?? null };
    if (a.values?.act !== true) return none(firstMs, a.values?.act === false ? 'act false' : fieldWhy(valuesOf(a.values), 'act'), warm);
    if (!o.askTools) throw new Error('This form needs Apple\'s tool route (askTools).');
    // On yes, the reader, free to call or not; then LocAI's checks (settle).
    const readWith = async (tools: CommandToolDecl[], extra: Partial<ReadTrace> = {}): Promise<CommandRead> => {
      // E2: a read that reached its bound with no call gives no command, and says so; the turn goes on as when the read fails.
      const r = await o.askTools!(TOOLS_INSTRUCTIONS, tools, o.signal).catch((e: unknown) => {
        if ((e as { code?: unknown })?.code === READ_BOUND_CODE) return { calls: [] as CommandToolCall[], bound: true } as CommandToolsAnswer;
        throw e;
      }), all = r.calls ?? [], offered = new Set(tools.map(t => t.name));
      if (r.bound) extra = { ...extra, bound: true };
      const calls = all.filter(c => {
        // s9A (C5's retry withholds the timer tool, so a call to a tool not offered is ignored); a shortcut call with none
        // offered keeps its own reason, checked first (commandTools leaves the shortcut tool out when there are none).
        const why = !Object.prototype.hasOwnProperty.call(TOOL_SAYS, c.name) ? 'not one of the tools' : c.name === 'shortcut' && !sc ? 'no shortcuts offered' : !offered.has(c.name) ? 'not one of the tools' : null;
        if (why) ignored.push({ name: c.name, why });
        return !why;
      });
      /* s10Z (F5f). Ty's replay of 12-14 (c44, c46, h-c47): the same `add` event call two to four times, the later ones after
         its answer; two identical commands could not be put in his order, so these never ran. Calls of one answer with the
         same tool and the same arguments are one call, before the two-call limit. */
      const seen = new Set<string>();
      const once = calls.filter(c => { const k = `${c.name}|${canon(c.arguments ?? {})}`; if (seen.has(k)) { ignored.push({ name: c.name, why: 'the same call again' }); return false; } seen.add(k); return true; });
      /* s10Z (F5h). Ty's replay of 12-14 (c50, h-c55): `timer` set with no amount, then `add` reminder; the empty timer has no
         command, so neither ran. A `timer` set call with no amount is left out when another call of the same answer was read
         and his sentence holds neither the timer tool's name nor one of its units (TIMER_UNITS, singular or plural). Alone,
         or in a sentence that names a timer or a unit, it is as today. */
      const words = wordsOf(said), timerSaid = hasWord(words, 'timer') || TIMER_UNITS.some(u => hasWord(words, u));
      const emptyTimer = (c: CommandToolCall) => c.name === 'timer' && c.arguments?.action === 'set' && amountOf(c.arguments?.amount) == null;
      const otherRead = (c: CommandToolCall) => once.some(o => o !== c && !emptyTimer(o) && !!toolOutcome(o.name, o.arguments ?? {}, choices).reading);
      const kept = timerSaid ? once : once.filter(c => { if (emptyTimer(c) && otherRead(c)) { ignored.push({ name: c.name, why: 'a timer with no length, beside another call, in a sentence naming no timer or unit' }); return false; } return true; });
      for (const c of kept.slice(2)) ignored.push({ name: c.name, why: 'a third call' });
      const trace = { asked, calls: all, ignored, ...extra };
      if (!kept.length) return none(firstMs, all.length ? 'no call to its tools' : 'no tool called', { ...warm, trace: { ...trace, named: [], why: null } });
      /* s10 (A1): a read that names acting inside an app, with anything else or alone, does nothing on this Mac: the whole
         turn goes to the deep brain with its hands, in his order, with nothing said of what was read (it is not a fault). */
      if (kept.some(c => c.name === 'in_app')) {
        const named = await Promise.all(kept.map(async c => { const reading = toolOutcome(c.name, c.arguments ?? {}, choices).reading;
          return { named: c.name, reading: (reading?.kind === 'in_app' ? { ...reading, app: await inAppNamed(reading.app, said, choices) } : reading) as CommandReading | null, why: null, command: null, commandWhy: c.name === 'in_app' ? 'acting inside an app is the deep brain\'s' : 'left with acting inside an app' }; }));
        return { readings: named.map(n => n.reading).filter((x): x is CommandReading => !!x), commands: [], first: kept[0]!.name, then: kept[1]?.name ?? 'none', firstMs, ms: Math.round(now() - t0), tried: null, ...warm, trace: { ...trace, named, why: 'in an app: the deep brain acts in his apps' } };
      }
      return { ...(await settle(said, kept.slice(0, 2), r.order ?? null, firstMs, t0, now, trace, choices)), ...warm };
    };
    const tools = commandTools(choices), read = await readWith(tools);
    /* v6.8.8.8 s9A (C5). "Remind me to take the trash out tonight at 8 PM." was read as a timer; Y2's check refused it (its
       unit was not his word) and the turn went to the private cloud, though reminders are read on this Mac. When the unit
       check refuses a timer and LocAI's own time reader (senses/calendarDraft.ts timesOf) finds a clock time in his sentence,
       the reader is asked once more without the timer tool. Once only; what it names then is checked as every reading is. */
    /* v6.8.8.8 s10 (A3). Ty's run of 12-13: "Remind me to pack tomorrow at 8 p.m." was read as a timer with no length ("no
       command for a reading"), and C5's retry asked only after the unit check. The retry now follows any first read that
       called the timer and gave no timer command (the unit check, a length not read or out of range, or the call itself not
       read), whenever his sentence holds a clock time. One retry at most. */
    const timerFailed = read.trace.named.some(n => n.named === 'timer' && !n.command) || !!read.trace.why?.startsWith("check: the timer's unit");
    if (!read.commands.length && timerFailed && timesOf(said.toLowerCase()) && tools.some(t => t.name === 'timer')) {
      return readWith(tools.filter(t => t.name !== 'timer'), { retried: { why: 'timer-with-clock-time', first: read.trace.named.map(n => n.named) } });
    }
    return read;
  };
  /* A2: a yes asked with what LocAI last did acts only as a play or a media control (LAST_DID_KINDS); a command of another
     kind read on such a turn is not run on this Mac, and the turn goes on to the deep brain with nothing said of it. */
  const held = (r: CommandRead): CommandRead => {
    if (!(LAST_DID_LIVE && o.lastDid) || !r.commands.length || r.commands.every(c => LAST_DID_KINDS.includes(c.kind))) return r;
    return { ...r, commands: [], tried: null, trace: { ...r.trace, why: `with the last-did line: ${r.commands.map(c => c.kind).join(', ')} is not a play or a media control` } };
  };
  try { return held(await run()); }
  catch (e) { if (e && typeof e === 'object') (e as { readTrace?: ReadTrace }).readTrace = { ...base(), named: [], why: `failed: ${errCode(e)}` }; throw e; }
}
