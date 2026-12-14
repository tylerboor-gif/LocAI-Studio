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
import { MAC_TOOLS, TIMER_TOOLS, ON_THIS_MAC_TOOL } from '../turn/tools';

/** The tools whose call is a Mac command: a turn that ran one teaches nothing here (M1). */
const MAC_TOOL_NAMES: ReadonlySet<string> = new Set([...MAC_TOOLS, ...TIMER_TOOLS, ON_THIS_MAC_TOOL].map(t => String((t as { function?: { name?: string }; name?: string }).function?.name ?? (t as { name?: string }).name ?? '')));
export const isMacToolCall = (name: string | null | undefined): boolean => !!name && MAC_TOOL_NAMES.has(name);

export interface TeacherInput {
  text: string; context: TaiResponderContext; model: string;
  /** The paid answer's words and the tools it called, in its order. */ answer: string; calls: ReadonlyArray<{ name: string }>;
  /** The private cloud's responder and its tools for this turn (the deep seat's own: deepSeat.ts). */ pcc: TaiResponder; pccTools: readonly unknown[] | null; toolRule: string;
}
export interface TeacherDeps { keep?: (row: TeacherRowIn) => Promise<unknown>; now?: () => number; replay?: () => boolean }

/** Whether a paid turn may teach (the page's side of M1: never a replay, never a turn with a Mac command, a picture, a
 *  host read or a source the paid brain was not given; sleep checks the record again). Pure. */
export function mayTeach(i: Pick<TeacherInput, 'answer' | 'calls' | 'context'>, replay: boolean): boolean {
  const c = i.context;
  if (replay || !c.currentTurnId || c.hostRead || c.hostData) return false;
  if (i.calls.some(x => isMacToolCall(x.name))) return false;
  return !!i.answer.trim() || i.calls.length > 0;
}

/** Build the private cloud's request for this turn at its seam and keep it with the paid answer. Resolves to the row kept,
 *  or null (not a teaching turn, or the request could not be built). Never throws. */
export async function keepTeacherAsk(i: TeacherInput, deps: TeacherDeps = {}): Promise<TeacherRowIn | null> {
  try {
    if (!mayTeach(i, (deps.replay ?? replayRunning)())) return null;
    const request = await pccRequestFor(i.pcc, i.text, i.context, i.pccTools, i.toolRule);
    if (!request) return null;
    const row: TeacherRowIn = { askedTurnId: i.context.currentTurnId!, ...(i.context.sessionId ? { sessionId: i.context.sessionId } : {}), at: (deps.now ?? Date.now)(),
      ...(i.context.routeIntent ? { intent: i.context.routeIntent } : {}), model: i.model, reference: { text: i.answer.slice(0, 4000), tool: i.calls[0]?.name?.slice(0, 40) ?? null }, request };
    await (deps.keep ?? keepTeacherRow)(row);
    return row;
  } catch { return null; }
}

/** The private cloud's request for a turn, as its responder builds it, sent nowhere (its `requestOnly` seam). Null when it
 *  could not be built. Also used by Gate M2 (teacher/lesson.ts). */
export async function pccRequestFor(pcc: TaiResponder, text: string, context: TaiResponderContext, tools: readonly unknown[] | null, rule: string): Promise<{ messages: readonly unknown[]; tools?: readonly unknown[] } | null> {
  let request: { messages: readonly unknown[]; tools?: readonly unknown[] } | null = null;
  const signal = new AbortController().signal;
  await pcc.prepare?.(signal);
  await pcc.respond(text, { ...context, hold: undefined, onText: undefined, onRoute: undefined, onReceipt: undefined, onEvidence: undefined, onDelivery: undefined, signal,
    ...(tools?.length ? { turnTools: { tools, rule, onCall: () => undefined } } : { turnTools: undefined }), requestOnly: r => { request = r; } });
  return request;
}
