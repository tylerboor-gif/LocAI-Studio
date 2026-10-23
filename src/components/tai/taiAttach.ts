/* ── taiAttach (v6.8.5.3 Gate P) — the composer's "+" reaches TAI's one image hand-off ───────────────────────────────
 * The visible TaiImageDrop (full stage or Mini) registers its own file picker while it is enabled; the composer's
 * attachment button asks for it. Same picker, same local validation, same shared Radial Send-To: no second path, no
 * upload, generation or spend. Plain module state (like horizonBus); the last enabled drop target wins.
 */
type Picker = () => void;
const pickers: Picker[] = [];
const listeners = new Set<() => void>();
const notify = () => { for (const f of listeners) f(); };

export function registerTaiAttach(pick: Picker): () => void {
  pickers.push(pick); notify();
  return () => { const i = pickers.lastIndexOf(pick); if (i >= 0) { pickers.splice(i, 1); notify(); } };
}
/** Opens the active drop target's file picker. False when no TAI image target is enabled. */
export function requestTaiAttach(): boolean { const pick = pickers[pickers.length - 1]; pick?.(); return !!pick; }
export const taiAttachAvailable = () => pickers.length > 0;
export const subscribeTaiAttach = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
