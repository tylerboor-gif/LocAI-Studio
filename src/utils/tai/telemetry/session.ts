// ── telemetry/session.ts (v6.8.5 M4) — the telemetry a TAI host attaches to its controller ──
// One observer for the session controller, one sink for hybrid-brain events, and the owner's turn ratings.
import { createTurnRecorder } from './turnRecorder';
import { appleActivity, getAppleActivity } from './appleActivity';
import { currentFingerprintId } from './fingerprint';
import { nativeInvoke } from '../nativeClient';
import type { HybridEvent } from '../brains/hybridBrain';
import type { TaiSessionEvent, TaiSessionMode, TaiSessionV1 } from '../sessionProtocol';
import type { TaiTurnRecord } from './types';

const NOT_RECORDED: ReadonlySet<TaiSessionMode> = new Set(['fixture', 'apple-local', 'text']);

export function createTaiTelemetry(opts: { queue?: (r: TaiTurnRecord) => void; fingerprint?: () => Promise<{ id: string } | null> } = {}) {
  let fingerprintId: string | null = null;
  const sampleResources = async (mode: TaiSessionMode): Promise<TaiTurnRecord['resources']> => {
    const app = mode === 'apple-intelligence' || mode === 'qwen-apple' ? 'senses' : 'voice';
    const { result } = await nativeInvoke<{ residentBytes: number; memoryPressure: string; thermalState: string }>(app, 'system', 'resources', {}, { deadlineMs: 2000, trace: false });
    return { app, residentBytes: result.residentBytes, memoryPressure: result.memoryPressure, thermalState: result.thermalState };
  };
  const recorder = createTurnRecorder({ fingerprintId: () => fingerprintId, queue: opts.queue, sampleResources });
  const usesApple = (m: TaiSessionMode) => m === 'apple-intelligence' || m === 'qwen-apple';
  return {
    observe(e: TaiSessionEvent, s: TaiSessionV1): void {
      // Not recorded: rehearsals speak fixture dialogue (invented turns would pollute the routing evidence), and notes
      // involve no model, no route and no speech. Both keep their promise of no launcher contact beyond speech.
      if (NOT_RECORDED.has(s.mode)) return;
      if (e.type === 'session.connected') {
        void (opts.fingerprint ?? currentFingerprintId)().then(f => { fingerprintId = f?.id ?? null; });
        if (usesApple(s.mode) && getAppleActivity().state !== 'unavailable') appleActivity.ready();
      }
      if (e.type === 'session.requested' && !usesApple(s.mode)) appleActivity.mode(s.mode, true);
      if (e.type === 'error' && usesApple(s.mode) && /Apple Intelligence|apple-intelligence|Apple's model/i.test(e.reason)) appleActivity.unavailable(e.reason);
      recorder.observe(e, s);
    },
    onHybridEvent(e: HybridEvent): void {
      if (e.type === 'apple-unavailable') appleActivity.unavailable(e.reason);
      else if (e.type === 'routed') appleActivity.routing();
      else if (e.type === 'answered' || e.type === 'assisted') appleActivity.settle();
      else if (e.type === 'assisting') appleActivity.assisting(e.kind);
    },
    rate: recorder.rate,
    records: recorder.records,
  };
}
