// ── hubReconcile.ts (v6.5.1) — DERIVED STATE INVARIANT REPAIR ────────────────
// Unambiguous drift is corrected locally and recorded. Ambiguous contradictions
// are returned for the user. History is never invented.

import { getJobs, patchJob, planFingerprint, updateArtifactState } from './hub';
import { getProjects } from './projectStore';
import { logRecovery } from './hubRecovery';
import { requestAttention } from './attention';
import { isInteractiveRef, parseArtifactState, manifestFromNote } from './interactiveArtifact';

export function reconcileJob(jobId: string): { fixed: string[]; ambiguous: string[] } {
  const job = getJobs().find(j => j.id === jobId);
  const fixed: string[] = [];
  const ambiguous: string[] = [];
  if (!job) return { fixed, ambiguous };

  const project = getProjects().find(p => p.id === job.projectId);

  if (job.consentAt && job.approvedPlanFingerprint && planFingerprint(job) !== job.approvedPlanFingerprint && !job.planStale) {
    patchJob(jobId, { planStale: true });
    fixed.push('Approved fingerprint no longer matches the executable plan — marked stale.');
  }

  for (const task of job.tasks) {
    const ids = [...new Set([...(task.producedArtifactIds ?? []), ...(task.verifiedArtifactIds ?? [])])];
    for (const id of ids) {
      const art = project?.artifacts?.find(a => a.id === id);
      if (!art || !isInteractiveRef(art.ref)) continue;
      const stamped = parseArtifactState(art.note);
      if (task.verification === 'passed' && stamped.verification === 'pending') {
        updateArtifactState(job.projectId, id, { verification: 'pass' });
        fixed.push(`Task ${task.title} was verified; artifact ${id} was still pending.`);
      }
      /* v6.6.1 — REMOVED: "task accepted ⇒ artifact accepted". Task review and
         artifact acceptance are separate owner decisions; reconciliation must
         never promote one into the other. A contradiction is reported instead. */
      if (stamped.acceptance === 'accepted' && stamped.verification !== 'pass' && !manifestFromNote(art.note)?.acceptedDespiteWarning) {
        ambiguous.push(`Artifact ${art.title} is marked accepted but its verification is ${stamped.verification}.`);
      }
      if (task.repairOfTaskId && task.status === 'doing' && stamped.verification !== 'repairing') {
        updateArtifactState(job.projectId, id, { verification: 'repairing' });
        fixed.push(`Repair in flight; artifact ${id} marked repairing.`);
      }
      const manifest = manifestFromNote(art.note);
      if (manifest) {
        const missing = manifest.files.filter(name => !project?.files.some(f => f.name === name));
        if (missing.length) ambiguous.push(`Artifact ${art.title} manifest references missing files: ${missing.join(', ')}.`);
      }
    }

    if (task.repairOfTaskId && task.verification === 'passed') {
      const root = job.tasks.find(t => t.id === (task.repairRootTaskId ?? task.repairOfTaskId));
      if (root && root.verification === 'failed' && root.status !== 'done') {
        ambiguous.push(`Repair of "${root.title}" passed but the root task is still failed — settle the lineage.`);
      }
    }
  }

  /* Settled tasks are mechanical truth, not semantic success. Only the
     structured closing-review/settlement authority may declare completion. */

  if (fixed.length) logRecovery(jobId, { kind: 'reconcile', text: fixed.join(' ') });
  if (ambiguous.length) {
    logRecovery(jobId, { kind: 'invariant-ambiguous', text: ambiguous.join(' ') });
    requestAttention('hub', 'blocked', ambiguous[0]);
  }
  return { fixed, ambiguous };
}
