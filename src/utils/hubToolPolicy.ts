import type { ProviderKey, ToolSpec } from '../types';
import { toolsFor } from './toolCapabilities';
export const HUB_EXCLUDED_TOOL_REASONS: Record<string, string> = {
  computerUse: 'No qualified owner-action transport for this tool in the crew sender',
  browserUse: 'No qualified owner-action transport for this tool in the crew sender',
  applyPatch: 'No qualified apply-patch proposal/approval transport in the crew sender',
};
export function hubToolExclusion(spec: ToolSpec): string | undefined {
  if (spec.execution === 'client' && !spec.adapter) return 'Client action has no qualified crew execution/approval transport';
  return HUB_EXCLUDED_TOOL_REASONS[spec.id];
}
export function hubToolTruth(provider: ProviderKey, model?: string) {
  return toolsFor(provider, model).map(spec => {
    const reason = hubToolExclusion(spec);
    return { spec, hubEnabled: !reason, reason };
  });
}
