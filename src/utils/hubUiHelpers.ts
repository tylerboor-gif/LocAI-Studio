import {jobSpendTruth,spendTruthLabel} from './hubSpendTruth';
// ── hubUiHelpers.ts (v6.6.2) — non-component helpers for Mission Control UI ─
import { useEffect, useRef, useState } from 'react';
import { loadArtifactSnapshot, peekArtifactSnapshot, subscribeArtifactSnapshots, type SnapshotFile } from './artifactSnapshots';
import type { HubJob } from './hub';
import { exportHubDiagnostics } from './hubDiagnostics';
import { repairHelpersOf } from './hubLifecycle';
import { fmtUsd } from './hubCost';

/* Escape closes the TOP-MOST surface only: one listener, a stack of handlers. */
const escapeStack: Array<{ current: () => void }> = [];
let escapeBound = false;
function onEscapeKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || e.defaultPrevented || !escapeStack.length) return;
  const target = e.target as HTMLElement | null;
  if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) && !target.closest('.hub-sheet')) return;
  e.preventDefault();
  escapeStack[escapeStack.length - 1].current();
}
export function useEscape(onClose: () => void): void {
  const ref = useRef(onClose);
  useEffect(() => { ref.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!escapeBound) { window.addEventListener('keydown', onEscapeKey); escapeBound = true; }
    const entry = ref;
    escapeStack.push(entry);
    return () => { const i = escapeStack.lastIndexOf(entry); if (i >= 0) escapeStack.splice(i, 1); };
  }, []);
}

export type DiagnosticsChoice = 'safe' | 'full' | 'dismiss';

/** Pure decision: what (if anything) a choice exports. Dismiss exports nothing. */
export function diagnosticsForChoice(jobId: string, choice: DiagnosticsChoice): string | null {
  if (choice === 'dismiss') return null;
  return exportHubDiagnostics(jobId, { includeContent: choice === 'full' });
}

export function vvLabel(task: { status: string; modelVerdict?: string }): string {
  if (task.status !== 'done') return task.status === 'doing' ? 'V&V running' : 'V&V pending';
  if (!task.modelVerdict) return 'V&V complete · verdict inconclusive';
  return `V&V ${task.modelVerdict.toUpperCase()}`;
}

const SHORT: Array<[RegExp, string]> = [
  [/^(web|google) search/i, 'Web'], [/^x search/i, 'X'], [/^code/i, 'Code'], [/^image/i, 'Image'],
  [/^file search/i, 'Files'], [/^hosted shell/i, 'Shell'], [/^skills/i, 'Skills'], [/^edit files/i, 'Edit'],
  [/^tool search/i, 'Tools'], [/^read a url/i, 'URL'], [/^computer/i, 'Computer'],
];
export function shortToolLabel(label: string): string {
  return SHORT.find(([re]) => re.test(label))?.[1] ?? label.split(/\s+/)[0];
}

export function spendLine(job: HubJob, producerId?: string): string | undefined {
  if (!producerId) return undefined;
  const ids = new Set([producerId, ...repairHelpersOf(job, producerId).map(t => t.id)]);
  const total = job.tasks.filter(t => ids.has(t.id)).reduce((s, t) => s + (t.spendUsd ?? 0), 0);
  const unresolved=job.tasks.filter(t=>ids.has(t.id)).some(t=>jobSpendTruth(job,{taskId:t.id}).unresolved);
  return total>0||unresolved?`${unresolved?(total>0?'≥ '+fmtUsd(total)+' known':'Unknown'):fmtUsd(total)} build · ${spendTruthLabel(jobSpendTruth(job))} job`:undefined;
}

/**
 * v6.6.3 §2.1 — the bytes of ONE artifact revision. Pinned snapshot first;
 * a legacy revision with no snapshot falls back to the current Project files
 * (and says so). While the snapshot is loading nothing is shown, so a newer
 * revision's bytes can never flash in its place.
 */
export function usePinnedArtifactFiles(artifactId: string | undefined, revision: number | undefined, fallback: () => SnapshotFile[]): { files: SnapshotFile[]; pinned: boolean; loading: boolean } {
  const [, force] = useState(0);
  useEffect(() => subscribeArtifactSnapshots(() => force(n => n + 1)), []);
  useEffect(() => {
    if (artifactId && revision) void loadArtifactSnapshot(artifactId, revision);
  }, [artifactId, revision]);
  if (!artifactId || !revision) return { files: [], pinned: false, loading: false };
  const snap = peekArtifactSnapshot(artifactId, revision);
  if (snap === undefined) return { files: [], pinned: false, loading: true };
  if (snap === null) return { files: fallback(), pinned: false, loading: false };
  return { files: snap, pinned: true, loading: false };
}
