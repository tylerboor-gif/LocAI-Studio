// Types for nightReport.mjs (v6.8.8.6 session 4, Gate M), shared with Check-up › Health › Sleep.
export interface NightPass { startedAt: number; finished: boolean; quiet: boolean; steps: number; yields: number; pccCalls: number; changes: number; undone: number; heavy: { asked: boolean; stop: string | null } | null; notKept: Record<string, number> }
export interface NightReport {
  since: number; windowMs: number; passes: NightPass[];
  totals: { passes: number; finished: number; quiet: number; heavy: number; changes: number; undone: number; pccCalls: number; yields: number };
  changesByKind: Record<string, number>;
  memoriesMade: { total: number; live: number; bySource: Record<string, number>; byKind: Record<string, number> };
  noticer: { takenIn: number; kept: number; reinforced: number; skippedScripted: number; skipped: Record<string, number> };
}
export const NIGHT_WINDOW_MS: number;
export const NIGHT_PASSES_SHOWN: number;
export function nightReport(o?: { passes?: unknown[]; memories?: unknown[]; noticeRows?: unknown[]; scripted?: { noticer?: number; tai?: number } | null; now?: number; windowMs?: number }): NightReport;
export function nightMetrics(r: NightReport | null | undefined): Record<string, number | boolean>;
export function nightWords(r: NightReport | null | undefined): string[];
