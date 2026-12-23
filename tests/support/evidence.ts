// ── tests/support/evidence.ts (v6.6.6.1 §4.2) — HOW A TEST EARNS A LABEL ────
//
// A production-path fixture calls `proves(...)` instead of a bare assert. The
// wrapper runs the check, prints the same PASS/FAIL line a reader expects, and
// writes one assertion packet naming the release claim, the evidence kind and
// the production reference it actually exercised.
//
// ⚠️ THE LABEL IS EARNED, NOT DECLARED.
// A packet is written whether the check passes or fails, and `passed: false`
// establishes nothing. There is deliberately no way to emit an evidence kind
// without a check having run: the kind is an argument to the function that runs
// the check, so the two cannot drift apart.
//
// When `LOCAI_EVIDENCE_FILE` is unset the emitter is inert and the suite behaves
// exactly as before, so every existing runner still works unchanged.

// @locai-test-deps none — only appends evidence records to LOCAI_EVIDENCE_FILE and instruments readFileSync; reads no repository file itself (v6.8.3.2 impact analysis).
import { appendFileSync } from 'node:fs';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import { resolve as resolvePath, sep } from 'node:path';
import type { AssertionPacket, EvidenceMechanism } from '../../src/utils/bench/assertions';
import { EVIDENCE_FILE_ENV, encodeAssertion } from '../../src/utils/bench/assertions';
import type { PlanEvidenceKind } from '../../src/utils/bench/planClaims';
import { BEHAVIORAL_EVIDENCE_KINDS } from '../../src/utils/bench/planClaims';

/* ── v6.6.6.4 §15.1 — THE HARNESS WATCHES HOW A CHECK REACHED ITS ANSWER ─────
   v6.6.6.3 qualified 30/30 with checks like

       proves({ evidence: 'production-behavior' }, () =>
         assert.match(readFileSync('src/utils/hub.ts'), /export function x/));

   which proves a function is DECLARED, not that anything behaves. The kind was
   still typed by hand. So the harness now observes two things while a check
   runs: whether it reads a source file, and whether it pattern-matches text
   that came from a source file. Either one means the check was static
   inspection, and a behavioural label is downgraded to `source-static` — which
   no behavioural claim accepts. The check still passes or fails on its merits;
   only the strength of what it proves is corrected. */
const SOURCE_PATH = /^(src|scripts|server|tests)[\\/].*\.(tsx?|mjs|cjs|js|css|json)$/;
const REPO_ROOT = resolvePath(process.cwd()) + sep;
const sourceTexts = new Set<string>();
let watching = false;
let touchedSource = false;
const nodeRequire = createRequire(import.meta.url);
const fsMod = nodeRequire('node:fs') as typeof import('node:fs');
const originalRead = fsMod.readFileSync;
(fsMod as { readFileSync: unknown }).readFileSync = function patchedRead(this: unknown, ...args: unknown[]) {
  const out = (originalRead as (...a: unknown[]) => unknown).apply(this, args);
  const path = typeof args[0] === 'string' ? args[0] : args[0] instanceof URL ? args[0].pathname : '';
  /* v6.6.6.5 — only LocAI's OWN source counts. A check that builds a fixture
     tree in a temp directory (which may contain e.g. `src/x.ts`) is exercising
     behaviour on data, not inspecting the repository's source text. */
  const abs = path ? resolvePath(path) : '';
  const inRepo = !!abs && abs.startsWith(REPO_ROOT);
  if (path && inRepo && SOURCE_PATH.test(abs.slice(REPO_ROOT.length)) && !/fixtures[\\/]/.test(path)) {
    if (watching) touchedSource = true;
    sourceTexts.add(typeof out === 'string' ? out : String(out));
  }
  return out;
};
syncBuiltinESMExports();
/* v6.8.8.11 s1: once a check has touched source, the answer is settled until the next check, so the three watchers below
   ask `touchedSource` first. Before, every `.test()`, `.includes()` and `assert.match` of a scan went on looking for its
   text in every source file read so far (lines times the size of src/): 137 s for tests/live-session/v6886-s2b-nodes-colour.ts,
   106 s for v6888-s7-date-words.ts, on every push. */
const nativeIncludes = String.prototype.includes;
let inspecting = false;
const isSourceText = (v: unknown): boolean => {
  if (inspecting || typeof v !== 'string' || !v.length) return false;
  inspecting = true;
  try {
    if (sourceTexts.has(v)) return true;
    if (v.length < 120) return false;
    for (const t of sourceTexts) if (nativeIncludes.call(t, v)) return true;
    return false;
  } finally { inspecting = false; }
};
const assertMod = nodeRequire('node:assert') as typeof import('node:assert') & { strict: typeof import('node:assert') };
for (const target of [assertMod, assertMod.strict] as Array<Record<string, unknown>>) {
  for (const name of ['match', 'doesNotMatch']) {
    const orig = target[name] as (s: unknown, r: RegExp, m?: unknown) => void;
    if (typeof orig !== 'function' || (orig as { __locaiWatched?: boolean }).__locaiWatched) continue;
    const wrapped = function (this: unknown, subject: unknown, re: RegExp, msg?: unknown) {
      if (watching && !touchedSource && isSourceText(subject)) touchedSource = true;
      return orig.call(this, subject, re, msg);
    };
    (wrapped as { __locaiWatched?: boolean }).__locaiWatched = true;
    target[name] = wrapped;
  }
}
const originalTest = RegExp.prototype.test;
RegExp.prototype.test = function (this: RegExp, s: string) {
  if (watching && !touchedSource && isSourceText(s)) touchedSource = true;
  return originalTest.call(this, s);
};
const originalIncludes = nativeIncludes;
String.prototype.includes = function (this: string, search: string, pos?: number) {
  if (watching && !touchedSource && isSourceText(String(this))) touchedSource = true;
  return originalIncludes.call(this, search, pos);
};

function settleKind(requested: PlanEvidenceKind): { kind: PlanEvidenceKind; mechanism?: EvidenceMechanism; downgraded: boolean } {
  if (touchedSource && BEHAVIORAL_EVIDENCE_KINDS.has(requested)) return { kind: 'source-static', mechanism: 'static', downgraded: true };
  if (touchedSource) return { kind: requested, mechanism: 'static', downgraded: false };
  return { kind: requested, downgraded: false };
}

const target = process.env[EVIDENCE_FILE_ENV] ?? '';

export function emitAssertion(packet: AssertionPacket): void {
  if (!target) return;
  appendFileSync(target, `${encodeAssertion(packet)}\n`);
}

export interface ProvesOptions {
  /** The plan claim(s) this assertion speaks to. A check that establishes several claims names them all; it never names one it did not establish. */
  claim: string | string[];
  /** Stable assertion id, e.g. `audio.production.mount`. */
  id: string;
  /** What passing ESTABLISHES. A check that genuinely establishes more than one kind (a production callsite reached AND a wire payload observed) names each. */
  evidence: PlanEvidenceKind | PlanEvidenceKind[];
  /** The production file/symbol actually exercised. */
  sourceRef: string;
  detail?: string;
  /** Optional honest declaration of how the check runs. `static`/`helper` cap the kind. */
  mechanism?: EvidenceMechanism;
}

let failures = 0;
let downgrades = 0;

/**
 * Run one production-path check and record what it established.
 *
 * `check` throws (or returns false) to fail. A thrown assertion's message is
 * preserved in the packet detail so a Test Bench reader, and a later Hub repair
 * job, see the real reason rather than "case failed".
 */
export function proves(opts: ProvesOptions, check: () => void | boolean): boolean {
  let passed = false;
  let detail = opts.detail;
  watching = true; touchedSource = false;
  try {
    const result = check();
    passed = result !== false;
    if (!passed) detail = detail ?? 'the check returned false';
  } catch (error) {
    passed = false;
    detail = error instanceof Error ? error.message : String(error);
  } finally { watching = false; }
  return record(opts, passed, detail);
}

function record(opts: ProvesOptions, passed: boolean, detail: string | undefined): boolean {
  const claims = Array.isArray(opts.claim) ? opts.claim : [opts.claim];
  const requestedKinds = Array.isArray(opts.evidence) ? opts.evidence : [opts.evidence];
  let firstKind: PlanEvidenceKind = requestedKinds[0]; let anyDowngrade = false;
  requestedKinds.forEach((requested, ki) => {
    const settled = settleKind(requested);
    const mechanism = settled.mechanism ?? opts.mechanism;
    const kind = mechanism === 'helper' && BEHAVIORAL_EVIDENCE_KINDS.has(settled.kind) ? 'helper-unit' as const : settled.kind;
    const downgraded = kind !== requested;
    if (ki === 0) firstKind = kind;
    if (downgraded) anyDowngrade = true;
    for (const claimId of claims) {
      emitAssertion({
        claimId, id: opts.id, passed, evidenceKind: passed ? kind : undefined, sourceRef: opts.sourceRef, detail, mechanism,
        requestedKind: downgraded ? requested : undefined,
      });
    }
  });
  if (anyDowngrade && passed) downgrades++;
  if (passed) {
    console.log(`PASS ${opts.id} — ${requestedKinds.length > 1 ? requestedKinds.join('+') : firstKind}${anyDowngrade ? ' (downgraded: static check)' : ''} @ ${opts.sourceRef}`);
  } else {
    failures++;
    console.error(`FAIL ${opts.id} — ${claims.join(', ')}: ${detail ?? 'failed'}`);
  }
  return passed;
}

/** Same as `proves` for an async check. */
export async function provesAsync(opts: ProvesOptions, check: () => Promise<void | boolean>): Promise<boolean> {
  let passed = false;
  let detail = opts.detail;
  /* Each check is awaited in sequence, so one watch window per check is sound. Work a file starts early, beside other checks
     (v6889-s6-gate-0, v6889-s7-gate-v), runs in their windows, so it must not read repository source. */
  watching = true; touchedSource = false;
  try {
    const result = await check();
    passed = result !== false;
    if (!passed) detail = detail ?? 'the check returned false';
  } catch (error) {
    passed = false;
    detail = error instanceof Error ? error.message : String(error);
  } finally { watching = false; }
  return record(opts, passed, detail);
}

/**
 * A check whose simulation or toolchain did not run. NOT RUN is a failed assertion, never a pass: the reason is recorded
 * and the file exits nonzero.
 */
export function notRun(opts: ProvesOptions, reason: string | undefined): boolean {
  return record(opts, false, `NOT RUN: ${reason ?? 'the simulation did not run'}`);
}

/** `check` runs only when the simulation ran; otherwise the check is a NOT RUN failure and `check` does not run. */
export function provesRan(opts: ProvesOptions, ran: boolean, reason: string | undefined, check: () => void | boolean): boolean {
  return ran ? proves(opts, check) : notRun(opts, reason);
}

/** An honest static check. Emits `source-static`, which no behavioural claim accepts. */
export function provesStatic(opts: Omit<ProvesOptions, 'evidence' | 'mechanism'>, check: () => void | boolean): boolean {
  return proves({ ...opts, evidence: 'source-static', mechanism: 'static' }, check);
}

/** How many checks asked for a behavioural kind and were downgraded. */
export function evidenceDowngradeCount(): number { return downgrades; }

/**
 * Exit code for a suite built out of `proves`. A failed production assertion
 * must fail the process: a case that exits 0 with red assertions would report
 * CONTRADICTED evidence under a PROVEN verdict.
 */
export function finishEvidenceSuite(label: string): never {
  if (failures) {
    console.error(`\n${label}: ${failures} production assertion${failures === 1 ? '' : 's'} failed.`);
    process.exit(1);
  }
  console.log(`\n${label}: all production assertions passed${downgrades ? ` (${downgrades} behavioural label${downgrades === 1 ? '' : 's'} downgraded to static/helper evidence)` : ''}. $0 — no provider, no network.`);
  process.exit(0);
}

export function evidenceFailureCount(): number { return failures; }
