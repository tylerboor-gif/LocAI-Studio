// ── memory/conversationNote.ts (v6.8.7.4 corrective round 3, K3) — the note a new conversation starts with ──
// Qwen's warm read before a conversation's first turn used the handover note the LAST turn carried, which was the previous
// conversation's. The continuity check (and real use) rewrites the note between conversations, so the first turn's system
// message differed from the warm read at the note's first changed character. withHandoverNote announces the note a
// conversation loads; qwenResponder re-reads its system prefix with it in idle time. Text stays in memory, on this Mac.
type Listener = (qwenNote: string | undefined) => void;
const listeners = new Set<Listener>();
export function announceConversationNote(qwenNote: string | undefined): void {
  for (const f of listeners) { try { f(qwenNote?.trim() || undefined); } catch { /* a listener never breaks a conversation */ } }
}
export function subscribeConversationNote(f: Listener): () => void { listeners.add(f); return () => { listeners.delete(f); }; }
