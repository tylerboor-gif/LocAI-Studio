// ── scripts/github/gitCopy.mjs (v6.8.8.4 Gate C, C2) — the one way LocAI reads a commit out of Ty's folder ──
//
// Cause (attempt 3 of self-build, PLAN.md Gate C): the job's staged copy was Ty's working folder (session.mjs stage →
// intake.mjs copyRoot), and the publisher compared it with a clean checkout of the commit (publisher.mjs authorization).
// Any uncommitted edit, untracked or ignored-but-readable file made the two differ, so the grant was refused, and the exact
// comparison is the only thing keeping such files (for example `.grok/app-env.json`) off a provider. The comparison stays
// exact; the copy is now made from the commit, through this module, the same way the publisher checks it, so the two agree
// by construction.
//
// Launcher only. Git runs with hooks off, no system or global config, no prompts, and a fixed identity. The scratch clone
// copies objects (no hard links into Ty's .git) and is removed by the caller.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

export function git(cwd, args, input) {
  return execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'protocol.file.allow=always', ...args], {
    cwd,
    input,
    encoding: 'utf8',
    timeout: 30000,
    maxBuffer: 16 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_AUTHOR_NAME: 'LocAI AI builder',
      GIT_AUTHOR_EMAIL: 'locai@localhost',
      GIT_COMMITTER_NAME: 'LocAI AI builder',
      GIT_COMMITTER_EMAIL: 'locai@localhost'
    }
  }).trim();
}

const OID = /^[a-f0-9]{40}$/;

/** A detached checkout of commit `sha` of the repository at `root`, in a fresh folder under `scratchRoot`. Returns the
 *  checkout's path; the caller removes `dirname(path)` when done (`dropCheckout`). Throws when git refuses. */
export function checkoutCommit(scratchRoot, root, sha) {
  if (typeof sha !== 'string' || !OID.test(sha)) throw new Error('not a commit id');
  mkdirSync(scratchRoot, { recursive: true, mode: 0o700 });
  const dir = mkdtempSync(join(scratchRoot, 'job-'));
  const repo = join(dir, 'repo');
  try {
    /* v6.8.8.4 session 5: through git's pack transfer (--no-local), not a file-by-file copy of the folder's object
       directory. The copy fails with exit 128 ("failed to copy file … No such file or directory") when anything repacks
       the folder meanwhile: GitHub Desktop or git's own background maintenance on Ty's Mac, an automatic gc on the CI VM
       (runs 46714995987 and 46718518300: the F1 fixture's stage refused in about 100 ms, "git clone; exit 128"). Reproduced
       in the container: a copying clone beside a repack failed 1 of 8; --no-local failed 0 of 12. A commit no branch
       reaches (a reset branch) is fetched by its id. */
    git(dir, ['clone', '--no-local', '--no-checkout', '--', realpathSync(root), repo]);
    try {
      git(repo, ['cat-file', '-e', sha + '^{commit}']);
    } catch {
      git(repo, ['fetch', '--no-tags', '-q', 'origin', sha]);
    }
    git(repo, ['checkout', '--detach', sha]);
  } catch (e) {
    rmSync(dir, { recursive: true, force: true });
    throw e;
  }
  return repo;
}
export const dropCheckout = repo => rmSync(dirname(repo), { recursive: true, force: true });

/** Where Ty's folder is: its HEAD commit and branch (null when detached or not a git folder). Never throws. */
export function headOf(root) {
  let sha = null,
    branch = null;
  try {
    const h = git(root, ['rev-parse', 'HEAD']);
    sha = OID.test(h) ? h : null;
  } catch {
    return { sha: null, branch: null };
  }
  try {
    branch = git(root, ['symbolic-ref', '--short', '-q', 'HEAD']) || null;
  } catch {
    branch = null;
  }
  return { sha, branch };
}

/* v6.8.8.12 session 2A (0.4). Cause: a repository job could be made only from whatever branch the folder had checked out, and
   the page never said which until the consent sheet. The branches are read here, in the one place LocAI runs git on Ty's
   folder: read only, no fetch, no checkout. A job staged from another branch copies that branch's commit out (checkoutCommit),
   so the folder Ty works in is never switched. */
/** A branch a draft pull request may target: a plain name, never one of LocAI's own job branches (the publisher's rule). */
export const usableBranch = name => typeof name === 'string' && /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/.test(name) && !name.includes('..') && !name.startsWith('locai/') && !name.endsWith('/') && !name.endsWith('.lock');
const refSha = (root, ref) => {
  try {
    const h = git(root, ['rev-parse', '--verify', '-q', ref + '^{commit}']);
    return OID.test(h) ? h : null;
  } catch {
    return null;
  }
};
/** The commit a job made from `branch` builds on: the checked-out branch at its own commit (what Ty sees); any other branch at
 *  the newer of this Mac's copy and what this Mac last read from GitHub (a branch he does not work on is often behind). Null
 *  when this Mac has neither. */
export function branchCommit(root, branch) {
  if (!usableBranch(branch)) return null;
  const mine = refSha(root, 'refs/heads/' + branch),
    github = refSha(root, 'refs/remotes/origin/' + branch);
  if (!mine || !github || mine === github || headOf(root).branch === branch) return mine ?? github;
  try {
    git(root, ['merge-base', '--is-ancestor', mine, github]);
    return github;
  } catch {
    return mine;
  }
}
export const BRANCH_LIMIT = 200;
/** The branches of the folder at `root`, newest commit first, the checked-out one leading: name, the commit a job would build
 *  on, and where it is (`local`, `github` as this Mac last read it, or both). Names LocAI cannot target are left out. */
export function listBranches(root) {
  const head = headOf(root),
    found = new Map();
  let out = '';
  try {
    out = git(root, ['for-each-ref', '--sort=-committerdate', '--count=1000', '--format=%(refname)%09%(objectname)%09%(committerdate:unix)', 'refs/heads', 'refs/remotes/origin']);
  } catch {
    return { ok: false, current: null, detached: false, branches: [] };
  }
  for (const line of out ? out.split('\n') : []) {
    const [ref, sha, at] = line.split('\t'),
      local = ref.startsWith('refs/heads/'),
      name = ref.replace(/^refs\/(heads|remotes\/origin)\//, '');
    if (name === 'HEAD' || !usableBranch(name) || !OID.test(sha)) continue;
    const b = found.get(name) ?? { name, sha, local: false, github: false, at: Number(at) * 1000 || 0 };
    b[local ? 'local' : 'github'] = true;
    b.sha = b.sha === sha ? sha : null; // the two differ: read below which one a job would use
    b.at = Math.max(b.at, Number(at) * 1000 || 0);
    found.set(name, b);
  }
  const all = [...found.values()].sort((a, b) => Number(b.name === head.branch) - Number(a.name === head.branch) || b.at - a.at);
  const branches = all.slice(0, BRANCH_LIMIT).map(b => ({ ...b, sha: b.sha ?? branchCommit(root, b.name) }));
  return { ok: !!head.sha, current: head.branch, head: head.sha, detached: !!head.sha && !head.branch, branches, more: Math.max(0, all.length - branches.length) };
}

/** Counts only: what is in Ty's folder that is NOT part of its HEAD commit (and so never in the job's copy): files with
 *  uncommitted changes (staged or not), untracked files, and ignored files. Null when git cannot say. */
export function leftOut(root) {
  try {
    const out = git(root, ['status', '--porcelain=v1', '--untracked-files=all', '--ignored=matching']);
    let uncommitted = 0,
      untracked = 0,
      ignored = 0;
    for (const line of out ? out.split('\n') : []) {
      const x = line.slice(0, 2);
      if (x === '??') untracked++;
      else if (x === '!!') ignored++;
      else if (x.trim()) uncommitted++;
    }
    return { uncommitted, untracked, ignored };
  } catch {
    return null;
  }
}

/** Paths of the commit checked out at `repo` that git records as executable (mode 100755). */
export function executablePaths(repo) {
  const out = git(repo, ['ls-files', '-s']);
  const paths = new Set();
  for (const line of out ? out.split('\n') : []) {
    const m = /^100755 [a-f0-9]{40} \d+\t(.+)$/.exec(line);
    if (m) paths.add(m[1]);
  }
  return paths;
}
