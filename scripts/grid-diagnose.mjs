#!/usr/bin/env node
// ── scripts/grid-diagnose.mjs (grid modernization, 2026-11-17) — name the ONE cause a grid run stopped on ──────────
//
//   node scripts/grid-diagnose.mjs <run.log> [...]     logs saved with `gh run view <id> --log > run.log`
//   node scripts/grid-diagnose.mjs --run <id> [...]     fetch each log with `gh run view <id> --log` first
//   add --json for one JSON object per run
//
// House rule 15 (probe first): before a fix to the milestone grid, this reads the run's own log and names the step
// that failed and why, in one line, with the evidence lines it used. It reads logs only; it changes nothing, posts
// nothing and never decides a grid verdict (the workflow's verify step does that).
//
// A run stops at its FIRST failing step, so the cause is taken from the output of that step only: the lines between
// the last "##[group]Run" header before the first "##[error]" and that error. Lines GitHub echoes from a step's own
// script (shown with an ANSI "[36;1m" prefix) are ignored, so a pattern in the workflow's source never matches.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

/** One log line without the `job<TAB>step<TAB>` prefix, the timestamp and ANSI colour codes. */
export function cleanLine(raw) {
  let s = raw.includes('\t') ? raw.slice(raw.lastIndexOf('\t') + 1) : raw;
  s = s.replace(/^﻿?\d{4}-\d\d-\d\dT[\d:.]+Z ?/, '');
  return s.replace(/\x1b\[[0-9;]*m/g, '').replace(/\[[0-9;]*m/g, '');
}
// A Node stack trace prints the throwing source line too (`throw new Error('PREFLIGHT_…: ' + sim …)`); that is code,
// not output, so it is ignored like the echoed script.
const isEcho = raw => /\x1b?\[36;1m/.test(raw) || /throw new Error\(/.test(raw);

/** The failing step's output (or the whole log when no step failed). */
export function failingStep(text) {
  const raw = text.split(/\r?\n/);
  const firstError = raw.findIndex(l => /##\[error\]/.test(l));
  if (firstError === -1) return { failed: false, lines: raw.filter(l => !isEcho(l)).map(cleanLine) };
  let start = 0;
  for (let i = firstError; i >= 0; i--) if (/##\[group\]Run /.test(raw[i])) { start = i; break; }
  const lines = raw.slice(start, firstError + 1).filter(l => !isEcho(l)).map(cleanLine);
  return { failed: true, lines, errorLine: cleanLine(raw[firstError]) };
}

const NATIVE_ERROR = /(^|Error: )PREFLIGHT_NATIVE_[A-Z_]+/;
const first = (lines, re) => lines.find(l => re.test(l));
const all = (lines, re, n = 6) => lines.filter(l => re.test(l)).slice(0, n);

/**
 * Rules, most specific first. Each names one cause. `evidence` is the handful of log lines that prove it.
 * Kinds: ENVIRONMENT (the runner or its tools), TEST-CODE (a test or its fixture), PRODUCT (application code),
 * GRID-RESULT (the grid finished and reported), UNKNOWN (the log does not say; never guessed).
 */
const kindOf = (r, L) => typeof r.kind === 'function' ? r.kind(L) : r.kind;
const RULES = [
  {
    id: 'PYTHON_PILLOW_COMPILE', kind: 'ENVIRONMENT',
    test: L => first(L, /failed-wheel-build-for-install|Building wheel for Pillow .*error|Failed to build.*Pillow/i),
    cause: L => {
      const tag = (first(L, /cpython-3\d+/) ?? '').match(/cpython-(3)(\d+)/);
      const py = tag ? `Python ${tag[1]}.${tag[2]}` : 'the runner\'s python3';
      return `Python provisioning: pip had no ready-made Pillow wheel for ${py} and tried to compile it, which failed. Nothing was tested.`;
    },
    evidence: L => all(L, /Building wheel for Pillow|failed-wheel-build-for-install|cpython-3\d+\/PIL$/, 3),
  },
  {
    id: 'ENVIRONMENT_PREFLIGHT', kind: 'ENVIRONMENT',
    test: L => first(L, /^FAIL (git|node|npm|Node|free disk|no installed Python)/),
    cause: L => `Environment preflight: ${all(L, /^FAIL /).map(l => l.slice(5)).join('; ')}. Nothing was tested.`,
    evidence: L => all(L, /^(FAIL|ok|skip) /),
  },
  {
    id: 'NATIVE_SWIFT_COMPILE',
    // Each simulation writes its scenario driver (tests/support/<sim>/scenarios.swift) as main.swift beside the product
    // files, which keep their own names. An error in main.swift is in the test's code; anywhere else, the product's.
    kind: L => { const e = first(L, /\.swift:\d+:\d+: error: /); return !e ? 'UNKNOWN' : /\/main\.swift:/.test(e) ? 'TEST-CODE' : 'PRODUCT'; },
    test: L => first(L, /PREFLIGHT_NATIVE_NOT_RUN_OR_EMPTY: \S+ Swift compile failed|^NOT RUN — Swift compile failed/),
    cause: L => {
      const sim = (first(L, /PREFLIGHT_NATIVE_NOT_RUN_OR_EMPTY: (\S+)/) ?? '').match(/PREFLIGHT_NATIVE_NOT_RUN_OR_EMPTY: (\S+)/)?.[1]
        ?? ((first(L, /locai-([a-z-]+)-[A-Za-z0-9]{6}\/main\.swift/) ?? '').match(/locai-([a-z-]+)-[A-Za-z0-9]{6}\//)?.[1] ?? 'a native simulation');
      const err = first(L, /\.swift:\d+:\d+: error: /);
      const compiler = (first(L, /Apple Swift version|Swift version \d/) ?? '').match(/Swift version [\d.]+/)?.[0];
      return err
        ? `Native preflight: the ${sim} simulation did not compile${compiler ? ` with ${compiler}` : ''}: ${err.replace(/^.*\/(\w+\.swift:\d+:\d+)/, '$1')}${/\/main\.swift:/.test(err) ? ' (main.swift is the test\'s scenario driver from tests/support/; no error was reported in the product file)' : ''}`
        : `Native preflight: the ${sim} simulation did not compile; this log has no compiler output (run the screen-geometry diagnostic or a grid on a build with the v6.8.7.3 preflight evidence).`;
    },
    evidence: L => [first(L, /PREFLIGHT_NATIVE_NOT_RUN_OR_EMPTY|NOT RUN — Swift compile failed/), first(L, /Swift version/), ...all(L, /\.swift:\d+:\d+: error: /, 4)].filter(Boolean),
  },
  {
    id: 'NATIVE_PREFLIGHT', kind: 'TEST-CODE or PRODUCT',
    test: L => first(L, NATIVE_ERROR),
    cause: L => `Native preflight: ${first(L, NATIVE_ERROR).replace(/^.*?(PREFLIGHT_NATIVE_)/, '$1')}`,
    evidence: L => all(L, /PREFLIGHT_NATIVE_|Swift version|error: /, 6),
  },
  {
    id: 'PREFLIGHT_METADATA', kind: 'TEST-CODE',
    test: L => first(L, /PREFLIGHT_(METADATA|VERSION|MANIFEST_MISSING|PARSE|SOURCE_UNAVAILABLE)/),
    cause: L => `Metadata preflight: ${all(L, /PREFLIGHT_|unregistered|missing |removed /, 4).join('; ')}`,
    evidence: L => all(L, /PREFLIGHT_|unregistered|missing |removed /, 8),
  },
  {
    id: 'TYPECHECK', kind: 'PRODUCT',
    test: L => first(L, /error TS\d+:/),
    cause: L => `Typecheck: ${all(L, /error TS\d+:/).length} error(s), first ${first(L, /error TS\d+:/)}`,
    evidence: L => all(L, /error TS\d+:/),
  },
  {
    id: 'NPM_INSTALL', kind: 'ENVIRONMENT',
    test: L => first(L, /^npm (ERR!|error) /),
    cause: L => `Dependency install: ${first(L, /^npm (ERR!|error) /)}`,
    evidence: L => all(L, /^npm (ERR!|error) /),
  },
  {
    id: 'AUTHORIZATION', kind: 'ENVIRONMENT',
    test: L => first(L, /authorization phrase required|exact lowercase 40-character|Checkout mismatch|Dirty checkout/),
    cause: L => `Start inputs: ${first(L, /authorization phrase required|exact lowercase 40-character|Checkout mismatch|Dirty checkout/).replace(/^##\[error\]/, '')}`,
    evidence: L => all(L, /##\[error\]/),
  },
  {
    id: 'PROBE_STAGE', kind: 'see each step',
    test: L => first(L, /\d+ probe\(s\) failed/),
    cause: L => `Probe stage: ${all(L, /^\s+FAIL\s{2,}/, 20).map(l => l.trim().replace(/^FAIL\s+/, '').replace(/ · (\d+ ms)$/, '')).join('; ')}`,
    evidence: L => all(L, /^\s+(FAIL|NOT RUN)\s{2,}|escalationCodes|Receipt: /, 10),
  },
  {
    id: 'GRID_BLOCKING_FAILURES', kind: 'GRID-RESULT',
    test: L => first(L, /UNQUALIFIED: missing, failed/),
    cause: L => {
      const files = all(L, /"blockingFailures"|^Bench suites: (FAILED|UNKNOWN|NATIVE PREFLIGHT FAILED)/, 40).join(' ').match(/tests\/[\w-]+\/[\w.-]+\.tsx?|native preflight FAILED [\w, -]+/gi) ?? [];
      return `The grid ran to the end and reported blocking results${files.length ? `: ${[...new Set(files)].slice(0, 12).join(', ')}` : ' (see verification.json in the run\'s artifact)'}`;
    },
    evidence: L => all(L, /^EXECUTED \d+|^Bench suites: |UNQUALIFIED: /, 6),
  },
  {
    id: 'GRID_RESULTS_ABSENT', kind: 'UNKNOWN',
    test: L => first(L, /NOT_RUN_OR_INCOMPLETE: full grid artifacts absent/),
    cause: () => 'The grid wrote no results and this log does not say why (the earlier step that stopped it printed nothing this script recognises).',
    evidence: L => all(L, /NOT_RUN_OR_INCOMPLETE/),
  },
];

/** One run's diagnosis. Never returns a guess: an unrecognised failure is UNKNOWN with the failing step's last lines. */
export function diagnoseLog(text) {
  const step = failingStep(text);
  const whole = text.split(/\r?\n/).filter(l => !isEcho(l)).map(cleanLine);
  if (!step.failed) {
    if (first(whole, /Exact-source automated full grid verified/)) return { status: 'PASS', id: 'GRID_VERIFIED', kind: 'GRID-RESULT', cause: 'The grid ran to the end and every blocking check passed (not release acceptance).', evidence: [first(whole, /Exact-source automated full grid verified/)] };
    return { status: 'NO_FAILURE_FOUND', id: 'NO_ERROR_LINE', kind: 'UNKNOWN', cause: 'No step failed in this log (cancelled, still queued, or the log is partial).', evidence: whole.filter(Boolean).slice(-3) };
  }
  const hit = RULES.find(r => r.test(step.lines));
  // The grid step records the runner's exit instead of failing (set +e), so when the grid stops early the first
  // "##[error]" is the verify step's "artifacts absent". The stop itself is earlier in the log: look there first.
  if (!hit || hit.id === 'GRID_RESULTS_ABSENT') {
    const earlier = RULES.find(r => !['GRID_BLOCKING_FAILURES', 'GRID_RESULTS_ABSENT'].includes(r.id) && r.test(whole));
    if (earlier) return { status: 'FAIL', id: earlier.id, kind: kindOf(earlier, whole), cause: earlier.cause(whole), evidence: earlier.evidence(whole) };
  }
  // A grid that ran to the end prints its failing files in the grid step, before the verify step's error: read them there.
  if (hit?.id === 'GRID_BLOCKING_FAILURES') return { status: 'FAIL', id: hit.id, kind: kindOf(hit, whole), cause: hit.cause(whole), evidence: hit.evidence(whole) };
  if (hit) return { status: 'FAIL', id: hit.id, kind: kindOf(hit, step.lines), cause: hit.cause(step.lines), evidence: hit.evidence(step.lines) };
  return { status: 'FAIL', id: 'UNRECOGNISED', kind: 'UNKNOWN', cause: `Unrecognised failure; the failing step ends: ${step.lines.filter(l => l.trim() && !/##\[error\]/.test(l)).slice(-1)[0] ?? step.errorLine}`, evidence: step.lines.filter(l => l.trim()).slice(-5) };
}

function fetchRunLog(id) {
  const r = spawnSync('gh', ['run', 'view', String(id), '--log'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`gh run view ${id} --log failed: ${(r.stderr || '').trim()}`);
  return r.stdout;
}

async function main(argv = process.argv.slice(2)) {
  const json = argv.includes('--json');
  const inputs = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--json') continue;
    if (argv[i] === '--run') { const id = argv[++i]; inputs.push({ name: `run ${id}`, text: fetchRunLog(id) }); continue; }
    inputs.push({ name: argv[i], text: readFileSync(argv[i], 'utf8') });
  }
  if (!inputs.length) { console.error('usage: node scripts/grid-diagnose.mjs <run.log> | --run <id> [...] [--json]'); return 2; }
  for (const { name, text } of inputs) {
    const d = diagnoseLog(text);
    if (json) { console.log(JSON.stringify({ input: name, ...d })); continue; }
    console.log(`${name}: ${d.status} · ${d.id} (${d.kind})\n  ${d.cause}`);
    for (const e of d.evidence) console.log(`    | ${e.length > 220 ? e.slice(0, 220) + '…' : e}`);
  }
  return 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then(c => { process.exitCode = c; }, e => { console.error(e.message); process.exitCode = 2; });
