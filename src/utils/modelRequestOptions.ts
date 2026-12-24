// ── modelRequestOptions.ts (v6.8.8.13 s2, Gate B) — A VISIBLE SWITCH REACHES THE REQUEST ──
// Cause of the dropped switches: every sender and page typed its own list of tool flags (three in Interact and Projects
// alone), and each list had missed some: Claude's page reading, code, computer and browser in Projects; tool search, file
// edits, shell and skills in Interact. A list typed twice drifts, so there is one now, and it is the registry the switches
// themselves are drawn from (toolCapabilities.ts `toolsFor`): what a surface shows, its request carries.
import type { ProviderKey, ToolId, ToolSpec } from '../types';
import { toolsFor } from './toolCapabilities';
import { HUB_EXCLUDED_TOOL_REASONS } from './hubToolPolicy';

export type RequestSurface = 'interact' | 'projects' | 'roundtable' | 'hub';

/** A surface's saved switches, under the registry's ids or the two older names Gemini's rail saved. */
export type ToolSwitches = Partial<Record<ToolId, boolean>> & {
  googleSearch?: boolean; codeExecution?: boolean;
  vectorStoreIds?: string; attachmentFileIds?: string; fileSearchStore?: string;
};
/** The two names Gemini's settings were first saved under; renaming them in storage would reset everyone's switches. */
export const SAVED_TOOL_ALIASES: Partial<Record<ToolId, 'googleSearch' | 'codeExecution'>> = { webSearch: 'googleSearch', codeInterpreter: 'codeExecution' };

/** Why a tool is not offered on a surface. A Roundtable seat runs through the crew's sender, so the crew's reasons hold there too. */
export function toolExclusion(id: ToolId, surface: RequestSurface): string | undefined {
  return surface === 'roundtable' || surface === 'hub' ? HUB_EXCLUDED_TOOL_REASONS[id] : undefined;
}

/** The switches a surface shows for this exact model. The same list decides what is sent. */
export function toolSwitchesFor(provider: ProviderKey, model: string, surface: RequestSurface): ToolSpec[] {
  return toolsFor(provider, model).filter(t => !toolExclusion(t.id, surface));
}

export type HostedToolOptions = Partial<Record<ToolId, boolean>> & { vectorStoreIds?: string; attachmentFileIds?: string };

/** The tool options for one request: every switch this surface shows for this model that is on, under its registry id. */
export function hostedToolOptions(provider: ProviderKey, model: string, on: ToolSwitches | undefined, surface: RequestSurface): HostedToolOptions {
  const out: HostedToolOptions = {};
  if (!on) return out;
  for (const { id } of toolSwitchesFor(provider, model, surface)) {
    const alias = SAVED_TOOL_ALIASES[id];
    if (on[id] || (alias && on[alias])) out[id] = true;
  }
  if (out.fileSearch) out.vectorStoreIds = on.fileSearchStore || on.vectorStoreIds;
  if (out.attachmentSearch) out.attachmentFileIds = on.attachmentFileIds;
  return out;
}
