import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const EXACT = /^[A-Za-z0-9@][A-Za-z0-9@/._-]*$/;
const PINNED = /^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/;

export async function acquireApprovedDependency(request, approval, acquire) {
  if (request?.networkPolicy !== 'controlled') return { ok: false, error: 'Offline policy does not permit acquisition.' };
  if (!request || request.ecosystem !== 'npm') return { ok: false, error: 'Only the npm ecosystem is enabled.' };
  if (!EXACT.test(request.name || '') || String(request.name).includes('..')) return { ok: false, error: 'Dependency name is invalid.' };
  if (!PINNED.test(request.version || '')) return { ok: false, error: 'An exact pinned version is required.' };
  if (request.registry !== 'registry.npmjs.org') return { ok: false, error: 'Registry is not approved.' };
  if (!approval || !approval.id || approval.requestId !== request.id || approval.approved !== true) return { ok: false, error: 'Matching explicit approval is required.' };
  const result = await acquire({ spec: `${request.name}@${request.version}`, registry: 'https://registry.npmjs.org/' });
  if (!result?.ok || !(result.bytes instanceof Uint8Array)) return { ok: false, error: result?.error || 'Acquisition failed.' };
  if (result.resolvedVersion && result.resolvedVersion !== request.version) return { ok: false, error: 'The registry resolved a different version.' };
  return {
    ok: true, requestId: request.id, approvalId: approval.id, ecosystem: 'npm',
    name: request.name, requestedVersion: request.version, resolvedVersion: result.resolvedVersion || request.version,
    registry: request.registry, source: result.source || 'npm pack', bytes: result.bytes.length,
    sha256: createHash('sha256').update(result.bytes).digest('hex'),
    requestedBy: request.requestedBy, reason: request.reason, at: Date.now(),
  };
}

/** Production acquirer: one exact npm package, one fixed registry, no scripts. */
function runNpm(args, cwd) {
  return new Promise(resolve => {
    const child = spawn('npm', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], shell: false, env: { ...process.env, npm_config_ignore_scripts: 'true' } });
    let out = '';
    const timer = setTimeout(() => child.kill('SIGTERM'), 120_000);
    child.stdout.on('data', c => { out = (out + c).slice(-120000); });
    child.stderr.on('data', c => { out = (out + c).slice(-120000); });
    child.once('close', code => { clearTimeout(timer); resolve({ ok: code === 0, code, output: out.trim() }); });
  });
}

export async function acquireNpmPackage({ spec, registry }, cacheDir, targetDir) {
  mkdirSync(cacheDir, { recursive: true });
  return await new Promise(resolve => {
    const child = spawn('npm', ['pack', spec, '--ignore-scripts', '--json', '--pack-destination', cacheDir, '--registry', registry], {
      stdio: ['ignore', 'pipe', 'pipe'], shell: false,
      env: { ...process.env, npm_config_ignore_scripts: 'true' },
    });
    let out = ''; let err = '';
    const timer = setTimeout(() => child.kill('SIGTERM'), 120_000);
    child.stdout.on('data', c => { out = (out + c).slice(-120000); });
    child.stderr.on('data', c => { err = (err + c).slice(-120000); });
    child.once('close', code => {
      clearTimeout(timer);
      if (code !== 0) return resolve({ ok: false, error: `npm pack failed: ${err.trim() || `exit ${code}`}` });
      try {
        const row = JSON.parse(out)[0];
        const filename = String(row.filename || '');
        if (!/^[A-Za-z0-9@._+-]+\.tgz$/.test(filename)) return resolve({ ok: false, error: 'npm returned an unsafe archive name.' });
        const archivePath = join(cacheDir, filename);
        const bytes = new Uint8Array(readFileSync(archivePath));
        if (!targetDir) return resolve({ ok: true, bytes, resolvedVersion: String(row.version || ''), source: `registry.npmjs.org/${filename}` });
        void runNpm(['install', archivePath, '--ignore-scripts', '--no-save', '--package-lock=false', '--registry', registry], targetDir).then(installed => {
          if (!installed.ok) return resolve({ ok: false, error: `Bounded install failed: ${installed.output || `exit ${installed.code}`}` });
          resolve({ ok: true, bytes, resolvedVersion: String(row.version || ''), source: `registry.npmjs.org/${filename}` });
        });
      } catch { return resolve({ ok: false, error: 'npm returned an unreadable acquisition receipt.' }); }
    });
  });
}
