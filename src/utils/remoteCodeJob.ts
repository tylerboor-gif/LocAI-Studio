import {sha256Hex} from './sourceCapture';
// ── remoteCodeJob.ts (v6.8.4.3 Gate D1/D2) — remote-verified code-job lane ──
//
// A DISTINCT, deterministic execution contract, not a prompt preference. For a
// remote-verified job:
//  · the launcher refuses every local execution path for the job (runner + session);
//  · each worker gate receives ONE source-transfer archive built by the launcher
//    under the source-transfer contract (limits are never raised here);
//  · the gate returns ONE checkpoint archive, which the launcher validates,
//    persists, applies as data and binds to its own recomputed fingerprint;
//  · only a passed, bound checkpoint can reach the GitHub publisher.
// Source-code egress to the provider needs explicit, recorded owner consent.
// Spend follows the existing execution authority unchanged: container limits
// are best-effort, and Unknown exposure needs the job's existing approval.
import type { HubJob, HubRole, HubTask } from './hub';
import { fileBytes, type ExecutionFile } from './executionFiles';
import { healRemoteTransfer, healRemoteCheckpoint, healRemoteRecover, type RemoteReceipt } from './healClient';
import type { TaskExecutionRequirements } from './executionEnvironment';

export const REMOTE_LANE_ENVIRONMENTS = ['openai-shell', 'anthropic-managed'] as const;
export type RemoteLaneEnvironment = typeof REMOTE_LANE_ENVIRONMENTS[number];
export const REMOTE_LANE_INSTRUCTIONS_FILE = 'LOCAI_REMOTE_LANE.md';

export const isRemoteLaneJob = (job: { codeJob?: { lane?: string } }): boolean => job.codeJob?.lane === 'remote-verified';
export const isRemoteLaneEnvironment = (id?: string | null): id is RemoteLaneEnvironment => !!id && (REMOTE_LANE_ENVIRONMENTS as readonly string[]).includes(id);

/** Deterministic, launcher-safe gate identifier for a task. */
export async function remoteGateId(task:Pick<HubTask,'id'|'attempts'>):Promise<string> {
 const hash=await sha256Hex(task.id);const prefix=task.id.replace(/[^A-Za-z0-9._-]+/g,'-').replace(/^[^A-Za-z0-9]+/,'').slice(0,32)||'gate';return `${prefix}-${hash.slice(0,16)}-a${task.attempts??1}`.slice(0,64);
}

/** Capabilities a remote gate needs. Network is an allowlist taken from the launcher's lockfile-derived plan. */
export function remoteExecutionRequirements(): TaskExecutionRequirements {
  return { shell: true, node: true, filesystemRead: true, filesystemWrite: true, packageInstall: true, artifactExport: true, network: 'allowlist' };
}

/** Why this job may not dispatch a remote gate right now, or null. */
export function remoteLaneProblem(job: HubJob): string | null {
  const code = job.codeJob, remote = code?.remote;
  if (code?.lane !== 'remote-verified') return 'This job is not enrolled in the remote-verified lane.';
  if (code.mode !== 'fix') return 'Only fix-mode code jobs can run remote-verified gates.';
  if (!remote) return 'Remote lane settings are missing.';
  if (!isRemoteLaneEnvironment(remote.environmentId)) return `${remote.environmentId} is not an eligible remote-verified environment.`;
  if (!remote.sourceEgressApprovedAt) return 'Source-code egress to the provider has not been approved for this job.';
  if (!remote.scripts?.length) return 'No focused verification scripts are declared for remote gates.';
  if (!remote.allowedDomains?.length) return 'The remote dependency egress allowlist is empty.';
  return null;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export interface RemoteExecutionCopies {
  files: ExecutionFile[];
  importFiles: (files: ExecutionFile[]) => Promise<void>;
  remote: { gate: string; outputName: string; transferSha256: string; environmentId: RemoteLaneEnvironment };
}

/**
 * The remote counterpart of containedExecutionCopies(): one launcher-built
 * transfer archive in, one checkpoint archive out. importFiles never writes a
 * source file itself; the launcher applies the checkpoint as data.
 */
export async function remoteExecutionCopies(job: HubJob, role: HubRole, task: HubTask, signal?: AbortSignal): Promise<RemoteExecutionCopies> {
  const problem = remoteLaneProblem(job);
  if (problem) throw new Error(problem);
  if (!role.canWrite) throw new Error('A remote-verified gate requires a writing worker role.');
  const remote = job.codeJob!.remote!;
  const gate = await remoteGateId(task);
  const transfer = await healRemoteTransfer(job.id, gate, remote.scripts, signal);
  if (!transfer.ok) throw new Error(`Source transfer refused (${transfer.code ?? 'refused'}): ${transfer.error ?? 'unknown'}`);
  const files: ExecutionFile[] = [
    { name: transfer.name, text: '', encoding: 'base64', dataBase64: transfer.base64, mimeType: 'application/zip' },
    { name: REMOTE_LANE_INSTRUCTIONS_FILE, text: transfer.readme, mimeType: 'text/markdown' },
  ];
  return {
    files,
    remote: { gate, outputName: transfer.output, transferSha256: transfer.sha256, environmentId: remote.environmentId },
    importFiles: async outputs => {
      const out = outputs.find(f => f.name === transfer.output || f.name.endsWith(`/${transfer.output}`));
      if (!out) throw new Error(`The remote gate did not return ${transfer.output}; nothing was applied.`);
      const base64 = out.encoding === 'base64' && out.dataBase64 ? out.dataBase64 : toBase64(fileBytes(out));
      let receipt: RemoteReceipt = await healRemoteCheckpoint(job.id, gate, base64, { environmentId: remote.environmentId, provider: String(role.provider), model: role.model });
      // Import already-returned bytes even when dispatch was stopped. The server still
      // enforces the issued source, native grant, expiry and publication identity.
      // An interrupted ingest of these same bytes resumes from the launcher's persisted copy.
      if (!receipt.ok && receipt.code === 'REMOTE_PENDING') receipt = await healRemoteRecover(job.id);
      if (!receipt.ok) throw new Error(`Remote checkpoint refused (${receipt.code ?? 'refused'}): ${receipt.error ?? 'unknown'}`);
      if(receipt.wip)throw new Error(`Remote WIP / INCOMPLETE checkpoint retained; publication ${receipt.publication?.state??'not confirmed'}. No task PASS claimed.`);
      if (!receipt.passed) throw new Error(`Remote checkpoint ${gate} was recorded as FAILED: ${(receipt.reasons ?? []).join(' ') || 'declared checks failed'}. It is saved as evidence and was not published.`);
      if(receipt.publication?.state!=='pushed'||!receipt.publication.sha)throw new Error(`Remote checkpoint VERIFIED but publication ${receipt.publication?.state??'unconfirmed'}. Bytes are saved; retry publication/import without rerunning the provider.`);
    },
  };
}
