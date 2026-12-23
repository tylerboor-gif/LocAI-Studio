// ── BranchSelect.tsx (v6.8.8.12 session 2A, 0.4) — the branch a repository job is made from and its draft targets ──
// Shared by the "What do you want?" box (LocAI's code, and every model intake) and the new-job page's Repository source. The
// list is read when it is shown; nothing is fetched from GitHub and Ty's folder is never switched (utils/repositoryBranches.ts).
import { useEffect, useState } from 'react';
import { Select } from './ui';
import { NO_BRANCHES, branchFor, branchLine, branchOptions, readRepositoryBranches, type RepositoryBranch, type RepositoryBranches } from '../utils/repositoryBranches';

/** The folder's branches, read again each time the window comes back (Ty may have switched in GitHub Desktop meanwhile). */
export function useRepositoryBranches(rootId: string | null | undefined): { list: RepositoryBranches; loading: boolean } {
  const [state, setState] = useState<{ root: string; list: RepositoryBranches } | null>(null);
  useEffect(() => {
    if (!rootId) return;
    const stop = new AbortController();
    const read = () => void readRepositoryBranches(rootId, stop.signal).then(list => { if (!stop.signal.aborted) setState({ root: rootId, list }); });
    read();
    window.addEventListener?.('focus', read);
    return () => { stop.abort(); window.removeEventListener?.('focus', read); };
  }, [rootId]);
  const here = state?.root === rootId ? state : null;
  return { list: here?.list ?? NO_BRANCHES, loading: !!rootId && !here };
}

export function BranchSelect({ list, loading = false, chosen, onChange, draft, disabled }: {
  list: RepositoryBranches; loading?: boolean; chosen: string | null; onChange: (branch: RepositoryBranch) => void;
  /** The job ends in a draft pull request into this branch. */ draft: boolean; disabled?: boolean;
}) {
  if (loading) return <p className="ui-note" role="status" data-branch-loading>Reading this repository’s branches…</p>;
  if (!list.ok) return <p className="ui-note" data-branch-none>LocAI could not read this folder’s branches, so the job is made from the folder as it stands.</p>;
  const at = branchFor(list, chosen);
  return (
    <div className="branch-select" data-branch-select={at?.name ?? ''}>
      <span className="branch-select-label">Branch</span>
      <Select label="Branch" portal width="lg" disabled={disabled} value={at?.name ?? ''} options={at ? branchOptions(list) : [{ value: '', label: 'Choose a branch…' }, ...branchOptions(list)]}
        onChange={name => { const b = list.branches.find(x => x.name === name); if (b) onChange(b); }} />
      <p className="ui-note" data-branch-line>{branchLine(list, at, { draft })}{list.more ? ` ${list.more} older branches are not listed.` : ''}</p>
    </div>
  );
}
