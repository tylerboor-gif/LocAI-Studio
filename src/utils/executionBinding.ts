import { runProviderExecution, type ExecutionConfig } from './providerExecution';
import { resolveExecutionEnvironment, type TaskExecutionRequirements } from './executionEnvironment';
import type { ExecutionFile } from './executionFiles';
import type { BudgetInput } from './inferenceBroker';
import type { ProviderKey } from '../types';
import type { UsageReceipt } from './requestTrace';
export interface ExecutionBinding {
  requirements?: TaskExecutionRequirements;
  generalUnknownApproved?: boolean;
  minimumOutputTokens?:number;
  config: ExecutionConfig; scopeId: string; files: ExecutionFile[]; requiredOutputs?: string[];
  /** v6.8.1 corrective — the declared deliverable contract forwarded to the execution adapter. */
  outputContract?: import('./executionExport').ExecutionOutputContract;
  onProvenance?: (provenance: import('./executionProvenance').ExecutionProvenance) => void;
  onReservation?: (reservation: import('./executionReservation').ExecutionReservation) => void;
  onWarning?: (warning: string, retry: () => Promise<void>) => void;
  /** v6.8.7.5 Gate 6b — what happened to the provider's copy after LocAI saved the result. */
  onProviderCopy?: (rec: import('./providerCopy').ProviderCopyRecord) => void;
  /** v6.8.7.5 Gate 7 — what a Stop did at the provider and what is left there. */
  onStopped?: (rec: import('./providerCopy').ProviderStopRecord) => void;
  importFiles: (files: ExecutionFile[]) => Promise<void>;
}
export async function executeBinding(binding: ExecutionBinding | undefined, args: { provider: ProviderKey; model: string; key: string; surface: 'hub'|'projects'|'roundtable'; actionId: string; budget?: BudgetInput; system: string; messages: Array<{ content: unknown }>; signal: AbortSignal; onChunk: (text: string) => void; onReceipt?: (usage: UsageReceipt) => void; onStatus?: (status: string) => void }): Promise<boolean> {
  if (!binding) return false;
  const resolution=resolveExecutionEnvironment(args.provider,args.model,args.surface,binding.requirements,binding.config.environmentId,binding.config.allowance?.network);
  const environmentId=resolution.environment?.id;
  if (!environmentId) throw new Error(`Execution capability mismatch: ${resolution.missing.join(', ')}`);
  if (environmentId === 'xai-code') return false; // Existing native sender owns this one capability.
  const result = await runProviderExecution({ ...args, ...binding, config: { ...binding.config,environmentId }, prompt: args.messages.map(m => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n') });
  args.onChunk(result.text || `Imported ${result.files.length} deliverable(s).`);
  return true;
}
