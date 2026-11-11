import { putBenchRun } from '../telemetry/client';

export type HandsEvent = 'intent' | 'receipt' | 'started' | 'observed' | 'proposed' | 'approved' | 'dispatch' | 'result' | 'reconciled' | 'mail' | 'paused' | 'step' | 'denied' | 'restored' | 'camera-request' | 'camera-on' | 'camera-off' | 'gesture-sample' | 'gesture-accepted';
/** Existing local telemetry store, fixed labels/numbers only. No image, terms or owner text. */
export function emitHandsEvent(event: HandsEvent, runId: string, metrics: Record<string, number | boolean> = {}, suiteId: 'hands-workspace' | 'hands-native' = 'hands-workspace') {
  const source = typeof __LOCAI_SOURCE__ === 'undefined' ? { commit: 'unknown', tree: 'unknown', dirty: true } : __LOCAI_SOURCE__;
  const row = { id: `hands-${crypto.randomUUID()}`, kind: 'probe', suiteId, at: Date.now(), event, runId, source, metrics };
  return putBenchRun(row).catch(() => null); // Missing evidence stays UNKNOWN; an outage never authorizes another action.
}
