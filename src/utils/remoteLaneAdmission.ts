// ── remoteLaneAdmission.ts (v6.8.7.5 Gate 6b, B2 and B3) — which environments may join the remote lane, and the
//    retention line on each lane's consent sheet ──
//
// The remote lane's capability contract is what hubExecutionContract asks of a remote-verified job: a shell with Node,
// read and write access to the files, package install, files exported back, and outbound network limited to an
// allowlist LocAI sets (the lockfile's registry). Its input is ONE ZIP archive (the source transfer), so the
// environment must also accept a binary file. An environment joins when it has every one of these; otherwise the
// exact missing capabilities are named. Computed from the registry in executionEnvironment.ts, never asserted.
import { executionEnvironmentSpec, type ExecutionEnvironmentSpec, type TaskExecutionRequirements } from './executionEnvironment';

export const REMOTE_LANE_CONTRACT: Readonly<TaskExecutionRequirements> = Object.freeze({ shell: true, node: true, filesystemRead: true, filesystemWrite: true, packageInstall: true, artifactExport: true, network: 'allowlist' });

/** The capabilities `id` lacks for the remote lane, in plain words; [] means it may join. */
export function remoteLaneMissing(id: string): string[] {
  const spec: ExecutionEnvironmentSpec | undefined = executionEnvironmentSpec(id);
  if (!spec) return ['not a registered execution environment'];
  const missing: string[] = [];
  for (const [key, want] of Object.entries(REMOTE_LANE_CONTRACT)) {
    if (key === 'network') { if (spec.capabilities.outboundNetwork !== 'allowlist') missing.push(`network limited to an allowlist LocAI sets (this environment's network is ${spec.capabilities.outboundNetwork ?? 'not stated'})`); continue; }
    if (want === true && spec.capabilities[key as keyof ExecutionEnvironmentSpec['capabilities']] !== true) missing.push(key);
  }
  if (!spec.inputLimits.binaryFiles) missing.push('binary file input (the source transfer is one ZIP archive)');
  return missing;
}

/**
 * Who keeps the code, for how long by default, and what LocAI deletes. Defaults only: a shorter retention Ty sets in the
 * provider's console applies, and LocAI cannot see that setting, so it never claims one. What LocAI says it deletes is
 * only what the provider offers a delete for (providerCopy.ts): a run's stored response once LocAI has the result; the
 * runtime when LocAI retires it. A Gemini stored interaction has no documented delete, so it is never promised.
 */
const RETENTION: Record<string, string> = {
  'openai-shell': 'OpenAI keeps the code and the results: stored responses for 30 days by default, and the container while LocAI may reuse it. LocAI deletes each stored response once it has the result, and the container when it retires it.',
  'anthropic-managed': 'Anthropic keeps the code and the results in the managed session until it is deleted. LocAI deletes the session, its environment and the uploaded files when it retires the session.',
  /* v6.8.8 Gate 0 (issue 51) — Google's API description lists a delete for an agent environment and none for a stored
     interaction, so this line no longer promises one. LocAI still asks (providerCopy.ts, unchanged); it cannot say more. */
  'gemini-antigravity': 'Google keeps the code and the results: stored interactions for 55 days by default on paid accounts, and the agent environment while LocAI may reuse it. LocAI deletes the agent environment when it retires it. Google’s API lists no delete for a stored interaction, so LocAI cannot promise to delete those: expect them to stay with Google for that period. A later run in the same environment continues from them.',
};
export const laneRetentionLine = (id: string): string => `${RETENTION[id] ?? 'LocAI does not know how long this provider keeps the code.'} A shorter retention set in the provider's console also applies; LocAI cannot see that setting.`;
