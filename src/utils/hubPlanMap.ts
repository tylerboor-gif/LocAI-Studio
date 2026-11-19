// ── hubPlanMap.ts (v6.8.7.5 Gate 7 corrective 2) — fetch the planning map of a staged copy and keep it on the job ──
//
// A Lead planning a repository job plans from the code map (scripts/heal/codeMap.mjs), not from raw files. The map is
// read from the local launcher when the copy is staged and again before planning if it is missing (a job made before
// this change), so "Retry planning" on an older job takes the same path. Nothing leaves the Mac here.
import { getJobs, patchJob } from './hub';
import { healPlanMap } from './healClient';
import { candidatePaths, storedPlanMap, type StoredPlanMap } from './hubPlanBudget';

const inFlight = new Map<string, Promise<StoredPlanMap | null>>();
/** The job's planning map, read once per staged copy. Null when the job has no staged copy or the launcher cannot answer. */
export function ensurePlanMap(jobId: string): Promise<StoredPlanMap | null> {
  const job = getJobs().find(j => j.id === jobId);
  if (!job?.codeJob?.staged) return Promise.resolve(null);
  if (job.planMap && job.planMap.at >= job.codeJob.staged.at && job.planMap.excerpts != null) return Promise.resolve(job.planMap);
  const running = inFlight.get(jobId); if (running) return running;
  const p = (async () => {
    try {
      const issue = `${job.goal}\n${job.brief?.ask ?? ''}\n${(job.brief?.acceptance ?? []).join('\n')}`;
      const map = await healPlanMap(jobId, candidatePaths(issue), issue);
      if (!map?.ok) return null;
      const stored = storedPlanMap(map);
      patchJob(jobId, { planMap: stored });
      return stored;
    } catch { return null; } finally { inFlight.delete(jobId); }
  })();
  inFlight.set(jobId, p);
  return p;
}
