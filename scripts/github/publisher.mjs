import { remoteReceiptFor, remoteLaneOf, DEPENDENCY_PATH as REMOTE_DEPENDENCY_PATH } from '../heal/remote-lane.mjs';
// Launcher only: no arbitrary shell, URL, credential, ref or worker-supplied path.
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, lstatSync, rmSync, realpathSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { randomUUID } from 'node:crypto';
import { buildManifest, manifestFingerprintEntries } from '../heal/manifest.mjs';
import { sha256, isExcludedRel, SECRET_FILE, EXCLUDED_DIRS } from '../heal/common.mjs';
import { GitHubFault, REPOSITORY, issueNumber } from './service.mjs';
import { payloadHash, receiptShapeProblems } from '../probe/receipt.mjs';
import { branchCommit, git, checkoutCommit, dropCheckout, executablePaths, leftOut, usableBranch } from './gitCopy.mjs';
/** v6.8.8.4 Gate C (C1): `reason` names the refusal (service.mjs REFUSAL_REASONS); the page says what Ty can do about it. */
const fail = (code = 'invalid', reason = null) => {
  throw new GitHubFault(code, code === 'conflict' ? 409 : 400, null, null, reason);
};
const blocked = () => {
  throw new GitHubFault('publisher_blocked', 503, null, null, 'LANE_NOT_ALLOWED');
};
const oid = v => (typeof v === 'string' && /^[a-f0-9]{40}$/.test(v) ? v : fail());
const ident = v => (typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(v) ? v : fail());
const fingerprint = files => sha256(JSON.stringify(manifestFingerprintEntries(files)));
/* v6.8.4.3 D3 — remote-verified lane. Production publishing exists ONLY for jobs the launcher enrolled in the remote lane. */
const REMOTE_LANE = 'remote-verified',
  REMOTE_ENVIRONMENTS = ['openai-shell', 'anthropic-managed'];
/* v6.8.8.4 Gate C (C4): the CI lane. The candidate is pushed to the job's branch as a work-in-progress checkpoint, Ty's
   sandbox CI VM checks exactly that commit, and the draft pull request is offered only when that run is green. Production
   publishing exists only for jobs latched to one of these two lanes. */
const CI_LANE = 'ci-verified',
  PUBLISH_LANES = [REMOTE_LANE, CI_LANE];
/* v6.8.8.4 Gate C (C4): a job from a ticket keeps `locai/issue-N-job-<id>`; a job with no ticket uses `locai/job-<id>`. */
const BRANCH = /^locai\/(?:issue-\d+-)?job-[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const branchFor = (issue, jobId) => (issue ? `locai/issue-${issue}-job-${jobId}` : `locai/job-${jobId}`);
const CI_WORKFLOW = 'sandbox-ci.yml';
/** v6.8.8.5 Gate A (A7): the required checks of a CI run that did not run and pass (its receipt's rows). */
export const requiredMissing = run => (run?.required ?? []).filter(id => !requiredPassed(run.checks ?? [], id));
/** v6.8.8.5 session 2 (Gate B, B2): "ci-model-integration:<model>" passed when that check's row names the model and says
 *  its request-shape test passed (the row itself may have failed on another model). Any other id: its row passed. */
export function requiredPassed(checks, id) {
  const [base, model] = String(id).split(':');
  const row = checks.find(c => c.id === base);
  if (!model) return row?.result === 'passed';
  const d = row?.detail ?? {};
  const k = Object.keys(d).find(key => /^model\d+$/.test(key) && d[key] === model);
  return !!k && d[`${k}Result`] === 'passed';
}
/** v6.8.8.5 Gate A (A5): the actions that only read. They wait their turn (up to READ_WAIT_MS) instead of being refused. */
export const READ_ACTIONS = Object.freeze(['status', 'base', 'ci-run', 'pr-state']);
export const READ_WAIT_MS = 120_000;
/** Files that run on the owner's Mac at install/build time. A remote-lane job may change them only under an explicit, natively approved dependencyChanges grant. */
const DEPENDENCY_PATH =
  /^(package\.json|package-lock\.json|npm-shrinkwrap\.json|\.npmrc|\.nvmrc|vite\.config\.[cm]?[jt]s|eslint\.config\.[cm]?js|tsconfig[^/]*\.json|scripts\/.*|server\/.*)$/;
const noClose = s => !/\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+(?:https?:\/\/\S+\/issues\/)?#?\d+/i.test(s);
function safePath(p) {
  return (
    typeof p === 'string' &&
    p.length < 512 &&
    !p.includes('\\') &&
    !p.includes('\0') &&
    !p.startsWith('/') &&
    p.split('/').every(x => x && x !== '.' && x !== '..') &&
    !isExcludedRel(p) &&
    !p.startsWith('docs/qualification/') &&
    !p.startsWith('.github/')
  );
}
/** v6.8.8.4 Gate C (C3): the changed-path rules as a pure function (the publisher and probe stage build-0 both call it).
 *  `base` and `candidate` map path → {hash, size}. Returns the changed paths, or the reason the change is refused:
 *  TOO_MANY (over 1,000 paths), PATH_OUTSIDE_ALLOWED (an unsafe path, or one outside `allowedPaths`; entries ending in /
 *  are folders), TOO_LARGE (over 20 MB changed). Throws nothing. */
export function checkChangedPaths(base, candidate, allowedPaths) {
  const paths = [...new Set([...Object.keys(base), ...Object.keys(candidate)])].sort().filter(p => base[p]?.hash !== candidate[p]?.hash);
  if (paths.length > 1000) return { ok: false, reason: 'TOO_MANY', paths };
  let bytes = 0;
  for (const p of paths) {
    if (!safePath(p) || !allowedPaths.some(x => (x.endsWith('/') ? p.startsWith(x) : p === x))) return { ok: false, reason: 'PATH_OUTSIDE_ALLOWED', paths, refused: 1 };
    bytes += candidate[p]?.size ?? 0;
    if (bytes > 20 * 1024 * 1024) return { ok: false, reason: 'TOO_LARGE', paths };
  }
  return { ok: true, paths };
}
// Inspect before the existing manifest walker (which intentionally skips symlinks).
export function inspectPublisherTree(root) {
  let count = 0,
    bytes = 0;
  const visit = (dir, prefix = '') => {
    for (const name of readdirSync(dir)) {
      const p = prefix + name,
        abs = join(dir, name),
        st = lstatSync(abs);
      if (st.isSymbolicLink() || SECRET_FILE.test(p) || name === '.git') fail();
      if (st.isDirectory()) {
        if (!EXCLUDED_DIRS.has(name)) visit(abs, p + '/');
        continue;
      }
      if (!st.isFile()) fail();
      if (isExcludedRel(p)) continue;
      if (p.includes('\\') || p.includes('\0') || ++count > 25000 || (bytes += st.size) > 600 * 1024 * 1024 || st.size > 20 * 1024 * 1024)
        fail();
    }
  };
  visit(realpathSync(root));
  return buildManifest(root);
}
export function createPublisher({
  service,
  journal,
  resolveJob,
  scratchRoot,
  now = Date.now,
  fixtureExecution = false,
  ownerPresence = null,
  localExecutionActive = () => false,
  laneOf = () => null,
  readWaitMs = READ_WAIT_MS
} = {}) {
  /* v6.8.8.5 Gate A (A5): one action that changes something at a time, as before; read-only actions (READ_ACTIONS) are never
     refused because another action is in flight. Cause: on Ty's Mac (12-01) the sheet's `base` read was refused with
     PUBLISHER_BUSY on three opens over an hour, because one flag covered every action, reads included, and each GitHub
     read holds it for seconds (a Keychain read, then the request). A read now waits for a change in flight to end, up to
     `readWaitMs`, and reads run beside each other; a change waits for the reads in flight to end (same bound) and refuses
     only another change. New reads queue behind a waiting change, so a stream of reads cannot starve it. */
  let writing = false, writerWaiting = 0, reading = 0;
  const waiters = new Set();
  const wake = () => { for (const w of [...waiters]) w(); };
  const until = (ready, what) => new Promise((resolve, reject) => {
    if (ready()) return resolve();
    let timer = null;
    const check = () => { if (!ready()) return; clearTimeout(timer); waiters.delete(check); resolve(); };
    timer = setTimeout(() => { waiters.delete(check); reject(new GitHubFault('conflict', 409, null, `waited ${Math.round(readWaitMs / 1000)} s for ${what}`, 'PUBLISHER_BUSY')); }, readWaitMs);
    timer.unref?.();
    waiters.add(check);
  });
  async function exclusive(action, run) {
    if (READ_ACTIONS.includes(action)) {
      await until(() => !writing && !writerWaiting, 'a change in flight to finish');
      reading += 1;
      try { return await run(); } finally { reading -= 1; wake(); }
    }
    if (writing) fail('conflict', 'PUBLISHER_BUSY');
    writing = true;
    try {
      writerWaiting += 1;
      try { await until(() => reading === 0, 'the reads in flight to finish'); } finally { writerWaiting -= 1; }
      return await run();
    } finally { writing = false; wake(); }
  }
  const previews = new Map();
  // Production consent is NATIVE owner presence; a body flag is forgeable by any local process.
  async function native(review) {
    if (fixtureExecution) return;
    if (typeof ownerPresence !== 'function') fail('forbidden');
    try {
      await ownerPresence(review);
    } catch {
      fail('forbidden', 'OWNER_DECLINED');
    }
  }
  const quiet = () => {
    if (!fixtureExecution && localExecutionActive()) fail('conflict', 'LOCAL_RUN_ACTIVE');
  };
  const key = j => 'publisher:' + ident(j);
  const active = j => {
    const r = journal.get(key(j)),
      a = r?.authorization;
    if (
      !r ||
      r.revoked ||
      !a ||
      a.expiresAt <= now() ||
      a.repository !== REPOSITORY ||
      a.jobId !== j ||
      !BRANCH.test(a.branch) ||
      a.branch !== branchFor(a.issue, j)
    )
      fail('forbidden', 'NO_GRANT');
    return r;
  };
  const save = (j, r) => journal.set(key(j), r);
  function workspace(jobId) {
    const ws = resolveJob(ident(jobId));
    if (!ws?.repo || !ws?.root) fail();
    const parent = realpathSync(ws.dir);
    for (const p of [ws.repo, ws.base, ws.manifest, ws.source, ws.run])
      if (lstatSync(p).isSymbolicLink() || relative(parent, realpathSync(p)).startsWith('..')) fail();
    return ws;
  }
  function snapshot(ws) {
    const base = inspectPublisherTree(ws.base),
      candidate = inspectPublisherTree(ws.repo),
      record = JSON.parse(readFileSync(ws.manifest, 'utf8'));
    if (fingerprint(base.files) !== fingerprint(record.files)) fail('conflict', 'BASE_COPY_CHANGED');
    return { base, candidate, baseHash: fingerprint(base.files), candidateHash: fingerprint(candidate.files) };
  }
  async function remoteTip(branch) {
    try {
      const r = await service.request('GET', '/git/ref/heads/' + branch, { fresh: true });
      return oid(r.object?.sha);
    } catch (e) {
      if (e instanceof GitHubFault && e.code === 'private') return null;
      throw e;
    }
  }
  // v6.8.8.4 Gate C (C2): the same checkout staging makes its copy from (gitCopy.mjs), so the two agree by construction.
  const scratch = (ws, base) => checkoutCommit(scratchRoot, ws.root, oid(base));
  function boundPaths(paths) {
    if (!Array.isArray(paths) || !paths.length || paths.length > 100) fail();
    return paths.map(p => {
      if (typeof p !== 'string') fail();
      const prefix = p.endsWith('/');
      if (!safePath(prefix ? p.slice(0, -1) : p)) fail();
      return p;
    });
  }
  function validateChanges(s, auth) {
    const r = checkChangedPaths(s.base.files, s.candidate.files, auth.allowedPaths);
    if (!r.ok) r.reason === 'PATH_OUTSIDE_ALLOWED' ? fail('forbidden', 'PATH_OUTSIDE_ALLOWED') : fail();
    return r.paths;
  }
  function verification(ws, s, wip, auth, gate) {
    /* v6.8.8.4 Gate C (C4): the CI lane publishes only work-in-progress checkpoints; Ty's CI VM checks the pushed commit
       and the draft pull request waits for that run (previewPR). Nothing was checked on this Mac. */
    if (auth?.lane === CI_LANE) {
      if (!wip) fail('conflict', 'CHECKS_NOT_PASSED');
      return { passed: false, status: 'NOT RUN / CHECKED ON THE CI MAC', lane: CI_LANE, evidenceClass: 'ci-run', results: [] };
    }
    if (auth?.lane === REMOTE_LANE) {
      const remoteGate = gate.startsWith('remote-') ? gate.slice(7) : '';
      const r = remoteReceiptFor(ws, remoteGate);
      if (
        !r ||
        r.applied !== true ||
        r.publisherCandidateFingerprint !== s.candidateHash ||
        r.publisherBaseFingerprint !== s.baseHash ||
        r.provenance?.environmentId !== auth.environmentId ||
        r.remotePreHash !== r.remotePostHash ||
        r.remoteSubsetFingerprint !== r.remotePostHash ||
        (!wip && !r.passed) ||
        (wip && !r.wip)
      )
        fail('conflict', !r ? 'NO_RECEIPT' : 'RECEIPT_MISMATCH');
      return {
        file: r.file,
        sha256: r.receiptSha256,
        passed: r.passed,
        wip: r.wip,
        lane: REMOTE_LANE,
        evidenceClass: 'remote-model-environment',
        checkpointSha256: r.checkpointSha256,
        environmentId: auth.environmentId,
        results: r.results
      };
    }
    const remote = auth?.lane === REMOTE_LANE;
    const receipts = readdirSync(ws.run)
      .filter(f => (remote ? /^remote-verify-[A-Za-z0-9._-]+\.json$/.test(f) : /^verify-\d+\.json$/.test(f)))
      .sort()
      .reverse();
    for (const f of receipts) {
      const raw = readFileSync(join(ws.run, f), 'utf8'),
        r = JSON.parse(raw);
      if (remote && r.lane !== REMOTE_LANE) continue;
      if (r.publisherCandidateFingerprint === s.candidateHash && r.publisherBaseFingerprint === s.baseHash) {
        if (!wip && !r.passed) fail('conflict', 'CHECKS_NOT_PASSED');
        return {
          file: f,
          sha256: sha256(raw),
          passed: r.passed === true,
          ...(remote
            ? {
                lane: REMOTE_LANE,
                evidenceClass: 'remote-model-environment',
                checkpointSha256: r.checkpointSha256 ?? null,
                environmentId: r.provenance?.environmentId ?? null
              }
            : {}),
          results: r.results?.map(x => ({ script: x.script, ok: x.ok, exitCode: x.exitCode, ms: x.ms })) ?? []
        };
      }
    }
    if (!wip) fail('conflict', 'NO_RECEIPT');
    return { passed: false, status: 'NOT RUN / WIP', results: [] };
  }
  async function authorization(input) {
    if (input.ownerApproved !== true || input.repository !== REPOSITORY || input.mode !== 'checkpoints') fail('forbidden', 'OWNER_DECLINED');
    quiet();
    const jobId = ident(input.jobId),
      ws = workspace(jobId);
    if (journal.get(key(jobId))) fail('conflict', 'ALREADY_GRANTED');
    const lane = laneOf(jobId),
      remote = lane === REMOTE_LANE,
      ci = lane === CI_LANE;
    if (remote && (input.egress !== 'remote-provider-source' || !REMOTE_ENVIRONMENTS.includes(input.environmentId))) fail('forbidden');
    /* v6.8.8.4 Gate C (C2): the commit the copy was made from, as staging recorded it (source.json `baseSHA`), never the
       folder's HEAD at grant time. A caller's `baseSHA` that is not that commit means the copy is not what Ty saw. */
    const source = JSON.parse(readFileSync(ws.source, 'utf8'));
    const recorded = typeof source.baseSHA === 'string' ? oid(source.baseSHA) : null;
    if (recorded && input.baseSHA != null && input.baseSHA !== 'staged-head' && input.baseSHA !== recorded) fail('conflict', 'BASE_COPY_CHANGED');
    const baseSHA = recorded ?? (input.baseSHA === 'staged-head' ? oid(git(ws.root, ['rev-parse', 'HEAD'])) : oid(input.baseSHA)),
      issue = input.issue == null && ci ? null : issueNumber(input.issue),
      contract = String(input.contract ?? '');
    if (
      !contract.trim() ||
      contract.length > 120000 ||
      !Number.isFinite(input.spendLimitUSD) ||
      input.spendLimitUSD < 0 ||
      (!remote && input.egress !== 'github-source-only') ||
      !Number.isFinite(input.expiresAt) ||
      input.expiresAt <= now() ||
      input.expiresAt > now() + 86400000
    )
      fail();
    if (issue) await service.detail(issue, { fresh: true });
    if (!source.rootId) fail();
    const origin = git(ws.root, ['remote', 'get-url', 'origin']);
    if (
      ![
        ...['https://github.com/' + REPOSITORY + '.git', 'https://github.com/' + REPOSITORY, 'git@github.com:' + REPOSITORY + '.git']
      ].includes(origin)
    )
      fail('forbidden', 'ORIGIN_NOT_LOCAI');
    const s = snapshot(ws),
      repo = scratch(ws, baseSHA);
    try {
      if (fingerprint(buildManifest(repo).files) !== s.baseHash) fail('conflict', 'STAGED_COPY_NOT_COMMIT');
    } finally {
      dropCheckout(repo);
    }
    const scripts = remote ? input.scripts : [];
    if (
      remote &&
      (!Array.isArray(scripts) ||
        !scripts.length ||
        scripts.length > 12 ||
        new Set(scripts).size !== scripts.length ||
        scripts.some(x => typeof x !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9:_.-]{0,63}$/.test(x)))
    )
      fail();
    if (remote && !remoteLaneOf(ws.dir)?.environments?.includes(input.environmentId)) fail('forbidden');
    /* v6.8.8.5 Gate A (A7): the checks this kind of change requires on the CI Mac, bound to the grant (and shown in the
       dialog). A required check that did not run and pass is not green, here (ciGate) and in the page (ciVerdict). */
    const requiredChecks = input.requiredChecks ?? [];
    if (!Array.isArray(requiredChecks) || requiredChecks.length > 12 || new Set(requiredChecks).size !== requiredChecks.length || requiredChecks.some(x => typeof x !== 'string' || !/^[a-z][a-z0-9-]{1,47}(?::[a-z0-9][a-z0-9._-]{0,63})?$/.test(x))) fail();
    const auth = {
      scripts,
      repository: REPOSITORY,
      jobId,
      issue,
      baseSHA,
      baseFingerprint: s.baseHash,
      branch: branchFor(issue, jobId),
      allowedPaths: boundPaths(input.allowedPaths),
      contract,
      contractSHA256: sha256(contract),
      spendLimitUSD: input.spendLimitUSD,
      egress: input.egress,
      expiresAt: input.expiresAt,
      mode: 'checkpoints',
      authorizedAt: now(),
      ...(remote ? { lane: REMOTE_LANE, environmentId: input.environmentId, dependencyChanges: input.dependencyChanges === true } : {}),
      ...(ci ? { lane: CI_LANE, dependencyChanges: input.dependencyChanges === true, requiredChecks } : {})
    };
    if (!BRANCH.test(auth.branch)) fail('forbidden');
    if (await remoteTip(auth.branch)) fail('conflict', 'JOB_BRANCH_EXISTS');
    await native({
      kind: 'publishing-grant',
      repository: REPOSITORY,
      issue: auth.issue,
      jobId,
      branch: auth.branch,
      baseSHA: auth.baseSHA,
      lane: auth.lane ?? 'local',
      environmentId: auth.environmentId ?? null,
      allowedPaths: auth.allowedPaths,
      dependencyChanges: auth.dependencyChanges === true,
      spendLimitUSD: auth.spendLimitUSD,
      egress: auth.egress,
      expiresAt: new Date(auth.expiresAt).toISOString(),
      contractSHA256: auth.contractSHA256,
      contract: auth.contract,
      scripts: auth.scripts,
      ...(auth.requiredChecks?.length ? { requiredChecks: auth.requiredChecks } : {}),
      spendDisclaimer:
        'Declared metadata only: provider spend is governed by existing economic authority and approved Unknown exposure, not a hard billing cap enforced by this publisher.',
      effect: 'Automatic checkpoint commits to this one branch only. No merge, tag, force-push, delete or main-branch write.'
    });
    quiet();
    if (auth.expiresAt <= now()) fail('conflict', 'GRANT_EXPIRED');
    if (await remoteTip(auth.branch)) fail('conflict', 'JOB_BRANCH_EXISTS');
    save(jobId, { authorization: auth, revoked: false, head: baseSHA, publications: [] });
    return auth;
  }
  /* v6.8.8.5 session 3 (Gate 0.5): a grant renewed for the same job and branch. Before, a grant that ended left a job that
     had pushed with no way on: a push needs a live grant (NO_GRANT), and a new grant is refused while the job's branch
     exists (JOB_BRANCH_EXISTS), so the job was dead with its money spent. Renewal keeps every term of the grant Ty approved
     (job, branch, base commit, paths, checks, spend limit, contract) and moves only its end, asked again in the macOS
     dialog. The branch must be exactly as this publisher left it (its tip the last commit it pushed); a revoked grant, a
     moved branch or a push in progress is refused. */
  async function renewal(input) {
    if (input.ownerApproved !== true) fail('forbidden', 'OWNER_DECLINED');
    quiet();
    const jobId = ident(input.jobId),
      r = journal.get(key(jobId)),
      a = r?.authorization;
    if (!r || !a) fail('forbidden', 'NO_GRANT');
    if (r.revoked) fail('forbidden', 'GRANT_REVOKED');
    if (r.pending) fail('conflict', 'CANDIDATE_MOVING');
    if (a.repository !== REPOSITORY || a.jobId !== jobId || !BRANCH.test(a.branch) || a.branch !== branchFor(a.issue, jobId)) fail('forbidden');
    if (!Number.isFinite(input.expiresAt) || input.expiresAt <= now() || input.expiresAt > now() + 86400000 || input.expiresAt <= a.expiresAt) fail();
    const expected = r.head === a.baseSHA ? null : r.head;
    if ((await remoteTip(a.branch)) !== expected) fail('conflict', 'BRANCH_MOVED');
    await native({
      kind: 'publishing-grant-renewal',
      repository: REPOSITORY,
      jobId,
      branch: a.branch,
      issue: a.issue ?? null,
      baseSHA: a.baseSHA,
      lane: a.lane ?? 'local',
      lastPushed: expected,
      endedOrEnds: new Date(a.expiresAt).toISOString(),
      expiresAt: new Date(input.expiresAt).toISOString(),
      allowedPaths: a.allowedPaths,
      dependencyChanges: a.dependencyChanges === true,
      spendLimitUSD: a.spendLimitUSD,
      contractSHA256: a.contractSHA256,
      ...(a.requiredChecks?.length ? { requiredChecks: a.requiredChecks } : {}),
      effect: 'The same grant, for the same job and branch, until the new time. Every other term is unchanged. Automatic checkpoint commits to this one branch only. No merge, tag, force-push, delete or main-branch write.'
    });
    quiet();
    if (input.expiresAt <= now()) fail('conflict', 'GRANT_EXPIRED');
    const again = journal.get(key(jobId));
    if (!again || again.revoked || again.pending || again.head !== r.head || (await remoteTip(a.branch)) !== expected) fail('conflict', 'BRANCH_MOVED');
    again.authorization = { ...again.authorization, expiresAt: input.expiresAt, renewedAt: now(), renewals: (again.authorization.renewals ?? 0) + 1 };
    save(jobId, again);
    return again.authorization;
  }
  async function checkpoint(input) {
    quiet();
    const r = active(input.jobId),
      auth = r.authorization;
    if (!BRANCH.test(auth.branch)) fail('forbidden');
    if (!fixtureExecution && (!PUBLISH_LANES.includes(auth.lane) || laneOf(auth.jobId) !== auth.lane)) blocked();
    const gate = ident(input.gate),
      wip = input.wip === true,
      ws = workspace(input.jobId),
      s = snapshot(ws);
    if (s.baseHash !== auth.baseFingerprint) fail('conflict', 'BASE_COPY_CHANGED');
    const old = r.publications.find(p => p.gate === gate);
    if (old) {
      if (old.candidateFingerprint !== s.candidateHash) fail('conflict', 'GATE_REUSED');
      if (old.state === 'pushed') {
        if ((await remoteTip(auth.branch)) !== r.head) fail('conflict', 'BRANCH_MOVED');
        return old;
      }
    }
    /* v6.8.8.5 session 3 (Gate 0.3): a job that stopped during its CI wait and continues asks again under a new gate for
       the same candidate. The branch's tip already holds exactly that candidate, so it is not pushed twice: the publication
       at the tip is returned, and the page reads the CI run for that commit. */
    const atTip = !r.pending && r.head !== auth.baseSHA ? r.publications.findLast(p => p.state === 'pushed' && p.sha === r.head && p.wip === wip && p.candidateFingerprint === s.candidateHash) : undefined;
    if (atTip) {
      if ((await remoteTip(auth.branch)) !== r.head) fail('conflict', 'BRANCH_MOVED');
      return atTip;
    }
    if (r.pending && (r.pending.gate !== gate || r.pending.candidateFingerprint !== s.candidateHash || r.pending.wip !== wip))
      fail('conflict', r.pending.gate === gate && r.pending.wip === wip ? 'CANDIDATE_MOVING' : 'GATE_REUSED');
    const paths = validateChanges(s, auth);
    /* v6.8.8.5 Gate A (A4): an empty candidate is never pushed. The page reads the candidate back first and does not ask; this
       is the rule itself, for any caller. A candidate whose changes were already pushed is handled above (`old`). */
    if (!paths.length) fail('conflict', 'EMPTY_CANDIDATE');
    // v6.8.8.4 Gate C (C4): the dependency-path refusal holds on the CI lane too (those files run on the Mac at install time).
    if (PUBLISH_LANES.includes(auth.lane) && !auth.dependencyChanges && paths.some(p => DEPENDENCY_PATH.test(p) || REMOTE_DEPENDENCY_PATH.test(p)))
      fail('forbidden', 'DEPENDENCY_PATH_NEEDS_GRANT');
    const apiPaths = [...new Set([...paths, ...r.publications.flatMap(p => p.paths)])].sort(),
      receipt = verification(ws, s, wip, auth, gate);
    const tip = await remoteTip(auth.branch),
      expected = r.head === auth.baseSHA ? null : r.head;
    if (tip !== expected) {
      if (r.pending && tip === r.pending.sha) {
        const result = { ...r.pending, state: 'pushed' };
        r.head = tip;
        r.publications.push(result);
        delete r.pending;
        save(input.jobId, r);
        return result;
      }
      fail('conflict', 'BRANCH_MOVED');
    }
    // Freeze bytes in scratch, re-hash after copy to detect a moving candidate.
    const repo = scratch(ws, auth.baseSHA);
    let pending;
    try {
      /* v6.8.8.4 Gate C (C2). Every entry is written to GitHub as a plain file (mode 100644, below), so a change to a file the
         commit records as executable (scripts/remote/tailscale-probe.sh, scripts/tai-native/build.sh) would silently drop
         its executable bit. It is refused with its own code instead. */
      const executable = executablePaths(repo);
      if (paths.some(p => executable.has(p))) fail('forbidden', 'EXECUTABLE_FILE');
      for (const p of paths) {
        const dst = join(repo, p);
        if (!s.candidate.files[p]) rmSync(dst, { force: true });
        else {
          mkdirSync(dirname(dst), { recursive: true });
          const data = readFileSync(join(ws.repo, p));
          if (sha256(data) !== s.candidate.files[p].hash) fail('conflict', 'CANDIDATE_MOVING');
          if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,}/.test(data.toString()))
            fail('forbidden', 'SECRET_IN_CANDIDATE');
          writeFileSync(dst, data);
        }
      }
      if (fingerprint(buildManifest(repo).files) !== s.candidateHash) fail('conflict', 'CANDIDATE_MOVING');
      git(repo, ['add', '--all']);
      git(repo, ['diff', '--cached', '--check']);
      const tree = oid(git(repo, ['write-tree']));
      const id = `${auth.jobId}:${gate}`,
        date = new Date(r.pending?.date ?? now()).toISOString().replace(/\.\d{3}Z$/, 'Z');
      const message = `${wip ? 'WIP / INCOMPLETE' : 'Engineering gate'} ${gate}\n\nAI-authored LocAI builder. Model and spend: in the job's record and the draft pull request's summary.\n${auth.issue ? `Issue #${auth.issue}` : 'No ticket'}; publication ${id}\nCandidate ${s.candidateHash}\nReceipt ${receipt.sha256 ?? 'NOT RUN'}\nSTOP FOR OWNER SMOKE; independently unqualified.`;
      const identity = { name: 'LocAI AI builder', email: 'locai@localhost', date };
      const rawDate = `${Math.floor(Date.parse(date) / 1000)} +0000`;
      const raw = `tree ${tree}\nparent ${r.head}\nauthor ${identity.name} <${identity.email}> ${rawDate}\ncommitter ${identity.name} <${identity.email}> ${rawDate}\n\n${message}\n`;
      const sha = oid(git(repo, ['hash-object', '-t', 'commit', '--stdin'], raw));
      pending = {
        gate,
        id,
        sha,
        parentSHA: r.head,
        tree,
        date,
        candidateFingerprint: s.candidateHash,
        baseSHA: auth.baseSHA,
        paths,
        receipt,
        wip,
        state: 'prepared',
        branch: auth.branch,
        raw
      };
      if (r.pending && r.pending.sha !== sha) fail('conflict', 'CANDIDATE_MOVING');
      r.pending = pending;
      save(input.jobId, r);
      // Git Data API is the only network writer. No token enters git or scratch.
      quiet();
      for (const p of apiPaths.filter(p => s.candidate.files[p])) {
        const bytes = readFileSync(join(repo, p));
        const blob = await service.request('POST', '/git/blobs', { body: { content: bytes.toString('base64'), encoding: 'base64' } });
        if (blob.sha !== git(repo, ['hash-object', '--', p])) fail('conflict', 'GITHUB_OBJECT_MISMATCH');
      }
      const parent = await service.request('GET', '/git/commits/' + r.head, { fresh: true });
      const entries = apiPaths.map(p => ({
        path: p,
        mode: '100644',
        type: 'blob',
        sha: s.candidate.files[p] ? git(repo, ['hash-object', '--', p]) : null
      }));
      const remoteTree = await service.request('POST', '/git/trees', { body: { base_tree: parent.tree.sha, tree: entries } });
      if (remoteTree.sha !== tree) fail('conflict', 'GITHUB_OBJECT_MISMATCH');
      let commit;
      try {
        commit = await service.request('POST', '/git/commits', {
          body: { message: message + '\n', tree, parents: [r.head], author: identity, committer: identity }
        });
      } catch (e) {
        try {
          commit = await service.request('GET', '/git/commits/' + sha, { fresh: true });
        } catch {
          throw e;
        }
      }
      if (commit.sha !== sha) fail('conflict', 'GITHUB_OBJECT_MISMATCH');
      quiet();
      active(input.jobId);
      if ((await remoteTip(auth.branch)) !== expected) fail('conflict', 'BRANCH_MOVED');
      try {
        if (expected === null) await service.request('POST', '/git/refs', { body: { ref: 'refs/heads/' + auth.branch, sha } });
        else await service.request('PATCH', '/git/refs/heads/' + auth.branch, { body: { sha, force: false } });
      } catch (e) {
        if ((await remoteTip(auth.branch)) !== sha) throw e;
      }
      if ((await remoteTip(auth.branch)) !== sha) fail('uncertain');
      pending = { ...pending, state: 'pushed' };
      r.head = sha;
      r.publications.push(pending);
      delete r.pending;
      save(input.jobId, r);
      return pending;
    } finally {
      dropCheckout(repo);
    }
  }
  /* v6.8.8.4 Gate C (C4) — READ ONLY. Ty's sandbox CI run for exactly commit `sha` (the workflow's runs for that head
     commit, newest first), and, for a finished run, the steps its jobs did not run. A cancelled run is not a failure; a run
     not found yet is `none`. GETs only, through the two paths service.mjs allows for it. */
  async function ciRun(sha, required = []) {
    const run = await ciRunRead(sha);
    return required.length ? { ...run, required } : run;
  }
  async function ciRunRead(sha) {
    const runs = (await service.request('GET', `/actions/workflows/${CI_WORKFLOW}/runs?head_sha=${oid(sha)}`, { fresh: true }))?.workflow_runs ?? [];
    /* v6.8.8.5 session 2 (Gate 0): a push run only. A focus run (dispatched by hand) is never a job's CI evidence. */
    const run = runs.filter(x => x?.head_sha === sha && (x?.event ?? 'push') === 'push').sort((a, b) => Date.parse(b.created_at ?? 0) - Date.parse(a.created_at ?? 0))[0];
    if (!run) return { state: 'none', sha };
    const id = Number(run.id);
    if (run.status !== 'completed') return { state: 'running', sha, runId: id, url: `https://github.com/${REPOSITORY}/actions/runs/${id}` };
    const conclusion = String(run.conclusion ?? '');
    const state = conclusion === 'success' ? 'green' : conclusion === 'cancelled' || conclusion === 'skipped' ? 'cancelled' : 'red';
    let notRun = [],
      failed = [],
      failedJob = null,
      sandboxJob = null,
      logTail = null;
    try {
      const jobs = (await service.request('GET', `/actions/runs/${id}/jobs`, { fresh: true }))?.jobs ?? [];
      for (const j of jobs) {
        if (j?.conclusion === 'failure' && failedJob == null && Number.isSafeInteger(Number(j.id))) failedJob = Number(j.id);
        if (sandboxJob == null && Number.isSafeInteger(Number(j?.id)) && (j?.name === 'sandbox-ci' || jobs.length === 1)) sandboxJob = Number(j.id);
        for (const st of j.steps ?? []) {
          const name = String(st.name ?? '').slice(0, 80);
          if (st.conclusion === 'skipped') notRun.push(name);
          else if (st.conclusion === 'failure') failed.push(name);
        }
      }
    } catch {
      notRun = null;
    }
    // v6.8.8.4 A6: a red run brings back the bounded tail of its failing job's log as repair evidence (read only).
    if (state === 'red' && failedJob != null && typeof service.jobLogTail === 'function') {
      try {
        logTail = await service.jobLogTail(failedJob);
      } catch {
        logTail = null;
      }
    }
    // v6.8.8.4 session 5 (G2): what each check did, from the sandbox receipt that run printed to its log.
    const evidence = state === 'cancelled' ? { evidence: 'missing', evidenceCode: 'RUN_CANCELLED' } : await sandboxEvidence(sandboxJob, sha);
    return { state, sha, runId: id, conclusion, url: `https://github.com/${REPOSITORY}/actions/runs/${id}`, notRun, failed, ...evidence, ...(logTail?.length ? { logTail } : {}) };
  }
  /* v6.8.8.4 session 5 (G2): a draft on the CI lane needs a green run whose receipt was read and trusted, with no failed
     check. A green run with no readable receipt is refused as CI_EVIDENCE_MISSING (not green, not red). */
  function ciChecksLine(checks = []) {
    /* v6.8.8.5 Gate A (A7): as the page says it (hubCiLane.ts ciCoverageLine): a lane that ran its selection and escalated is
       not "not run", and its counts say how many files ran and how many were deferred. */
    const counts = c => Number.isFinite(c.files) ? `${c.files} ${c.deferred ? `of ${c.files + c.deferred} ` : ''}files ran${c.passed === c.files ? ' and passed' : `, ${c.passed ?? 0} passed`}, ${c.deferred ? `${c.deferred} deferred` : 'none deferred'}` : '';
    const escalated = c => c.result === 'not run' && c.code === 'ESCALATED' && c.files > 0;
    const by = result => checks.filter(c => c.result === result && !escalated(c));
    const part = (result, label) => (by(result).length ? [`${by(result).length} ${label}${result === 'passed' ? '' : `: ${by(result).map(c => `${c.id} (${c.code})`).join(', ')}`}`] : []);
    const ran = checks.filter(escalated);
    return [...part('passed', 'passed'), ...part('failed', 'failed'), ...(ran.length ? [`${ran.length} ran with an escalation: ${ran.map(c => `${c.id} (${counts(c)}; ESCALATED)`).join(', ')}`] : []), ...part('not run', 'not run'), ...part('not applicable', 'not applicable')].join(', ') || 'no checks reported';
  }
  function ciGate(run) {
    if (run.state === 'none') fail('conflict', 'CI_NOT_FOUND');
    if (run.state !== 'green' || (run.checks ?? []).some(c => c.result === 'failed')) fail('conflict', 'CI_NOT_GREEN');
    if (run.evidence !== 'receipt' || !run.checks?.length) fail('conflict', 'CI_EVIDENCE_MISSING');
    // v6.8.8.5 Gate A (A7): a check the grant requires that did not run and pass is not green.
    if (requiredMissing(run).length) fail('conflict', 'CI_REQUIRED_NOT_RUN');
  }
  /* v6.8.8.4 session 5 (G2) — READ ONLY. The workflow runs the whole probe stage in one GitHub step, so the run's steps
     cannot say which checks ran. The stage's receipt can: the job prints it to its log between two marker lines (read with
     the same log GET as the red run's tail; the artifact would need a zip read and two more paths). It is trusted only when
     it is well formed, its hash matches, its commit is this candidate, its stage is sandbox-ci and it is VALID. Each check's
     result comes back as passed, failed, not run or not applicable, with its code. Anything else is "evidence missing"
     with a code saying why: neither green nor red. */
  async function sandboxEvidence(jobId, sha) {
    const missing = evidenceCode => ({ evidence: 'missing', evidenceCode });
    if (jobId == null) return missing('NO_SANDBOX_JOB');
    if (typeof service.sandboxReceiptText !== 'function') return missing('NO_LOG_READER');
    let text;
    try {
      text = await service.sandboxReceiptText(jobId);
    } catch (e) {
      return missing(e?.code === 'forbidden' || e?.code === 'private' ? 'LOG_NOT_READABLE' : e?.code === 'auth' || e?.code === 'not_connected' ? 'NOT_CONNECTED' : 'LOG_NOT_READ');
    }
    if (typeof text !== 'string' || !text.trim()) return missing('NO_RECEIPT_IN_LOG');
    let receipt;
    try {
      receipt = JSON.parse(text);
    } catch {
      return missing('RECEIPT_NOT_JSON');
    }
    if (receiptShapeProblems(receipt).length) return missing('RECEIPT_MALFORMED');
    if (payloadHash(receipt) !== receipt.payloadSha256) return missing('RECEIPT_HASH_MISMATCH');
    if (receipt.commit !== sha) return missing('RECEIPT_OTHER_COMMIT');
    if (receipt.stage !== 'sandbox-ci') return missing('RECEIPT_OTHER_STAGE');
    if (receipt.validity !== 'VALID') return missing('RECEIPT_INVALID');
    const RESULT = { pass: 'passed', fail: 'failed', 'not-run': 'not run', 'not-applicable': 'not applicable' };
    /* v6.8.8.5 Gate A (A7): a check's own counts of what ran (the quick lane: files, passed, deferred), when its receipt row has them. */
    const counts = m => Object.fromEntries(['files', 'passed', 'deferred'].filter(k => Number.isFinite(m?.[k])).map(k => [k, m[k]]));
    /* v6.8.8.5 session 2 (Gate R, R1): a check that did not pass keeps its receipt detail (the scrubbed strings the probe kit
       allows: each typecheck error's file, line and message; a failing test's first assertion). Before, it was dropped here
       and a red run reached the job only as its log's last lines, which held nothing about the failure. */
    const said = r => (r.detail && typeof r.detail === 'object' ? { detail: Object.fromEntries(Object.entries(r.detail).filter(([, v]) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean').slice(0, 48).map(([k, v]) => [k, String(v).slice(0, 240)])) } : {});
    return { evidence: 'receipt', checks: receipt.results.map(r => ({ id: r.id, result: RESULT[r.status], code: r.code, ...counts(r.metrics), ...said(r) })) };
  }
  /* v6.8.7.5 Gate 7 corrective — READ ONLY. The branch the job's source folder is on, its HEAD, and that branch's tip on GitHub.
    A draft PR must target the branch the staged copy was made from, and only when GitHub's tip of it equals that HEAD;
    otherwise the PR would carry commits that are not this job's. Writes nothing; needs no grant and no lane. */
  async function baseBranch(input) {
    const ws = workspace(input.jobId);
    /* v6.8.8.4 Gate C (C2): the commit the copy was made from, as staging recorded it, and counts of what in the folder is
       not part of it (never names). The sheet and the Plan button say both before anything is spent or latched. */
    let recorded = null;
    try {
      const src = JSON.parse(readFileSync(ws.source, 'utf8'));
      recorded = { sha: typeof src.baseSHA === 'string' ? src.baseSHA : null, branch: typeof src.branch === 'string' ? src.branch : null, copyOf: src.copyOf ?? 'folder', ...(src.chosen === true && usableBranch(src.branch) ? { chosen: true } : {}) };
    } catch {
      recorded = null;
    }
    /* v6.8.8.12 session 2A (0.4): a job made from a branch Ty chose is about that branch, whatever his folder has checked out
       now; one with no choice is about the folder's own branch, as before. */
    const chosen = recorded?.chosen ? recorded.branch : null;
    const head = chosen ? (branchCommit(ws.root, chosen) ?? oid(recorded.sha)) : oid(git(ws.root, ['rev-parse', 'HEAD']));
    const facts = { recorded, leftOut: leftOut(ws.root) };
    let branch = chosen ?? '';
    if (!chosen) try {
      branch = git(ws.root, ['symbolic-ref', '--short', '-q', 'HEAD']);
    } catch {
      branch = '';
    }
    if (!branch) return { branch: null, detached: true, head, remoteTip: null, relation: 'detached', ...facts };
    if (!usableBranch(branch))
      return { branch, detached: false, head, remoteTip: null, relation: 'unusable', ...facts };
    const tip = await remoteTip(branch);
    let relation = tip === head ? 'same' : tip === null ? 'not-on-github' : 'differs';
    if (relation === 'differs') {
      try {
        git(ws.root, ['merge-base', '--is-ancestor', tip, head]);
        relation = 'local-ahead';
      } catch {
        relation = 'github-has-more';
      }
    }
    return { branch, detached: false, head, remoteTip: tip, relation, ...facts, ...(tip && recorded?.sha ? { recordedToTip: recordedToTip(ws.root, recorded.sha, tip) } : {}) };
  }
  /* v6.8.8.5 session 4 (Gate F1): how GitHub's tip of the target relates to the commit the job's copy was staged from, read
     in the folder's own git (no write, no fetch). 'descendant' with the count of commits the target moved since; 'same';
     'not-descendant' (the target was rewound or rewritten past it); 'unknown' when this folder does not have GitHub's tip
     yet (Ty has not pulled it). A draft into a target that only moved forward carries only the job's change. */
  function recordedToTip(root, from, tip) {
    if (from === tip) return { relation: 'same', commits: 0 };
    try {
      git(root, ['cat-file', '-e', tip + '^{commit}']);
    } catch {
      return { relation: 'unknown', commits: null };
    }
    try {
      git(root, ['merge-base', '--is-ancestor', from, tip]);
    } catch {
      return { relation: 'not-descendant', commits: null };
    }
    const n = Number(git(root, ['rev-list', '--count', `${from}..${tip}`]));
    return { relation: 'descendant', commits: Number.isFinite(n) ? n : null };
  }
  /* v6.8.8.5 session 4 (Gate T): on the CI lane every checkpoint is pushed BEFORE its CI run (the run reads the pushed commit),
     so its commit says "WIP / INCOMPLETE" and has no receipt of its own. The draft's list said that of the green head too
     (PR #122). It now says what is known: the head was checked by the green run; an earlier push was superseded. */
  function publicationLine(p, head, ciNow) {
    if (ciNow) return p.sha === head ? `pushed before its CI run, then checked: sandbox CI run ${ciNow.runId} green for this commit` : 'pushed before its CI run; superseded by a later push';
    return `${p.wip ? 'WIP / INCOMPLETE' : 'focused engineering checks'}; receipt ${p.receipt.sha256 ?? 'Unknown'}`;
  }
  async function previewPR(input) {
    const r = active(input.jobId),
      a = r.authorization;
    if (!r.publications.length || r.pending) fail('conflict', 'NOTHING_PUBLISHED');
    if (
      typeof input.target !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/.test(input.target) ||
      input.target.includes('..') ||
      input.target.startsWith('locai/')
    )
      fail();
    const targetSHA = await remoteTip(input.target);
    if (!targetSHA || (await remoteTip(a.branch)) !== r.head) fail('conflict', 'BRANCH_MOVED');
    // v6.8.8.4 Gate C (C4): on the CI lane the draft pull request is offered only when Ty's CI run is green for exactly this commit.
    const ciNow = a.lane === CI_LANE ? await ciRun(r.head, a.requiredChecks) : null;
    if (ciNow) ciGate(ciNow);
    const ws = workspace(input.jobId),
      repo = scratch(ws, a.baseSHA);
    let mergeBase, conflicts;
    try {
      const s = snapshot(ws),
        last = r.publications.at(-1);
      if (s.candidateHash !== last.candidateFingerprint) fail('conflict', 'CANDIDATE_CHANGED_SINCE_PUSH');
      for (const path of validateChanges(s, a)) {
        const dst = join(repo, path);
        if (!s.candidate.files[path]) rmSync(dst, { force: true });
        else {
          mkdirSync(dirname(dst), { recursive: true });
          writeFileSync(dst, readFileSync(join(ws.repo, path)));
        }
      }
      git(repo, ['add', '--all']);
      if (git(repo, ['write-tree']) !== last.tree) fail('conflict', 'CANDIDATE_CHANGED_SINCE_PUSH');
      for (const publication of r.publications)
        if (git(repo, ['hash-object', '-w', '-t', 'commit', '--stdin'], publication.raw) !== publication.sha) fail('conflict', 'GITHUB_OBJECT_MISMATCH');
      /* v6.8.8.5 session 4 (Gate F1): the target may have moved forward since the job was staged. Its tip is fetched into the
         scratch copy from the folder when the folder has it; when it does not (Ty has not pulled it), the merge is not
         computed here and says so (before, git's own error ended the preview). */
      let tipHere = true;
      try {
        git(repo, ['cat-file', '-e', targetSHA + '^{commit}']);
      } catch {
        try {
          git(repo, ['fetch', '--no-tags', '-q', 'origin', targetSHA]);
        } catch {
          tipHere = false;
        }
      }
      if (!tipHere) {
        mergeBase = null;
        conflicts = "Exact candidate merge not computed: this Mac's folder does not have the target's tip yet. GitHub says whether it merges once the pull request is open.";
      } else {
        mergeBase = oid(git(repo, ['merge-base', targetSHA, r.head]));
        try {
          git(repo, ['merge-tree', '--write-tree', targetSHA, r.head]);
          conflicts = 'Exact candidate merge has no conflicts at the recorded target SHA; GitHub readback remains authoritative.';
        } catch {
          conflicts = 'Exact candidate merge has conflicts. Owner review required; no merge authorized.';
        }
      }
      if (targetSHA !== a.baseSHA) {
        let moved = null;
        try {
          if (tipHere) moved = Number(git(repo, ['rev-list', '--count', `${a.baseSHA}..${targetSHA}`]));
        } catch {
          moved = null;
        }
        conflicts += ` The target moved since this job was staged from ${a.baseSHA}${Number.isFinite(moved) ? ` (${moved} commit${moved === 1 ? '' : 's'})` : ''}: CI checked ${r.head}, which is built on ${a.baseSHA}, not on the target's tip.`;
      }
    } finally {
      dropCheckout(repo);
    }
    const title = String(input.title ?? '');
    if (!title.trim() || title.length > 200 || !noClose(title)) fail();
    /* v6.8.8.4 session 5 (G5): the page's one summary of the candidate (head, writer, CI coverage, the checker's findings,
       the recorded spend) goes into the body, so the draft dialog shows it. It is declared by the page, so it is bounded,
       may not close an issue, and must name exactly the commit on the job branch. */
    const summary = input.summary == null ? null : String(input.summary);
    if (summary !== null && (!summary.trim() || summary.length > 6000 || !noClose(summary))) fail();
    if (summary !== null && !summary.includes(`Head ${r.head}.`)) fail('conflict', 'SUMMARY_NOT_THIS_HEAD');
    const lane =
      a.lane === REMOTE_LANE
        ? `\nLane: remote-verified (${a.environmentId}). All build/verification ran provider-hosted; receipts are remote-environment evidence, not qualification.${a.dependencyChanges ? '\nDEPENDENCY/BUILD FILE CHANGES AUTHORIZED: review package/lock/scripts/config diffs before installing.' : ''}`
        : a.lane === CI_LANE
          ? `\nLane: checked on the owner's CI Mac. Sandbox CI run ${ciNow.runId} was green for ${r.head}: ${ciChecksLine(ciNow.checks)}. Not qualification.${a.dependencyChanges ? '\nDEPENDENCY/BUILD FILE CHANGES AUTHORIZED: review package/lock/scripts/config diffs before installing.' : ''}`
          : '';
    const body = `AI-authored LocAI proposal.${summary ? `\n\n${summary}\n` : ' Model and spend: not summarised by the page.'}${lane}\n\n${a.issue ? `Related issue #${a.issue}.` : 'No ticket.'}\nHead ${r.head}; accepted source ${a.baseSHA}.\nTarget ${input.target} at ${targetSHA}.\nExact candidate merge base ${mergeBase ?? 'not known'}. ${conflicts}\n\nENGINEERING CANDIDATE / OWNER SMOKE PENDING / INDEPENDENT QUALIFICATION NOT RUN.\nNo baseline promotion, issue closure, tag or merge is authorized.\n\nPublications:\n${r.publications.map(p => `- ${p.gate}: ${p.sha}; ${publicationLine(p, r.head, ciNow)}`).join('\n')}`;
    if (!noClose(body)) fail();
    const p = {
      previewId: randomUUID(),
      jobId: a.jobId,
      head: r.head,
      target: input.target,
      targetSHA,
      mergeBase,
      conflicts,
      title,
      body,
      expiresAt: now() + 300000
    };
    previews.set(p.previewId, p);
    return p;
  }
  async function approvePR(input) {
    const p = previews.get(input.previewId);
    if (!p || input.ownerApproved !== true || p.expiresAt <= now()) fail('forbidden', 'OWNER_DECLINED');
    quiet();
    const r = active(p.jobId),
      a = r.authorization;
    if (!fixtureExecution && (!PUBLISH_LANES.includes(a.lane) || laneOf(a.jobId) !== a.lane)) blocked();
    await native({
      kind: 'draft-pull-request',
      repository: REPOSITORY,
      issue: a.issue,
      head: a.branch,
      headSHA: p.head,
      target: p.target,
      targetSHA: p.targetSHA,
      title: p.title,
      body: p.body,
      effect: 'Opens or updates a DRAFT pull request. No merge or issue closure.'
    });
    quiet();
    active(p.jobId);
    if (r.head !== p.head || (await remoteTip(a.branch)) !== p.head) fail('conflict', 'BRANCH_MOVED');
    /* v6.8.8.5 session 4 (Gate F1): the target moving while the dialog was open is its own refusal (it said "the job's branch
       moved"); pressing Open draft PR again prepares a new dialog at the new tip. */
    if ((await remoteTip(p.target)) !== p.targetSHA) fail('conflict', 'TARGET_MOVED');
    if (a.lane === CI_LANE) ciGate(await ciRun(p.head, a.requiredChecks));
    const existing = (await service.pages('/pulls?state=open', { fresh: true })).filter(
      x => x.head?.ref === a.branch && x.head?.repo?.full_name === REPOSITORY
    );
    if (existing.length > 1) fail('conflict', 'PR_READBACK_MISMATCH');
    let pr;
    if (existing.length) {
      if (existing[0].base?.ref !== p.target) fail('conflict', 'PR_READBACK_MISMATCH');
      pr = await service.request('PATCH', '/pulls/' + issueNumber(existing[0].number), { body: { title: p.title, body: p.body } });
    } else {
      try {
        pr = await service.request('POST', '/pulls', {
          body: { title: p.title, body: p.body, head: a.branch, base: p.target, draft: true }
        });
      } catch (e) {
        const found = (await service.pages('/pulls?state=open', { fresh: true })).filter(
          x => x.head?.ref === a.branch && x.head?.repo?.full_name === REPOSITORY && x.base?.ref === p.target
        );
        if (found.length !== 1) throw e;
        pr = found[0];
      }
    }
    const read = await service.request('GET', '/pulls/' + issueNumber(pr.number), { fresh: true });
    if (read.head?.sha !== p.head || read.base?.ref !== p.target) fail('conflict', 'PR_READBACK_MISMATCH');
    r.pr = {
      number: read.number,
      url: `https://github.com/${REPOSITORY}/pull/${read.number}`,
      head: p.head,
      target: p.target,
      mergeable: read.mergeable ?? null,
      mergeableState: read.mergeable_state ?? 'unknown',
      status: 'STOP FOR OWNER SMOKE'
    };
    save(p.jobId, r);
    return r.pr;
  }
  /* v6.8.8.5 session 4 (Gate F1): READ ONLY. GitHub's answer on whether the job's open draft merges into its target. GitHub
     computes it after the pull request opens, so the first read is often "not known yet" (null). */
  async function prState(input) {
    const r = journal.get(key(ident(input.jobId)));
    if (!r?.pr?.number) fail('conflict', 'NOTHING_PUBLISHED');
    const read = await service.request('GET', '/pulls/' + issueNumber(r.pr.number), { fresh: true });
    if (read.head?.sha !== r.pr.head || read.base?.ref !== r.pr.target) fail('conflict', 'PR_READBACK_MISMATCH');
    /* Read only: the journal is not written (the page records what it shows). */
    return { ...r.pr, mergeable: typeof read.mergeable === 'boolean' ? read.mergeable : null, mergeableState: typeof read.mergeable_state === 'string' ? read.mergeable_state.slice(0, 40) : 'unknown', state: read.merged ? 'merged' : read.state === 'closed' ? 'closed' : 'open' };
  }
  return {
    async handle(input) {
      if (
        !input ||
        typeof input !== 'object' ||
        input.zip ||
        input.path ||
        input.base64 ||
        input.remote ||
        input.branch ||
        Object.hasOwn(input, 'force') ||
        Object.hasOwn(input, 'ref') ||
        Object.hasOwn(input, 'tag')
      )
        fail();
      if (!fixtureExecution) {
        /* Production: the LOCAL lane stays blocked (its runner is not an OS sandbox). Only jobs latched to the CI lane or the
           remote-verified lane may publish (v6.8.8.4 C4). */
        const jobId = input.action === 'approve-pr' ? previews.get(input.previewId)?.jobId : input.jobId;
        if (!['status', 'revoke', 'base', 'ci-run', 'pr-state'].includes(input.action) && (typeof jobId !== 'string' || !PUBLISH_LANES.includes(laneOf(jobId))))
          blocked();
      }
      return await exclusive(input.action, async () => {
        switch (input.action) {
          case 'authorize':
            return await authorization(input);
          case 'renew':
            return await renewal(input);
          case 'status':
            return journal.get(key(input.jobId)) ?? null;
          case 'revoke': {
            const r = active(input.jobId);
            r.revoked = true;
            r.revokedAt = now();
            save(input.jobId, r);
            return { revoked: true };
          }
          case 'base':
            return await baseBranch(input);
          case 'pr-state':
            return await prState(input);
          case 'ci-run': {
            const r = active(input.jobId);
            return r.head === r.authorization.baseSHA ? { state: 'none', sha: null } : await ciRun(r.head, r.authorization.requiredChecks);
          }
          case 'checkpoint':
            return await checkpoint(input);
          case 'preview-pr':
            return await previewPR(input);
          case 'approve-pr':
            return await approvePR(input);
          default:
            fail();
        }
      });
    },
    transferAuthorization(jobId) {
      const r = active(jobId),
        a = r.authorization;
      if (
        a.lane !== REMOTE_LANE ||
        laneOf(jobId) !== REMOTE_LANE ||
        !BRANCH.test(a.branch) ||
        !remoteLaneOf(workspace(jobId).dir)?.environments?.includes(a.environmentId)
      )
        fail('forbidden');
      quiet();
      return structuredClone(a);
    },
    async afterRemoteCheckpoint(jobId, gate, wip = false) {
      if (!journal.get(key(jobId))) return null;
      return this.handle({ action: 'checkpoint', jobId, gate: 'remote-' + ident(gate), wip });
    },
    async afterVerification(jobId, receiptId) {
      if (!journal.get(key(jobId))) return null;
      return this.handle({ action: 'checkpoint', jobId, gate: 'verify-' + sha256(receiptId).slice(0, 20), wip: false });
    }
  };
}
