// ── appContext.ts (v6.6.3 §3.4) — non-secret "where am I" for ticket intake ──
// App and the big surfaces publish what they know; intake snapshots it. It
// never holds keys, prompts or file contents.
import type { TicketContext } from './tickets';
import { APP_VERSION } from '../types';

let current: Omit<TicketContext, 'at'> = { appVersion: APP_VERSION };

export function publishAppContext(patch: Partial<Omit<TicketContext, 'at' | 'appVersion'>>): void {
  current = { ...current, ...patch };
}
export function captureTicketContext(): TicketContext {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(current)) if (typeof v === 'string' && v && v.length < 200) clean[k] = v;
  return { ...(clean as Omit<TicketContext, 'at'>), appVersion: APP_VERSION, at: Date.now() };
}
