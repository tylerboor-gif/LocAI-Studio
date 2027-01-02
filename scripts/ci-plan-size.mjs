// v6.9 session 3 (B1): how large this sandbox run's quick lane is going to be, written before it starts, so Test Bench can say how long
// the run has left (scripts/github/benchmarks.mjs reads the artifact). The plan is the lane's own: the same base, the same files carried
// from the last run, the same arguments. A focus run names its files, so nothing is planned for it. Counts only, and it never fails.
//   node scripts/ci-plan-size.mjs <file to write>
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { carriedFiles, laneArgs, laneJobs, quickLaneBase } from './probe/probes/ci-quick-lane.mjs';
import { focusFiles } from './probe/probes/ci-focus.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** `{ files, queue, serial, expectedMs, focus, base }`. Throws when there is no plan. */
export function planSize(env = process.env, root = ROOT) {
  if (String(env.LOCAI_FOCUS_FILES ?? '').trim()) { const files = focusFiles(env.LOCAI_FOCUS_FILES, root).files.length; return { files, queue: 0, serial: files, expectedMs: null, focus: true, base: null }; }
  const base = quickLaneBase(env, root), args = laneArgs({ base, carry: carriedFiles(env), jobs: laneJobs(env).jobs });
  const r = spawnSync(process.execPath, [...args, '--plan-only', '--json'], { cwd: root, encoding: 'utf8', timeout: 60_000, maxBuffer: 64 * 1024 * 1024 });
  /* exit 3 (escalated) is a plan too; anything that is no plan says why in this step's log */
  try { return { ...JSON.parse(r.stdout).lane, focus: false, base: base?.sha ?? null }; } catch { throw new Error(`No plan (exit ${r.status}): ${String(r.stderr || r.error || '').trim().slice(0, 300)}`); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let size = null; try { size = planSize(); writeFileSync(process.argv[2], `${JSON.stringify(size)}\n`); } catch (e) { size = null; console.log(String(e?.message ?? e)); }
  console.log(size ? `Quick lane planned: ${JSON.stringify(size)}` : 'The size of the quick lane is not known; the run goes on without saying it.');
}
