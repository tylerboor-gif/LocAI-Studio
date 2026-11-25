/* ── deliveryBus (v6.8.8.2 U3, U4) — what the delivery layer and TIA's own views share ─────────────────────────────────
 * Plain module state, like horizonBus and taiAttach.
 * U3 · the ideas neuron: TaiDelivery says how many things are open and when they change (`rev`); the stage's network
 *   (taiScene.ts) draws one real neuron as the ideas neuron, sends signal along its pathways when `rev` changes, and
 *   publishes where it is on screen, so the clickable label sits on it.
 * U4 · Mini TIA's conversation: the bubble opens it; it lives in Mini TIA's composer (TaiCompanion), and the composer
 *   is asked to open when it is not.
 */
export interface IdeaNodeState { count: number; rev: number }
let idea: IdeaNodeState = { count: 0, rev: 0 }, ideaKey = '';
let ideaAt: { x: number; y: number; front: number; at: number } | null = null;
/** TaiDelivery: what is open now; `key` names the open items, so a change of items (not only of count) is a change. */
export function setIdeaNode(count: number, key: string): void {
  if (count === idea.count && key === ideaKey) return;
  ideaKey = key; idea = { count, rev: idea.rev + (count > 0 ? 1 : 0) };
}
export const ideaNodeState = (): IdeaNodeState => idea;
/** taiScene: the ideas neuron's place on screen (client px) and how far in front it is (0–1), each frame it draws. */
export function publishIdeaNode(x: number, y: number, front: number): void { ideaAt = { x, y, front, at: Date.now() }; }
/** The neuron's latest place, if the network drew it in the last half second. */
export function ideaNodeAt(maxAgeMs = 500): { x: number; y: number; front: number } | null {
  return ideaAt && Date.now() - ideaAt.at <= maxAgeMs ? ideaAt : null;
}
export function clearIdeaNode(): void { ideaAt = null; }

let convo = false;
const convoListeners = new Set<() => void>();
export const miniConversationOpen = (): boolean => convo;
export function setMiniConversationOpen(open: boolean): void { if (convo === open) return; convo = open; for (const f of [...convoListeners]) f(); }
export const subscribeMiniConversation = (f: () => void) => { convoListeners.add(f); return () => { convoListeners.delete(f); }; };
/** Mini TIA's composer opens (TaiCompanion listens); the conversation grows out of it. */
export const OPEN_MINI_COMPOSER = 'locai:tai-open-composer';
export function requestMiniComposer(): void { if (typeof window !== 'undefined') window.dispatchEvent(new Event(OPEN_MINI_COMPOSER)); }
/** Tests only. */
export function __resetDeliveryBusForTests(): void { idea = { count: 0, rev: 0 }; ideaKey = ''; ideaAt = null; convo = false; convoListeners.clear(); }
