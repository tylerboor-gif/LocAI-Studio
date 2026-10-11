// v6.6.6.9 G4 — the DURABLE Bench run history: immutable manifests on disk.
// Used by the launcher (`GET /bench/runs`) and by the permanent regression.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function listBenchRunManifests(dir, limit = 200) {
  const runs = [];
  let names = [];
  try { names = readdirSync(dir).filter(n => n.endsWith('.json')).sort().reverse().slice(0, limit); } catch { return runs; }
  for (const f of names) {
    try { const m = JSON.parse(readFileSync(join(dir, f), 'utf8')); if (m && typeof m === 'object' && typeof m.runId === 'string') runs.push(m); } catch { /* skip an unreadable record */ }
  }
  return runs;
}
