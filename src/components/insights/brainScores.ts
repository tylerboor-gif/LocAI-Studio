// ── brainScores.ts (v6.8.7.2 D3; its own file since v6.8.8.11 session 5) — a brain's last results in words, and recent stalls ──
// Read by Check-up's Scoreboard and System & Spend. Pure but for the stall monitor's own snapshot.
import { APPLE_ID, PCC_ID, type BrainEntry } from '../../utils/tai/brains/brainList';
import type { BrainRun } from './useCheckRun';
import { getStallSnapshot } from '../../utils/perf/stallMonitor';
import type { InsightsSummary } from '../../utils/tai/insights/client';
import { ago } from './parts';

export const STALL_WINDOW_MS = 10 * 60_000;
export const STALL_MIN_MS = 200;
/** Stalls over 200 ms in the last 10 minutes, or null when this browser can't watch for them. */
export function recentStalls(now = Date.now()): number | null {
  const s = getStallSnapshot();
  if (!s.running && !s.stalls.length) return null;
  return s.stalls.filter(x => x.durationMs > STALL_MIN_MS && now - x.at <= STALL_WINDOW_MS && !x.detail?.pageHidden).length;
}

const CHECK_WORDS: Record<BrainRun['check'], string> = { quick: 'Quick check-up', full: 'Full check-up', replay: 'Conversation replay' };
/** A brain's last result on a check, in words: "Conversation replay · 27 of 30 right · just now". Pure. */
export function brainRunLine(r: BrainRun, now = Date.now()): string {
  const score = r.replay ? `${r.replay.judged.filter(j => j.right).length} of ${r.replay.judged.length} right`
    : r.checkup?.results?.length ? `${r.checkup.results.reduce((n, x) => n + x.passed, 0)} of ${r.checkup.results.reduce((n, x) => n + x.samples, 0)} right` : r.state === 'done' ? 'finished' : 'no score';
  return `${CHECK_WORDS[r.check]} · ${r.state === 'stopped' ? 'stopped' : r.state === 'failed' ? 'had errors' : score} · ${ago(r.at, now)}`;
}
/** A brain's latest stored check-up pass rate (from the summary's skill history for its subject), or null. Pure. */
export function storedScore(summary: InsightsSummary, b: BrainEntry): { passed: number; samples: number; at: number } | null {
  const subject = b.id === APPLE_ID ? 'apple' : b.id === PCC_ID ? 'pcc' : b.kind === 'local' ? 'qwen' : null;
  if (!subject) return null;
  const runs = summary.skills.filter(h => h.subject === subject).flatMap(h => h.runs.filter(r => b.kind !== 'local' || (r.localModel ?? 'qwen3.5-4b') === b.key).slice(0, 1));
  return runs.length ? { passed: runs.reduce((n, r) => n + r.passed, 0), samples: runs.reduce((n, r) => n + r.samples, 0), at: Math.max(...runs.map(r => r.at)) } : null;
}
