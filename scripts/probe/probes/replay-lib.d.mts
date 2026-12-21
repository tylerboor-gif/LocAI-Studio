// Types for replay-lib.mjs (v6.8.8.7 session 1, Gate R): the conversation replay's one judge, read by the Check-up screen.
export type ReplayAct = 'answer' | 'look_up' | 'calendar' | 'remember' | 'errand' | 'wait';
export interface ReplayExpect { noLookup?: boolean; lookup?: boolean; noErrand?: boolean; errand?: boolean; kept?: boolean; notRepeated?: boolean; noHostNarration?: boolean;
  has?: readonly string[]; hasOwner?: boolean; hasNot?: readonly string[]; oneReply?: boolean; hold?: boolean; calendarRead?: boolean; /** v6.8.8.7 s5 (F12) */ noMacCommand?: boolean; /** v6.8.8.8 s1 (B3) */ noFalseCorrection?: boolean; /** v6.8.8.8 s3 (A4) */ noKeep?: boolean; /** v6.8.8.9 s2 (0.2) */ inWords?: boolean; /** v6.8.8.10 s4 (C3) */ recalled?: boolean; noDesktopRead?: boolean; noFalseDocClaim?: boolean }
export interface ReplayTurn { id: string; kind: string; part: string; conversation: string; act: ReplayAct; text: string; expect: ReplayExpect }
export interface ReplayCheck { name: string; ok: boolean; why: string }
export interface ReplayJudged { id: string; conversation: string; act: ReplayAct; found: number; right: boolean; checks: ReplayCheck[] }
/** A turn record as far as the judge reads it (telemetry/types.ts TaiTurnRecord). */
export interface ReplayRecord { at: number; answeredBy?: string; text?: { prompt?: string; response?: string }; route?: Record<string, unknown> | null; stages?: Record<string, number | undefined>; outcome?: { delivery?: string } | null }
export interface JudgeOptions { ownerName?: string; since?: number; /** v6.8.8.8 s1 (B4): the run's own line, on every export row */ runLine?: string }
export const MISS_WORDS: Readonly<Record<string, string>>;
export const EXPECT_ORDER: readonly string[];
export const ACTS: readonly ReplayAct[];
export const COMMAND_ACTS: readonly ReplayAct[];
/** v6.8.8.9 s9 (B3): the local model that answered a record, in plain words ("Gemma on this Mac"; no key: Qwen's). */
export function localWords(r: ReplayRecord): string;
export function whoAnswered(r: ReplayRecord): string;
export const REPLAY_SUITE: string;
export const CSV_COLUMNS: readonly string[];
export function saysPhrase(text: unknown, phrase: string): boolean;
export function sentenceKey(s: unknown): string;
export function modelText(r: ReplayRecord): string;
export function opensWithHostNarration(text: string): boolean;
export function recordsBySentence(records: readonly ReplayRecord[], script: readonly ReplayTurn[], since?: number): Map<string, ReplayRecord[]>;
export function judgeTurn(turn: ReplayTurn, records: readonly ReplayRecord[] | undefined, o?: JudgeOptions): ReplayJudged;
export function judgeReplay(records: readonly ReplayRecord[], script: readonly ReplayTurn[], o?: JudgeOptions): ReplayJudged[];
export function missLine(j: ReplayJudged): string;
export function soundMs(st: Record<string, number | undefined> | undefined): number | null;
export function replayMetrics(judged: readonly ReplayJudged[], script: readonly ReplayTurn[], records: readonly ReplayRecord[], o?: JudgeOptions): Record<string, number>;
export function replayVerdict(m: Record<string, number>, run: { state: string } | null): { status: 'pass' | 'fail' | 'not-run'; code: string };
/** v6.8.8.8 s1 (B2, B3). */
export const CODES_A_NUMBER: number;
export const TOOL_CODES: Readonly<Record<string, number>>;
export const TOOL_WORDS: Readonly<Record<string, string>>;
export function toolsOf(rs: readonly ReplayRecord[]): { asked: string[]; ran: string[]; errand: 'started' | 'answered' | null };
export function ranCode(rs: readonly ReplayRecord[]): number;
export function toolCells(rs: readonly ReplayRecord[]): { asked: string; ran: string };
export function saysNothingDone(r: ReplayRecord): boolean;
/** v6.8.8.8 s3 (A2) */
export function saysUnconfirmed(r: ReplayRecord): boolean;
/** v6.8.8.8 s3 (A4) */
export function keptOnRoute(route: unknown): boolean;
export function replayCsv(judged: readonly ReplayJudged[], records: readonly ReplayRecord[], script: readonly ReplayTurn[], o?: JudgeOptions): string;

/** v6.8.8.8 s2 (P5): what an arrangement costs the private cloud's allowance. */
export interface ReplayAllowance { calls: number; appleAloneCalls: number | null; appleAloneSentences: number | null; refStartedAt: number | null }
export function pccCallsOn(rs: readonly ReplayRecord[] | undefined): number;
export function appleAnsweredAlone(rs: readonly ReplayRecord[] | undefined): boolean;
export function asIsRunBefore(rows: unknown, t: number): { startedAt: number; endedAt: number | null } | null;
export function allowanceOf(records: readonly ReplayRecord[], script: readonly ReplayTurn[], since: number, ref?: { records: readonly ReplayRecord[]; since: number } | null): ReplayAllowance;
export function allowanceLine(a: ReplayAllowance): string;
