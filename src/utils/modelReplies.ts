// v6.8.7.2 D12 — "Ty has sent it one real message": the inference broker announces each successful provider reply
// (provider and model only — never content); the app records it once per model for the New models stepper (Proven).
type Reply = { provider: string; model: string };
const listeners = new Set<(r: Reply) => void>();
export function onModelReplied(fn: (r: Reply) => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function announceModelReply(r: Reply): void { for (const l of listeners) { try { l(r); } catch { /* a listener never breaks settlement */ } } }
