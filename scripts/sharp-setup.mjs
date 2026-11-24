// ── scripts/sharp-setup.mjs (v6.8.8.1 Gate A) — Ty installs SHARP's Core ML model once ──
//
//   node scripts/sharp-setup.mjs
//
// House rule 5: LocAI never downloads a model; Ty runs this himself. It installs the pinned package
// (scripts/tai-native/sharp-model.mjs) into .locai/models/sharp/sharp.mlpackage:
//   1. already installed at this revision with every file's sha256 right → nothing to do;
//   2. ~/sharp-test/sharp.mlpackage (Ty's own earlier test) with every file's sha256 right → copied from there;
//   3. otherwise downloaded from Hugging Face at the pinned revision (about 2.7 GB), each file's sha256 checked.
// Files are staged in a temporary folder and moved into place only when every hash matched; a mismatch leaves nothing
// behind. It prints the size and the licence line. Folders 0700, files 0600; .locai/ is git-ignored.
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync, writeFileSync, chmodSync, copyFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { SHARP_MODEL, sharpModelDirFor, sharpPackageFor, sharpRecordFor } from './tai-native/sharp-model.mjs';

const gb = (bytes) => `${(bytes / 1e9).toFixed(2)} GB`;

/** sha256 of a file, streamed. */
export async function fileSha256(path) {
  const h = createHash('sha256');
  await pipeline(createReadStream(path), async function* (src) { for await (const chunk of src) h.update(chunk); });
  return h.digest('hex');
}

/** Whether every pinned file in `pkg` has its size and sha256. Returns the first file that does not, or null. */
export async function packageMismatch(pkg, model = SHARP_MODEL) {
  for (const f of model.files) {
    const p = join(pkg, f.path);
    if (!existsSync(p)) return { path: f.path, why: 'missing' };
    if ((await fileSha256(p)) !== f.sha256) return { path: f.path, why: 'sha256' };
  }
  return null;
}

export const sharpFileUrl = (model, path) => `https://huggingface.co/${model.repo}/resolve/${model.revision}/${model.package}/${path}`;

/** Install the pinned model. Never throws for an expected failure; returns { ok, source, code?, message? }. */
export async function setupSharp({ selfRoot, home = homedir(), fetchImpl = fetch, log = console.log, model = SHARP_MODEL } = {}) {
  const total = model.files.reduce((n, f) => n + f.bytes, 0);
  const pkg = sharpPackageFor(selfRoot, model), dir = sharpModelDirFor(selfRoot);
  mkdirSync(dir, { recursive: true, mode: 0o700 }); chmodSync(dir, 0o700);
  log(`SHARP (${model.repo} at ${model.revision.slice(0, 12)}), ${gb(total)}.`);
  if (existsSync(pkg)) {
    log('Checking the installed model…');
    if (!(await packageMismatch(pkg, model))) {
      writeRecord(selfRoot, model, 'already-installed');
      log('Already installed.'); log(model.licence);
      return { ok: true, source: 'already-installed' };
    }
  }
  const staging = join(dir, `.staging-${randomBytes(6).toString('hex')}`), staged = join(staging, model.package);
  try {
    const local = join(home, 'sharp-test', model.package);
    let source = 'downloaded', useLocal = false;
    if (existsSync(local)) {
      log('Checking ~/sharp-test/sharp.mlpackage…');
      useLocal = !(await packageMismatch(local, model));
      if (!useLocal) log('~/sharp-test does not match the pinned files; downloading instead.');
    }
    if (useLocal) {
      for (const f of model.files) { const to = join(staged, f.path); mkdirSync(dirname(to), { recursive: true, mode: 0o700 }); copyFileSync(join(local, f.path), to); chmodSync(to, 0o600); }
      source = 'copied';
      log('Copied from ~/sharp-test (every file matched).');
    } else {
      for (const f of model.files) {
        const to = join(staged, f.path);
        mkdirSync(dirname(to), { recursive: true, mode: 0o700 });
        log(`Downloading ${f.path} (${gb(f.bytes)})…`);
        const r = await fetchImpl(sharpFileUrl(model, f.path), { redirect: 'follow' });
        if (!r.ok || !r.body) return { ok: false, code: 'download-failed', message: `Hugging Face answered ${r.status} for ${f.path}. Nothing was installed.` };
        const h = createHash('sha256'); let bytes = 0;
        await pipeline(Readable.fromWeb(r.body), async function* (src) { for await (const chunk of src) { h.update(chunk); bytes += chunk.length; yield chunk; } }, createWriteStream(to, { mode: 0o600 }));
        if (bytes !== f.bytes || h.digest('hex') !== f.sha256) return { ok: false, code: 'hash-mismatch', message: `${f.path} did not match its pinned sha256. Nothing was installed.` };
      }
    }
    // Every file matched: swap it in.
    rmSync(pkg, { recursive: true, force: true });
    renameSync(staged, pkg);
    writeRecord(selfRoot, model, source);
    log(`Installed in .locai/models/sharp (${gb(total)}).`); log(model.licence);
    return { ok: true, source };
  } catch (e) {
    return { ok: false, code: 'setup-failed', message: `${String(e?.message ?? e)}. Nothing was installed.` };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

function writeRecord(selfRoot, model, source) {
  const p = sharpRecordFor(selfRoot);
  writeFileSync(p, JSON.stringify({ repo: model.repo, revision: model.revision, files: model.files, source, installedAt: new Date().toISOString() }, null, 2) + '\n', { mode: 0o600 });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const selfRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
  const r = await setupSharp({ selfRoot });
  if (!r.ok) { console.error(r.message); process.exit(1); }
}
