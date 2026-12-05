// ── scripts/probe/probes/build-1.mjs (v6.8.8.4 session 5) — the repository job's path below the page, real, with no model ──
//
// $0: no provider call. It goes on where build-0 stops, on Ty's Mac, from the terminal:
//   1. stage   — the job's copy, made from the folder's HEAD commit (heal/session.mjs stage, `repository: true`), as build-0;
//   2. grant   — the publisher's `authorize` on the CI lane with real owner presence: macOS dialog 1, Ty approves it;
//   3. change  — one fixed, harmless line in a new file under docs/rehearsal/, written through the
//                writer's own file tool (heal/session.mjs `workspace_write`); no code;
//   4. push    — the Hub's own CI-lane step (hubCiLane.ts ciVerifyCodeChange): the publisher's `checkpoint` as a
//                work-in-progress push to the job's own locai/job-… branch, then
//   5. CI      — the same function waits for Ty's sandbox CI run on exactly that commit and reads it with G2's per-check
//                results and G3's "no access" distinction; the terminal says how long it has waited;
//   6. draft   — the publisher's `preview-pr` and `approve-pr` to the build branch: macOS dialog 2, Ty approves it; then the
//                pull request is read back (draft, head, commit, target).
// Every step is the product's own module (the publisher, hubCiLane, the changed-path rules); nothing of their logic is
// copied here. It proves the two dialogs, the push, the VM, the token's Actions read, the CI read and the draft. It does
// NOT prove the sheet or the Hub's job engine: F1's fixture (tests/hub-execution/v6884-gate-f-path.ts) and Ty's typo job do.
// The grant does not let LocAI delete: at the end Ty closes the draft and deletes the branch on github.com.
// Counts, true/false and codes only: no path, branch name or SHA leaves this module.
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const BUILD_1_CODES = Object.freeze(['REACHED_THE_DRAFT', 'STAGE_FAILED', 'STAGED_COPY_NOT_THE_COMMIT', 'ORIGIN_NOT_LOCAI', 'DETACHED_HEAD', 'NOT_CONNECTED',
  'BRANCH_NOT_ON_GITHUB', 'LOCAL_AHEAD_OF_GITHUB', 'GITHUB_HAS_MORE', 'JOB_BRANCH_EXISTS', 'GRANT_DECLINED', 'GRANT_REFUSED', 'CHANGE_REFUSED', 'PUSH_FAILED',
  'ACTIONS_NOT_READABLE', 'CI_READ_FAILED', 'NO_CI_RUN', 'CI_STILL_RUNNING', 'CI_CANCELLED', 'CI_RED', 'CI_EVIDENCE_MISSING', 'DRAFT_DECLINED', 'DRAFT_REFUSED',
  'DRAFT_READBACK_MISMATCH', 'PROBE_ERROR']);
/* v6.8.8.5 close: a folder no build close moves (it was under v6.8.8.4's build folder, which moved to the archive). The file is
   only ever written on the probe's own job branch, never on the build branch. */
export const REHEARSAL_DIR = 'docs/rehearsal/';
/** How long the probe waits for the CI run (Ty's VM has taken 22 to 30 minutes a run in this build). */
export const BUILD_1_WAIT_MS = 50 * 60_000;
const ORIGINS = (repo) => ['https://github.com/' + repo + '.git', 'https://github.com/' + repo, 'git@github.com:' + repo + '.git'];

/** Pure: the CI step's code from what ciVerifyCodeChange returned (its `passed`, `fault`, `run` and the run's verdict). */
export function ciCode(ci, verdict) {
  if (!ci) return 'CI_READ_FAILED';
  if (ci.target === 'ci:push') return 'PUSH_FAILED';
  if (ci.fault === 'forbidden' || ci.fault === 'private') return 'ACTIONS_NOT_READABLE';
  if (ci.fault === 'auth' || ci.fault === 'not_connected') return 'NOT_CONNECTED';
  if (ci.fault) return 'CI_READ_FAILED';
  if (ci.passed && verdict === 'green') return null;
  return { red: 'CI_RED', 'evidence-missing': 'CI_EVIDENCE_MISSING', cancelled: 'CI_CANCELLED', running: 'CI_STILL_RUNNING', none: 'NO_CI_RUN' }[verdict] ?? 'CI_READ_FAILED';
}

/** Pure: the verdict from the parts, first failure first. */
export function build1Verdict(m) {
  /* An unexpected error stops the probe: it is named as such, with `stepReached` (1 stage … 6 draft) saying where. */
  if (m.probeError) return { status: 'fail', code: 'PROBE_ERROR' };
  if (!m.staged) return { status: 'fail', code: 'STAGE_FAILED' };
  if (m.copyMatchesCommit === false) return { status: 'fail', code: 'STAGED_COPY_NOT_THE_COMMIT' };
  if (!m.originIsLocai) return { status: 'fail', code: 'ORIGIN_NOT_LOCAI' };
  if (m.detached) return { status: 'fail', code: 'DETACHED_HEAD' };
  if (m.notConnected) return { status: 'not-run', code: 'NOT_CONNECTED' };
  if (m.branchOnGithub === false) return { status: 'fail', code: 'BRANCH_NOT_ON_GITHUB' };
  if (m.localAhead) return { status: 'fail', code: 'LOCAL_AHEAD_OF_GITHUB' };
  if (m.githubHasMore) return { status: 'fail', code: 'GITHUB_HAS_MORE' };
  if (m.jobBranchExists) return { status: 'fail', code: 'JOB_BRANCH_EXISTS' };
  if (m.grantDeclined) return { status: 'fail', code: 'GRANT_DECLINED' };
  if (!m.granted) return { status: 'fail', code: 'GRANT_REFUSED' };
  if (!m.changeWritten) return { status: 'fail', code: 'CHANGE_REFUSED' };
  if (m.ciCode) return { status: m.ciCode === 'NOT_CONNECTED' ? 'not-run' : 'fail', code: m.ciCode };
  if (m.draftDeclined) return { status: 'fail', code: 'DRAFT_DECLINED' };
  if (!m.draftOpened) return { status: 'fail', code: 'DRAFT_REFUSED' };
  if (!(m.readbackDraft && m.readbackHead && m.readbackCommit && m.readbackTarget)) return { status: 'fail', code: 'DRAFT_READBACK_MISMATCH' };
  return { status: 'pass', code: 'REACHED_THE_DRAFT' };
}

/** The Hub's CI-lane module (TypeScript), bundled for Node with its GitHub client, so the probe runs the Hub's own code. */
async function hubCiLane(root) {
  const esbuild = await import('esbuild');
  const dir = mkdtempSync(join(tmpdir(), 'locai-build-1-lane-')), out = join(dir, 'lane.mjs');
  const entry = join(dir, 'entry.ts');
  const { writeFileSync } = await import('node:fs');
  writeFileSync(entry, `export { ciVerifyCodeChange, ciVerdict, ciRunLine } from ${JSON.stringify(join(root, 'src/utils/hubCiLane.ts'))};\nexport { setGitHubTransportForTests } from ${JSON.stringify(join(root, 'src/utils/githubClient.ts'))};\n`);
  try {
    await esbuild.build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent', define: { 'import.meta.env': '{}' } });
    return await import(pathToFileURL(out).href);
  } finally { setTimeout(() => rmSync(dir, { recursive: true, force: true }), 1000).unref?.(); }
}

const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
const keep = m => Object.fromEntries(Object.entries(m).filter(([, v]) => typeof v === 'boolean' || Number.isFinite(v)));

export async function run(ctx) {
  const root = ctx.root, say = ctx.log ?? console.log;
  const { stage, codeWorkspace, tool } = await import('../../heal/session.mjs');
  const { git, headOf } = await import('../../github/gitCopy.mjs');
  const { createPublisher } = await import('../../github/publisher.mjs');
  const { REPOSITORY } = await import('../../github/service.mjs');
  const tmp = mkdtempSync(join(tmpdir(), 'locai-build-1-'));
  const m = {};
  const done = () => ({ ...build1Verdict(m), metrics: keep(m) });
  try {
    // 1. stage, as build-0 does
    m.stepReached = 1;
    const jobId = 'build1-' + Date.now().toString(36);
    const ws = { ...codeWorkspace(join(tmp, 'code-workspaces'), jobId), root };
    const r = stage(ws, { kind: 'root', path: root, rootId: 'self', label: 'LocAI (build-1)' }, { replace: true, repository: true });
    m.staged = r?.ok !== false;
    if (!m.staged) return done();
    const source = JSON.parse(readFileSync(ws.source, 'utf8'));
    m.stagedFiles = Number(source.files ?? 0);
    let origin = '';
    try { origin = git(root, ['remote', 'get-url', 'origin']); } catch { origin = ''; }
    m.originIsLocai = ORIGINS(REPOSITORY).includes(origin);
    const head = headOf(root);
    m.detached = !head.branch;
    if (!m.originIsLocai || m.detached) return done();
    // The real GitHub service and the real macOS dialog (Keychain helper, `approve-publish`).
    let service = ctx.githubService ?? null, presence = ctx.ownerPresence ?? null;
    if (!service || !presence) {
      const { createKeychainStore } = await import('../../github/credentials.mjs');
      const { createGitHubService } = await import('../../github/service.mjs');
      const store = createKeychainStore();
      service ??= createGitHubService({ credentialStore: store });
      presence ??= review => store.approvePublish(review);
    }
    try {
      const tip = (await service.request('GET', '/git/ref/heads/' + head.branch, { fresh: true }))?.object?.sha ?? null;
      m.branchOnGithub = !!tip;
      if (tip && tip !== head.sha) {
        let ahead = false;
        try { git(root, ['merge-base', '--is-ancestor', tip, head.sha]); ahead = true; } catch { ahead = false; }
        m.localAhead = ahead; m.githubHasMore = !ahead;
      }
    } catch (e) { if (e?.code === 'private') m.branchOnGithub = false; else m.notConnected = true; }
    if (m.notConnected || m.branchOnGithub === false || m.localAhead || m.githubHasMore) return done();

    const journal = new Map(), dialogs = [];
    const publisher = createPublisher({
      service, scratchRoot: join(tmp, 'publisher'), journal: { get: k => journal.get(k), set: (k, v) => journal.set(k, v) },
      resolveJob: id => (id === jobId ? ws : null), laneOf: id => (id === jobId ? 'ci-verified' : null),
      ownerPresence: async review => { dialogs.push(review?.kind); say(`build-1: macOS dialog ${dialogs.length} (${review?.kind === 'publishing-grant' ? 'the publishing grant' : 'the draft pull request'}) is open. Read it, then approve it.`); return presence(review); },
    });
    // 2. the grant, with real owner presence
    m.stepReached = 2;
    try {
      await publisher.handle({ action: 'authorize', jobId, repository: REPOSITORY, mode: 'checkpoints', ownerApproved: true, issue: null, allowedPaths: [REHEARSAL_DIR], spendLimitUSD: 0,
        egress: 'github-source-only', expiresAt: Date.now() + 3 * 3600_000, contract: 'build-1 rehearsal (v6.8.8.4): one fixed line in a new file under the rehearsal folder, pushed as a work-in-progress checkpoint, checked by sandbox CI, offered as a draft pull request. No model call; $0. Close the draft and delete the branch afterwards.' });
      m.granted = true;
    } catch (e) {
      m.jobBranchExists = e?.reason === 'JOB_BRANCH_EXISTS';
      m.grantDeclined = e?.reason === 'OWNER_DECLINED';
      if (e?.reason === 'STAGED_COPY_NOT_COMMIT') m.copyMatchesCommit = false;
      m.granted = false;
    }
    m.dialogsShown = dialogs.length;
    if (!m.granted) return done();
    // 3. the change, through the writer's own file tool
    m.stepReached = 3;
    const file = `${REHEARSAL_DIR}build-1-${jobId}.md`;
    const w = await tool(ws, 'workspace_write', { path: file, content: `build-1 rehearsal ${new Date().toISOString().slice(0, 10)}: a fixed, harmless line. Close this draft and delete its branch.\n` }, { canWrite: true });
    m.changeWritten = w?.ok !== false;
    if (!m.changeWritten) return done();
    // 4 and 5. the Hub's own push and CI wait, against this publisher
    m.stepReached = 4;
    const lane = await hubCiLane(root);
    const started = Date.now();
    let reads = 0;
    lane.setGitHubTransportForTests(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/session')) return json({ ok: true, value: { capability: 'build-1', expiresAt: Date.now() + 3600_000 } });
      const body = JSON.parse(String(init?.body ?? '{}'));
      try {
        const value = await publisher.handle(body);
        if (body.action === 'checkpoint') { m.pushed = !!value?.sha; say('build-1: pushed the change as a work-in-progress commit to the job branch. Waiting for sandbox CI on the VM.'); }
        if (body.action === 'ci-run') { reads += 1; const mins = Math.floor((Date.now() - started) / 60000), secs = Math.round(((Date.now() - started) % 60000) / 1000); say(`build-1: waited ${mins} min ${secs} s · sandbox CI: ${value?.state ?? 'unknown'}`); }
        return json({ ok: true, value });
      } catch (e) { return json({ ok: false, error: String(e?.message ?? e).slice(0, 200), code: e?.code ?? 'refused', ...(e?.reason ? { reason: e.reason } : {}) }, 400); }
    });
    const ci = await lane.ciVerifyCodeChange(jobId, 'build-1', undefined, { waitMs: ctx.waitMs ?? BUILD_1_WAIT_MS, pollMs: ctx.pollMs ?? 30_000 });
    m.ciWaitedMs = Date.now() - started; m.ciReads = reads;
    const verdict = ci?.run ? lane.ciVerdict(ci.run) : 'none';
    m.ciCode = ciCode(ci, verdict);
    if (ci?.run?.checks) { m.ciChecks = ci.run.checks.length; m.ciChecksPassed = ci.run.checks.filter(c => c.result === 'passed').length; m.ciChecksNotRun = ci.run.checks.filter(c => c.result === 'not run').length; m.ciChecksFailed = ci.run.checks.filter(c => c.result === 'failed').length; }
    m.ciEvidence = ci?.run?.evidence === 'receipt';
    if (m.ciCode) { say(`build-1: ${lane.ciRunLine(ci?.run ?? { state: 'none', sha: null })}`); return done(); }
    // 6. the draft pull request to the build branch, with real owner presence, then read back
    m.stepReached = 6;
    const pushedSha = ci.sha;
    let pr = null;
    try {
      const preview = await publisher.handle({ action: 'preview-pr', jobId, target: head.branch, title: 'build-1 rehearsal: close this draft and delete its branch',
        summary: `Rehearsal by build-1 (v6.8.8.4): no model call, no spend. One fixed line in a new file under the rehearsal folder. Close this draft and delete its branch on github.com: LocAI cannot delete.\nHead ${pushedSha}.` });
      pr = await publisher.handle({ action: 'approve-pr', previewId: preview.previewId, ownerApproved: true });
      m.draftOpened = Number(pr?.number) > 0;
    } catch (e) { m.draftDeclined = e?.reason === 'OWNER_DECLINED'; m.draftOpened = false; }
    m.dialogsShown = dialogs.length;
    if (!m.draftOpened) return done();
    m.prNumber = Number(pr.number);
    const back = await service.request('GET', '/pulls/' + m.prNumber, { fresh: true });
    m.readbackDraft = back?.draft === true;
    m.readbackHead = back?.head?.ref === `locai/job-${jobId}`;
    m.readbackCommit = back?.head?.sha === pushedSha;
    m.readbackTarget = back?.base?.ref === head.branch;
    say(`build-1: draft pull request #${m.prNumber} is open. On github.com: close it, then delete its locai/job-build1-… branch (the grant does not let LocAI delete).`);
    return done();
  } catch (e) {
    m.probeError = true;
    say(`build-1: stopped: ${String(e?.code ?? e?.name ?? 'error').slice(0, 40)}`);
    return done();
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
