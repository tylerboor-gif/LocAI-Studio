import { remoteReceiptFor, remoteLaneOf, DEPENDENCY_PATH as REMOTE_DEPENDENCY_PATH } from '../heal/remote-lane.mjs';
// Launcher only: no arbitrary shell, URL, credential, ref or worker-supplied path.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, lstatSync, rmSync, realpathSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { randomUUID } from 'node:crypto';
import { buildManifest, manifestFingerprintEntries } from '../heal/manifest.mjs';
import { sha256, isExcludedRel, SECRET_FILE, EXCLUDED_DIRS } from '../heal/common.mjs';
import { GitHubFault, REPOSITORY, issueNumber } from './service.mjs';
const fail = (code = 'invalid') => {
  throw new GitHubFault(code, code === 'conflict' ? 409 : 400);
};
const oid = v => (typeof v === 'string' && /^[a-f0-9]{40}$/.test(v) ? v : fail());
const ident = v => (typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(v) ? v : fail());
const fingerprint = files => sha256(JSON.stringify(manifestFingerprintEntries(files)));
/* v6.8.4.3 D3 — remote-verified lane. Production publishing exists ONLY for jobs the launcher enrolled in the remote lane. */
const REMOTE_LANE = 'remote-verified',
  REMOTE_ENVIRONMENTS = ['openai-shell', 'anthropic-managed'];
const BRANCH = /^locai\/issue-\d+-job-[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
/** Files that run on the owner's Mac at install/build time. A remote-lane job may change them only under an explicit, natively approved dependencyChanges grant. */
const DEPENDENCY_PATH =
  /^(package\.json|package-lock\.json|npm-shrinkwrap\.json|\.npmrc|\.nvmrc|vite\.config\.[cm]?[jt]s|eslint\.config\.[cm]?js|tsconfig[^/]*\.json|scripts\/.*|server\/.*)$/;
const noClose = s => !/\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+(?:https?:\/\/\S+\/issues\/)?#?\d+/i.test(s);
function git(cwd, args, input) {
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
  laneOf = () => null
} = {}) {
  let busy = false;
  const previews = new Map();
  // Production consent is NATIVE owner presence; a body flag is forgeable by any local process.
  async function native(review) {
    if (fixtureExecution) return;
    if (typeof ownerPresence !== 'function') fail('forbidden');
    try {
      await ownerPresence(review);
    } catch {
      fail('forbidden');
    }
  }
  const quiet = () => {
    if (!fixtureExecution && localExecutionActive()) fail('conflict');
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
      a.branch !== `locai/issue-${a.issue}-job-${j}`
    )
      fail('forbidden');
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
    if (fingerprint(base.files) !== fingerprint(record.files)) fail('conflict');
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
  function scratch(ws, base) {
    mkdirSync(scratchRoot, { recursive: true, mode: 0o700 });
    const dir = mkdtempSync(join(scratchRoot, 'job-'));
    git(dir, ['clone', '--no-hardlinks', '--no-checkout', '--', realpathSync(ws.root), join(dir, 'repo')]);
    const repo = join(dir, 'repo');
    git(repo, ['checkout', '--detach', oid(base)]);
    return repo;
  }
  function changed(a, b) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].sort().filter(p => a[p]?.hash !== b[p]?.hash);
  }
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
    const paths = changed(s.base.files, s.candidate.files);
    let bytes = 0;
    if (paths.length > 1000) fail();
    for (const p of paths) {
      if (!safePath(p) || !auth.allowedPaths.some(x => (x.endsWith('/') ? p.startsWith(x) : p === x))) fail('forbidden');
      bytes += s.candidate.files[p]?.size ?? 0;
      if (bytes > 20 * 1024 * 1024) fail();
    }
    return paths;
  }
  function verification(ws, s, wip, auth, gate) {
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
        fail('conflict');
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
        if (!wip && !r.passed) fail('conflict');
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
    if (!wip) fail('conflict');
    return { passed: false, status: 'NOT RUN / WIP', results: [] };
  }
  async function authorization(input) {
    if (input.ownerApproved !== true || input.repository !== REPOSITORY || input.mode !== 'checkpoints') fail('forbidden');
    quiet();
    const jobId = ident(input.jobId),
      ws = workspace(jobId);
    if (journal.get(key(jobId))) fail('conflict');
    const remote = laneOf(jobId) === REMOTE_LANE;
    if (remote && (input.egress !== 'remote-provider-source' || !REMOTE_ENVIRONMENTS.includes(input.environmentId))) fail('forbidden');
    const baseSHA = input.baseSHA === 'staged-head' ? oid(git(ws.root, ['rev-parse', 'HEAD'])) : oid(input.baseSHA),
      issue = issueNumber(input.issue),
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
    await service.detail(issue, { fresh: true });
    const source = JSON.parse(readFileSync(ws.source, 'utf8'));
    if (!source.rootId) fail();
    const origin = git(ws.root, ['remote', 'get-url', 'origin']);
    if (
      ![
        ...['https://github.com/' + REPOSITORY + '.git', 'https://github.com/' + REPOSITORY, 'git@github.com:' + REPOSITORY + '.git']
      ].includes(origin)
    )
      fail('forbidden');
    const s = snapshot(ws),
      repo = scratch(ws, baseSHA);
    try {
      if (fingerprint(buildManifest(repo).files) !== s.baseHash) fail('conflict');
    } finally {
      rmSync(dirname(repo), { recursive: true, force: true });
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
    const auth = {
      scripts,
      repository: REPOSITORY,
      jobId,
      issue,
      baseSHA,
      baseFingerprint: s.baseHash,
      branch: `locai/issue-${issue}-job-${jobId}`,
      allowedPaths: boundPaths(input.allowedPaths),
      contract,
      contractSHA256: sha256(contract),
      spendLimitUSD: input.spendLimitUSD,
      egress: input.egress,
      expiresAt: input.expiresAt,
      mode: 'checkpoints',
      authorizedAt: now(),
      ...(remote ? { lane: REMOTE_LANE, environmentId: input.environmentId, dependencyChanges: input.dependencyChanges === true } : {})
    };
    if (!BRANCH.test(auth.branch)) fail('forbidden');
    if (await remoteTip(auth.branch)) fail('conflict');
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
      spendDisclaimer:
        'Declared metadata only: provider spend is governed by existing economic authority and approved Unknown exposure, not a hard billing cap enforced by this publisher.',
      effect: 'Automatic checkpoint commits to this one branch only. No merge, tag, force-push, delete or main-branch write.'
    });
    quiet();
    if (auth.expiresAt <= now() || (await remoteTip(auth.branch))) fail('conflict');
    save(jobId, { authorization: auth, revoked: false, head: baseSHA, publications: [] });
    return auth;
  }
  async function checkpoint(input) {
    quiet();
    const r = active(input.jobId),
      auth = r.authorization;
    if (!BRANCH.test(auth.branch)) fail('forbidden');
    if (!fixtureExecution && (auth.lane !== REMOTE_LANE || laneOf(auth.jobId) !== REMOTE_LANE))
      throw new GitHubFault('publisher_blocked', 503);
    const gate = ident(input.gate),
      wip = input.wip === true,
      ws = workspace(input.jobId),
      s = snapshot(ws);
    if (s.baseHash !== auth.baseFingerprint) fail('conflict');
    const old = r.publications.find(p => p.gate === gate);
    if (old) {
      if (old.candidateFingerprint !== s.candidateHash) fail('conflict');
      if (old.state === 'pushed') {
        if ((await remoteTip(auth.branch)) !== r.head) fail('conflict');
        return old;
      }
    }
    if (r.pending && (r.pending.gate !== gate || r.pending.candidateFingerprint !== s.candidateHash || r.pending.wip !== wip))
      fail('conflict');
    const paths = validateChanges(s, auth);
    if (auth.lane === REMOTE_LANE && !auth.dependencyChanges && paths.some(p => DEPENDENCY_PATH.test(p) || REMOTE_DEPENDENCY_PATH.test(p)))
      fail('forbidden');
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
      fail('conflict');
    }
    // Freeze bytes in scratch, re-hash after copy to detect a moving candidate.
    const repo = scratch(ws, auth.baseSHA);
    let pending;
    try {
      for (const p of paths) {
        const dst = join(repo, p);
        if (!s.candidate.files[p]) rmSync(dst, { force: true });
        else {
          mkdirSync(dirname(dst), { recursive: true });
          const data = readFileSync(join(ws.repo, p));
          if (sha256(data) !== s.candidate.files[p].hash) fail('conflict');
          if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,}/.test(data.toString()))
            fail('forbidden');
          writeFileSync(dst, data);
        }
      }
      if (fingerprint(buildManifest(repo).files) !== s.candidateHash) fail('conflict');
      git(repo, ['add', '--all']);
      git(repo, ['diff', '--cached', '--check']);
      const tree = oid(git(repo, ['write-tree']));
      const id = `${auth.jobId}:${gate}`,
        date = new Date(r.pending?.date ?? now()).toISOString().replace(/\.\d{3}Z$/, 'Z');
      const message = `${wip ? 'WIP / INCOMPLETE' : 'Engineering gate'} ${gate}\n\nAI-authored LocAI builder. Model/cost: Unknown.\nIssue #${auth.issue}; publication ${id}\nCandidate ${s.candidateHash}\nReceipt ${receipt.sha256 ?? 'NOT RUN'}\nSTOP FOR OWNER SMOKE; independently unqualified.`;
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
      if (r.pending && r.pending.sha !== sha) fail('conflict');
      r.pending = pending;
      save(input.jobId, r);
      // Git Data API is the only network writer. No token enters git or scratch.
      quiet();
      for (const p of apiPaths.filter(p => s.candidate.files[p])) {
        const bytes = readFileSync(join(repo, p));
        const blob = await service.request('POST', '/git/blobs', { body: { content: bytes.toString('base64'), encoding: 'base64' } });
        if (blob.sha !== git(repo, ['hash-object', '--', p])) fail('conflict');
      }
      const parent = await service.request('GET', '/git/commits/' + r.head, { fresh: true });
      const entries = apiPaths.map(p => ({
        path: p,
        mode: '100644',
        type: 'blob',
        sha: s.candidate.files[p] ? git(repo, ['hash-object', '--', p]) : null
      }));
      const remoteTree = await service.request('POST', '/git/trees', { body: { base_tree: parent.tree.sha, tree: entries } });
      if (remoteTree.sha !== tree) fail('conflict');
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
      if (commit.sha !== sha) fail('conflict');
      quiet();
      active(input.jobId);
      if ((await remoteTip(auth.branch)) !== expected) fail('conflict');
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
      rmSync(dirname(repo), { recursive: true, force: true });
    }
  }
  /* v6.8.7.5 Gate 7 corrective — READ ONLY. The branch the job's source folder is on, its HEAD, and that branch's tip on GitHub.
    A draft PR must target the branch the staged copy was made from, and only when GitHub's tip of it equals that HEAD;
    otherwise the PR would carry commits that are not this job's. Writes nothing; needs no grant and no lane. */
  async function baseBranch(input) {
    const ws = workspace(input.jobId);
    const head = oid(git(ws.root, ['rev-parse', 'HEAD']));
    let branch = '';
    try {
      branch = git(ws.root, ['symbolic-ref', '--short', '-q', 'HEAD']);
    } catch {
      branch = '';
    }
    if (!branch) return { branch: null, detached: true, head, remoteTip: null, relation: 'detached' };
    if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/.test(branch) || branch.includes('..') || branch.startsWith('locai/'))
      return { branch, detached: false, head, remoteTip: null, relation: 'unusable' };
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
    return { branch, detached: false, head, remoteTip: tip, relation };
  }
  async function previewPR(input) {
    const r = active(input.jobId),
      a = r.authorization;
    if (!r.publications.length || r.pending) fail('conflict');
    if (
      typeof input.target !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/.test(input.target) ||
      input.target.includes('..') ||
      input.target.startsWith('locai/')
    )
      fail();
    const targetSHA = await remoteTip(input.target);
    if (!targetSHA || (await remoteTip(a.branch)) !== r.head) fail('conflict');
    const ws = workspace(input.jobId),
      repo = scratch(ws, a.baseSHA);
    let mergeBase, conflicts;
    try {
      const s = snapshot(ws),
        last = r.publications.at(-1);
      if (s.candidateHash !== last.candidateFingerprint) fail('conflict');
      for (const path of validateChanges(s, a)) {
        const dst = join(repo, path);
        if (!s.candidate.files[path]) rmSync(dst, { force: true });
        else {
          mkdirSync(dirname(dst), { recursive: true });
          writeFileSync(dst, readFileSync(join(ws.repo, path)));
        }
      }
      git(repo, ['add', '--all']);
      if (git(repo, ['write-tree']) !== last.tree) fail('conflict');
      for (const publication of r.publications)
        if (git(repo, ['hash-object', '-w', '-t', 'commit', '--stdin'], publication.raw) !== publication.sha) fail('conflict');
      mergeBase = oid(git(repo, ['merge-base', targetSHA, r.head]));
      try {
        git(repo, ['merge-tree', '--write-tree', targetSHA, r.head]);
        conflicts = 'Exact candidate merge has no conflicts at the recorded target SHA; GitHub readback remains authoritative.';
      } catch {
        conflicts = 'Exact candidate merge has conflicts. Owner review required; no merge authorized.';
      }
    } finally {
      rmSync(dirname(repo), { recursive: true, force: true });
    }
    const title = String(input.title ?? '');
    if (!title.trim() || title.length > 200 || !noClose(title)) fail();
    const lane =
      a.lane === REMOTE_LANE
        ? `\nLane: remote-verified (${a.environmentId}). All build/verification ran provider-hosted; receipts are remote-environment evidence, not qualification.${a.dependencyChanges ? '\nDEPENDENCY/BUILD FILE CHANGES AUTHORIZED: review package/lock/scripts/config diffs before installing.' : ''}`
        : '';
    const body = `AI-authored LocAI proposal. Model/cost: Unknown.${lane}\n\nRelated issue #${a.issue}.\nHead ${r.head}; accepted source ${a.baseSHA}.\nTarget ${input.target} at ${targetSHA}.\nExact candidate merge base ${mergeBase}. ${conflicts}\n\nENGINEERING CANDIDATE / OWNER SMOKE PENDING / INDEPENDENT QUALIFICATION NOT RUN.\nNo baseline promotion, issue closure, tag or merge is authorized.\n\nPublications:\n${r.publications.map(p => `- ${p.gate}: ${p.sha}; ${p.wip ? 'WIP / INCOMPLETE' : 'focused engineering checks'}; receipt ${p.receipt.sha256 ?? 'Unknown'}`).join('\n')}`;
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
    if (!p || input.ownerApproved !== true || p.expiresAt <= now()) fail('forbidden');
    quiet();
    const r = active(p.jobId),
      a = r.authorization;
    if (!fixtureExecution && (a.lane !== REMOTE_LANE || laneOf(a.jobId) !== REMOTE_LANE)) throw new GitHubFault('publisher_blocked', 503);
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
    if (r.head !== p.head || (await remoteTip(a.branch)) !== p.head || (await remoteTip(p.target)) !== p.targetSHA) fail('conflict');
    const existing = (await service.pages('/pulls?state=open', { fresh: true })).filter(
      x => x.head?.ref === a.branch && x.head?.repo?.full_name === REPOSITORY
    );
    if (existing.length > 1) fail('conflict');
    let pr;
    if (existing.length) {
      if (existing[0].base?.ref !== p.target) fail('conflict');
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
    if (read.head?.sha !== p.head || read.base?.ref !== p.target) fail('conflict');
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
        /* Production: the LOCAL lane stays blocked (its runner is not an OS sandbox). Only remote-verified jobs may publish. */ const jobId =
          input.action === 'approve-pr' ? previews.get(input.previewId)?.jobId : input.jobId;
        if (!['status', 'revoke', 'base'].includes(input.action) && (typeof jobId !== 'string' || laneOf(jobId) !== REMOTE_LANE))
          throw new GitHubFault('publisher_blocked', 503);
      }
      if (busy) fail('conflict');
      busy = true;
      try {
        switch (input.action) {
          case 'authorize':
            return await authorization(input);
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
          case 'checkpoint':
            return await checkpoint(input);
          case 'preview-pr':
            return await previewPR(input);
          case 'approve-pr':
            return await approvePR(input);
          default:
            fail();
        }
      } finally {
        busy = false;
      }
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
