// ── scripts/probe/probes/build-0.mjs (v6.8.8.4 Gate C, C3) — a free rehearsal of the Hub's repository job on Ty's folder ──
//
// $0: no model call, no macOS dialog, no GitHub write (the GitHub service it is given refuses anything but GET). It runs
// the repository job's own code on Ty's real folder, in temporary folders outside it, and stops where the publishing
// grant's dialog would open:
//   1. stage   — the job's copy, made from the folder's HEAD commit (heal/session.mjs stage, `repository: true`);
//   2. count   — the copy's files against `git ls-files` (every copied file is a tracked file);
//   3. commit  — the copy against a clean checkout of that commit (github/gitCopy.mjs): they must match;
//   4. old     — the folder copied the old way (its working files) against the same checkout: expected NOT to match. The
//                counts of extra and changed files name, for the first time, the cause of self-build attempt 3;
//   5. paths   — the changed-path rules on a canary edit (publisher.mjs checkChangedPaths): inside allowed, outside refused;
//   6. branch  — the folder's branch against GitHub (GETs);
//   7. grant   — the publisher's `authorize` on the CI lane, with an owner-presence stand-in that records "reached" and stops.
// Counts, true/false and codes only: no path, branch name or SHA leaves this module.
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

export const BUILD_0_CODES = Object.freeze(['REACHED_THE_GRANT_DIALOG', 'STAGE_FAILED', 'STAGED_COPY_NOT_THE_COMMIT', 'PATH_OUTSIDE_ALLOWED', 'ORIGIN_NOT_LOCAI',
  'DETACHED_HEAD', 'BRANCH_NOT_ON_GITHUB', 'LOCAL_AHEAD_OF_GITHUB', 'GITHUB_HAS_MORE', 'NOT_CONNECTED', 'JOB_BRANCH_EXISTS', 'GRANT_NOT_REACHED']);
const ORIGINS = (repo) => ['https://github.com/' + repo + '.git', 'https://github.com/' + repo, 'git@github.com:' + repo + '.git'];

/** Pure: extra, changed and missing paths of `copy` against `commit` (each maps path → {hash}). */
export function compareFiles(copy, commit) {
  let extra = 0, changed = 0, missing = 0;
  for (const p of Object.keys(copy)) { if (!commit[p]) extra++; else if (commit[p].hash !== copy[p].hash) changed++; }
  for (const p of Object.keys(commit)) if (!copy[p]) missing++;
  return { extra, changed, missing, matches: extra + changed + missing === 0 };
}

/** A GitHub service that can only read. Any write throws before it is sent. */
export function readOnly(service) {
  return { ...service, request: (method, path, opts) => (method === 'GET' ? service.request(method, path, opts) : Promise.reject(Object.assign(new Error('build-0 writes nothing'), { code: 'invalid' }))), pages: service.pages?.bind(service), detail: service.detail?.bind(service) };
}

/** Pure: the verdict from the parts, first failure first. */
export function build0Verdict(m) {
  if (!m.staged) return { status: 'fail', code: 'STAGE_FAILED' };
  if (!m.copyMatchesCommit) return { status: 'fail', code: 'STAGED_COPY_NOT_THE_COMMIT' };
  if (!m.canaryInsideAllowed || !m.canaryOutsideRefused) return { status: 'fail', code: 'PATH_OUTSIDE_ALLOWED' };
  if (!m.originIsLocai) return { status: 'fail', code: 'ORIGIN_NOT_LOCAI' };
  if (m.detached) return { status: 'fail', code: 'DETACHED_HEAD' };
  if (m.notConnected) return { status: 'not-run', code: 'NOT_CONNECTED' };
  if (m.branchOnGithub === false) return { status: 'fail', code: 'BRANCH_NOT_ON_GITHUB' };
  if (m.localAhead) return { status: 'fail', code: 'LOCAL_AHEAD_OF_GITHUB' };
  if (m.githubHasMore) return { status: 'fail', code: 'GITHUB_HAS_MORE' };
  if (m.jobBranchExists) return { status: 'fail', code: 'JOB_BRANCH_EXISTS' };
  if (!m.reachedGrantDialog) return { status: 'fail', code: 'GRANT_NOT_REACHED' };
  return { status: 'pass', code: 'REACHED_THE_GRANT_DIALOG' };
}

export async function run(ctx) {
  const root = ctx.root;
  const { stage, codeWorkspace } = await import('../../heal/session.mjs');
  const { copyRoot } = await import('../../heal/intake.mjs');
  const { buildManifest } = await import('../../heal/manifest.mjs');
  const { isExcludedRel } = await import('../../heal/common.mjs');
  const { git, checkoutCommit, dropCheckout, headOf, leftOut } = await import('../../github/gitCopy.mjs');
  const { checkChangedPaths, createPublisher } = await import('../../github/publisher.mjs');
  const { REPOSITORY } = await import('../../github/service.mjs');
  const tmp = mkdtempSync(join(tmpdir(), 'locai-build-0-'));
  const m = {};
  try {
    // The folder: what is not part of its commit (counts only). This stage declares the dirty folder (probe-list.json).
    const left = leftOut(root) ?? { uncommitted: -1, untracked: -1, ignored: -1 };
    m.uncommittedFiles = left.uncommitted; m.untrackedFiles = left.untracked; m.ignoredFiles = left.ignored;
    // 1. stage
    const jobId = 'build0-' + Date.now().toString(36);
    const ws = { ...codeWorkspace(join(tmp, 'code-workspaces'), jobId), root };
    const r = stage(ws, { kind: 'root', path: root, rootId: 'self', label: 'LocAI (build-0)' }, { replace: true, repository: true });
    m.staged = r?.ok !== false;
    if (!m.staged) return { ...build0Verdict(m), metrics: m };
    const source = JSON.parse(readFileSync(ws.source, 'utf8'));
    m.stagedFiles = Number(source.files ?? 0);
    m.copyRecordsCommit = typeof source.baseSHA === 'string' && source.baseSHA.length === 40;
    // 2. count against git ls-files
    const tracked = new Set(git(root, ['ls-files']).split('\n').filter(Boolean));
    const copied = buildManifest(ws.base).files;
    m.trackedFiles = tracked.size;
    m.copiedNotTracked = Object.keys(copied).filter(p => !tracked.has(p)).length;
    m.trackedNotCopied = [...tracked].filter(p => !copied[p] && !isExcludedRel(p)).length;
    // 3 and 4. the copy, and the old folder copy, against a clean checkout of the commit
    const checkout = checkoutCommit(join(tmp, 'checkouts'), root, source.baseSHA);
    try {
      const commitFiles = buildManifest(checkout).files;
      const now = compareFiles(copied, commitFiles);
      m.copyMatchesCommit = now.matches;
      const oldDir = join(tmp, 'old-folder-copy');
      copyRoot(root, oldDir);
      const old = compareFiles(buildManifest(oldDir).files, commitFiles);
      m.oldCopyMatchesCommit = old.matches; m.oldCopyExtraFiles = old.extra; m.oldCopyChangedFiles = old.changed; m.oldCopyMissingFiles = old.missing;
    } finally { dropCheckout(checkout); }
    // 5. the changed-path rules on a canary edit
    const canary = (path) => { const c = { ...copied }; c[path] = { hash: createHash('sha256').update('canary').digest('hex'), size: 6 }; return c; };
    m.canaryInsideAllowed = checkChangedPaths(copied, canary('src/build-0-canary.txt'), ['src/']).ok === true;
    const outside = checkChangedPaths(copied, canary('scripts/build-0-canary.txt'), ['src/']);
    m.canaryOutsideRefused = outside.ok === false && outside.reason === 'PATH_OUTSIDE_ALLOWED';
    // 6. the branch against GitHub (GETs only)
    let origin = '';
    try { origin = git(root, ['remote', 'get-url', 'origin']); } catch { origin = ''; }
    m.originIsLocai = ORIGINS(REPOSITORY).includes(origin);
    const head = headOf(root);
    m.detached = !head.branch;
    let service = ctx.githubService ?? null;
    if (!service) {
      const { createKeychainStore } = await import('../../github/credentials.mjs');
      const { createGitHubService } = await import('../../github/service.mjs');
      service = createGitHubService({ credentialStore: createKeychainStore() });
    }
    service = readOnly(service);
    if (head.branch && m.originIsLocai) {
      try {
        const tip = (await service.request('GET', '/git/ref/heads/' + head.branch, { fresh: true }))?.object?.sha ?? null;
        m.branchOnGithub = !!tip;
        if (tip && tip !== head.sha) {
          let ahead = false;
          try { git(root, ['merge-base', '--is-ancestor', tip, head.sha]); ahead = true; } catch { ahead = false; }
          m.localAhead = ahead; m.githubHasMore = !ahead;
        } else { m.localAhead = false; m.githubHasMore = false; }
      } catch (e) {
        if (e?.code === 'private') m.branchOnGithub = false;
        else if (e?.code === 'not_connected' || e?.code === 'auth') m.notConnected = true;
        else m.notConnected = true;
      }
    }
    // 7. the grant, up to its dialog (the CI lane; no issue; nothing is saved because the stand-in stops it)
    if (m.originIsLocai && !m.notConnected) {
      let reached = false;
      const journal = new Map();
      const publisher = createPublisher({
        service, scratchRoot: join(tmp, 'publisher'), journal: { get: k => journal.get(k), set: (k, v) => journal.set(k, v) },
        resolveJob: id => (id === jobId ? ws : null), laneOf: id => (id === jobId ? 'ci-verified' : null),
        ownerPresence: async () => { reached = true; throw new Error('build-0 stops at the grant dialog'); },
      });
      try {
        await publisher.handle({ action: 'authorize', jobId, repository: REPOSITORY, mode: 'checkpoints', ownerApproved: true, issue: null, allowedPaths: ['src/'], spendLimitUSD: 0,
          egress: 'github-source-only', expiresAt: Date.now() + 3600_000, contract: 'build-0 rehearsal: stops at the grant dialog.' });
      } catch (e) {
        m.jobBranchExists = e?.reason === 'JOB_BRANCH_EXISTS';
        if (e?.reason === 'STAGED_COPY_NOT_COMMIT') m.copyMatchesCommit = false;
      }
      m.reachedGrantDialog = reached;
      m.grantSaved = journal.size > 0;
    }
    return { ...build0Verdict(m), metrics: Object.fromEntries(Object.entries(m).filter(([, v]) => typeof v === 'boolean' || Number.isFinite(v))) };
  } catch {
    if (m.staged === undefined) m.staged = false;
    return { ...build0Verdict(m), metrics: Object.fromEntries(Object.entries(m).filter(([, v]) => typeof v === 'boolean' || Number.isFinite(v))) };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
