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
/* v6.8.8.11 s2 (Gate A, Ty 12-22): and a neuron for each kind of background work while it runs (backgroundLook.ts), on the
 * same slots: `count` 1 while it runs, `level` how far it is (0..1) when the work counts its steps. */
export type WorkNodeKind = 'dreaming' | 'checkup-running' | 'handover-note';
export const WORK_NODE_KINDS: readonly WorkNodeKind[] = ['dreaming', 'checkup-running', 'handover-note'];
/* v6.8.8.11 s5 (Gate A, Ty 12-22): and one for her thinking, lit only while the newest reply has some (turn/thoughtNow.ts); `busy`
 * while it is arriving. Last, so its label is the one that gives way. */
/* v6.8.8.13 Gate Z.0.1 (Ty, 12-25): and one for what was said while LocAI was closed (link/desktopLink.ts), lit until he says he has seen it. Like her
 * ideas and changes it waits for him, so Mini TIA's orb has it too. */
export type NodeKind = OpenNodeKind | WorkNodeKind | 'away' | 'thought';
export const NODE_KINDS: readonly NodeKind[] = [...OPEN_NODE_KINDS, 'away', ...WORK_NODE_KINDS, 'thought'];
export interface OpenNodeState { count: number; rev: number; level?: number; busy?: boolean }
export interface OpenNodePlace { x: number; y: number; front: number }
type Slot = { state: OpenNodeState; key: string; at: (OpenNodePlace & { t: number }) | null };
const fresh = (): Record<NodeKind, Slot> => Object.fromEntries(NODE_KINDS.map(k => [k, { state: { count: 0, rev: 0 }, key: '', at: null }])) as unknown as Record<NodeKind, Slot>;
let slots = fresh();
/** TaiDelivery: what is open on this node now; `key` names its items. */
export function setOpenNode(kind: NodeKind, count: number, key: string): void {
  const s = slots[kind];
  if (count === s.state.count && key === s.key) return;
  s.key = key; s.state = { count, rev: s.state.rev + (count > 0 ? 1 : 0), ...(s.state.busy && count > 0 ? { busy: true } : {}) };
}
/** How far a kind of work is: the neuron grows with it. Never a pulse (its `rev` stays). */
export function setNodeLevel(kind: WorkNodeKind, level: number | undefined): void { const s = slots[kind]; if (s.state.level === level) return; const { level: _was, ...rest } = s.state; s.state = level === undefined ? rest : { ...rest, level }; }
/** Whether what a node stands for is happening right now. Never a pulse of its own. */
export function setNodeBusy(kind: NodeKind, busy: boolean): void { const s = slots[kind]; if (!!s.state.busy !== busy) s.state = { ...s.state, busy }; }
export const openNodeState = (kind: NodeKind): OpenNodeState => slots[kind].state;
/** taiScene: the neuron's place on screen (client px) and how far in front it is (0–1), each frame it draws. */
export function publishOpenNode(kind: NodeKind, x: number, y: number, front: number): void { slots[kind].at = { x, y, front, t: Date.now() }; }
/** The neuron's latest place, if a network drew it in the last half second. */
export function openNodeAt(kind: NodeKind, maxAgeMs = 500): OpenNodePlace | null {
  const a = slots[kind].at;
  return a && Date.now() - a.t <= maxAgeMs ? { x: a.x, y: a.y, front: a.front } : null;
}
export function clearOpenNode(kind: NodeKind): void { slots[kind].at = null; }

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
