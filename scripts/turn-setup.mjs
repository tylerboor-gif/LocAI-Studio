// ── scripts/turn-setup.mjs (v6.8.8.4 Gate A4) — Ty installs the Smart Turn model once, for the turn trial ──
//
//   npm run turn:setup
//
// House rule 5: LocAI never downloads a model; Ty runs this himself. One file (about 8 MB) from Hugging Face,
// pipecat-ai/smart-turn-v3 at a pinned revision, into .locai/models/smart-turn/ beside the other local models. Smart Turn
// is BSD 2-clause. Staged in a temporary file and moved into place only when its size is plausible; it prints the
// sha256 so the planner can pin it. Folder 0700, file 0600; .locai/ is git-ignored. Nothing is bundled or committed.
import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TURN_MODEL = Object.freeze({ repo: 'pipecat-ai/smart-turn-v3', revision: 'f766f81d3cfdf7737ac64aad813d91bbfd56bf93', file: 'smart-turn-v3.2-cpu.onnx',
  minBytes: 1_000_000, maxBytes: 60_000_000, licence: 'Smart Turn v3 (Pipecat), BSD 2-clause.' });
export const turnModelDir = (root) => join(root, '.locai', 'models', 'smart-turn');
export const turnModelPath = (root, model = TURN_MODEL) => join(turnModelDir(root), model.file);
export const turnModelUrl = (model = TURN_MODEL) => `https://huggingface.co/${model.repo}/resolve/${model.revision}/${model.file}`;

/** Install the pinned file. Never throws for an expected failure; returns { ok, code?, sha256? }. */
export async function setupTurnModel({ root, fetchImpl = fetch, log = console.log, model = TURN_MODEL } = {}) {
  const dir = turnModelDir(root), path = turnModelPath(root, model);
  mkdirSync(dir, { recursive: true, mode: 0o700 }); chmodSync(dir, 0o700);
  if (existsSync(path)) { log(`Already installed: ${model.file}.`); return { ok: true, code: 'ALREADY_INSTALLED' }; }
  log(`Downloading ${model.file} from ${model.repo} (revision ${model.revision.slice(0, 12)})…`);
  let bytes;
  try {
    const r = await fetchImpl(turnModelUrl(model));
    if (!r.ok) { log(`Hugging Face answered HTTP ${r.status}; nothing was installed.`); return { ok: false, code: `HTTP_${r.status}` }; }
    bytes = Buffer.from(await r.arrayBuffer());
  } catch (e) { log(`The download failed (${String(e?.message ?? e).slice(0, 120)}); nothing was installed.`); return { ok: false, code: 'DOWNLOAD_FAILED' }; }
  if (bytes.length < model.minBytes || bytes.length > model.maxBytes) { log(`The file is ${bytes.length} bytes, not a model of the expected size; nothing was installed.`); return { ok: false, code: 'UNEXPECTED_SIZE' }; }
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const tmp = join(dir, `.staging-${randomBytes(6).toString('hex')}`);
  try { writeFileSync(tmp, bytes, { mode: 0o600 }); renameSync(tmp, path); } finally { rmSync(tmp, { force: true }); }
  log(`Installed ${model.file} (${(bytes.length / 1e6).toFixed(1)} MB, sha256 ${sha256}).`); log(model.licence);
  return { ok: true, code: 'INSTALLED', sha256 };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const r = await setupTurnModel({ root });
  process.exitCode = r.ok ? 0 : 1;
}
