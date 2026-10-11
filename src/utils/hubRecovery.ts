// ── hubRecovery.ts (v6.5.1) — BOUNDED RECOVERY POLICY + PROVENANCE ───────────
// Explicit actions. No silent provider substitution.

import { patchJob, getJobs, jobHasExecuted } from './hub';

export type RecoveryAction =
  | 'reconcile-retry'
  | 'same-model-retry'
  | 'continue'
  | 'artifact-repair'
  | 'user-or-fallback'
  | 'reassign-or-user'
  | 'stop'
  | 'stop-abandoned';

export interface RecoveryPolicy {
  action: RecoveryAction;
  max: number;
}

export const RECOVERY_POLICY: Record<string, RecoveryPolicy> = {
  'provider-file-limit': {action:'stop',max:0},
  'invalid-config': { action: 'stop', max: 0 },
  'adapter-defect': { action:'stop',max:0 }, unknown:{action:'stop',max:0},
  'provider-account-config': {action:'user-or-fallback',max:0},
  'execution-allowance':{action:'continue',max:1},
  'execution-budget':{action:'continue',max:1},
  'runtime-terminated':{action:'reconcile-retry',max:1},
  'stale-runtime':{action:'reconcile-retry',max:1},
  'usage-limit':{action:'same-model-retry',max:1},
  'credential-required': { action:'user-or-fallback',max:0 },
  'waiting-authority': {action:'user-or-fallback',max:0},
  transport:{action:'same-model-retry',max:1},
  timeout:{action:'same-model-retry',max:1},
  'provider-unavailable': { action: 'user-or-fallback', max: 0 },
  'empty-completion': { action: 'same-model-retry', max: 1 },
  truncated: { action: 'continue', max: 1 },
  'missing-tool': { action: 'reassign-or-user', max: 0 },
  verification: { action: 'artifact-repair', max: 2 },
  'spend-ceiling': { action: 'stop', max: 0 },
  cancelled: { action: 'stop-abandoned', max: 0 },
  'empty-completion-tool-narration': { action: 'same-model-retry', max: 1 },
};

export function recoveryFor(failureClass: string): RecoveryPolicy {
  return RECOVERY_POLICY[failureClass] ?? { action: 'stop', max: 0 };
}

export function classifyFinishReason(reason?: string): string | undefined {
  if (!reason) return undefined;
  const t = reason.toLowerCase();
  if (/length|max_tokens|max_output|token/.test(t) && !/stop/.test(t)) return 'truncated';
  if (t === 'empty' || t === 'empty-completion') return 'empty-completion';
  return undefined;
}

/** Tool activity plus only "I'll inspect…" prose is not a settled seat answer. */
export function detectUnsettledToolTurn(text: string, toolCalls: number): boolean {
  if (toolCalls < 1) return false;
  const t = text.trim();
  if (!t) return true;
  const startsNarrating = /^(?:okay[,.]?\s+|sure[,.]?\s+)?(?:i(?:['’]ll| will)|let me|i(?:['’]m| am) going to)\s+(inspect|read|check|look|search|open|fetch|examine|review)/i.test(t);
  const noSettledProse = !/[.!?].{80,}/s.test(t);
  return startsNarrating && t.length < 400 && noSettledProse;
}

export function shouldRecoverSeat(text: string, toolCalls: number, finishReason?: string): { recover: boolean; failureClass?: string } {
  const classified = classifyFinishReason(finishReason);
  if (classified === 'truncated') return { recover: true, failureClass: 'truncated' };
  if (classified === 'empty-completion' || !text.trim()) return { recover: true, failureClass: 'empty-completion' };
  if (detectUnsettledToolTurn(text, toolCalls)) return { recover: true, failureClass: 'empty-completion-tool-narration' };
  return { recover: false };
}

export interface RecoveryEvent {
  at: number;
  kind: string;
  text: string;
  taskId?: string;
  failureClass?: string;
}

export function logRecovery(jobId: string, event: Omit<RecoveryEvent, 'at'>): void {
  patchJob(jobId, j => ({
    recoveryLog: [...(j.recoveryLog ?? []), { ...event, at: Date.now() }].slice(-80),
  }));
}

export { jobHasExecuted };

export function applyRecoveryPolicy(failureClass: string, priorAttempts: number): { allow: boolean; action: RecoveryAction; reason: string } {
  const policy = recoveryFor(failureClass);
  if (policy.action === 'stop' || policy.action === 'stop-abandoned') {
    return { allow: false, action: policy.action, reason: `Policy ${failureClass} stops execution.` };
  }
  if (priorAttempts >= policy.max) {
    return { allow: false, action: policy.action, reason: `Recovery ceiling reached for ${failureClass} (${priorAttempts}/${policy.max}).` };
  }
  return { allow: policy.max > 0 || policy.action === 'artifact-repair', action: policy.action, reason: `Allow ${policy.action} for ${failureClass}.` };
}

export function getJobsForTests(): ReturnType<typeof getJobs> { return getJobs(); }
