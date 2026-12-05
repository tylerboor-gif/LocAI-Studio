// v6.8.8.5 Gate 0: the preflight (scripts/preflight.mjs) on every sandbox-ci push, as its own named check. Before this only
// the milestone grid ran it, and the v6.8.8.4 close found two unregistered tests there. It checks the test inventory
// against the release manifest and each test's plan claims (no provider, no network). On failure the receipt names each
// problem (first 12) and how many there were.
import { join } from 'node:path';
import { commandDetail, runCommand } from './ci-lib.mjs';

/** The problem lines of a failed preflight: everything after `PREFLIGHT_METADATA:` (one per line), or the one error line. */
export function preflightProblems(output) {
  const text = String(output ?? '');
  const at = text.indexOf('PREFLIGHT_METADATA:');
  if (at >= 0) return text.slice(at + 'PREFLIGHT_METADATA:'.length).split('\n').map(l => l.trim()).filter(Boolean);
  const line = text.split('\n').map(l => l.trim()).find(l => /^PREFLIGHT_[A-Z_]+/.test(l));
  return line ? [line] : [];
}

/** The receipt the preflight prints on a pass (a JSON object), or null. */
export function preflightReceipt(output) {
  const text = String(output ?? '');
  const at = text.indexOf('{');
  if (at < 0) return null;
  try { return JSON.parse(text.slice(at, text.lastIndexOf('}') + 1)); } catch { return null; }
}

export async function run(ctx, { exec = runCommand } = {}) {
  ctx.event?.('preflight started');
  const r = await exec(process.execPath, [join(ctx.root, 'scripts', 'preflight.mjs')], { cwd: ctx.root, timeoutMs: 600000 });
  if (r.code === 0) {
    const receipt = preflightReceipt(r.output);
    return { status: 'pass', code: 'OK', metrics: { tests: receipt?.tests ?? 0, ms: r.ms } };
  }
  const problems = preflightProblems(r.output);
  const detail = commandDetail(r);
  problems.slice(0, 12).forEach((p, i) => { detail[`problem${i + 1}`] = p.slice(0, 300); });
  if (r.timedOut) return { status: 'fail', code: 'TIMEOUT', metrics: { ms: r.ms }, detail };
  const code = /^PREFLIGHT_([A-Z_]+)/.exec(problems[0] ?? '')?.[1];
  return { status: 'fail', code: problems.length && r.output.includes('PREFLIGHT_METADATA:') ? 'PREFLIGHT_METADATA' : (code ? `PREFLIGHT_${code}` : `EXIT_${r.code}`), metrics: { problems: problems.length, ms: r.ms }, detail };
}
