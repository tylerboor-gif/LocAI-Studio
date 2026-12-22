// ── memory/conversationNote.ts (v6.8.7.4 corrective round 3, K3) — the note a new conversation starts with ──
// Qwen's warm read before a conversation's first turn used the handover note the LAST turn carried, which was the previous
// conversation's. The continuity check (and real use) rewrites the note between conversations, so the first turn's system
// message differed from the warm read at the note's first changed character. withHandoverNote announces the note a
// conversation loads; qwenResponder re-reads its system prefix with it in idle time. Text stays in memory, on this Mac.
/** v6.8.8.11 s4 (Gate B2): `card` is the Briefing Card's text, the last part of a deep brain's system message. */
type Listener = (qwenNote: string | undefined, card: string | undefined) => void;
const listeners = new Set<Listener>();
export function announceConversationNote(qwenNote: string | undefined, card?: string): void {
  for (const f of listeners) { try { f(qwenNote?.trim() || undefined, card?.trim() || undefined); } catch { /* a listener never breaks a conversation */ } }
}
export function subscribeConversationNote(f: Listener): () => void { listeners.add(f); return () => { listeners.delete(f); }; }

/* v6.8.8.11 s4 (Gate B2): the note and the Briefing Card were written again while no conversation is open. The host reads the
   kept local model's start again with them (host.ts watchKeptWorker). */
const idle = new Set<() => void>();
export function announceIdleNote(): void { for (const f of idle) { try { f(); } catch { /* a listener never breaks the note */ } } }
export function subscribeIdleNote(f: () => void): () => void { idle.add(f); return () => { idle.delete(f); }; }
