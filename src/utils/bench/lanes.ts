// ── bench/lanes.ts (v6.6.6 §9–§15) — NODE-ONLY EXECUTION AND IDENTITY ───────
//
//   Mission Control manufactures.  V&V inspects the artifact.
//   Test Bench qualifies the release.
//
// This is wiring, not a new engine. v6.6.5.3 already shipped the primitives —
// `verdicts.ts`, `types.ts`, `profiles.ts`, the `spawnSync` adapter in
// `runner.ts`, the judge seam and `validateQualificationManifest`. None of them
// is replaced here. What was missing was everything between them: what a lane
// actually runs, how evidence is collected, how the three inputs are
// identified, and how one authority becomes JSON, Markdown and the UI.
//
// ONE DATA AUTHORITY (§20). A `BenchRun` produces a `QualificationManifest`, and
// the Markdown is RENDERED from that manifest. There is no hand-maintained
// second copy to drift — the failure mode the plan names explicitly.
//
// NOTHING PAID, NOTHING NETWORKED (§16/§17). Every case here is a local
// deterministic command. Live Canary is a separate arming step and no lane in
// this file can reach a provider.

import { createHash } from 'node:crypto';
import { statSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename } from 'node:path';
import type { BenchInput, BenchResult, BenchRun } from './types';
import { runBenchCommand } from './runner';
import { mergeJudgeVerdict, noSemanticJudge, type BenchJudge } from './judge';
import { casesForLanes, type BenchInputIdentity } from './report';
import { EMPTY_SUITE_UNQUALIFIED, isExecutableTestPath } from './suites';

/** Executable files a permanent suite holds in the tree at `cwd`. */
export function suiteExecutableFiles(cwd: string, dir: string): string[] {
  const root = `${cwd.replace(/\/$/, '')}/tests/${dir}`;
  if (!existsSync(root)) return [];
  return readdirSync(root).map(f => `tests/${dir}/${f}`).filter(isExecutableTestPath);
}
/* The tree fingerprint authority already exists and is already used to decide
   workspace drift. Identity must come from IT, not from a second scheme. */
import { buildManifest, manifestFingerprintEntries, isCandidateSource } from '../../../scripts/heal/manifest.mjs';

// ── §9 — the three inputs, identified immutably ────────────────────────────

/**
 * §9 — every input shows filename, hash, size and source. A missing input is
 * reported as absent rather than silently treated as empty, because a
 * qualification run that cannot see its own baseline has not compared anything.
 */
export function identifyInput(role: BenchInputIdentity['role'], path: string): BenchInputIdentity {
  if (!path || !existsSync(path)) {
    return { role, label: path ? basename(path) : '(none)', bytes: 0, sha256: '', source: path || '', present: false, identityBasis: 'absent' };
  }
  const stat = statSync(path);
  /* A candidate is often a WORKING TREE, not an archive — dogfooding v6.6.6
     means pointing the bench at this very directory. Hashing a directory by
     reading it is an EISDIR crash, and walking the whole tree here would make
     identity depend on node_modules and dist. A tree is identified by its
     declared version plus its lockfile, which is what actually distinguishes
     one candidate from another. */
  if (stat.isDirectory()) {
    const root = path.replace(/\/$/, '');
    let declared: string;
    try { declared = String(JSON.parse(readFileSync(`${root}/package.json`, 'utf8')).version ?? ''); } catch { declared = ''; }
    /* ⚠️ IDENTITY COMES FROM THE EXISTING TREE FINGERPRINT.
       An earlier version identified a working tree by declared version plus
       lockfile hash. That is not an identity: two candidates with the same
       version and dependencies but different SOURCE hash identically, which is
       exactly the case a qualification run exists to tell apart — and it is the
       normal case during development.
       `buildManifest` is the same authority the contained workspace uses to
       decide drift, and it already excludes VCS, dependencies, build output and
       caches. The fingerprint is computed from its per-file hashes the same way
       `session.mjs` computes `baseFingerprint`, so a tree and a staged copy of
       that tree fingerprint identically. */
    let fingerprint: string;
    let fileCount = 0;
    try {
      const manifest = buildManifest(root) as { files: Record<string, { hash: string }>; count: number };
      /* Qualification output is not candidate source. Including it would make
         the act of qualifying change the identity of what was qualified. */
      /* v6.6.6.5 Gate K — the one canonical order every LocAI fingerprint uses. */
      /* v6.6.6.9 reissue L1 — the SAME candidate-source filter the packager uses. */
      const entries = manifestFingerprintEntries(manifest.files, isCandidateSource);
      fileCount = entries.length;
      fingerprint = createHash('sha256').update(JSON.stringify(entries)).digest('hex');
    } catch { fingerprint = ''; }
    return {
      role,
      label: declared ? `${basename(root)} (v${declared})` : basename(root),
      bytes: 0,
      sha256: fingerprint,
      source: path,
      present: true,
      isDirectory: true,
      declaredVersion: declared || undefined,
      identityBasis: fingerprint ? 'tree-fingerprint' : 'absent',
      fileCount,
    };
  }
  const bytes = stat.size;
  const sha256 = createHash('sha256').update(readFileSync(path)).digest('hex');
  return { role, label: basename(path), bytes, sha256, source: path, present: true, identityBasis: 'archive-bytes' };
}

// ── §14/§15 — running lanes and collecting evidence ────────────────────────

export interface BenchRunOptions {
  cwd: string;
  /** §16 — deterministic only. Live Canary must be armed separately. */
  liveCanaryArmed?: boolean;
  /** §18 — off by default; cannot override deterministic truth. */
  judge?: BenchJudge;
  onProgress?: (caseId: string, index: number, total: number) => void;
  /** v6.8.7.5 Gate 10 — run only these case ids of the selected lanes (the CLI's `--cases`). Absent: every case. */
  only?: readonly string[];
}

/**
 * Run the selected lanes. Each case contributes its command, exit code and
 * output as evidence — §15's forensic detail, collected but not dumped into the
 * default view.
 */
export function runLanes(input: BenchInput, lanes: string[], opts: BenchRunOptions): BenchRun {
  const cases = casesForLanes(lanes, input.profile).filter(c => !opts.only?.length || opts.only.includes(c.id));
  const results: BenchResult[] = [];
  cases.forEach((c, i) => {
    opts.onProgress?.(c.id, i, cases.length);
    if (!c.command) {
      results.push({
        caseId: c.id, verdict: 'UNPROVEN', assertions: [],
        evidence: [{ kind: 'assertion', ref: c.id, detail: 'No deterministic command is defined for this case.' }],
      });
      return;
    }
    /* v6.6.6.6 — an EMPTY permanent suite proves nothing, so it cannot pass.
       It is UNPROVEN (unqualified), which the release gate refuses, until the
       suite has at least one executable file. */
    if (c.suiteDir && !suiteExecutableFiles(opts.cwd, c.suiteDir).length) {
      results.push({
        caseId: c.id, verdict: 'UNPROVEN', assertions: [],
        blocker: EMPTY_SUITE_UNQUALIFIED,
        evidence: [{ kind: 'assertion', ref: c.id, detail: EMPTY_SUITE_UNQUALIFIED }],
      });
      return;
    }
    const raw = runBenchCommand(c.id, c.command, opts.cwd);
    /* §18 — a judge may only DOWNGRADE. `mergeJudgeVerdict` enforces that a
       deterministic CONTRADICTED/BLOCKED can never be promoted. */
    const findings = (opts.judge ?? noSemanticJudge).judge(raw.evidence, c.title);
    const verdict = mergeJudgeVerdict(raw.verdict, findings);
    /* ⚠️ v6.6.6.1 §4.2 — THE LINE THAT USED TO BE HERE IS GONE.
       It read:
         ...(c.productionRefs ?? []).map(ref => ({ kind: 'assertion', ref, ... }))
       and it minted `production-mount` / `production-callsite` / `wire-payload`
       evidence out of a case's own metadata because the command exited 0. That
       is the defect this release exists to close: the case declared the label
       and the label was granted. Evidence now arrives only on `raw.assertions`,
       emitted by assertions that actually ran, and `planGrading` counts only
       the passed ones. */
    results.push({
      ...raw, verdict,
      evidence: [
        ...raw.evidence,
        ...findings.map(f => ({ kind: 'assertion' as const, ref: 'semantic-judge', detail: f.detail })),
      ],
    });
  });
  return {
    id: `bench_${Date.now().toString(36)}`,
    input: { ...input, startedAt: input.startedAt ?? Date.now() },
    results,
    finishedAt: Date.now(),
  };
}
