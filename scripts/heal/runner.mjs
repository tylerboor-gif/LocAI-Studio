// ── scripts/heal/runner.mjs (v6.6.3 §22/§23) — contained, offline, named-script runner ──
import { spawn, spawnSync } from 'node:child_process';
import {createHash} from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProfile, profileExecutables, approvedCommandLines } from './profile.mjs';
import { assertLocalExecutionAllowed, beginLocalExecution } from './remote-lane.mjs';

export const RUN_TIMEOUT_MS = 10 * 60_000;
export const PREP_TIMEOUT_MS = 5 * 60_000;
export const MAX_OUTPUT_CHARS = 200_000;
/* The guard lives beside this module; a bundled copy (test runner) falls back
   to the project tree. A missing guard is fatal: never run unguarded. */
const GUARD = [join(dirname(fileURLToPath(import.meta.url)), 'guard.cjs'), join(process.cwd(), 'scripts', 'heal', 'guard.cjs')].find(p => existsSync(p))
  ?? (() => { throw new Error('LocAI heal guard (scripts/heal/guard.cjs) is missing; contained runs are refused.'); })();

/** Environment for every contained child: offline, no telemetry, guarded Node. */
export function offlineEnv(base = process.env, allowedExec = [], approvedCmds = []) {
  const env = { ...base };
  for (const k of Object.keys(env)) if (/^(?:npm_config_registry|npm_config__auth|npm_config_.*token)$/i.test(k)) delete env[k];
  /* v6.6.6.1 §4.2 — EVIDENCE DOES NOT CROSS THE CONTAINMENT BOUNDARY.
     A contained candidate's own checks may speak the evidence contract (the
     self-build fixture does). Their packets belong to the candidate's
     qualification, never to whichever outer Bench case happened to run this
     check: a failing pre-repair `npm test` inside a workspace must not
     contradict the outer case that was deliberately exercising it. */
  delete env.LOCAI_EVIDENCE_FILE;
  const guard = `--require ${JSON.stringify(GUARD)}`;
  return {
    ...env,
    NODE_OPTIONS: [env.NODE_OPTIONS, guard].filter(Boolean).join(' '),
    LOCAI_ALLOWED_EXEC: allowedExec.join(','),
    /* v6.6.4 §4 — the ONLY shell payloads Offline Mode accepts: the approved
       script texts npm itself runs. Any other shell text fails closed. */
    LOCAI_APPROVED_CMDS: JSON.stringify(approvedCmds),
    npm_config_offline: 'true', npm_config_prefer_offline: 'true',
    npm_config_audit: 'false', npm_config_fund: 'false', npm_config_update_notifier: 'false',
    NO_UPDATE_NOTIFIER: '1', CI: '1', NO_COLOR: '1', FORCE_COLOR: '0',
    GIT_TERMINAL_PROMPT: '0', NEXT_TELEMETRY_DISABLED: '1', ASTRO_TELEMETRY_DISABLED: '1',
    HTTP_PROXY: 'http://127.0.0.1:9', HTTPS_PROXY: 'http://127.0.0.1:9',
    http_proxy: 'http://127.0.0.1:9', https_proxy: 'http://127.0.0.1:9',
    NO_PROXY: 'localhost,127.0.0.1,::1', no_proxy: 'localhost,127.0.0.1,::1',
  };
}

function readPkg(repoDir) {
  try { return JSON.parse(readFileSync(join(repoDir, 'package.json'), 'utf8')); } catch { return null; }
}

/**
 * Can this copy resolve its declared dependencies WITHOUT installing?
 * Real resolution from the copy (ancestor node_modules count — that is how a
 * LocAI copy under .locai/ finds LocAI's installed packages).
 */
export function dependencyStatus(repoDir) {
  const pkg = readPkg(repoDir);
  if (!pkg) return { status: 'no-package', detail: 'No package.json: there are no npm scripts to verify.' };
  const declared = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  const names = Object.keys(declared);
  if (!names.length) return { status: 'ready', detail: 'No dependencies declared.', missing: [] };
  const req = createRequire(join(repoDir, 'package.json'));
  const missing = names.filter(n => {
    try { req.resolve(`${n}/package.json`); return false; } catch { /* some packages hide package.json */ }
    try { req.resolve(n); return false; } catch { return true; }
  });
  const requirements = missing.map(name => ({ name, version: String(declared[name] ?? '') }));
  if (!missing.length) return { status: 'ready', detail: `All ${names.length} dependencies resolve locally.`, missing: [], requirements: [] };
  const lock = ['package-lock.json', 'npm-shrinkwrap.json'].find(f => existsSync(join(repoDir, f)));
  return lock
    ? { status: 'needs-offline-prep', detail: `${missing.length} of ${names.length} dependencies are not installed. An offline install from ${lock} can be tried; it will not reach the network.`, missing, requirements }
    : { status: 'blocked', detail: `${missing.length} dependencies are missing and there is no npm lockfile to install from offline.`, missing, requirements };
}

/** Read-only, deterministic pre-run check. No install, provider or network. */
export function dependencyReadiness(repoDir,{cacheDir}={}) {
 try{assertLocalExecutionAllowed(repoDir);}catch(e){return {state:'Blocked',detail:e.message,requirements:[],network:false,at:Date.now()};}
 const at=Date.now(),installed=dependencyStatus(repoDir);
 const result=(state,detail,requirements=[])=>({state,detail,requirements,at,network:false});
 if(installed.status==='ready')return result('Ready offline',installed.detail);
 const lockPath=['package-lock.json','npm-shrinkwrap.json'].map(n=>join(repoDir,n)).find(existsSync);
 if(!readPkg(repoDir))return result('Blocked','A readable package.json and npm verification scripts are required.');
 if(!lockPath)return result('Blocked','Missing lockfile: exact dependency acquisition scope cannot be established.');
 let lock;try{lock=JSON.parse(readFileSync(lockPath,'utf8'));}catch{return result('Blocked','The dependency lockfile is unreadable.');}
 if(!lock.packages||typeof lock.packages!=='object')return result('Blocked','This lockfile does not provide exact package/integrity records.');
 const packages=Object.entries(lock.packages).filter(([path,p])=>path&&path.includes('node_modules/')&&!p.link);
 if(installed.missing.some(name=>!lock.packages[`node_modules/${name}`]||lock.packages[`node_modules/${name}`].link))return result('Blocked','A missing declared dependency has no exact registry package record in the lockfile.');
 if(packages.some(([,p])=>!/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(p.version??'')||!/^https:\/\/registry\.npmjs\.org\//.test(p.resolved??'')||typeof p.integrity!=='string'))return result('Blocked','The missing dependency tree includes an unsupported source or lacks exact version/integrity. Existing controlled acquisition cannot authorize it.');
 if(!cacheDir){const config=spawnSync('npm',['config','get','cache','--offline'],{cwd:repoDir,encoding:'utf8',shell:false,timeout:10000});if(config.status!==0)return result('Blocked','The configured npm cache could not be inspected.');cacheDir=config.stdout.trim();}
 const missing=[];
 for(const [path,p] of packages){
  const name=p.name??path.slice(path.lastIndexOf('node_modules/')+13);let cached=false;
  // npm cacache content addressing; hash bytes rather than assume presence means usable.
  for(const integrity of p.integrity.split(/\s+/)){
   const match=/^(sha512|sha256|sha1)-([A-Za-z0-9+/=]+)$/.exec(integrity);if(!match)continue;
   const hex=Buffer.from(match[2],'base64').toString('hex'),content=join(cacheDir,'_cacache','content-v2',match[1],hex.slice(0,2),hex.slice(2,4),hex.slice(4));
   try{cached=createHash(match[1]).update(readFileSync(content)).digest('base64')===match[2];}catch{}if(cached)break;
  }
  if(!cached)missing.push({name,version:p.version});
 }
 return missing.length?result('Needs bounded dependency acquisition',`${missing.length} exact locked package(s) unavailable in the offline cache. Use the existing explicit dependency approval; this check grants no network authority.`,missing):result('Ready offline','Every locked npm package has verified cached bytes. Prepare offline before verification; lifecycle scripts remain disabled.');
}

function spawnCaptured(cmd, args, { cwd, env, timeoutMs, signal }) {
  return new Promise((done) => {
    const started = Date.now();
    let out = ''; let truncated = false;
    const append = (c) => { if (out.length >= MAX_OUTPUT_CHARS) { truncated = true; return; } out += String(c).slice(0, MAX_OUTPUT_CHARS - out.length); };
    const win = process.platform === 'win32';
    /* v6.8.4.3 D1 — the single local spawn choke point. A remote-verified job is
       refused here regardless of which route or tool asked, and every local run
       holds the activity lock the publisher checks (mutual exclusion). */
    try { assertLocalExecutionAllowed(cwd); }
    catch (e) { done({ ok: false, refused: true, exitCode: null, timedOut: false, cancelled: false, ms: 0, output: e.message }); return; }
    const release = beginLocalExecution();
    let child;
    try {
      child = spawn(cmd, args, { cwd, env, detached: !win, shell: win, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) { release(); done({ ok: false, exitCode: null, timedOut: false, cancelled: false, ms: 0, output: `Could not start ${cmd}: ${e.message}` }); return; }
    child.stdout?.on('data', append); child.stderr?.on('data', append);
    let timedOut = false, cancelled = false, settled = false;
    const kill = () => { try { if (!win) process.kill(-child.pid, 'SIGKILL'); else child.kill('SIGKILL'); } catch { try { child.kill('SIGKILL'); } catch { /* gone */ } } };
    const timer = setTimeout(() => { timedOut = true; kill(); }, timeoutMs);
    const onAbort = () => { cancelled = true; kill(); };
    signal?.addEventListener('abort', onAbort, { once: true });
    const settle = (code, err) => {
      if (settled) return; settled = true;
      clearTimeout(timer); signal?.removeEventListener('abort', onAbort);
      // Reap anything the script left in its process group, then release the lock.
      if (!win) { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* group already gone */ } }
      release();
      done({
        ok: !err && !timedOut && !cancelled && code === 0,
        exitCode: timedOut || cancelled ? null : code,
        timedOut, cancelled, ms: Date.now() - started,
        output: (err ? `${err.message}\n` : '') + out + (truncated ? `\n[output truncated at ${MAX_OUTPUT_CHARS} characters]` : ''),
      });
    };
    child.on('close', (code) => settle(code));
    child.on('error', (err) => settle(null, err));
  });
}

/**
 * §22.2 — `npm ci --offline --ignore-scripts`. No online fallback, no retry.
 * A failure BLOCKS verification; it is never reported as a pass.
 */
export async function prepareOffline(repoDir, { signal, timeoutMs = PREP_TIMEOUT_MS } = {}) {
  try{assertLocalExecutionAllowed(repoDir);}catch(e){return {ok:false,refused:true,code:e.code,output:e.message};}
  const before = dependencyStatus(repoDir);
  if (before.status === 'ready' || before.status === 'no-package') return { ok: true, skipped: true, status: before, command: null, output: before.detail };
  if (before.status === 'blocked') return { ok: false, blocked: true, status: before, command: null, output: before.detail };
  const args = ['ci', '--offline', '--ignore-scripts', '--no-audit', '--no-fund'];
  const r = await spawnCaptured('npm', args, { cwd: realpathSync(repoDir), env: offlineEnv(), timeoutMs, signal });
  const after = dependencyStatus(repoDir);
  const ok = r.ok && after.status === 'ready';
  return { ...r, ok, blocked: !ok, command: `npm ${args.join(' ')}`, status: after };
}

/**
 * Run ONE script by name, only if it is in the approved profile and still
 * classifies as available against the copy's current package.json.
 */
export async function runProfileScript(repoDir, name, profile, { signal, timeoutMs = RUN_TIMEOUT_MS } = {}) {
  try{assertLocalExecutionAllowed(repoDir);}catch(e){return {ok:false,refused:true,code:e.code,output:e.message};}
  const script = String(name ?? '');
  const approved = [...(profile?.required ?? []), ...(profile?.advisory ?? [])];
  if (!approved.includes(script)) return { ok: false, refused: true, script, output: `"${script}" is not in this job's approved verification profile.` };
  const pkg = readPkg(repoDir);
  if (!pkg) return { ok: false, refused: true, script, output: 'The workspace has no package.json.' };
  const check = validateProfile(pkg, { required: [script] });
  if (!check.ok) return { ok: false, refused: true, script, output: check.problems.join(' ') };
  if ((profile?.networkPolicy ?? 'offline') !== 'offline') return { ok: false, refused: true, script, output: `Network policy "${profile.networkPolicy}" is not available; contained verification runs offline.` };
  const deps = dependencyStatus(repoDir);
  if (deps.status !== 'ready') return { ok: false, blocked: true, script, output: `Verification blocked: ${deps.detail}` };
  const allowed = profileExecutables(pkg, { required: [script] });
  const cmds = approvedCommandLines(pkg, { required: [script] });
  const r = await spawnCaptured('npm', ['run', '--silent', script], { cwd: realpathSync(repoDir), env: offlineEnv(process.env, allowed, cmds), timeoutMs, signal });
  return { ...r, script, command: `npm run ${script}`, usd: 0 };
}

/**
 * Run a sequence (failing gates first, then the full required profile).
 * Stops at the first required failure in each pass; advisory results never fail the run.
 */
export async function runProfile(repoDir, profile, { signal, first = [] } = {}) {
  const results = [];
  const runOne = async (name, required, pass) => {
    const r = await runProfileScript(repoDir, name, profile, { signal });
    results.push({ ...r, required, pass });
    return r.ok;
  };
  const required = profile.required ?? [];
  const targeted = first.filter(n => required.includes(n));
  for (const n of targeted) if (!(await runOne(n, true, 'targeted'))) return summarize(results, false);
  for (const n of required) if (!(await runOne(n, true, 'full'))) return summarize(results, false);
  for (const n of profile.advisory ?? []) await runOne(n, false, 'advisory');
  return summarize(results, true);
}
function summarize(results, passed) {
  const blocked = results.some(r => r.blocked || r.refused);
  return { passed: passed && !blocked, blocked, results, fullProfilePassed: passed && results.filter(r => r.pass === 'full').length > 0 };
}
