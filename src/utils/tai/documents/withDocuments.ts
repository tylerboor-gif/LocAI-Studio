// ── documents/withDocuments.ts (v6.8.8.9 session 3, Gate D3.2) — a turn with a document in play ─────────────────────────
// Before the brain answers, LocAI finds the document this turn is about (documents/inPlay.ts documentInPlayFor: a file he
// attached, a Shelf file named in his words, or the conversation's open draft) and reads its first numbered parts. The turn
// then carries `context.document`: the host offers the `document` tool on it (host.ts toolsFor) and the responder shows the
// parts as data (qwenResponder.ts). A turn with no document in play goes on exactly as before: nothing is added.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { documentInPlayFor, readDocumentPage, warmDocumentWorker, type DocumentInPlay, type DocumentPage } from './inPlay';
import type { TaiTurnRoute } from '../sessionProtocol';

/* v6.8.8.9 s4 (D4). Ty's first try (12-14) ended "Let me shorten it. [W1]" on a document turn. LocAI writes a source label
   only beside web passages it gave the brain (browser/webLookup.ts, on a look-up turn); this turn had none, so the label was
   the brain's own (her earlier replies in the conversation keep the markers of their look-ups, and she copied one). A label
   names a passage: on a document turn with no web passages, a label in her reply names nothing and is left out of what is
   shown and said. A look-up on the same turn (its sources on the route) keeps its labels. */
const LABEL = /\s*\[W\d{1,2}(?:\s*(?:[,;&]|-|–|and)\s*W?\d{1,2})*\]/g;
/** Her text without source labels. Pure. */
export const withoutLabels = (text: string): string => text.replace(LABEL, '');
/** A streaming filter: holds an open "[" until it closes (or 24 characters pass), then passes the text on without labels. */
export function labelFilter(out: (x: string) => void, keep: () => boolean): { push: (x: string) => void; flush: () => void } {
  let held = '';
  const pass = (x: string) => { const y = keep() ? x : withoutLabels(x); if (y) out(y); };
  return {
    push(x) {
      held += x;
      const open = held.lastIndexOf('['), close = held.lastIndexOf(']');
      if (open > close && held.length - open < 24) { const now = held.slice(0, open); held = held.slice(open); const ws = /\s*$/.exec(now)![0]; if (now.length > ws.length) pass(now.slice(0, now.length - ws.length)); held = ws + held; return; }
      const all = held; held = ''; pass(all);
    },
    flush() { if (held) { const all = held; held = ''; pass(all); } },
  };
}

/** The first page the brain is shown with a turn (smaller than a read call's 6,000, for the private cloud's bound). */
export const TURN_DOCUMENT_CHARS = 3000;
export function withDocuments<T extends TaiResponder>(responder: T, deps: { inPlay?: typeof documentInPlayFor; read?: (d: DocumentInPlay, conversation: string | undefined) => Promise<{ page: DocumentPage } | { code: string; error: string }>; /** D3 */ warm?: typeof warmDocumentWorker } = {}): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    if (context.document || context.afterTool) return responder.respond(text, context);
    const inPlay = await (deps.inPlay ?? documentInPlayFor)({ text, ...(context.sessionId ? { sessionId: context.sessionId } : {}) }).catch(() => null);
    if (!inPlay) return responder.respond(text, context);
    context.onRoute?.({ documentInPlay: true } as Partial<TaiTurnRoute> as TaiTurnRoute);   // v6.8.8.10 s3 (0.2): read by actionTruth.ts
    // D3: the worker starts as the document comes into play, beside the first read (an attached file's started at "+").
    const warm = (deps.warm ?? warmDocumentWorker)(context.signal).then(w => { context.onRoute?.({ documentWorker: w } as Partial<TaiTurnRoute> as TaiTurnRoute); return w; }).catch(() => null);
    const r = await (deps.read ?? ((d, c) => readDocumentPage(d, c, 1, context.signal, TURN_DOCUMENT_CHARS)))(inPlay, context.sessionId).catch(() => ({ code: 'unreachable', error: '' }));
    await warm;
    // D4: no source label without a web passage on this turn.
    let web = false;
    const onRoute: TaiResponderContext['onRoute'] = context.onRoute ? (x => { if ((x as Partial<TaiTurnRoute>).webLookup?.sources?.length) web = true; context.onRoute!(x); }) : undefined;
    const f = context.onText ? labelFilter(context.onText, () => web) : null;
    try {
      const out = await responder.respond(text, { ...context, ...(onRoute ? { onRoute } : {}), ...(f ? { onText: f.push } : {}), document: 'page' in r ? { inPlay, page: r.page } : { inPlay, page: null, why: r.code } });
      return web ? out : withoutLabels(out);
    } finally { f?.flush(); }
  };
  return wrapped;
}
