/* ── deliveryBus (v6.8.8.2 U3, U4) — what the delivery layer and TIA's own views share ─────────────────────────────────
 * Plain module state, like horizonBus and taiAttach.
 * U3 · the open-items neurons: TaiDelivery says how many things are open and when they change (`rev`); the network
 *   (taiScene.ts) draws a real neuron for them, sends signal along its pathways when `rev` changes, and publishes where it
 *   is on screen, so the clickable node sits on it. Gate V (v6.8.8.6): two of them, ideas and changes.
 * U4 · Mini TIA's conversation: the bubble opens it; it lives in Mini TIA's composer (TaiCompanion), and the composer
 *   is asked to open when it is not.
 */
/* v6.8.8.6 Gate V (V2): two neurons, not one. `ideas` (warm) carries her ideas; `changes` (#ff4fa3 (bright pink; #7fe3ff until v6.8.8.6 2B)) carries the sleep
 * pass's changes and finished jobs. Each has its own count and `rev` (a change of its items, not only of its count, is a
 * change: its own pulse), and its own place on screen, published by whichever scene draws it (the stage, or Mini TIA's
 * orb, which draws both since Gate V). */
export type OpenNodeKind = 'ideas' | 'changes';
export const OPEN_NODE_KINDS: readonly OpenNodeKind[] = ['ideas', 'changes'];
export interface OpenNodeState { count: number; rev: number }
export interface OpenNodePlace { x: number; y: number; front: number }
type Slot = { state: OpenNodeState; key: string; at: (OpenNodePlace & { t: number }) | null };
const fresh = (): Record<OpenNodeKind, Slot> => ({ ideas: { state: { count: 0, rev: 0 }, key: '', at: null }, changes: { state: { count: 0, rev: 0 }, key: '', at: null } });
let slots = fresh();
/** TaiDelivery: what is open on this node now; `key` names its items. */
export function setOpenNode(kind: OpenNodeKind, count: number, key: string): void {
  const s = slots[kind];
  if (count === s.state.count && key === s.key) return;
  s.key = key; s.state = { count, rev: s.state.rev + (count > 0 ? 1 : 0) };
}
export const openNodeState = (kind: OpenNodeKind): OpenNodeState => slots[kind].state;
/** taiScene: the neuron's place on screen (client px) and how far in front it is (0–1), each frame it draws. */
export function publishOpenNode(kind: OpenNodeKind, x: number, y: number, front: number): void { slots[kind].at = { x, y, front, t: Date.now() }; }
/** The neuron's latest place, if a network drew it in the last half second. */
export function openNodeAt(kind: OpenNodeKind, maxAgeMs = 500): OpenNodePlace | null {
  const a = slots[kind].at;
  return a && Date.now() - a.t <= maxAgeMs ? { x: a.x, y: a.y, front: a.front } : null;
}
export function clearOpenNode(kind: OpenNodeKind): void { slots[kind].at = null; }

let convo = false;
const convoListeners = new Set<() => void>();
export const miniConversationOpen = (): boolean => convo;
export function setMiniConversationOpen(open: boolean): void { if (convo === open) return; convo = open; for (const f of [...convoListeners]) f(); }
export const subscribeMiniConversation = (f: () => void) => { convoListeners.add(f); return () => { convoListeners.delete(f); }; };
/** Mini TIA's composer opens (TaiCompanion listens); the conversation grows out of it. */
export const OPEN_MINI_COMPOSER = 'locai:tai-open-composer';
export function requestMiniComposer(): void { if (typeof window !== 'undefined') window.dispatchEvent(new Event(OPEN_MINI_COMPOSER)); }
/** Tests only. */
export function __resetDeliveryBusForTests(): void { slots = fresh(); convo = false; convoListeners.clear(); }
