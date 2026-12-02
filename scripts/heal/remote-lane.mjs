import {inflateRawSync} from 'node:zlib';
// ── scripts/heal/remote-lane.mjs (v6.8.4.3 Gate D1/D2) — remote-verified code-job lane ──
//
// A remote-verified job never executes model-written code on the owner's Mac.
// The launcher packages a lean source snapshot (the SOURCE TRANSFER CONTRACT),
// a provider-hosted environment does all building and verification, and each
// completed gate returns ONE checkpoint archive that the launcher treats as
// untrusted DATA: validated, durably persisted, then applied to the contained
// copy. Nothing in this module spawns a process.
//
// Honest limit: the remote container is model-controlled. A remote receipt is
// evidence from that environment, bound to the exact bytes LocAI received; it
// is not independent qualification.

import AdmZip from 'adm-zip';
import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync, renameSync, realpathSync, lstatSync, readdirSync } from 'node:fs';
import { join, dirname, relative, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { buildManifest, manifestFingerprintEntries } from './manifest.mjs';
import { sha256, isExcludedRel, SECRET_FILE } from './common.mjs';
import { inspectZip } from './intake.mjs';
import { buildPack, insidePack, TOOL_ENTRIES } from './codeMap.mjs';

export const REMOTE_LANE_FILE = 'remote-lane.json';
export const REMOTE_LANE = 'remote-verified';
/** v6.8.8.4 Gate C (C4): the CI lane. Ty's sandbox CI VM checks the job's commit; nothing model-written runs on his Mac. */
export const CI_LANE = 'ci-verified';
/** The latched lanes. Both refuse every local run of the job's code; only these values are read as a lane. */
export const LATCHED_LANES = Object.freeze([REMOTE_LANE, CI_LANE]);
/** Environments whose registered capabilities cover the lane's contract (src/utils/remoteLaneAdmission.ts). v6.8.7.5 Gate 6b:
 *  Antigravity stays out because it lacks two capabilities, not because of retention: an allowlist network LocAI sets
 *  (its network is provider-managed) and binary file input (the transfer is one ZIP archive). */
export const REMOTE_ENVIRONMENTS = Object.freeze(['openai-shell', 'anthropic-managed']);

/**
 * SOURCE TRANSFER CONTRACT. These mirror the existing execution contracts
 * (executionFiles.ts / providerExecution.ts / executionVerification.ts):
 * one execution input file ≤ 32 MiB, all inputs ≤ 64 MiB, ZIP ≤ 2,000 entries,
 * ZIP expanded ≤ 64 MiB. They are NEVER raised here; a breach fails closed with
 * a measurement report.
 */
export const SOURCE_TRANSFER_LIMITS = Object.freeze({ maxEntries: 2000, maxEntryBytes: 32 * 1024 * 1024, maxTotalBytes: 64 * 1024 * 1024, maxCompressedBytes: 32 * 1024 * 1024 });
export const CHECKPOINT_LIMITS = SOURCE_TRANSFER_LIMITS;
/** Historical evidence and owner attachments never leave the Mac and can never be changed by a remote checkpoint.
 *  v6.8.7.3 (D10): the checkpoint zip also leaves out the archive-like material still in the tree (the first archive's
 *  ledgers, legacy artifacts, older builds' plans and reports), so a hosted gate never pays to upload history. */
export const TRANSFER_EXCLUDED_PREFIXES = Object.freeze(['docs/qualification/', 'docs/archive/', 'docs/owner-evidence/', 'docs/engineering/', 'artifacts/', 'attachments/', '.github/']);
/** v6.8.7.3 (Ty, question 10): of the build folders, only the current build's travels (the newest
 *  docs/build-contract/v<version>/), so a remote job can read the plan it works to. Every older build folder, and
 *  anything else under docs/build-contract/, stays on the Mac and can never be written by a checkpoint. */
export const BUILD_CONTRACT_PREFIX = 'docs/build-contract/';
const versionOf = name => /^v(\d+(?:\.\d+)*)$/.exec(name)?.[1].split('.').map(Number) ?? null;
const newerVersion = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] ?? 0) - (b[i] ?? 0); if (d) return d > 0; } return false; };
/** The current build's folder name (e.g. "v6.8.7.3"): the newest version folder, or null when there is none. */
export function currentBuildFolder(repo) {
  const root = join(repo, BUILD_CONTRACT_PREFIX);
  if (!existsSync(root)) return null;
  let best = null;
  for (const e of readdirSync(root, { withFileTypes: true })) { const v = e.isDirectory() ? versionOf(e.name) : null; if (v && (!best || newerVersion(v, best.v))) best = { name: e.name, v }; }
  return best?.name ?? null;
}
/** What a transfer carries, given the build folder kept for it (null: no build folder travels) and, from v6.8.7.5
 *  Gate 6b, the prefixes its PACK leaves out (scripts/heal/codeMap.mjs). A pack only ever narrows the transfer. */
export const transferredFor = (keep, packExcluded = []) => rel => !TRANSFER_EXCLUDED_PREFIXES.some(p => rel.startsWith(p))
  && (!rel.startsWith(BUILD_CONTRACT_PREFIX) || (keep != null && rel.startsWith(`${BUILD_CONTRACT_PREFIX}${keep}/`)))
  && !packExcluded.some(p => rel.startsWith(p));
/** The prefix list the remote verifier applies: the fixed exclusions plus every entry under docs/build-contract/ but the kept one. */
export function transferExcludedPrefixes(repo, keep) {
  const root = join(repo, BUILD_CONTRACT_PREFIX);
  const others = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter(e => e.name !== keep).map(e => `${BUILD_CONTRACT_PREFIX}${e.name}${e.isDirectory() ? '/' : ''}`).sort() : [];
  return Object.freeze([...TRANSFER_EXCLUDED_PREFIXES, ...(keep == null ? [BUILD_CONTRACT_PREFIX] : others)]);
}
/** High-confidence credentials: any hit blocks the transfer or the checkpoint. */
const STRICT_SECRET = /-----BEGIN [A-Z ]*PRIVATE KEY-----|github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,}/;
/** Provider-key SHAPES also appear in fixtures/docs; they are disclosed in the report, not silently ignored. */
const LOOSE_SECRET = /sk-[A-Za-z0-9_-]{20,}|xai-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}/;
export const DEPENDENCY_PATH=/^(package\.json|package-lock\.json|npm-shrinkwrap\.json|\.npmrc|\.nvmrc|vite\.config\.[cm]?[jt]s|eslint\.config\.[cm]?js|tsconfig[^/]*\.json|scripts\/.*|server\/.*)$/;
const GATE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SCRIPT = /^[A-Za-z0-9][A-Za-z0-9:_.-]{0,63}$/;
const TOOL_DIR = '.locai/remote-verify';
const TOOL_SOURCES = ['remote-verify/verify.mjs', 'manifest.mjs', 'common.mjs'];

const here = [dirname(fileURLToPath(import.meta.url)),resolve(process.cwd(),'scripts/heal')].find(p=>existsSync(join(p,'remote-verify/verify.mjs')))??dirname(fileURLToPath(import.meta.url));
const fail = (message, code = 'REMOTE_LANE_REFUSED') => { const e = new Error(message); e.code = code; throw e; };
const readJson = (p, fallback = null) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return fallback; } };
function writeJsonAtomic(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2));
  renameSync(tmp, path);
}
/** Fingerprint of exactly the transferred subset; the remote verify script computes the identical value. A transfer
 *  issued before v6.8.7.3 records no build folder, so none travels (null), as when it was issued. */
export const subsetFingerprint = (files, keep = null, packExcluded = []) => sha256(JSON.stringify(manifestFingerprintEntries(files, transferredFor(keep, packExcluded))));
const fullFingerprint = files => sha256(JSON.stringify(manifestFingerprintEntries(files)));

// ── Lane marker (one-way latch) ────────────────────────────────────────────
/** A corrupt marker still means "remote" for execution refusal (fail closed) but never authorizes publishing.
 *  v6.8.8.4 Gate C (C4): a lane value is accepted as it is (LATCHED_LANES), not called corrupt because it is not the remote one. */
export function remoteLaneOf(wsDir) {
  const marker=join(wsDir,REMOTE_LANE_FILE),latch=join(dirname(wsDir),'.remote-lanes',basename(wsDir)+'.json');
  const f=existsSync(latch)?latch:marker;if(!existsSync(f))return null;
  const v = readJson(f);
  return v && LATCHED_LANES.includes(v.lane) ? v : { lane: 'corrupt' };
}
export const isRemoteLaneWorkspace = ws => !!remoteLaneOf(ws.dir);

/** v6.8.8.4 Gate C (C4). Cause (#16, "enrolled, then refused"): a repository job was enrolled one-way in the remote lane
 *  just before the publishing grant (hubBuild.ts approveBuild), so a refused or cancelled grant left it latched to a lane Ty
 *  never confirmed. The latch only adds restriction, so it is now set when a repository job is staged: from then on nothing
 *  model-written runs on this Mac. It names the CI lane; choosing the provider sandbox on the sheet adds that restriction
 *  (enrollRemoteLane). A refused grant leaves the job exactly as it was. Idempotent; never removes a record. */
export function latchRepositoryJob(ws) {
  const existing = remoteLaneOf(ws.dir);
  if (existing) return existing;
  const record = { schema: 1, lane: CI_LANE, latchedAt: Date.now(), environments: [] };
  writeJsonAtomic(join(dirname(ws.dir), '.remote-lanes', basename(ws.dir) + '.json'), record);
  writeJsonAtomic(join(ws.dir, REMOTE_LANE_FILE), record);
  return record;
}
/** Enrolment only ever ADDS restriction, so it needs no owner dialog. There is deliberately no un-enrol. */
export function enrollRemoteLane(ws, { environmentId, issue = null } = {}) {
  if (!existsSync(ws.manifest)) fail('Stage the contained source before enrolling the remote lane.');
  if (!REMOTE_ENVIRONMENTS.includes(environmentId)) fail(`Environment ${environmentId} is not eligible for remote-verified code jobs (${REMOTE_ENVIRONMENTS.join(', ')}).`);
  if(localExecutionActive())fail('A contained local process is running or settling; enroll only after it stops.','REMOTE_LOCAL_ACTIVE');
  const existing = remoteLaneOf(ws.dir);
  if (existing?.lane === 'corrupt') fail('The remote-lane marker is unreadable; this job stays refused locally and cannot publish.');
  // v6.8.8.4 C4: a job latched to the CI lane at staging moves to the provider sandbox (more restriction, never less).
  const record = existing?.lane === REMOTE_LANE ? existing : { schema: 1, lane: REMOTE_LANE, enrolledAt: Date.now(), issue: issue == null ? null : Number(issue), environments: [], ...(existing?.lane === CI_LANE ? { latchedAt: existing.latchedAt } : {}) };
  if(existing?.lane===REMOTE_LANE&&!record.environments.includes(environmentId))fail('A remote job is pinned to its original environment; use a new owner-approved job to change providers.');
  if (!record.environments.includes(environmentId)) record.environments = [...record.environments, environmentId];
  writeJsonAtomic(join(dirname(ws.dir),'.remote-lanes',basename(ws.dir)+'.json'),record);
  writeJsonAtomic(join(ws.dir, REMOTE_LANE_FILE), record);
  return { ok: true, ...record, dependencyPlan: dependencyPlan(ws.repo) };
}

// ── Local execution refusal + activity lock ────────────────────────────────
/** Called by the runner's single spawn choke point. `cwd` is a job's repo copy. */
export function assertLocalExecutionAllowed(cwd) {
  let real;
  try { real = realpathSync(cwd); } catch { return; }
  for(let dir=real;;dir=dirname(dir)) {
    if(remoteLaneOf(dir))fail('Local execution is refused for a repository job. Its checks run on the CI Mac or in its approved provider-hosted environment.','LOCAL_EXECUTION_REFUSED');
    // Generic Hub job files are a sibling store; they do not bypass a code-job latch.
    if(basename(dirname(dir))==='job-workspaces'&&remoteLaneOf(join(dirname(dirname(dir)),'code-workspaces',basename(dir))))fail('Local execution is refused for this remote-verified job.','LOCAL_EXECUTION_REFUSED');
    if(dirname(dir)===dir)break;
  }
}
let activeLocalRuns = 0, lastLocalEnd = 0;
/** Returns an idempotent release function. */
export function beginLocalExecution() {
  activeLocalRuns++;
  let released = false;
  return () => { if (released) return; released = true; activeLocalRuns--; lastLocalEnd = Date.now(); };
}
/** The publisher refuses while any contained local process runs, and for a short quiet period after it ends (the runner reaps the process group in that window). */
export const localExecutionActive = (quietMs = 2000) => activeLocalRuns > 0 || Date.now() - lastLocalEnd < quietMs;

// ── Dependency plan (derived from the lockfile, never assumed) ─────────────
/**
 * Remote installs run `npm ci --ignore-scripts`, so registry.npmjs.org is the only
 * egress the lock needs. Packages whose install scripts are therefore SKIPPED are
 * listed; e.g. onnxruntime-node's postinstall reaches NuGet, which this lane does
 * not allow. Widening egress for install scripts is a separate owner decision.
 */
export function dependencyPlan(repoDir) {
  const lock = readJson(join(repoDir, 'package-lock.json'));
  const pkg = readJson(join(repoDir, 'package.json'));
  if (!lock || !pkg) return { ok: false, blocked: true, detail: 'No package-lock.json/package.json: a remote install cannot be planned deterministically.' };
  const unsupported=Object.entries(lock.packages??{}).filter(([k,v])=>k&&v?.resolved&&(!String(v.resolved).startsWith('https://registry.npmjs.org/')||v.link));
  if(unsupported.length)return {ok:false,blocked:true,detail:'Lockfile includes non-registry or linked dependencies outside the approved registry-only transfer contract.'};
  const skippedInstallScripts = Object.entries(lock.packages ?? {})
    .filter(([k, v]) => k && v?.hasInstallScript)
    .map(([k, v]) => ({ name: k.replace(/^.*node_modules\//, ''), version: v.version ?? null, optional: !!v.optional, dev: !!v.dev }));
  const ownLifecycle = ['preinstall', 'install', 'postinstall', 'prepare'].filter(s => pkg.scripts?.[s]);
  return {
    ok: true, lockfileVersion: lock.lockfileVersion ?? null,
    installCommand: 'npm ci --ignore-scripts --no-audit --no-fund',
    allowedDomains: ['registry.npmjs.org'],
    skippedInstallScripts, skippedOwnLifecycleScripts: ownLifecycle,
    note: 'Install scripts are not run remotely. Packages that need them (for example onnxruntime-node, whose postinstall reaches NuGet) may be unavailable to remote checks; widening egress is a separate owner decision.',
  };
}

// ── State (durable, per job) ───────────────────────────────────────────────
const remoteDir = ws => join(ws.run, 'remote');
const statePath = ws => join(remoteDir(ws), 'state.json');
const loadState = ws => {const path=statePath(ws);if(!existsSync(path))return {schema:1,transfers:{},checkpoints:[],pending:null};const s=readJson(path);if(!s||s.schema!==1||!s.transfers||!Array.isArray(s.checkpoints))fail('Remote state is unreadable; preserve it and recover explicitly.','REMOTE_STATE_CORRUPT');return s;};
const saveState = (ws, s) => writeJsonAtomic(statePath(ws), s);
function requireLane(ws) {
  const lane = remoteLaneOf(ws.dir);
  if (!lane) fail('This job is not enrolled in the remote-verified lane.');
  if (lane.lane === 'corrupt') fail('The remote-lane marker is unreadable; refusing.');
  if (lane.lane !== REMOTE_LANE) fail('This job is checked on the CI Mac, not in a provider sandbox.');
  return lane;
}
// ── Pack (v6.8.7.5 Gate 6b) ────────────────────────────────────────────────
/** The owner's pack choice for this job: { touches, omit, add }. It sits beside repo/, never inside it. */
const packPath = ws => join(ws.dir, 'pack.json');
export const loadPackChoice = ws => readJson(packPath(ws));
/** Save a pack choice. It only narrows what a transfer sends, so it needs no native dialog (like enrolment). */
export function savePackChoice(ws, { touches = [], omit = [], add = [] } = {}) {
  const clean = v => (Array.isArray(v) ? v : []).map(String).filter(p => p.length < 512 && !p.includes('..') && !p.startsWith('/')).slice(0, 400);
  const choice = { schema: 1, touches: clean(touches), omit: clean(omit), add: clean(add), savedAt: Date.now() };
  writeJsonAtomic(packPath(ws), choice);
  return choice;
}
/**
 * The pack a transfer of this staged copy sends. A saved choice always applies. Without one, the whole transferred
 * tree goes as before while it fits the cap; when it does not, the DEFAULT pack does (everything but scripts/probe/
 * and scripts/tai-native/, plus what kept code imports from them).
 */
export function packForTransfer(ws, { keep = currentBuildFolder(ws.repo), manifest = buildManifest(ws.repo) } = {}) {
  const transferred = transferredFor(keep), choice = loadPackChoice(ws);
  if (!choice) {
    let entries = TOOL_ENTRIES, bytes = 0;
    for (const [rel, meta] of Object.entries(manifest.files)) if (transferred(rel)) { entries++; bytes += meta.size; }
    if (entries <= SOURCE_TRANSFER_LIMITS.maxEntries && bytes <= SOURCE_TRANSFER_LIMITS.maxTotalBytes) return null;
  }
  return buildPack(ws.repo, { ...(choice ?? {}), transferred, manifest });
}
/** What the next transfer of this job would send, for the owner's folder list (the launcher's heal/pack route). */
export function packView(ws) {
  if (!existsSync(ws.manifest)) fail('Stage the contained source before building a pack.', 'PACK_NOT_STAGED');
  const keep = currentBuildFolder(ws.repo), manifest = buildManifest(ws.repo);
  const pack = packForTransfer(ws, { keep, manifest }) ?? buildPack(ws.repo, { transferred: transferredFor(keep), manifest, leftOutFolders: [] });
  return { ok: true, pack, choice: loadPackChoice(ws) };
}
function packageScripts(repoDir) { return readJson(join(repoDir, 'package.json'), {})?.scripts ?? {}; }

// ── Source transfer (D1) ───────────────────────────────────────────────────
/**
 * Build the ONE archive a hosted gate receives: the transferred subset of the
 * current contained candidate + LocAI's own verify tooling. Fails closed with a
 * measurement report on any contract breach, secret hit or moving file.
 */
export function buildSourceTransfer(ws, { gate, scripts = [] } = {}) {
  requireLane(ws);
  if (!GATE.test(String(gate ?? ''))) fail('A gate identifier (letters, digits, . _ -; ≤ 64) is required.');
  const declared = packageScripts(ws.repo);
  if (!Array.isArray(scripts) || !scripts.length || scripts.length > 12) fail('Declare 1–12 focused package scripts for this gate.');
  for (const s of scripts) if (!SCRIPT.test(String(s)) || typeof declared[s] !== 'string') fail(`"${s}" is not a declared package.json script.`);
  const state = loadState(ws);
  if (state.pending) fail('A checkpoint ingest is pending recovery; recover it before issuing a new transfer.', 'REMOTE_PENDING');

  const keep = currentBuildFolder(ws.repo);
  const manifest = buildManifest(ws.repo);
  const pack = packForTransfer(ws, { keep, manifest }), packExcluded = pack?.excluded ?? [];
  const transferred = transferredFor(keep, packExcluded), reachable = transferredFor(keep);
  const onTheWay = rel => keep != null && `${BUILD_CONTRACT_PREFIX}${keep}/`.startsWith(rel + '/');
  const scan=(dir,prefix='')=>{for(const name of readdirSync(dir)){const rel=prefix+name;if(!(reachable(rel+'/')||onTheWay(rel))||isExcludedRel(rel))continue;const abs=join(dir,name),st=lstatSync(abs);if(st.isSymbolicLink()||(!st.isFile()&&!st.isDirectory()))fail('Source contains a symbolic link or special file.','TRANSFER_UNSAFE');if(st.isDirectory())scan(abs,rel+'/');}};scan(ws.repo);
  const previous=state.transfers[gate];
  if(previous){if(previous.transferFingerprint!==subsetFingerprint(manifest.files,previous.buildFolder??null,previous.pack?.excluded??[])||JSON.stringify(previous.pack?.excluded??[])!==JSON.stringify(packExcluded)||(previous.buildFolder??null)!==keep||JSON.stringify(previous.scripts)!==JSON.stringify(scripts))fail('Gate identity already issued for different source/checks. Use a new gate.','CHECKPOINT_CONFLICT');const bytes=readFileSync(previous.path);if(sha256(bytes)!==previous.sha256)fail('Issued transfer was modified.','TRANSFER_TAMPERED');return {ok:true,gate,name:previous.name,base64:bytes.toString('base64'),sha256:previous.sha256,bytes:bytes.length,output:previous.output,measurement:previous.measurement,dependencyPlan:dependencyPlan(ws.repo),readme:previous.readme};}

  const zip = new AdmZip();
  const measurement = { entries: 0, expandedBytes: 0, compressedBytes: 0, largest: [], excludedByContract: 0, excludedByPack: 0, disclosedKeyShapes: [], limits: SOURCE_TRANSFER_LIMITS, pack: pack ? { kind: pack.kind, files: pack.files, count: pack.count, bytes: pack.bytes, wholeEntries: pack.whole.entries } : null };
  const files = {};
  const realRepo = realpathSync(ws.repo);
  for (const [rel, meta] of Object.entries(manifest.files)) {
    if (!transferred(rel)) { if (reachable(rel)) measurement.excludedByPack++; else measurement.excludedByContract++; continue; }
    if (SECRET_FILE.test(rel)) fail(`Refused: ${rel} looks like a credential file and can never leave the Mac.`, 'TRANSFER_SECRET');
    const abs = join(ws.repo, rel);
    if (lstatSync(abs).isSymbolicLink() || relative(realRepo, realpathSync(abs)).startsWith('..')) fail(`Refused: ${rel} resolves outside the contained copy.`);
    const data = readFileSync(abs);
    if (sha256(data) !== meta.hash) fail(`Refused: ${rel} changed while the transfer was being built.`, 'TRANSFER_MOVING');
    const text = data.toString('latin1');
    if (STRICT_SECRET.test(text)) fail(`Refused: ${rel} contains a high-confidence credential pattern.`, 'TRANSFER_SECRET');
    if (LOOSE_SECRET.test(text)) measurement.disclosedKeyShapes.push(rel);
    if (data.length > SOURCE_TRANSFER_LIMITS.maxEntryBytes) fail(`Refused: ${rel} is ${data.length} bytes; the per-file contract is ${SOURCE_TRANSFER_LIMITS.maxEntryBytes}.`, 'TRANSFER_LIMIT');
    zip.addFile(rel, data, '', 0o100644 << 16);
    files[rel] = meta.hash;
    measurement.entries++;
    measurement.expandedBytes += data.length;
    measurement.largest.push([rel, data.length]);
  }
  const transferId = randomUUID();
  const plan = dependencyPlan(ws.repo);
  if (!plan.ok) fail(plan.detail, 'TRANSFER_DEPENDENCIES');
  const transfer = {
    schema: 1, lane: REMOTE_LANE, jobId: ws.jobId, gate, transferId, createdAt: Date.now(),
    scripts, excludedPrefixes: [...transferExcludedPrefixes(ws.repo, keep), ...packExcluded], buildFolder: keep,
    baseFingerprint: fullFingerprint(readJson(ws.manifest).files),
    transferFingerprint: subsetFingerprint(manifest.files, keep, packExcluded),
    pack: pack ? { kind: pack.kind, touches: pack.touches, dirs: pack.dirs } : null,
    files, install: { command: plan.installCommand, allowedDomains: plan.allowedDomains },
    output: `locai-checkpoint-${gate}.zip`,
  };
  for (const src of TOOL_SOURCES) {
    const data = readFileSync(join(here, src));
    zip.addFile(`${TOOL_DIR}/${src.split('/').pop()}`, data, '', 0o100644 << 16);
    measurement.entries++; measurement.expandedBytes += data.length;
  }
  const transferJson = Buffer.from(JSON.stringify(transfer, null, 2));
  zip.addFile(`${TOOL_DIR}/transfer.json`, transferJson, '', 0o100644 << 16);
  measurement.entries++; measurement.expandedBytes += transferJson.length;
  const buffer = zip.toBuffer();
  measurement.compressedBytes = buffer.length;
  measurement.largest = measurement.largest.sort((a, b) => b[1] - a[1]).slice(0, 5);
  const breach = measurement.entries > SOURCE_TRANSFER_LIMITS.maxEntries ? 'entries'
    : measurement.expandedBytes > SOURCE_TRANSFER_LIMITS.maxTotalBytes ? 'expanded size'
    : buffer.length > SOURCE_TRANSFER_LIMITS.maxCompressedBytes ? 'archive size (one execution input file)' : null;
  if (breach) { const e = new Error(`Source transfer exceeds the contract (${breach}). Limits are not raised; narrow the job's source instead.`); e.code = 'TRANSFER_LIMIT'; e.measurement = measurement; throw e; }
  const name = `locai-transfer-${gate}.zip`;
  const path = join(remoteDir(ws), 'transfers', `${gate}-${transferId}.zip`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, buffer);
  const record = { transferId, name, path, sha256: sha256(buffer), bytes: buffer.length, transferFingerprint: transfer.transferFingerprint, buildFolder: keep, pack: pack ? { kind: pack.kind, touches: pack.touches, excluded: packExcluded, dirs: pack.dirs } : null, baseFingerprint: transfer.baseFingerprint, scripts, output: transfer.output, createdAt: transfer.createdAt,measurement,readme:remoteLaneReadme(transfer) };
  state.transfers[gate] = record;
  saveState(ws, state);
  return { ok: true, gate, name, base64: buffer.toString('base64'), sha256: record.sha256, bytes: record.bytes, output: transfer.output, measurement, dependencyPlan: plan, readme: remoteLaneReadme(transfer) };
}

export function remoteLaneReadme(t) {
  return [
    `# LocAI remote-verified gate: ${t.gate}`,
    '',
    'You are working in a provider-hosted environment. All building and verification happens HERE; LocAI never runs this code on the owner\'s Mac.',
    '',
    `1. Extract the input archive \`locai-transfer-${t.gate}.zip\` into an empty working directory and work from its root.`,
    '2. Install dependencies exactly once: `node .locai/remote-verify/verify.mjs install`',
    '3. Make the changes this task requires. Do not modify anything under `.locai/`, `.github/`, `docs/qualification/`, `docs/archive/`, `docs/owner-evidence/` or `attachments/`.',
    `4. Finish with: \`node .locai/remote-verify/verify.mjs checkpoint --out <absolute output directory outside the source tree>\`. It runs the declared checks (${t.scripts.join(', ')}), hashes the workspace before and after, and writes \`${t.output}\`.`,
    'For interrupted work that can still run the helper, add `--wip`; it retains a bound INCOMPLETE checkpoint even when checks fail. If the runtime returns no checkpoint bytes, no WIP can be published.',
    `5. Do not edit any file after step 4. Return \`${t.output}\` as your output file. A checkpoint whose bytes differ from the verified workspace is rejected.`,
  ].join('\n');
}

// ── Checkpoint ingest (D2) ─────────────────────────────────────────────────
/** The issued transfer's own file map, read back from the archive LocAI built (never from the caller). */
function transferFiles(issued) {
  const buffer = readFileSync(issued.path);
  if (sha256(buffer) !== issued.sha256) fail('The issued transfer archive changed on disk; refusing.', 'TRANSFER_TAMPERED');
  const entry = new AdmZip(buffer).getEntry(`${TOOL_DIR}/transfer.json`);
  if (!entry) fail('The issued transfer archive has no transfer.json.', 'TRANSFER_TAMPERED');
  return JSON.parse(entry.getData().toString('utf8')).files;
}
function safeRel(rel, transferred) {
  return typeof rel === 'string' && rel.length > 0 && rel.length < 512 && !rel.includes('\\') && !rel.includes('\0') && !rel.startsWith('/')
    && rel.split('/').every(x => x && x !== '.' && x !== '..') && !isExcludedRel(rel) && !SECRET_FILE.test(rel) && transferred(rel) && !rel.startsWith('.locai/');
}
function entryBytes(entry){const size=entry.header.size;if(!Number.isSafeInteger(size)||size<0||size>CHECKPOINT_LIMITS.maxEntryBytes||(entry.header.flags&1))fail('Checkpoint compression or size refused.','CHECKPOINT_LIMIT');const compressed=entry.getCompressedData();let data;try{if(entry.header.method===0)data=compressed;else if(entry.header.method===8)data=inflateRawSync(compressed,{maxOutputLength:Math.max(1,size)});else fail('Unsupported compression.','CHECKPOINT_INVALID');}catch{fail('Checkpoint expansion refused.','CHECKPOINT_LIMIT');}if(data.length!==size)fail('Checkpoint actual size mismatch.','CHECKPOINT_INVALID');let crc=0xffffffff;for(const b of data){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}if(((crc^0xffffffff)>>>0)!==entry.header.crc)fail('Checkpoint CRC mismatch.','CHECKPOINT_INVALID');return data;}
/** Parse and fully validate a checkpoint archive WITHOUT touching the workspace. */
function readCheckpoint(buffer, issued, issuedFiles) {
  const transferred = transferredFor(issued.buildFolder ?? null, issued.pack?.excluded ?? []);
  const existing = new Set(Object.keys(issuedFiles));
  const inPack = rel => !issued.pack || insidePack(issued.pack, rel, existing);
  const inspected = inspectZip(buffer, CHECKPOINT_LIMITS);
  if (!inspected.ok) fail(`Checkpoint archive refused: ${inspected.error}`, 'CHECKPOINT_INVALID');
  if (inspected.stripPrefix) fail('Checkpoint archive must not be wrapped in a top-level folder.', 'CHECKPOINT_INVALID');
  const byName=new Map();for(const f of inspected.files){if(f.entry.entryName!==f.rel||f.entry.entryName.includes('\\')||byName.has(f.rel))fail('Noncanonical or duplicate checkpoint member.','CHECKPOINT_INVALID');byName.set(f.rel,f.entry);}
  const head = byName.get('checkpoint.json');
  if (!head) fail('checkpoint.json is missing.', 'CHECKPOINT_INVALID');
  if(head.header.size>1024*1024)fail('Checkpoint metadata too large.','CHECKPOINT_LIMIT');
  const cp = (() => { try { return JSON.parse(entryBytes(head).toString('utf8')); } catch { return null; } })();
  if (!cp || cp.jobId !== issued.jobId || cp.schema !== 1 || cp.gate !== issued.gate || cp.transferId !== issued.transferId || cp.transferFingerprint !== issued.transferFingerprint) fail('checkpoint.json does not match the transfer LocAI issued for this gate.', 'CHECKPOINT_MISMATCH');
  const changed = Array.isArray(cp.changed) ? cp.changed : fail('checkpoint.json lacks a changed list.', 'CHECKPOINT_INVALID');
  const deleted = Array.isArray(cp.deleted) ? cp.deleted : fail('checkpoint.json lacks a deleted list.', 'CHECKPOINT_INVALID');
  if(new Set(changed).size!==changed.length||new Set(deleted).size!==deleted.length)fail('Duplicate checkpoint path.','CHECKPOINT_INVALID');
  // v6.8.7.5 Gate 6b: with a pack, a file the remote run wrote outside it (which the checks ran with, and LocAI would not
  // receive) refuses the checkpoint. A helper that does not report `outside` is refused for a pack too.
  if (issued.pack && !(Array.isArray(cp.outside) && cp.outside.length === 0)) fail(`Checkpoint refused: the remote run wrote outside this job's pack (${Array.isArray(cp.outside) ? cp.outside.slice(0, 5).join(', ') : 'not reported'}).`, 'CHECKPOINT_OUTSIDE_PACK');
  if (changed.length + deleted.length > 1000) fail('Checkpoint changes more than 1,000 paths.', 'CHECKPOINT_LIMIT');
  const writes = new Map();
  for (const rel of changed) {
    if (!safeRel(rel, transferred)) fail(`Checkpoint path refused: ${rel}`, 'CHECKPOINT_FORBIDDEN');
    if (!inPack(rel)) fail(`Checkpoint path refused: ${rel} is outside this job's pack.`, 'CHECKPOINT_OUTSIDE_PACK');
    const entry = byName.get(`files/${rel}`);
    if (!entry) fail(`Checkpoint declares ${rel} but carries no bytes for it.`, 'CHECKPOINT_INVALID');
    const data = entryBytes(entry);
    if (data.length !== entry.header.size) fail(`Checkpoint entry ${rel} expands to a different size than declared.`, 'CHECKPOINT_INVALID');
    if (STRICT_SECRET.test(data.toString('latin1'))) fail(`Checkpoint file ${rel} contains a high-confidence credential pattern.`, 'CHECKPOINT_SECRET');
    writes.set(rel, data);
  }
  for (const rel of deleted) {
    if (!safeRel(rel, transferred) || writes.has(rel) || !(rel in issuedFiles)) fail(`Checkpoint deletion refused: ${rel}`, 'CHECKPOINT_FORBIDDEN');
  }
  for (const name of byName.keys()) {
    if (name === 'checkpoint.json') continue;
    if (!name.startsWith('files/') || !writes.has(name.slice(6))) fail(`Undeclared checkpoint entry: ${name}`, 'CHECKPOINT_INVALID');
  }
  const r = cp.receipt ?? {};
  const results = Array.isArray(r.results) ? r.results.slice(0, 24).map(x => ({ script: String(x.script ?? ''), exitCode: Number.isInteger(x.exitCode) ? x.exitCode : null, ms: Number(x.ms) || 0, outputTail: String(x.outputTail ?? '').slice(-4000) })) : [];
  return { cp, writes, deleted, receipt: { preHash: String(r.preHash ?? ''), postHash: String(r.postHash ?? ''), results, install: r.install ?? null, startedAt: r.startedAt ?? null, endedAt: r.endedAt ?? null } };
}

/** Write into the contained copy only; every target must resolve inside it. */
function applyToRepo(ws, writes, deleted) {
  const realRepo = realpathSync(ws.repo);
  const inside = abs => { let probe = abs; while (!existsSync(probe)) probe = dirname(probe); const rel = relative(realRepo, realpathSync(probe)); return !rel.startsWith('..'); };
  for(const rel of [...writes.keys(),...deleted]){const abs=join(ws.repo,...rel.split('/'));if(!inside(abs)||(existsSync(abs)&&(!lstatSync(abs).isFile()||lstatSync(abs).isSymbolicLink())))fail('Checkpoint target is not a regular contained file.','CHECKPOINT_FORBIDDEN');}
  for (const [rel, data] of writes) {
    const abs = join(ws.repo, ...rel.split('/'));
    if (!inside(abs)) fail(`Refused: ${rel} resolves outside the contained copy.`, 'CHECKPOINT_FORBIDDEN');
    if (existsSync(abs) && lstatSync(abs).isSymbolicLink()) fail(`Refused: ${rel} is a symbolic link in the contained copy.`, 'CHECKPOINT_FORBIDDEN');
    mkdirSync(dirname(abs), { recursive: true });
    const tmp = `${abs}.locai-${process.pid}.tmp`;
    writeFileSync(tmp, data);
    renameSync(tmp, abs);
  }
  for (const rel of deleted) {
    const abs = join(ws.repo, ...rel.split('/'));
    if (!inside(abs)) fail(`Refused: ${rel} resolves outside the contained copy.`, 'CHECKPOINT_FORBIDDEN');
    rmSync(abs, { force: true });
  }
}

/**
 * Durable order: persist the raw archive and a pending marker → validate →
 * apply → bind the receipt to LocAI's OWN recomputed fingerprint → record.
 * A crash anywhere resumes from the persisted bytes (recoverRemoteLane).
 */
export function ingestRemoteCheckpoint(ws, { gate, base64, provenance = {} } = {}, { resuming = false, authorization = null } = {}) {
  requireLane(ws);
  const state = loadState(ws);
  const issued = state.transfers[gate];
  if (!issued) fail(`No transfer was issued for gate ${gate}.`, 'CHECKPOINT_UNKNOWN_GATE');
  if(!GATE.test(String(gate??'')))fail('Invalid checkpoint gate.','CHECKPOINT_UNKNOWN_GATE');
  const issuedFiles = transferFiles(issued);
  const keep = issued.buildFolder ?? null, packExcluded = issued.pack?.excluded ?? [], transferred = transferredFor(keep, packExcluded);
  let buffer, zipPath;
  if (resuming) {
    if (!state.pending || state.pending.gate !== gate) fail('Nothing to recover for this gate.', 'REMOTE_NOTHING_PENDING');
    zipPath = state.pending.zipPath;
    buffer = readFileSync(zipPath);
    if (sha256(buffer) !== state.pending.sha256) fail('The persisted checkpoint bytes changed; refusing to resume.', 'CHECKPOINT_TAMPERED');
  } else {
    if (typeof base64 !== 'string' || !base64) fail('Checkpoint bytes are required.', 'CHECKPOINT_INVALID');
    buffer = Buffer.from(base64, 'base64');
    if (buffer.length > CHECKPOINT_LIMITS.maxCompressedBytes) fail('Checkpoint archive exceeds the contract.', 'CHECKPOINT_LIMIT');
    if(!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)||buffer.toString('base64')!==base64)fail('Noncanonical checkpoint encoding.','CHECKPOINT_INVALID');
    const digest = sha256(buffer);
    // Idempotent retry: the SAME bytes for the SAME gate return the recorded outcome; nothing is re-applied.
    const seen = state.checkpoints.find(c => c.gate === gate && c.checkpointSha256 === digest);
    if (seen) return { ok: true, idempotent: true, receiptId: seen.receiptId, ...readJson(join(ws.run, seen.receiptId), {}) };
    if (state.pending) fail(state.pending.gate === gate && state.pending.sha256 === digest ? 'This checkpoint was interrupted; recover it.' : 'Another checkpoint ingest is pending recovery.', 'REMOTE_PENDING');
    if (state.checkpoints.some(c => c.gate === gate && c.passed)) fail(`Gate ${gate} already has a passed checkpoint; issue a new gate for further work.`, 'CHECKPOINT_DUPLICATE');
    zipPath = join(remoteDir(ws), 'checkpoints', `${gate}-${digest.slice(0, 16)}.zip`);
    mkdirSync(dirname(zipPath), { recursive: true });
    writeFileSync(`${zipPath}.tmp`, buffer); renameSync(`${zipPath}.tmp`, zipPath);
    state.pending = { gate, zipPath, sha256: digest, phase: 'persisted', at: Date.now(), provenance: sanitizeProvenance(provenance) };
    saveState(ws, state);
  }
  let parsed;try{parsed=readCheckpoint(buffer,{...issued,gate,jobId:ws.jobId},issuedFiles);const touched=[...parsed.writes.keys(),...parsed.deleted];for(const path of touched){if(DEPENDENCY_PATH.test(path)&&authorization?.dependencyChanges!==true)fail('Dependency/build change requires explicit native authorization.','CHECKPOINT_DEPENDENCY');if(authorization&&!authorization.allowedPaths.some(p=>p.endsWith('/')?path.startsWith(p):p===path))fail('Checkpoint exceeds owner-approved paths.','CHECKPOINT_FORBIDDEN');}}catch(e){state.rejected=[...(state.rejected??[]),{gate,sha256:sha256(buffer),zipPath,code:e.code??'CHECKPOINT_INVALID',at:Date.now()}];state.pending=null;saveState(ws,state);throw e;}
  // The contained copy must still be exactly what was transferred (no local edits in between),
  // unless we are resuming a half-applied checkpoint.
  const before = subsetFingerprint(buildManifest(ws.repo).files, keep, packExcluded);
  if (!resuming && before !== issued.transferFingerprint) { state.pending = null; saveState(ws, state); fail('The contained copy changed after the transfer was issued; refusing to apply.', 'CHECKPOINT_CONFLICT'); }
  // Bind BEFORE writing: the post-apply fingerprint is computed from the issued
  // transfer + the checkpoint bytes. An unbound checkpoint is never applied.
  const expected = Object.fromEntries(Object.entries(issuedFiles).map(([rel, hash]) => [rel, { hash }]));
  for (const [rel, data] of parsed.writes) expected[rel] = { hash: sha256(data) };
  for (const rel of parsed.deleted) delete expected[rel];
  const expectedSubset = subsetFingerprint(expected, keep, packExcluded);
  const scriptsOk = parsed.receipt.results.length===issued.scripts.length&&new Set(parsed.receipt.results.map(r=>r.script)).size===issued.scripts.length && parsed.receipt.results.every(r => r.exitCode === 0) && issued.scripts.every(s => parsed.receipt.results.some(r => r.script === s));
  const stable = parsed.receipt.preHash === parsed.receipt.postHash;
  const bound = stable && parsed.receipt.postHash === expectedSubset;
  const reasons = [];
  if (!scriptsOk) reasons.push('Declared checks did not all exit 0 remotely.');
  if (!stable) reasons.push('The remote workspace changed during verification.');
  if (stable && parsed.receipt.postHash !== expectedSubset) reasons.push('The returned bytes differ from the remotely verified workspace.');
  const receiptId = `remote-verify-${gate}-${sha256(buffer).slice(0,16)}.json`;
  if (!bound) {
    const refused = { wip:parsed.cp.wip===true,lane: REMOTE_LANE, evidenceClass: 'remote-model-environment', gate, transferId: issued.transferId, checkpointSha256: sha256(buffer), passed: false, applied: false, reasons, remotePreHash: parsed.receipt.preHash, remotePostHash: parsed.receipt.postHash, expectedSubsetFingerprint: expectedSubset, provenance: state.pending.provenance, ingestedAt: Date.now() };
    writeJsonAtomic(join(ws.run, receiptId), refused);
    state.checkpoints.push({ gate, receiptId, checkpointSha256: refused.checkpointSha256, candidateFingerprint: null, passed: false, applied: false, at: refused.ingestedAt });
    state.pending = null; saveState(ws, state);
    return { ok: true, receiptId, ...refused };
  }
  if(resuming){const current=buildManifest(ws.repo).files;const all=new Set([...Object.keys(issuedFiles),...Object.keys(expected),...Object.keys(current).filter(transferred)]);for(const path of all){if(!transferred(path))continue;const hash=current[path]?.hash;if(hash!==issuedFiles[path]&&hash!==expected[path]?.hash)fail('Recovery found an unrelated owner edit; source is preserved.','CHECKPOINT_CONFLICT');}}
  state.pending.phase = 'applying'; saveState(ws, state);
  applyToRepo(ws, parsed.writes, parsed.deleted);
  const after = buildManifest(ws.repo);
  const subset = subsetFingerprint(after.files, keep, packExcluded);
  if (subset !== expectedSubset) fail('The contained copy does not match the bound checkpoint after applying; recovery is required.', 'CHECKPOINT_APPLY_MISMATCH');
  const receipt = {
    wip:parsed.cp.wip===true,lane: REMOTE_LANE, evidenceClass: 'remote-model-environment', gate, transferId: issued.transferId,
    checkpointSha256: sha256(buffer), transferSha256: issued.sha256,
    passed: scriptsOk, applied: true, reasons,
    publisherCandidateFingerprint: fullFingerprint(after.files),
    publisherBaseFingerprint: fullFingerprint(readJson(ws.manifest).files),
    remoteSubsetFingerprint: subset, remotePreHash: parsed.receipt.preHash, remotePostHash: parsed.receipt.postHash,
    results: parsed.receipt.results.map(r => ({ script: r.script, ok: r.exitCode === 0, exitCode: r.exitCode, ms: r.ms, output: r.outputTail })),
    install: parsed.receipt.install, changed: [...parsed.writes.keys()], deleted: parsed.deleted,
    provenance: state.pending.provenance, ingestedAt: Date.now(),
  };
  writeJsonAtomic(join(ws.run, receiptId), receipt);
  state.checkpoints.push({ gate, receiptId, receiptSha256:sha256(readFileSync(join(ws.run,receiptId))), checkpointSha256: receipt.checkpointSha256,wip:receipt.wip,state:receipt.wip?'wip-unpublished':receipt.passed?'verified-unpublished':'failed', candidateFingerprint: receipt.publisherCandidateFingerprint, passed: receipt.passed, applied: true, at: receipt.ingestedAt,
    /* v6.8.7.5 Gate 7 — counts only, for the job's conversation: what ran and how it ended, how many files the checkpoint changed. */
    checks: { scripts: receipt.results.map(r => r.script), passed: receipt.results.filter(r => r.ok).length, failed: receipt.results.filter(r => !r.ok).length }, changed: receipt.changed.length + receipt.deleted.length });
  state.pending = null;
  saveState(ws, state);
  return { ok: true, receiptId, ...receipt };
}
function sanitizeProvenance(p) {
  const s = v => (typeof v === 'string' ? v.slice(0, 200) : null);
  return { environmentId: s(p.environmentId), provider: s(p.provider), model: s(p.model), actionId: s(p.actionId), containerId: s(p.containerId), interactionId: s(p.interactionId) };
}

/** Resume a checkpoint that was persisted but not fully applied (crash/interruption). */
export function recoverRemoteLane(ws,options={}) {
  requireLane(ws);
  const state = loadState(ws);
  if (!state.pending) return { ok: true, recovered: false };
  if (!existsSync(state.pending.zipPath)) { const gate = state.pending.gate; state.pending = null; saveState(ws, state); return { ok: false, recovered: false, error: `Persisted checkpoint for ${gate} is missing; re-run that gate remotely.` }; }
  return { recovered: true, ...ingestRemoteCheckpoint(ws, { gate: state.pending.gate }, {...options,resuming:true}) };
}

export function remoteLaneStatus(ws) {
  const lane = remoteLaneOf(ws.dir);
  if (!lane) return { ok: true, enrolled: false };
  const state = loadState(ws);
  const transfers = Object.fromEntries(Object.entries(state.transfers).map(([g, t]) => [g, { transferId: t.transferId, sha256: t.sha256, bytes: t.bytes, scripts: t.scripts, output: t.output, createdAt: t.createdAt }]));
  return { ok: true, enrolled: lane.lane === REMOTE_LANE, corrupt: lane.lane === 'corrupt', lane, transfers, currentCandidateFingerprint:fullFingerprint(buildManifest(ws.repo).files),checkpoints: state.checkpoints, rejected:state.rejected??[], pending: state.pending ? { gate: state.pending.gate, phase: state.pending.phase, at: state.pending.at } : null, dependencyPlan: dependencyPlan(ws.repo) };
}

/** Latest receipt for the publisher / Hub (newest passed or failed). */
export function latestRemoteReceipt(ws) {
  const state = loadState(ws);
  const last = state.checkpoints.at(-1);
  return last ? readJson(join(ws.run, last.receiptId)) : null;
}

export function remoteReceiptFor(ws,gate){
 const s=loadState(ws);if(s.pending)fail('Checkpoint recovery pending.','REMOTE_PENDING');const item=s.checkpoints.findLast(c=>c.gate===gate);if(!item||!item.receiptSha256)return null;
 const raw=readFileSync(join(ws.run,item.receiptId));if(sha256(raw)!==item.receiptSha256)fail('Remote receipt changed.','CHECKPOINT_TAMPERED');const receipt=JSON.parse(raw);
 const zipPath=join(remoteDir(ws),'checkpoints',`${gate}-${item.checkpointSha256.slice(0,16)}.zip`);if(sha256(readFileSync(zipPath))!==item.checkpointSha256)fail('Checkpoint archive changed.','CHECKPOINT_TAMPERED');
 return {...receipt,file:item.receiptId,receiptSha256:item.receiptSha256};
}
export function recordRemotePublication(ws,gate,publication){const s=loadState(ws),c=s.checkpoints.findLast(c=>c.gate===gate);if(c){c.publication=publication;c.state=publication?.state==='pushed'?'pushed':publication?.state??'verified-unpublished';saveState(ws,s);}return publication;}
