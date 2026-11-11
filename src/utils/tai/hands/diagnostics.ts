// v6.8.7 corrective R2 — why a native Hands step failed, as a fixed code plus numbers. Never page text.
import { NativeCallError } from '../nativeClient';

/** Same order as HandsFailure in scripts/tai-native/Senses/HandsRules.swift and the probe's copy. */
export const HANDS_FAILURES = ['WINDOW_MATCH', 'CHROME_WEB_AREA_MISSING', 'TREE_TRUNCATED', 'SENSITIVE_FIELD', 'MONITOR_SILENT', 'STALE_OBSERVATION', 'AX_ACTION_REFUSED', 'VERIFY_MISMATCH'] as const;
export type HandsFailure = typeof HANDS_FAILURES[number];
/** A host-side failure (verification runs in LocAI, not in Senses). */
export class HandsStepError extends Error {
  constructor(public failure: HandsFailure, message: string, public numbers: Record<string, number | boolean> = {}) { super(message); this.name = 'HandsStepError'; }
}
/** Telemetry metrics for a failure: `failure` is the 1-based index into HANDS_FAILURES; other values are scalars only. */
export function failureMetrics(error: unknown): Record<string, number | boolean> {
  const raw: Record<string, unknown> = error instanceof HandsStepError ? { ...error.numbers, failure: error.failure }
    : error instanceof NativeCallError ? { ...((error.receipt as { diagnostics?: Record<string, unknown> } | null)?.diagnostics ?? {}), ...(error.code === 'stale-observation' ? { failure: 'STALE_OBSERVATION' } : {}) } : {};
  const out: Record<string, number | boolean> = {};
  const index = HANDS_FAILURES.indexOf(raw.failure as HandsFailure);
  if (index >= 0) out.failure = index + 1;
  for (const [k, v] of Object.entries(raw)) if (k !== 'failure' && /^[a-z][A-Za-z0-9]{0,30}$/.test(k) && (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)))) out[k] = v;
  return out;
}
