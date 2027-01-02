// ── teacher/teacher.ts (v6.8.8.8 session 8, Gate M) — what the private cloud would have been asked, kept beside a paid turn ──
// [Ty, 12-12: "TIA stays local, private and free, but supported by the infrastructure, paid or free, of LocAI."] When the
// paid brain answers one of his turns, LocAI asks the private cloud's own responder to build its request for that same turn
// (every layer of the real path: the persona and the private cloud's habits, his history, LocAI's note, the private cloud's
// tool list), stopped at its engine seam (qwenResponder.ts `requestOnly`): nothing is sent. The request, the paid answer and
// the tool it called first are kept on this Mac beside the turn's id (the launcher's sleep store); the sleep pass asks the
// private cloud that request at night and learns how its answers differ (scripts/tai-store/sleepTeacher.mjs). In the
// background, after the paid answer: it never delays his turn, and a failure only means no row.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { keepTeacherRow, type TeacherRowIn } from '../sleep/client';
import { replayRunning } from '../telemetry/replayGate';
import { asOperation, MAC_COMMAND_TOOLS, type DeepToolCall } from '../turn/deepTools';
import { spineToolOf } from '../turn/spine';

/** Whether a call is a Mac command: a turn that ran one teaches nothing here (M1). `name`: an operation's (a turn's record), or a
 *  brain's call, read into its operation (v6.9.1 s1, A1). */
export const isMacToolCall = (call: string | null | undefined | (Pick<DeepToolCall, 'name'> & Partial<DeepToolCall>)): boolean => {
  const name = typeof call === 'string' ? call : call ? asOperation({ id: '', arguments: '{}', ...call }).name : '';
  return MAC_COMMAND_TOOLS.has(name) || name === 'mac_hands' || name === 'reminders_timers';
};
/** v6.9.1 s1 (A1): a reference's tool by the name the student calls it: a record holds the operation (`look_up`), a brain calls the tool (`web`). */
export const studentTool = (name: string | null | undefined): string | null => spineToolOf(name) ?? name?.slice(0, 40) ?? null;

export interface TeacherInput {
  text: string; context: TaiResponderContext; model: string;
  /** The paid answer's words and the tools it called, in its order. */ answer: string; calls: ReadonlyArray<Pick<DeepToolCall, 'name'> & Partial<DeepToolCall>>;
  /** The private cloud's responder and its tools for this turn (the deep seat's own: deepSeat.ts). */ pcc: TaiResponder; pccTools: readonly unknown[] | null; toolRule: string;
  /** v6.8.8.9 s8 (Gate T, T1): his Deep brain is a model on this Mac: its responder, its tools and their rule for this turn
   *  (in her wording), so the local seat's request for the turn is kept too. Null otherwise. */
  local?: StudentSeat | null;
}
/** A student's own responder and what it is offered this turn. */
export interface StudentSeat { seat: TaiResponder; tools: readonly unknown[] | null; rule: string }
export interface TeacherDeps { keep?: (row: TeacherRowIn) => Promise<unknown>; now?: () => number; replay?: () => boolean }

/** Whether a paid turn may teach (the page's side of M1: never a replay, never a turn with a Mac command, a picture, a
 *  host read or a source the paid brain was not given; sleep checks the record again). Pure. */
export function mayTeach(i: Pick<TeacherInput, 'answer' | 'calls' | 'context'>, replay: boolean): boolean {
  const c = i.context;
  if (replay || !c.currentTurnId || c.hostRead || c.hostData) return false;
  if (i.calls.some(x => isMacToolCall(x))) return false;
  return !!i.answer.trim() || i.calls.length > 0;
}

/** Build the private cloud's request for this turn at its seam and keep it with the paid answer. Resolves to the row kept,
 *  or null (not a teaching turn, or the request could not be built). Never throws. */
export async function keepTeacherAsk(i: TeacherInput, deps: TeacherDeps = {}): Promise<TeacherRowIn | null> {
  try {
    if (!mayTeach(i, (deps.replay ?? replayRunning)())) return null;
    // T1: the local student's request beside the private cloud's, when his Deep brain is a model on this Mac.
    if (i.local) await keepExample({ text: i.text, context: i.context, model: i.model, reference: { text: i.answer, tool: studentTool(i.calls[0]?.name) }, student: 'local', by: 'paid', seat: i.local }, deps);
    const request = await pccRequestFor(i.pcc, i.text, i.context, i.pccTools, i.toolRule);
    if (!request) return null;
    const row: TeacherRowIn = { askedTurnId: i.context.currentTurnId!, ...(i.context.sessionId ? { sessionId: i.context.sessionId } : {}), at: (deps.now ?? Date.now)(),
      ...(i.context.routeIntent ? { intent: i.context.routeIntent } : {}), model: i.model, reference: { text: i.answer.slice(0, 4000), tool: studentTool(i.calls[0]?.name) }, request };
    await (deps.keep ?? keepTeacherRow)(row);
    return row;
  } catch { return null; }
}

/** The private cloud's request for a turn, as its responder builds it, sent nowhere (its `requestOnly` seam). Null when it
 *  could not be built. Also used by Gate M2 (teacher/lesson.ts). v6.8.8.9 s8 (T1): any seat's responder; `prepare: false`
 *  builds it without readying the seat (the local seat's worker is never loaded for a request that is not sent). */
export async function pccRequestFor(pcc: TaiResponder, text: string, context: TaiResponderContext, tools: readonly unknown[] | null, rule: string, o: { prepare?: boolean } = {}): Promise<{ messages: readonly unknown[]; tools?: readonly unknown[] } | null> {
  let request: { messages: readonly unknown[]; tools?: readonly unknown[] } | null = null;
  const signal = new AbortController().signal;
  if (o.prepare !== false) await pcc.prepare?.(signal);
  await pcc.respond(text, { ...context, hold: undefined, onText: undefined, onThought: undefined, onRoute: undefined, onReceipt: undefined, onEvidence: undefined, onDelivery: undefined, signal,
    ...(tools?.length ? { turnTools: { tools, rule, onCall: () => undefined } } : { turnTools: undefined }), requestOnly: r => { request = r; } });
  return request;
}

/* ── v6.8.8.9 s8 (Gate T): one example for one student (T1, T3, T4, T5) ──
   The student's own request for the turn, built by its responder at its seam (sent nowhere), kept with the reference's text
   and first tool, who gave it and whether he starred it (the launcher's `locai-tai-example/1` rows, sleepTeacher.mjs). Never
   in a replay, never a turn with a picture, a host read or a Mac command (M1, as mayTeach), never a restricted source. */
export interface ExampleInput { text: string; context: TaiResponderContext; model: string | null; reference: { text: string; tool: string | null };
  student: 'pcc' | 'local'; by: 'paid' | 'pcc' | 'realtime' | 'favorite'; favorite?: boolean; seat: StudentSeat; restricted?: boolean }
export async function keepExample(i: ExampleInput, deps: TeacherDeps = {}): Promise<TeacherRowIn | null> {
  try {
    if (i.restricted || (deps.replay ?? replayRunning)() || !i.context.currentTurnId || i.context.hostRead || i.context.hostData) return null;
    if (isMacToolCall(i.reference.tool) || (!i.reference.text.trim() && !i.reference.tool)) return null;
    const request = await pccRequestFor(i.seat.seat, i.text, i.context, i.seat.tools, i.seat.rule, { prepare: i.student !== 'local' });
    if (!request) return null;
    const row: TeacherRowIn = { askedTurnId: i.context.currentTurnId, ...(i.context.sessionId ? { sessionId: i.context.sessionId } : {}), at: (deps.now ?? Date.now)(),
      ...(i.context.routeIntent ? { intent: i.context.routeIntent } : {}), model: (i.model ?? i.by).slice(0, 80), reference: { text: i.reference.text.slice(0, 4000), tool: studentTool(i.reference.tool) },
      request, student: i.student, by: i.by, ...(i.favorite ? { favorite: true } : {}) };
    await (deps.keep ?? keepTeacherRow)(row);
    return row;
  } catch { return null; }
}
