// ── utils/attention.ts (v5.2.5) ──────────────────────────────────────────────
//
// "THIS TAB IS WAITING ON YOU."
//
// Ty, twice now: a turn stopped for his decision and he only noticed because he
// happened to be watching. That is a real failure of an agentic app — the whole
// premise is that work continues while you look elsewhere, and the moment it
// needs a human it has no way to say so.
//
// A bus rather than a chat feature, deliberately. Today it carries pending tool
// approvals; the Hub will need it for a blocked sub-agent, a role that hit its
// ceiling, and a plan waiting to be approved. Building it space-keyed now means
// none of that needs new plumbing later — a sub-agent raises attention for the
// space it belongs to and the same chip ripples.
//
// Space-keyed rather than page-keyed on purpose: you navigate by space, the
// chips are per space, and "GPT wants you" is the actionable unit. Which page
// inside it is a detail the click can resolve.

import { logWork } from './workLog';

export type AttentionReason = 'plan-approval' | 'task-review' | 'blocked' | 'repo-approval' | 'memory-approval' | 'verifier' | 'complete' | 'ceiling' | 'error' | 'approval' | 'question';

export interface AttentionItem {
  space: string;
  reason: AttentionReason;
  /** One line, shown on hover. */
  note: string;
  at: number;
}

type Listener = () => void;

const listeners = new Set<Listener>();
/** At most one item per space per reason: three pending approvals in one space
 *  is still one chip asking for one visit. */
let items: AttentionItem[] = [];

export function subscribeAttention(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function notify(): void {
  for (const fn of [...listeners]) {
    try { fn(); } catch { /* one bad subscriber must not stop the others */ }
  }
}

export function requestAttention(space: string, reason: AttentionReason, note: string): void {
  if (items.some(i => i.space === space && i.reason === reason)) return;
  items = [...items, { space, reason, note, at: Date.now() }];
  /* v5.2.7.1 — recorded, so "is it firing?" stops being a matter of opinion.
     Ty has now reported this twice with a real card on screen; the state and the
     keying both read correctly, which leaves rendering. A work-log row separates
     the two halves for good: a row with no ripple is a CSS fault, no row at all
     is a wiring fault. */
  logWork({
    kind: 'hosted', provider: space, tool: 'attention',
    title: `${space} needs you — ${note}`,
    ok: true,
  });
  notify();
}

export function clearAttention(space: string, reason?: AttentionReason): void {
  const next = items.filter(i => i.space !== space || (reason && i.reason !== reason));
  if (next.length === items.length) return;
  items = next;
  notify();
}

export function getAttention(): AttentionItem[] {
  return items;
}

/** What the chip needs: is this space asking, and why. */
export function attentionFor(space: string): AttentionItem | undefined {
  return items.find(i => i.space === space);
}
