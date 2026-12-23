// ── repositoryBranches.ts (v6.8.8.12 session 2A, 0.4) — which branch a repository job is made from, and its draft PR targets ──
//
// Cause: a job was always made from whatever branch the folder had checked out, and the page first said which on the consent
// sheet, after planning was paid for. Ty works on feature branches and wants to see and choose it before Start. The launcher
// reads the folder's branches (scripts/github/gitCopy.mjs listBranches: read only, nothing fetched, nothing switched); the
// choice travels with the job (build.branch) to staging, which copies that branch's commit out, and to the publisher, which
// targets that branch. A chosen branch is always explicit once the list is known, so a later checkout cannot move the job.
import type { SelectOption } from '../components/ui';

export interface RepositoryBranch {
  name: string;
  /** The commit a job made from it builds on. */
  sha: string | null;
  local: boolean; github: boolean;
  at: number;
}
export interface RepositoryBranches {
  ok: boolean;
  /** The branch the folder has checked out now; null when detached. */
  current: string | null;
  detached: boolean;
  branches: RepositoryBranch[];
  /** How many older branches are not listed. */
  more?: number;
}
export const NO_BRANCHES: RepositoryBranches = { ok: false, current: null, detached: false, branches: [] };
export const shortSha = (sha: string | null | undefined): string => (sha ?? '').slice(0, 7);

/** The folder's branches as the launcher reads them; NO_BRANCHES when it is not running or the folder is not a git checkout. */
export async function readRepositoryBranches(rootId: string, signal?: AbortSignal): Promise<RepositoryBranches> {
  try {
    const res = await fetch(`/launcher/repo/branches?root=${encodeURIComponent(rootId)}`, { signal });
    const body = await res.json() as Partial<RepositoryBranches>;
    if (!res.ok || body.ok !== true || !Array.isArray(body.branches)) return NO_BRANCHES;
    return { ok: true, current: body.current ?? null, detached: body.detached === true, branches: body.branches, more: body.more ?? 0 };
  } catch { return NO_BRANCHES; }
}

/** The branch a job is made from: the one Ty chose while the folder still has it, else the one checked out. Pure. */
export function branchFor(list: RepositoryBranches, chosen: string | null | undefined): RepositoryBranch | null {
  const find = (name: string | null | undefined) => (name ? list.branches.find(b => b.name === name) ?? null : null);
  return find(chosen) ?? find(list.current);
}
const whereWord = (b: RepositoryBranch, current: string | null) =>
  b.name === current ? 'Checked out on this Mac' : b.local && b.github ? 'On this Mac and GitHub' : b.local ? 'Only on this Mac: publish it before a draft can target it' : 'On GitHub, as this Mac last read it';
export function branchOptions(list: RepositoryBranches): SelectOption<string>[] {
  return list.branches.map(b => ({ value: b.name, label: `${b.name} · ${shortSha(b.sha) || 'no commit'}`, hint: whereWord(b, list.current), ...(b.sha ? {} : { disabled: true }) }));
}
/** What choosing this branch means, in one line. `draft`: the job ends in a draft pull request into it. Pure. */
export function branchLine(list: RepositoryBranches, b: RepositoryBranch | null, opts: { draft: boolean }): string {
  if (!b) return list.detached ? 'Your folder is not on a branch (detached HEAD). Choose the branch this job is made from.' : 'Choose the branch this job is made from.';
  const switched = b.name === list.current ? '' : ' Your folder stays on the branch it is on.';
  if (opts.draft) return `Made from ${shortSha(b.sha)}, and the draft pull request targets ${b.name}.${b.github ? '' : ' It is not on GitHub yet: publish it first (GitHub Desktop › Publish branch).'}${switched}`;
  return b.name === list.current ? 'The copy is your folder as it is now, with edits you have not committed.' : `The copy is this branch’s last commit, ${shortSha(b.sha)}.${switched}`;
}
