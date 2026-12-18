// v6.8.7 corrective R2 — why a native Hands step failed, as a fixed code plus numbers. Never page text.
import { NativeCallError } from '../nativeClient';

/** Same order as HandsFailure in scripts/tai-native/Senses/HandsRules.swift and the probe's copy. */
export const HANDS_FAILURES = ['WINDOW_MATCH', 'CHROME_WEB_AREA_MISSING', 'TREE_TRUNCATED', 'SENSITIVE_FIELD', 'MONITOR_SILENT', 'STALE_OBSERVATION', 'AX_ACTION_REFUSED', 'VERIFY_MISMATCH', 'OWNER_INPUT_PAUSE', 'OWNER_INPUT_WAIT_TIMEOUT', 'PRACTICE_CHROME_REQUIRED', 'HANDS_STEP_FAILED', /** v6.8.8.8 s10 (H2) */ 'CONTROL_NOT_FOUND', 'CONTROL_AMBIGUOUS', /** v6.8.8.9 s5 (H1) */ 'NOT_READY_FOR_TEXT'] as const;
export type HandsFailure = typeof HANDS_FAILURES[number];
/** A host-side failure (verification runs in LocAI, not in Senses). */
export class HandsStepError extends Error {
  constructor(public failure: HandsFailure, message: string, public numbers: Record<string, number | boolean> = {}) { super(message); this.name = 'HandsStepError'; }
}
/** Telemetry metrics for a pause, cancel or denial: `failure` is the 1-based index into HANDS_FAILURES (always set:
 *  v6.8.7 R3 allows no uncoded denial); other values are scalars only. `ownerStopped`: the owner's Stop/discard ended it. */
export function failureMetrics(error: unknown, ownerStopped = false): Record<string, number | boolean> {
  const diagnostics = error instanceof NativeCallError ? ((error.receipt as { diagnostics?: Record<string, unknown> } | null)?.diagnostics ?? {}) : {};
  const raw: Record<string, unknown> = error instanceof HandsStepError ? { ...error.numbers, failure: error.failure } : { ...diagnostics };
  if (!HANDS_FAILURES.includes(raw.failure as HandsFailure)) {
    const code = error instanceof NativeCallError ? error.code : '';
    raw.failure = ownerStopped || code === 'cancelled' || (error as Error)?.name === 'AbortError' ? 'OWNER_INPUT_PAUSE'
      : code === 'stale-observation' || /stale or outside the approved scope/.test(String((error as Error)?.message)) ? 'STALE_OBSERVATION' : 'HANDS_STEP_FAILED';
  }
  const out: Record<string, number | boolean> = {};
  const index = HANDS_FAILURES.indexOf(raw.failure as HandsFailure);
  if (index >= 0) out.failure = index + 1;
  for (const [k, v] of Object.entries(raw)) if (k !== 'failure' && /^[a-z][A-Za-z0-9]{0,30}$/.test(k) && (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)))) out[k] = v;
  return out;
}
