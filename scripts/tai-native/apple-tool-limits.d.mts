// Types for apple-tool-limits.mjs (v6.8.8.8 session 4, Gate R): Apple's tool route's limits, written once.
export const APPLE_TOOL_LIMITS: Readonly<{ maxTools: number; maxDescriptionChars: number; maxFields: number; maxResultChars: number; maxCallsPerTurn: number; defaultDeadlineMs: number; minDeadlineMs: number; maxDeadlineMs: number }>;
export const APPLE_TOOL_FIELD_KINDS: readonly string[];
export function appleToolNameOk(s: unknown): boolean;
export function appleToolDeclsProblem(raw: unknown): string | null;
/** v6.8.8.8 s6 (D6): why Apple's model could not have made this call under these declarations, or null. */
export function appleToolCallProblem(decls: unknown, name: string, args: unknown): string | null;
