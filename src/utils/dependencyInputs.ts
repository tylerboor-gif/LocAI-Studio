// ── dependencyInputs.ts (v6.6.6.6) — WHAT A TASK'S CHECKPOINT WAS BUILT ON ────
//
// A checkpoint is only valid for the inputs it was produced against. This is
// the deterministic identity of those inputs: for every dependency, its reply
// (hashed), the files it produced, and each file's content hash + revision.
// If any dependency is repaired or rewritten, the fingerprint changes and the
// Hub treats the task's checkpoint as stale (fresh attempt, never resume).
//
// Synchronous FNV-1a over canonical JSON: identity for change detection inside
// one local ledger, not a security primitive.
import type { HubJob, HubTask } from './hub';

function fnv1a(text: string): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x811c9dc5) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function dependencyInputs(job: Pick<HubJob, 'tasks'>, task: Pick<HubTask, 'dependsOn'>) {
  return [...(task.dependsOn ?? [])].sort().map(id => {
    const d = job.tasks.find(t => t.id === id);
    return {
      id,
      result: d?.result ? fnv1a(d.result) : '',
      files: [...(d?.producedFiles ?? [])].sort(),
      content: d?.artifactStatus?.contentSha256 ?? '',
      revision: d?.artifactStatus?.revision ?? 0,
    };
  });
}

/** Empty string for a task with no dependencies (nothing upstream can go stale). */
export function dependencyInputFingerprint(job: Pick<HubJob, 'tasks'>, task: Pick<HubTask, 'dependsOn'>): string {
  const inputs = dependencyInputs(job, task);
  return inputs.length ? `in_${fnv1a(JSON.stringify(inputs))}` : '';
}
