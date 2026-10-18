// ── perf/baselines.ts (v6.8.5 M10) — speed-pass records, baselines and regression flags (pure; no session code) ──
import { sha256Hex } from '../../sourceCapture';
import type { TaiSessionMode } from '../sessionProtocol';
import { benchRuns, putBenchRun } from '../telemetry/client';
import type { EnvironmentFingerprint } from '../telemetry/types';

export const PERF_VERSION = 1;
export const PERF_MODES = ['qwen-apple', 'apple-intelligence', 'qwen-local'] as const satisfies readonly TaiSessionMode[];
export type PerfMode = typeof PERF_MODES[number];
/** Short, fixed and neutral, so runs are comparable; the first is the cold turn. */
export const PERF_PROMPTS: readonly string[] = Object.freeze([
  'What is twelve times twelve?',
  'In one sentence, what does a compressor do?',
  'Name one common microphone polar pattern.',
  'In one sentence, why do vocals sound muddy?',
]);
export const PERF_METRICS = ['connectMs', 'cold.firstTextMs', 'cold.firstAudioMs', 'cold.turnMs', 'warm.firstTextMs', 'warm.firstAudioMs', 'warm.turnMs'] as const;
/** A metric regressed when it is both 25 % and 150 ms slower than the baseline; improved when 20 % faster. */
export const REGRESSION_RULE = Object.freeze({ slowerBy: 1.25, minMs: 150, fasterBy: 0.8 });
export interface PerfMetric { value: number | null; n: number; p50?: number | null; p90?: number | null; unit: 'ms' }
export interface PerfTurn { index: number; cold: boolean; firstTextMs: number | null; firstAudioMs: number | null; turnMs: number | null; answeredBy: string | null; delivery: string; ok: boolean }
export interface PerfRun {
  id: string; kind: 'perf'; suiteId: `perf-${PerfMode}`; suiteVersion: number; suiteHash: string; at: number; durationMs: number; status: 'complete' | 'partial' | 'failed';
  fingerprintId: string | null; fingerprint: EnvironmentFingerprint | null; baseline?: boolean; baselineMarkedAt?: number;
  result: { metrics: Record<string, PerfMetric>; cases: PerfTurn[]; notes: string[] }; error?: string;
}
export const perfSuiteHash = () => sha256Hex(JSON.stringify({ v: PERF_VERSION, prompts: PERF_PROMPTS }));

/** The baseline for one option on one macOS build: the one the owner marked most recently, else the first complete run. */
export function baselineFor(runs: PerfRun[], mode: PerfMode, macOSBuild: string | null): PerfRun | null {
  const mine = runs.filter(r => r.suiteId === `perf-${mode}` && r.status === 'complete' && (r.fingerprint?.macOS.build ?? null) === macOSBuild).sort((a, b) => a.at - b.at);
  const marked = mine.filter(r => r.baseline).sort((a, b) => (b.baselineMarkedAt ?? b.at) - (a.baselineMarkedAt ?? a.at));
  return marked[0] ?? mine[0] ?? null;   // the owner's most recent choice, else the first complete run
}

export interface PerfFlag { metric: string; baseline: number | null; latest: number | null; verdict: 'regressed' | 'improved' | 'same' | 'not-comparable' }
/** Latest against baseline, metric by metric (median ms; lower is better). Different prompts are never compared. */
export function comparePerf(latest: PerfRun, baseline: PerfRun | null): PerfFlag[] {
  return PERF_METRICS.map(metric => {
    const b = baseline?.result.metrics[metric]?.value ?? null, l = latest.result.metrics[metric]?.value ?? null;
    if (!baseline || baseline.id === latest.id || baseline.suiteHash !== latest.suiteHash || b == null || l == null || b <= 0) return { metric, baseline: b, latest: l, verdict: 'not-comparable' as const };
    const verdict = l > b * REGRESSION_RULE.slowerBy && l - b > REGRESSION_RULE.minMs ? 'regressed' as const : l < b * REGRESSION_RULE.fasterBy ? 'improved' as const : 'same' as const;
    return { metric, baseline: b, latest: l, verdict };
  });
}

export async function perfRuns(): Promise<PerfRun[]> {
  const all = await Promise.all(PERF_MODES.map(m => benchRuns(`perf-${m}`).then(r => r.runs as unknown as PerfRun[]).catch(() => [] as PerfRun[])));
  return all.flat().filter(r => r.kind === 'perf');
}
/** The owner marks a run as its option's baseline (stored again with the mark; history is kept). */
export const markPerfBaseline = (run: PerfRun, store = putBenchRun, now = Date.now()) => store({ ...run, baseline: true, baselineMarkedAt: now } as unknown as Record<string, unknown>);
