// ── documents/withDocuments.ts (v6.8.8.9 session 3, Gate D3.2) — a turn with a document in play ─────────────────────────
// Before the brain answers, LocAI finds the document this turn is about (documents/inPlay.ts documentInPlayFor: a file he
// attached, a Shelf file named in his words, or the conversation's open draft) and reads its first numbered parts. The turn
// then carries `context.document`: the host offers the `document` tool on it (host.ts toolsFor) and the responder shows the
// parts as data (qwenResponder.ts). A turn with no document in play goes on exactly as before: nothing is added.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { documentInPlayFor, readDocumentPage, type DocumentInPlay, type DocumentPage } from './inPlay';

/** The first page the brain is shown with a turn (smaller than a read call's 6,000, for the private cloud's bound). */
export const TURN_DOCUMENT_CHARS = 3000;
export function withDocuments<T extends TaiResponder>(responder: T, deps: { inPlay?: typeof documentInPlayFor; read?: (d: DocumentInPlay, conversation: string | undefined) => Promise<{ page: DocumentPage } | { code: string; error: string }> } = {}): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    if (context.document || context.afterTool) return responder.respond(text, context);
    const inPlay = await (deps.inPlay ?? documentInPlayFor)({ text, ...(context.sessionId ? { sessionId: context.sessionId } : {}) }).catch(() => null);
    if (!inPlay) return responder.respond(text, context);
    const r = await (deps.read ?? ((d, c) => readDocumentPage(d, c, 1, context.signal, TURN_DOCUMENT_CHARS)))(inPlay, context.sessionId).catch(() => ({ code: 'unreachable', error: '' }));
    return responder.respond(text, { ...context, document: 'page' in r ? { inPlay, page: r.page } : { inPlay, page: null, why: r.code } });
  };
  return wrapped;
}
