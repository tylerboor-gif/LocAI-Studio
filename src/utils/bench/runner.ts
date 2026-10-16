/**
 * bench/runner.ts (v6.6.6.1 §4.2) — RUN A CASE, COLLECT WHAT IT PROVED.
 *
 * Still an adapter over the deterministic npm/node scripts this repo already
 * has: it does not invent a second shell or a second test framework.
 *
 * What changed in v6.6.6.1: the spawned process is given an EVIDENCE FILE, and
 * the assertion packets it writes there come back as the case's assertions. The
 * exit code still decides whether the case PASSED; it no longer decides what
 * the case PROVED. Those are different questions, and conflating them is how a
 * release got promoted with three required features missing.
 */
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BenchResult } from './types';
import type { BenchVerdict } from './verdicts';
import { EVIDENCE_FILE_ENV, decodeAssertions } from './assertions';

export function runBenchCommand(caseId: string, command: string[], cwd: string): BenchResult {
  const started = Date.now();
  const [cmd, ...args] = command;

  /* One file per case, so two cases cannot interleave packets and a crashed
     case still leaves everything it wrote before it died. */
  const dir = mkdtempSync(join(tmpdir(), `locai-evidence-${caseId}-`));
  const evidenceFile = join(dir, 'assertions.jsonl');
  writeFileSync(evidenceFile, '');

  let run: SpawnSyncReturns<string>;
  let raw: string;
  try {
    run = spawnSync(cmd, args, {
      cwd, encoding: 'utf8', timeout: 600_000,
      env: { ...process.env, [EVIDENCE_FILE_ENV]: evidenceFile, NO_COLOR: '1' },
    });
    try { raw = readFileSync(evidenceFile, 'utf8'); } catch { raw = ''; }
  } finally {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* disposable */ }
  }

  const durationMs = Date.now() - started;
  const exitCode = run.status ?? 1;
  const { assertions, problems } = decodeAssertions(raw);

  /* The verdict is about EXECUTION. A command that exits non-zero did not
     settle its case, whatever its packets say; and a command that exits 0 while
     one of its own assertions failed is contradicting itself, which is worse
     than a plain failure and is treated as one. */
  const failedAssertions = assertions.filter(a => !a.passed);
  const verdict: BenchVerdict = run.error
    ? 'BLOCKED'
    : exitCode !== 0 || failedAssertions.length
      ? 'CONTRADICTED'
      : 'PROVEN';

  return {
    caseId, verdict, durationMs, exitCode,
    stdout: (run.stdout ?? '').slice(0, 8000),
    stderr: (run.stderr ?? (run.error ? String(run.error) : '')).slice(0, 4000),
    blocker: run.error ? String(run.error) : undefined,
    assertions: assertions.map(a => ({ ...a, caseId })),
    /* §4.2 — evidence is DERIVED, never declared. The command is recorded as
       command evidence because that much is true: a command ran and ended. It
       is not production evidence and never counts as any. */
    evidence: [{ kind: 'command', ref: command.join(' '), detail: `exit ${exitCode}` }],
    evidenceProblems: problems.length ? problems : undefined,
  };
}
