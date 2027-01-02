// ── turn/deepTools.ts (v6.8.8.7 session 2, Gate T2) — LocAI runs what the deep brain called (live for the paid model since s5 L1) ──
// v6.9.1 s1 (Gate A1): what she calls are the nine tools of the one list (turn/tools.ts), each with an action; `asOperations`
// below reads every call into the operation it is (turn/spine.ts) before anything else here sees it. The names below (look_up,
// read_calendar, control_media, …) are those operations', and `route.deepTool` records them.
// With LIVE_DEEP_TOOLS on (router/intents.ts; on for the paid model since s5 L1, off for the private cloud), a turn the deep brain answers carries the
// five tools of turn/tools.ts. What it calls is the reading of the turn, and LocAI runs it through what already exists:
//   look_up(query)       the web lookup with the model's own query (browser/webLookup.ts lookUp: the query writer is not
//                        asked, one call fewer); its answer from the pages is the second call, through the same seat;
//   read_calendar(from,to) the host-first calendar read for those days (senses/hostFirst.ts), answered from that read
//                        under the date guard;
//   remember(fact)       the in-turn keep (memory/keepTold.ts keepThisTurn): shown in TIA › Memory, correctable on his next
//                        turn as today;
//   start_errand(request) errands/errand.ts: what waits for his answer first, then something new; its line is LocAI's, host-marked;
//   wait()               her hold line (floor/holdLine.ts).
//   calculate(expression) v6.8.8.8 s1 (D3): LocAI works the sum out exactly (turn/calculate.ts, no eval) and hands the result
//                        back; the seat says it (a second call, as a look-up's answer is), never her own arithmetic.
// If the model's turn has words and a tool call, her words are the reply and no second call is made, unless the result
// has to be said (a lookup, the calendar). One tool is run per turn: the first of the five it called (turn/tools.ts
// actOfToolCalls), the others are recorded, not run. Cloud Pro and Qwen take no tools.
// v6.8.8.7 s5 (F6): when the first is a Mac command (open an app, media, a timer, a shortcut), up to two Mac commands it
// called run, in the order called, each through the dispatcher with its own pill, said in one marked line
// (mac/commands.ts runMacCommands); any other call is recorded as not run (`deepTool.notRun`).
// v6.8.8.7 s5 (F4), v6.9 s6 (A1): start_errand is also his answer to the question an errand waits on; `answer_errand` is read from old records only.
// v6.8.8.7 s5 (F9): remember carries his explicit ask to the keeper; a keep not kept gets LocAI's own line saying why (at
// the reply's end, host-marked), and the same fact is not carried to the keeper again in that conversation. (F10): wait
// always sets the hold, with or without her words.
import { withDocumentWork, type DocumentWorkOp } from '../documents/docWorkSignal';   // v6.8.8.10 s5 (Gate C2)
import type { TaiResponder, TaiResponderContext } from '../responder';
import type { TaiTurnRoute } from '../sessionProtocol';
import { knownCall, documentCallChanges, documentArgKeys, RECALL_PAST_TOOL_NAME, DESKTOP_CONTEXT_TOOL_NAME, LOCAI_CODE_TOOL_NAME, LOCAI_CODE_ITEM, CODE_ONLY_TOOLS, isLookTool, LOOK_CAMERA_TOOL_NAME } from './tools';
import { isSpineTool, offersOperation, operationOf } from './spine';   // v6.9.1 s1 (Gate A1)
import { readLocaiCode, LOCAI_CODE_READS, LOCAI_CODE_TURN_CHARS, type LocaiCodeResult } from '../senses/locaiCode';   // v6.8.8.13 s5 (Gate A)
import { directLook } from '../senses/lookDirect';   // v6.8.8.11 s3 (A1)
import { discardCapture } from '../senses/look';
import { noteLookOnTurn } from '../capabilities/actionState';
import { DESKTOP_KINDS, desktopKindsOn, readDesktop, type DesktopKind } from '../senses/desktopBridge';   // v6.8.8.10 s2 (Gate A)
import { lookUp, freshQuery } from '../browser/webLookup';
import { rangeOfDays, hostReadCalendarDays, answerFromHostRead, HOST_READ_FAILED } from '../senses/hostFirst';
import type { HybridSenses } from '../senses/senseContext';
import { keepThisTurn, askedBefore, noteAsked, notKeptLine } from '../memory/keepTold';
import { startErrand, errandHooks } from '../errands/errand';
import { sayHold } from '../floor/holdLine';
import { seatPhraser } from '../mac/herWords';   // v6.8.8.9 s7 (Gate N)
import { playerInUse, runMacCommands, runMacSteps, sayMacSteps, askHerFor, sayHersOrLocai, curableStep, cureLine, triedLine, MAC_CHAIN_MAX, cleanAppName, MEDIA_APPS, MEDIA_ACTIONS, type MacCommand, type MediaApp, type MediaAction } from '../mac/commands';
import { timerLength, timerLabel, playWhat, engineName, absentValue, wholeBrowserCommands, PLAY_KINDS, BROWSER_ACTIONS, type BrowserAction, type PlayKind } from '../mac/macCommand';
import { browserNamesNow } from '../mac/browsers';
import { calculate } from './calculate';
import { recallPast, RECALL_FOUND_NOTE, RECALL_EMPTY_NOTE, RECALL_EMPTY_SAID, RECALL_OFF_NOTE, RECALL_OFF_SAID, RECALL_FAILED_NOTE, RECALL_FAILED_SAID, RECALL_READ_SAID, type RecallLane } from '../memory/recallPast';   // v6.8.8.11 s4 (Gate C)
import { readWindow, screenInstruction, screenData } from '../hands/appHands';
import { teacherSeat } from '../teacher/seat';
import { docCall, readDocumentPage, documentDoneLine, documentSaidLine, cannotChange, cannotChangeLine, PDF_OFFER_LINE, pdfPartsEdited, pdfCopyDoneLine, documentDrafted, type DocumentResult } from '../documents/inPlay';   // v6.8.8.9 s3 (D3)
import { askDocumentsFolder, documentsFolderFor, askNewWordCopy, askPdfCopy } from '../documents/writeAsk';   // v6.8.8.9 s4 (D2); s8 (0.5)
import { whileWorking } from '../hands/events';   // v6.8.8.9 s4 (D5)
import { replayRunning } from '../telemetry/replayGate';   // v6.8.8.9 s8 (0.3)
import { endsAsQuestion, groundCheck } from '../router/commandRead';   // v6.8.8.9 s9 (0.3)
import { repeatsEvery, timerRepeats } from '../senses/reminderDraft';   // v6.9 s5 (B1)
import { noteTurnDoing, type TurnDoing } from '../floor/turnFloor';   // v6.9 s7 (B2)
import { runGovernorAdvice, GOVERNOR_ADVICE_TOOL_NAME, GOVERNOR_OFF_NOTE } from '../capabilities/governorAdvice';   // v6.8.8.9 s9 (S9)

/** v6.9 s6 (A1): told to her when her errand tool was called and LocAI read no errand in his message. */
export const ERRAND_NOT_READ_NOTE = 'LocAI looked for an errand it can do in his message and found none: nothing was started, booked or changed. Say so only if he asked for one, and ask what he wants done and for which days; otherwise just answer him.';
/** Said when she then says nothing. */
export const ERRAND_NOT_READ_LINE = 'I couldn’t tell what errand you want from that. What would you like me to do, and for which days?';
export interface DeepToolCall { id: string; name: string; arguments: string }
export interface DeepToolDeps {
  lookUp?: typeof lookUp; readCalendar?: typeof hostReadCalendarDays; answerFromRead?: typeof answerFromHostRead; senses?: HybridSenses;
  keep?: typeof keepThisTurn; startErrand?: typeof startErrand; hold?: typeof sayHold; now?: () => Date;
  /** v6.8.8.9 s9 (S9): what the Governor's model advice reads (the host's evidence context), and its runner (tests) */ evidence?: () => import('../../governor/evidence').EvidenceContext; governorAdvice?: typeof runGovernorAdvice;
  /** v6.8.8.10 s2 (Gate A): the Desktop Bridge's read and which kinds are on (tests) */ readDesktop?: typeof readDesktop; desktopOn?: () => DesktopKind[];
  /** v6.8.8.7 s4 (H), s5 (F6): her Mac commands (mac/commands.ts runMacCommands: the dispatcher, each pill, LocAI's line). */ mac?: typeof runMacCommands;
  /** v6.8.8.9 s6 (H2): the same steps run without being said (mac/commands.ts runMacSteps), so a refusal she can cure goes back to her first. */ macSteps?: typeof runMacSteps;
  /** v6.8.8.7 s5 (F4): the errand's own read of his answer (errands/errand.ts errandHooks.revise). */ reviseErrand?: (text: string, ctx: TaiResponderContext) => Promise<string | null>;
  /** v6.9.1 s1 (A1): the player in use now (default mac/commands.ts playerInUse). */ playerInUse?: typeof playerInUse;
  /** v6.8.8.8 s6 (T3): the browsers on this Mac (default mac/browsers.ts browserNamesNow). */ browsers?: () => readonly string[];
  /** v6.8.8.8 s9 (H1): the window read (default hands/appHands.ts readWindow), and the private cloud's responder that answers
   *  from it when the paid brain may not see his screen (default teacher/seat.ts teacherSeat().pcc). */ readWindow?: typeof readWindow; privateSeat?: () => TaiResponder | null;
  /** v6.8.8.9 s3 (D3): the launcher's document service and a page of parts (defaults documents/inPlay.ts). */ docCall?: typeof docCall; readPage?: typeof readDocumentPage;
  /** v6.8.8.9 s4 (D2): the folder the card offers, and the card that approves it (defaults documents/writeAsk.ts). */ folderFor?: typeof documentsFolderFor; askFolder?: typeof askDocumentsFolder;
  /** v6.8.8.11 s4 (Gate C): the look into her memory (default memory/recallPast.ts). */ recallPast?: typeof recallPast;
  /** v6.8.8.13 s5 (Gate A): one read of LocAI's own source (default senses/locaiCode.ts). */ locaiCode?: typeof readLocaiCode;
  /** v6.8.8.9 s8 (0.3): is a conversation replay running (telemetry/replayGate.ts): a document is never written during one. */ replay?: () => boolean;
  /** v6.8.8.9 s8 (0.5): the card offering a new Word file for a file LocAI cannot change (default documents/writeAsk.ts askNewWordCopy). */ askNewCopy?: typeof askNewWordCopy;
  /** v6.8.8.11 s3 (A1): the one direct look, and letting its single-use picture go (defaults senses/lookDirect.ts, senses/look.ts). */ directLook?: typeof directLook; discardLook?: typeof discardCapture;
  /** v6.8.8.9 s9 (0.5): the card offering a Word copy and a new PDF for a PDF edit (default documents/writeAsk.ts askPdfCopy). */ askPdfCopy?: typeof askPdfCopy;
}
/** s8 (0.3): LocAI's line for a document write during a replay (nothing written, no card). */
export const replayDocumentLine = (op: 'edit' | 'create' | 'export') => `Nothing is written on this Mac during a replay. This would have ${op === 'create' ? 'made a new file' : op === 'export' ? 'written a PDF copy' : 'written a changed copy of the file'}.`;
/** v6.8.8.11 s3 (A1): LocAI's lines for a look her tool asked for: during a replay, and when it was taken and she said nothing of it. */
export const REPLAY_LOOK_LINE = 'Nothing is captured during a replay.';
export const LOOKED_NO_ANSWER_LINE = "I took the picture, but I couldn't make an answer from it. Ask me again?";
/** v6.8.8.9 s4 (D1): after LocAI said what it did to the file, she may add one sentence of her own: what she is told. */
export const documentAddLine = (said: string) => `LocAI has just told Ty: "${said}" You may add one short sentence of your own, or nothing. Do not repeat it, and do not say anything was done to the file beyond it.`;
/** D1: her one sentence (the first; at most 200 characters). Pure. */
export function firstSentence(text: string): string { const t = text.trim(), m = /^[\s\S]*?[.!?]["”’)]*(?=\s|$)/.exec(t); return (m ? m[0] : t).slice(0, 200).trim(); }
/** v6.8.8.7 s5 (F9): the seat's line when the keeper did not keep it, and on a later turn that carries the same fact again. */
const NOT_KEPT_LINE = 'Ty told you something to keep, and it was not kept. LocAI says why right after you. Do not say you kept it; answer him briefly.';
const KEPT_BEFORE_LINE = "You already kept this in Ty's Memory earlier in this conversation. Say in a few words that you have it, then answer anything else he said.";
/** v6.8.8.8 s1 (D3): what the seat is handed after her calculate call. */
export const calculatedLine = (expression: string, result: string) => `LocAI worked out ${expression} exactly: it is ${result}. Give Ty this result; do not work it out again yourself.`;
export const NOT_CALCULATED_LINE = 'LocAI could not work that out as arithmetic. Do not give a number you worked out yourself; say plainly that you could not calculate it, and what you would need.';
/** v6.8.8.8 s3 (A1): what the seat is handed after her look-up read no page. */
/* v6.8.8.8 s10 (A5). Ty's run of 12-13: when no page could be read she answered from what she knew and then spoke of pages
   she could not read. The search is LocAI's affair: she is told only to answer, in one positive line (LOOK_UP_RULE is
   unchanged in this build). */
export const UNREAD_LINE = 'Answer Ty directly from what you know.';
const NOT_KEPT_BEFORE_LINE = 'Ty asked you to keep this earlier in this conversation; it was not kept, and LocAI told him why. Do not say you kept it and do not offer to try again; answer anything else he said briefly.';
/** v6.8.8.9 s2 (C2): LocAI's own spoken line for a keep when the seat said nothing (house rule 4: only what the keeper did). */
export const keptSaidLine = (outcome: string): string => outcome === 'already' ? 'That is already in your Memory.' : outcome === 'corrected' ? 'Your Memory is corrected.' : outcome === 'removed' ? 'That is out of your Memory now.' : 'Kept in your Memory.';
export const NOT_CALCULATED_SAID = 'I could not work that out as arithmetic.';
/** v6.8.8.9 s2 (C3): `rest` without the sentences already said in `words` (case, spaces and quote marks aside). Pure. */
/** C3: a sentence as a repeat is recognised (case, quote marks, spaces and marks aside). Pure. */
export const repeatKey = (x: string) => x.toLowerCase().replace(/[“”"‘’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function withoutRepeats(words: string, rest: string): string {
  const before = new Set(String(words ?? '').split(/(?<=[.!?])\s+/).map(repeatKey).filter(Boolean));
  if (!before.size) return rest;
  return String(rest ?? '').split(/(?<=[.!?])\s+/).filter(x => !before.has(repeatKey(x))).join(' ').trim();
}
/** v6.8.8.7 s5 (F6): the tools that are Mac commands. */
export const MAC_COMMAND_TOOLS: ReadonlySet<string> = new Set(['open_app', 'control_media', 'run_shortcut', 'set_timer', 'cancel_timer', 'time_left', /** v6.8.8.8 s2 (P2) */ 'on_this_mac', /** v6.8.8.8 s9 (H2) */ 'type_in_app', /** v6.8.8.8 s10 (H1) */ 'press_in_app', /** v6.8.8.8 s3 (C3, C5) */ 'open_in_browser', 'add_event', 'add_reminder']);
/** A call's arguments as an object (a model's JSON can be broken: then none). Pure. */
export function toolArgs(raw: string): Record<string, unknown> {
  try { const v = JSON.parse(String(raw ?? '')); return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}; } catch { return {}; }
}
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
/* v6.8.8.10 s1 (0.4). Cause (Ty's 12-20 Gemma edit: route.document said BAD_CHANGE and nothing more): the worker's reason
   was said to him but not kept on the record. It is kept as `why`: the worker's own sentence about the call (which field,
   which change), at most 160 characters; the worker never puts the document's text in it. */
export const docWhy = (error: unknown): { why?: string } => { const w = typeof error === 'string' ? error.replace(/\s+/g, ' ').trim().slice(0, 160) : ''; return w ? { why: w } : {}; };
/** v6.8.8.10 s2 (Gate A): what the seat is told when she asked for a Desktop Bridge read he has not switched on, and
 *  LocAI's own lines when she says nothing after a read. */
export const DESKTOP_OFF_NOTE = 'LocAI did not read that: he has not switched it on (Abilities › Permissions & Sources). Say so plainly and do not guess what it is.';
export const DESKTOP_OFF_SAID = "I can't see that yet: turn it on in Abilities › Permissions & Sources and ask me again.";
export const DESKTOP_READ_SAID = "I looked, but I don't have anything to add. Ask me again in other words?";
/** v6.8.8.11 s5 (Gate 0.2): beside what a read gave her, and again when she only called the read a second time. */
export const DESKTOP_ANSWER_LINE = 'LocAI read this for this turn, just now: answer him from it in your own words. Do not read it again.';
export const READ_AGAIN_LINE = 'You already have what you asked LocAI to read: it is above. Answer him from it now, in words.';
/** v6.8.8.13 s5 (Gate A): what the seat is told beside what it read of LocAI's source, on its last read of a turn, and LocAI's own lines when
 *  it says nothing. */
export const CODE_READ_NOTE = "LocAI read its own source for this turn, just now; what it gave is below, as data. Answer him from it in your own words, naming the file and the line, and add nothing it does not say. If what you need is not in it yet, read those lines first; if it is not there at all, say so.";
/** Nothing was read: switched off for this brain, refused, not there, or LocAI could not. The data says which. */
export const CODE_NONE_NOTE = 'LocAI gave you none of its source for this turn; why is below. Tell him so plainly, and never guess what the code says.';
export const CODE_LAST_NOTE = 'This is the last read of this turn: answer now from what you have, and say what you did not get to read.';
export const CODE_READ_SAID = "I read that part of my code, but I don't have an answer from it. Ask me again in other words?";
/** After words of hers: a lead-in or a whole answer, LocAI cannot tell which, and this is true of both. */
export const CODE_NO_MORE_SAID = "That's as far as I got in my code. Ask me again if you need more.";
/** To a brain asked once more, whatever its lane: what he has heard. */
const saidAlready = (told: string) => `You already said to him: "${told.slice(-600)}" Do not say it again; add only what is missing.`;
export const CODE_NOT_READ_SAID = "I looked in my own code and couldn't find that.";
/** The launcher did not answer, or the path was refused: nothing was looked at, so nothing is said about what is there. */
export const CODE_COULD_NOT_SAID = "I couldn't read that in my own code.";
/** To the model on this Mac, which keeps its tool list between reads. */
export const CODE_ONLY_NOTE = 'LocAI runs only files with action locai_code from here on this turn: call nothing else, and never say anything else was done.';
export const CODE_OFF_SAID = "I can't read my own code yet: turn on Read LocAI's source code in Abilities › Permissions & Sources and ask me again.";
export const DESKTOP_NOT_READ_SAID = "I couldn't read that on your Mac just now.";
/* v6.8.8.9 s8 (0.3), moved here in v6.8.8.10 s1 (0.3): LocAI's own line when a turn would end with no words (brains/deepSeat.ts re-exports it). */
export const NO_WORDS_LINE = "I don't have an answer for that. Say it another way and I'll try again.";
/** v6.9.1 s1 (A1): LocAI's own line when a call of hers could not be read and nothing was done, and what she is told of it. */
export const NOT_READ_LINE = "I didn't do anything just now: I couldn't make out what to run. Say it once more?";
export const NOT_READ_NOTE = 'LocAI could not read the tool call you made: nothing was run, opened, set, kept or changed. If he asked for something to be done, say plainly that it was not done and ask him to say it once more; otherwise just answer him.';
/** The call LocAI runs: the first one it knows (a tool of the list, or an operation by its own name). Pure. */
export const firstKnownCall = (calls: readonly DeepToolCall[]): DeepToolCall | null => calls.find(c => knownCall(asOperation(c).name)) ?? null;
/** v6.9.1 s1 (A1): a brain's call as the operation it is. `tool`: the tool it came by; `read`: LocAI read its action from its
 *  details; `unread`: it named no action LocAI can tell (then `name` is the tool's own), and why. */
export interface OperationCall extends DeepToolCall { tool?: string; read?: boolean; unread?: string }
export function asOperation(c: DeepToolCall): OperationCall {
  const r = operationOf(c.name, toolArgs(c.arguments));
  if (r.tool === r.operation) return isSpineTool(c.name) ? { ...c, tool: c.name } : c;   // `wait`; an operation by its own name; or a name LocAI does not know
  return r.operation === null ? { ...c, tool: r.tool, unread: r.why ?? 'no action' } : { ...c, name: r.operation, arguments: JSON.stringify(r.args), tool: r.tool, ...(r.read ? { read: true } : {}) };
}

/** v6.9 session 7 (B2): what she is doing while a tool of hers runs, for whoever is waiting. A search, an errand and a document say it themselves, step by step. */
const TOOL_DOING: Readonly<Record<string, readonly [TurnDoing, string?]>> = Object.freeze({ read_calendar: ['calendar'], look_camera: ['looking'], look_screen: ['looking', 'Looking at your screen…'], read_window: ['looking', 'Reading your screen…'], private_cloud_reads_window: ['looking', 'Reading your screen…'],
  [RECALL_PAST_TOOL_NAME]: ['working', 'Looking back at what we said…'], [DESKTOP_CONTEXT_TOOL_NAME]: ['working', 'Looking at what you have open…'], [LOCAI_CODE_TOOL_NAME]: ['working', 'Reading LocAI’s code…'] });

/**
 * Run the deep brain's tool call for this turn and return the reply. `words` is what the model already said in the same
 * turn (already shown and spoken); `seat` is the private cloud's own responder, asked again only when the result has to be
 * said (with tools off: the second call never calls a tool).
 */
export async function runDeepTool(o: { text: string; words: string; calls: readonly DeepToolCall[]; context: TaiResponderContext; seat: TaiResponder; deps?: DeepToolDeps;
  /** v6.8.8.11 s4 (Gate C): which brain called: a paid one (a realtime voice counts as one) is given her memory only while it may see
   *  it, and never the private parts of it. Default: the model on this Mac. */ lane?: RecallLane;
  /** v6.8.8.9 s3 (A3): the seat is asked again with the same tools in its prompt (the local seat); a call it makes there is not run. */ keepTools?: boolean }): Promise<string> {
  const { text, words, context } = o, d = o.deps ?? {};
  /* v6.9.1 s1 (A1): every call as its operation. A window this brain may not see is read for it by the private cloud, whichever of the two
     names it wrote. The one run is the first LocAI can read; one it cannot is never run, and never the reason another is not. */
  const offers = (op: string) => offersOperation(context.turnTools?.tools, op), forCloud = offers('private_cloud_reads_window') && !offers('read_window');
  const calls: readonly OperationCall[] = o.calls.map(asOperation).map(c => (forCloud && c.name === 'read_window' ? { ...c, name: 'private_cloud_reads_window' } : c));
  const ranCall = calls.find(c => !c.unread && knownCall(c.name)) ?? null;
  const by = ranCall?.tool ? { tool: ranCall.tool, ...(ranCall.read ? { actionRead: true as const } : {}) } : {};   // on every record of the call: a later one replaces the one before it
  const route = (r: Partial<TaiTurnRoute>) => context.onRoute?.({ answeredBy: 'qwen', ...r, ...(r.deepTool ? { deepTool: { ...r.deepTool, ...by } } : {}) } as TaiTurnRoute);
  const called = calls.map(c => c.name.slice(0, 40)).slice(0, 4);
  /* v6.8.8.9 s2 (C3): the answer after a call is told what she already said on this turn (`saidThisTurn`; only the local
     seat's request carries it, qwenResponder.ts), and a sentence of hers already said is not said again (any seat). */
  /* C3: the answer after a call streams too, so a sentence she already said is held back as it streams (sentence by sentence;
     the rest after the seat's answer ends), not only from the text returned. */
  const before = new Set(String(words ?? '').split(/(?<=[.!?])\s+/).map(repeatKey).filter(Boolean)), streamOut = context.onText;
  let held = '', first = true;
  const emit = (x: string) => { if (!x) return; if (first && words && !/\s$/.test(words) && !/^\s/.test(x)) x = ` ${x}`; first = false; streamOut?.(x); };
  const filtered = before.size && streamOut ? (dlt: string) => {
    held += dlt;
    for (let m = /[.!?]["”’)]*\s+/.exec(held); m; m = /[.!?]["”’)]*\s+/.exec(held)) { const cut = m.index + m[0].length, s = held.slice(0, cut); held = held.slice(cut); if (!before.has(repeatKey(s))) emit(s); }
  } : streamOut;
  const flushHeld = () => { if (held) { const s = held; held = ''; if (!before.has(repeatKey(s))) emit(s); } };
  const seat: TaiResponder = Object.create(o.seat);
  seat.respond = async (t: string, c: TaiResponderContext) => { try { return await o.seat.respond(t, c); } finally { flushHeld(); if (afterCalls.length) route({ afterToolCalls: afterCalls.slice(0, 4) }); } };
  /* v6.8.8.9 s3 (A3). Cause (Ty's export of 12-14, turn 3: after a look-up, `toolsSame` false, nothing cached, 10,683 ms for
     2,575 tokens): the answer after a call was asked with no tools, and the tools render at the very start of the local
     seat's prompt, so everything after them was read again. For the local seat the answer after any tool is asked with the
     same tools as the turn before it; a call she makes there is recorded on the route (`afterToolCalls`) and LocAI does not run it.
     The private cloud's and the paid brain's answers after a call are asked with no tools, as before. */
  const afterCalls: string[] = [];
  const keptTools = o.keepTools && context.turnTools ? { ...context.turnTools, onCall: (c: DeepToolCall) => { afterCalls.push(asOperation(c).name.slice(0, 40)); } } : undefined;
  /* v6.8.8.11 s5 (Gate 0.2). Cause (Ty's 12-22 Qwen turn: desktop_context read his tab, then "I looked, but I don't have anything
     to add"): the answer after a read is asked with the same tools (above), and she called the read again and said nothing; that
     call is not run, so the turn ended with no answer to data LocAI had. The seat that answers from what LocAI read is
     `reading`: when all it gives is another call, it is asked once more with no tools, the same data, and told it has it. */
  const reading: TaiResponder = Object.create(seat);
  reading.respond = async (t: string, c: TaiResponderContext) => {
    const n = afterCalls.length, out = await seat.respond(t, c);
    if (out.trim() || afterCalls.length === n || !c.turnTools || context.signal?.aborted) return out;
    route({ afterToolAgain: true });
    return seat.respond(t, { ...c, turnTools: undefined, hostRead: [c.hostRead, READ_AGAIN_LINE].filter(Boolean).join('\n') });
  };
  const args = toolArgs(ranCall?.arguments ?? ''), again: TaiResponderContext = { ...context, turnTools: keptTools, cloudAuto: undefined, afterTool: true, ...(words.trim() ? { saidThisTurn: words.trim().slice(0, 600) } : {}), ...(filtered ? { onText: filtered } : {}) };   // v6.8.8.9 s1 Gate C: `afterTool` marks the answer after a call
  const said = (rest: string) => { const r = withoutRepeats(words, rest); return words && r ? `${words} ${r}` : words || r; };
  /* v6.8.8.9 s2 (C2). Cause (Ty's replay of 12-14 under Qwen, a4: remember ran and the reply was empty): when the seat was
     asked again after a tool that ran and said nothing (or its answer failed), the turn ended without a spoken line. Now
     LocAI's own line for that tool is the reply, marked as LocAI's. */
  const orLine = async (asked: Promise<string>, line: string, why: string): Promise<string> => {
    const out = await asked.catch(e => { if (context.signal?.aborted || (e as Error)?.name === 'AbortError') throw e; return ''; });
    if (out.trim()) return out;
    context.onRoute?.({ answeredBy: 'none', host: { kind: 'status', ...(words ? { tailChars: line.length + 1 } : { whole: true }) }, reason: `${why} LocAI said its own line (C2).` } as TaiTurnRoute);
    context.onText?.(words ? ` ${line}` : line);
    return line;
  };
  /* v6.9.1 s1 (A1): a call that names no act LocAI can tell (an action it does not have, none at all, a tool nobody offered) is not guessed
     at and not passed over: nothing ran, the record says why, and he is told. Words she said beside it ("Opening Safari.") stand with
     LocAI's own line after them, unless they ask him for what was missing ("Which app?"); with none she is asked once more, without tools,
     knowing that nothing was done. */
  const nothingRan = async (why: string): Promise<string> => {
    if (!words.trim()) return orLine(seat.respond(text, { ...again, turnTools: undefined, tried: NOT_READ_NOTE }), NOT_READ_LINE, why);
    if (endsAsQuestion(words)) return words;
    context.onRoute?.({ answeredBy: 'none', host: { kind: 'status', tailChars: NOT_READ_LINE.length + 1 }, reason: why } as TaiTurnRoute);
    context.onText?.(` ${NOT_READ_LINE}`);
    return `${words} ${NOT_READ_LINE}`;
  };
  const call = ranCall;
  if (!call) {
    // a name that is none of her tools beside an answer of hers asked for nothing LocAI could have done: her words stand, as before
    if (words.trim() && !calls.some(c => c.unread)) { route({ deepTool: { called, ran: null } }); return words; }
    route({ deepTool: { called, ran: null, outcome: 'unread', notRun: called, notRunWhy: calls.slice(0, 4).map(c => ({ name: c.name.slice(0, 40), why: (c.unread ?? 'not one of her tools').slice(0, 200) })) } } as Partial<TaiTurnRoute>);
    return nothingRan('Her call named nothing LocAI could run: nothing was done, and LocAI said so.');
  }
  { const doing = TOOL_DOING[call.name]; if (doing) noteTurnDoing(context.currentTurnId, ...doing); }   // v6.9 s7 (B2): told until her answer begins
  /* v6.8.8.9 s3 (D3): her document tool. LocAI applies what she asked to the document in play (never a path she names)
     through the launcher's document service.
     v6.8.8.9 s4 (D1). Cause (Ty's first try of 12-14: a refused write became "Let me shorten it."): every result went back
     to the brain and LocAI's own line was used only when she said nothing. A result is LocAI's to say. A failure: LocAI's
     line is the reply, and the brain is not asked again. A success: LocAI's line and the card are the reply; she may add
     one sentence (asked only when she said nothing before her call; her sentence comes first, LocAI's line ends the reply).
     (D2) Writing switched off: LocAI says what is needed in one line and shows the card that approves a folder; his yes runs
     the same operation, his no writes nothing. (D5) While an operation runs her working look shows, with its caption. */
  if (call.name === 'document') return said(await runDocument(args, call.name));
  async function runDocument(a: Record<string, unknown>, name: string): Promise<string> {
    const kind = String(a.kind ?? '').trim().toLowerCase(), doc = context.document?.inPlay ?? null, conversation = context.sessionId;
    let spoken = '';
    /** LocAI's line, said now and marked as LocAI's at the reply's end (or the whole reply when she said nothing). */
    const sayLine = (line: string, why: string) => {
      const before = words + spoken;
      spoken += before ? ` ${line}` : line;
      // Its own tail only: a seat may have said a lead of its own before this tool ran ("… is answering."), which is not LocAI's line.
      context.onRoute?.({ answeredBy: 'none', host: { kind: 'status', tailChars: line.length + (before ? 1 : 0) }, reason: why } as TaiTurnRoute);
      context.onText?.(before ? ` ${line}` : line);
    };
    const fail = (code: string, error: string, why: string) => { sayLine(documentSaidLine(code, error), why); return spoken.trim(); };
    // v6.8.8.10 s5 (Gate C2): each operation that runs is document work (documents/docWorkSignal.ts), her Document work look on
    // while it runs and off in its `finally`.
    const work = <T,>(caption: string, f: () => Promise<T>, op: DocumentWorkOp) => whileWorking(`document:${context.currentTurnId ?? 'turn'}`, caption, () => withDocumentWork(op, f));
    if (kind === 'read' && doc) {
      const p = await work(`Reading ${doc.name}`, () => (d.readPage ?? readDocumentPage)(doc, conversation, Math.max(1, Math.round(Number(a.from) || 1)), context.signal), 'read');
      route({ deepTool: { called, ran: name, outcome: 'page' in p ? 'read' : `not-read-${p.code}`.slice(0, 40) }, document: { op: 'read', ok: 'page' in p, ...('page' in p ? {} : { code: p.code, ...docWhy(p.error) }) } } as Partial<TaiTurnRoute>);
      return 'page' in p ? seat.respond(text, { ...again, document: { inPlay: doc, page: p.page } }) : fail(p.code, p.error, 'Her document read failed: LocAI said so (D1).');
    }
    let op: 'edit' | 'create' | 'export' | null = kind === 'edit' || kind === 'create' || kind === 'export' ? kind : null;
    if (!op || (op !== 'create' && !doc)) {
      route({ deepTool: { called, ran: null, outcome: op ? 'no-document' : 'unknown-kind' } });
      return fail('NO_DOCUMENT', '', 'Her document call had nothing to apply to: LocAI said so (D1).');
    }
    // s8 (0.3): during a replay nothing is written and no folder card is shown; the row says what would have run.
    if ((d.replay ?? replayRunning)()) {
      route({ deepTool: { called, ran: name, outcome: 'replay-not-run' }, document: { op, ok: false, code: 'REPLAY' } } as Partial<TaiTurnRoute>);
      sayLine(replayDocumentLine(op), 'A document write during a replay: nothing was written (0.3).');
      return spoken.trim();
    }
    /* s8 (0.5): the kind first. An edit of a file LocAI cannot change is refused before any card, in LocAI's words, with the
       offer of her rewritten lines in a new Word file; his yes on that card makes it (the `create` op, then as any create). */
    let newCopy: { name: string; parts: Array<{ kind: 'paragraph'; text: string }> } | null = null;
    const cannot = op === 'edit' && doc ? cannotChange(doc.path) : null;
    /* v6.8.8.9 s9 (0.5): a PDF edit. LocAI offers the whole path in one line and one card; on his yes the PDF's text is copied
       into a Word file with the change made (create), and a new PDF is saved from it (export): one folder card at most. */
    if (cannot === 'pdf') {
      const changes = documentCallChanges(a).map(c => { const x = (c && typeof c === 'object' ? c : {}) as { op?: unknown; part?: unknown; text?: unknown }; return { op: x.op === 'insert' || x.op === 'remove' ? String(x.op) : 'text', part: Math.round(Number(x.part) || 0), ...(typeof x.text === 'string' ? { text: x.text.slice(0, 20_000) } : {}) }; });
      sayLine(PDF_OFFER_LINE, 'A PDF edit: LocAI offered a Word copy with the change and a new PDF from it (0.5).');
      const offer = changes.length ? await (d.askPdfCopy ?? askPdfCopy)({ doc: doc!, changes, ...(context.signal ? { signal: context.signal } : {}) }) : { approved: false, name: '' };
      if (!offer.approved) {
        route({ deepTool: { called, ran: name, outcome: 'cannot-change-pdf' }, document: { op: 'edit', ok: false, code: 'PDF_READ_IN_PAGE', asked: changes.length ? 'no' : undefined } } as Partial<TaiTurnRoute>);
        return spoken.trim();
      }
      const all = await (d.readPage ?? readDocumentPage)(doc!, conversation, 1, context.signal, 400_000);
      const whole = 'page' in all && all.page.next == null;   // a PDF longer than one read is not copied in part
      const parts = 'page' in all && whole ? pdfPartsEdited(all.page.parts, changes) : null;
      if (!parts || !parts.length) {
        const code = !('page' in all) ? 'PDF_READ_FAILED' : !whole ? 'PDF_TOO_LONG' : 'NO_SUCH_PART';
        route({ deepTool: { called, ran: name, outcome: 'pdf-copy-not-read' }, document: { op: 'create', ok: false, code, asked: 'yes' } } as Partial<TaiTurnRoute>);
        return fail(code, '', 'The PDF could not be copied as asked: LocAI said so (0.5).');
      }
      const call1 = <T,>(o: 'create' | 'export', b: Record<string, unknown>) => work(o === 'create' ? `Writing ${offer.name}` : 'Writing the PDF', () => (d.docCall ?? docCall)<T>(o, { ...b, ...(conversation ? { conversation } : {}) }, context.signal), o);
      let made = await call1<DocumentResult>('create', { kind: 'word', name: offer.name, parts }), asked: 'yes' | 'no' | 'failed' | undefined;
      if (!made.ok && made.code === 'DOCUMENTS_WRITE_OFF') {
        const answer = await (d.askFolder ?? askDocumentsFolder)({ doc, op: 'create', folder: await (d.folderFor ?? documentsFolderFor)(doc), ...(context.signal ? { signal: context.signal } : {}) });
        asked = answer.approved ? 'yes' : answer.failed ? 'failed' : 'no';
        if (!answer.approved) {
          route({ deepTool: { called, ran: name, outcome: 'failed-DOCUMENTS_WRITE_OFF' }, document: { op: 'create', ok: false, code: 'DOCUMENTS_WRITE_OFF', asked } } as Partial<TaiTurnRoute>);
          return fail(answer.failed ? 'ARM_FAILED' : 'DOCUMENTS_WRITE_OFF_DECLINED', answer.failed ?? '', 'He declined the folder: nothing was written (0.5).');
        }
        made = await call1<DocumentResult>('create', { kind: 'word', name: offer.name, parts });
      }
      if (!made.ok) {
        route({ deepTool: { called, ran: name, outcome: `failed-${made.code}`.slice(0, 40) }, document: { op: 'create', ok: false, code: made.code.slice(0, 40), ...docWhy(made.error), ...(asked ? { asked } : {}) } } as Partial<TaiTurnRoute>);
        return fail(made.code, made.error, 'The Word copy of the PDF failed: LocAI said so (0.5).');
      }
      const pdf = await call1<DocumentResult>('export', { path: made.path });
      if (!pdf.ok) {
        const line = `${documentDoneLine(made, 'create')} ${documentSaidLine(pdf.code, pdf.error)}`;
        route({ deepTool: { called, ran: name, outcome: `failed-${pdf.code}`.slice(0, 40) }, document: { op: 'create', ok: true, name: made.name, path: made.path, partsChanged: made.partsChanged, line, pdf: { ok: false, code: pdf.code.slice(0, 40), ...docWhy(pdf.error) }, ...(asked ? { asked } : {}) } } as Partial<TaiTurnRoute>);
        sayLine(line, 'The Word copy was made and its PDF failed: LocAI said both (0.5).');
        return spoken.trim();
      }
      const line = pdfCopyDoneLine(made, pdf);
      route({ deepTool: { called, ran: name, outcome: 'done' }, document: { op: 'export', ok: true, name: pdf.name, path: pdf.path, partsChanged: changes.length, line, word: { name: made.name, path: made.path }, ...(asked ? { asked } : {}) } } as Partial<TaiTurnRoute>);
      sayLine(line, 'A PDF edit: the Word copy with the change and a new PDF from it were made (0.5).');
      return spoken.trim();
    }
    if (cannot) {
      const lines = documentCallChanges(a).map(c => (c && typeof c === 'object' && typeof (c as { text?: unknown }).text === 'string' ? String((c as { text: string }).text).trim() : '')).filter(Boolean).slice(0, 200);
      sayLine(cannotChangeLine(cannot), 'An edit of a file LocAI cannot change: refused first, with the offer of a new Word file (0.5).');
      const offer = lines.length ? await (d.askNewCopy ?? askNewWordCopy)({ doc: doc!, lines, ...(context.signal ? { signal: context.signal } : {}) }) : { approved: false, name: '' };
      if (!offer.approved) {
        route({ deepTool: { called, ran: name, outcome: `cannot-change-${cannot}` }, document: { op: 'edit', ok: false, code: cannot === 'macros' ? 'MACRO_REFUSED' : 'UNSUPPORTED_TYPE', asked: lines.length ? 'no' : undefined } } as Partial<TaiTurnRoute>);
        return spoken.trim();
      }
      op = 'create'; newCopy = { name: offer.name, parts: lines.map(text => ({ kind: 'paragraph' as const, text })) };
    }
    const fmt = String(a.format ?? '').toLowerCase();
    const body = newCopy ? { kind: 'word', name: newCopy.name, parts: newCopy.parts }
      : op === 'create' ? { kind: fmt === 'word' || fmt === 'deck' || fmt === 'sheet' || fmt === 'markdown' ? fmt : 'word', name: String(a.name ?? 'Document').slice(0, 120), parts: Array.isArray(a.parts) ? a.parts.slice(0, 2000) : [] }
      : op === 'edit' ? { path: doc!.path, changes: documentCallChanges(a) } : { path: doc!.path };
    const opNow = op;
    /* v6.8.8.10 s2 (0.3): an edit that gives no change is not sent: the record names the call's key names (never a value),
       and LocAI says so in its own words. */
    if (op === 'edit' && !newCopy && !(body as { changes?: unknown[] }).changes?.length) {
      route({ deepTool: { called, ran: name, outcome: 'failed-BAD_CHANGE' }, document: { op, ok: false, code: 'BAD_CHANGE', why: `no changes (args keys: ${documentArgKeys(a).join(', ') || 'none'})`.slice(0, 160) } } as Partial<TaiTurnRoute>);
      return fail('BAD_CHANGE', '', 'Her edit named no change: nothing was sent, LocAI said so (0.3).');
    }
    const caption = op === 'create' ? `Writing ${String(body.name ?? 'the file')}` : op === 'export' ? 'Writing the PDF' : 'Writing the copy';
    const once = () => work(caption, () => (d.docCall ?? docCall)<DocumentResult>(opNow, { ...body, ...(conversation ? { conversation } : {}) }, context.signal), opNow);
    let r = await once(), asked: 'yes' | 'no' | 'failed' | undefined;
    if (!r.ok && r.code === 'DOCUMENTS_WRITE_OFF') {
      // D2: asked once, at the moment; the same operation runs on his yes.
      /* s8 (0.5). Cause (the same conversation: "I may not write documents until you approve a folder for them: the card asks
         you which folder." was said, and then the result after his yes): the card's line was said with the card and stayed
         said once he answered it. The card says it; LocAI says one answer once it is answered. */
      const folder = await (d.folderFor ?? documentsFolderFor)(doc);
      const answer = await (d.askFolder ?? askDocumentsFolder)({ doc, op: opNow, folder, ...(context.signal ? { signal: context.signal } : {}) });
      asked = answer.approved ? 'yes' : answer.failed ? 'failed' : 'no';
      if (answer.approved) r = await once();
      else {
        route({ deepTool: { called, ran: name, outcome: 'failed-DOCUMENTS_WRITE_OFF' }, document: { op, ok: false, code: 'DOCUMENTS_WRITE_OFF', asked } } as Partial<TaiTurnRoute>);
        return fail(answer.failed ? 'ARM_FAILED' : 'DOCUMENTS_WRITE_OFF_DECLINED', answer.failed ?? '', answer.failed ? 'His yes could not turn on documents: LocAI said why (D2).' : 'He declined the folder: nothing was written (D2).');
      }
    }
    if (!r.ok) {
      // 0.3: a change the worker refused also names the call's key names (never a value), so the shape is on the record.
      const why = r.code === 'BAD_CHANGE' ? docWhy(`${String(r.error ?? '').replace(/\s+/g, ' ').trim().slice(0, 100).replace(/[.\s]+$/, '')} (args keys: ${documentArgKeys(a).join(', ') || 'none'})`) : docWhy(r.error);
      route({ deepTool: { called, ran: name, outcome: `failed-${r.code}`.slice(0, 40) }, document: { op, ok: false, code: r.code.slice(0, 40), ...why, ...(asked ? { asked } : {}) } } as Partial<TaiTurnRoute>);
      return fail(r.code, r.error, 'Her document call failed: LocAI said so, and she was not asked again (D1).');
    }
    const line = documentDoneLine(r, op);
    documentDrafted(conversation);   // v6.8.8.11 s3 (A2): its draft is open for his next turn, and her start is read for it
    route({ deepTool: { called, ran: name, outcome: 'done' }, document: { op, ok: true, name: r.name, path: r.path, partsChanged: r.partsChanged, ...(r.document ? { versions: r.document.versions } : {}), line, ...(asked ? { asked } : {}) } } as Partial<TaiTurnRoute>);
    // D1: she may add one sentence, asked only when she said nothing before her call (and nothing was said for the card).
    if (!words.trim() && !spoken) {
      let held = '';
      const own = await seat.respond(text, { ...again, documentDone: documentAddLine(line), onText: (x: string) => { held += x; } }).catch(e => { if (context.signal?.aborted || (e as Error)?.name === 'AbortError') throw e; return ''; });
      const one = firstSentence(own || held);
      if (one) { spoken = one; context.onText?.(one); }
    }
    sayLine(line, 'Her document tool ran: LocAI said what it did (D1).');
    return spoken.trim();
  }
  /* v6.8.8.8 s9 (H1): she reads the window in front (or a named app's) and the deep brain answers from its text, as a
     look-up's pages are given: hostRead says what it is, hostData carries it as data; the turn is marked as his screen
     ('desk': s9A D3, his one switch "your desk and screen descriptions"), so a paid brain he has not let see it is refused before anything is sent (qwenResponder.ts) and
     earlier turns that carried it are left out of what a paid brain is sent. When the paid brain may not see his screen it
     was handed the private cloud's read instead (mac_hands `private_cloud_reads_window`): the private cloud answers, said once. */
  const windowCall = call.name === 'read_window' || call.name === 'private_cloud_reads_window' || (call.name === 'on_this_mac' && String(args.kind ?? '').trim().toLowerCase() === 'read_window');
  if (windowCall) {
    const app = cleanAppName(args.app), privately = call.name === 'private_cloud_reads_window';
    const r = await (d.readWindow ?? readWindow)(app && !absentValue(app) ? app : null, { ...(context.currentTurnId ? { turnId: context.currentTurnId } : {}), ...(context.sessionId ? { sessionId: context.sessionId } : {}), ...(context.signal ? { signal: context.signal } : {}) });
    route({ deepTool: { called, ran: call.name, outcome: r.ok ? 'read' : `not-read-${r.code}`.slice(0, 40) }, ...(r.ok ? { screenRead: { chars: r.read.chars, sensitiveOmitted: r.read.sensitiveOmitted, pictureRead: r.read.pictureRead } } : {}) } as Partial<TaiTurnRoute>);
    if (!r.ok) {
      context.onRoute?.({ answeredBy: 'none', host: { kind: 'status', ...(words ? { tailChars: r.line.length + 1 } : { whole: true }) }, reason: `Her window read was not done (${r.code}): LocAI said why.` } as TaiTurnRoute);
      context.onText?.(words ? ` ${r.line}` : r.line);
      return said(r.line);
    }
    const answerer = privately ? (d.privateSeat ?? (() => teacherSeat()?.pcc ?? null))() : reading;
    const lead = privately ? 'The paid brain may not see your screen, so your private cloud read it.' : '';
    if (!answerer) { const line = "The paid brain may not see your screen, and your private cloud isn't available to read it."; context.onText?.(line); return said(line); }
    if (lead) { context.onRoute?.({ host: { kind: 'status', tailChars: 0 }, deepBrain: 'pcc', reason: 'The paid brain may not see his screen: the private cloud read the window and answered.' } as TaiTurnRoute); context.onText?.(`${lead} `); }
    // v6.8.8.8 s9A (D3, Ty 12-13): one switch for his screen: a window read is his desk and screen, marked 'desk' alone.
    const out = await answerer.respond(text, { ...again, readFrom: [...new Set([...(again.readFrom ?? []), 'desk' as const])], hostRead: screenInstruction(r.read),
      hostData: { text: screenData(r.read), items: [...(again.hostData?.items ?? []), { id: 'screen-window', kind: 'screen-window', revision: 'unknown', chars: r.read.chars, extent: r.read.truncated ? 'partial' : 'full' }] } });
    return said(lead ? `${lead} ${out}` : out);
  }
  // F6: up to two Mac commands, in the order called, when the first known call is one; every other call is not run.
  // X2: the same command twice (the same kind and details, whichever tool named it) is one; it runs once.
  /* v6.8.8.9 s6 (H3). Cause (tai-mxt5exkj-v3qpqu: one of two calls dropped, `deepTool.notRun` a bare name): a call LocAI could
     not make into a command was left out with no reason. Each call left out now says why (which field, which check), on the
     route (`notRunWhy`) and to the brain in H2's round. */
  const why: Array<{ name: string; why: string }> = [];
  const named = MAC_COMMAND_TOOLS.has(call.name) ? calls.filter(c => MAC_COMMAND_TOOLS.has(c.name)).map(c => { const r = macCommandWhy(c.name, toolArgs(c.arguments), text); if (!r.cmd) why.push({ name: c.name.slice(0, 40), why: r.why }); return { c, cmd: r.cmd ? withReadApp(r.cmd, context.actApp, text) : r.cmd }; }).filter(x => x.cmd) : [];
  /* v6.8.8.8 s6 (T3): LocAI makes the browser command whole from what was sent: an engine named at the start of a search's
     words is its engine, and opening one of his browsers with a page or a search in it is one browser command in that
     browser (mac/macCommand.ts wholeBrowserCommands; the on-device read does the same in router/commandRead.ts). */
  const whole = wholeBrowserCommands(named.map(x => x.cmd!), (d.browsers ?? browserNamesNow)()), joinedCall = whole.joined != null ? named[whole.joined]!.c : null;
  const read = named.filter((_, i) => i !== whole.joined).map((x, i) => ({ c: x.c, cmd: whole.cmds[i]! }));
  /* v6.9.1 s1 (A1): a plain play, pause or skip with no player named is for the one in use (Spotify, when that is what plays), not for Music by default. */
  for (const x of read) if (x.cmd.kind === 'media' && toolArgs(x.c.arguments).anyPlayer === true) { const inUse = await (d.playerInUse ?? playerInUse)(x.cmd.action === 'play' ? 'paused' : 'playing'); if (inUse.app) x.cmd = { ...x.cmd, app: inUse.app }; }
  const once = read.filter((x, i) => read.findIndex(y => sameCommand(y.cmd!, x.cmd!)) === i), repeated = read.length - once.length;
  // X2: a set and a cancel of the same timer on one turn undo each other: neither is run, and the record says why.
  const conflict = timerConflict(once.map(x => x.cmd!));
  // v6.8.8.8 s10 (H1): up to three in his order ("Open TextEdit, make a new document and type …" is one turn).
  const macRun = conflict ? [] : once.slice(0, MAC_CHAIN_MAX);
  const ranNames = macRun.length ? macRun.map(x => x.c) : conflict ? [] : [call];
  const repeatsARun = (c: DeepToolCall) => { const x = read.find(y => y.c === c); return !!x && macRun.some(r => r.c !== c && sameCommand(r.cmd!, x.cmd!)); };
  const notRunCalls = calls.filter(c => c !== joinedCall && !ranNames.includes(c) && !repeatsARun(c)), notRun = notRunCalls.map(c => c.name.slice(0, 40)).slice(0, 4);
  // H3: why each one was not run: its command could not be made (above), the turn's limit, or another kind of tool came first.
  for (const c of notRunCalls) if (!why.some(w => w.name === c.name.slice(0, 40))) why.push({ name: c.name.slice(0, 40), why: conflict ? 'a set and a cancel of the same timer on one turn' : c.unread ? c.unread : MAC_COMMAND_TOOLS.has(c.name) && MAC_COMMAND_TOOLS.has(call.name) ? `more than ${MAC_CHAIN_MAX} Mac commands on one turn` : `only one kind of tool runs on a turn, and ${call.name.slice(0, 40)} came first` });
  const notRunWhy = why.filter(w => notRun.includes(w.name)).slice(0, 4);
  route({ deepTool: { called, ran: conflict ? null : call.name, ...(macRun.length > 1 ? { also: macRun[1]!.c.name.slice(0, 40) } : {}), ...(notRun.length ? { notRun, notRunWhy } : {}), ...(repeated ? { repeated } : {}), ...(conflict ? { conflict } : {}), ...(joinedCall ? { joined: joinedCall.name.slice(0, 40) } : {}) } });
  if (conflict) {
    const line = TIMER_CONFLICT_LINE;
    context.onRoute?.({ answeredBy: 'none', host: { kind: 'status', ...(words ? { tailChars: line.length + 1 } : { whole: true }) }, reason: 'The deep brain called a set and a cancel of the same timer on one turn: they undo each other, so LocAI ran neither and said so.' } as TaiTurnRoute);
    context.onText?.(words ? ` ${line}` : line);
    return words ? `${words} ${line}` : line;
  }
  /* v6.8.8.11 s3 (Gate A1): she asked to look. One still through the one direct look (senses/lookDirect.ts): an ambient turn's
     8-second confirmation, the camera he means, the warmed second frame, the hash of the frame shown, a single-use slot and
     nothing kept, as a look he asks for in words. `brain` is the one that will be shown the picture, fixed at the capture:
     this seat, or Apple on this Mac when the seat takes no pictures (qwenResponder.ts lookBrain). When LocAI took none (a
     question which camera, a refusal, no camera), its own line is the reply and she is not asked again, so she never answers
     about a picture she did not see. A replay never opens a camera. */
  if (isLookTool(call.name)) {
    const mine = (line: string, reason: string) => {
      context.onRoute?.({ answeredBy: 'none', tier: 'rules', host: { kind: 'status', ...(words ? { tailChars: line.length + 1 } : { whole: true }) }, reason } as TaiTurnRoute);
      context.onText?.(words ? ` ${line}` : line);
      return words ? `${words} ${line}` : line;
    };
    const did = (outcome: string) => route({ deepTool: { called, ran: call.name, outcome, ...(notRun.length ? { notRun, notRunWhy } : {}) } });
    if ((d.replay ?? replayRunning)()) { did('replay-not-run'); return mine(REPLAY_LOOK_LINE, 'Her look tool was called during a replay: nothing was captured.'); }
    noteLookOnTurn(context.currentTurnId);   // the claim check reads that a look was attempted on this turn
    const source = call.name === LOOK_CAMERA_TOOL_NAME ? 'camera' as const : 'screen' as const, brain = o.seat.pictureBrain?.();
    const r = await (d.directLook ?? directLook)({ source, question: str(args.what, 200) || text, origin: context.origin, heard: text, ...(context.signal ? { signal: context.signal } : {}), ...(context.sessionId ? { sessionId: context.sessionId } : {}), ...(brain ? { brain } : {}) });
    if (context.signal?.aborted) { if (r.kind === 'look') void (d.discardLook ?? discardCapture)(r.look.capture.imageRef).catch(() => undefined); throw new DOMException('Look cancelled', 'AbortError'); }
    if (r.kind === 'reply') { did('not-looked'); return mine(r.text, r.reason); }
    did('looked');
    try { return said(await orLine(seat.respond(text, { ...again, toolLook: r.look, ...(brain === 'cloud' ? { readFrom: [...new Set([...(again.readFrom ?? []), 'look' as const])] } : {}) }), LOOKED_NO_ANSWER_LINE, 'Her look was taken and no answer came from it.')); }
    finally { void (d.discardLook ?? discardCapture)(r.look.capture.imageRef).catch(() => undefined); }   // single use: whatever became of the answer, the slot is let go
  }
  switch (call.name) {
    case 'look_up': {
      // The model's own query (bounded); his sentence only when it gave none.
      const query = str(args.query, 300) || freshQuery(text);
      const r = await (d.lookUp ?? lookUp)(reading, text, query, again, { answerUnread: true });
      // v6.8.8.8 s1 (B2): the look-up's outcome joins the record of what was called and run (it replaced it before).
      route({ deepTool: { called, ran: call.name, outcome: r.outcome, ...(notRun.length ? { notRun } : {}) } });
      /* v6.8.8.8 s3 (A1). Cause (the private cloud's replay of 12-10, b3: "couldn't read those pages" and no answer): a
         look-up that read no page ended the turn with LocAI's line, and the deep brain that asked for it was never told.
         Now it is told the pages could not be read and answers from what it knows, saying so in a few words; LocAI's line
         is not the reply (webLookup.ts answerUnread). The lead she already said stays first. */
      if (r.outcome === 'nothing-found') return said(`${r.text}${await seat.respond(text, { ...again, unread: UNREAD_LINE })}`);
      if (!r.answered && r.text) context.onText?.(r.text);
      return said(r.text);
    }
    case 'read_calendar': {
      const range = rangeOfDays(str(args.from, 10), str(args.to, 10), (d.now ?? (() => new Date()))());
      const hr = await (d.readCalendar ?? hostReadCalendarDays)(range, d.senses, context.signal);
      if (hr.kind === 'read') return said(await (d.answerFromRead ?? answerFromHostRead)(reading, text, again, hr.read, { answeredBy: 'qwen' }));
      if (hr.kind === 'blocked') { route({ host: { kind: 'status', whole: !words } }); context.onText?.(hr.sentence); return said(hr.sentence); }
      return said(await seat.respond(text, { ...again, hostRead: HOST_READ_FAILED }));
    }
    case 'remember': {
      const fact = str(args.fact, 500) || text;
      /* v6.8.8.7 s5 (F9): a fact her tool already carried in this conversation is not carried again; what the keeper did
         then stands (LocAI already said why, when it did not keep it). */
      const before = askedBefore(context.sessionId, fact);
      if (before) {
        route({ kept: before.kept ? { outcome: 'already', ...(before.memoryId ? { memoryId: before.memoryId } : {}) } : { outcome: 'not-kept', refused: 'asked-before' } });
        return words || seat.respond(text, { ...again, kept: before.kept ? KEPT_BEFORE_LINE : NOT_KEPT_BEFORE_LINE });
      }
      // F9: the call made from his request is his explicit ask, carried to the keeper's explicit-only screen.
      const k = await (d.keep ?? keepThisTurn)({ text: fact, asked: true, explicit: true, prior: null, ...(context.sessionId ? { sessionId: context.sessionId } : {}), ...(context.currentTurnId ? { turnId: context.currentTurnId } : {}), ...(context.signal ? { signal: context.signal } : {}) });
      noteAsked(context.sessionId, fact, k);
      if (k.outcome !== 'no-correction') route({ kept: { outcome: k.outcome, ...(k.memoryId ? { memoryId: k.memoryId } : {}), ...(k.refused ? { refused: k.refused.slice(0, 60) } : {}) } });
      const why = notKeptLine(k);
      if (!why) {
        if (words) return words;
        // No words yet: the seat says what was kept (the keep's own line, as a turn with a keep gets it today); C2: if it
        // says nothing, LocAI's line for the keep is the reply.
        return orLine(seat.respond(text, { ...again, ...(k.line ? { kept: k.line } : {}) }), keptSaidLine(k.outcome), 'Her remember tool ran and she said nothing.');
      }
      // Not kept: her words (or the seat's, told it was not kept), then LocAI's own line saying why, marked as LocAI's at
      // the end of the reply (route.host.tailChars: never given back to a model as hers).
      const hers = words || await seat.respond(text, { ...again, kept: k.line || NOT_KEPT_LINE });
      context.onRoute?.({ host: { kind: 'status', tailChars: why.length }, reason: `Her remember tool was called and the keeper did not keep it (${k.refused ?? k.outcome}): LocAI said why in its own line.` } as TaiTurnRoute);
      context.onText?.(hers ? ` ${why}` : why);
      return hers ? `${hers} ${why}` : why;
    }
    /* v6.9 session 6 (A1). Cause, three faults in one place: what she wrote in the call was read in place of his message, so his days and his site were lost in it; an errand
       that waited for his answer was never looked at, so his answer began it again; and when she had said something beside the call, LocAI's line (the question, the
       terms) was dropped, so he heard "I'm on it" and never what was asked of him. His message is what is read, whole; what waits is asked first; LocAI's line is always said. */
    case 'start_errand': case 'answer_errand': {
      const answers = await (d.reviseErrand ?? errandHooks.revise)(text, context).catch(() => null);
      const line = answers ?? (call.name === 'answer_errand' ? null : await (d.startErrand ?? startErrand)(text, context, {}, { hint: str(args.request, 300), waited: !!context.errandQuestion }).catch(() => null));
      if (line == null) return words || orLine(seat.respond(text, { ...again, tried: ERRAND_NOT_READ_NOTE }), ERRAND_NOT_READ_LINE, 'Her errand tool was called, LocAI read no errand in his message, and she said nothing.');   // no errand she could read: answered as any turn, told so
      context.onRoute?.({ answeredBy: 'none', host: { kind: 'status', ...(words ? { tailChars: line.length + 1 } : { whole: true }) }, reason: answers ? 'His message was about an errand that waited for him: LocAI went on with it and said how it stands.' : 'The deep brain read an errand in his message: LocAI took it on and said how it stands.' } as TaiTurnRoute);
      context.onText?.(words ? ` ${line}` : line);
      return words ? `${words} ${line}` : line;
    }
    /* v6.8.8.9 s9 (S9) [Ty, 12-18]: the Governor's model advice returns behind his switch (off by default): a tool she may call,
       its evidence card as before; never a word match. What it says is LocAI's advisory answer; refused or declined, she is told. */
    case GOVERNOR_ADVICE_TOOL_NAME: {
      if (!d.evidence) { route({ deepTool: { called, ran: call.name, outcome: 'refused-no-evidence' } }); return said(await orLine(seat.respond(text, { ...again, tried: GOVERNOR_OFF_NOTE }), 'The Governor\'s advice is not available here.', 'The Governor could not run: no evidence context.')); }
      const r = await (d.governorAdvice ?? runGovernorAdvice)({ task: String(args.task ?? text), kind: typeof args.kind === 'string' ? args.kind : undefined, context, getEvidenceContext: d.evidence });
      route({ deepTool: { called, ran: call.name, outcome: r.ran ? 'done' : 'refused' } });
      if (r.ran) { context.onText?.(r.said); return said(r.said); }
      return said(await orLine(seat.respond(text, { ...again, tried: r.note }), 'The Governor\'s model advice did not run.', 'The Governor did not run: she said why.'));
    }
    /* v6.8.8.10 s2 (Gate A): what "this" is on his Mac, read once through the governed dispatcher (senses/desktopBridge.ts)
       and handed back to the seat as labelled data (the host's read), never as his words. The route keeps counts only; the
       turn is marked `desktop` (the paid brain's packing) and the noticer never learns from it (memory/observer.ts). A kind he
       has not switched on is not read: she is told it is off. */
    case DESKTOP_CONTEXT_TOOL_NAME: {
      const kind = String(args.kind ?? '').trim().toLowerCase() as DesktopKind, on = (d.desktopOn ?? desktopKindsOn)();
      if (!DESKTOP_KINDS.includes(kind) || !on.includes(kind)) {
        route({ deepTool: { called, ran: call.name, outcome: 'refused-off' } });
        return said(await orLine(seat.respond(text, { ...again, tried: DESKTOP_OFF_NOTE }), DESKTOP_OFF_SAID, 'Her desktop_context call named a read that is off.'));
      }
      const r = await (d.readDesktop ?? readDesktop)(kind, { ...(context.currentTurnId ? { turnId: context.currentTurnId } : {}), ...(context.sessionId ? { sessionId: context.sessionId } : {}), ...(context.signal ? { signal: context.signal } : {}), why: `What he has open: ${kind}` });
      route({ deepTool: { called, ran: call.name, outcome: r.ok ? 'read' : `not-read-${r.status}`.slice(0, 40) }, desktopRead: { kind, ok: r.ok, status: r.status, ...(r.chars != null ? { chars: r.chars } : {}), ...(r.count != null ? { count: r.count } : {}), ...(r.why ?? {}) } } as Partial<TaiTurnRoute>);
      return said(await orLine(reading.respond(text, { ...again, readFrom: [...new Set([...(again.readFrom ?? []), 'desktop' as const])], hostRead: r.ok ? `${r.text}\n${DESKTOP_ANSWER_LINE}` : r.text }), r.ok ? DESKTOP_READ_SAID : DESKTOP_NOT_READ_SAID, 'Her desktop_context read ran and she said nothing.'));
    }
    /* v6.8.8.11 s4 (Gate C): she looked something up in her own memory (memory/recallPast.ts): what was found is handed back as
       data with one line saying what it is, as a window's text is, and she answers from it. In a replay only what the replay
       itself kept is searched. The route keeps the outcome and a count, never a word of it. */
    case RECALL_PAST_TOOL_NAME: {
      const r = await (d.recallPast ?? recallPast)({ query: str(args.query, 300), label: str(args.label, 40), scope: str(args.scope, 20) }, { said: text, lane: o.lane ?? 'local', replay: (d.replay ?? replayRunning)(), ...(context.currentTurnId ? { turnId: context.currentTurnId } : {}), ...(context.signal ? { signal: context.signal } : {}) });
      route({ deepTool: { called, ran: call.name, outcome: r.outcome, count: r.count, ...(notRun.length ? { notRun, notRunWhy } : {}) } });
      if (r.outcome !== 'found') {
        const [note, line] = r.outcome === 'refused-off' ? [RECALL_OFF_NOTE, RECALL_OFF_SAID] : r.outcome === 'failed' ? [RECALL_FAILED_NOTE, RECALL_FAILED_SAID] : [RECALL_EMPTY_NOTE, RECALL_EMPTY_SAID];
        return said(await orLine(seat.respond(text, { ...again, tried: note }), line, `Her recall_past call came back ${r.outcome} and she said nothing.`));
      }
      return said(await orLine(reading.respond(text, { ...again, readFrom: [...new Set([...(again.readFrom ?? []), 'memory' as const])], hostRead: RECALL_FOUND_NOTE,
        hostData: { text: r.text, items: [...(again.hostData?.items ?? []), { id: 'recall-past', kind: 'memory', revision: 'unknown', chars: r.text.length, extent: 'full' }] } }), RECALL_READ_SAID, 'Her recall_past look found something and she said nothing.'));
    }
    /* v6.8.8.13 s5 (Gate A): she reads LocAI's own source. One look is seldom enough (a search says where, the lines say what), and a call after
       another was never run (`afterToolCalls`), so for this tool alone the brain is asked again with its tools and what it calls of it is run,
       up to LOCAI_CODE_READS reads a turn; the last answer is asked with none. Every read is handed back as data under one line saying what it
       is, the latest whole and the earlier ones while there is room. A cloud voice has no turn here to go on with: it is given the one read
       and calls again itself. The route keeps the actions and a count of files, never a path, a query or a line of code. */
    case LOCAI_CODE_TOOL_NAME: {
      const lane = o.lane ?? 'local', read = d.locaiCode ?? readLocaiCode, reads: LocaiCodeResult[] = [], did = new Set<string>();
      const who = { lane, ...(context.currentTurnId ? { turnId: context.currentTurnId } : {}), ...(context.sessionId ? { sessionId: context.sessionId } : {}), ...(context.signal ? { signal: context.signal } : {}) };
      /** Her reply as it stands, whoever's ask it came from; a sentence in it is never said a second time, aloud or in the text. */
      let told = words.trim();
      /** A sentence as a repeat: three words at least, so a list's "2." or a second "Yes." is never taken for one. */
      const repeated = (x: string) => { const k = repeatKey(x); return k.split(' ').length > 2 ? k : ''; };
      /** Sentence by sentence, each with the space or line break after it, as the stream cuts them. */
      const sentences = (t: string): readonly string[] => t.match(/[^]*?[.!?]["”’)]*\s+|[^]+$/g) ?? [];
      const once = new Set<string>(), keep = (t: string) => { for (const x of sentences(t)) if (repeated(x)) once.add(repeated(x)); };
      keep(told);
      /** One ask; whether she gave any words at all (words said before count: she has said them). */
      const ask = async (by: TaiResponder, ctx: TaiResponderContext): Promise<boolean> => {
        let wait = '', begun = false, shown = '';
        const out = (x: string) => { if (!x) return; streamOut!(!begun && told && !/^\s/.test(x) ? ` ${x}` : x); begun = true; shown += x; };
        const stream = !streamOut ? undefined : !once.size ? out : (t: string) => {
          wait += t;
          for (let m = /[.!?]["”’)]*\s+/.exec(wait); m; m = /[.!?]["”’)]*\s+/.exec(wait)) { const cut = m.index + m[0].length, x = wait.slice(0, cut); wait = wait.slice(cut); if (!once.has(repeated(x))) out(x); }
        };
        let lost = false;
        const got = await by.respond(text, { ...ctx, ...(stream ? { onText: stream } : {}), ...(told ? { saidThisTurn: told.slice(-600) } : {}) }).catch(e => { if (context.signal?.aborted || (e as Error)?.name === 'AbortError' || (e as { code?: string })?.code === 'withheld') throw e; lost = true; return ''; });
        if (wait && !once.has(repeated(wait))) out(wait);
        // an answer that broke off keeps what was shown of it as hers; LocAI's own line comes after it
        const fresh = (lost ? shown : sentences(got).filter(x => !once.has(repeated(x))).join('')).trim();
        keep(fresh);
        if (fresh) told = told ? `${told} ${fresh}` : fresh;
        return !lost && !!got.trim();
      };
      let answered = false;
      for (let a: Record<string, unknown> | null = args; a;) {
        did.add(JSON.stringify(a)); const r = await read(a, who); reads.push(r); a = null;
        const got = reads.some(x => x.outcome === 'read'), note = got ? CODE_READ_NOTE : CODE_NONE_NOTE;
        route({ deepTool: { called, ran: call.name, outcome: got ? 'read' : r.outcome, action: reads.map(x => x.action ?? 'none').join('+'), count: new Set(reads.flatMap(x => x.files)).size, ...(notRun.length ? { notRun, notRunWhy } : {}) } });
        // a cloud voice (no turn here to go on with) may call again itself, so it is never told this read is the last
        const onward = !!context.turnTools && reads.length < LOCAI_CODE_READS && r.outcome !== 'refused-off' && r.outcome !== 'failed', asked: DeepToolCall[] = [];
        let room = LOCAI_CODE_TURN_CHARS; const shown = [...reads].reverse().filter(x => (room -= x.text.length) >= 0 || x === r).reverse().map(x => x.text).join('\n\n');
        /* What she may call from here is another read and nothing else: LocAI runs no other tool after this one, so a cloud brain is not offered any
           (she would say "your timer is set" of a call nobody ran). The model on this Mac keeps its list, which its prompt begins with; it is told,
           and a call it makes of another is on the route (`afterToolCalls`). */
        const tools = o.keepTools ? context.turnTools?.tools : CODE_ONLY_TOOLS;
        const ctx: TaiResponderContext = { ...again, ...(got ? { readFrom: [...new Set([...(again.readFrom ?? []), 'locaiCode' as const])] } : {}),
          turnTools: onward ? { ...context.turnTools!, tools: tools!, onCall: (given: DeepToolCall) => { const c = asOperation(given); asked.push(c); if (c.name !== LOCAI_CODE_TOOL_NAME) afterCalls.push(c.name.slice(0, 40)); } } : again.turnTools,
          hostRead: [note, ...(onward && o.keepTools ? [CODE_ONLY_NOTE] : []), ...(onward || !context.turnTools ? [] : [CODE_LAST_NOTE])].join(' '), hostData: { text: shown, items: [...(again.hostData?.items ?? []), { id: LOCAI_CODE_ITEM, kind: 'locai-source', revision: 'live', chars: shown.length, extent: 'partial' }] } };
        answered = await ask(onward ? seat : reading, ctx);
        const next = asked.find(c => c.name === LOCAI_CODE_TOOL_NAME), more = next ? toolArgs(next.arguments) : null;
        if (more && !did.has(JSON.stringify(more))) { a = more; continue; }
        // She called the same read again, or another tool and said nothing: asked once more for words, with what she has.
        if (more || (!answered && asked.length)) answered = await ask(seat, { ...ctx, turnTools: undefined, hostRead: `${note} ${CODE_LAST_NOTE} ${READ_AGAIN_LINE}${told ? ` ${saidAlready(told)}` : ''}` });
      }
      if (answered) return told;
      /* The last ask gave no words (what she said before it, "Let me read those lines.", is not an answer): LocAI says so itself, after her words. */
      const last = reads.at(-1)!, line = reads.some(x => x.outcome === 'read') ? (told ? CODE_NO_MORE_SAID : CODE_READ_SAID) : last.outcome === 'refused-off' ? CODE_OFF_SAID : last.outcome === 'empty' || last.outcome === 'not-found' ? CODE_NOT_READ_SAID : CODE_COULD_NOT_SAID;
      context.onRoute?.({ answeredBy: 'none', host: { kind: 'status', ...(told ? { tailChars: line.length + 1 } : { whole: true }) }, reason: `Her locai_code read came back ${last.outcome} and she gave no answer. LocAI said its own line (C2).` } as TaiTurnRoute);
      streamOut?.(told ? ` ${line}` : line);
      return told ? `${told} ${line}` : line;
    }
    case 'calculate': {
      // D3: the sum is LocAI's: worked out exactly here, handed back to the seat to say. Words she said beside the call
      // come first (the result has to be said, as a look-up's does).
      const c = calculate(args.expression);
      route({ deepTool: { called, ran: call.name, outcome: c.ok ? 'done' : `refused-${c.why}`, ...(notRun.length ? { notRun } : {}) } });
      return said(await orLine(seat.respond(text, { ...again, calculated: c.ok ? calculatedLine(c.expression, c.text) : NOT_CALCULATED_LINE }), c.ok ? `${c.expression} is ${c.text}.` : NOT_CALCULATED_SAID, 'Her calculate tool ran and she said nothing.'));
    }
    case 'wait': {
      /* v6.8.8.7 s5 (F10). Cause (Ty's receipts on ffdb8c4c): with words beside the call, they were returned before anything
         held the turn, and without them only her line was said: the hold itself (request hold, answered by none, which the
         voice adapter reads to join his next words to the turn) was never set by this tool. Now it is set first, always. */
      context.onRoute?.({ answeredBy: 'none', request: 'hold', reason: 'The deep brain called wait: she holds the turn and listens; his next words join it.' } as TaiTurnRoute);
      if (words) return words;
      const held = await (d.hold ?? sayHold)(context, text);
      if (!held.line) route({ holdLine: held.outcome });
      return held.line;
    }
    /* v6.8.8.7 s4 (H1 to H3): a Mac command the deep brain called runs where the on-device command read's runs
       (mac/commands.ts): through the dispatcher, his "Asks first" / "On her own" pill deciding, LocAI's own marked line. */
    case 'open_app': case 'control_media': case 'run_shortcut': case 'set_timer': case 'cancel_timer': case 'time_left': case 'on_this_mac': case 'open_in_browser': case 'add_event': case 'add_reminder': case 'type_in_app': case 'press_in_app': {
      /* v6.8.8.10 s1 (0.3). Cause (Ty's 12-20 Gemma turn "Pause.": route `empty-reply`, nothing said): a call LocAI could not
         read was answered by asking the seat again with her tools kept (A3), and she called again with no words; that call
         is never run, so the turn ended silent. The answer after a call LocAI could not read is asked with no tools (as any
         turn's answer without a call), and if it still says nothing, LocAI's own line is the reply: never a silent turn. */
      if (!macRun.length) return nothingRan('Her Mac command could not be read: nothing was done, and LocAI said so.');
      if (!d.macSteps && d.mac) { const line = await d.mac(macRun.map(x => x.cmd!), context, 'conductor'); return words ? `${words} ${line}` : line; }   // a caller's own runner (tests)
      /* v6.8.8.9 s6 (H2) [Ty, 12-13: "Hands + type should be able to accomplish that without user intervention."]: a typing
         refusal she can cure (no document, no window, no place, nothing ready for text) is handed back to the brain that made
         the call, in one plain clause with her tools, for one more round. Her words in that round are not said; only her
         calls are taken. Bounded: one round, and MAC_CHAIN_MAX commands done in the turn; the same cards and pills as any
         press. If that also fails, LocAI's line says what she tried and what stopped her. */
      const runQuiet = d.macSteps ?? runMacSteps;
      /* v6.8.8.9 s7 (Gate N, N6): the deep brain that made the call says what was done, in its own words: asked beside the act
         (N3), with no tools, its sentence checked against LocAI's receipt before any of it is said (mac/herWords.ts). */
      const asking = askHerFor(macRun.map(x => x.cmd!), { ...context, phraseDone: { phrase: seatPhraser(o.seat, text, context, { tools: context.turnTools }), asked: text } });   // s8 (0.2): with the seat's own tools, as the turn's start
      const first = await runQuiet(macRun.map(x => x.cmd!), context, 'conductor');
      const ask = await asking;
      const stopped = curableStep(first.steps), doneCount = first.steps.filter(x => x.outcome === 'done').length;
      if (!stopped || !context.turnTools || doneCount >= MAC_CHAIN_MAX) { const line = await sayHersOrLocai(context, first.steps, 'conductor', first.notRun, ask, text); return words ? `${words} ${line}` : line; }
      ask?.stop();   // N5: a refusal she cures is said by LocAI's line (what she tried and what stopped her)
      const asked: DeepToolCall[] = [];
      const clause = `${cureLine(first.steps, stopped)}${notRunWhy.length ? ` Not run before: ${notRunWhy.map(w => `${w.name} (${w.why})`).join('; ')}.` : ''}`;
      await o.seat.respond(text, { ...context, turnTools: { ...context.turnTools, onCall: (c: DeepToolCall) => { asked.push(asOperation(c)); } }, onText: () => {}, onThought: undefined, onRoute: undefined, cloudAuto: undefined, afterTool: true, tried: clause })
        .catch(e => { if (context.signal?.aborted || (e as Error)?.name === 'AbortError') throw e; return ''; });
      const cureWhy: Array<{ name: string; why: string }> = [];
      const cureCmds = asked.filter(c => MAC_COMMAND_TOOLS.has(c.name)).map(c => { const r = macCommandWhy(c.name, toolArgs(c.arguments), text); if (!r.cmd) cureWhy.push({ name: c.name.slice(0, 40), why: r.why }); return r.cmd; }).filter((c): c is MacCommand => !!c)
        .filter((c, i, a) => a.findIndex(x => sameCommand(x, c)) === i).slice(0, MAC_CHAIN_MAX - doneCount);
      const openedApp = [...first.steps].reverse().find(x => x.openedApp)?.openedApp ?? (first.steps.find(x => x.cmd.kind === 'open_app' && x.outcome === 'done')?.cmd as { name?: string } | undefined)?.name ?? null;
      const cured = cureCmds.length ? await runQuiet(cureCmds, context, 'conductor', {}, { openedApp: openedApp ?? ('app' in stopped.cmd ? stopped.cmd.app : null) }) : { steps: [], notRun: null };
      /* v6.8.8.9 s9 (0.3). Cause (Ty's 12-19 record: asked again, the cure round opened Notes and nothing typed): after the
         cure's own step succeeded nothing ran the stopped command again. When every step of the cure is done and none of
         them was the stopped command's kind, LocAI runs the stopped command again itself, once, in the app the cure left in
         front (else the app it named). One line is said at the end: the stopped command's own. */
      const redoApp = [...cured.steps].reverse().find(x => x.openedApp)?.openedApp ?? ('app' in stopped.cmd ? stopped.cmd.app : null) ?? openedApp;
      const redoes = cured.steps.length > 0 && cured.steps.every(x => x.outcome === 'done') && !cured.steps.some(x => x.cmd.kind === stopped.cmd.kind) && (stopped.cmd.kind === 'type_text' || stopped.cmd.kind === 'press');
      const redo = redoes ? await runQuiet([{ ...stopped.cmd, app: redoApp ?? null } as MacCommand], context, 'conductor', {}, { openedApp: redoApp ?? null }) : null;
      const second = redo ? { steps: [...cured.steps, ...redo.steps], notRun: redo.notRun ?? cured.notRun } : cured;
      const all = [...first.steps.filter(x => x !== stopped), ...second.steps], finished = second.steps.length > 0 && second.steps.every(x => x.outcome === 'done');
      route({ deepTool: { called, ran: call.name, ...(notRun.length ? { notRun, notRunWhy } : {}), cure: { code: stopped.hands!.ready, asked: asked.map(c => c.name.slice(0, 40)).slice(0, 4), ran: second.steps.length, outcome: finished ? 'done' : second.steps.length ? 'not-done' : 'no-call', ...(redo ? { again: redo.steps[0]?.outcome === 'done' ? 'done' : 'not-done' } : {}), ...(cureWhy.length ? { notRunWhy: cureWhy.slice(0, 4) } : {}) } } } as Partial<TaiTurnRoute>);
      const doneLine = redo && finished ? redo.steps.map(x => x.line).join(' ') : all.map(x => x.line).join(' ');
      const line = sayMacSteps(context, finished ? all : [...first.steps.filter(x => x !== stopped), ...second.steps, ...(second.steps.length ? [] : [stopped])], 'conductor', second.notRun, finished ? doneLine : triedLine([...first.steps.filter(x => x !== stopped), ...(second.steps.length ? second.steps : [stopped])]));
      return words ? `${words} ${line}` : line;
    }
    default: return words;
  }
}
/** v6.8.8.9 s9 (0.3): a type_text or press the deep brain called with no app takes the app the read's in_app named (his
 *  words, checked). With an app that is not his word while the read named one, the read's app is used: LocAI never types
 *  into the app in front, or another, when he named where. With no app read, the command is as called. Pure. */
export function withReadApp(cmd: MacCommand, readApp: string | null | undefined, said = ''): MacCommand {
  if (!readApp || (cmd.kind !== 'type_text' && cmd.kind !== 'press')) return cmd;
  if (!cmd.app) return { ...cmd, app: readApp };
  return cmd.app === readApp || groundCheck({ kind: 'open_app', name: cmd.app }, said) === null ? cmd : { ...cmd, app: readApp };
}
/** v6.8.8.8 s4 (X2): two commands are the same command: the same kind and the same details. Pure. */
export const sameCommand = (a: MacCommand, b: MacCommand): boolean => JSON.stringify(a) === JSON.stringify(b);
/** X2: a set and a cancel of the same timer (the same label, or both without one) among one turn's commands. Pure. */
export function timerConflict(cmds: readonly MacCommand[]): 'set-and-cancel-timer' | null {
  const label = (c: MacCommand) => ('label' in c ? c.label ?? null : null)?.toLowerCase() ?? null;
  const sets = cmds.filter(c => c.kind === 'set_timer'), cancels = cmds.filter(c => c.kind === 'cancel_timer');
  return sets.some(st => cancels.some(cn => label(cn) === null || label(cn) === label(st))) ? 'set-and-cancel-timer' : null;
}
/** X2: LocAI's line when a set and a cancel of the same timer came on one turn (neither was run). */
export const TIMER_CONFLICT_LINE = "I didn't set or cancel a timer: I was asked to do both at once. Say which you want.";
/* v6.8.8.8 s2 (P2): on_this_mac's `kind` names which of the Mac tools it is (media is control_media), and the same reader
   reads its details, so a command is the same command whichever list offered it. v6.8.8.8 s3 (Gate C): and the browser,
   an event and a reminder. */
const ON_THIS_MAC_AS: Readonly<Record<string, string>> = Object.freeze({ open_app: 'open_app', media: 'control_media', set_timer: 'set_timer', cancel_timer: 'cancel_timer', time_left: 'time_left', browser: 'open_in_browser', add_event: 'add_event', add_reminder: 'add_reminder', /** v6.8.8.8 s9 (H1, H2) */ read_window: 'read_window', type_text: 'type_in_app', /** s10 (H1) */ press: 'press_in_app' });
/** v6.8.8.9 s6 (H3): a Mac tool call's command, or why there is none (which field, which check). Pure. */
export function macCommandWhy(name: string, args: Record<string, unknown>, said = ''): { cmd: MacCommand; why?: undefined } | { cmd: null; why: string } {
  const cmd = macCommandOf(name, args, said);
  if (cmd) return { cmd };
  const v = (k: string) => String(args[k] ?? '').trim().slice(0, 40);
  const why = name === 'on_this_mac' ? (ON_THIS_MAC_AS[v('kind').toLowerCase()] ? macCommandWhy(ON_THIS_MAC_AS[v('kind').toLowerCase()]!, args, said).why ?? 'its details were not usable' : `kind "${v('kind')}" is not one of ${Object.keys(ON_THIS_MAC_AS).join(', ')}`)
    : name === 'open_app' ? 'name: no app was named'
    : name === 'control_media' ? (!(MEDIA_APPS as readonly string[]).includes(v('app').toLowerCase()) ? `app "${v('app')}" is not one of ${MEDIA_APPS.join(', ')}` : !(MEDIA_ACTIONS as readonly string[]).includes(v('action').toLowerCase()) ? `action "${v('action')}" is not one of ${MEDIA_ACTIONS.join(', ')}` : 'what: TV cannot play a named thing')
    : name === 'set_timer' ? `amount "${v('amount')}" and unit "${v('unit')}" are not a length`
    : name === 'run_shortcut' ? 'name: no shortcut was named'
    : name === 'open_in_browser' ? (!(BROWSER_ACTIONS as readonly string[]).includes(v('action').toLowerCase()) ? `action "${v('action')}" is not one of ${BROWSER_ACTIONS.join(', ')}` : 'target: empty')
    : name === 'press_in_app' ? 'control: no button or menu item was named'
    : name === 'type_in_app' ? 'text: empty'
    : name === 'add_event' || name === 'add_reminder' ? 'his words were empty'
    : 'not a Mac command';
  return { cmd: null, why };
}
/** A Mac tool call's command, or null when its arguments do not name one. `said`: his words (an event or a reminder is
 *  drafted from them). Pure. */
export function macCommandOf(name: string, args: Record<string, unknown>, said = ''): MacCommand | null {
  if (name === 'on_this_mac') { const as = ON_THIS_MAC_AS[String(args.kind ?? '').trim().toLowerCase()]; return as ? macCommandOf(as, args, said) : null; }
  if (name === 'open_app') { const n = cleanAppName(args.name); return n ? { kind: 'open_app', name: n } : null; }
  if (name === 'control_media') {
    const app = String(args.app ?? '').trim().toLowerCase(), action = String(args.action ?? '').trim().toLowerCase();
    if (!(MEDIA_APPS as readonly string[]).includes(app) || !(MEDIA_ACTIONS as readonly string[]).includes(action)) return null;
    // C2: a play with something named is a play of that (Music or Spotify; TV is not offered for it).
    const what = action === 'play' ? playWhat(args.what) : null, is = String(args.what_is ?? '').trim().toLowerCase();
    if (what) return app === 'tv' ? null : { kind: 'play', app: app as 'music' | 'spotify', what, whatIs: (PLAY_KINDS as readonly string[]).includes(is) ? is as PlayKind : 'unsure' };
    return { kind: 'media', app: app as MediaApp, action: action as MediaAction };
  }
  if (name === 'set_timer') { const len = timerLength(args.amount, String(args.unit ?? '').trim().toLowerCase());
    if (said.trim() && timerRepeats(said, len?.ms ?? null)) return { kind: 'add_reminder', said: str(said, 500) };   // v6.9 s5 (B1): a repeat he asked for is said to be one she cannot set
    return len ? { kind: 'set_timer', ...len, label: timerLabel(args.label) } : null; }
  if (name === 'cancel_timer') return { kind: 'cancel_timer', label: timerLabel(args.label) };
  if (name === 'time_left') return { kind: 'time_left' };
  if (name === 'run_shortcut') { const n = str(args.name, 120); return n ? { kind: 'shortcut', name: n, input: str(args.input, 2000) || null } : null; }
  if (name === 'open_in_browser') {
    const action = String(args.action ?? '').trim().toLowerCase(), target = str(args.target, 300);
    // v6.8.8.8 s5 (F3): a browser or an engine written as a stand-in for "none" is absent.
    const browser = str(args.browser, 80);
    return (BROWSER_ACTIONS as readonly string[]).includes(action) && target ? { kind: 'browser', action: action as BrowserAction, target, browser: browser && !absentValue(browser) ? browser : null, engine: engineName(args.engine) } : null;
  }
  // v6.8.8.8 s9 (H1, H2): a window to read; text to type (exactly as sent, at most 16,000 characters; hands/appHands.ts checks it).
  if (name === 'read_window' || name === 'private_cloud_reads_window') { const a = cleanAppName(args.app); return { kind: 'read_window', app: a && !absentValue(a) ? a : null }; }
  // v6.8.8.8 s10 (H1): a button or menu item to press, by its name (at most 200 characters; hands/appHands.ts checks it).
  if (name === 'press_in_app') { const c = str(args.control, 200), a = cleanAppName(args.app); return c ? { kind: 'press', app: a && !absentValue(a) ? a : null, control: c } : null; }
  if (name === 'type_in_app') { const t = typeof args.text === 'string' ? args.text.slice(0, 16_000) : '', a = cleanAppName(args.app); return t.trim() ? { kind: 'type_text', app: a && !absentValue(a) ? a : null, text: t } : null; }
  // C5: no arguments: LocAI drafts from his words, as the word rule and the read do.
  // v6.8.8.9 s6 (E1): and the title, day and time she read, as fields (each checked against his words in the draft).
  if (name === 'add_event' || name === 'add_reminder') { const w = str(said, 500), f = { title: str(args.title, 200) || null, day: str(args.day, 60) || null, time: str(args.time, 30) || null };
    const again = name === 'add_reminder' && !!repeatsEvery(w);   // v6.9 s5 (B1): the refusal is from his words alone, so it is one command however it was called
    return w ? { kind: name, said: w, ...(!again && (f.title || f.day || f.time) ? { fields: f } : {}) } : null; }
  return null;
}
