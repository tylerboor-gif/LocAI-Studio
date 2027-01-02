// ── turn/tools.ts (v6.8.8.7 session 1, Gate T, T1) — the candidate reader's tools: measured here, wired nowhere ──
// v6.8.8.7's plan (design item 1): one capable answerer reads each turn, and what it calls is the reading of the turn.
// This file is that answerer's short list of tools and its one paragraph, in the OpenAI function format `fm serve` takes.
// Session 1 only measures it: the probe stage replay-1 (scripts/probe/probes/replay-readers-lib.mjs) asks the private
// cloud with these tools about the conversation replay's sentences and scores the tool it called against each sentence's
// `act`, beside today's reading (the typed decision and the turn facts, mapped by `todaysAct` below).
// v6.8.8.7 session 2 (Gate T2): the deep seat gives these tools to the deep brain when LIVE_DEEP_TOOLS is on (on for the paid model since s5 L1;
// off for the private cloud; router/intents.ts), and turn/deepTools.ts runs what it calls.
import { PERSONA_RECORD } from '../personaRecord';
import { actForMeOf, keepAsked, requestOf, type ActArrangement } from '../router/intents';

/** What a right reading of a turn does (scripts/probe/replay-script.json `act`). */
export type TurnAct = 'answer' | 'look_up' | 'calendar' | 'remember' | 'errand' | 'wait' | /** v6.8.8.7 s4 (H, C): a Mac command */ 'command';
export const TURN_ACTS: readonly TurnAct[] = Object.freeze(['answer', 'look_up', 'calendar', 'remember', 'errand', 'wait']);

const fn = (name: string, description: string, properties: Record<string, { type: 'string' | 'number'; description: string; enum?: readonly string[] }> = {}, optional: readonly string[] = []) => Object.freeze({
  type: 'function' as const,
  function: Object.freeze({ name, description, parameters: Object.freeze({ type: 'object' as const, properties: Object.freeze(properties), required: Object.freeze(Object.keys(properties).filter(k => !optional.includes(k))) }) }),
});
const him = PERSONA_RECORD.boss.name;
/** D1: when the web is looked up, in one positive rule (the look-up tool's own description, at every engine). */
/* v6.8.8.9 s7 (Q1). Cause (the seat's four misses, the same at 0.3 and 0: "When do the Pittsburgh Steelers play next?", "Has
   Apple released a new MacBook this month?" and its follow-up "What about the iPad?" answered from memory or offered): what
   she was handed said "current or changeable facts" and nothing of what she cannot know, so a fact she had been trained on
   (a schedule, a product line) read as hers to answer. The rule now says it by its reason: anything that may have changed
   since she was trained; the turn's note carries today's date (now.ts nowLine), so "this month" and "next" have a date. */
export const LOOK_UP_RULE = 'Search the web for anything that may have changed since you were trained: what is current or coming up (news, releases, prices, scores, schedules, weather), and a specific page he names. Your own knowledge stops when you were trained; today\'s date is in LocAI\'s note. Answer general knowledge, explanations, and follow-ups from this conversation directly without calling look_up.';
/** The five tools. No tool at all is the sixth choice: answer him directly. */
/* v6.9 session 6 (A1): one errand tool. Cause (Ty, 12-31, on the private cloud, at its 26 tools): while an errand waited for his answer two tools were offered, `start_errand` and
   `answer_errand`, and "Leaving January 12th and returning January 14th. Please proceed with booking" called the first, for good. Which of the two a message is was never
   the brain's to know: LocAI has what waits (errands/errand.ts errandTurn). So she calls one tool for all of it, the turn's note says what waits when something does
   (v6.9 s7, errandWaitsNote), and LocAI decides. Its name stays, so the replays and what she did before read as they did; `answer_errand` is only read from old records now. */
const ERRAND_WHAT = 'He asks for something new, answers what LocAI asked him about one, or changes or drops one: LocAI knows which errand it is, does it and says how it stands. Never say yourself that one is started, booked or done.';
/** v6.8.8.10 s4 (B4): the errand tool as the paid brain is offered it while his Browser computer use switch is on: the same
 *  tool, which then also covers finding something out on a site (browser/computerUse.ts works it in LocAI Browser). */
export const START_ERRAND_WEB = fn('start_errand', `Start, answer or change an errand: something ${him} asks you to do for him that takes steps on a site: book, order or reserve, or find something out on a site he names (prices, hours, availability), which you work in LocAI Browser. You never sign in, pay or press a final button: those stop for him. ${ERRAND_WHAT}`, { request: { type: 'string', description: 'What he asked or answered, in one sentence, with the site if he named it.' } });
export const TURN_TOOLS = Object.freeze([
  /* v6.8.8.7 s5 (F5): the web is for what may have changed. v6.8.8.8 s9A (D1, Ty 12-13: "she's searching answers that she
     used to know off the cuff"): six of seven plain questions went to a look-up under the negative ending; one short positive
     rule, said once (LOOK_UP_RULE). */
  fn('look_up', LOOK_UP_RULE, { query: { type: 'string', description: `What to search for: a short search query, not ${him}'s sentence.` } }),
  fn('read_calendar', `Read ${him}'s calendar for those days.`, { from: { type: 'string', description: 'The first day, YYYY-MM-DD.' }, to: { type: 'string', description: 'The last day, YYYY-MM-DD.' } }),
  // v6.8.8.7 s5 (F3): anything he asks her to keep or remember, about anyone or anything, not only about himself.
  /* v6.8.8.8 s3 (A4). Cause (the private cloud's replay of 12-10, e2): a request to stop doing something, with no ask to
     keep anything, was kept. The tool is for what he asks her to keep for later, and only that. */
  fn('remember', `Keep something for later only when ${him} asks you to keep or remember it, about anyone or anything. Not for a request about what you are doing now, and never on your own. Call this instead of only saying you will remember.`, { fact: { type: 'string', description: 'What he asked you to keep, in one short sentence.' } }),
  fn('start_errand', `Start, answer or change an errand: something ${him} asks you to do for him that takes steps on a site (book, order, reserve). ${ERRAND_WHAT}`, { request: { type: 'string', description: 'What he asked or answered, in one sentence.' } }),
  // v6.8.8.7 s5 (F3): "hold on" calls it; it is not answered in words.
  /* v6.8.8.9 s7 (Q1). Cause ("Actually, just the first thing." answered by calling wait): its description named only what it
     is for; a correction of what he asked is not a pause. */
  fn('wait', `${him} asks you to hold on, wait or give him a moment before he goes on. Call this instead of answering in words. Not for a correction or a change to what he asked: answer that in words.`),
]);
/* v6.8.8.7 s4 (Gate H): her hands on the Mac, as tools for the deep brain (the same commands the on-device command read
   reads; both run through mac/commands.ts and the dispatcher, whose "Asks first" / "On her own" pill decides).
   v6.8.8.8 s3 (Gate C): play something he names (C2, control_media's `what`), a page or a search in his browser (C3), an
   event or a reminder drafted from his words (C5: no arguments; LocAI drafts from what he said, through the same review). */
/** v6.8.8.9 s6 (E1, E2): an event's or a reminder's fields. */
const ADD_FIELDS = Object.freeze({
  title: { type: 'string' as const, description: 'What it is called, in his words.' },
  day: { type: 'string' as const, description: 'The day he said: today, tomorrow, a weekday or a date.' },
  time: { type: 'string' as const, description: 'The clock time he said, as hour:minute with AM or PM (at ten tomorrow morning: 10:00 AM). Leave it out when he gives no hour.' } });
export const MAC_TOOLS = Object.freeze([
  /* v6.8.8.8 s5 (H6). Cause (Ty's turns of 12-11 on Claude: a browser he named and a search in it opened the browser only, and
     a search was sent with his verb in it): the tools did not say which is which. Opening an app is open_app; a page or a
     search, in a browser he names or his own, is open_in_browser alone, and its search words are only what he wants found. */
  fn('open_app', `Open an app on ${him}'s Mac when he asks you to open it, and nothing more. Never to quit, hide or close one. When he wants a web page or a search, in a browser he names or his own, that is open_in_browser alone, not this.`, { name: { type: 'string', description: 'The app\'s name, as it shows in Applications.' } }),
  fn('control_media', `Play, pause, skip to the next or go back to the previous in Music, TV or Spotify when ${him} asks, or play a song, album, artist or playlist he names in Music or Spotify.`, { app: { type: 'string', description: 'music, tv or spotify.' }, action: { type: 'string', description: 'play, pause, next or previous.' },
    what: { type: 'string', description: 'play only: what he named to play, as he said it. Leave it out for a plain play.' }, what_is: { type: 'string', description: 'With what: artist, album, song, playlist or unsure.' } }, ['what', 'what_is']),
  fn('open_in_browser', `Open a web page, or search the web, in a browser ${him} names or in his own, when he asks. Naming the browser to open it and look something up in it is one call of this, never open_app as well. You do not read the page back.`, { action: { type: 'string', description: 'open (a web address) or search.' }, target: { type: 'string', description: 'open: the web address. search: only the words for what he wants found; never the search engine\'s name and never his word for searching.' },
    browser: { type: 'string', description: 'The browser he named, only when he named one.' }, engine: { type: 'string', description: 'search: the search engine he named, only when he named one.' } }, ['browser', 'engine']),
  /* v6.8.8.9 s6 (E1, E2): the title, day and time as fields; LocAI checks each against his words and the calendar's rules, and
     drafts from his words what she leaves out. */
  fn('add_event', `${him} asks you to add an event to his calendar. Give its title, day and time as he said them; LocAI checks them, drafts the event and he reviews it before anything is written.`, ADD_FIELDS, ['title', 'day', 'time']),
  fn('add_reminder', `${him} asks you to add a reminder. Give what it should say, and its day and time when he says them; LocAI checks them, drafts it and he reviews it before anything is written.`, ADD_FIELDS, ['title', 'day', 'time']),
]);
/* v6.8.8.8 s9 (Gates H1, H2): her hands in his apps, as tools for the deep brain's full list (on the short list they are
   on_this_mac's read_window and type_text). read_window's text is his screen, marked 'desk' (s9A D3): a paid brain is
   handed it only when "your desk and screen descriptions" is on in "What the paid brain may see" (host.ts; "what Hands is
   doing" no longer gates reading); otherwise it is handed PRIVATE_READ_TOOL, whose call has
   LocAI's private cloud read the window and answer him (turn/deepTools.ts), so his screen never reaches the paid brain. */
/* v6.8.8.8 s10 (A4). Ty's run of 12-13: asked "What's on the page in front of me?" again with Terminal in front, the private
   cloud answered from its earlier reply and never called the read. One positive line, the same at every engine: the window
   changes between turns, so it is read afresh each time (WINDOW_FRESH_LINE). */
export const WINDOW_FRESH_LINE = 'The window in front changes between turns, so call this afresh each time he asks what is on screen.';
export const READ_WINDOW_TOOL = fn('read_window', `Read what is in the window in front of ${him}, or the front window of an app he names, when he asks what is on his screen, in a window or in an app. LocAI gives you its visible text to answer him from. ${WINDOW_FRESH_LINE}`,
  { app: { type: 'string', description: 'The app he named, only when he named one.' } }, ['app']);
export const PRIVATE_READ_TOOL = fn('private_cloud_reads_window', `${him}'s screen may not be shown to you. When he asks what is on his screen, in a window or in an app, call this: LocAI's private cloud reads it on his Mac and answers him. ${WINDOW_FRESH_LINE}`,
  { app: { type: 'string', description: 'The app he named, only when he named one.' } }, ['app']);
export const TYPE_IN_APP_TOOL = fn('type_in_app', `Type text ${him} asks for where the cursor is in the app he names, or the one in front, when he asks you to write or type it there. LocAI asks him first when he wants that, and never types a password, a card number or a code.`,
  { text: { type: 'string', description: 'Exactly the text to type.' }, app: { type: 'string', description: 'The app he named, only when he named one.' } }, ['app']);
/* v6.8.8.8 s10 (H1): pressing a button or a menu item by name, beside typing. Consent by what it does (hands-acts.mjs H4): in
   this build a send or a delete has its own card and pay or buy is not offered; LocAI says so, so the tool says nothing of it. */
export const PRESS_IN_APP_TOOL = fn('press_in_app', `Press a button or a menu item by its name in the app ${him} names, or the one in front, when he asks you to press, click or choose it.`,
  { control: { type: 'string', description: 'The button\'s or menu item\'s name as it shows; a menu item as its path, like File › New.' }, app: { type: 'string', description: 'The app he named, only when he named one.' } }, ['app']);
/** The hands tools of the full list: reading the window (or the private cloud's read, when his screen may not be shown to
 *  this brain), typing and (s10) pressing. Pure. */
export const handsTools = (screen: boolean) => Object.freeze([screen ? READ_WINDOW_TOOL : PRIVATE_READ_TOOL, TYPE_IN_APP_TOOL, PRESS_IN_APP_TOOL]);
/* v6.8.8.7 s4 (Gate C1): the timer, as tools for the deep brain (run where the command read's are: mac/commands.ts).
   v6.8.8.8 s3 (C1): a length in the unit he said it in (5 seconds to 24 hours), not minutes only. */
export const TIMER_TOOLS = Object.freeze([
  fn('set_timer', `Start a timer when ${him} asks for one.`, { amount: { type: 'number', description: 'How long, in the unit he said.' }, unit: { type: 'string', description: 'seconds, minutes or hours, as he said it.' }, label: { type: 'string', description: 'What it is for, only when he said.' } }, ['label']),
  fn('cancel_timer', `Cancel a timer when ${him} asks.`, { label: { type: 'string', description: 'Which one, by what it is for, only when he said.' } }, ['label']),
  fn('time_left', `Say how long is left on ${him}'s timers when he asks.`),
]);
/** H3: his approved shortcuts as one tool, with their names and his "Run freely" or "Ask first" choice. v6.8.8.7 s5 (F8):
 *  one marked run freely runs at his word; LocAI confirms the others with him (his Ask-first path). Null when he has none. Pure. */
export function shortcutTool(list: ReadonlyArray<{ name: string; approval: 'free' | 'ask' }>) {
  const shown = list.slice(0, 20), names = shown.map(s => `${s.name} (${s.approval === 'free' ? 'run freely' : 'ask first'})`).join('; ').slice(0, 900);
  return shown.length ? fn('run_shortcut', `Run one of ${him}'s approved shortcuts by its exact name when what he asks for is what it does: ${names}. Those marked run freely run at once; LocAI asks him to confirm the others.`,
    { name: { type: 'string', description: 'The shortcut\'s exact name from the list.' }, input: { type: 'string', description: 'Text to give it, only when he said some.' } }, ['input']) : null;
}
/** The errand tool: the very object of the list, whatever waits for him. `web`: as the paid brain has it with his Browser computer use switch on. Pure. */
export const errandTool = (o: { web?: boolean } = {}): TurnTool => (o.web ? START_ERRAND_WEB : TURN_TOOLS.find(t => t.function.name === 'start_errand')!);
/* v6.9 session 7 (A1, Spine trap 6): what changes from turn to turn rides in the turn's own note, and never in a tool or in the tools' rule. Cause (Ty's iPhone, 1 January, on Qwen): while an
   errand waited, its question was written into start_errand's description, and a line about it into the tools' rule, which is the end of her system message. Both stand before the whole
   conversation, so each turn with an errand waiting differed from what the model had read ahead at its first characters (`toolsSame` false, `system-slow`) and 5,241 tokens were read again:
   14 s, three times. The note stands after everything that was read, beside the date, so what is read ahead is what is sent. */
/** v6.8.8.7 s5 (F4), v6.9 s6 (A1): what she is told of an errand that waits for his answer. The question is given as data (LocAI's own line never reaches a model's transcript); one asked in
 *  another conversation (`earlier`) is told as that, so that nothing else he says is taken for its answer. Empty when none waits. Pure. */
export function errandWaitsNote(o: { question?: string | null; earlier?: boolean } = {}): string {
  const q = String(o.question ?? '').replace(/\s+/g, ' ').trim().slice(0, 400);
  return !q ? '' : o.earlier ? `One errand waits for ${him} from an earlier conversation. LocAI asked him there: "${q}" Call start_errand when his message plainly answers that or goes on with it. Anything else he says, a question or a yes to something else, is not about it.`
    : `One errand waits for ${him} now. LocAI asked him: "${q}" When his message answers that, gives a detail it asks for, says yes or no to it, or changes or drops it, call start_errand with his answer; do not look anything up for it, read his calendar for it or answer it in words, and never say that you will book it. Anything else he says is not about it.`;
}
/** Is the errand tool among these? Pure. */
export const offersErrand = (tools?: readonly unknown[]): boolean => !!tools?.some(t => (t as { function?: { name?: string } } | null)?.function?.name === 'start_errand');
export type TurnTool = ReturnType<typeof fn>;
/* v6.8.8.8 s2 (P2): her Mac commands and timers as one tool, for a short list. Ty's measure of 12-09: the private cloud
   with the five and calculate read 12 of 12 with no unwanted look-up; with the full list as it was then (eleven tools, six of them Mac
   commands and timers) 10 of 12, with two. One tool with a `kind` keeps her Mac on the free path at one tool's cost. It
   runs through the same reader of a call (turn/deepTools.ts macCommandOf), the same dispatcher and the same marked lines
   as the six, so no command behaves differently by which list named it. */
export const ON_THIS_MAC_KINDS = Object.freeze(['open_app', 'media', 'set_timer', 'cancel_timer', 'time_left', /** v6.8.8.8 s3 (C3, C5) */ 'browser', 'add_event', 'add_reminder'] as const);
export type OnThisMacKind = typeof ON_THIS_MAC_KINDS[number];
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
/* v6.8.8.8 s1 (D3): arithmetic is LocAI's. The deep brain hands LocAI the expression; turn/calculate.ts works it out exactly
   (no eval) and the result is handed back for her to say ("17 times 23, plus 9" was 399). Offered to every deep brain that
   takes tools, beside the five. */
export const CALCULATE_TOOL = fn('calculate', `Work out arithmetic exactly. Write the sum with numbers, + - * /, parentheses, % (a number of hundredths: 15% of 80 is 15% * 80) and ^ for powers. LocAI gives you the result to tell ${him}.`,
  { expression: { type: 'string', description: 'The arithmetic only, for example (17 * 23) + 9.' } });
/* v6.8.8.9 s3 (D3.1): one tool for documents, offered only on a turn with a document in play (documents/inPlay.ts): she reads
   numbered parts and returns changes to parts; LocAI applies them to a new copy (scripts/locai-doc-service.mjs). She never
   writes out a whole file and never names a path. */
export const DOCUMENT_TOOL = Object.freeze({ type: 'function' as const, function: Object.freeze({ name: 'document',
  description: `Read or change the file ${him} has open with you (LocAI shows it as numbered parts), or make a new one he asks for. kind read: LocAI gives you more parts, from the number you give. kind edit: give only the parts that change, each by its number: its new text, or op insert (a new part after it) or op remove; a sheet cell by its number or by sheet and cell, with a value or a formula. LocAI writes a new copy beside the original and tells you its name. kind create: a new file of the format he wants from a list of parts. kind export: a PDF of the open Word or Markdown file. Never write out the whole file.`,
  parameters: Object.freeze({ type: 'object' as const, required: Object.freeze(['kind']), properties: Object.freeze({
    kind: { type: 'string', enum: ['read', 'edit', 'create', 'export'], description: 'What to do.' },
    from: { type: 'number', description: 'read: the first part number to read.' },
    /* v6.8.8.10 s1 (0.4). Cause (Ty's 12-20 Gemma edit: two `document` edit calls, both BAD_CHANGE): every field of a change was
       optional and undescribed, so a small model filled in names of its own. Each change now names its part (required) and
       says what each field is; harmless other names are read as these (documentChangesOf below, and the worker's clean_changes). */
    changes: { type: 'array', description: 'edit: the changes, one per part, as a list of objects (not text).', items: { type: 'object', required: ['part'], properties: {
      part: { type: 'number', description: 'The number of the part to change, as LocAI numbered it.' },
      op: { type: 'string', enum: ['text', 'insert', 'remove'], description: 'text: replace the part\'s text (the default). insert: add a new part after it. remove: delete it.' },
      text: { type: 'string', description: 'For text and insert: the whole new text of the part.' },
      sheet: { type: 'string', description: 'A spreadsheet cell: its sheet.' }, cell: { type: 'string', description: 'A spreadsheet cell: its address, such as B3.' },
      value: { type: 'string', description: 'A spreadsheet cell: its new value.' }, formula: { type: 'string', description: 'A spreadsheet cell: its new formula.' } } } },
    format: { type: 'string', enum: ['word', 'deck', 'sheet', 'markdown'], description: 'create: the kind of file.' },
    name: { type: 'string', description: 'create: the file name, without its extension.' },
    parts: { type: 'array', description: 'create: its parts in order (kind heading, paragraph or bullet; a deck part has slide and kind title or paragraph; a sheet part has sheet, cell and value or formula).', items: { type: 'object', properties: { kind: { type: 'string' }, text: { type: 'string' }, level: { type: 'number' }, slide: { type: 'number' }, sheet: { type: 'string' }, cell: { type: 'string' }, value: { type: 'string' }, formula: { type: 'string' } } } },
  }) }) }) }) as unknown as TurnTool;   // its parameters hold arrays, which the other tools' helper does not write
/* v6.8.8.10 s2 (Gate A): what "this" is on his Mac, read only (senses/desktopBridge.ts). Offered only while at least one of
   the three Desktop Bridge switches is on, and only with the kinds that are on (no prompt tokens while all are off). */
export const DESKTOP_CONTEXT_TOOL_NAME = 'desktop_context';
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
/* v6.8.8.11 s3 (Gate A1): her eyes, called by her. Cause (Ty's turns: "fit check" and "does this match?" were answered without a
   look on every brain but Gemini Live 1, which has a camera tool): a look began only when senses/look.ts lookRequest matched
   his words, before any brain read them. Now the brain that reads the turn may ask for one still, of him or of his screen.
   LocAI takes it through the one direct look (senses/lookDirect.ts: its confirmations, one frame, nothing kept) and the same
   brain, or Apple on this Mac, answers from it (turn/deepTools.ts). Offered only while his "Camera and screen" ability is on
   (host.ts), and to the paid brain only with "pictures and looks" on. */
export const LOOK_CAMERA_TOOL_NAME = 'look_camera', LOOK_SCREEN_TOOL_NAME = 'look_screen';
export const LOOK_CAMERA_TOOL = fn(LOOK_CAMERA_TOOL_NAME, `Take one photo with ${him}'s camera now and see it, when he asks you to look at him, at what he is wearing or holding, at his room or his desk, or asks something only his camera can answer ("fit check", "does this match?", "what am I holding?"). Never on your own.`,
  { what: { type: 'string', description: 'What he wants you to check, in a few words.' } }, ['what']);
export const LOOK_SCREEN_TOOL = fn(LOOK_SCREEN_TOOL_NAME, `Take one picture of ${him}'s screen now and see it, when he asks how something on it looks: its layout, colors, alignment, an image or a visual glitch. To know only what its text says, read the window instead.`,
  { what: { type: 'string', description: 'What to look for on the screen, in a few words.' } }, ['what']);
export const LOOK_TOOLS: readonly TurnTool[] = Object.freeze([LOOK_CAMERA_TOOL, LOOK_SCREEN_TOOL]);
export const isLookTool = (name: string): boolean => name === LOOK_CAMERA_TOOL_NAME || name === LOOK_SCREEN_TOOL_NAME;
/* v6.8.8.11 s4 (Gate C): her own memory, looked up by her. What recall finds for a turn is what the turn's words lead to, and her
   Briefing Card says only that a topic or a conversation exists; this gets the rest when he asks about it. Run by
   turn/deepTools.ts (memory/recallPast.ts). Offered to the model on this Mac and the private cloud with their tools; to a paid
   brain or a realtime voice only while "her memory of you" is on in what the paid brain may see (house rule 1). */
export const RECALL_PAST_TOOL_NAME = 'recall_past';
export const RECALL_PAST_TOOL = fn(RECALL_PAST_TOOL_NAME, `Search ${him}'s saved memories and past conversation summaries when he asks about something from earlier, or when a topic/label in your Briefing Card needs full details. Pass a short search query and/or a topic label (without #). Never guess past conversations from memory when you can look them up.`,
  { query: { type: 'string', description: 'Keywords or the topic to search for, a few words.' }, label: { type: 'string', description: 'One topic label from your Briefing Card, without the #.' }, scope: { type: 'string', enum: Object.freeze(['all', 'conversations', 'facts']), description: 'conversations: what you two talked about. facts: what you know about him. all: both, when unsure.' } }, ['query', 'label', 'scope']);
/* v6.8.8.13 s5 (Gate A): LocAI's own source, read by her (senses/locaiCode.ts). Offered only while his "Read LocAI's source code" is on, and to a
   paid brain or a cloud voice only with "LocAI's own source code" on in what it may see. Up to four reads a turn (turn/deepTools.ts), so a search
   can be followed by the lines it found. Kept short: the private cloud takes 16,384 characters of tools in all. */
export const LOCAI_CODE_TOOL_NAME = 'locai_code';
/** The id of what a locai_code call gave a turn, in its host data: there after every such call, read or not. */
export const LOCAI_CODE_ITEM = 'locai-code';
export const LOCAI_CODE_TOOL = fn(LOCAI_CODE_TOOL_NAME, `Read LocAI's own source code when ${him} asks how you or LocAI work inside, or where something is in the code. search or outline first, then read_range the exact lines. Never guess a path, a line number or what code says.`,
  { action: { type: 'string', enum: Object.freeze(['search', 'outline', 'read_range']), description: 'outline: the names in one file. read_range: up to 160 of its lines.' },
    query: { type: 'string', description: 'search: a symbol or a few keywords.' }, path: { type: 'string', description: 'The file, as src/utils/tai/host.ts.' },
    from: { type: 'number', description: 'First line.' }, to: { type: 'number', description: 'Last line.' } }, ['query', 'path', 'from', 'to']);
/** v6.8.8.10 s1 (0.4): other names a model gives a change's fields, read as the schema's own (the worker's clean_changes
 *  reads the same, scripts/locai-doc-worker.py CHANGE_ALIASES). */
export const DOCUMENT_CHANGE_ALIASES: Readonly<Record<string, readonly string[]>> = Object.freeze({ part: Object.freeze(['part_id', 'partId', 'id', 'number', 'index']), text: Object.freeze(['new_text', 'newText', 'content', 'replacement']) });
const OP_ALIASES: Readonly<Record<string, string>> = Object.freeze({ replace: 'text', edit: 'text', update: 'text', change: 'text', delete: 'remove', add: 'insert' });
/** 0.4: a `document` call's changes as a list: a list as given, or a list a small model wrote out as JSON text; each change
 *  with the schema's own field names (an alias is read only when the field itself is absent). Anything else: []. Pure. */
export function documentChangesOf(v: unknown): Array<Record<string, unknown>> {
  let list: unknown = v;
  if (typeof list === 'string') { try { list = JSON.parse(list); } catch { return []; } }
  if (list && typeof list === 'object' && !Array.isArray(list)) list = [list];   // one change given alone
  if (!Array.isArray(list)) return [];
  return list.slice(0, 200).map(c => {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return {};
    const x: Record<string, unknown> = { ...(c as Record<string, unknown>) };
    for (const [own, others] of Object.entries(DOCUMENT_CHANGE_ALIASES)) if (x[own] === undefined) { const a = others.find(k => x[k] !== undefined); if (a) x[own] = x[a]; }
    if (typeof x.op === 'string' && OP_ALIASES[x.op.toLowerCase()]) x.op = OP_ALIASES[x.op.toLowerCase()];
    return x;
  });
}
/* v6.8.8.10 s2 (0.3). Cause (Ty's 12-20 Gemma edit, tai-mxw7ucne: three `document` edit calls, each BAD_CHANGE "An edit is a
   list of 1 to 200 changes."): the call carried no `changes` list at all. A small model gives its edit under another list
   name, or as one flat edit in the call itself ({kind: "edit", part, text}). Both are read as the schema's list; the worker
   reads the same (scripts/locai-doc-worker.py call_changes). When nothing is found, the call's top-level key names (never a
   value) go on the record, so the next miss shows its exact shape. */
/** The other names a model gives the list of changes, read only when `changes` gives none. */
export const DOCUMENT_CHANGES_KEYS: readonly string[] = Object.freeze(['edits', 'change', 'updates', 'modifications']);
/** The call's own fields, never part of a flat edit. */
const DOCUMENT_CALL_FIELDS: ReadonlySet<string> = new Set(['kind', 'from', 'format', 'name', 'parts', 'changes', 'path', 'target', 'conversation', ...DOCUMENT_CHANGES_KEYS]);   // the worker's CALL_FIELDS
/** A `document` call's top-level key names (letters, digits, `_`, `-`; at most 10; never a value). Pure. */
export const documentArgKeys = (args: Record<string, unknown>): string[] =>
  Object.keys(args ?? {}).filter(k => /^[\w-]{1,30}$/.test(k)).slice(0, 10);
/** 0.3: a `document` call's changes: `changes`, else the first other list name that gives any, else one flat edit made of
 *  the call's own part and text fields (a part named by `part` or one of its aliases). Pure. */
export function documentCallChanges(args: Record<string, unknown>): Array<Record<string, unknown>> {
  const a = args && typeof args === 'object' ? args : {};
  for (const k of ['changes', ...DOCUMENT_CHANGES_KEYS]) { if (a[k] === undefined) continue; const got = documentChangesOf(a[k]); if (got.length) return got; }
  const partKeys = ['part', ...DOCUMENT_CHANGE_ALIASES.part!];
  if (!partKeys.some(k => a[k] !== undefined)) return [];
  const flat: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(a)) if (!DOCUMENT_CALL_FIELDS.has(k)) flat[k] = v;
  return documentChangesOf([flat]);
}
/** v6.8.8.8 s1 (D3): the one line the tools' rule gains for it. */
export const CALCULATE_RULE = 'For arithmetic, calculate; do not work it out yourself.';
/* v6.8.8.8 s2 (P1): the tools a deep brain is handed are a per-brain setting (router/intents.ts LIVE_DEEP_TOOL_LIST), one
   of these named lists, kept here in one place. `full`: the five, calculate, her six Mac commands and her three timers (fourteen; v6.8.8.8 s8 T1: it was eleven before add_event and add_reminder and calculate).
   `short`: the five, calculate and on_this_mac (seven). His approved shortcuts ride on either. */
export type DeepToolListName = 'full' | 'short';
export const DEEP_TOOL_LISTS: readonly DeepToolListName[] = Object.freeze(['full', 'short']);
const LIST_CORE: Readonly<Record<DeepToolListName, readonly TurnTool[]>> = Object.freeze({ full: Object.freeze([...TURN_TOOLS, CALCULATE_TOOL, ...MAC_TOOLS, ...TIMER_TOOLS]), short: Object.freeze([...TURN_TOOLS, CALCULATE_TOOL, ON_THIS_MAC_TOOL]) });
type ToolListInputs = { shortcuts?: ReadonlyArray<{ name: string; approval: 'free' | 'ask' }>; extra?: readonly TurnTool[]; webErrands?: boolean;
  /** v6.8.8.8 s9 (H1.3): whether this brain may be given his screen's text (the private cloud: always; the paid brain: his
   *  "your desk and screen descriptions"). Off: the full list carries the private cloud's read instead. Default on. */ screen?: boolean };
/** A named list's tools this turn: its core, with the errand tool as it stands (what it may do on the web), and his shortcuts when he has
 *  approved any. Pure over its inputs. */
export function turnToolsFor(list: DeepToolListName, o: ToolListInputs = {}): TurnTool[] {
  const sc = shortcutTool(o.shortcuts ?? []), errand = errandTool({ web: o.webErrands });
  const core = (LIST_CORE[list] ?? LIST_CORE.full).map(t => (t.function.name === 'start_errand' ? errand : t)), hands = list === 'short' ? [] : handsTools(o.screen !== false);
  // H1.3: on the short list, a brain that may not see his screen has on_this_mac without read_window.
  const shortCore = list === 'short' && o.screen === false ? core.map(t => (t === ON_THIS_MAC_TOOL ? ON_THIS_MAC_NO_SCREEN : t)) : core;
  return [...shortCore, ...hands, ...(sc ? [sc] : []), ...(o.extra ?? [])];
}
/** The deep brain's full list this turn (`turnToolsFor('full', …)`). Pure over its inputs. */
export const turnToolsNow = (o: ToolListInputs = {}): TurnTool[] => turnToolsFor('full', o);
/** The tool each act is, and back. */
export const TOOL_ACT: Readonly<Record<string, TurnAct>> = Object.freeze({ look_up: 'look_up', read_calendar: 'calendar', remember: 'remember', start_errand: 'errand', answer_errand: 'errand', wait: 'wait',
  open_app: 'command', control_media: 'command', run_shortcut: 'command', set_timer: 'command', cancel_timer: 'command', time_left: 'command', /** P2 */ on_this_mac: 'command',
  /** v6.8.8.8 s3 (C3, C5) */ open_in_browser: 'command', add_event: 'command', add_reminder: 'command',
  /** v6.8.8.8 s9 (H1, H2): reading a window is answered from his screen; typing is a command */ read_window: 'answer', private_cloud_reads_window: 'answer', type_in_app: 'command', /** s10 (H1) */ press_in_app: 'command',
  /** v6.8.8.8 s1 (D3): working out a sum is answering him */ calculate: 'answer', /** v6.8.8.9 s9 (S9): the Governor's model advice, behind his switch */ model_advice: 'answer', /** v6.8.8.9 s3 (D3.1): a file changed or made */ document: 'command', /** v6.8.8.10 s2 (Gate A): what "this" is, read for her answer */ desktop_context: 'answer',
  /** v6.8.8.11 s3 (A1): one still, for her answer */ look_camera: 'answer', look_screen: 'answer', /** v6.8.8.11 s4 (Gate C) */ recall_past: 'answer', /** v6.8.8.13 s5 (Gate A) */ locai_code: 'answer' });

/** v6.8.8.7 s2 (Gate T2): the rule beside the tools when the deep brain answers a turn with them (its persona and the
 *  turn's note already say who she is). */
export const TURN_TOOLS_RULE = `Use one of your tools only when it is needed; otherwise answer ${him} directly. Answer what you already know yourself; look up only what may have changed or what you cannot know. Never look something up that he only wants to talk about. Never start an errand for a question. Call remember only when he asks you to keep or remember something for later, about anyone or anything, once for each thing; never for a request about what you are doing now, and never on your own. LocAI says whether it was kept, so never call it again for something he asked earlier. When he asks you to hold on or wait, call wait and answer nothing in words. When he asks you to open an app, play or pause music or play something he names, set or cancel a timer, open a page or search in his browser, add an event or a reminder, or do what one of his shortcuts does, use that tool; when he asks for two of these at once, call both, in his order. When he asks again for something done earlier in this conversation, it is a new request: call its tool again, because what was done before does not do it now. Opening a browser to search or visit a page in it is one: open_in_browser. A question about apps, music, timers, browsers, his calendar or reminders is answered, not acted on. When he asks what is on his screen, in a window or in an app, read it with your tool and answer from what LocAI gives you; when he asks you to type or write something in an app, use your tool for typing. ${CALCULATE_RULE}`;
/* ── v6.8.8.9 s2 (B1, B2): a seat's own wording of three tools, of the tools' rule and of one persona line ──────────────
   Cause (Ty's replay of 12-14 under Qwen): her calls parsed and ran; when she called was the gap. `wait` was called on short
   questions and `remember` on a question about what she remembers; a look-up was offered, not made. Her persona was written
   when she had no tools (it says only LocAI acts, and to offer a capability "or ask for it"). Three wordings, measured
   (replay-qwen's `turns-30`) before one goes live for the local seat (router/intents.ts LIVE_TOOL_WORDING):
     W0  today's: every description and the rule as they are; the private cloud and the paid brain stay on it.
     W1  wait and remember say what they are not for (a question is answered in words; asking what she remembers is a
         question); look_up says the look-up is made, not offered; the rule gains the same in one line.
     W2  W1, and the persona line for a seat with tools: she acts by calling her tools, LocAI runs them and tells her what
         happened, and a tool that could not do something says so for that moment only.
   The persona line rides with the rule in the turn's own message (the private cloud's and Qwen's system message are the same
   under every wording, so a wording never costs the warm read). No sentence of the replay or the command samples is here. */
export type ToolWording = 'W0' | 'W1' | 'W2';
export const TOOL_WORDINGS: readonly ToolWording[] = Object.freeze(['W0', 'W1', 'W2']);
const W1_DESCRIPTIONS: Readonly<Record<string, string>> = Object.freeze({
  wait: `${him} asks you to hold on, wait or give him a moment before he goes on. Call this instead of answering in words. Never for a question, however short, nor for a correction or a change to what he asked: those are answered in words.`,
  remember: `Keep something for later only when ${him} asks you to keep or remember it, about anyone or anything. Never for a question: asking what you remember or know is a question, answered in words from what you know. Not for a request about what you are doing now, and never on your own. Call this instead of only saying you will remember.`,
  look_up: `${LOOK_UP_RULE} When an answer needs a look-up, call look_up now instead of offering to look it up.`,
});
/** W1's line added to the tools' rule. */
export const W1_RULE_LINE = 'A question is answered in words: never with wait, and never with remember, even when it asks what you remember. When an answer needs a look-up, make it now; do not offer it.';
/** W2's persona line, for a seat with tools. */
export const TOOLS_PERSONA_LINE = `You act by calling your tools: LocAI runs what you call and tells you what happened, and you tell ${him}. When LocAI says a tool could not do something, that was true for that moment only: when he asks again, call it again.`;
/** The tools with a wording's descriptions (W0: the very same objects). Pure. */
export function wordedTools<T extends TurnTool>(tools: readonly T[], wording: ToolWording): T[] {
  if (wording === 'W0') return [...tools];
  return tools.map(t => { const d = W1_DESCRIPTIONS[t.function.name]; return d ? { ...t, function: { ...t.function, description: d } } as T : t; });
}
/** The tools' rule in a wording (W0: TURN_TOOLS_RULE exactly). Pure. */
export const toolRuleFor = (wording: ToolWording, tools?: readonly unknown[]): string => { const base = wording === 'W0' ? TURN_TOOLS_RULE : wording === 'W1' ? `${TURN_TOOLS_RULE} ${W1_RULE_LINE}` : `${TURN_TOOLS_RULE} ${W1_RULE_LINE} ${TOOLS_PERSONA_LINE}`;
  return [base, offersDesktop(tools) ? DESKTOP_RULE_LINE : '', offersLook(tools) ? LOOK_RULE_LINE : '', offersRecall(tools) ? RECALL_RULE_LINE : '', offersLocaiCode(tools) ? LOCAI_CODE_RULE_LINE : ''].filter(Boolean).join(' '); };
/** v6.8.8.13 s5 (Gate A): the rule's one line while locai_code is offered (never otherwise). */
export const LOCAI_CODE_RULE_LINE = `When ${him} asks how you or LocAI work inside, or where something is in the code, call locai_code: search or outline first, then read_range the lines that answer it. Say what they do in your own words with the file and the line, and never describe code you have not read on this turn.`;
/** Whether a list of tools holds locai_code. Pure. */
export const offersLocaiCode = (tools?: readonly unknown[]): boolean => !!tools?.some(t => (t as { function?: { name?: string } } | null)?.function?.name === LOCAI_CODE_TOOL_NAME);
/** v6.8.8.11 s3 (A1): the rule's one line while her look tools are offered (never otherwise). */
export const LOOK_RULE_LINE = `You can see ${him} or his screen only by calling look_camera or look_screen: when his question needs eyes, call one and answer from the picture; never say you cannot see, and never guess what it would show.`;
/** Whether a list of tools holds a look. Pure. */
export const offersLook = (tools?: readonly unknown[]): boolean => !!tools?.some(t => isLookTool((t as { function?: { name?: string } } | null)?.function?.name ?? ''));
/** v6.8.8.11 s4 (Gate C): the rule's one line while recall_past is offered (never otherwise). */
export const RECALL_RULE_LINE = `When ${him} asks what you two said, decided or talked about before, or about something he told you that is not in front of you now, call recall_past and answer from what it finds, with its date; if it finds nothing, say so and never guess.`;
/** Whether a list of tools holds recall_past. Pure. */
export const offersRecall = (tools?: readonly unknown[]): boolean => !!tools?.some(t => (t as { function?: { name?: string } } | null)?.function?.name === RECALL_PAST_TOOL_NAME);
/** v6.8.8.10 s3 (0.1): the rule's one line while desktop_context is offered (never otherwise, so no tokens while it is off). */
export const DESKTOP_RULE_LINE = `When ${him} asks which file he has selected, which page he has open, or what he copied, call desktop_context and answer from what LocAI gives you; never guess it and never answer from memory.`;
/** Whether a list of tools holds desktop_context. Pure. */
export const offersDesktop = (tools?: readonly unknown[]): boolean => !!tools?.some(t => (t as { function?: { name?: string } } | null)?.function?.name === DESKTOP_CONTEXT_TOOL_NAME);
/** The one paragraph beside the tools. */
export const TURN_TOOLS_INSTRUCTION = `You are ${PERSONA_RECORD.spokenName}, ${him}'s assistant in LocAI. Answer ${him} directly unless a tool is needed. Answer what you already know yourself; look up only what may have changed or what you cannot know. Never look something up that he only wants to talk about. Never start an errand for a question.`;

export interface ReaderTurn { said: string; reply?: string }
/** The candidate's messages for one turn: the paragraph (with today's date, for the calendar), the turns before it in its
 *  conversation (his words and her replies), then his sentence. Pure. */
export function readerMessages(text: string, before: readonly ReaderTurn[], today: string, /** v6.8.8.8 s1 (D4): a line the tools bring (CALCULATE_RULE when calculate is offered) */ rule = ''): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
  const out: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [{ role: 'system', content: `${TURN_TOOLS_INSTRUCTION}${rule ? ` ${rule}` : ''} Today is ${today}.` }];
  for (const t of before) {
    out.push({ role: 'user', content: t.said });
    if (t.reply?.trim()) out.push({ role: 'assistant', content: t.reply });
  }
  out.push({ role: 'user', content: text });
  return out;
}
/** The candidate's act: the first tool it called that is one of the five, or `answer` when it called none. Pure. */
export function actOfToolCalls(calls: ReadonlyArray<{ name: string }>): TurnAct {
  for (const c of calls) { const a = typeof c?.name === 'string' && Object.prototype.hasOwnProperty.call(TOOL_ACT, c.name) ? TOOL_ACT[c.name] : undefined; if (a) return a; }
  return 'answer';
}

/** Today's reading of a turn, mapped to an act, in the order the hybrid brain takes them (hybridBrain.ts respond): LocAI's
 *  calendar rule (host-first, before any model), then the turn facts' hold, a keep under the live request wording, act
 *  for me under the live arrangement, the decision's calendar intent, and its needs_fresh_information (a lookup);
 *  otherwise an answer. Every reading is passed in (the rule's result, the decision's and the facts' values), so this stays
 *  pure. Pure. */
export function todaysAct(o: { calendarRule: boolean; decision: Record<string, unknown> | null; facts: Record<string, unknown> | null; arrangement?: ActArrangement | null }): TurnAct {
  if (o.calendarRule) return 'calendar';
  const request = requestOf(o.facts);
  if (request === 'hold') return 'wait';
  if (keepAsked(request)) return 'remember';
  if (actForMeOf(o.facts, { ...(o.arrangement !== undefined ? { arrangement: o.arrangement } : {}), route: o.decision })) return 'errand';
  if (o.decision?.intent === 'calendar') return 'calendar';
  if (o.decision?.needs_fresh_information === true) return 'look_up';
  return 'answer';
}
