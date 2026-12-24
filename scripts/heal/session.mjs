// ── scripts/heal/session.mjs (v6.6.3 §21) — ONE code workspace per job ───────
//
//   <base>/<jobId>/
//     base/                frozen copy of the source (diff baseline, never written)
//     repo/                the ONLY model-writable code tree
//     base-manifest.json   path → hash/size of base/
//     source.json          where it came from (root id/label or ZIP name + hash)
//     profile.json         owner-approved verification profile
//     index.json           Prepared Repository index of repo/
//     run/                 run logs (script output), tool log
//     artifacts/           candidate ZIPs
//
// Separate from the v6.4.3 per-job file workspace (`.locai/job-workspaces`).
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildManifest, manifestFingerprintEntries, diffWorkspace } from './manifest.mjs';
import { copyRoot, extractZip } from './intake.mjs';
import { discoverScripts, validateProfile } from './profile.mjs';
import { dependencyStatus, dependencyReadiness, prepareOffline, runProfile, runProfileScript } from './runner.mjs';
import { loadIndex, refreshIndex, saveIndex, searchIndex } from './repoIndex.mjs';
import { wsDelete, wsEdit, wsList, wsMove, wsRead, wsWrite } from './tools.mjs';
import { candidateName, exportCandidate, safeZipName } from './exportZip.mjs';
import { sha256 } from './common.mjs';
import { remoteLaneOf, dependencyPlan, latchRepositoryJob } from './remote-lane.mjs';
import { branchCommit, checkoutCommit, dropCheckout, headOf, leftOut } from '../github/gitCopy.mjs';
export { packView, savePackChoice } from './remote-lane.mjs';
import { planMap } from './codeMap.mjs';
/** v6.8.7.5 Gate 7 corrective 2 — the planning map of a job's staged copy (codeMap.mjs planMap). */
export const planMapFor = (ws, { candidates = [], text = null } = {}) => planMap(ws.repo, { candidates, text });
export { enrollRemoteLane, buildSourceTransfer, ingestRemoteCheckpoint, recoverRemoteLane, remoteLaneStatus, latestRemoteReceipt, remoteLaneOf, localExecutionActive, REMOTE_ENVIRONMENTS } from './remote-lane.mjs';
/* v6.8.4.3 D1 — a remote-verified job is refused here before the runner is reached (the runner refuses again). */
const REMOTE_REFUSAL = 'Local execution is refused for a remote-verified job. Its checks run only in the approved provider-hosted environment; see its remote verification receipts.';

const JOB_ID = /^[A-Za-z0-9._-]{1,120}$/;
const readJson = (f, d = null) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const writeJson = (f, v) => writeFileSync(f, JSON.stringify(v, null, 2));

export function codeWorkspace(baseDir, jobId) {
  if (!JOB_ID.test(String(jobId ?? ''))) return null;
  const dir = join(baseDir, jobId);
  return {
    dir, jobId,
    base: join(dir, 'base'), repo: join(dir, 'repo'),
    manifest: join(dir, 'base-manifest.json'), source: join(dir, 'source.json'),
    profile: join(dir, 'profile.json'), index: join(dir, 'index.json'),
    run: join(dir, 'run'), artifacts: join(dir, 'artifacts'),
  };
}

/**
 * Stage a frozen copy. Refuses to restage a workspace that already has
 * changes unless `replace` is explicit (a restage would discard work).
 */
/* v6.8.8.4 Gate C (C2, C4). `repository: true` (a repository job, hubBuild.ts stageBuildCopy): the copy is made from a
   detached checkout of the folder's HEAD commit (github/gitCopy.mjs, the same checkout the publisher compares it with),
   never from the working folder; source.json records that commit (`baseSHA`), the branch, and counts of what in the folder
   is not part of it (`leftOut`). The job is latched before anything else (remote-lane.mjs latchRepositoryJob): nothing
   model-written runs on this Mac from then on. A folder that is not a git checkout is refused for a repository job.
   v6.8.8.12 session 2A (0.4). `branch`: the branch Ty chose. The copy is that branch's commit, whatever the folder has checked
   out (the folder is never switched), and source.json says so (`chosen`), so the publisher targets that branch and no other.
   On a job with its own checks on this Mac (no `repository`) it is not latched: only where the bytes come from changes. */
/** Why reading the commit failed, in a few words: the step (`git` clone/checkout, or the `copy` out of the checkout), the
 *  error's code, git's exit status or signal, and the first line git printed with every path removed. Bounded. */
export function stageFault(e, step) {
  const msg = String(e?.message ?? '');
  const where = step === 'git' ? (/\bclone\b/.test(msg) ? 'git clone' : /\bcheckout\b/.test(msg) ? 'git checkout' : 'git') : step;
  /* git prints progress first ("Cloning into …"); the reason is its fatal:/error: line, else its last line. */
  const lines = String(e?.stderr ?? '').split('\n').map(l => l.trim()).filter(Boolean);
  const said = lines.find(l => /^(fatal|error):/i.test(l)) ?? lines.at(-1) ?? (step === 'copy' ? msg.split('\n')[0] : '');
  const clean = said.replace(/(['"]?)(\/|[A-Za-z]:\\)[^\s'"]*\1/g, '[path]').replace(/\s+/g, ' ').slice(0, 160);
  return [where, e?.code && typeof e.code === 'string' ? e.code : null, Number.isInteger(e?.status) ? `exit ${e.status}` : null, e?.signal ? String(e.signal) : null, clean || null].filter(Boolean).join('; ');
}
export function stage(ws, source, { replace = false, readable, repository = false, branch = null } = {}) {
  if (existsSync(ws.manifest) && !replace) {
    const d = diffWorkspace(readJson(ws.manifest), ws.base, ws.repo);
    if (d.totals.files) return { ok: false, error: `This job's workspace already has ${d.totals.files} changed file(s). Restaging would discard them.` };
  }
  rmSync(ws.dir, { recursive: true, force: true });
  mkdirSync(ws.dir, { recursive: true });
  let r;
  let identity;
  if (source.kind === 'root' && (repository || branch)) {
    const here = headOf(source.path), head = branch ? { sha: branchCommit(source.path, branch), branch } : here;
    if (branch && here.sha && !head.sha) { rmSync(ws.dir, { recursive: true, force: true }); return { ok: false, error: `This folder has no branch named ${String(branch).slice(0, 100)} that a job can be made from. Choose another branch.`, code: 'NO_SUCH_BRANCH' }; }
    if (!head.sha) { rmSync(ws.dir, { recursive: true, force: true }); return { ok: false, error: 'This folder is not a git checkout with a commit, so a repository job cannot be made from it.', code: 'NOT_A_COMMIT' }; }
    if (repository) latchRepositoryJob(ws);
    let checkout = null;
    try {
      checkout = checkoutCommit(join(dirname(ws.dir), '.commit-checkouts'), source.path, head.sha);
      r = copyRoot(checkout, ws.base, { readable });
    } catch (e) {
      /* v6.8.8.4 session 5: the refusal names its cause (the step, the error's code, git's exit status or signal and the
         first line it printed, with paths removed), so a refusal on Ty's Mac or the CI VM can be diagnosed. */
      r = { ok: false, error: `LocAI could not read the commit out of this folder (${stageFault(e, checkout ? 'copy' : 'git')}).`, code: 'STAGE_FAILED' };
    } finally { if (checkout) dropCheckout(checkout); }
    identity = { kind: 'root', rootId: source.rootId, label: source.label, copyOf: 'commit', baseSHA: head.sha, branch: head.branch, ...(branch ? { chosen: true } : {}), leftOut: leftOut(source.path) };
  } else if (source.kind === 'root') {
    r = copyRoot(source.path, ws.base, { readable });
    identity = { kind: 'root', rootId: source.rootId, label: source.label };
  } else if (source.kind === 'zip') {
    r = extractZip(source.buffer, ws.base);
    identity = { kind: 'zip', name: safeZipName(source.name || 'upload.zip'), sha256: sha256(source.buffer), bytes: source.buffer.length };
  } else {
    return { ok: false, error: 'Unknown source kind.' };
  }
  if (!r.ok) { rmSync(ws.dir, { recursive: true, force: true }); return r; }
  cpSync(ws.base, ws.repo, { recursive: true });
  const manifest = buildManifest(ws.base);
  writeJson(ws.manifest, manifest);
  /* v6.6.6.5 Gate K — canonical order, like every other LocAI fingerprint. */
  const baseFingerprint = sha256(JSON.stringify(manifestFingerprintEntries(manifest.files)));
  const packageVersion = String(readJson(join(ws.base, 'package.json'), {})?.version ?? '');
  writeJson(ws.source, { ...identity, stagedAt: Date.now(), baseFingerprint, files: manifest.count, ...(packageVersion ? { packageVersion } : {}) });
  mkdirSync(ws.run, { recursive: true });
  mkdirSync(ws.artifacts, { recursive: true });
  const { index, stats } = refreshIndex(ws.repo, { id: `ws:${ws.jobId}` });
  saveIndex(ws.index, index);
  /* v6.6.6 §4 — enough inspection truth for the owner to decide before Create
     Job: what came in, how big, and whether the source declares its own test.
     The preview is bounded and the verification command is READ from the
     source's package.json, never guessed — a source with no test script must
     not be offered `npm test`. This is a report over the manifest that already
     exists; it stages nothing extra and runs nothing. */
  const entries = Object.entries(manifest.files);
  const preview = entries
    .filter(([rel]) => !rel.includes('/'))
    .slice(0, 24)
    .map(([rel, v]) => ({ rel, bytes: v.size ?? 0 }));
  let verification;
  try {
    const pkgPath = join(ws.base, 'package.json');
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
      const scripts = pkg.scripts ?? {};
      for (const name of ['test', 'check', 'verify', 'ci']) {
        if (typeof scripts[name] === 'string' && scripts[name].trim()) {
          verification = name === 'test' ? 'npm test' : `npm run ${name}`;
          break;
        }
      }
    }
  } catch { /* an unreadable package.json is simply not a verification source */ }
  const bytes = entries.reduce((n, [, v]) => n + (v.size ?? 0), 0);
  return {
    ok: true, files: manifest.count, bytes, baseFingerprint,
    source: readJson(ws.source), index: stats,
    preview, ...(verification ? { verification } : {}),
  };
}

/**
 * v6.6.5 §16 — destroy a contained workspace, bytes and all.
 *
 * An Interact conversation owns its workspace (the workspace id IS the
 * conversation id), so deleting the conversation must delete the copy. Leaving
 * it behind would mean a "deleted" conversation still had a staged tree with
 * its edits in it on disk.
 */
export function discard(ws) {
  if (!ws) return { ok: false, error: 'No such workspace.' };
  const existed = existsSync(ws.dir);
  rmSync(ws.dir, { recursive: true, force: true });
  return { ok: true, existed, removed: !existsSync(ws.dir) };
}

export function preflightDependencies(ws,options) {if(remoteLaneOf(ws.dir))return {ok:true,state:'Remote lane',detail:'Dependencies are installed remotely; nothing runs locally.',remote:dependencyPlan(ws.repo)};return existsSync(ws.manifest)?{ok:true,...dependencyReadiness(ws.repo,options)}:{ok:false,state:'Blocked',detail:'Stage a fixed contained source before checking dependency readiness.',at:Date.now(),network:false};}

export function status(ws) {
  if (!existsSync(ws.manifest)) return { ok: true, staged: false, platform: process.platform };
  const pkg = readJson(join(ws.repo, 'package.json'));
  return {
    ok: true, staged: true, platform: process.platform,
    source: readJson(ws.source),
    profile: readJson(ws.profile),
    dependencies: dependencyStatus(ws.repo),
    scripts: discoverScripts(pkg),
    diff: diffWorkspace(readJson(ws.manifest), ws.base, ws.repo).totals,
    candidates: existsSync(ws.artifacts) ? readdirSync(ws.artifacts).filter(n => n.endsWith('.zip')) : [],
  };
}

export function approveProfile(ws, profile) {
  const pkg = readJson(join(ws.repo, 'package.json'));
  if (!pkg) return { ok: false, problems: ['The staged copy has no package.json.'] };
  const v = validateProfile(pkg, { ...profile, networkPolicy: profile?.networkPolicy });
  if (v.ok) writeJson(ws.profile, v.profile);
  return v;
}

const logTool = (ws, entry) => {
  mkdirSync(ws.run, { recursive: true });
  appendFileSync(join(ws.run, 'tools.jsonl'), `${JSON.stringify({ at: Date.now(), ...entry })}\n`);
};

/** Refresh ONLY changed files of the workspace index. */
export function reindex(ws) {
  const { index, stats } = refreshIndex(ws.repo, { previous: loadIndex(ws.index), id: `ws:${ws.jobId}` });
  saveIndex(ws.index, index);
  return stats;
}

/**
 * Model tool dispatcher. `canWrite` comes from the Hub role; mutations are
 * refused for read-only roles here as well (defence in depth).
 */
/* ── Read-before-write (index = navigation, workspace file = truth) ─────────
   A worker may only change an EXISTING file it has read through
   workspace_read in this task, and only while the file still has the
   fingerprint it read. Search hits and dossier excerpts never count as a
   read, so stale index evidence cannot drive an edit. New files need no read. */
const readsFile = (ws) => join(ws.run, 'reads.json');
function recordRead(ws, taskId, path, fingerprint) {
  const all = readJson(readsFile(ws), {});
  const key = String(taskId ?? '_');
  all[key] = { ...(all[key] ?? {}), [path]: fingerprint };
  mkdirSync(ws.run, { recursive: true });
  writeJson(readsFile(ws), all);
}
function currentFingerprint(ws, path) {
  const abs = join(ws.repo, ...String(path).split('/'));
  try { return existsSync(abs) ? sha256(readFileSync(abs)) : null; } catch { return null; }
}
function staleWriteRefusal(ws, taskId, path) {
  const clean = String(path ?? '').replace(/\\/g, '/').replace(/^\.?\/+/, '');
  const live = currentFingerprint(ws, clean);
  if (live === null) return null; // creating a new file
  const seen = readJson(readsFile(ws), {})[String(taskId ?? '_')]?.[clean];
  if (!seen) return `Read ${clean} with workspace_read before changing it (search results are not the file).`;
  if (seen !== live) return `${clean} changed since you read it. Read it again before changing it.`;
  return null;
}

export async function tool(ws, name, args = {}, { canWrite = false, taskId, signal } = {}) {
  if (!existsSync(ws.manifest)) return { ok: false, error: 'No repository is staged for this job.' };
  const mutating = ['workspace_write', 'workspace_edit', 'workspace_delete', 'workspace_move'].includes(name);
  if (mutating && !canWrite) return { ok: false, error: 'This role is read-only in the code workspace.' };
  if (mutating) {
    const target = name === 'workspace_move' ? args.from : args.path;
    const stale = staleWriteRefusal(ws, taskId, target);
    if (stale) {
      logTool(ws, { taskId, name, path: target, ok: false, error: stale });
      return { ok: false, stale: true, error: stale };
    }
  }
  let r;
  switch (name) {
    case 'workspace_list': r = wsList(ws.repo, String(args.dir ?? '')); break;
    case 'workspace_search': r = { ok: true, ...searchIndex(loadIndex(ws.index), String(args.query ?? ''), { limit: Math.min(20, Number(args.limit) || 8), root: ws.repo }) }; break;
    case 'workspace_read':
      r = wsRead(ws.repo, args.path, { from: args.from, to: args.to });
      if (r.ok) recordRead(ws, taskId, r.path, r.fingerprint);
      break;
    case 'workspace_write': r = wsWrite(ws.repo, args.path, args.content, { expectFingerprint: args.expect_fingerprint }); break;
    case 'workspace_edit': r = wsEdit(ws.repo, args.path, args.old_text, args.new_text, { replaceAll: !!args.replace_all }); break;
    case 'workspace_delete': r = wsDelete(ws.repo, args.path); break;
    case 'workspace_move': r = wsMove(ws.repo, args.from, args.to); break;
    case 'workspace_diff': r = { ok: true, ...diffWorkspace(readJson(ws.manifest), ws.base, ws.repo) }; break;
    case 'workspace_run_check': r = await runCheck(ws, String(args.script ?? ''), { signal }); break;
    default: return { ok: false, error: `Unknown workspace tool ${name}.` };
  }
  if (mutating && r.ok) {
    r.index = reindex(ws);
    // The writer has seen what it wrote; its next edit needs no extra read.
    if (r.path && r.fingerprint) recordRead(ws, taskId, r.path, r.fingerprint);
    if (name === 'workspace_move' && r.to) recordRead(ws, taskId, r.to, currentFingerprint(ws, r.to));
  }
  logTool(ws, { taskId, name, path: args.path ?? args.from ?? args.script ?? args.query, ok: !!r.ok, error: r.ok ? undefined : r.error });
  return r;
}

export async function runCheck(ws, script, { signal } = {}) {
  if (remoteLaneOf(ws.dir)) return { ok: false, refused: true, remoteLane: true, output: REMOTE_REFUSAL };
  const profile = readJson(ws.profile);
  if (!profile) return { ok: false, refused: true, output: 'No verification profile has been approved for this job.' };
  const r = await runProfileScript(ws.repo, script, profile, { signal });
  mkdirSync(ws.run, { recursive: true });
  writeFileSync(join(ws.run, `${Date.now()}-${safeZipName(script)}.log`), r.output ?? '');
  return r;
}

/** Targeted failing gates first, then the FULL required profile. */
export async function verify(ws, { first = [], signal } = {}) {
  if (remoteLaneOf(ws.dir)) return { passed: false, blocked: true, refused: true, remoteLane: true, results: [], reason: REMOTE_REFUSAL };
  const profile = readJson(ws.profile);
  if (!profile) return { passed: false, blocked: true, results: [], reason: 'No verification profile has been approved for this job.' };
  const before = sha256(JSON.stringify(manifestFingerprintEntries(buildManifest(ws.repo).files)));
  const r = await runProfile(ws.repo, profile, { first, signal });
  const after = sha256(JSON.stringify(manifestFingerprintEntries(buildManifest(ws.repo).files)));
  const base = sha256(JSON.stringify(manifestFingerprintEntries(readJson(ws.manifest).files)));
  const receiptId = `verify-${Date.now()}.json`;
  r.publisherCandidateFingerprint = before === after ? after : null;
  r.publisherBaseFingerprint = base;
  r.publisherReceiptId = receiptId;
  writeJson(join(ws.run, receiptId), { ...r, results: r.results.map(x => ({ ...x, output: (x.output ?? '').slice(-20_000) })) });
  return r;
}

export const prepare = (ws, opts) => remoteLaneOf(ws.dir) ? Promise.resolve({ ok: false, refused: true, remoteLane: true, output: REMOTE_REFUSAL }) : prepareOffline(ws.repo, opts);

export function diff(ws) {
  if (!existsSync(ws.manifest)) return { ok: false, error: 'Nothing staged.' };
  return { ok: true, ...diffWorkspace(readJson(ws.manifest), ws.base, ws.repo) };
}

export function exportZip(ws, { version, repoName } = {}) {
  const src = readJson(ws.source) ?? {};
  const name = candidateName({ version, repoName: repoName || src.label || (src.name ?? '').replace(/\.zip$/i, '') || 'repo' });
  const top = name.replace(/\.zip$/i, '').replace(/_candidate$/, '');
  return exportCandidate(ws.repo, ws.artifacts, { name, topFolder: top });
}

export function candidatePath(ws, name) {
  const clean = safeZipName(name);
  const p = join(ws.artifacts, clean);
  return clean === name && existsSync(p) ? p : null;
}
