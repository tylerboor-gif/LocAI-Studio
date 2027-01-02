// ── frontDoor.ts (v6.9 session 4, Gate C2) — LocAI's front door: TIA's stage with nothing round it ─────────────────────
// LocAI opens on TIA › Companion with the side list and the settings rail put away and the top bar quiet (Ty's Option A). He
// brings them back, or puts them away again, with the pill on her stage or from Cmd+K. It is about her stage only: any other
// page has its whole chrome, whatever is chosen here (App.tsx, `data-front-door`; 102-v69-front-door.css).
// It starts put away in every new tab and after First Light; a reload keeps what he chose.
const KEY = 'locai:front-door-focus:v1';
const read = (): boolean => { try { return globalThis.sessionStorage?.getItem(KEY) !== '0'; } catch { return true; } };
let focus = read();
const listeners = new Set<() => void>();
export const frontDoorFocus = (): boolean => focus;
export const subscribeFrontDoor = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export function setFrontDoorFocus(on: boolean): void {
  if (on === focus) return; focus = on;
  try { globalThis.sessionStorage?.setItem(KEY, on ? '1' : '0'); } catch { /* this page only */ }
  for (const f of [...listeners]) f();
}
export function resetFrontDoorForTests(): void { focus = read(); }
