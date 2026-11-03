/**
 * LocAI small-change qualification policy. Selection is intentionally bounded.
 * A green lightweight gate is not release qualification, and unselected tests
 * are never described as passed or safely reused.
 *
 * Usage: node scripts/qualification-policy.mjs --base origin/main [--output path] [--targets]
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MAX_AUTOMATIC_TEST_FILES = 3;
const executable = /^tests\/[^/]+\/[^/]+\.tsx?$/;
const docs = /^(?:docs\/|README(?:\.|$)|\.github\/ISSUE_TEMPLATE\/|\.github\/PULL_REQUEST_TEMPLATE\/|LICENSE$)/;
const metadata = /^(?:\.github\/|scripts\/qualification-policy(?:\.test)?\.mjs$|package(?:-lock)?\.json$|tsconfig[^/]*\.json$)/;
const finance = /^src\/(?:utils\/(?:inferenceBroker|durableBudget|billingEnvelope|executionReservation|servicePricing|exactPricing|pricingRegistry|billingReceipt|ledger|hubCost|roundtableAdmission)|data\/exactModelContracts)\./;
const tai = /^(?:src\/utils\/tai\/|scripts\/tai-(?:native|speech)\/|scripts\/locai-tai|src\/components\/(?:Tai|LabComposer))/;
const ui = /^(?:src\/components\/|src\/pages\/|src\/styles\/|src\/.*\.(?:css|scss)$)/;

const canaries = {
  tai: 'tests/live-session/tai-apple-brain.ts',
  ui: 'tests/mounted-ui/tai-composer.tsx',
  finance: 'tests/provider-wire/shared-spend-admission.tsx',
};
const isProduct = p => !/^scripts\/qualification-policy(?:\.test)?\.mjs$/.test(p) && /^(?:src\/|scripts\/|tests\/|package(?:-lock)?\.json$|vite\.config\.|tsconfig)/.test(p);

/** Pure, auditable classification; `fileExists` is injectable for unit tests. */
export function planQualification(paths, { source = null, base = null, fileExists = existsSync, maxFiles = MAX_AUTOMATIC_TEST_FILES } = {}) {
  if (!Array.isArray(paths) || paths.some(p => typeof p !== 'string' || !p || p.includes('..') || p.startsWith('/'))) {
    throw new Error('INVALID_CHANGED_PATHS: cannot establish the change set');
  }
  if (!Number.isInteger(maxFiles) || maxFiles < 0 || maxFiles > MAX_AUTOMATIC_TEST_FILES) throw new Error('INVALID_AUTOMATIC_TEST_BUDGET');
  const changed = [...new Set(paths)].sort();
  const candidates = [];
  const uncovered = [];
  const add = (path, reason) => {
    if (!fileExists(path)) { uncovered.push({ path, reason: 'Mapped canary unavailable; owner/builder must select a direct test' }); return; }
    if (!candidates.some(x => x.path === path)) candidates.push({ path, reason });
  };
  // Direct edits take priority; tests from other versions are never assumed equivalent.
  for (const path of changed) if (path.startsWith('tests/') && executable.test(path)) add(path, 'changed executable');
  const groups = new Set();
  for (const path of changed) {
    if (finance.test(path)) groups.add('finance');
    if (tai.test(path)) { groups.add('tai'); if (/^src\/components\//.test(path)) groups.add('ui'); }
    else if (ui.test(path)) groups.add('ui');
    if (path.startsWith('tests/') && !executable.test(path)) uncovered.push({ path, reason: 'Test support or non-executable changed; targeted dependency tests require review' });
    else if (path.startsWith('src/') && !finance.test(path) && !tai.test(path) && !ui.test(path)) uncovered.push({ path, reason: 'No maintained automatic canary mapping; targeted qualification required' });
    else if (path.startsWith('scripts/') && !tai.test(path) && !path.startsWith('scripts/qualification-policy')) uncovered.push({ path, reason: 'Runtime/test tooling changed; select focused tests explicitly' });
  }
  for (const group of ['finance', 'tai', 'ui']) if (groups.has(group)) add(canaries[group], `domain canary: ${group}`);
  const selected = candidates.slice(0, maxFiles);
  const deferred = candidates.slice(maxFiles).map(c => ({ ...c, reason: `${c.reason}; not run because automatic cap=${maxFiles}` }));
  const hasProductChanges = changed.some(isProduct);
  const allNonProduct = changed.every(p => docs.test(p) || metadata.test(p));
  return {
    schema: 'locai-qualification-lite/1', source, base, mode: 'LIGHTWEIGHT_ONLY_NOT_RELEASE',
    automaticTestCap: maxFiles, fullGrid: 'NOT_AUTHORIZED',
    changed, productChanged: hasProductChanges, docsOrMetadataOnly: allNonProduct,
    tests: selected.map(c => ({ ...c, suite: c.path.split('/')[1], filter: c.path.split('/')[2] })),
    deferred, uncovered,
    evidence: { previouslyPassed: 'HISTORICAL_ONLY', unselected: 'NOT_RUN_NOT_CLAIMED', ownerMac: 'PENDING', releaseQualified: false },
    scopeWarning: deferred.length || uncovered.length
      ? 'Lightweight gate has gaps requiring recorded focused/owner verification; never call this full qualification.'
      : 'Selection is a bounded canary only, not proof that every transitive dependency is covered.',
  };
}

function command(cmd, args) {
  const p = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (p.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed: ${String(p.stderr || p.error || p.stdout).slice(0, 800)}`);
  return p.stdout.trim();
}
function runCli() {
  const args = process.argv.slice(2), flag = k => { const i = args.indexOf(`--${k}`); return i < 0 ? null : args[i + 1]; };
  const base = flag('base');
  if (!base || base.startsWith('-')) throw new Error('USAGE: --base <verified ref> is required; never guess a diff base');
  const source = command('git', ['rev-parse', 'HEAD']);
  command('git', ['rev-parse', '--verify', `${base}^{commit}`]);
  const paths = command('git', ['diff', '--name-only', '--diff-filter=ACDMRT', `${base}...HEAD`, '--']).split('\n').filter(Boolean);
  const plan = planQualification(paths, { source, base });
  const out = flag('output');
  if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(plan, null, 2) + '\n'); }
  if (args.includes('--targets')) process.stdout.write(plan.tests.map(t => `${t.suite}\t${t.filter}\n`).join(''));
  else console.log(JSON.stringify(plan, null, 2));
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try { runCli(); } catch (e) { console.error(`QUALIFICATION_POLICY_ERROR: ${e.message}`); process.exitCode = 2; }
}
