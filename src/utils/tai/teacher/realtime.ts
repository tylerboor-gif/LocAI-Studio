// ── teacher/realtime.ts (v6.8.8.9 session 8, Gate T, T4 and T5) — realtime conversations and his favorites as examples ──
// [Ty, 12-18: "getting the local models to understand and learn from the better comms with live/realtime models … the
// syntax/cadence/back and forth of a big brained realtime provider conversation."]
// T4: a Grok Realtime or Gemini Live conversation already keeps both sides as text (the turn records). Each of his turns in
//     one, with the reply he heard (never a cancelled or interrupted one), becomes an example for the free student in his
//     seat: the realtime reply is the reference, and the request is that student's own for that turn, with that
//     conversation's history, built by its responder at its seam (sent nowhere). Never a replay or a test run.
// T5: a star on any reply keeps it as an example whichever brain said it, with the free student's request for that turn; a
//     star on the local seat's own reply ("more like this") is a reference for the other free student (the private cloud).
//     Pressing again removes it.
import type { TaiResponderContext } from '../responder';
import type { TaiTurnRoute, TaiTurnV1 } from '../sessionProtocol';
import type { TaiTurnRecord } from '../telemetry/types';
import { onTurnRecorded } from '../telemetry/turnRecorder';
import { teacherSeat, type TeacherSeat } from './seat';
import { isMacToolCall, keepExample, studentTool, type StudentSeat, type TeacherDeps } from './teacher';
import { spineRule } from '../turn/tools';
import { offeredNames } from '../turn/deepHistory';
import { forgetTeacherRow } from '../sleep/client';

/** The realtime transports (their own voice brains; LocAI's tools are not theirs in this build). */
export const REALTIME_MODES: ReadonlySet<string> = new Set(['xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live']);
/** How many earlier exchanges of the conversation the request carries (as a lesson does). */
export const EXAMPLE_HISTORY = 4;

/** The student a turn teaches and its seat: the model on this Mac when his Deep brain is one, else the private cloud. `avoid`:
 *  the brain that said the reference (a local reply teaches the private cloud). Null with no seat registered. */
export function studentFor(seat: TeacherSeat | null, context: TaiResponderContext, avoid: 'local' | 'pcc' | null = null): { student: 'local' | 'pcc'; seat: StudentSeat } | null {
  if (!seat) return null;
  const local = !!seat.local && seat.localSeated?.() === true && avoid !== 'local';
  const of = (brain: 'local' | 'pcc', responder: StudentSeat['seat']): StudentSeat => { const tools = seat.toolsFor(context, brain); return { seat: responder, tools, rule: seat.ruleFor?.(tools, brain) ?? spineRule() }; };
  if (local) return { student: 'local', seat: of('local', seat.local!) };
  if (avoid === 'pcc') return null;
  return { student: 'pcc', seat: of('pcc', seat.pcc) };
}
/** Earlier exchanges as the deep seat's history (his words and the replies). Pure. */
export function historyOfExchanges(xs: ReadonlyArray<{ prompt: string; response: string }>): TaiTurnV1[] {
  return xs.flatMap((h, i) => [{ id: `example-u${i}`, role: 'user', text: h.prompt, status: 'final', startedAt: i, updatedAt: i } as unknown as TaiTurnV1,
    { id: `example-a${i}`, role: 'assistant', responseId: `example-a${i}`, generatedText: h.response, heardText: h.response, delivery: 'heard', startedAt: i, updatedAt: i } as unknown as TaiTurnV1]);
}

/** v6.8.8.11 s3 (Gate A1). Cause: a realtime or a starred reply was always kept with no tool, so "fit check", answered by Gemini
 *  Live 1 with its camera tool, taught the student to answer it in words. The first tool the reply's brain called and LocAI
 *  ran, by its own name (`look_camera`), as the record has it. Pure. */
export function toolOfReply(route: Partial<TaiTurnRoute> | null | undefined): string | null {
  const name = route?.realtimeTools?.find(t => t.ok)?.name ?? route?.deepTool?.ran ?? null;
  return typeof name === 'string' && /^[a-z_][a-z0-9_]{0,39}$/i.test(name) ? name : null;
}
/** The tool a reference may teach: one the student is offered too, never a Mac command's (M1; such a reply is kept for its
 *  words, as before). A tool the student does not have is no lesson about tools. Pure. */
const teachable = (tool: string | null, s: StudentSeat): string | null => { const own = studentTool(tool); return own && !isMacToolCall(tool) && offeredNames(s.tools)?.has(own) ? own : null; };
const exchanges = new Map<string, Array<{ prompt: string; response: string }>>();
/** T4: one realtime turn's record: kept as an example when it qualifies; its exchange joins the conversation's history.
 *  Resolves to whether a row was kept. Never throws. */
export async function keepRealtimeTurn(r: TaiTurnRecord, deps: TeacherDeps & { seat?: TeacherSeat | null } = {}): Promise<boolean> {
  try {
    if (!REALTIME_MODES.has(String(r.mode)) || r.replay) return false;
    const prompt = String(r.text?.prompt ?? '').trim(), response = String(r.text?.response ?? '').trim(), heard = r.outcome?.delivery === 'heard';
    const before = exchanges.get(r.sessionId) ?? [];
    if (heard && prompt && response) { exchanges.set(r.sessionId, [...before, { prompt, response }].slice(-EXAMPLE_HISTORY)); while (exchanges.size > 20) exchanges.delete(exchanges.keys().next().value!); }
    if (!heard || !prompt || !response || (r.restricted?.length ?? 0) > 0) return false;
    const context = { turnIndex: before.length, currentTurnId: r.askedTurnId ?? r.turnId, sessionId: r.sessionId, history: historyOfExchanges(before), origin: 'voice' } as unknown as TaiResponderContext;
    const s = studentFor(deps.seat === undefined ? teacherSeat() : deps.seat, context);
    if (!s) return false;
    return !!(await keepExample({ text: prompt, context, model: String(r.mode), reference: { text: response, tool: teachable(toolOfReply(r.route), s.seat) }, student: s.student, by: 'realtime', seat: s.seat }, deps));
  } catch { return false; }
}
/** T4: listen for finished turn records (the host calls it once). Returns the unsubscribe. */
export const watchRealtimeExamples = (deps: TeacherDeps = {}) => onTurnRecorded(r => { void keepRealtimeTurn(r, deps); });
let watching: (() => void) | null = null;
/** T4: the one watch for this page (idempotent). */
export function startRealtimeExamples(): void { watching ??= watchRealtimeExamples(); }
export function stopRealtimeExamplesForTests(): void { watching?.(); watching = null; exchanges.clear(); }

/** T5: his star on a reply. `turns`: the conversation's turns in order; `replyId`: the reply he starred. `by`: the brain that
 *  said it (`local` when the model on this Mac did). Resolves to whether a row was kept. Never throws. */
export async function starReply(o: { sessionId: string; turns: readonly TaiTurnV1[]; replyId: string; saidBy?: 'local' | 'pcc' | 'paid' | 'realtime' | 'other'; seat?: TeacherSeat | null } & TeacherDeps): Promise<boolean> {
  try {
    const i = o.turns.findIndex(t => t.id === o.replyId);
    const reply = i >= 0 ? o.turns[i] as TaiTurnV1 & { generatedText?: string; heardText?: string; restricted?: unknown } : null;
    const asked = i > 0 ? [...o.turns.slice(0, i)].reverse().find(t => t.role === 'user') as (TaiTurnV1 & { text?: string }) | undefined : undefined;
    const text = String(reply?.generatedText ?? reply?.heardText ?? '').trim(), prompt = String(asked?.text ?? '').trim();
    if (!reply || !asked || !text || !prompt) return false;
    const pairs: Array<{ prompt: string; response: string }> = [];
    let u: string | null = null;
    for (const t of o.turns.slice(0, o.turns.indexOf(asked))) {
      const x = t as TaiTurnV1 & { text?: string; generatedText?: string; heardText?: string };
      if (x.role === 'user') u = String(x.text ?? ''); else if (x.role === 'assistant' && u != null) { pairs.push({ prompt: u, response: String(x.heardText ?? x.generatedText ?? '') }); u = null; }
    }
    const context = { turnIndex: pairs.length, currentTurnId: asked.id, sessionId: o.sessionId, history: historyOfExchanges(pairs.slice(-EXAMPLE_HISTORY)), origin: 'typed' } as unknown as TaiResponderContext;
    const s = studentFor(o.seat === undefined ? teacherSeat() : o.seat, context, o.saidBy === 'local' ? 'local' : null);
    if (!s) return false;
    return !!(await keepExample({ text: prompt, context, model: o.saidBy ?? 'favorite', reference: { text, tool: teachable(toolOfReply((reply as { route?: Partial<TaiTurnRoute> }).route), s.seat) }, student: s.student, by: 'favorite', favorite: true, seat: s.seat,
      restricted: Array.isArray(reply.restricted) && reply.restricted.length > 0 }, o));
  } catch { return false; }
}
/** T5: the star pressed again: its example removed (whichever student kept it). */
export async function unstarReply(o: { turns: readonly TaiTurnV1[]; replyId: string }, forget: typeof forgetTeacherRow = forgetTeacherRow): Promise<boolean> {
  const i = o.turns.findIndex(t => t.id === o.replyId);
  const asked = i > 0 ? [...o.turns.slice(0, i)].reverse().find(t => t.role === 'user') : undefined;
  if (!asked) return false;
  try { return ((await forget(asked.id)).removed ?? 0) > 0; } catch { return false; }
}
