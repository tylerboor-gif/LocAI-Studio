// v6.8.8.5 Gate 0: one native simulation (the step's `simulation`: bargein, ambient, voice-input or shortcuts) as its own
// named check, on a push that changed scripts/tai-native/. Before this only the milestone grid ran them. It runs the same
// simulation the same way the grid does (runNativeSimulation in scripts/preflight.mjs). On a push that did not change
// scripts/tai-native/ the step is NOT APPLICABLE · NATIVE_UNCHANGED, naming the base it compared against.
import { spawnSync } from 'node:child_process';
import { quickLaneBase } from './ci-quick-lane.mjs';

export const NATIVE_PATH = 'scripts/tai-native/';

/**
 * Did this push change scripts/tai-native/? Compared against the same base the quick lane plans from (the branch's last
 * green run, then the push's "before"), then origin/main. When no base can be read, the answer is yes: an unknown diff
 * runs the simulations rather than skipping them.
 */
export function nativeChanged(root, env = process.env, git = (args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' })) {
  const base = quickLaneBase(env, root);
  const ref = base?.sha ?? 'origin/main';
  const from = base ? (base.from === 'green' ? 'last green run' : 'push before') : 'origin/main';
  const r = git(['diff', '--name-only', ref, 'HEAD', '--', NATIVE_PATH]);
  if (r.status !== 0) return { changed: true, base: `${from} (unreadable)`, files: 0 };
  const files = String(r.stdout ?? '').split('\n').filter(Boolean);
  return { changed: files.length > 0, base: base ? `${from} ${ref.slice(0, 8)}` : from, files: files.length };
}

/** The receipt row for one simulation's result: the validated row on a pass, the first lines of its evidence on a fail. */
export function simulationResult(sim, run) {
  try {
    const row = run(sim);
    return { status: 'pass', code: 'OK', metrics: { scenarios: row.scenarios, knownLimits: row.known_limits?.length ?? 0 } };
  } catch (e) {
    const text = String(e?.message ?? e);
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const code = /^PREFLIGHT_(NATIVE_[A-Z_]+)/.exec(lines[0] ?? '')?.[1] ?? 'NATIVE_FAILED';
    const detail = { simulation: sim, firstLine: (lines[0] ?? '').slice(0, 300) };
    lines.slice(1).filter(l => /error|fail|assert/i.test(l)).slice(0, 6).forEach((l, i) => { detail[`evidence${i + 1}`] = l.slice(0, 300); });
    if (lines.length > 1) detail.lastLine = lines[lines.length - 1].slice(0, 300);
    return { status: 'fail', code, detail };
  }
}

export async function run(ctx, { changed = nativeChanged, runSim } = {}) {
  const sim = ctx.step?.simulation;
  if (typeof sim !== 'string') return { status: 'fail', code: 'NO_SIMULATION_NAMED' };
  const c = changed(ctx.root);
  if (!c.changed) return { status: 'not-applicable', code: 'NATIVE_UNCHANGED', detail: { base: c.base } };
  ctx.event?.(`${sim} simulation started (${c.files} native file(s) changed since ${c.base})`);
  const exec = runSim ?? (await import('../../preflight.mjs')).runNativeSimulation;
  return simulationResult(sim, s => exec(s, { root: ctx.root }));
}
