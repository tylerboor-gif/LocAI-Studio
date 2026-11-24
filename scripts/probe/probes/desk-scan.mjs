// v6.8.8.1 Gate A, stage desk-scan-1 — SHARP on a Desk Lab object at rest, two ways (house rule 15: probe first).
//   (a) "cutout":  the at-rest cut-out on a neutral grey;
//   (b) "context": the object's box from the frame with a margin; only Gaussians whose centre projects inside the
//                  object's outline are kept.
// Ty starts the Desk Lab, sets the object down and selects it; the probe reads the selection's picture id from the
// Desk Lab's own `desk-select` row (this commit only), then asks the launcher for each scan (/tai/native/shape/scan,
// each with its own per-use desk-lab grant). Ty asked for both .ply files on his Desktop to open in the Splat Viewer, so
// this probe, unlike others, empties ~/Desktop/LocAI-scan-test and copies the two files there; the scratch copies are
// then deleted. The receipt carries numbers and codes only: times, peak memory, Gaussian counts, bytes, focal length
// and picture sizes. Which render looks better is Ty's to say in the builder session, never in the receipt.
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { launcher } from './launcher-client.mjs';
import { askThenRead, rowsOf } from './desk-lib.mjs';

export const SCAN_TEST_FOLDER = 'LocAI-scan-test';
export const SCAN_WAYS = Object.freeze([
  Object.freeze({ way: 'cutout', key: 'a', file: 'a-cutout-on-grey.ply' }),
  Object.freeze({ way: 'context', key: 'b', file: 'b-box-with-outline.ply' }),
]);
export const SCAN_DECIMATE = 0.5;   // Ty's own test on 11-23 used -d 0.5
const SCAN_FILE = /^scan-[0-9a-f]{16}\.ply$/;
const MB = (b) => typeof b === 'number' && b >= 0 ? Math.round(b / 1e5) / 10 : -1;
const num = (v) => typeof v === 'number' && Number.isFinite(v) ? v : -1;
const snake = (s) => String(s ?? 'failed').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'FAILED';

export const SCAN_STEPS = [
  'About 3 minutes of your time, no spend. Two scans of one object; both files go to your Desktop.',
  '1. LocAI › Hub › Test Lab › Desk Lab: press Start; mark the corners if it asks.',
  '2. Set the Iron Man down in the work area and take your hand away.',
  '3. Point at it until its tag shows it selected (or press its number tag).',
];
export const SCAN_QUESTION = 'Is the Iron Man selected in the Desk Lab? (y/n)';

/** One scan's numbers under its letter (a or b). */
export function scanMetrics(key, r) {
  const m = {
    [`${key}Ok`]: r?.ok === true, [`${key}Ms`]: num(r?.ms), [`${key}WallMs`]: num(r?.wallMs), [`${key}LoadMs`]: num(r?.loadMs),
    [`${key}PeakFootprintMB`]: MB(r?.peakFootprintBytes), [`${key}PeakResidentMB`]: MB(r?.peakResidentBytes),
    [`${key}GaussiansBefore`]: num(r?.gaussiansBefore), [`${key}GaussiansInMask`]: num(r?.gaussiansInMask), [`${key}GaussiansAfter`]: num(r?.gaussiansAfter),
    [`${key}PlyBytes`]: num(r?.bytes), [`${key}FocalPx`]: num(r?.focalPx), [`${key}FocalDefault`]: r?.focalSource === 'default-30mm',
    [`${key}InputWidth`]: num(r?.cutoutWidth), [`${key}InputHeight`]: num(r?.cutoutHeight), [`${key}CompiledNow`]: r?.compiledNow === true,
  };
  return m;
}

export async function run(ctx) {
  const st = await launcher(ctx, '/tai/native/shape/status');
  if (st.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!st.ok) return { status: 'fail', code: `HTTP_${st.status || 'ERROR'}` };
  const say = (line) => { try { (ctx.out ?? process.stdout).write(`${line}\n`); } catch { /* no terminal */ } };
  if (st.body?.model?.installed !== true) { say(`SHARP's model is not installed. Run: ${st.body?.setupCommand ?? 'node scripts/sharp-setup.mjs'}`); return { status: 'not-run', code: 'NO_MODEL' }; }
  // A selection made before the question appeared counts (Ty often sets up first): read the last ten minutes, this commit.
  const { result, rows } = await askThenRead(ctx, SCAN_QUESTION, { since: (ctx.now ?? Date.now)() - 600_000, steps: SCAN_STEPS });
  if (result) return result;
  const sel = rowsOf(rows, 'desk-select').at(-1);
  if (!sel) return { status: 'not-run', code: 'NO_OBJECT_SELECTED' };
  if (!(typeof sel.pictureId === 'number' && sel.pictureId >= 0)) return { status: 'not-run', code: 'NO_PICTURE_ID' };

  const folder = ctx.scanFolder ?? join(homedir(), 'Desktop', SCAN_TEST_FOLDER);
  mkdirSync(folder, { recursive: true });
  for (const name of readdirSync(folder)) rmSync(join(folder, name), { recursive: true, force: true });   // Ty asked: the previous contents go first
  const scans = join(ctx.root, '.locai', 'tai', 'scans');
  let metrics = {}, firstFailure = null;
  for (const w of SCAN_WAYS) {
    const grant = await launcher(ctx, '/tai/native/consent/grant', { capability: 'desk-lab', purpose: 'desk-lab' });
    if (!grant.ok || !grant.body?.consentRef) { firstFailure ??= `SCAN_${w.key.toUpperCase()}_GRANT_REFUSED`; metrics = { ...metrics, ...scanMetrics(w.key, null) }; continue; }
    say(`Scan (${w.key}) running: about 15 seconds, up to a minute the first time…`);
    const r = await launcher(ctx, '/tai/native/shape/scan', { object: sel.pictureId, way: w.way, decimate: SCAN_DECIMATE, consentRef: grant.body.consentRef }, 240_000);
    if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
    const body = r.body ?? {};
    metrics = { ...metrics, ...scanMetrics(w.key, body), ...(num(body.stillWidth) > 0 ? { stillWidth: body.stillWidth, stillHeight: num(body.stillHeight) } : {}) };
    if (body.ok === true && SCAN_FILE.test(String(body.file)) && existsSync(join(scans, body.file))) {
      copyFileSync(join(scans, body.file), join(folder, w.file));
      rmSync(join(scans, body.file), { force: true });
      say(`Scan (${w.key}) done: ~/Desktop/${SCAN_TEST_FOLDER}/${w.file}`);
    } else {
      firstFailure ??= `SCAN_${w.key.toUpperCase()}_${snake(body.code ?? (r.timeout ? 'timed-out' : `http-${r.status}`))}`;
      say(`Scan (${w.key}) did not finish: ${String(body.message ?? body.error ?? 'no answer').slice(0, 160)}`);
    }
  }
  metrics.stillWidth ??= -1; metrics.stillHeight ??= -1;   // the camera frame's size, from the scan's answer
  if (!firstFailure) say(`Open both files from ~/Desktop/${SCAN_TEST_FOLDER} in the Splat Viewer, tilt each, and tell the builder which looks better and how far it tilts before breaking up.`);
  return firstFailure ? { status: 'fail', code: firstFailure, metrics } : { status: 'pass', code: 'SCANNED_BOTH', metrics };
}
