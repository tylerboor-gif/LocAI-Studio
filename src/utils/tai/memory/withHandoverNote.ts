// ── memory/withHandoverNote.ts (v6.8.7.4 D3) — every local conversation starts with TIA's note, and carries on a recent one ──
// Sits next to withMemory (host.ts wraps every local mode: withHandoverNote(withMemory(…))). At the start of a
// conversation it loads, once:
//   · the handover note (handoverNote.ts): passed on every turn of the conversation as `context.handoverNote` (Qwen's
//     form) and `context.handoverNoteCompact` (Apple's), the same text all conversation long, so the slow layer stays
//     put (D2). It never goes into memory, and recall never returns it.
//   · the thread (thread.ts): within four hours of the end of Ty's last own local conversation, its saved summary and
//     its last two turns come first in `context.history`, marked as earlier context, with their restrictions. Ty can
//     drop them for this conversation ("Start fresh"). Remote-device and trigger turns never carry a thread.
// The conversation's first turn record says which it was (telemetry/continuity.ts). Stop and ending are unchanged.
import type { TaiResponder, TaiResponderContext } from '../responder';
import type { TaiSessionMode } from '../sessionProtocol';
import { timedWait } from '../telemetry/turnTimings';
import { noteTurnContinuity } from '../telemetry/continuity';
import { resolveOrigin } from '../origin/turnOrigin';
import { loadHandoverNote, type LoadedNote } from './handoverNote';
import { resolveThread, THREAD_INTO_MODES, type CarriedThread, type ThreadDeps } from './thread';
import { noteNextTopic, topicLine } from './recallTopic';
import type { TaiTurnRoute } from '../sessionProtocol';
import { announceConversationNote } from './conversationNote';

export interface ContinuityDeps extends ThreadDeps {
  loadNote?: () => Promise<LoadedNote | null>;
  /** Where a turn came from (default: the turn's bound origin, origin/turnOrigin.ts). */
  originOf?: (turnId: string | undefined) => 'local' | 'remote' | 'trigger';
}
/** What the screen shows: "Continuing from 2:14 pm" with "Start fresh", or nothing. */
export interface ContinuityView { sessionId: string; status: 'resolving' | 'continued' | 'fresh'; continuingFrom?: number; carriedTurns?: number; dropped: boolean }

interface Conversation {
  sessionId: string; mode: string; ready: Promise<void>; frozen: boolean;
  note: LoadedNote | null; thread: CarriedThread | null; gapMinutes?: number;
  dropped: boolean; notLocal: boolean; recorded: boolean; status: ContinuityView['status'];
}
const MAX = 20;
const conversations = new Map<string, Conversation>();
const listeners = new Set<() => void>();
let version = 0;
/** Changes whenever a conversation's continuity changes (a stable snapshot for useSyncExternalStore). */
export const continuityVersion = () => version;
const changed = () => { version++; for (const f of listeners) { try { f(); } catch { /* a listener never breaks a turn */ } } };
export const subscribeContinuity = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** Start loading the note and the thread for a conversation (idempotent). The screen calls it when a conversation starts,
 *  so both are usually ready before the first turn; the first turn calls it too. */
export function prepareConversation(sessionId: string, mode: TaiSessionMode | string, deps: ContinuityDeps = {}): Conversation {
  let c = conversations.get(sessionId);
  if (c) return c;
  c = { sessionId, mode, ready: Promise.resolve(), frozen: false, note: null, thread: null, dropped: false, notLocal: false, recorded: false, status: 'resolving' };
  conversations.set(sessionId, c);
  if (conversations.size > MAX) conversations.delete(conversations.keys().next().value!);
  const conv = c;
  const note = (deps.loadNote ?? (() => loadHandoverNote()))().catch(() => null).then(n => { if (!conv.frozen) { conv.note = n; if (THREAD_INTO_MODES.has(mode)) announceConversationNote(n?.qwen, n?.card); } });   // K3: Qwen re-warms with this note
  const thread = (THREAD_INTO_MODES.has(mode) ? resolveThread(sessionId, deps) : Promise.resolve({ thread: null, prior: null }))
    .catch(() => ({ thread: null, prior: null }))
    .then(({ thread: t, prior }) => {
      if (conv.frozen) return;
      conv.thread = t; conv.gapMinutes = prior ? Math.max(0, Math.round(((deps.now ?? Date.now)() - prior.endedAt) / 60_000)) : undefined;
      conv.status = t && !conv.notLocal ? 'continued' : 'fresh';
      if (t) noteNextTopic(topicLine(t.turns));   // the first turn's early memory search starts from the carried topic
      changed();
    });
  c.ready = Promise.all([note, thread]).then(() => undefined);
  return c;
}
export function continuityView(sessionId: string | undefined): ContinuityView | null {
  const c = sessionId ? conversations.get(sessionId) : undefined;
  if (!c) return null;
  const continued = c.status === 'continued' && !!c.thread && !c.notLocal;
  return { sessionId: c.sessionId, status: continued ? 'continued' : c.status === 'resolving' ? 'resolving' : 'fresh', dropped: c.dropped,
    ...(continued ? { continuingFrom: c.thread!.endedAt, carriedTurns: c.thread!.carriedTurns } : {}) };
}
/** "Start fresh": this conversation drops the carried context from its next turn. The note stays. */
export function startFresh(sessionId: string): boolean {
  const c = conversations.get(sessionId);
  if (!c || c.dropped) return false;
  c.dropped = true; noteNextTopic('');
  changed();
  return true;
}
export function resetContinuityForTests(): void { conversations.clear(); listeners.clear(); }

/* v6.8.8.2 D4 (only what fits the turn; it replaces "every note line on every turn"): a line of the handover note goes with a
   turn only when it shares a content word (five letters or more, as recall's date note counts them) with the turn's
   sentence or its topic line. The header and any line naming no such word stay. No word list: the turn's own words
   decide. Pure. Returns the note to send and the counts for the route. */
const words = (t: string) => new Set(t.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 5));
export function fitNote(note: string | undefined, about: string): { note: string | undefined; lines: number; kept: number } {
  if (!note) return { note, lines: 0, kept: 0 };
  const said = words(about), lines = note.split('\n');
  let total = 0, kept = 0;
  const out = lines.filter(l => {
    const w = words(l); if (!w.size || !/^\s*[-•*]/.test(l)) return true;   // headings and prose without a list mark stay
    total++; const on = [...w].some(x => said.has(x)); if (on) kept++; return on;
  });
  return { note: total && !kept ? out.filter(l => l.trim()).length ? out.join('\n') : undefined : out.join('\n'), lines: total, kept };
}
const defaultOrigin = (turnId: string | undefined) => (turnId ? resolveOrigin({ turnId }).origin.kind : 'local');
/** How long the first turn waits for the note and thread before going on without what is not ready (both normally local reads). */
export const CONTINUITY_WAIT_MS = 800;

export function withHandoverNote<T extends TaiResponder>(responder: T, opts: { mode: TaiSessionMode; deps?: ContinuityDeps; waitMs?: number }): T {
  const wrapped = Object.create(responder) as T;
  const deps = opts.deps ?? {};
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const sid = context.sessionId;
    if (!sid) return responder.respond(text, context);
    const c = prepareConversation(sid, opts.mode, deps);
    const first = !c.frozen;
    if (first) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await timedWait(context.currentTurnId, 'handover-note', Promise.race([c.ready, new Promise<void>(r => { timer = setTimeout(r, opts.waitMs ?? CONTINUITY_WAIT_MS); })]).finally(() => clearTimeout(timer)));
      c.frozen = true;   // what the conversation starts with stays the same all conversation (late results are not used)
      if (c.status === 'resolving') c.status = c.thread ? 'continued' : 'fresh';
    }
    const local = (deps.originOf ?? defaultOrigin)(context.currentTurnId) === 'local';
    if (first && !local) { c.notLocal = true; c.status = 'fresh'; changed(); }
    const carry = !!c.thread && !c.dropped && !c.notLocal && local;
    if (!c.recorded) {
      c.recorded = true;
      const n = c.note, now = (deps.now ?? Date.now)();
      noteTurnContinuity(context.currentTurnId, { thread: carry ? 'continued' : 'fresh', ...(c.gapMinutes != null ? { gapMinutes: c.gapMinutes } : {}),
        ...(carry ? { carriedTurns: c.thread!.carriedTurns } : {}), ...(n?.qwen ? { noteChars: n.chars, noteBy: n.by, noteAgeMinutes: Math.max(0, Math.round((now - n.writtenAt) / 60_000)) } : { noteChars: 0 }), ...(n?.card ? { cardChars: n.card.length } : {}) });
    }
    // D4: the note's lines that fit this turn (its sentence and topic line), said on the route.
    const about = `${text} ${topicLine(context.history, { turnId: context.currentTurnId, text }) ?? ''}`;
    const q = fitNote(c.note?.qwen, about), a = fitNote(c.note?.apple, about);
    if (c.note && q.lines) {
      const route = context.onRoute; let said = false;
      context = { ...context, onRoute: (r: TaiTurnRoute) => { route?.(said ? r : { ...r, noteFit: { lines: q.lines, kept: q.kept } } as TaiTurnRoute); said = true; } };
    }
    const next: TaiResponderContext = { ...context,
      ...(c.note ? { handoverNote: q.note, handoverNoteCompact: a.note, ...(c.note.card ? { briefing: c.note.card } : {}) } : {}),   // s4 (B2): the card whole, on every turn, so the start it ends stays put
      ...(carry ? { history: [...c.thread!.turns, ...(context.history ?? [])] } : {}) };
    return responder.respond(text, next);
  };
  return wrapped;
}
