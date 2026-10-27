/* v6.8.6 Gate S — TEMPORARY: lets the smoke panel's "Deliberating visual" check drive TAI's real renderer (core, Event
   Horizon and dock ring) through listening-hot → processing-hot → deliberating-hot → speaking-hot → ambient. Presentation
   only: it changes what TaiCompanion draws, never the session, the microphone or any authority. Removed in Gate H. */
import type { TaiRuntimeVisual } from './taiModel';
export interface TaiVisualOverride { runtime: TaiRuntimeVisual; ambient?: boolean }
let current: TaiVisualOverride | null = null;
const listeners = new Set<() => void>();
export const taiVisualOverride = () => current;
export const subscribeTaiVisualOverride = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export function setTaiVisualOverride(v: TaiVisualOverride | null) { current = v; for (const f of listeners) f(); }
