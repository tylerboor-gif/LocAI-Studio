// ── turn/tools.ts (v6.9.1 session 1, Gate A1) — the one list of tools every deep brain is offered, and their one rule ──
// v6.8.8.7 measured this file's first five tools; by v6.9 it held 26, in two lists ("full" for the paid brain, "short" for the
// private cloud and the model on this Mac) and three wordings. Now there is one list: nine tools at most, one per domain,
// each with a required `action` from a closed list (turn/spine.ts has what each action is). Every brain in the deep seat is
// offered the same tools in the same words; an action his switches or this brain's sight turn off is not in the list at all,
// so it costs nothing. What a tool is for stands once, in the tool; what she can and cannot do stands once, in the Capability
// Card (capabilities/capabilityCard.ts); how to use tools at all stands once, in SPINE_RULE below.
import { PERSONA_RECORD } from '../personaRecord';
import { actForMeOf, keepAsked, requestOf, type ActArrangement } from '../router/intents';
import { SPINE, isSpineTool, offersOperation, readCall } from './spine';

/** What a right reading of a turn does (scripts/probe/replay-script.json `act`). */
export type TurnAct = 'answer' | 'look_up' | 'calendar' | 'remember' | 'errand' | 'wait' | /** v6.8.8.7 s4 (H, C): a Mac command */ 'command';
export const TURN_ACTS: readonly TurnAct[] = Object.freeze(['answer', 'look_up', 'calendar', 'remember', 'errand', 'wait']);

type Field = { type: 'string' | 'number'; description?: string; enum?: readonly string[] };
const fn = (name: string, description: string, properties: Record<string, Field> = {}, required: readonly string[] = []) => Object.freeze({
  type: 'function' as const,
  function: Object.freeze({ name, description, parameters: Object.freeze({ type: 'object' as const, properties: Object.freeze(properties), required: Object.freeze([...required]) }) }),
});
export type TurnTool = ReturnType<typeof fn>;
const him = PERSONA_RECORD.boss.name;
const pick = (values: readonly string[], description?: string): Field => ({ type: 'string', enum: Object.freeze([...values]), ...(description ? { description } : {}) });
const str = (description: string): Field => ({ type: 'string', description });
const num = (description: string): Field => ({ type: 'number', description });
/** A tool with an `action`: its lines and fields, only those of the actions offered; null when none is. Pure. */
function domainTool(name: string, lead: string, lines: Readonly<Record<string, string>>, on: readonly string[], fields: Readonly<Record<string, { of: readonly string[]; field: Field }>>, tail = ''): TurnTool | null {
  if (!on.length) return null;
  const props: Record<string, Field> = { action: pick(on) };
  for (const [k, f] of Object.entries(fields)) if (f.of.some(a => on.includes(a))) props[k] = f.field;
  return fn(name, [lead, ...on.map(a => `${a}: ${lines[a]}`), tail].filter(Boolean).join('\n'), props, ['action']);
}

/* v6.8.8.9 s7 (Q1). Cause (the seat's four misses, the same at 0.3 and 0: "When do the Pittsburgh Steelers play next?", "Has
   Apple released a new MacBook this month?" and its follow-up "What about the iPad?" answered from memory or offered): what
   she was handed said "current or changeable facts" and nothing of what she cannot know, so a fact she had been trained on
   (a schedule, a product line) read as hers to answer. The rule now says it by its reason: anything that may have changed
   since she was trained; the turn's note carries today's date (now.ts nowLine), so "this month" and "next" have a date. */
export const LOOK_UP_RULE = 'Search the web for anything that may have changed since you were trained: what is current or coming up (news, releases, prices, scores, schedules, weather), and a specific page he names. Your own knowledge stops when you were trained; today\'s date is in LocAI\'s note.';
const webTool = (on: readonly string[]) => domainTool('web', '', {
  search: LOOK_UP_RULE,
  calculate: 'work a sum out exactly; never do arithmetic yourself.' }, on, {
  query: { of: ['search'], field: str('search: a short search query, not his sentence.') },
  expression: { of: ['calculate'], field: str('calculate: the sum with numbers, + - * /, parentheses, % and ^, like (17 * 23) + 9.') } });
const calendarTool = (on: readonly string[]) => domainTool('calendar', `${him}'s calendar.`, {
  read: 'what is on it from one day to another.',
  add_event: 'draft an event he asks for; he reviews it before anything is written.' }, on, {
  from: { of: ['read'], field: str('First day, YYYY-MM-DD.') }, to: { of: ['read'], field: str('Last day, YYYY-MM-DD.') },
  title: { of: ['add_event'], field: str('The event\'s name, in his words.') },
  day: { of: ['add_event'], field: str('The day he said: today, tomorrow, a weekday or a date.') },
  time: { of: ['add_event'], field: str('The clock time he said, like 3:00 PM, if any.') } });
const remindersTool = (on: readonly string[]) => domainTool('reminders_timers', `${him}'s timers and reminders, when he asks.`, {
  set_timer: 'start a countdown of the length he says (amount and unit).',
  cancel_timer: 'stop a running timer.',
  time_left: 'how long is left on his timers.',
  add_reminder: 'draft a reminder for a day or a time; he reviews it before anything is written.' }, on, {
  amount: { of: ['set_timer'], field: num('How long, in that unit.') }, unit: { of: ['set_timer'], field: pick(['seconds', 'minutes', 'hours']) },
  label: { of: ['set_timer', 'cancel_timer'], field: str('What the timer is for, if he said.') },
  title: { of: ['add_reminder'], field: str('What the reminder says, in his words.') },
  day: { of: ['add_reminder'], field: str('The day he said.') },
  time: { of: ['add_reminder'], field: str('The clock time he said, like 3:00 PM, if any.') } });
/* v6.8.8.8 s10 (A4). Ty's run of 12-13: asked "What's on the page in front of me?" again with Terminal in front, the private
   cloud answered from its earlier reply and never called the read. One positive line, the same at every engine: the window
   changes between turns, so it is read afresh each time (WINDOW_FRESH_LINE). */
export const WINDOW_FRESH_LINE = 'The window changes between turns, so read it afresh each time he asks.';
/* v6.8.8.10 s3 (0.1). Cause (Ty's 12-20 tai-mxwh9j88: four turns asking what file he had selected, what he copied, what page
   he had open, with desktop_context offered on each, and no call made): the description named only "this", never the plain
   questions he asks. Each kind now names the questions it answers, and the tools' rule says so while the tool is offered. */
const DESKTOP_ASKS: Readonly<Record<string, string>> = Object.freeze({ finder: 'which files he has selected in Finder', browser_tab: 'which page he has open in his browser', clipboard: 'what he copied' });
export const DESKTOP_KINDS_ALL: readonly string[] = Object.freeze(['finder', 'browser_tab', 'clipboard']);
/** Her hands on his Mac. `desktop`: the Desktop Bridge's kinds that are on; `shortcuts`: his approved ones. */
const macTool = (on: readonly string[], desktop: readonly string[], shortcuts: readonly string[]) => domainTool('mac_hands', `Do one thing on ${him}'s Mac that he asks for in this message.`, {
  open_app: 'open an app (app); never to quit or close one.',
  media: 'play, pause, next or previous in Music, TV or Spotify (media_action, app); with what, play something he names.',
  browser: 'open a web address or search the web in his browser, for him to see (browser_action, target); naming the browser is still this one call.',
  read_window: `read the text in the window in front, or in an app he names, to answer him from it. ${WINDOW_FRESH_LINE}`,
  private_cloud_reads_window: `you may not see his screen, so LocAI's private cloud reads the window in front, or an app he names, and answers him. ${WINDOW_FRESH_LINE}`,
  type_text: 'type exactly text where the cursor is, in app or the one in front. Never a password, a card number or a code.',
  press: 'press a button or a menu item by its name (control), in app or the one in front.',
  shortcut: 'run one of his approved shortcuts when what he asks for is what it does.',
  desktop_context: `read ${desktop.map(k => DESKTOP_ASKS[k]).join('; ')}. Call it whenever he asks about one or points at it ("this page", "these files"); you cannot know it any other way.` }, on, {
  app: { of: ['open_app', 'media', 'read_window', 'private_cloud_reads_window', 'type_text', 'press'], field: str('The app he named. media: music, tv or spotify.') },
  media_action: { of: ['media'], field: pick(['play', 'pause', 'next', 'previous']) },
  what: { of: ['media'], field: str('media: what he named to play, as he said it; left out for a plain play.') }, what_is: { of: ['media'], field: pick(['artist', 'album', 'song', 'playlist', 'unsure']) },
  browser_action: { of: ['browser'], field: pick(['open', 'search']) },
  target: { of: ['browser'], field: str('browser: the web address, or only the words for what he wants found.') },
  browser: { of: ['browser'], field: str('The browser he named, if any.') }, engine: { of: ['browser'], field: str('The search engine he named, if any.') },
  text: { of: ['type_text', 'shortcut'], field: str(on.includes('shortcut') ? 'type_text: exactly the text. shortcut: what to give it, if he said.' : 'type_text: exactly the text.') },
  control: { of: ['press'], field: str('press: the name as it shows; a menu item as its path, like File › New.') },
  shortcut: { of: ['shortcut'], field: pick(shortcuts) }, desktop_kind: { of: ['desktop_context'], field: pick(desktop) } });
/* v6.8.8.11 s4 (Gate C): her own memory, looked up by her. What recall finds for a turn is what the turn's words lead to, and her
   Briefing Card says only that a topic or a conversation exists; this gets the rest when he asks about it. Run by
   turn/deepTools.ts (memory/recallPast.ts). Offered to the model on this Mac and the private cloud with their tools; to a paid
   brain or a realtime voice only while "her memory of you" is on in what the paid brain may see (house rule 1). */
export const RECALL_PAST_TOOL_NAME = 'recall_past';
/* v6.8.8.7 s5 (F3), v6.8.8.8 s3 (A4), v6.8.8.9 s2 (B1): a keep is for what he asks her to keep for later, about anyone or anything, and only
   that; a question about what she remembers is a question. */
const memoryTool = (on: readonly string[]) => domainTool('memory', '', {
  remember: `keep something (fact) for later, only when ${him} asks you to keep or remember it, about anyone or anything. Never for a question, and never on your own.`,
  recall_past: 'look up what you two said, decided or kept before, when he asks about something from earlier or a topic in your Briefing Card needs its details. Answer from what it finds, with its date; never guess.' }, on, {
  fact: { of: ['remember'], field: str('What to keep, in one short sentence.') },
  query: { of: ['recall_past'], field: str('A few words to search for.') }, label: { of: ['recall_past'], field: str('A topic label from your Briefing Card, without the #.') },
  scope: { of: ['recall_past'], field: pick(['all', 'conversations', 'facts']) } });
/* v6.9 session 6 (A1): one errand tool. Cause (Ty, 12-31, on the private cloud, at its 26 tools): while an errand waited for his answer two tools were offered, `start_errand` and
   `answer_errand`, and "Leaving January 12th and returning January 14th. Please proceed with booking" called the first, for good. Which of the two a message is was never
   the brain's to know: LocAI has what waits (errands/errand.ts errandTurn). So she calls one tool for all of it, the turn's note says what waits when something does
   (v6.9 s7, errandWaitsNote), and LocAI decides. `start_errand` is the operation's name, so what she did before reads as it did; `answer_errand` is only read from old records now. */
const ERRAND_WHAT = 'He asks for something new, answers what LocAI asked him about one, or changes or drops one: LocAI knows which errand it is, does it and says how it stands. Never say yourself that one is started, booked or done.';
/** The one errand tool. `web` (v6.8.8.10 s4, B4): as the paid brain has it while his Browser computer use switch is on: it then also covers finding
 *  something out on a site (browser/computerUse.ts works it in LocAI Browser). The same object whatever waits for him. Pure. */
const ERRAND_TOOL = fn('errand', `Start, answer or change an errand: something ${him} asks you to do for him that takes steps on a site (book, order, reserve). ${ERRAND_WHAT}`, { request: str('What he asked or answered, in one sentence.') }, ['request']);
export const ERRAND_WEB_TOOL = fn('errand', `Start, answer or change an errand: something ${him} asks you to do for him that takes steps on a site: book, order or reserve, or find something out on a site he names (prices, hours, availability), which you work in LocAI Browser. You never sign in, pay or press a final button: those stop for him. ${ERRAND_WHAT}`, { request: str('What he asked or answered, in one sentence, with the site if he named it.') }, ['request']);
export const errandTool = (o: { web?: boolean } = {}): TurnTool => (o.web ? ERRAND_WEB_TOOL : ERRAND_TOOL);
/* v6.9 session 7 (A1, Spine trap 6): what changes from turn to turn rides in the turn's own note, and never in a tool or in the tools' rule. Cause (Ty's iPhone, 1 January, on Qwen): while an
   errand waited, its question was written into its tool's description, and a line about it into the tools' rule, which is the end of her system message. Both stand before the whole
   conversation, so each turn with an errand waiting differed from what the model had read ahead at its first characters (`toolsSame` false, `system-slow`) and 5,241 tokens were read again:
   14 s, three times. The note stands after everything that was read, beside the date, so what is read ahead is what is sent. */
/** v6.8.8.7 s5 (F4), v6.9 s6 (A1): what she is told of an errand that waits for his answer. The question is given as data (LocAI's own line never reaches a model's transcript); one asked in
 *  another conversation (`earlier`) is told as that, so that nothing else he says is taken for its answer. Empty when none waits. Pure. */
export function errandWaitsNote(o: { question?: string | null; earlier?: boolean } = {}): string {
  const q = String(o.question ?? '').replace(/\s+/g, ' ').trim().slice(0, 400);
  return !q ? '' : o.earlier ? `One errand waits for ${him} from an earlier conversation. LocAI asked him there: "${q}" Call errand when his message plainly answers that or goes on with it. Anything else he says, a question or a yes to something else, is not about it.`
    : `One errand waits for ${him} now. LocAI asked him: "${q}" When his message answers that, gives a detail it asks for, says yes or no to it, or changes or drops it, call errand with his answer; do not look anything up for it, read his calendar for it or answer it in words, and never say that you will book it. Anything else he says is not about it.`;
}
/** Is the errand tool among these? Pure. */
export const offersErrand = (tools?: readonly unknown[]): boolean => offersOperation(tools, 'start_errand');
/* v6.8.8.11 s3 (Gate A1): her eyes, called by her. Cause (Ty's turns: "fit check" and "does this match?" were answered without a
   look on every brain but Gemini Live 1, which has a camera tool): a look began only when senses/look.ts lookRequest matched
   his words, before any brain read them. Now the brain that reads the turn may ask for one still, of him or of his screen.
   LocAI takes it through the one direct look (senses/lookDirect.ts: its confirmations, one frame, nothing kept) and the same
   brain, or Apple on this Mac, answers from it (turn/deepTools.ts). Offered only while his "Camera and screen" ability is on
   (host.ts), and to the paid brain only with "pictures and looks" on. */
export const LOOK_CAMERA_TOOL_NAME = 'look_camera', LOOK_SCREEN_TOOL_NAME = 'look_screen';
const visionTool = (on: readonly string[]) => domainTool('vision', `One picture, taken now for you to see, when ${him}'s question needs eyes. Call it instead of saying you cannot see; never on your own.`, {
  look_camera: 'him, what he wears or holds, his room or his desk ("fit check", "does this match?").',
  look_screen: 'how something on his screen looks: layout, colors, an image. For its text alone, read the window.' }, on, {
  what: { of: ['look_camera', 'look_screen'], field: str('What he wants you to check, in a few words.') } });
export const isLookTool = (name: string): boolean => name === LOOK_CAMERA_TOOL_NAME || name === LOOK_SCREEN_TOOL_NAME;
/* v6.8.8.9 s3 (D3.1): one tool for documents, offered only on a turn with a document in play (documents/inPlay.ts): she reads
   numbered parts and returns changes to parts; LocAI applies them to a new copy (scripts/locai-doc-service.mjs). She never
   writes out a whole file and never names a path. */
    /* v6.8.8.10 s1 (0.4). Cause (Ty's 12-20 Gemma edit: two `document` edit calls, both BAD_CHANGE): every field of a change was
       optional and undescribed, so a small model filled in names of its own. Each change now names its part (required) and
       says what each field is; harmless other names are read as these (documentChangesOf below, and the worker's clean_changes). */
const CHANGES: Field = { type: 'array', description: 'One change per part, as a list of objects (not text).', items: { type: 'object', required: ['part'], properties: {
  part: { type: 'number', description: 'The part\'s number, as LocAI numbered it.' },
  op: { type: 'string', enum: ['text', 'insert', 'remove'], description: 'text: replace it (the default). insert: add a part after it. remove: delete it.' },
  text: { type: 'string', description: 'For text and insert: the whole new text of the part.' },
  sheet: { type: 'string', description: 'A cell: its sheet.' }, cell: { type: 'string', description: 'A cell: its address, such as B3.' },
  value: { type: 'string', description: 'A cell: its new value.' }, formula: { type: 'string', description: 'A cell: its new formula.' } } } } as unknown as Field;   // lists, which the fields above have none of
const PARTS: Field = { type: 'array', description: 'The parts in order: kind heading, paragraph or bullet; in a deck slide, and kind title or paragraph; in a sheet sheet, cell and value or formula.',
  items: { type: 'object', properties: { kind: { type: 'string' }, text: { type: 'string' }, level: { type: 'number' }, slide: { type: 'number' }, sheet: { type: 'string' }, cell: { type: 'string' }, value: { type: 'string' }, formula: { type: 'string' } } } } as unknown as Field;
const DOC_ACTS: readonly string[] = Object.freeze(['doc_read', 'doc_edit', 'doc_create', 'doc_export']);
/* v6.8.8.13 s5 (Gate A): LocAI's own source, read by her (senses/locaiCode.ts). Offered only while his "Read LocAI's source code" is on, and to a
   paid brain only with "LocAI's own source code" on in what it may see. Up to four reads a turn (turn/deepTools.ts). */
export const LOCAI_CODE_TOOL_NAME = 'locai_code';
/** The id of what a locai_code call gave a turn, in its host data: there after every such call, read or not. */
export const LOCAI_CODE_ITEM = 'locai-code';
const filesTool = (on: readonly string[]) => domainTool('files', on.some(a => DOC_ACTS.includes(a)) ? `The file ${him} has open with you, shown as numbered parts, or a new one he asks for. Never write out a whole file.` : '', {
  doc_read: 'more of its parts, from the number you give (from).',
  doc_edit: 'only the parts that change (changes), each by its number, or a sheet cell by sheet and cell. LocAI writes a new copy and tells you its name.',
  doc_create: 'a new file of the format he wants, from a list of parts.',
  doc_export: 'a PDF of the open Word or Markdown file.',
  locai_code: `read LocAI's own source, when ${him} asks how you or LocAI work inside: search or outline first, then read_range the exact lines. Never guess a path or what code says; name the file and the line.` }, on, {
  from: { of: ['doc_read', 'locai_code'], field: num('First part, or first line.') }, to: { of: ['locai_code'], field: num('Last line, at most 160 on.') },
  changes: { of: ['doc_edit'], field: CHANGES }, format: { of: ['doc_create'], field: pick(['word', 'deck', 'sheet', 'markdown'], 'The kind of file.') },
  name: { of: ['doc_create'], field: str('The file name, without its extension.') }, parts: { of: ['doc_create'], field: PARTS },
  code_action: { of: ['locai_code'], field: pick(['search', 'outline', 'read_range']) }, query: { of: ['locai_code'], field: str('A symbol or a few keywords.') }, path: { of: ['locai_code'], field: str('The source file, as src/utils/tai/host.ts.') } });
/** locai_code alone: what a cloud brain is offered between two reads of a turn (turn/deepTools.ts). */
export const CODE_ONLY_TOOLS: readonly TurnTool[] = Object.freeze([filesTool(['locai_code'])!]);
  // v6.8.8.7 s5 (F3): "hold on" calls it; it is not answered in words.
  /* v6.8.8.9 s7 (Q1). Cause ("Actually, just the first thing." answered by calling wait): its description named only what it
     is for; a correction of what he asked is not a pause. */
const WAIT_TOOL = fn('wait', `${him} asks you to hold on, wait or give him a moment before he goes on: call this and say nothing. Never for a question, a correction or a change to what he asked.`);
export const DESKTOP_CONTEXT_TOOL_NAME = 'desktop_context';

/** What a turn's list is built from: his switches, this brain's sight, and what is in play. Everything absent is as it is by default. */
export interface SpineInputs {
  /** Operations his switches turn off (capabilities/capabilityCard.ts operationsOff): not offered, so they cost nothing. */ off?: ReadonlySet<string>;
  /** v6.8.8.8 s9 (H1.3): whether this brain may be given his screen's text. Off: the private cloud reads it for him instead. Default on. */ screen?: boolean;
  /** v6.8.8.11 s4 (Gate C): whether it may look her memory up (a paid brain: "her memory of you"). Default on. */ recall?: boolean;
  /** v6.8.8.11 s3 (A1): her camera and screen ability (a paid brain: "pictures and looks" too). Default off. */ vision?: boolean;
  /** v6.8.8.10 s2 (Gate A): the Desktop Bridge's kinds that are on. */ desktop?: readonly string[];
  /** His approved shortcuts. */ shortcuts?: ReadonlyArray<{ name: string }>;
  /** v6.8.8.9 s3 (D3.1): a document is in play. */ document?: boolean; /** v6.8.8.13 s5 (Gate A) */ code?: boolean;
  /** v6.8.8.10 s4 (B4) */ webErrands?: boolean;
  /** v6.8.8.9 s9 (S9): the Governor's model advice, behind its own switch. */ extra?: readonly TurnTool[];
}
/** The characters his shortcuts' names may take in the list (as before this build). */
export const SHORTCUT_NAMES_CHARS = 900;
/** The one list: every deep brain's tools this turn. The same inputs give the same list, word for word, so what was read
 *  ahead is what is sent. Pure. */
export function spineTools(o: SpineInputs = {}): TurnTool[] {
  const desktop = DESKTOP_KINDS_ALL.filter(k => o.desktop?.includes(k));
  // his shortcuts by their exact names, at most 20 and SHORTCUT_NAMES_CHARS together, so the list always fits the private cloud's limit
  let room = SHORTCUT_NAMES_CHARS; const shortcuts = (o.shortcuts ?? []).slice(0, 20).map(s => s.name).filter(n => (room -= n.length) >= 0 || ((room += n.length), false));
  const left: Readonly<Record<string, boolean>> = { read_window: o.screen !== false, private_cloud_reads_window: o.screen === false, recall_past: o.recall !== false, look_camera: !!o.vision, look_screen: !!o.vision,
    desktop_context: desktop.length > 0, run_shortcut: shortcuts.length > 0, document: !!o.document, locai_code: !!o.code };
  const on = (tool: string) => Object.entries(SPINE[tool]!).filter(([, op]) => left[op] !== false && !o.off?.has(op)).map(([action]) => action);
  return [webTool(on('web')), calendarTool(on('calendar')), remindersTool(on('reminders_timers')), macTool(on('mac_hands'), desktop, shortcuts), memoryTool(on('memory')),
    o.off?.has('start_errand') ? null : errandTool({ web: o.webErrands }), visionTool(on('vision')), filesTool(on('files')), WAIT_TOOL, ...(o.extra ?? [])].filter((t): t is TurnTool => !!t);
}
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
/** What each operation is as an act. Old saved turns hold these names, and a call is read into one of them (spine.ts operationOf). */
export const TOOL_ACT: Readonly<Record<string, TurnAct>> = Object.freeze({ look_up: 'look_up', read_calendar: 'calendar', remember: 'remember', start_errand: 'errand', answer_errand: 'errand', wait: 'wait',
  open_app: 'command', control_media: 'command', run_shortcut: 'command', set_timer: 'command', cancel_timer: 'command', time_left: 'command', /** P2 */ on_this_mac: 'command',
  /** v6.8.8.8 s3 (C3, C5) */ open_in_browser: 'command', add_event: 'command', add_reminder: 'command',
  /** v6.8.8.8 s9 (H1, H2): reading a window is answered from his screen; typing is a command */ read_window: 'answer', private_cloud_reads_window: 'answer', type_in_app: 'command', /** s10 (H1) */ press_in_app: 'command',
  /** v6.8.8.8 s1 (D3): working out a sum is answering him */ calculate: 'answer', /** v6.8.8.9 s9 (S9): the Governor's model advice, behind his switch */ model_advice: 'answer', /** v6.8.8.9 s3 (D3.1): a file changed or made */ document: 'command', /** v6.8.8.10 s2 (Gate A): what "this" is, read for her answer */ desktop_context: 'answer',
  /** v6.8.8.11 s3 (A1): one still, for her answer */ look_camera: 'answer', look_screen: 'answer', /** v6.8.8.11 s4 (Gate C) */ recall_past: 'answer', /** v6.8.8.13 s5 (Gate A) */ locai_code: 'answer' });
const actOf = (operation: string | null): TurnAct | undefined => (operation !== null && Object.prototype.hasOwnProperty.call(TOOL_ACT, operation) ? TOOL_ACT[operation] : undefined);
/** Whether a name a brain called is one LocAI knows: a tool of the list, or an operation's own. Pure. */
export const knownCall = (name: string): boolean => isSpineTool(name) || actOf(name) !== undefined;

/* ── The rule beside the tools ──
   v6.9.1 s1 (Gate B). Cause: the rule had grown to 1,900 characters, with a line more for W1, W2, the desktop, a look, recall and
   the code, each saying again what its tool says. What is left here is only what no single tool can say. */
export const SPINE_RULE = `Use a tool only when it is needed; otherwise answer ${him} in words. A question never sets, opens, plays, keeps or books anything. When a tool is needed, call it now instead of offering to. LocAI runs what you call and tells you what happened; if it could not, that was true for that moment only. When he asks for two things at once, call both, in his order. When he asks again for something done earlier in this conversation, it is a new request: call its tool again.`;
/** The tools' rule, then the Capability Card when there is one: the same text for the same switches, so it is part of what is
 *  read ahead (qwenResponder.ts stableStart). Pure. */
export const spineRule = (card = ''): string => (card ? `${SPINE_RULE}\n\n${card}` : SPINE_RULE);
/** Whether a list offers her look, recall, the desktop or LocAI's source. Pure. */
export const offersLook = (tools?: readonly unknown[]): boolean => offersOperation(tools, 'look_camera') || offersOperation(tools, 'look_screen');
export const offersRecall = (tools?: readonly unknown[]): boolean => offersOperation(tools, 'recall_past');
export const offersDesktop = (tools?: readonly unknown[]): boolean => offersOperation(tools, 'desktop_context');
export const offersLocaiCode = (tools?: readonly unknown[]): boolean => offersOperation(tools, 'locai_code');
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
/** The candidate's act: the first thing it called that LocAI knows, or `answer` when it called none. Pure. */
export function actOfToolCalls(calls: ReadonlyArray<{ name: string; arguments?: string }>): TurnAct {
  for (const c of calls) {
    const a = typeof c?.name === 'string' ? actOf(readCall(c).name) : undefined;
    if (a) return a;
  }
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
