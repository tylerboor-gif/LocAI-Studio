import { replayRunning } from '../telemetry/replayGate';
/* ── delivery/waiting.ts (v6.8.8.2 Gate E, E2) — "what's waiting?" through the typed decision ────────────────────────────
 * The routing decision's `request: waiting` (router v5) is acted on here: the delivery layer (TaiDelivery) says what is
 * open (`setWaitingLabel`) and registers how to open its popover; the hybrid opens it and says a line built from that
 * label. Never a phrase match: the typed decision read the message. Plain module state. */
let label: string | null = null;
let opener: (() => boolean) | null = null;
export function setWaitingLabel(l: string | null): void { label = l; }
/* v6.8.8.8 s2 (S4): while the conversation replay runs, what is waiting is his and is neither said nor opened (the replay's
   working-memory sentence was read as "what's waiting" on 12-09 and opened his popover). After it, as before. */
export const waitingLabel = (): string | null => (replayRunning() ? null : label);
/** The popover that shows what is waiting registers itself; returns an unregister. */
export function registerWaitingOpener(open: () => boolean): () => void { opener = open; return () => { if (opener === open) opener = null; }; }
/** Opens it; false when nothing on screen can show it (so she never says she opened it). */
export function openWaiting(): boolean { if (replayRunning()) return false; try { return opener?.() === true; } catch { return false; } }
/** Her line, from what is open now and whether it was opened. Pure. */
export function waitingLine(l: string | null, opened: boolean): string {
  if (!l) return 'Nothing is waiting for you right now.';
  return opened ? `Here's what's waiting: ${l}. I've opened it for you.` : `What's waiting: ${l}. It's on the lit nodes in my network.`;
}
export function __resetWaitingForTests(): void { label = null; opener = null; }
