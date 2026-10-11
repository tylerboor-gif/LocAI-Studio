// ── bench/runHistory.ts (v6.6.6.9 G3/G4) — durable, visible Bench runs ────────
// Pure helpers shared by App (history merge) and the Test Bench page (status).

type RunRecord = Record<string, unknown>;
const when = (r: RunRecord) => Number(r.createdAt ?? r.generatedAt ?? r.startedAt ?? 0) || Date.parse(String(r.createdAt ?? r.generatedAt ?? '')) || 0;

/** Union by runId (incoming — the on-disk authority — wins), newest first. */
export function mergeBenchRuns(prev: RunRecord[], incoming: RunRecord[]): RunRecord[] {
  const byId = new Map<string, RunRecord>();
  for (const r of prev) if (typeof r.runId === 'string') byId.set(r.runId, r);
  for (const r of incoming) if (typeof r.runId === 'string') byId.set(r.runId, r);
  const anon = prev.filter(r => typeof r.runId !== 'string');
  return [...byId.values()].sort((a, b) => when(b) - when(a)).concat(anon);
}

/** Case progress from the runner's `[k/N] caseId …` lines (last one wins). */
export function parseBenchProgress(output: string | undefined): { done: number; total: number; current?: string } | null {
  const all = [...String(output ?? '').matchAll(/\[(\d+)\/(\d+)\]\s+(\S+)/g)];
  const last = all.at(-1);
  return last ? { done: Number(last[1]), total: Number(last[2]), current: last[3] } : null;
}
