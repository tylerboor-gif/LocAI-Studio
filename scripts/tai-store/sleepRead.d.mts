// Types for sleepRead.mjs (v6.8.8.8 session 8, Gate R), shared with Check-up › Health and Today.
export const READ_SCORE_PER_NIGHT: number;
export const READ_WEEK_DAYS: number;
export const IDEA_MIN_RIGHT: number;
export const IDEA_MIN_NONE: number;
export const READ_KINDS: readonly string[];
export interface ReadWeek { sentences: number; none: { n: number; falseStarts: number }; byKind: Record<string, { right: number; wrong: number; falseStarts: number; missed: number }>; refusals: Record<string, number>; stray: number }
export function readLabelOf(r: unknown): { commands: Array<{ kind: string } & Record<string, unknown>> } | { none: true } | null;
export function sameCommand(got: unknown, want: unknown): boolean;
export function whyCode(why: unknown): string | null;
export function scoreRead(o: { turnId: string; at: number; label: unknown; read: unknown; kindOf: Record<string, string> }): Record<string, unknown>;
export function readScoreWeek(rows: unknown[], o?: { now?: number; days?: number }): ReadWeek;
export function readIdeas(week: ReadWeek | null | undefined, liveKinds: readonly string[], said?: (k: string) => string): Array<{ kind: 'slip' | 'ready'; kinds: string[]; text: string }>;
