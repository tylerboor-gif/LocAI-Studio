// ── hubRemoteCall.ts (v6.8.7.5 Gate 7 corrective 2, item 10) — no surprise on the remote run either ──
//
// Before a remote worker call is sent, LocAI works out what that call carries from the request it has just built (the
// instructions and the task, the tool schemas, the transfer archive) and what it may cost, shows it in the conversation,
// and checks it against what is left under the job's ceiling. Over that, the call is not sent and the line says why.
// Pure. No import of hub.ts at runtime.
import type { Speaker } from './roundtable';
import { estimateTurn } from './hubCost';
import { tokensOf } from './hubToolResult';

export interface RemoteCallPreview {
  at: number; taskId: string; roleId: string; environmentId: string;
  /** Characters of the instructions, the task and the tool schemas, as sent. */
  promptChars: number; promptTokens: number;
  /** The files that travel with the call (the transfer archive and its note), and their size. */
  files: number; transferBytes: number;
  /** The most tokens the provider's agent may read and write inside its environment on this call. */
  maxAgentTokens: number;
  estimateUsd: number;
  /** v6.8.8.4 Gate C (C7): the estimate in its two parts, at the list price: what is read (the prompt) and what may be written. */
  inputUsd: number; outputUsd: number;
  /** What was left under the job's ceiling when the call was about to be sent (0 = the job has no ceiling). */
  remainingUsd: number; jobCeilingUsd: number;
  sent: boolean;
}

/** The estimate: the prompt as input and the agent's whole allowance as output, at the list price. Runtime the provider bills is on top. */
export function remoteCallPreview(a: { taskId: string; roleId: string; provider: Speaker; model: string; environmentId: string; promptChars: number; fileBytes: number[]; maxAgentTokens: number; jobCeilingUsd: number; jobSpentUsd: number; at?: number }): RemoteCallPreview {
  const estimateUsd = estimateTurn(a.provider, a.model, a.promptChars, a.maxAgentTokens);
  const inputUsd = estimateTurn(a.provider, a.model, a.promptChars, 0), outputUsd = Math.max(0, estimateUsd - inputUsd);
  const remainingUsd = a.jobCeilingUsd > 0 ? Math.max(0, a.jobCeilingUsd - a.jobSpentUsd) : 0;
  return { at: a.at ?? Date.now(), taskId: a.taskId, roleId: a.roleId, environmentId: a.environmentId, promptChars: a.promptChars, promptTokens: tokensOf(a.promptChars), files: a.fileBytes.length, transferBytes: a.fileBytes.reduce((n, b) => n + b, 0),
    maxAgentTokens: a.maxAgentTokens, estimateUsd, inputUsd, outputUsd, remainingUsd, jobCeilingUsd: a.jobCeilingUsd, sent: !(a.jobCeilingUsd > 0 && estimateUsd > remainingUsd) };
}

const usd = (n: number) => `$${n.toFixed(n < 0.1 ? 3 : 2)}`;
const size = (n: number) => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} bytes`);
/** The line in the conversation. */
export function remoteCallLine(p: RemoteCallPreview): string {
  const carries = `This remote call carries about ${p.promptTokens.toLocaleString('en-US')} tokens of instructions and tool definitions and ${p.files} file${p.files === 1 ? '' : 's'} (${size(p.transferBytes)}, the pack as one archive). The provider's agent may read and write up to ${p.maxAgentTokens.toLocaleString('en-US')} tokens inside its environment.`;
  const cost = `Estimate: up to ${usd(p.estimateUsd)} at the list price (${usd(p.inputUsd ?? 0)} to read the prompt, up to ${usd(p.outputUsd ?? p.estimateUsd)} for what it may write); the provider's runtime is billed on top.`;
  if (p.sent) return `${carries} ${cost}${p.jobCeilingUsd > 0 ? ` ${usd(p.remainingUsd)} is left under this job's ${usd(p.jobCeilingUsd)} ceiling.` : ''}`;
  return `The remote call was not sent. ${carries} ${cost} Only ${usd(p.remainingUsd)} is left under this job's ${usd(p.jobCeilingUsd)} ceiling. Raise the ceiling in the job settings, then run the job again.`;
}
export class RemoteCallLimitError extends Error {
  readonly requestSent = false;
  constructor(public preview: RemoteCallPreview) { super(remoteCallLine(preview)); this.name = 'RemoteCallLimitError'; }
}
