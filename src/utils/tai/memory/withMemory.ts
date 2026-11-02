// ── memory/withMemory.ts (v6.8.5 M7) — every local TAI option recalls from the one master memory ──
// Before each turn, recall once from the launcher store and give the brain both packings (Apple reads the compact
// one, Qwen the full one). A recall that fails or finds nothing changes nothing: the turn goes on without memory.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { memorySearch } from './client';
import { packMemory, type PackedMemory } from './packer';
import { dispatchCapability } from '../capabilities/dispatch';
import { calendarReadRequest, calendarChangeRequest } from '../senses/calendarRange';
import type { TaiMemory } from '../contracts';

/** A verified memory of a calendar action TAI performed (it cites the event id). */
export const isCalendarActionMemory = (m: Pick<TaiMemory, 'source' | 'sourceRefs' | 'text'>) =>
  m.source === 'tai-verified' && ((m.sourceRefs ?? []).some(r => String(r).startsWith('eventId:')) || /\bto the calendar for\b/.test(m.text));

export interface TurnMemory { full: PackedMemory; compact: PackedMemory; ms: number }

export async function recallFor(text: string, signal?: AbortSignal, search = memorySearch): Promise<TurnMemory | null> {
  const t = performance.now();
  try {
    const r = await search({ text, limit: 12 });
    // v6.8.6.2 Gate S R3 (CORR-03): a calendar turn never recalls TAI's memories of past calendar actions ("Added … to
    // the calendar for …"): they describe what LocAI once did, not what is on the calendar now (Round 3: a deleted smoke
    // event was recalled as tomorrow's). Only this turn's calendar read says what is there.
    const hits = calendarReadRequest(text) || calendarChangeRequest(text) ? r.hits.filter(h => !isCalendarActionMemory(h.memory)) : r.hits;
    if (signal?.aborted || !hits.length) return null;
    return { full: packMemory(hits, 'full', r.basis), compact: packMemory(hits, 'compact', r.basis), ms: Math.round(performance.now() - t) };
  } catch { return null; }   // memory is an aid: an unreachable store never blocks a turn
}

export function withMemory<T extends TaiResponder>(responder: T, opts: { search?: typeof memorySearch } = {}): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    // v6.8.6.2 Gate B — recall is capability `memory.recall` (read, this Mac) through the governed dispatcher.
    const run = await dispatchCapability<TurnMemory | null>({ id: 'memory.recall', requestedBy: 'system', turnId: context.currentTurnId, signal: context.signal,
      exec: async () => ({ value: await recallFor(text, context.signal, opts.search) }) });
    const memory = run.status === 'ran' ? run.result!.value : null;
    if (!memory) return responder.respond(text, context);
    let noted = false;
    const recalled = { recalled: memory.full.ids.length, basis: memory.full.basis === 'embedding' ? 'embedding' as const : 'keyword' as const, ms: memory.ms,
      ids: memory.full.ids.slice(0, 12).map(id => String(id).slice(0, 80)) };
    return responder.respond(text, { ...context, memory,
      onRoute: route => { context.onRoute?.(noted ? route : { ...route, memory: recalled }); noted = true; } });
  };
  return wrapped;
}
