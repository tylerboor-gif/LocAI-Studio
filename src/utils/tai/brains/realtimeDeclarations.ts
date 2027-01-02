// ── brains/realtimeDeclarations.ts (v6.9.1 session 1, Gate A1) — the tools a realtime voice declares ──
// Moved here as they were from turn/tools.ts, which now holds the one list every deep brain is offered (turn/spine.ts). A
// realtime voice (Gemini Live 1, Grok Realtime, GPT Live) keeps its own short list by the names its wire takes
// (scripts/tai-native/realtime-tools.mjs); a call from one runs through the same door as any other (turn/deepTools.ts), where
// its name is an operation's own. brains/realtimeTools.ts says which are declared, and by which of his switches.
import { PERSONA_RECORD } from '../personaRecord';
import { LOOK_UP_RULE, RECALL_PAST_TOOL_NAME, LOCAI_CODE_TOOL_NAME, DESKTOP_CONTEXT_TOOL_NAME, type TurnTool } from '../turn/tools';

const fn = (name: string, description: string, properties: Record<string, { type: 'string' | 'number'; description: string; enum?: readonly string[] }> = {}, optional: readonly string[] = []): TurnTool => Object.freeze({
  type: 'function' as const,
  function: Object.freeze({ name, description, parameters: Object.freeze({ type: 'object' as const, properties: Object.freeze(properties), required: Object.freeze(Object.keys(properties).filter(k => !optional.includes(k))) }) }),
});
const him = PERSONA_RECORD.boss.name;
export const REALTIME_LOOK_UP = fn('look_up', `${LOOK_UP_RULE} Answer general knowledge, explanations, and follow-ups from this conversation directly without calling look_up.`, { query: { type: 'string', description: `What to search for: a short search query, not ${him}'s sentence.` } });
export const REALTIME_READ_CALENDAR = fn('read_calendar', `Read ${him}'s calendar for those days.`, { from: { type: 'string', description: 'The first day, YYYY-MM-DD.' }, to: { type: 'string', description: 'The last day, YYYY-MM-DD.' } });
export const REALTIME_REMEMBER = fn('remember', `Keep something for later only when ${him} asks you to keep or remember it, about anyone or anything. Not for a request about what you are doing now, and never on your own. Call this instead of only saying you will remember.`, { fact: { type: 'string', description: 'What he asked you to keep, in one short sentence.' } });
/* v6.8.8.8 s10 (A4). Ty's run of 12-13: asked "What's on the page in front of me?" again with Terminal in front, the private
   cloud answered from its earlier reply and never called the read. One positive line, the same at every engine: the window
   changes between turns, so it is read afresh each time (WINDOW_FRESH_LINE). */
export const WINDOW_FRESH_LINE = 'The window in front changes between turns, so call this afresh each time he asks what is on screen.';
/* v6.8.8.8 s2 (P2): her Mac commands and timers as one tool, for a short list. Ty's measure of 12-09: the private cloud
   with the five and calculate read 12 of 12 with no unwanted look-up; with the full list as it was then (eleven tools, six of them Mac
   commands and timers) 10 of 12, with two. One tool with a `kind` keeps her Mac on the free path at one tool's cost. It
   runs through the same reader of a call (turn/deepTools.ts macCommandOf), the same dispatcher and the same marked lines
   as the six, so no command behaves differently by which list named it. */
/* v6.8.8.8 s4 (X3): each kind said plainly, with the details it needs, so a cancel is never read as a set and a question
   about time left is never a new timer. No sentence from the command samples or the replay is in the wording. */
export const ON_THIS_MAC_TOOL = fn('on_this_mac', `Do one thing on ${him}'s Mac that he asks for in this message. kind says which:
open_app: open an app by its name (never quit, hide or close one); a web page or a search is browser, not this.
media: play, pause, skip to the next or go back to the previous in Music, TV or Spotify; with what, play a song, album, artist or playlist he names in Music or Spotify.
set_timer: start a new timer of the length he says (amount and unit).
cancel_timer: stop a timer that is running (label only when he says which).
time_left: say how long is left on his timers.
browser: open a web address (action open, target the address) or search the web (action search, target only the words for what he wants found, never the engine's name or his word for searching), in the browser he names or his own; naming the browser does not make it open_app as well.
add_event: add an event to his calendar; LocAI drafts it from his words and he reviews it.
add_reminder: add a reminder; LocAI drafts it from his words and he reviews it.
read_window: read what is in the window in front of him, or the front window of an app he names (app), when he asks what is on his screen, in a window or in an app; LocAI gives you its text to answer him from. ${WINDOW_FRESH_LINE}
type_text: type text he asks for (text, exactly as he wants it) where the cursor is in the app he names (app) or the one in front; LocAI asks him first when he wants that. Never a password, a card number or a code.
press: press a button or a menu item by its name (control; a menu item as its path, like File › New) in the app he names (app) or the one in front.`, {
  kind: { type: 'string', description: 'Which one: open_app, media, set_timer, cancel_timer, time_left, browser, add_event, add_reminder, read_window, type_text or press.' },
  name: { type: 'string', description: 'open_app: the app\'s name, as it shows in Applications.' },
  app: { type: 'string', description: 'media: music, tv or spotify. read_window, type_text or press: the app he named, only when he named one.' },
  text: { type: 'string', description: 'type_text: exactly the text to type.' },
  control: { type: 'string', description: 'press: the button\'s or menu item\'s name as it shows; a menu item as its path.' },
  action: { type: 'string', description: 'media: play, pause, next or previous. browser: open or search.' },
  what: { type: 'string', description: 'media play only: what he named to play, as he said it.' },
  // v6.8.8.8 s5 (H7): what the named thing is, as control_media has it (a named play read its type as unsure before).
  what_is: { type: 'string', description: 'media, with what: artist, album, song, playlist or unsure.' },
  amount: { type: 'number', description: 'set_timer: how long, in the unit he said.' },
  unit: { type: 'string', description: 'set_timer: seconds, minutes or hours.' },
  target: { type: 'string', description: 'browser: the web address, or the words to search for.' },
  browser: { type: 'string', description: 'browser: the browser he named, only when he named one.' },
  engine: { type: 'string', description: 'browser search: the search engine he named, only when he named one.' },
  label: { type: 'string', description: 'set_timer or cancel_timer: what it is for, only when he said.' },
  // v6.8.8.9 s6 (E1)
  title: { type: 'string', description: 'add_event or add_reminder: what it is called, in his words.' },
  day: { type: 'string', description: 'add_event or add_reminder: the day he said.' },
  time: { type: 'string', description: 'add_event or add_reminder: the clock time he said, hour:minute with AM or PM; left out when he gives no hour.' },
}, ['name', 'app', 'text', 'control', 'action', 'what', 'what_is', 'amount', 'unit', 'target', 'browser', 'engine', 'label', 'title', 'day', 'time']);
/** v6.8.8.8 s9 (H1.3): on_this_mac for a brain that may not see his screen: read_window is not one of its kinds. */
export const ON_THIS_MAC_NO_SCREEN = fn('on_this_mac', ON_THIS_MAC_TOOL.function.description.replace(/\nread_window: [^\n]*/, '').replace(', read_window, type_text or press', ', type_text or press'),
  { ...(ON_THIS_MAC_TOOL.function.parameters.properties as Record<string, { type: 'string' | 'number'; description: string }>),
    kind: { type: 'string', description: 'Which one: open_app, media, set_timer, cancel_timer, time_left, browser, add_event, add_reminder, type_text or press.' },
    app: { type: 'string', description: 'media: music, tv or spotify. type_text or press: the app he named, only when he named one.' } },
  ['name', 'app', 'text', 'control', 'action', 'what', 'what_is', 'amount', 'unit', 'target', 'browser', 'engine', 'label', 'title', 'day', 'time']);
/* v6.8.8.10 s2 (Gate A): what "this" is on his Mac, read only (senses/desktopBridge.ts). Offered only while at least one of
   the three Desktop Bridge switches is on, and only with the kinds that are on (no prompt tokens while all are off). */
/* v6.8.8.10 s3 (0.1). Cause (Ty's 12-20 tai-mxwh9j88: four turns asking what file he had selected, what he copied, what page
   he had open, with desktop_context offered on each, and no call made): the description named only "this", never the plain
   questions he asks. Each kind now names the questions it answers, and the tools' rule says so while the tool is offered. */
const DESKTOP_ASKS: Readonly<Record<string, string>> = Object.freeze({ finder: 'which file or folder he has selected in Finder', browser_tab: 'which page or tab he has open in Chrome or Safari', clipboard: 'what he copied, or what is on his clipboard' });
const DESKTOP_KIND_WORDS: Readonly<Record<string, string>> = Object.freeze({ finder: 'finder: the files he has selected in Finder (names and places)', browser_tab: 'browser_tab: the address and title of the tab in front in his browser', clipboard: 'clipboard: the text he just copied' });
/** The tool with the kinds that are on, or null when none is. Pure. */
export function desktopContextTool(kinds: readonly string[]): TurnTool | null {
  const on = ['finder', 'browser_tab', 'clipboard'].filter(k => kinds.includes(k));
  if (!on.length) return null;
  return Object.freeze({ type: 'function' as const, function: Object.freeze({ name: DESKTOP_CONTEXT_TOOL_NAME,
    description: `Read what is open or copied on ${him}'s Mac right now: ${on.map(k => DESKTOP_ASKS[k]).join('; ')}. Call this whenever he asks about one of these or points at it ("this page", "these files", "what I just copied"); you cannot know it any other way. LocAI reads it now, once, and gives it to you as data. ${on.map(k => DESKTOP_KIND_WORDS[k]).join('; ')}.`,
    parameters: Object.freeze({ type: 'object' as const, required: Object.freeze(['kind']), properties: Object.freeze({ kind: { type: 'string', enum: on, description: 'Which to read.' } }) }) }) }) as unknown as TurnTool;
}
/* v6.8.8.11 s4 (Gate C): her own memory, looked up by her. What recall finds for a turn is what the turn's words lead to, and her
   Briefing Card says only that a topic or a conversation exists; this gets the rest when he asks about it. Run by
   turn/deepTools.ts (memory/recallPast.ts). Offered to the model on this Mac and the private cloud with their tools; to a paid
   brain or a realtime voice only while "her memory of you" is on in what the paid brain may see (house rule 1). */
export const RECALL_PAST_TOOL = fn(RECALL_PAST_TOOL_NAME, `Search ${him}'s saved memories and past conversation summaries when he asks about something from earlier, or when a topic/label in your Briefing Card needs full details. Pass a short search query and/or a topic label (without #). Never guess past conversations from memory when you can look them up.`,
  { query: { type: 'string', description: 'Keywords or the topic to search for, a few words.' }, label: { type: 'string', description: 'One topic label from your Briefing Card, without the #.' }, scope: { type: 'string', enum: Object.freeze(['all', 'conversations', 'facts']), description: 'conversations: what you two talked about. facts: what you know about him. all: both, when unsure.' } }, ['query', 'label', 'scope']);
/* v6.8.8.13 s5 (Gate A): LocAI's own source, read by her (senses/locaiCode.ts). Offered only while his "Read LocAI's source code" is on, and to a
   paid brain or a cloud voice only with "LocAI's own source code" on in what it may see. Up to four reads a turn (turn/deepTools.ts), so a search
   can be followed by the lines it found. Kept short: the private cloud takes 16,384 characters of tools in all. */
export const LOCAI_CODE_TOOL = fn(LOCAI_CODE_TOOL_NAME, `Read LocAI's own source code when ${him} asks how you or LocAI work inside, or where something is in the code. search or outline first, then read_range the exact lines. Never guess a path, a line number or what code says.`,
  { action: { type: 'string', enum: Object.freeze(['search', 'outline', 'read_range']), description: 'outline: the names in one file. read_range: up to 160 of its lines.' },
    query: { type: 'string', description: 'search: a symbol or a few keywords.' }, path: { type: 'string', description: 'The file, as src/utils/tai/host.ts.' },
    from: { type: 'number', description: 'First line.' }, to: { type: 'number', description: 'Last line.' } }, ['query', 'path', 'from', 'to']);
