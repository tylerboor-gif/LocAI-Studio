export const REALTIME_TOOL_NAMES: readonly string[];
export const REALTIME_TOOLS_LATER: readonly string[];
export const REALTIME_TOOL_MAX: number;
export const REALTIME_TOOL_DESCRIPTION_MAX: number;
export interface RealtimeToolDeclaration { name: string; description: string; parameters: { type: 'object'; properties?: Record<string, unknown>; required?: readonly string[] } }
export function realtimeToolsProblem(tools: unknown): string | null;
