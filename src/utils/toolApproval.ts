// ── utils/toolApproval.ts (v5.2.2) ───────────────────────────────────────────
//
// ONE APPROVAL SURFACE, FOR EVERY PROVIDER.
//
// The standing rule is that nothing the model requests executes without user
// approval (ARCHITECTURE rule 8, C9.5). That rule was upheld everywhere — but
// by two different mechanisms, and one of them was `window.confirm`.
//
// The OpenAI-dialect transports REPORT a tool call (`onToolCall`) and the page
// renders a `ToolProposalCard`: styled, editable, cancellable, and consistent
// with the rest of the app. The Claude transport instead AWAITS a promise
// inside the round loop, and v5.1.3 satisfied that with a native
// `window.confirm` carrying a slice of raw JSON. Same rule, worse surface: no
// editing, no cost hint, no provider label, a blocking browser modal, and
// arguments truncated at 400 characters mid-token.
//
// The awaiting shape is the right one — it genuinely pauses the turn, so the
// model cannot proceed on an assumption. What was wrong was answering it with a
// browser primitive. This broker keeps the promise and hands the QUESTION to
// the UI, so a Claude tool call now raises exactly the same card as a GPT one.
//
// It is deliberately provider-neutral and transport-neutral: the orchestration
// work will need a subordinate agent's tool request to reach the same card
// without either side knowing about the other.

import { clearNeed, emitNeed } from './needsTy';

export interface ApprovalRequest {
  id: string;
  /** Wire name — `generate_image`, `save_prompt`. */
  name: string;
  args: Record<string, unknown>;
  /** Who is billed if this runs. Shown on the card. */
  providerLabel: string;
  /** Space key, for the card's accent. */
  provider?: string;
  at: number;
  /** v6.8.8.13 s4 (A3.5): what it does to the world, when the asker knows (`create`, `send`, `delete`, `spend`, …), and who asked, when it
   *  was not this Mac ("Ty's iPhone"). Only what decides who may answer it, and what is said beside it. */
  effect?: string;
  from?: string;
}

export interface ApprovalOutcome {
  approved: boolean;
  /** The card allows editing, so the args that RUN are not always the args that
   *  were asked for. The caller must use these, not the ones it sent in. */
  args: Record<string, unknown>;
  /** v6.8.8.13 s4: who answered, when it was not his own click here ("owner on Ty's iPhone"). */
  by?: string;
}

type Listener = () => void;

/* v6.9 S1 (Gate B): every card that is up is one of the things that wait for him (needsTy.ts), under the card's own id, from here and nowhere else. Cause: only the
   dispatcher said so, under an id of its own, so nothing could tell which need was which card, and a card of another asker (a chat's tool, a document's folder)
   was no need at all: his iPhone, which may answer a card for ten minutes, then counted one less than his Mac. */
const needId = (id: string): string => `approval:${id}`;
/** Her cards are answered on her own page; another chat's, in that chat. */
export const isHers = (a: Pick<ApprovalRequest, 'provider'>): boolean => !a.provider || a.provider.startsWith('tai');
export const approvalLine = (a: Pick<ApprovalRequest, 'providerLabel' | 'name'>, title?: string): string => (title ? `${title}: TIA waits for your yes.` : `${a.providerLabel || 'TIA'}: “${a.name.replace(/^tai_/, '').replace(/[_.]/g, ' ')}” waits for your yes.`);

const listeners = new Set<Listener>();
let pending: ApprovalRequest[] = [];
const resolvers = new Map<string, (o: ApprovalOutcome) => void>();
let seq = 0;

export function subscribeApprovals(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function notify(): void {
  for (const fn of [...listeners]) {
    try { fn(); } catch { /* one bad subscriber must not stop the others */ }
  }
}

export function getPendingApprovals(): ApprovalRequest[] {
  return pending;
}

/* v6.8.8.13 s3 (Gate A2): TIA Home runs with no LocAI window, so there is nowhere to put a card. An ask there is answered "no" at once and
   counted, never left waiting for a click nobody can make, and never told as his own "no" (capabilities/dispatch.ts says a window is
   needed). */
let surface = true, unasked = 0;
export function setApprovalSurface(there: boolean): void { surface = there; }
export const approvalsCanBeAsked = (): boolean => surface;
/** How many asks could not be put to him in this process. */
export const unaskedApprovals = (): number => unasked;
export const NO_WINDOW_TO_ASK = 'no LocAI window is open to ask you. Open LocAI and ask me again.';

/**
 * Ask the user. Resolves when they answer — never rejects, because a refusal is
 * an ANSWER the model should hear ("I could not do that"), not an exception
 * that loses the turn and the tokens already spent on it.
 */
export function requestToolApproval(req: {
  name: string;
  args: Record<string, unknown>;
  providerLabel: string;
  provider?: string;
  signal?: AbortSignal;
  effect?: string;
  from?: string;
  /** v6.8.8.13 s4: it can be answered where he is, over TIA Link, so it is asked although no window is here to show a card. */
  elsewhere?: boolean;
}): Promise<ApprovalOutcome> {
  if (!surface && !req.elsewhere) { unasked++; return Promise.resolve({ approved: false, args: req.args }); }
  const id = `ap-${Date.now().toString(36)}-${(seq++).toString(36)}`;
  const { signal: _signal, elsewhere: _elsewhere, ...shown } = req, entry: ApprovalRequest = { ...shown, id, at: Date.now() };
  return new Promise<ApprovalOutcome>(resolve => {
    const abort = () => settleApproval(id, { approved: false, args: req.args });
    resolvers.set(id, outcome => { req.signal?.removeEventListener('abort', abort); resolve(outcome); });
    pending = [...pending, entry];
    emitNeed({ id: needId(id), kind: 'approval', urgency: 'now', line: approvalLine(entry), target: { space: 'hub', view: isHers(entry) ? 'tai-companion' : '', id }, at: entry.at });
    req.signal?.addEventListener('abort', abort, { once: true });
    if (req.signal?.aborted) abort();
    notify();
  });
}

/** Called by the card. Idempotent: a double-click must not resolve twice. */
export function settleApproval(id: string, outcome: ApprovalOutcome): void {
  const resolve = resolvers.get(id);
  if (!resolve) return;
  resolvers.delete(id);
  pending = pending.filter(p => p.id !== id); clearNeed(needId(id));
  for (const f of [...settled]) { try { f(id, outcome); } catch { /* one bad subscriber must not stop the others */ } }
  notify();
  resolve(outcome);
}
/** v6.8.8.13 s4: how each one ended, for whoever else is showing it (TIA Link). */
const settled = new Set<(id: string, outcome: ApprovalOutcome) => void>();
export function onApprovalSettled(f: (id: string, outcome: ApprovalOutcome) => void): () => void { settled.add(f); return () => { settled.delete(f); }; }
/** Is this one still waiting for an answer? */
export const approvalWaits = (id: string): boolean => resolvers.has(id);

/**
 * Abandon everything outstanding — the user stopped the turn, or navigated away
 * from the conversation that raised it.
 *
 * ⚠️ EVERY PENDING PROMISE IS RESOLVED, not dropped. An unresolved promise
 * inside the Claude round loop is a turn that hangs forever holding an abort
 * signal nobody will fire: the exact class of bug that looks like the app
 * freezing for no reason.
 */
/**
 * v5.3.0 — CANCEL ONLY WHAT THIS KEY RAISED.
 *
 * `cancelAllApprovals` was registered as unmount cleanup by all six ChatPage
 * mounts against one shared broker, so any single page unmounting silently
 * declined every OTHER provider's waiting card — the model was then told "the
 * user declined" when the user had done nothing. The display side already
 * scopes by provider (see the note in Chat.tsx on filtering at the subscriber
 * rather than in the broker); cancellation has to agree with it.
 *
 * `cancelAllApprovals` is kept for genuine app teardown and should have no
 * page-level caller. The Hub will want this same shape keyed by role id.
 *
 * Order mirrors `settleApproval`: mutate the queue, notify, THEN resolve.
 * Resolving first can re-enter a round loop that reads a queue not yet updated.
 */
export function cancelApprovalsFor(provider: string): void {
  const mine = pending.filter(p => p.provider === provider);
  if (!mine.length) return;
  pending = pending.filter(p => p.provider !== provider);
  for (const p of mine) clearNeed(needId(p.id));
  notify();
  for (const p of mine) {
    const resolve = resolvers.get(p.id);
    resolvers.delete(p.id);
    resolve?.({ approved: false, args: {} });
  }
}

export function cancelAllApprovals(): void {
  const ids = [...resolvers.keys()];
  for (const id of ids) {
    clearNeed(needId(id));
    const resolve = resolvers.get(id);
    resolvers.delete(id);
    resolve?.({ approved: false, args: {} });
  }
  if (pending.length) { pending = []; notify(); }
}
