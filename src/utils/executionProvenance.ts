import { redactDeep } from './redact';
import { idbPutStrict } from './idb';
import { safeProviderMessage } from './providerExecutionError';
import { sha256Hex } from './sourceCapture';
import { fileBytes, type ExecutionFile } from './executionFiles';

/** Actual provider boundaries, not worker narrative. Array order is not a wall-clock execution claim. */
export interface ExecutionProvenance {
  schema: 'locai-execution-provenance-v1'; actionId: string; scopeId: string; environmentId: string;
  runtimeId?: string; compatibility: 'unknown' | 'provider-file-limit';
  attribution?: { provider: string; model: string; jobId?: string; taskId?: string; logicalRoleId?: string; executionRoleId?: string; attemptId?: string };
  boundaries: Array<{ sequence: number; at: number; stage: string; outcome: 'returned' | 'rejected' | 'ambiguous'; requestId?: string; responseId?: string; status?: number; detail?: string }>;
  shellCalls: Array<{ sequence: number; responseId?: string; callId: string; runtimeId?: string; commandsSha256: string; status?: string; outputs: Array<{ stdoutSha256: string; stderrSha256: string; outcome?: unknown }> }>;
  listing?: { observedEntries: number; observedScopedExports: number; pages: number; exhausted: boolean; basis: 'provider-file-listing'; quotaExemptionProven: false };
  manifest?: Array<{ path: string; bytes: number; sha256: string }>;
  manifestSha256?: string;
}
export function newExecutionProvenance(actionId: string, scopeId: string, environmentId: string): ExecutionProvenance {
  return { schema: 'locai-execution-provenance-v1', actionId, scopeId, environmentId, compatibility: 'unknown', boundaries: [], shellCalls: [] };
}
export async function captureShellCalls(p: ExecutionProvenance, value: Record<string, unknown>, secrets: string[]) {
  const output = Array.isArray(value.output) ? value.output as Record<string, unknown>[] : [];
  const clean = (s: unknown) => safeProviderMessage(s, secrets);
  for (const call of output.filter(x => x.type === 'shell_call')) {
    const action = call.action && typeof call.action === 'object' ? call.action as Record<string, unknown> : {};
    const callId = clean(call.call_id ?? call.id);
    const result = output.filter(x => x.type === 'shell_call_output' && x.call_id === (call.call_id ?? call.id));
    p.shellCalls.push({ sequence: p.shellCalls.length + 1, responseId: clean(value.id) || undefined, callId,
      runtimeId: clean((call.environment as Record<string, unknown> | undefined)?.container_id) || p.runtimeId,
      commandsSha256: await sha256Hex(JSON.stringify(action.commands ?? [])), status: clean(call.status) || undefined,
      outputs: await Promise.all(result.flatMap(x => Array.isArray(x.output) ? x.output : []).map(async (x: Record<string, unknown>) => ({
        stdoutSha256: await sha256Hex(String(x.stdout ?? '')), stderrSha256: await sha256Hex(String(x.stderr ?? '')),
        outcome: x.outcome && typeof x.outcome === 'object' ? { type: clean((x.outcome as Record<string, unknown>).type), exitCode: typeof (x.outcome as Record<string, unknown>).exit_code === 'number' ? (x.outcome as Record<string, unknown>).exit_code : undefined } : undefined,
      }))) });
  }
}
export async function sealExecutionManifest(p: ExecutionProvenance, files: ExecutionFile[]) {
  p.manifest = await Promise.all(files.map(async f => ({ path: f.name, bytes: fileBytes(f).length, sha256: await sha256Hex(fileBytes(f)) })));
  p.manifest.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  p.manifestSha256 = await sha256Hex(JSON.stringify(p.manifest));
}
export async function saveExecutionProvenance(p: ExecutionProvenance, raw?: unknown, secrets: string[] = []) {
  const key = `execution-provenance:${p.scopeId}:${p.actionId}`;
  // Raw response retained locally, sanitized; default exports carry only typed facts/hashes.
  if (raw !== undefined) {
    // Preserve full sanitized response fields; UI summaries alone are truncated.
    const scrubbed = JSON.stringify(redactDeep(raw), (_key, value:unknown) => typeof value==='string' ? secrets.filter(Boolean).reduce((s,secret)=>s.split(secret).join('[redacted]'),value) : value);
    await idbPutStrict(`${key}:response:${p.boundaries.length}`, scrubbed);
  }
  await idbPutStrict(key, JSON.stringify(p));
}
