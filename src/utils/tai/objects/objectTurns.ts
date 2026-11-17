// ── objects/objectTurns.ts (v6.8.7.3 D8) — the owner's spoken turn reaches kept objects before any brain ──
// The Desk Lab registers a handler while a run is on (desklab/KeptObjects.tsx); `withObjects` sits in every local
// responder chain (host.ts), like `withNavigation`. With no handler, or when the handler passes (null), the turn goes on
// to the responder unchanged: "show me my calendar" stays with Show Me, "remember…" stays with memory.
// The handler answers only after the store answered, so "Kept" is said only when it was kept (house rule 4).
import { timedWait } from '../telemetry/turnTimings';
import type { TaiResponder, TaiResponderContext } from '../responder';

export type ObjectTurnHandler = (text: string) => Promise<{ text: string; reason: string } | null>;
let handler: ObjectTurnHandler | null = null;
/** The Desk Lab's own handler while it is running. Returns an unregister that only removes this one. */
export function setObjectTurnHandler(fn: ObjectTurnHandler | null): () => void { handler = fn; return () => { if (handler === fn) handler = null; }; }
export const objectTurnHandlerActive = () => !!handler;

export function withObjects<T extends TaiResponder>(responder: T): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const h = handler;
    let out: Awaited<ReturnType<ObjectTurnHandler>> = null;
    if (h) { try { out = await timedWait(context.currentTurnId, 'kept-objects', h(text)); } catch { out = null; } }
    if (!out) return responder.respond(text, context);
    context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: out.reason });
    context.onText?.(out.text);
    return out.text;
  };
  return wrapped;
}
