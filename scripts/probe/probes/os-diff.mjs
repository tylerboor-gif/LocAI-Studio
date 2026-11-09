// Probe (os-check, last): what changed since the previous os-check run on this Mac. Each run saves a small snapshot (statuses,
// codes and numbers only) in .locai/probe/os-check/ (git-ignored, never uploaded); this compares the rows of THIS run with the
// newest earlier snapshot and prints the differences on the screen. The receipt carries only counts and the names of what
// changed. With no earlier snapshot it saves this one as the baseline and says so (NOT RUN, never a pass).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const own = new Set(['os-diff']);
export const snapshotDir = root => join(root, '.locai', 'probe', 'os-check');

/** Compare two snapshots' rows. A row is { id, status, code, metrics }. */
export function diffRows(before, after) {
  const prev = new Map((before ?? []).map(r => [r.id, r])), next = new Map((after ?? []).map(r => [r.id, r]));
  const changes = [];
  for (const [id, a] of next) {
    const b = prev.get(id);
    if (!b) { changes.push({ id, kind: 'new-probe' }); continue; }
    if (b.status !== a.status || b.code !== a.code) changes.push({ id, kind: 'result', from: `${b.status}/${b.code}`, to: `${a.status}/${a.code}` });
    for (const k of new Set([...Object.keys(b.metrics ?? {}), ...Object.keys(a.metrics ?? {})])) {
      const x = b.metrics?.[k], y = a.metrics?.[k];
      if (x === undefined) changes.push({ id, kind: 'new-metric', key: k, to: y });
      else if (y === undefined) changes.push({ id, kind: 'lost-metric', key: k, from: x });
      else if (x !== y && !/Ms$/.test(k)) changes.push({ id, kind: 'metric', key: k, from: x, to: y });   // timings always differ; they are not "changes"
    }
  }
  for (const id of prev.keys()) if (!next.has(id)) changes.push({ id, kind: 'lost-probe' });
  return changes;
}

export async function run(ctx, { log = console.log, stamp = () => new Date().toISOString().replace(/[:.]/g, '-') } = {}) {
  const rows = (ctx.results ?? []).filter(r => !own.has(r.id)).map(r => ({ id: r.id, status: r.status, code: r.code, metrics: r.metrics ?? {} }));
  const os = rows.find(r => r.id === 'os-build')?.metrics ?? {};
  const dir = snapshotDir(ctx.root ?? process.cwd());
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const files = existsSync(dir) ? readdirSync(dir).filter(f => /^\d{4}-.*\.json$/.test(f)).sort() : [];
  let previous = null;
  try { previous = files.length ? JSON.parse(readFileSync(join(dir, files[files.length - 1]), 'utf8')) : null; } catch { previous = null; }
  const snapshot = { at: new Date().toISOString(), os: { major: os.osMajor ?? null, minor: os.osMinor ?? null, patch: os.osPatch ?? null, darwin: os.darwinMajor ?? null, sdkMajor: os.sdkMajor ?? null }, rows };
  writeFileSync(join(dir, `${stamp()}.json`), JSON.stringify(snapshot, null, 2) + '\n', { mode: 0o600 });
  if (!previous) { log('os-check: no earlier run to compare with; this one is saved as the baseline.'); return { status: 'not-run', code: 'NO_BASELINE', metrics: { previousFound: false, rows: rows.length } }; }
  const changes = diffRows(previous.rows, rows);
  const osChanged = ['major', 'minor', 'patch', 'darwin', 'sdkMajor'].some(k => previous.os?.[k] !== snapshot.os[k]);
  const resultChanges = changes.filter(c => c.kind === 'result'), regressions = resultChanges.filter(c => c.from.startsWith('pass/') && !c.to.startsWith('pass/'));
  log(`os-check: compared with the run of ${previous.at} (macOS ${previous.os?.major ?? '?'}.${previous.os?.minor ?? '?'} → ${snapshot.os.major ?? '?'}.${snapshot.os.minor ?? '?'}) · ${changes.length} difference(s)`);
  for (const c of changes) log(`  ${c.id} · ${c.kind}${c.key ? ` ${c.key}` : ''}${c.from !== undefined ? ` ${c.from}` : ''}${c.to !== undefined ? ` → ${c.to}` : ''}`);
  const metrics = { previousFound: true, osChanged, rows: rows.length, differences: changes.length, resultChanges: resultChanges.length, regressions: regressions.length };
  for (const c of changes.filter(x => x.kind === 'metric' || x.kind === 'result').slice(0, 12)) metrics[`chg_${c.id}_${c.key ?? 'result'}`.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 47)] = true;
  // A step that passed before and does not now is the thing to look at; differences that are only improvements are not failures.
  return regressions.length ? { status: 'fail', code: 'REGRESSED_SINCE_LAST_RUN', metrics } : { status: 'pass', code: changes.length ? 'CHANGED_NO_REGRESSION' : 'SAME', metrics };
}
