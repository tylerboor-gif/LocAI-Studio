export type CodeChangeState = 'pending' | 'checking' | 'passed' | 'failed' | 'repair-requested' | 'repairing' | 'rechecking' | 'accepted' | 'blocked' | 'rejected';

export interface CodeChangeCheckResult {
  kind: string;
  passed: boolean;
  detail: string;
}

export interface CodeChangeRevision {
  n: number;
  at: number;
  note: string;
  files: string[];
}

export interface CodeChangeArtifact {
  id: string;
  type: 'code-change';
  title: string;
  jobId: string;
  workspaceId: string;
  projectId?: string;
  ticketIds: string[];
  taskIds: string[];
  sourceIdentity: string;
  baseRevision: string;
  files: string[];
  diff: { path: string; kind: 'add' | 'delete' | 'edit'; before?: string; after?: string }[];
  revision: number;
  revisions: CodeChangeRevision[];
  checks: CodeChangeCheckResult[];
  verifier: 'passed' | 'failed' | 'skipped';
  state: CodeChangeState;
  spendUsd: number;
  spendQuality: 'Actual' | 'Derived' | 'Estimated' | 'Unknown';
}

export function newCodeChange(partial: Omit<CodeChangeArtifact, 'type' | 'id' | 'revision' | 'revisions' | 'state'> & { id?: string; revision?: number; state?: CodeChangeState }): CodeChangeArtifact {
  return {
    ...partial,
    id: partial.id ?? `cc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    type: 'code-change',
    revision: partial.revision ?? 1,
    revisions: [{ n: partial.revision ?? 1, at: Date.now(), note: 'initial', files: partial.files }],
    state: partial.state ?? 'pending',
  };
}
