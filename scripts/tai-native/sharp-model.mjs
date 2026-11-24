// ── scripts/tai-native/sharp-model.mjs (v6.8.8.1 Gate A) — the one SHARP model LocAI uses, pinned ──
//
// Apple's SHARP (single picture → 3D Gaussians) as the Core ML package pearsonkyle/Sharp-coreml, at one Hugging Face
// revision, every file's size and sha256 fixed here. Ty installs it himself with `node scripts/sharp-setup.mjs`
// (house rule 5): LocAI never downloads it. It lives in .locai/models/sharp/ (git-ignored) and is never bundled,
// committed or redistributed. The weights are under Apple's Machine Learning Research Model licence: research use only,
// not commercial; LocAI is Ty's private tool.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const SHARP_MODEL = Object.freeze({
  repo: 'pearsonkyle/Sharp-coreml',
  revision: '027bd3d77c7036746beabaa26d210d5ab467b85e',
  package: 'sharp.mlpackage',
  // Sizes and sha256 from the Hugging Face API at that revision (LFS ids for the two large files; Manifest.json hashed
  // from the file itself).
  files: Object.freeze([
    Object.freeze({ path: 'Manifest.json', bytes: 617, sha256: 'e069711f53e3e1eff7e0df9d2b6b8a220c28d258448bfa418e8fc115c4ddf469' }),
    Object.freeze({ path: 'Data/com.apple.CoreML/model.mlmodel', bytes: 938769, sha256: '6e2b156a2a72ad6f86da86b9100b13007b0d343bbd654fba8d65bee66553f2f1' }),
    Object.freeze({ path: 'Data/com.apple.CoreML/weights/weight.bin', bytes: 2672576384, sha256: 'b9b2b162a556856468c4602aa50676ccbf638b7eb714e807e403d6ac0fa99bce' }),
  ]),
  licence: "SHARP's weights are under Apple's Machine Learning Research Model licence: research use only, not commercial. They stay on this Mac; LocAI never bundles, commits or shares them.",
});
export const SHARP_SETUP_COMMAND = 'node scripts/sharp-setup.mjs';
/** The compiled model's cache name follows the revision, so a new pin never loads an old compile. */
export const sharpModelKey = (model = SHARP_MODEL) => model.revision.slice(0, 12);

export const sharpModelDirFor = (selfRoot) => join(selfRoot, '.locai', 'models', 'sharp');
export const sharpPackageFor = (selfRoot, model = SHARP_MODEL) => join(sharpModelDirFor(selfRoot), model.package);
export const sharpCacheFor = (selfRoot) => join(sharpModelDirFor(selfRoot), 'compiled');
export const sharpRecordFor = (selfRoot) => join(sharpModelDirFor(selfRoot), 'installed.json');
export const scansDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'scans');

/** Whether the pinned model is installed: the setup's record names this revision and every file is there at its size.
 *  Cheap (no hashing; the setup hashed each file before it wrote the record). */
export function sharpModelState(selfRoot, model = SHARP_MODEL) {
  let record = null;
  try { record = JSON.parse(readFileSync(sharpRecordFor(selfRoot), 'utf8')); } catch { record = null; }
  if (!record) return { installed: false, reason: 'not-installed' };
  if (record.revision !== model.revision) return { installed: false, reason: 'other-revision' };
  for (const f of model.files) {
    const p = join(sharpPackageFor(selfRoot, model), f.path);
    if (!existsSync(p) || statSync(p).size !== f.bytes) return { installed: false, reason: 'files-changed' };
  }
  return { installed: true, reason: '', revision: model.revision, bytes: model.files.reduce((n, f) => n + f.bytes, 0) };
}
