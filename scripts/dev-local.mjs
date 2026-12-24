import {assertLocalExecutionAllowed,beginLocalExecution} from './heal/remote-lane.mjs';
import { ingressDecision, benchInputPath } from './launcher-boundary.mjs';
import { createRemoteTai, remoteDirFor, REMOTE_PORT } from './remote/remote-tai.mjs';
import { createTiaLink } from './remote/tia-link.mjs';
import { CLOUD_PREFS_KEY, readCloudRecord } from './zero-egress.mjs';
import { createTriggers, triggersDirFor } from './tai-store/triggers.mjs';
import { classifyVolume, createShelf, shelfDirFor } from './tai-store/shelf.mjs';
import { guardRequest, readBoundedJson } from './locai-local-services.mjs';
import {createRemoteCoordinator} from './heal/remote-coordinator.mjs';
import {createPublisher} from './github/publisher.mjs';
import {createGitHubMutations} from './github/mutations.mjs';
import {fileJournal} from './github/journal.mjs';
import {createGitHubService,createCommitReader} from './github/service.mjs';
import {createKeychainStore} from './github/credentials.mjs';
import {createGitHubRoutes} from './github/routes.mjs';
import { repoSourceRequest } from './repo-source-route.mjs';
// ── npm run dev ──────────────────────────────────────────────────────────────
// Starts ONE local backend and then Vite. This is now the default launch.
//
// v3.2.6: the answer to "do I always have to start ComfyUI myself" is no. A
// browser cannot spawn a process, so the app itself never will — but this script
// is Node, and Node can. It runs ComfyUI from its own bundled virtualenv rather
// than asking Launch Services to open a desktop app, which is what made the
// earlier attempt unreliable: `open -a` returns immediately whether or not the
// port ever binds, so the script either lied or blocked for five minutes.
//
// Nothing is hardcoded to one machine: COMFY_DIR in .env wins, otherwise the
// usual install locations are checked for a main.py, and if none is found the
// script says so and starts Vite anyway. It never probes the disk beyond those
// named candidates.
//
// `npm run dev:ui` is still pure Vite for when you want an instant restart and
// the backend is already up.
//
// No new dependencies: node's own child_process and http do all of this.

import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, unlinkSync } from 'node:fs';
import { listBenchRunManifests } from './bench-history.mjs';
import { listRepo, buildRepoIndex, searchRepo, readRepo, REPO_INTEL_OPERATIONS } from './repo-intel.mjs';
/* The repository index is rebuilt at most every 30 s (or on explicit refresh), so
   a snapshot id always reflects the tree the evidence came from. */
let REPO_INDEX = null;
function repoIndex(refresh = false) {
  if (refresh || !REPO_INDEX || Date.now() - REPO_INDEX.indexedAt > 30_000) REPO_INDEX = buildRepoIndex(process.cwd());
  return REPO_INDEX;
}
import { createHash, randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { join, resolve, relative, dirname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { approvedMediaTool, decodeWithApprovedTool, cutToWav } from './heal/audioDecoders.mjs';
import { packageCandidate } from './heal/packageCandidate.mjs';
import http from 'node:http';
import {
  ensureWorkspace, listWorkspace, readWorkspaceFile, statWorkspaceFile, writeWorkspaceFile,
  writeWorkspaceBinaryFile, deleteWorkspaceFile, moveWorkspaceFile, runWorkspaceScript,
} from './job-workspace.mjs';
import * as heal from './heal/session.mjs';
import { listBranches } from './github/gitCopy.mjs';
import { refreshIndex, loadIndex, saveIndex, searchIndex, indexSummary } from './heal/repoIndex.mjs';
import { acquireApprovedDependency, acquireNpmPackage } from './dependency-acquire.mjs';

const PORT = 7860;              // Forge / A1111
const COMFY_PORT = 8188;        // ComfyUI

// v3.2.1: Flux is the default local backend, so dev:local brings ComfyUI up
// rather than Forge unless you ask otherwise. Only ONE is started — they would
// otherwise each load a full model into the same unified memory and one gets
// killed. Set LOCAL_BACKEND=forge in .env to flip the default.
const dim = (s) => `\x1b[2m${s}\x1b[0m`;
const bold = (s) => `\x1b[1m${s}\x1b[0m`;

function pingPort(port, path) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path, timeout: 2000 },
      (res) => { res.resume(); resolve(res.statusCode === 200); });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}
const ping = () => pingPort(PORT, '/sdapi/v1/options');
const pingComfyPort = () => pingPort(COMFY_PORT, '/system_stats');

/** Reads a key from .env without adding a dotenv dependency. */
function envValue(key) {
  if (process.env[key]) return process.env[key];
  if (!existsSync('.env')) return null;
  const m = new RegExp(`^${key}\\s*=\\s*(.+)$`, 'm').exec(readFileSync('.env', 'utf8'));
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : null;
}

/** v3.2.2: this NO LONGER LAUNCHES ANYTHING. It reports whether ComfyUI is
 *  answering and gets out of the way.
 *
 *  Launching a desktop app from a dev script means owning its lifecycle, its
 *  startup time and its window state, and we cannot do any of that reliably —
 *  `open -a` returns immediately whether or not the app ever binds the port, so
 *  the script either lies or blocks for five minutes. The app only ever needed
 *  something answering on 8188; how it got there is not its business. */
/** Named candidate locations, in order. Not a disk scan — if yours is somewhere
 *  else, put COMFY_DIR=/path/to/ComfyUI in a .env file beside package.json. */
function findComfy() {
  const configured = envValue('COMFY_DIR');
  const candidates = [
    configured,
    join(homedir(), 'ComfyUI-Installs', 'ComfyUI', 'ComfyUI'),
    join(homedir(), 'ComfyUI'),
    join(homedir(), 'Documents', 'ComfyUI'),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (existsSync(join(dir, 'main.py'))) return dir;
  }
  return null;
}

/** ComfyUI Desktop ships its own virtualenv rather than using system python, so
 *  calling plain python3 fails on a missing torch. Prefer the bundled one. */
function comfyPython(dir) {
  for (const rel of ['.venv/bin/python', 'venv/bin/python', '.venv/bin/python3', 'venv/bin/python3']) {
    const p = join(dir, rel);
    if (existsSync(p)) return p;
  }
  return 'python3';
}

/** Where the MODELS live, which on a Desktop install is not where the program
 *  lives. Named candidates only — no disk scan. COMFY_BASE_DIR in .env wins. */
function findComfyBase(programDir) {
  const configured = envValue('COMFY_BASE_DIR');
  const candidates = [
    configured,
    join(homedir(), 'ComfyUI-Shared'),
    join(homedir(), 'Documents', 'ComfyUI-Shared'),
    programDir,
  ].filter(Boolean);
  for (const dir of candidates) {
    // A real base directory has a models/ folder with something in it.
    if (existsSync(join(dir, 'models', 'diffusion_models'))
      || existsSync(join(dir, 'models', 'checkpoints'))) return dir;
  }
  return null;
}

async function startComfy() {
  if (await pingComfyPort()) {
    console.log(bold('[comfy] already answering on :8188 — leaving it alone'));
    return null;
  }
  const dir = findComfy();
  if (!dir) {
    console.log(bold('[comfy] no ComfyUI install found.'));
    console.log(dim('  Add COMFY_DIR=/path/to/ComfyUI to a .env file beside package.json,'));
    console.log(dim('  or start ComfyUI yourself and press Reconnect on the Backend tab.'));
    return null;
  }
  const py = comfyPython(dir);

  // v3.2.8 FIX — this is why every dropdown emptied out.
  //
  // ComfyUI Desktop keeps its MODELS somewhere other than its program folder and
  // points at them with --base-directory. Launching main.py bare makes ComfyUI
  // look in <programdir>/models, which on a Desktop install is empty — so it
  // reported zero models, zero encoders, and only its built-in 'pixel_space' VAE
  // while every file sat untouched on disk. Nothing had moved; I started the
  // engine without telling it where anything was.
  // v3.2.10.2 — the RIGHT way to add the shared models.
  //
  // v3.2.8 used --base-directory to point ComfyUI at ~/ComfyUI-Shared. That
  // flag does not just relocate models — it relocates the WHOLE data root,
  // including custom_nodes. So ComfyUI started loading custom nodes from the
  // (empty) shared folder my last patch created and stopped loading the real
  // ones in the install. That is why UnetLoaderGGUF and the ReActor nodes went
  // ABSENT and the node count dropped from 837 to 818: the models came back but
  // the custom packs disappeared, taking GGUF and face swap with them.
  //
  // The correct tool is --extra-model-paths-config: it ADDS a models search
  // root without touching custom_nodes, so the install keeps its own nodes AND
  // sees the shared models. We write a tiny YAML for it in the program dir.
  const base = findComfyBase(dir);
  const args = ['main.py', '--port', String(COMFY_PORT)];
  if (base) {
    const yamlPath = join(dir, 'locai-shared-paths.yaml');
    const modelsRoot = join(base, 'models');
    // Minimal extra_model_paths config: one named root, base_path = shared
    // models, and ComfyUI fills in the standard subfolders under it.
    const yaml = [
      'locai_shared:',
      `  base_path: ${modelsRoot}`,
      '  is_default: false',
      '  checkpoints: checkpoints',
      '  diffusion_models: diffusion_models',
      '  unet: diffusion_models',
      '  text_encoders: text_encoders',
      '  clip: text_encoders',
      '  vae: vae',
      '  loras: loras',
      '  controlnet: controlnet',
      '  embeddings: embeddings',
      '  upscale_models: upscale_models',
      '',
    ].join('\n');
    try {
      writeFileSync(yamlPath, yaml);
      args.push('--extra-model-paths-config', yamlPath);
    } catch { /* if we cannot write it, ComfyUI still starts with its own models */ }
  }

  console.log(bold(`[comfy] starting ComfyUI in ${dir}`));
  console.log(dim(`  python: ${py}`));
  if (base) console.log(dim(`  + shared models: ${join(base, 'models')} (added, not replacing)`));
  console.log(dim(`  custom nodes load from the install: ${join(dir, 'custom_nodes')}`));
  console.log(dim('  First boot loads a lot of Python — a minute or two is normal.'));
  const child = spawn(py, args, {
    cwd: dir,
    detached: true,
    // 'inherit' for the same reason as the Forge path: a piped stdout with no
    // reader is what produced BrokenPipeError on every request in v3.1.x.
    stdio: 'inherit',
    env: { ...process.env, PYTORCH_ENABLE_MPS_FALLBACK: '1' },
  });
  child.on('exit', (code) => {
    if (code !== 0 && code !== null) console.log(bold(`[comfy] exited with code ${code}`));
  });
  // Wait for the API rather than guessing. Three minutes is generous but a cold
  // start on a laptop genuinely can take that long.
  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    if (await pingComfyPort()) {
      console.log(bold('[comfy] API is live on :8188'));
      return child;
    }
  }
  console.log(bold('[comfy] did not answer within three minutes — starting the UI anyway.'));
  console.log(dim('  Press Reconnect on the UnComfy Backend tab once it finishes loading.'));
  return child;
}

/** Config over convention: .env first, then the usual places. Never hardcoded. */
function findBackend() {
  let fromEnv = process.env.FORGE_DIR;
  if (!fromEnv && existsSync('.env')) {
    const m = /^FORGE_DIR\s*=\s*(.+)$/m.exec(readFileSync('.env', 'utf8'));
    if (m) fromEnv = m[1].trim().replace(/^["']|["']$/g, '');
  }
  const candidates = [
    fromEnv,
    join(homedir(), 'forge'),
    join(homedir(), 'stable-diffusion-webui-forge'),
    join(homedir(), 'stable-diffusion-webui'),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (existsSync(join(dir, 'webui.sh'))) return dir;
  }
  return null;
}

const MAC_FLAGS = process.platform === 'darwin'
  ? ['--skip-torch-cuda-test', '--upcast-sampling', '--no-half-vae', '--use-cpu', 'interrogate']
  : [];

let backend = null;

function startVite() {
  const vite = spawn('npx', ['vite'], { stdio: 'inherit', shell: false });
  vite.on('exit', (code) => { shutdown(); process.exit(code ?? 0); });
}

function shutdown() {
  tiaLink?.shutdown();
  localServices?.shutdown();
  if (backend && !backend.killed) {
    console.log(dim('\n[backend] stopping…'));
    // detached:true put the child in its own process group, so the negative pid
    // signals the WHOLE group — the shell wrapper and the Python process under
    // it. Signalling only backend.pid kills webui.sh and orphans python, which
    // leaves port 7860 held by something you then have to hunt down with lsof.
    try { process.kill(-backend.pid, 'SIGTERM'); }
    catch { try { backend.kill('SIGTERM'); } catch { /* already gone */ } }
    // If it has not gone in five seconds, stop being polite.
    setTimeout(() => {
      try { process.kill(-backend.pid, 'SIGKILL'); } catch { /* already gone */ }
    }, 5000).unref?.();
  }
}
process.on('SIGINT', () => { shutdown(); process.exit(0); });
process.on('SIGTERM', () => { shutdown(); process.exit(0); });
// v6.8.8.2 A1b: closing the Terminal that runs `npm run dev` sends SIGHUP; quit cleanly so a "LocAI private cloud"
// window's fm serve is stopped with LocAI (node's default on SIGHUP exits without running any of this).
process.on('SIGHUP', () => { shutdown(); process.exit(0); });

/* ── v6.0 — NOTHING LAUNCHES ON `npm run dev`. ────────────────────────────────
   Ty: "npm run dev boots ComfyUI as the default backend. Strip that; the
   launcher is what the unComfy / Forge space triggers." The start code below is
   unchanged; it now runs behind a loopback HTTP endpoint (127.0.0.1:8890) that
   the app calls when you press Launch in that space. The two backends still
   lock each other out: a launch is refused while the other port answers.
   AUTOSTART=comfy|forge in .env restores the old behaviour for anyone who
   wants it. */
import { createServer } from 'node:http';
/* v6.8.3 — guarded local services (Laya Governor worker, TAI speech/xAI broker). */
import { createLocalServices } from './locai-local-services.mjs';
import { nativePreflight } from './native-preflight.mjs';
// v6.8.6.3 Gate D0: tests start the REAL launcher on another loopback port, without Vite (the security contract runs
// against this process, not a copy). Never set in normal use; the Vite proxy targets 8890.
const LAUNCHER_PORT = 8890;
const PACKAGE_VERSION = (() => { try { return String(JSON.parse(readFileSync(join(SELF_ROOT, 'package.json'), 'utf8')).version); } catch { return '0'; } })();
const LISTEN_PORT = /^\d{4,5}$/.test(process.env.LOCAI_LAUNCHER_TEST_PORT ?? '') ? Number(process.env.LOCAI_LAUNCHER_TEST_PORT) : LAUNCHER_PORT;

async function startForge() {
  const dir = findBackend();
  if (!dir) {
    console.log(bold('[backend] not found.'));
    console.log(dim('  Looked in ~/forge, ~/stable-diffusion-webui-forge, ~/stable-diffusion-webui.'));
    console.log(dim('  Set FORGE_DIR=/path/to/install in a .env file, or run setup-forge.command.'));
    console.log(dim('  Starting the UI anyway — the Forge tab will say it is offline.'));
    return null;
  }

  // A launcher written by setup-forge.command already carries the right flags
  // and any --ckpt-dir arguments, so prefer it over reconstructing the command.
  const launcher = join(dir, 'start-forge.command');
  const useLauncher = existsSync(launcher);
  console.log(bold(`[backend] starting ${useLauncher ? 'start-forge.command' : 'webui.sh --api'} in ${dir}`));
  console.log(dim('  First run loads the model — this can take a few minutes.'));

  backend = spawn(
    useLauncher ? launcher : './webui.sh',
    useLauncher ? [] : ['--api', ...MAC_FLAGS],
    {
      cwd: dir,
      detached: true,
      env: { ...process.env, PYTORCH_ENABLE_MPS_FALLBACK: '1' },
      // v3.2 FIX — this was 'pipe', and piping was the whole problem.
      //
      // The backend writes constantly. When this launcher exited (or Vite was
      // Ctrl-C'd) the Python child survived as an orphan because it was in its
      // own process group, and its stdout pipe had no reader left. Every
      // subsequent write then failed with BrokenPipeError [Errno 32], which is
      // exactly the error that consumed most of the v3.1.x debugging — we spent
      // three builds attributing it to the /sdapi/v1/options endpoint when a
      // dead pipe from a previous orphaned run was producing it.
      //
      // 'inherit' hands the backend our own stdout, so there is no pipe to
      // break and no buffer to fill. The cost is that we cannot dim its output
      // any more; that is a fair trade for a class of bug disappearing.
      stdio: 'inherit',
    },
  );

  backend.on('exit', (code) => {
    console.log(bold(`[backend] exited (${code}) — the Forge tab will show offline.`));
    backend = null;
  });

  // Hold Vite until the API actually answers, up to ten minutes.
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    if (!backend) break;
    if (await ping()) {
      console.log(bold('[backend] API is live on :7860'));
      break;
    }
  }
  return backend;
}

/* ── v6.1 — repository access for Hub crews ───────────────────────────────
   The audit (5.4.1) said: a Node process in the repo with an allowlist and the
   write guard mirrored server-side. This is that. The browser never touches
   the disk; the Hub calls these through Vite's /launcher proxy, so it works
   in Chrome and Safari alike. Reads: src/, server/, docs/, scripts/, root
   configs. Writes: same dirs MINUS server/ and the files that decide what may
   be written (the guard cannot guard itself). /verify runs `tsc -b`. */
/* v6.1.1 — ROOTS, NOT ROOT.
   v6.1 could only see the folder the launcher runs in — which is the app's own
   source, the ONE tree where a write hot-reloads the person testing it. Ty
   wants to point a crew at a clone. So the launcher keeps a LIST: root 0 is
   always this folder (`self`, live), and the user adds others by pasting a
   path into the Repository widget. Nothing is probed or guessed: a root exists
   because someone typed it, which is the standing rule about not building for
   one machine.

   New roots arrive READ-ONLY. Writing is a per-root switch the user flips
   deliberately, so a mistyped path cannot be written to before it has been
   looked at. Verify (`tsc -b`) runs only where a tsconfig.json exists and says
   so plainly where it does not. */
const SELF_ROOT = resolve(process.cwd());
const ROOTS_FILE = join(SELF_ROOT, '.hub-roots.json');
const READ_DIRS = ['src', 'server', 'docs', 'scripts'];
const ROOT_FILES = ['package.json', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json', 'vite.config.ts', 'index.html', 'README.md', 'eslint.config.js'];
const NEVER_WRITE = [/^src\/utils\/writeGuard\.ts$/, /^src\/utils\/toolApproval\.ts$/, /^src\/utils\/toolBridge\.ts$/, /^src\/utils\/hub\.ts$/, /^vite\.config\.ts$/, /^scripts\/dev-local\.mjs$/, /^server\//, /^package(-lock)?\.json$/, /\.env/];
const SKIP_DIR = new Set(['node_modules', 'dist', '.git', '.hub-backups']);

/* One list of readable/writable extensions, here and mirrored in the UI copy.
   A binary this cannot turn into text is refused by name rather than handed to
   a model as mojibake. */
const READ_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|css|scss|html|json|md|txt|yml|yaml|toml|sh|py|rb|go|rs|java|kt|swift|c|h|cpp|hpp|cs|php|sql|vue|svelte|env|lock)$/i;
const WRITE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|css|scss|html|json|md|txt|yml|yaml|toml|sh|py|rb|go|rs|java|kt|swift|c|h|cpp|hpp|cs|php|sql|vue|svelte)$/i;

/* v6.6.6.1 — LocAI's own registered repository root is the canonical entrance
   for LocAI building LocAI. It is READ-ONLY SOURCE AUTHORITY for that workflow:
   `healStageRoot` copies it into a contained workspace and workers only ever
   touch the copy. ZIP/folder intake remains fully supported for external
   projects, unregistered repositories, portable source and immutable
   candidate/baseline artifacts — it is simply not required ceremony when LocAI
   is building itself. */
let roots = [{ id: 'self', label: 'LocAI (This Repo)', path: SELF_ROOT, writable: true, self: true }];
try {
  if (existsSync(ROOTS_FILE)) {
    const saved = JSON.parse(readFileSync(ROOTS_FILE, 'utf8'));
    if (Array.isArray(saved)) {
      roots = [roots[0], ...saved
        .filter(r => r && typeof r.path === 'string' && r.path !== SELF_ROOT && existsSync(r.path))
        .map((r, i) => ({ id: r.id || `root${i + 1}`, label: r.label || r.path.split(sep).pop(), path: resolve(r.path), writable: !!r.writable, self: false }))];
    }
  }
} catch (e) { console.warn('[repo] could not read .hub-roots.json:', e.message); }
function saveRoots() {
  try { writeFileSync(ROOTS_FILE, JSON.stringify(roots.filter(r => !r.self), null, 2)); }
  catch (e) { console.warn('[repo] could not save roots:', e.message); }
}
const rootById = (id) => roots.find(r => r.id === (id || 'self')) ?? null;

function repoRel(root, p) {
  const abs = resolve(root.path, String(p || '').replace(/^\/+/, ''));
  const rel = relative(root.path, abs).split(sep).join('/');
  // `..` anywhere means the path climbed out of the root — including via a
  // symlink target, which resolve() has already followed.
  if (!rel || rel.startsWith('..')) return null;
  return rel;
}
function readable(root, rel) {
  if (root.self) return READ_DIRS.some(d => rel === d || rel.startsWith(d + '/')) || ROOT_FILES.includes(rel);
  // A root the user chose deliberately is readable in full, minus the noise
  // directories and dotfiles.
  const parts = rel.split('/');
  if (parts.some(x => SKIP_DIR.has(x) || x.startsWith('.'))) return false;
  return true;
}
function writable(root, rel) {
  if (!root.writable) return `in a read-only root ("${root.label}"). Turn writing on for this root in the Repository panel if you mean it`;
  if (!readable(root, rel)) return root.self
    ? 'outside the allowlist (src/, docs/, scripts/, root configs)'
    : 'a hidden file or inside node_modules/.git/dist';
  if (root.self && NEVER_WRITE.some(re => re.test(rel))) return 'on the never-write list (guards, bridges, the launcher, server/, package files)';
  if (!WRITE_EXT.test(rel)) return 'not a text file type this app will write';
  return null;
}
function walk(root, dir, out, depth = 0) {
  if (depth > 8 || out.length > 4000) return;
  let names = [];
  try { names = readdirSync(dir); } catch { return; }
  for (const name of names) {
    if (SKIP_DIR.has(name) || name.startsWith('.')) continue;
    const abs = join(dir, name);
    let st; try { st = statSync(abs); } catch { continue; }
    if (st.isDirectory()) walk(root, abs, out, depth + 1);
    else out.push({ rel: relative(root.path, abs).split(sep).join('/'), size: st.size });
  }
}
function repoFiles(root, dirRel) {
  const out = [];
  if (dirRel) {
    const abs = resolve(root.path, dirRel);
    if (existsSync(abs)) walk(root, abs, out);
  } else if (root.self) {
    for (const d of READ_DIRS) { const abs = join(root.path, d); if (existsSync(abs)) walk(root, abs, out); }
    for (const f of ROOT_FILES) { const abs = join(root.path, f); if (existsSync(abs)) out.push({ rel: f, size: statSync(abs).size }); }
  } else {
    walk(root, root.path, out);
  }
  return out.filter(f => readable(root, f.rel) && READ_EXT.test(f.rel));
}
/* ── v6.4.3 (§24-§26) — JOB WORKSPACE ROUTE ─────────────────────────────────
   Deliberately SEPARATE from `/repo/*`. The repo bridge writes canonical bytes
   behind a human approval; a Hub job writes only inside its own directory, and
   must not inherit the repo bridge's reach just because both live here. Every
   path is contained by realpath, and scripts are named from an allowlist rather
   than passed as shell text. */
const WORKSPACES_DIR = join(SELF_ROOT, '.locai', 'job-workspaces');

async function workspaceRoute(url, req, json) {
  const sub = url.pathname.slice('/workspace/'.length);
  const readBody = () => new Promise((r) => { let b = ''; req.on('data', c => { b += c; }); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch { r(null); } }); });
  const body = req.method === 'POST' ? await readBody() : {};
  if (req.method === 'POST' && !body) return json(400, { error: 'bad JSON' });
  const jobId = String((req.method === 'POST' ? body.jobId : url.searchParams.get('jobId')) || '');
  const root = ensureWorkspace(WORKSPACES_DIR, jobId);
  if (!root) return json(400, { error: 'A valid jobId is required.' });

  if (sub === 'list') return json(200, listWorkspace(root, String(url.searchParams.get('path') || '.')));
  if (sub === 'read') return json(200, readWorkspaceFile(root, String(url.searchParams.get('path') || '')));
  // §2.10 — existence without pulling the bytes across the bridge.
  if (sub === 'stat') return json(200, statWorkspaceFile(root, String(url.searchParams.get('path') || '')));
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (sub === 'write') return json(200, writeWorkspaceFile(root, body.path, body.content));
  /* Audio derivatives are generic job files, not code-workspace files. This
     route creates the job workspace above even when no repository/code job
     exists, and uses the same containment authority as every other job file. */
  if (sub === 'audio-materialize') {
    const rel = `inputs/audio/${String(body.fileName || '').replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 120)}`;
    if (!/\.wav$/i.test(rel) || rel === 'inputs/audio/.wav') return json(400, { error: 'A .wav file name is required.' });
    let bytes; try { bytes = Buffer.from(String(body.base64 || ''), 'base64'); } catch { return json(400, { error: 'Clip bytes are invalid.' }); }
    if (bytes.length < 44 || bytes.toString('ascii', 0, 4) !== 'RIFF') return json(400, { error: 'Only a WAV derivative may be materialized here.' });
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (body.clipSha256 && body.clipSha256 !== sha256) return json(409, { error: 'The clip bytes do not match the hash the browser computed; nothing was written.' });
    const written = writeWorkspaceBinaryFile(root, rel, bytes);
    if (!written.ok) return json(400, written);
    return json(200, written);
  }
  if (sub === 'audio-cda-materialize') {
    if(heal.remoteLaneOf(heal.codeWorkspace(CODE_WS_DIR,jobId).dir))return json(409,{ok:false,code:'LOCAL_EXECUTION_REFUSED',error:'Remote job cannot load local executable media modules.'});
    const tool = approvedMediaTool(body.format);
    if (!tool) return json(409, { error: `LocAI has no bounded, approved media tool for ${body.format || 'this format'}.` });
    const modDir = join(root, 'node_modules', tool.name);
    if (!existsSync(modDir)) return json(409, { error: `The approved media tool ${tool.name} is not present in this job workspace. Approve and acquire it before materializing.` });
    let mod;
    try {
      const requireFromWorkspace = createRequire(join(root, 'package.json'));
      const entry = requireFromWorkspace.resolve(tool.name);
      mod = await import(pathToFileURL(entry).href);
      if (mod?.default && typeof mod[tool.className] !== 'function' && typeof mod.default[tool.className] === 'function') mod = mod.default;
    } catch (error) {
      return json(409, { error: `The approved media tool ${tool.name} could not be loaded from the job workspace: ${String(error?.message ?? error)}` });
    }
    const srcBytes = Buffer.from(String(body.sourceBase64 || ''), 'base64');
    let pcm;
    try { pcm = await decodeWithApprovedTool(mod, tool, new Uint8Array(srcBytes)); }
    catch (error) { return json(409, { error: String(error?.message ?? error) }); }
    let wav;
    try { wav = cutToWav(pcm, Number(body.startSeconds || 0), Number(body.endSeconds || 0)); }
    catch (error) { return json(409, { error: String(error?.message ?? error) }); }
    const base = String(body.sourceName || 'clip').replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 80) || 'clip';
    const t = sec => { const r = Math.round(sec); return `${String(Math.floor(r / 60)).padStart(2, '0')}m${String(r % 60).padStart(2, '0')}s`; };
    const written = writeWorkspaceBinaryFile(root, `inputs/audio/${base}__${t(Number(body.startSeconds || 0))}-${t(Number(body.endSeconds || 0))}.wav`, wav);
    if (!written.ok) return json(400, written);
    return json(200, {
      ...written, base64: wav.toString('base64'), clipSha256: written.sha256,
      sourceSha256: createHash('sha256').update(srcBytes).digest('hex'),
      sampleRate: pcm.sampleRate, channels: pcm.channels.length,
      tool: { name: tool.name, className: tool.className },
    });
  }
  if (sub === 'delete') return json(200, deleteWorkspaceFile(root, body.path));
  if (sub === 'move') return json(200, moveWorkspaceFile(root, body.from, body.to));
  if (sub === 'run') {
    if(heal.remoteLaneOf(heal.codeWorkspace(CODE_WS_DIR,jobId).dir))return json(409,{ok:false,code:'LOCAL_EXECUTION_REFUSED',error:'Remote job cannot execute in the local job-file workspace.'});
    const ctrl = new AbortController();
    const abort = () => ctrl.abort();
    req.once('aborted', abort);
    const result = await runWorkspaceScript(root, body.script, { signal: ctrl.signal });
    req.removeListener('aborted', abort);
    return json(200, result);
  }
  return json(404, { error: 'Unknown workspace action.' });
}

/* ── v6.6.3 — CONTAINED SELF-HEAL ROUTE ─────────────────────────────────────
   A code job works on a FROZEN COPY under .locai/code-workspaces/<jobId>/.
   The source root is only ever read (to copy it). Scripts run by NAME from an
   owner-approved profile, offline, with a Node network guard. Models reach
   files only through the contained workspace tools. Nothing here writes to a
   registered root. */
/* v6.6.6.1 §10.6 — in-flight Bench runs, keyed by launcher token. */
const BENCH_RUNS = new Map();
const CODE_WS_DIR = join(SELF_ROOT, '.locai', 'code-workspaces');
const INDEX_DIR = join(SELF_ROOT, '.locai', 'repo-index');
const MAX_BODY = 160 * 1024 * 1024;

function readJsonBody(req) {
  return new Promise((done) => {
    const chunks = []; let size = 0; let over = false;
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { over = true; return; } chunks.push(c); });
    req.on('end', () => {
      if (over) return done({ __tooLarge: true });
      try { done(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { done(null); }
    });
  });
}

let githubPublisher = null;
async function healRoute(url, req, res, json) {
  const sub = url.pathname.slice('/heal/'.length);
  const body = req.method === 'POST' ? await readJsonBody(req) : {};
  if (req.method === 'POST' && !body) return json(400, { error: 'bad JSON' });
  if (body?.__tooLarge) return json(413, { error: `Upload exceeds ${MAX_BODY / 1048576} MB.` });
  const jobId = String((req.method === 'POST' ? body.jobId : url.searchParams.get('jobId')) || '');
  const ws = heal.codeWorkspace(CODE_WS_DIR, jobId);
  if (!ws) return json(400, { error: 'A valid jobId is required.' });
  const abortable = () => { const ctrl = new AbortController(); req.once('aborted', () => ctrl.abort()); res.once('close', () => { if (!res.writableEnded) ctrl.abort(); }); return ctrl.signal; };

  if (sub === 'status') return json(200, heal.status(ws));
  if(sub.startsWith('remote-'))return json(403,{ok:false,code:'forbidden',error:'Use the capability-protected GitHub remote-lane route.'});
  if (sub === 'dependency-readiness') return json(200, heal.preflightDependencies(ws));
  /* v6.8.7.5 Gate 6b — the job's pack: what a remote gate would receive, as a folder list. POST saves the owner's
     choice (it only narrows the transfer); nothing leaves the Mac here. */
  if (sub === 'pack') {
    try {
      if (req.method === 'POST') heal.savePackChoice(ws, { touches: body.touches, omit: body.omit, add: body.add });
      return json(200, heal.packView(ws));
    } catch (e) { return json(409, { ok: false, code: e?.code ?? 'PACK_FAILED', error: e?.message ?? String(e) }); }
  }
  /* v6.8.7.5 Gate 7 corrective 2 — the map entries a Lead plans from: purpose lines, exports and tests, never file contents. Read only. */
  if (sub === 'plan-map') {
    try { return json(200, heal.planMapFor(ws, { candidates: body.candidates, text: typeof body.text === 'string' ? body.text.slice(0, 60_000) : '' })); }
    catch (e) { return json(409, { ok: false, code: e?.code ?? 'PLAN_MAP_FAILED', error: e?.message ?? String(e) }); }
  }
  if (sub === 'diff') return json(200, heal.diff(ws));
  if (sub === 'download') {
    const path = heal.candidatePath(ws, String(url.searchParams.get('name') || ''));
    if (!path) return json(404, { error: 'No such candidate.' });
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${path.split(sep).pop()}"`);
    return res.end(readFileSync(path));
  }
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (sub === 'stage') {
    const src = body.source ?? {};
    if (src.kind === 'root') {
      const root = rootById(src.rootId);
      if (!root) return json(404, { error: 'No such repository root.' });
      // Copy the WHOLE buildable tree (minus VCS, deps, build output, caches and
      // credential files). Model visibility inside the copy is the workspace
      // tools' job; the source root itself is never written.
      return json(200, heal.stage(ws, { kind: 'root', path: root.path, rootId: root.id, label: root.label }, { replace: !!body.replace, repository: body.repository === true, branch: typeof body.branch === 'string' && body.branch ? body.branch : null }));   // v6.8.8.12 s2A: `branch` is the one Ty chose; v6.8.8.4 C2: a repository job's copy is its commit
    }
    if (src.kind === 'zip') {
      if (typeof src.base64 !== 'string' || !src.base64) return json(400, { error: 'A ZIP payload is required.' });
      return json(200, heal.stage(ws, { kind: 'zip', buffer: Buffer.from(src.base64, 'base64'), name: String(src.name || 'upload.zip') }, { replace: !!body.replace }));
    }
    return json(400, { error: 'source.kind must be root or zip' });
  }
  if (sub === 'discard') return json(200, heal.discard(ws));
  if (sub === 'profile') return json(200, heal.approveProfile(ws, { required: body.required, advisory: body.advisory, networkPolicy: body.networkPolicy }));
  if (sub === 'prepare') return json(200, await heal.prepare(ws, { signal: abortable() }));
  if (sub === 'tool') return json(200, await heal.tool(ws, String(body.name || ''), body.args ?? {}, { canWrite: body.canWrite === true, taskId: body.taskId, signal: abortable() }));
  if (sub === 'verify') {
    const result = await heal.verify(ws, { first: Array.isArray(body.first) ? body.first.map(String) : [], signal: abortable() });
    if (result.passed && result.publisherReceiptId && githubPublisher) {
      try { result.publication = await githubPublisher.afterVerification(jobId,result.publisherReceiptId); }
      catch (e) { result.publication = { status:'BLOCKED', code:e?.code ?? 'offline', message:'Checkpoint blocked. Inspect publisher status; no baseline or owner checkout was changed.' }; }
    }
    return json(200,result);
  }
  if (sub === 'export') return json(200, heal.exportZip(ws, { version: body.version ? String(body.version) : undefined, repoName: body.repoName ? String(body.repoName) : undefined }));
  /* ── v6.6.6.1 §11 — THE CANDIDATE PACKAGE ──────────────────────────────────
     Orchestration over the EXISTING primitives, not a second packager: the ZIP
     comes from `exportZip`, the diff from `diff`, the version from the
     candidate's own package.json. What is new is the sidecar manifest that binds
     them to the Build Input Receipt, the claim manifest and the final Test Bench
     run, and the refusal to call a partial bundle a package. */
  /* v6.6.6.1 §1.3 — stage a contained copy FROM THE EXACT FAILED CANDIDATE.
     Test Bench qualified a candidate that lives at a path inside this tree; a
     repair job for an externally staged candidate must build its fixed copy
     from that same file rather than from a clean unrelated repository. */
  if (sub === 'stage-path') {
    const abs = resolve(SELF_ROOT, String(body.path || ''));
    if (abs !== SELF_ROOT && !abs.startsWith(SELF_ROOT + sep)) return json(400, { error: 'A candidate must be staged from inside this LocAI tree.' });
    if (!existsSync(abs)) return json(404, { error: `The failed candidate is no longer at ${body.path}. Re-stage it manually to repair this run.` });
    const stat = statSync(abs);
    const staged = stat.isDirectory()
      ? heal.stage(ws, { kind: 'root', path: abs, rootId: 'candidate', label: String(body.label || 'candidate') }, { replace: true })
      : heal.stage(ws, { kind: 'zip', buffer: readFileSync(abs), name: String(body.label || 'candidate.zip') }, { replace: true });
    return json(staged.ok ? 200 : 409, staged);
  }
  if (sub === 'package') {
    /* §5 (recovery) — ONE production packager. The golden fixture calls this
       same function through the heal transport; it no longer keeps a copy. */
    const result = packageCandidate(heal, ws, body, { root: SELF_ROOT });
    return json(result.ok ? 200 : (result.status ?? 400), result);
  }
  return json(404, { error: 'Unknown heal action.' });
}

/** §14 — Prepared Repository for a registered root: persisted, incremental, allowlist-bound. */
function preparedIndex(root) {
  const file = join(INDEX_DIR, `${root.id.replace(/[^A-Za-z0-9_-]/g, '_')}.json`);
  const previous = loadIndex(file);
  const { index, stats } = refreshIndex(root.path, {
    previous: previous && previous.root === root.path ? previous : null,
    id: root.id,
    readable: (rel) => readable(root, rel) && READ_EXT.test(rel),
  });
  if (stats.indexed || stats.removed || !previous) saveIndex(file, index);
  return { index, stats };
}

async function repoRoute(url, req, json) {
  const sub = url.pathname.slice('/repo/'.length);
  const readBody = () => new Promise((r) => { let b = ''; req.on('data', c => { b += c; }); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch { r(null); } }); });
  const root = rootById(url.searchParams.get('root') || (req.method === 'POST' ? null : 'self'));

  if (sub === 'status') {
    return json(200, {
      ok: true,
      root: SELF_ROOT,
      roots: roots.map(r => ({ id: r.id, label: r.label, path: r.path, writable: r.writable, self: !!r.self, live: !!r.self, verify: existsSync(join(r.path, 'tsconfig.json')) })),
    });
  }
  if (sub === 'roots') {
    if (req.method !== 'POST') return json(405, { error: 'POST only' });
    const parsed = await readBody(); if (!parsed) return json(400, { error: 'bad JSON' });
    if (parsed.action === 'add') {
      const path = resolve(String(parsed.path || '').replace(/^~(?=$|\/)/, homedir()).trim());
      if (!path || path === '/' || path === homedir()) return json(400, { error: 'Pick a project folder, not / or your home directory.' });
      if (!existsSync(path)) return json(400, { error: `${path} does not exist on this machine.` });
      if (!statSync(path).isDirectory()) return json(400, { error: `${path} is a file, not a folder.` });
      if (roots.some(r => r.path === path)) return json(409, { error: 'That folder is already a root.' });
      if (roots.length >= 8) return json(409, { error: 'Eight roots is the limit — remove one first.' });
      roots.push({ id: `root${Date.now().toString(36)}`, label: String(parsed.label || path.split(sep).pop()), path, writable: false, self: false });
      saveRoots();
      console.log(bold(`[repo] added root ${path} (read-only)`));
      return json(200, { ok: true, roots: roots.map(r => ({ id: r.id, label: r.label, path: r.path, writable: r.writable, self: !!r.self })) });
    }
    if (parsed.action === 'remove') {
      const r = rootById(parsed.id);
      if (!r || r.self) return json(400, { error: 'That root cannot be removed.' });
      roots = roots.filter(x => x.id !== r.id); saveRoots();
      return json(200, { ok: true, roots: roots.map(x => ({ id: x.id, label: x.label, path: x.path, writable: x.writable, self: !!x.self })) });
    }
    if (parsed.action === 'writable') {
      const r = rootById(parsed.id);
      if (!r) return json(404, { error: 'no such root' });
      r.writable = !!parsed.writable; saveRoots();
      console.log(bold(`[repo] ${r.label} is now ${r.writable ? 'WRITABLE' : 'read-only'}`));
      return json(200, { ok: true, roots: roots.map(x => ({ id: x.id, label: x.label, path: x.path, writable: x.writable, self: !!x.self })) });
    }
    return json(400, { error: 'action must be add, remove or writable' });
  }

  if (!root) return json(404, { error: 'no such root — reopen the Repository panel' });

  /* v6.8.8.12 session 2A (0.4) — the branches a job can be made from. Read only: nothing is fetched, nothing is switched. */
  if (sub === 'branches') return req.method === 'GET' ? json(200, listBranches(root.path)) : json(405, { error: 'GET only' });
  if (sub === 'list') {
    const dir = url.searchParams.get('dir') || '';
    const rel = dir ? repoRel(root, dir) : '';
    if (dir && (rel === null || !readable(root, rel))) return json(403, { error: `${dir} is outside "${root.label}"` });
    const files = repoFiles(root, rel || '');
    if (url.searchParams.get('json') === '1') return json(200, { files, root: root.id });
    return json(200, { text: files.map(f => `${f.rel} (${f.size.toLocaleString()} B)`).join('\n') || '(empty)', count: files.length });
  }
  if (sub === 'search') {
    const q = url.searchParams.get('q') || '';
    if (!q) return json(400, { error: 'q required' });
    let re;
    try { re = url.searchParams.get('regex') === '1' ? new RegExp(q, 'i') : null; } catch (e) { return json(400, { error: `bad regex: ${e.message}` }); }
    const hits = [];
    for (const f of repoFiles(root, '')) {
      if (f.size > 2_000_000) continue;
      let lines;
      try { lines = readFileSync(join(root.path, f.rel), 'utf8').split('\n'); } catch { continue; }
      for (let i = 0; i < lines.length && hits.length < 200; i++) {
        const ln = lines[i];
        if (re ? re.test(ln) : ln.toLowerCase().includes(q.toLowerCase())) hits.push(`${f.rel}:${i + 1}: ${ln.trim().slice(0, 220)}`);
      }
      if (hits.length >= 200) break;
    }
    return json(200, { text: hits.length ? hits.join('\n') + (hits.length >= 200 ? '\n(capped at 200 hits — narrow the query)' : '') : 'no hits', count: hits.length });
  }
  if (sub === 'index-search') {
    const q = url.searchParams.get('q') || '';
    if (!q) return json(400, { error: 'q required' });
    const { index, stats } = preparedIndex(root);
    const { hits } = searchIndex(index, q, { limit: Math.min(20, Number(url.searchParams.get('limit')) || 8) });
    return json(200, { hits, stats, root: root.id });
  }
  if (sub === 'index-summary') {
    const { index, stats } = preparedIndex(root);
    let pkg = null;
    try { pkg = JSON.parse(readFileSync(join(root.path, 'package.json'), 'utf8')); } catch { /* none */ }
    return json(200, { ...indexSummary(index, pkg), stats, root: root.id, label: root.label });
  }
  if (sub === 'read') {
    const rel = repoRel(root, url.searchParams.get('path') || '');
    if (rel === null || !readable(root, rel)) return json(403, { error: 'outside the allowlist' });
    if (!READ_EXT.test(rel)) return json(415, { error: `${rel} is not a text file this app reads` });
    const abs = join(root.path, rel);
    if (!existsSync(abs) || statSync(abs).isDirectory()) return json(404, { error: `${rel} not found` });
    if (url.searchParams.get('raw') === '1') return json(200, { text: readFileSync(abs, 'utf8') });
    const from = Math.max(1, Number(url.searchParams.get('from')) || 1);
    const to = Number(url.searchParams.get('to')) || 0;
    const lines = readFileSync(abs, 'utf8').split('\n');
    const slice = lines.slice(from - 1, to > 0 ? to : Math.min(lines.length, from - 1 + 400));
    const text = slice.map((l, i) => `${String(from + i).padStart(5)}\t${l}`).join('\n');
    const shownTo = from - 1 + slice.length;
    return json(200, {
      text: text + (shownTo < lines.length
        ? `\n… lines ${from}–${shownTo} of ${lines.length}. Continue with repo_read({ path: "${rel}", from: ${shownTo + 1} }).`
        : ''),
      lines: lines.length,
    });
  }
  if (sub === 'can-write') {
    const rel = repoRel(root, url.searchParams.get('path') || '');
    if (rel === null) return json(403, { error: 'outside the repository' });
    const why = writable(root, rel);
    return why ? json(403, { error: `${rel} is ${why}` }) : json(200, { ok: true, path: rel, root: root.id });
  }

  const BACKUPS = join(SELF_ROOT, '.hub-backups');
  const backupOf = (r, rel) => {
    mkdirSync(BACKUPS, { recursive: true });
    const name = `${r.id}~${rel.replace(/\//g, '__')}.${Date.now()}.bak`;
    writeFileSync(join(BACKUPS, name), readFileSync(join(r.path, rel)));
    return name;
  };
  const parseBackup = (name) => {
    const m = name.match(/^(?:([^~]+)~)?(.+)\.(\d+)\.bak$/);
    return m ? { name, rootId: m[1] || 'self', rel: m[2].replace(/__/g, '/'), at: Number(m[3]) } : null;
  };
  const runVerify = (r) => new Promise((done) => {
    try{assertLocalExecutionAllowed(r.path);}catch(e){done({ok:false,code:e.code,output:e.message});return;}
    if (!existsSync(join(r.path, 'tsconfig.json'))) {
      done({ ok: true, output: `No tsconfig.json in "${r.label}" — there is nothing to typecheck here, so the write stands unverified.`, skipped: true });
      return;
    }
    const release=beginLocalExecution();
    const child = spawn('npx', ['tsc', '-b', '--pretty', 'false'], { cwd: r.path, shell: process.platform === 'win32' });
    let buf = '';
    child.stdout.on('data', c => { buf += c; }); child.stderr.on('data', c => { buf += c; });
    child.on('exit', code => {release();done({ ok: code === 0, output: buf.trim() || (code === 0 ? 'tsc -b: no errors' : `exit ${code}`) });});
    child.on('error', e => {release();done({ ok: false, output: `could not run tsc: ${e.message}` });});
  });

  if (sub === 'backups') {
    if (!existsSync(BACKUPS)) return json(200, { backups: [] });
    const list = readdirSync(BACKUPS).map(parseBackup).filter(Boolean)
      .map(b => ({ ...b, size: statSync(join(BACKUPS, b.name)).size, rootLabel: rootById(b.rootId)?.label ?? b.rootId }))
      .sort((a, b) => b.at - a.at);
    return json(200, { backups: list });
  }
  if (sub === 'backup') {
    const name = url.searchParams.get('name') || '';
    if (!parseBackup(name) || !existsSync(join(BACKUPS, name))) return json(404, { error: 'no such backup' });
    return json(200, { text: readFileSync(join(BACKUPS, name), 'utf8') });
  }

  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  const parsed = await readBody(); if (!parsed) return json(400, { error: 'bad JSON' });
  const target = rootById(parsed.root || url.searchParams.get('root') || 'self');
  if (!target) return json(404, { error: 'no such root' });

  if (sub === 'delete') {
    const rel = repoRel(target, parsed.path || '');
    if (rel === null) return json(403, { error: 'outside the repository' });
    const why = writable(target, rel); if (why) return json(403, { error: `${rel} is ${why}` });
    const abs = join(target.path, rel);
    if (!existsSync(abs) || statSync(abs).isDirectory()) return json(404, { error: `${rel} not found` });
    const name = backupOf(target, rel);
    unlinkSync(abs);
    console.log(bold(`[repo] deleted ${rel} → .hub-backups/${name}`));
    return json(200, { ok: true, backup: name });
  }
  if (sub === 'restore') {
    const b = parseBackup(String(parsed.name || ''));
    if (!b || !existsSync(join(BACKUPS, b.name))) return json(404, { error: 'no such backup' });
    const r = rootById(b.rootId) ?? target;
    const why = writable(r, b.rel); if (why) return json(403, { error: `${b.rel} is ${why}` });
    const abs = join(r.path, b.rel);
    if (existsSync(abs)) backupOf(r, b.rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, readFileSync(join(BACKUPS, b.name)));
    console.log(bold(`[repo] restored ${b.rel} from ${b.name}`));
    return json(200, { ok: true, path: b.rel });
  }
  if (sub === 'write' || sub === 'apply') {
    const rel = repoRel(target, parsed.path || '');
    if (rel === null) return json(403, { error: 'outside the repository' });
    const why = writable(target, rel); if (why) return json(403, { error: `${rel} is ${why}` });
    if (typeof parsed.content !== 'string' || !parsed.content) return json(400, { error: 'content required' });
    const abs = join(target.path, rel);
    const existed = existsSync(abs);
    const backup = existed ? backupOf(target, rel) : null;
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, parsed.content);
    console.log(bold(`[repo] wrote ${target.label}:${rel} (${parsed.content.length} chars)`));
    if (sub === 'write') return json(200, { ok: true, path: rel, backup });

    /* v6.1.1 — APPLY = back up, write, typecheck, and PUT IT BACK if the check
       fails. v6.1 left a broken patch on disk and the user staring at a Vite
       error overlay. An approved patch now either compiles or never happened. */
    const v = await runVerify(target);
    if (v.ok) return json(200, { ok: true, path: rel, verify: v.output, rolledBack: false, backup, skipped: !!v.skipped });
    if (backup) writeFileSync(abs, readFileSync(join(BACKUPS, backup)));
    else unlinkSync(abs);
    console.log(bold(`[repo] verify FAILED — ${rel} rolled back`));
    return json(200, { ok: false, path: rel, rolledBack: true, backup, verify: v.output });
  }
  if (sub === 'verify') {
    const out = await runVerify(target);
    console.log(bold(`[repo] verify ${out.ok ? 'PASS' : 'FAIL'}`));
    return json(200, out);
  }
  return json(404, { error: 'unknown repo route' });
}

let localServices = null, remoteTai = null, triggers = null, shelf = null, tiaLink = null;
function startLauncher() {
  const githubCredentials=createKeychainStore();
  const githubService=createGitHubService({credentialStore:githubCredentials,workflowsDir:join(SELF_ROOT,'.github','workflows')});
  const githubMutations=createGitHubMutations({service:githubService,ownerPresence:review=>githubCredentials.approve(review),journal:fileJournal(join(SELF_ROOT,'.locai','github','issue-actions.json'))});
  githubPublisher=createPublisher({service:githubService,ownerPresence:review=>githubCredentials.approvePublish(review),localExecutionActive:()=>heal.localExecutionActive(),laneOf(jobId){const ws=heal.codeWorkspace(CODE_WS_DIR,jobId);const lane=ws&&heal.remoteLaneOf(ws.dir);return lane?.lane==='remote-verified'||lane?.lane==='ci-verified'?lane.lane:null;},journal:fileJournal(join(SELF_ROOT,'.locai','github','publisher.json')),scratchRoot:join(SELF_ROOT,'.locai','github','scratch'),resolveJob(jobId){const ws=heal.codeWorkspace(CODE_WS_DIR,jobId);if(!ws||!existsSync(ws.source))return null;const source=JSON.parse(readFileSync(ws.source,'utf8'));const root=source.rootId?rootById(source.rootId):null;return root?{...ws,root:root.path}:null;}});
  const githubRemote=createRemoteCoordinator({publisher:githubPublisher,resolveJob:jobId=>heal.codeWorkspace(CODE_WS_DIR,jobId)});
  const githubRoutes=createGitHubRoutes({service:githubService,credentialStore:githubCredentials,mutations:githubMutations,publisher:githubPublisher,remote:githubRemote,commits:createCommitReader({repoRoot:SELF_ROOT})});
  localServices = createLocalServices({ selfRoot: SELF_ROOT, envValue, port: LISTEN_PORT, log: (m) => console.log(dim(m)) });
  // v6.8.6.3 Stage 3 Gate G — TAI's triggers (durable records, schedule, missed runs, quiet hours, pending approvals).
  triggers = createTriggers({ dir: process.env.LOCAI_TAI_TRIGGERS_DIR_FOR_TESTS || triggersDirFor(SELF_ROOT), log: (m) => console.log(dim(m)) });
  // v6.8.6.5 Gate 6 — the Shelf: Ty's chosen folders, preview, scan and contained reads (no indexing or network here).
  // v6.8.6.6 Gate 3a: on macOS the folder's volume is classified by LocAI Senses (macOS itself); unknown is refused.
  const sensesVolume = async (path) => { const tai = localServices?.tai ?? await localServices?.taiReady; if (!tai?.native) throw Object.assign(new Error('LocAI Senses unavailable'), { code: 'senses-unavailable' }); await tai.native.ready('senses'); return (await tai.native.supervisor.invoke('senses', 'volume', 'classify', { path }, { deadlineMs: 5000 })).result; };
  shelf = createShelf({ dir: process.env.LOCAI_TAI_SHELF_DIR_FOR_TESTS || shelfDirFor(SELF_ROOT), log: (m) => console.log(dim(m)),
    volumeCheck: (real) => classifyVolume(real, { senses: process.platform === 'darwin' ? sensesVolume : null }) });
  // v6.8.6.3 Gate D — Remote TAI: its own loopback listener (8891), only while the owner has Remote access on.
  // v6.8.8.13 s4 (Gate A) — TIA Link: the one live line to her, for this Mac's windows (here, /tai/link/v1) and paired phones (8891, /link/v1).
  const remoteDir = process.env.LOCAI_TAI_REMOTE_DIR_FOR_TESTS || remoteDirFor(SELF_ROOT), egress = () => localServices.egressWhy();
  tiaLink = createTiaLink({ dir: remoteDir, version: PACKAGE_VERSION, log: (m) => console.log(dim(m)), egress, home: localServices.home.link,
    guard: (req) => { const g = ingressDecision(req, { port: LISTEN_PORT }); return g.ok ? guardRequest(req) : g; },
    setZeroEgress: async () => { const tai = await localServices.taiReady, r = readCloudRecord(tai.prefs()[CLOUD_PREFS_KEY]); tai.setPref(CLOUD_PREFS_KEY, JSON.stringify({ ...(r.state === 'ok' ? r.value : {}), zeroEgress: true })); },
    invokeVoice: async (op, args) => { const tai = await localServices.taiReady; await tai.native.ready('voice'); return (await tai.native.supervisor.invoke('voice', 'voice', op, args, { deadlineMs: op === 'remoteAudioStart' ? 15_000 : 5000 })).result; },
    shelf: { folders: () => shelf.status().folders.filter((f) => f.state === 'active').map((f) => ({ id: f.id, name: f.label })), scan: (id) => shelf.scan(id), read: (id, rel) => shelf.read(id, rel) },
    activity: async ({ kind, name, device }) => { const tai = await localServices.taiReady; tai.activity().append({ id: `act-link-${randomUUID()}`, capabilityId: `link.${kind}.open`, title: kind === 'run' ? 'Showed a finished result on your phone' : 'Opened a file on your phone', method: 'tia-link', effect: 'send', status: 'ran', reason: '', why: { origin: `remote:${device}`, requestedBy: 'owner-intent' }, inputs: name }); } });
  localServices.home.onLink(({ type, body, ended }) => (ended ? tiaLink.homeEnded() : tiaLink.fromHome(type, body)));
  void localServices.taiReady.then((tai) => tai.onPrefChange((key, value) => tiaLink.prefChanged(key, value))).catch(() => undefined);
  remoteTai = createRemoteTai({ triggers, link: tiaLink, egress, dir: remoteDir, port: /^\d{4,5}$/.test(process.env.LOCAI_REMOTE_TEST_PORT ?? '') ? Number(process.env.LOCAI_REMOTE_TEST_PORT) : REMOTE_PORT,
    activity: async () => { const tai = localServices?.tai ?? await localServices?.taiReady; return tai?.activity().list({ limit: 30 }) ?? []; }, log: (m) => console.log(dim(m)) });
  // v6.8.8.2 Gate A: Apple's private cloud through macOS 27's own `fm serve`, supervised while LocAI runs (LOCAI_PCC_SERVE=off
  // leaves it alone). On a Mac without `fm` it reports "missing" and the "TAI Cloud" shortcut lane stays as it was.
  if (process.platform === 'darwin' && envValue('LOCAI_PCC_SERVE') !== 'off') void localServices.taiReady.then(tai => tai.pcc.start()).catch(e => console.error('fm serve supervision failed to start:', e.message));
  if (process.platform === 'darwin') void localServices.taiReady
    .then(tai => nativePreflight({ selfRoot: SELF_ROOT, build: () => tai.native.build(), log: m => console.log(dim(m)) }))
    .catch(e => console.error('Native startup build failed:', e.message));
  else console.log(dim('Native macOS compilation unsupported here; not executed.'));
  const answer = async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const json = (code, body) => { res.statusCode = code; res.end(JSON.stringify(body)); };
    let url; try { url = new URL(req.url || '/', 'http://127.0.0.1'); } catch { return json(400, { error: 'Bad request.' }); }
    // v6.8.6.3 Stage 2 Gate D0 (audit A02): one ingress boundary before EVERY route (scripts/launcher-boundary.mjs).
    const gate = ingressDecision(req, { port: LISTEN_PORT });
    if (!gate.ok) return json(gate.code, { error: gate.error, boundary: gate.reason });
    if (await githubRoutes.handle(url, req, json)) return;
    if (url.pathname === '/status') {
      return json(200, { comfy: await pingComfyPort(), forge: await ping(), launching: !!backend, repo: true });
    }
    if (tiaLink.handleLocal(url, req, json)) return;   // v6.8.8.13 s4: TIA Link's ticket, status and composer contract
    if (await remoteTai.handleLocal(url, req, json, readBoundedJson)) return;   // v6.8.6.3 Gate D: owner controls + the Mac relay
    if (await triggers.handleLocal(url, req, json, readBoundedJson)) return;   // v6.8.6.3 Stage 3 Gate G: triggers + their runner
    if (await shelf.handleLocal(url, req, json, readBoundedJson)) return;   // v6.8.6.5 Gate 6: the Shelf
    if (await localServices.handle(url, req, json, res)) return;   // v6.8.3 guarded /governor/* and /tai/*
    if (url.pathname.startsWith('/source/')) {
      const body=req.method==='POST'?await readJsonBody(req):{};
      const reply=repoSourceRequest(url.pathname,req.method,body,repoIndex());
      return json(reply.status,reply.body);
    }
    if (url.pathname.startsWith('/repo/')) return repoRoute(url, req, json);   // v6.1
    if (url.pathname.startsWith('/heal/')) return healRoute(url, req, res, json);   // v6.6.3
    if (url.pathname.startsWith('/workspace/')) return workspaceRoute(url, req, json);   // v6.4.3 §24-26
    if (url.pathname === '/bench/intake' && req.method === 'POST') {
      const body = await readJsonBody(req);
      if (!body || body.__tooLarge) return json(body?.__tooLarge ? 413 : 400, { error: 'Bad or oversized Bench input.' });
      const role = String(body.role || '');
      /* v6.6.6.1 §10.5 — CANDIDATE IS A FIRST-CLASS STAGED INPUT.
         The bench used to accept only a baseline and a plan, and the candidate
         was hard-coded to the current working tree. A qualification harness
         that can only ever qualify itself cannot qualify a repair candidate, a
         colleague's build, or the ZIP the last job produced. */
      if (!['baseline', 'build-plan', 'build-plan-addendum', 'candidate'].includes(role)) return json(400, { error: 'Only baseline, build-plan, build-plan-addendum and candidate files may be staged.' });
      const name = String(body.name || '').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-120);
      if (!name) return json(400, { error: 'A filename is required.' });
      let bytes;
      try { bytes = Buffer.from(String(body.base64 || ''), 'base64'); } catch { return json(400, { error: 'Input bytes are invalid.' }); }
      if (!bytes.length || bytes.length > 120 * 1024 * 1024) return json(400, { error: 'Bench input must be between 1 byte and 120 MB.' });
      const dir = join(SELF_ROOT, '.locai', 'bench-inputs'); mkdirSync(dir, { recursive: true });
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      const path = join(dir, `${role}-${sha256.slice(0, 16)}-${name}`); writeFileSync(path, bytes);
      return json(200, { ok: true, path: relative(SELF_ROOT, path), name, bytes: bytes.length, sha256 });
    }
    if (url.pathname === '/dependency/acquire' && req.method === 'POST') {
      const body = await readJsonBody(req);
      if (!body || body.__tooLarge) return json(400, { error: 'Bad dependency request.' });
      const request = body.request; const approval = body.approval;
      const jobId = String(body.jobId || '');
      const target = body.workspaceKind === 'job'
        ? ensureWorkspace(WORKSPACES_DIR, jobId)
        : heal.codeWorkspace(CODE_WS_DIR, jobId)?.repo;
      if (!target || (body.workspaceKind !== 'job' && !existsSync(target))) return json(400, { error: body.workspaceKind === 'job' ? 'A valid job workspace is required.' : 'A staged contained code workspace is required.' });
      const receipt = await acquireApprovedDependency(request, approval, args => acquireNpmPackage(args, join(SELF_ROOT, '.locai', 'dependency-cache'), target));
      if (!receipt.ok) return json(403, receipt);
      const safeId = String(receipt.requestId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
      if (!safeId) return json(400, { error: 'Dependency request ID is invalid.' });
      const dir = join(SELF_ROOT, '.locai', 'dependency-receipts'); mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${safeId}.json`), JSON.stringify(receipt, null, 2));
      return json(200, receipt);
    }
    /* ── v6.6.6.1 §10.6 — A RUN HAS A LIFECYCLE, NOT A RETURN VALUE ────────
       This route used to block until the bench finished and then hand back a
       manifest. A full release profile takes minutes: the browser had one
       pending fetch, no run id, no progress, and no way to tell "still running"
       from "the launcher died". Reload the page and the run became invisible
       while still executing — fire-and-forget qualification.

       Now: starting a run returns a token immediately, and the run is tracked
       here until it settles. `/bench/status` reports running / done / failed
       and, when it is done, the immutable manifest the run wrote. */
    if (url.pathname === '/bench/run' && req.method === 'POST') {
      const body = await readJsonBody(req);
      if (!body || body.__tooLarge) return json(400, { error: 'bad JSON' });
      const allowed = new Set(['core', 'hub', 'interact', 'wire', 'plan', 'ui', 'artifact']);
      const lanes = Array.isArray(body.lanes) ? body.lanes.map(String).filter(x => allowed.has(x)) : [];
      if (!lanes.length) return json(400, { error: 'Select at least one known lane.' });
      const inside = (value, fallback = '') => {
        if (!value && !fallback) return '';
        const abs = resolve(SELF_ROOT, String(value || fallback));
        return abs === SELF_ROOT || abs.startsWith(SELF_ROOT + sep) ? abs : null;
      };
      const baseline = inside(body.baseline);
      const plan = inside(body.plan);
      const candidate = inside(body.candidate, '.');
      if (baseline === null || plan === null || candidate === null) return json(400, { error: 'Bench inputs must stay inside this LocAI tree.' });
      try{assertLocalExecutionAllowed(candidate);if(baseline)assertLocalExecutionAllowed(baseline);}catch(e){return json(409,{ok:false,code:e.code,error:e.message});}
      const args = ['scripts/bench-run.mjs', '--profile', String(body.profile || 'full-release'), '--lanes', lanes.join(','), '--candidate', candidate];
      if (baseline) args.push('--baseline', baseline);
      if (plan) args.push('--plan', plan);
      /* v6.6.6.8 TB-04 — ordered corrective addenda, each kept inside the tree. */
      const addenda = Array.isArray(body.addenda) ? body.addenda.map(a => inside(a)) : [];
      if (addenda.some(a => a === null)) return json(400, { error: 'Bench addenda must stay inside this LocAI tree.' });
      for (const a of addenda) if (a) args.push('--addendum', a);

      const dir = join(SELF_ROOT, 'docs/qualification/runs');
      const before = new Set(existsSync(dir) ? readdirSync(dir) : []);
      const token = `bench_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const record = {
        token, state: 'running', startedAt: Date.now(), profile: String(body.profile || 'full-release'),
        lanes, candidate: relative(SELF_ROOT, candidate) || '.', output: '', exitCode: null, manifest: null, runId: null,
      };
      BENCH_RUNS.set(token, record);
      /* Bounded memory: the browser reads a run once and it can age out. */
      if (BENCH_RUNS.size > 24) {
        const oldest = [...BENCH_RUNS.entries()].sort((a, b) => a[1].startedAt - b[1].startedAt)[0];
        if (oldest && oldest[1].state !== 'running') BENCH_RUNS.delete(oldest[0]);
      }

      const child = spawn(process.execPath, args, { cwd: SELF_ROOT, env: { ...process.env, NO_NETWORK: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
      const append = c => { record.output = (record.output + c).slice(-120000); };
      child.stdout.on('data', append); child.stderr.on('data', append);
      child.once('close', code => {
        record.exitCode = code ?? 1;
        const created = existsSync(dir) ? readdirSync(dir).filter(n => n.endsWith('.json') && !before.has(n)).sort() : [];
        const latest = created.at(-1);
        try { record.manifest = latest ? JSON.parse(readFileSync(join(dir, latest), 'utf8')) : null; } catch { record.manifest = null; }
        record.runId = record.manifest?.runId ?? (latest ? latest.replace(/\.json$/, '') : null);
        record.finishedAt = Date.now();
        /* A run that produced an immutable manifest COMPLETED, even when its
           gate refused: "the gate said FAIL" and "the run did not happen" are
           different facts and the UI must be able to tell them apart. */
        record.state = record.manifest ? 'done' : 'failed';
      });
      child.once('error', error => {
        record.state = 'failed'; record.exitCode = 1;
        record.output = `${record.output}\n${String(error)}`;
        record.finishedAt = Date.now();
      });
      return json(202, { started: true, token, startedAt: record.startedAt });
    }
    /* v6.6.6.1 §2 — read a file the Bench recorded as an input, so the browser
       can freeze a real plan receipt for a repair of an EXTERNAL candidate.
       Path-confined to this tree; read-only; text only. */
    /* v6.6.6.1 §3 — freeze a baseline candidate into an IMMUTABLE snapshot.
       A baseline that points at `.` or a working directory can be edited after
       promotion, leaving the stored SHA describing something that no longer
       exists. Promotion therefore writes a content-addressed archive into
       `.locai/baselines/` and the baseline references THAT. */
    if (url.pathname === '/bench/freeze-baseline' && req.method === 'POST') {
      const body = await readJsonBody(req);
      if (!body || body.__tooLarge) return json(400, { error: 'bad JSON' });
      const abs = resolve(SELF_ROOT, String(body.path || ''));
      if (abs !== SELF_ROOT && !abs.startsWith(SELF_ROOT + sep)) return json(400, { error: 'A baseline must be frozen from inside this LocAI tree.' });
      if (!existsSync(abs)) return json(404, { error: `Nothing to freeze at ${body.path}.` });
      const dir = join(SELF_ROOT, '.locai', 'baselines');
      mkdirSync(dir, { recursive: true });
      let bytes;
      if (statSync(abs).isDirectory()) {
        /* §2 (audit) — VERIFY BEFORE FREEZING. A directory candidate may have
           moved since it was nominated; archiving it blindly would mint an
           immutable snapshot of something the nomination never described. The
           live tree's candidate fingerprint must still equal the nominated SHA
           or the freeze is refused. */
        const { candidateIdentity, writeCandidateArchive } = await import('./release-package.mjs');
        const expected = String(body.expectedSha256 || '');
        if (expected) {
          let live;
          try { live = candidateIdentity(abs); } catch (error) { return json(409, { error: `The candidate could not be fingerprinted: ${String(error?.message ?? error)}` }); }
          if (live.sha256 !== expected) {
            return json(409, { error: `That candidate has changed since it was nominated (${expected.slice(0, 12)} → ${live.sha256.slice(0, 12)}). Nothing was frozen; re-qualify and nominate the current tree.` });
          }
        }
        const tmp = join(dir, `.staging-${Date.now().toString(36)}.zip`);
        /* Archive only. A baseline freeze is not a release, so it does not need
           — and must not require — a promoted qualification manifest. */
        try { writeCandidateArchive(abs, tmp); }
        catch (error) { return json(409, { error: `The baseline could not be archived: ${String(error?.message ?? error)}` }); }
        if (!existsSync(tmp)) return json(409, { error: 'The baseline could not be archived.' });
        bytes = readFileSync(tmp); unlinkSync(tmp);
      } else {
        bytes = readFileSync(abs);
      }
      const sha = createHash('sha256').update(bytes).digest('hex');
      const name = `baseline-${String(body.label || 'candidate').replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 60)}-${sha.slice(0, 12)}.zip`;
      const out = join(dir, name);
      /* Content-addressed: the same bytes always land on the same immutable
         file, and an existing snapshot is never rewritten. */
      if (!existsSync(out)) writeFileSync(out, bytes);
      return json(200, { ok: true, path: relative(SELF_ROOT, out), archiveSha256: sha, bytes: bytes.length });
    }
    if (url.pathname === '/bench/input' && req.method === 'GET') {
      // Gate D0: approved inputs only (staged Bench inputs, build-contract documents); was any text file in the tree.
      const allowed = benchInputPath(SELF_ROOT, url.searchParams.get('path'));
      if (!allowed.ok) return json(allowed.code, { error: allowed.error });
      return json(200, { ok: true, text: readFileSync(allowed.path, 'utf8') });
    }
    if (url.pathname === '/bench/status' && req.method === 'GET') {
      const token = String(url.searchParams.get('token') || '');
      const record = BENCH_RUNS.get(token);
      if (!record) return json(404, { error: 'That Bench run is not known to this launcher.' });
      return json(200, {
        token: record.token, state: record.state, startedAt: record.startedAt, finishedAt: record.finishedAt ?? null,
        profile: record.profile, lanes: record.lanes, candidate: record.candidate,
        exitCode: record.exitCode, runId: record.runId,
        manifest: record.state === 'done' ? record.manifest : null,
        output: record.output.slice(-20000),
      });
    }
    /* v6.6.6.9 G4 — DURABLE run history: the immutable qualification manifests on
       disk are the authority, so reload/restart never makes an owner run vanish. */
    /* v6.6.6.9 WS-B — READ-ONLY Repository Intelligence. status / search / read
       only: there is no write, patch, run or package route for thinking surfaces. */
    if (url.pathname === '/repo/status' && req.method === 'GET') {
      const idx = repoIndex();
      return json(200, { snapshot: idx.snapshot, indexedAt: idx.indexedAt, files: idx.files.size, readOnly: true, operations: REPO_INTEL_OPERATIONS });
    }
    if ((url.pathname === '/repo/search' || url.pathname === '/repo/read' || url.pathname === '/repo/list') && req.method === 'POST') {
      const body = (await readJsonBody(req)) ?? {};
      const idx = repoIndex(body.refresh === true);
      if (url.pathname === '/repo/list') return json(200,listRepo(idx,String(body.path??'')));
      if (url.pathname === '/repo/search') return json(200, searchRepo(idx, String(body.query ?? '').slice(0, 500), { scope:String(body.scope??''), k: Math.min(8, Number(body.k) || 6), lineBudget: Math.min(400, Number(body.lineBudget) || 320) }));
      const r = readRepo(idx, body.path, Number(body.start) || 1, Number(body.end) || 120);
      return json(r.error ? 404 : 200, r);
    }
    if (url.pathname === '/bench/runs' && req.method === 'GET') {
      return json(200, { runs: listBenchRunManifests(join(SELF_ROOT, 'docs', 'qualification', 'runs')) });
    }
    if (req.method !== 'POST') return json(405, { error: 'POST only' });
    if (url.pathname === '/launch/comfy') {
      if (await ping()) return json(409, { error: 'Forge is up on :7860. Unload it first — two local backends will exhaust unified memory.' });
      if (await pingComfyPort()) return json(200, { ok: true, already: true });
      if (backend) return json(409, { error: 'A backend is already starting.' });
      void startComfy().then(b => { backend = b; });
      return json(202, { ok: true, starting: 'comfy' });
    }
    if (url.pathname === '/launch/forge') {
      if (await pingComfyPort()) return json(409, { error: 'ComfyUI is up on :8188. Unload it first — two local backends will exhaust unified memory.' });
      if (await ping()) return json(200, { ok: true, already: true });
      if (backend) return json(409, { error: 'A backend is already starting.' });
      void startForge();
      return json(202, { ok: true, starting: 'forge' });
    }
    if (url.pathname === '/stop') {
      shutdown(); backend = null;
      return json(200, { ok: true });
    }
    json(404, { error: 'unknown' });
  };
  /* v6.8.8.13 s4. Cause: a request whose address cannot be read (`GET //`) threw before any check of who asked, and one unanswered throw ends the
     launcher, so an image tag on any web page could end it. One request that goes wrong is answered as that, and only that. */
  const server = createServer((req, res) => { answer(req, res).catch((e) => { console.error('[launcher] a request failed:', e?.message ?? e); try { if (!res.headersSent) res.statusCode = 500; res.end(JSON.stringify({ error: 'The launcher could not do that.' })); } catch { /* gone */ } }); });
  server.on('upgrade', (req, socket, head) => { try { tiaLink.handleLocalUpgrade(req, socket, head); } catch (e) { console.error('TIA Link opening failed:', e?.message ?? e); socket.destroy(); } });   // v6.8.8.13 s4: the only WebSocket here
  server.listen(LISTEN_PORT, '127.0.0.1', () => {
    console.log(dim(`[launcher] listening on 127.0.0.1:${LISTEN_PORT} — local backends are available on demand`));
    // v6.8.8.13 s3 (Gate A2): TIA Home starts here once no LocAI window has TIA. A test's own launcher starts it only when it says so.
    if (!process.env.LOCAI_LAUNCHER_TEST_PORT || envValue('LOCAI_TAI_HOME') === 'on') localServices.home.watch();
  });
}

async function main() {
  const auto = (envValue('AUTOSTART') || '').toLowerCase();
  startLauncher();
  if (process.env.LOCAI_LAUNCHER_TEST_PORT && process.env.LOCAI_LAUNCHER_ONLY === '1') return;   // Gate D0 tests: launcher only
  if (auto === 'comfy') backend = await startComfy();
  else if (auto === 'forge') await startForge();
  startVite();
}

void main();
