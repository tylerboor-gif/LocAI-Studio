// ── scripts/quick-lane.mjs (v6.8.6.4 Gate 3) — the quick lane: always-on + change-impact, fail closed ──
//
//   npm run test:quick                          plan against origin/main, then run
//   npm run test:quick -- --base <ref>          plan against another base (CI passes the PR base or the pushed "before")
//   npm run test:quick -- --plan-only [--json]  print the plan; run nothing. The JSON's `lane` is the size of the run: files in
//                                               the queue, files alone, and the time expected for `--jobs N`
//   npm run test:quick -- --report <file>       also write the verdict and every row (with its first assertion and
//                                               last line of output) as JSON; the probe kit's ci stage reads it
//   npm run test:quick -- --pre-push            the builder's verdict before a push (v6.8.8, Ty's option A): hygiene,
//                                               the boot check (it builds, so typecheck too), the 25 always-on tests and
//                                               the tests that import a changed file directly, inside 240 s. Transitive
//                                               (E2, E3) and over-budget tests are LEFT TO THE PUSH and listed; E1,
//                                               UNCOVERED and deleted code are listed for the milestone run. Exit 0
//                                               PRE-PUSH PASS, 1 a check failed, 3 not complete (boot check NOT RUN).
//   npm run test:quick -- --no-budget           the full selection, no 240 s cap (sandbox-ci on a push runs this, so
//                                               what --pre-push left to the push is run there)
//
// Tiers and holds are data in src/utils/bench/suites.ts; timings and protected tags in scripts/quick-lane-data.json;
// the disposition of every file is in docs/TEST_DISPOSITION.md. Rules (docs/TESTING.md):
//   always-on      the 25 ALWAYS_ON_TESTS run on every build
//   change-impact  a test runs when the change touches the test itself, a file it imports by name (or through a
//                  tests/support helper), or a path it reads by name (incl. a folder it walks, e.g. 'src')
//   hygiene        scripts/check-no-artifacts.mjs runs first; a hygiene problem fails the lane (house rules 8, 11)
//   E1 broad       package files, runner, suites.ts, shared harness, tsconfig/vite config → ESCALATED (milestone run)
//                  except a suites.ts change that only adds test paths to a regression list (REGISTERED): those tests run
//   SWIFT          a changed Swift file or native simulation runs every REQUIRES_SWIFT_TESTS file; without one, a Swift test
//                  runs only when the change reaches it like any other test (v6.8.8.11: the lane is their only owner)
//   PROBE          a changed probe-kit step (scripts/probe/probes/*.mjs) no lane test reaches is covered by the probe
//                  kit on Ty's Mac: noted, not UNCOVERED (grid modernization, 2026-11-17, Ty's yes)
//   E2 no direct   a changed code file no test imports directly → run its transitive set; none → UNCOVERED
//   E3 protected   a protected module changed → also run its transitive protected tests
//   E4 budget      selection over 240 s → protected tests first, the rest deferred → ESCALATED
//   deleted code   a deleted src/scripts code file → ESCALATED (typecheck + milestone)
// Exit: 0 PASS (known failures listed), 1 a test failed, 3 ESCALATED / UNCOVERED (never a pass), 2 usage error.
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { availableParallelism, cpus, tmpdir, totalmem } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BROAD_TRIGGERS, CRITICAL_TRIGGERS } from './test-impact.mjs';
import { CODE, SCAN_ROOTS, stripComments, listFiles as listFilesIn, buildGraph as buildGraphIn, graphFromTexts, directInputs, transitiveInputs, processInputs } from './import-graph.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const BUDGET_MS = 240_000;
export const DEFAULT_TEST_MS = 5_000;
const CODE_ROOTS = /^(src|scripts|tests|server|migrations|public)\//;

/** Modules whose change also runs every protected test that reaches them (E3). */
export const PROTECTED_MODULES = [
  ...CRITICAL_TRIGGERS,
  /^scripts\/(launcher-boundary|check-auth-invariant)\.mjs$/, /^scripts\/github\//, /^scripts\/remote\//,
  /^scripts\/tai-native\/consent\.mjs$/, /^scripts\/tai-store\/(activity|telemetry|triggers)\.mjs$/,
  /^src\/utils\/tai\/(capabilities|activity|triggers|remote)\//,
  /^src\/utils\/(durableBudget|budgetErrors|fullSendAuthority|hubSpendTruth|launcherCredential|pricing|spendPosture|creativeSpend|roundtableSpend|ledgerHistory)\.ts$/,
  /(^|\/)[^/]*(egress|consent|approval|credential|keychain|Consent|Approval|Credential|Egress)[^/]*$/,
];

/** v6.8.8.3 G5 (item 4): the slowest timed rows, slowest first. */
export const slowestRows = (rows, n = 20) => rows.filter(r => Number.isFinite(r.ms)).sort((a, b) => b.ms - a.ms).slice(0, n);

/* ── The lane's files run in several lane processes at once (v6.8.8.4 session 5; one shared queue since v6.8.8.11) ─────
   Each lane process runs one file at a time (spawnSync). `--jobs N` starts N of them on ONE queue, longest recorded file
   first, and each takes the next file when it is free. Until v6.8.8.11 every process had its own list, balanced by recorded
   times, and stale times left two processes idle for up to four minutes while the third finished. Then the files that must
   run alone run, one at a time; then every file that failed beside others runs once more alone. A file that passes alone is
   named (`besideOthers`): it fails only when it shares the machine, and belongs in SERIAL_TESTS. */
/** Files that cannot share the machine, each with its reason. They run alone, after the queue. */
export const SERIAL_TESTS = Object.freeze({
  'tests/hub-execution/v6821-contained-profile.ts': 'stages and builds the whole source tree with a 3 GiB heap',
  /* v6.8.8.9 s6 (0.7): run 50223756506 named it `besideOthers` (failed beside the other lane processes, passed alone). Its
     claim is a wall-clock one: a live turn is answered within 250 ms while background work waits, measured on this machine. */
  'tests/live-session/v6865-live-beats-background.ts': 'times a live turn against a 250 ms wall-clock bound, which other lane processes on the same cores can push past',
  /* v6.9 s7: session 5's CI run named it `besideOthers`, and twice more here it failed beside other tests and passed alone. */
  'tests/mounted-ui/v6882-ui-notes.tsx': 'reads a preview within 20 ms of a fade of 60 ms, which other lane processes on the same cores can push past',
  /* v6.8.8.14 s2: run 51833536553 ran it beside the phone's other browser test, eight Chromium pages on four cores, and three files elsewhere in the lane
     failed beside them and passed alone. This one is the load, so this one runs alone. */
  'tests/mounted-ui/v68814-s2-pocket-composer.tsx': 'drives four Chromium pages at once for about a minute, which starves the timed tests in the other lane processes',
  'tests/mounted-ui/v68814-s3-pocket-files-review.tsx': 'drives several Chromium pages at once, as the phone\'s other browser tests do',
  'tests/mounted-ui/v69-s2-pocket-and-distill-ui.tsx': 'drives several Chromium pages at once, as the phone\'s other browser tests do',
  'tests/mounted-ui/v69-s4-pocket-first-light.tsx': 'drives several Chromium pages at once, as the phone\'s other browser tests do',
  /* v6.9 s6 (0.2): run 52590399285 ran it beside the lane's other files, and an older UI timing test failed beside it and passed alone. */
  'tests/mounted-ui/v69-s5-pocket-face-id.tsx': 'drives several Chromium pages at once, as the phone\'s other browser tests do',
  'tests/mounted-ui/v69-s7-stage-cards-hud-and-badge.tsx': 'drives several Chromium pages at once: the whole desktop app and two phones',
});
/** Why a file must run alone, or null. Swift tests compile a Swift program (swiftc uses every core). */
export const serialReason = (file, requiresSwift = () => false) => SERIAL_TESTS[file] ?? (requiresSwift(file) ? 'builds Swift (swiftc uses every core)' : null);
/** How many lane processes for this machine: about three quarters of its cores, at least 1 and at most 8. */
export const jobsFor = (cores) => Math.max(1, Math.min(8, Math.floor(Number(cores) * 0.75) || 1));
/**
 * The order the lane runs `files` in: `queue`, longest expected first (so no long file starts last), and `serial`, the
 * files that must run alone, each with its reason. Pure. `ms(f)` is a file's expected time.
 * @returns {{ queue: string[], serial: Array<{ file: string, why: string }> }}
 */
export function laneQueue(files, { ms = () => DEFAULT_TEST_MS, requiresSwift = () => false } = {}) {
  const serial = [], queue = [];
  for (const f of files) { const why = serialReason(f, requiresSwift); if (why) serial.push({ file: f, why }); else queue.push(f); }
  return { queue: queue.sort((a, b) => ms(b) - ms(a) || a.localeCompare(b)), serial };
}
/** How long `n` lane processes should take over `queue` (each takes the next file when it is free). Pure. */
export function expectedLaneMs(queue, n, ms = () => DEFAULT_TEST_MS) {
  const free = Array.from({ length: Math.max(1, Math.floor(n) || 1) }, () => 0);
  for (const f of queue) free[free.indexOf(Math.min(...free))] += ms(f);
  return Math.max(...free);
}
/** Take file `index` of the queue for lane process `who`: true for exactly one caller, whichever process asks first (the
 *  claim is a file created only if it does not exist, so two processes can never run the same test). */
export function claimFile(dir, index, who) {
  try { writeFileSync(join(dir, String(index)), who, { flag: 'wx' }); return true; } catch (e) { if (e?.code === 'EEXIST') return false; throw e; }
}
/** Which lane process took file `index`: null when none did, '' when the claim was cut short before its name was written. */
export const claimedBy = (dir, index) => { try { return readFileSync(join(dir, String(index)), 'utf8'); } catch { return null; } };
/** The lane's time and its five slowest files, in one line (the receipt's summary carries it). */
export const budgetLine = (ms, rows) => `quick lane ${Math.round(ms / 1000)} s; slowest: ${slowestRows(rows, 5).map(r => `${r.file} ${Math.round(r.ms / 1000)} s`).join(', ') || 'none timed'}`;

/** v6.8.8.3 corrective G5 (item 1): for deleted code files, the tests that imported each one directly at the base commit
 *  (their own imports, plus through tests/support helpers there), read from git. A deleted file then runs only those
 *  tests (the code that imported it changed too, so it selects its own tests), instead of escalating the whole lane.
 *  Returns Map<deleted path, test paths>; null when the base cannot be read (the caller escalates as before). */
export function deletedImporters(deleted, tests, base, root = ROOT) {
  if (!deleted.length) return new Map();
  const ls = spawnSync('git', ['ls-tree', '-r', '--name-only', base, '--', ...SCAN_ROOTS], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (ls.status !== 0) return null;
  const atBase = ls.stdout.split('\n').filter(f => f && CODE.test(f));
  const readers = atBase.filter(f => f.startsWith('tests/support/') || tests.includes(f));
  const text = new Map();
  const batch = spawnSync('git', ['cat-file', '--batch'], { cwd: root, input: readers.map(f => `${base}:${f}`).join('\n') + '\n', maxBuffer: 256 * 1024 * 1024 });
  if (batch.status !== 0) return null;
  const buf = batch.stdout; let at = 0;
  for (const f of readers) {
    const nl = buf.indexOf(10, at); const head = buf.slice(at, nl).toString('utf8'); at = nl + 1;
    const size = Number(head.split(' ')[2]); if (!Number.isFinite(size)) continue;
    text.set(f, buf.slice(at, at + size).toString('utf8')); at += size + 1;
  }
  const graph = graphFromTexts(atBase, text);
  const out = new Map();
  for (const path of deleted) out.set(path, tests.filter(t => text.has(t) && directInputs(graph, t).has(path)));
  return out;
}

// ── import graph: scripts/import-graph.mjs (one graph, shared with the code map); ROOT is the default root here ──
export const listFiles = (root = ROOT, dirs = SCAN_ROOTS) => listFilesIn(root, dirs);
export const buildGraph = (root = ROOT, files = listFiles(root)) => buildGraphIn(root, files);
export { directInputs, transitiveInputs, processInputs };

/** Repository paths a test names in string literals (comments stripped): 'docs/x.md', 'src/styles', join('scripts','tai-native') …
 *  A bare top folder ('src', 'scripts', …) counts only where the test walks it (readdirSync/walk/files/glob). */
const ROOT_DIR = '(?:src|scripts|tests|docs|public|server)';
export function pathTokens(source) {
  const code = stripComments(source), tokens = new Set();
  for (const m of code.matchAll(new RegExp(`['"\`](${ROOT_DIR}/[A-Za-z0-9._@\\-/]*)['"\`]`, 'g'))) { const t = m[1].replace(/\/+$/, ''); if (t.includes('/')) tokens.add(t); }   // 'docs/' alone is a prefix check, not a read
  for (const m of code.matchAll(new RegExp(`\\b(?:join|resolve)\\(\\s*((?:['"\`][A-Za-z0-9._@\\-/]+['"\`]\\s*,\\s*)+['"\`][A-Za-z0-9._@\\-/]+['"\`])`, 'g'))) {
    const parts = [...m[1].matchAll(/['"`]([^'"`]+)['"`]/g)].map(x => x[1]);
    if (new RegExp(`^${ROOT_DIR}$`).test(parts[0])) tokens.add(parts.join('/').replace(/\/+/g, '/').replace(/\/+$/, ''));
  }
  for (const m of code.matchAll(new RegExp(`\\b(?:readdirSync|readdir|walk\\w*|files|listFiles|sourceFiles|glob\\w*)\\(\\s*['"\`](${ROOT_DIR})['"\`]`, 'g'))) tokens.add(m[1]);
  return tokens;
}
const tokenCovers = (token, file) => file === token || file.startsWith(token + '/');

// ── suites.ts: a change that only registers tests (grid modernization, 2026-11-17, Ty's answer 6b) ──────────────────
/**
 * The test paths a suites.ts change registers, or null when the change does anything else. `diff` is
 * `git diff -U0 <base> -- src/utils/bench/suites.ts`; `text` is the new file. A registration adds only lines that are a
 * quoted `tests/…` path (optionally followed by a comment) or a pure comment, each inside a `*_REGRESSIONS` list or a
 * manifest's `newRegressions`. Removing or changing any line, or adding to any other list (always-on, milestone,
 * held, known failing, Swift-only, retired), is not a registration and stays E1.
 */
export function suitesRegistrationOnly(diff, text) {
  const lines = text.split('\n'), added = [];
  for (const hunk of String(diff).split('\n@@').slice(1)) {
    const m = /^ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(hunk);
    if (!m) return null;
    if ((m[1] === undefined ? 1 : Number(m[1])) !== 0) return null;          // something was removed or changed
    const start = Number(m[2]), count = m[3] === undefined ? 1 : Number(m[3]);
    for (let i = 0; i < count; i++) added.push(start - 1 + i);
  }
  if (!added.length) return null;
  const paths = [];
  for (const i of added) {
    const line = lines[i] ?? '';
    if (/^\s*(\/\/.*|\/\*.*\*\/)?\s*$/.test(line)) continue;                   // a comment or blank line
    const entry = /^\s*'(tests\/[^']+)',?\s*(\/\/.*)?$/.exec(line);
    if (!entry) return null;
    let owner = null;
    for (let j = i; j >= 0 && !owner; j--) {
      if (/\bnewRegressions\s*:/.test(lines[j])) owner = 'newRegressions';
      else if (/^(?:export\s+)?const\s+(\w+)/.test(lines[j])) owner = /^(?:export\s+)?const\s+(\w+)/.exec(lines[j])[1];
    }
    if (!owner || !(owner === 'newRegressions' || /_REGRESSIONS$/.test(owner))) return null;
    paths.push(entry[1]);
  }
  return paths;
}
const PROBE_STEP = /^scripts\/probe\/probes\/[^/]+\.(mjs|d\.mts)$/;

/* ── v6.8.8.6 Gate 0 (item 2): a model record change runs every test that names the models it adds or edits ─────────────
   Cause (12-04, the GPT-6.2 Sol and Astra job): four tests used gpt-6.2-sol and gpt-6.2-astra as made-up "unknown" models.
   They name the id as text and import no record, so the job's lane never chose them, and they failed only on the build
   branch. Now a change to one of these files also selects every test whose source names an id the change adds, edits or
   removes. */
export const RECORD_FILES = Object.freeze(['src/data/exactModelContracts.ts', 'src/data/geminiArgonContract.ts', 'src/data/generativeModelContracts.ts']);
/** A record's first line names its model: `  id: 'gemini-4-neon', …` or `    provider: 'openai', model: 'gpt-6.2-sol', …`. */
const RECORD_ID_LINE = /^\s*(?:provider:\s*'[a-z0-9-]+',\s*)?(?:model|id):\s*'([a-z][a-z0-9.-]*)'/;
/** Each record's text, by model id: from its id line to the next record's id line (the last to the end). Lines before the
 *  first record (imports, types) belong to none. A comment just above a record counts with the record before it, so a
 *  change there also selects that neighbour's tests: more tests, never fewer. */
export function recordSpans(text) {
  const lines = String(text ?? '').split('\n'), starts = [];
  lines.forEach((l, i) => { const m = RECORD_ID_LINE.exec(l); if (m) starts.push({ id: m[1], i }); });
  const spans = new Map();
  starts.forEach((s, k) => spans.set(s.id, (spans.get(s.id) ?? '') + lines.slice(s.i, k + 1 < starts.length ? starts[k + 1].i : lines.length).join('\n')));
  return spans;
}
/** The model ids whose record text differs between the two versions of a record file: added, edited or removed. Pure. */
export function changedRecordIds(oldText, newText) {
  const before = recordSpans(oldText), after = recordSpans(newText), ids = new Set();
  for (const [id, body] of after) if (before.get(id) !== body) ids.add(id);
  for (const id of before.keys()) if (!after.has(id)) ids.add(id);
  return [...ids].sort();
}
/** Does this source name the model id as a whole id (not a longer id it is the start of, such as `…-fixture`)? */
export const namesModelId = (source, id) => new RegExp(`(?<![A-Za-z0-9_.-])${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_-]|\\.[A-Za-z0-9])`).test(stripComments(String(source ?? '')));
/** The ids each changed record file adds, edits or removes, read from git (`base` is the merge base; the new side is HEAD
 *  or the working tree). A file git cannot read at the base (a new file) counts every record as added. */
export function recordIdsChanged(changed, base, { root = ROOT, committedOnly = false } = {}) {
  const ids = new Set();
  for (const c of changed) {
    if (!RECORD_FILES.includes(c.path)) continue;
    const show = ref => { const r = spawnSync('git', ['show', `${ref}:${c.path}`], { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }); return r.status === 0 ? r.stdout : ''; };
    const now = c.deleted ? '' : committedOnly ? show('HEAD') : (() => { try { return readFileSync(join(root, c.path), 'utf8'); } catch { return ''; } })();
    for (const id of changedRecordIds(show(base), now)) ids.add(id);
  }
  return [...ids].sort();
}

/* ── v6.8.8.6 Gate 0 (item 1): every test that failed in the branch's last finished sandbox run runs again ──────────────
   Cause (12-04): run 47425541068 went green on a commit where tests/exact-models/frontier-contracts.ts was failing: the
   lane planned from the push's "before", and the repair did not touch that test's files, so it was not chosen. The
   failed files are read by scripts/ci-last-failed.mjs from that run's kept artifact and passed here as `carried`. */
export const CARRIED_WHY = 'failed in this branch\'s last finished sandbox run';

/* ── v6.8.8.6 session 2 Gate H (GATE_0 Q1, Ty: build the rule): a slow test that only names a changed data file ────────
   Run 47444777502: a ten-line change to src/data/priceChangeLog.ts chose tests/hub-execution/v6885-gate-l-rehearsal.ts
   (65 s of the lane's 72 s) only because it lists that path as text in a mocked plan; it never runs the data. A test
   that reaches a changed pure-data file only by naming its path (no import, direct or through other files) and whose
   recorded time is over GRID_LEFT_MS is listed as left to the grid and not run. A test that imports the file always
   runs; a test with no recorded time is not left (the rule needs a recorded time). */
export const PURE_DATA = /^src\/data\/[^/]+\.(?:ts|json)$/;
export const GRID_LEFT_MS = 5_000;
export const GRID_LEFT_WHY = 'left to the grid';

/** Z3: the runtime twin of a type declaration (`x.d.mts` → `x.mjs`, `x.d.ts` → `x.js`) when the twin is a file of the
 *  repository (`files`: a Set of root-relative paths), else null. Pure. */
export function declarationTwin(path, files) {
  const m = /^(.*)\.d\.(m?)ts$/.exec(path);
  if (!m) return null;
  const twin = `${m[1]}.${m[2] ? 'mjs' : 'js'}`;
  return files?.has?.(twin) ? twin : null;
}

/** v6.8.8.11: what a Swift test compiles. The Swift sources (the apps' and the simulations' scenarios) and the scripts that
 *  build and run the simulations. Everything else a Swift test uses reaches it by import, like any other test. */
export const SWIFT_INPUT = /\.swift$|^scripts\/tai-native\/[^/]+-sim\.mjs$/;

// ── the plan ────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * @param changed  [{ path, deleted? }] repository-relative
 * @param suites   { ALWAYS_ON_TESTS, MILESTONE_ONLY_TESTS, HELD_TESTS, KNOWN_FAILING, RETIRED_TESTS }
 * @param tests    executable test files on disk
 * @param data     { timingsMs, protected }
 */
export function planQuickLane({ changed, suites, tests, graph, data, budgetMs = BUDGET_MS, suitesRegistered = null, prePush = false, deletedTests = null, carried = [], modelIds = [] }) {
  const tier = f => suites.ALWAYS_ON_TESTS.includes(f) ? 'always-on' : suites.MILESTONE_ONLY_TESTS.includes(f) ? 'milestone' : 'change-impact';
  const held = new Set(suites.HELD_TESTS.map(h => h.file));
  const ms = f => data.timingsMs[f] ?? DEFAULT_TEST_MS;
  const isProtected = f => (data.protected[f] ?? []).length > 0;
  const memo = new Map();
  const direct = new Map(tests.map(t => [t, directInputs(graph, t)]));
  const started = new Map(tests.map(t => [t, processInputs(graph, t, direct.get(t))]));   // Gate 0 (0.2): processes a test starts
  // Script tests (*.test.mjs) carry paths as fixture data, so they are selected by import only.
  const tokens = new Map(tests.map(t => [t, t.endsWith('.test.mjs') ? new Set() : pathTokens(graph.text.get(t) ?? '')]));
  const selected = new Map();   // test → reason
  const deferred = new Map();   // milestone-tier or held tests the change touches (not run here)
  const onPush = new Map();     // pre-push only: tests left to the push (sandbox-ci runs them with no budget)
  const leave = (t, why) => { if (!held.has(t) && tier(t) === 'change-impact' && !selected.has(t) && !onPush.has(t)) onPush.set(t, why); };
  const escalations = [];
  const notes = [];
  const gridLeft = new Map();   // Gate H: slow tests that only name a changed data file; run only if picked otherwise
  const pick = (t, why) => {
    if (held.has(t)) { deferred.set(t, `held: ${why}`); return; }
    if (tier(t) === 'milestone') { deferred.set(t, `milestone tier: ${why}`); return; }
    if (tier(t) === 'always-on') return;   // already running
    if (!selected.has(t)) selected.set(t, why);
  };
  for (const { path, deleted } of changed) {
    const broad = BROAD_TRIGGERS.find(r => r.test(path));
    if (broad && path === 'src/utils/bench/suites.ts' && Array.isArray(suitesRegistered) && !deleted) {
      notes.push({ code: 'REGISTERED', path, detail: `only registers ${suitesRegistered.length} test(s); they run` });
      for (const t of suitesRegistered) if (tests.includes(t)) pick(t, 'registered in suites.ts');
      continue;
    }
    if (broad) { escalations.push({ code: 'E1', path, detail: 'broad change: every test may be affected' }); continue; }
    if (deleted && CODE_ROOTS.test(path) && CODE.test(path) && !path.startsWith('tests/')) {
      // v6.8.8.3 G5 (item 1): the tests that imported it at the base run (deletedTests, read from git); only when the base
      // cannot be read does a deleted file escalate as before.
      const importers = deletedTests?.get(path);
      if (!importers) { escalations.push({ code: 'DELETED', path, detail: 'deleted code file: rely on typecheck and the milestone lane' }); continue; }
      for (const t of importers) pick(t, `imported ${path} at the base`);
      notes.push({ code: 'DELETED_IMPORTERS', path, detail: importers.length ? `deleted; ${importers.length} test(s) imported it at the base and run` : 'deleted; no test imported it at the base (typecheck covers the rest)' });
      continue;
    }
    // A changed test file always runs (held ones too, as information; milestone ones too, because they changed).
    if (tests.includes(path)) { if (held.has(path)) deferred.set(path, 'held test changed'); else selected.set(path, 'test file changed'); continue; }
    /* v6.8.8.8 s10Z (Z3). The PAUSE run 49172646709 was ESCALATED (UNCOVERED) only because scripts/tai-native/hands-acts.d.mts
       changed: a type declaration is planned by its own imports, and no test imports a declaration file (TypeScript
       resolves `hands-acts.mjs` to it at type-check time; the tests import the .mjs). A declaration (.d.mts, .d.ts) with a
       runtime twin (.mjs, .js) is planned as its twin: the tests that reach the twin run, and the typecheck checks it. */
    const at = declarationTwin(path, graph.files) ?? path;
    let hits = 0;   // tests that run in this lane (always-on or change-impact) and touch the file
    for (const t of tests) {
      const runnable = !held.has(t) && tier(t) !== 'milestone';
      if (direct.get(t).has(at)) { pick(t, `imports ${at}${at === path ? '' : ` (the runtime twin of ${path})`}`); if (runnable) hits++; continue; }
      // v6.8.9 s1 Gate 0 (0.2): a file of a process the test starts (directly or through a file it imports) selects the
      // test; it is not direct coverage, so E2 still runs the file's transitive set when nothing imports it.
      if (started.get(t).has(at)) { pick(t, `starts a process that reaches ${at}`); continue; }
      const tok = [...tokens.get(t)].find(k => tokenCovers(k, path) || (at !== path && tokenCovers(k, at)));
      // A folder walk ('src', 'src/styles') selects the test but is not coverage of this file, so E2 can still apply.
      // Exception: a stylesheet has no import graph, so tests that read the whole cascade folder (src/styles) cover it.
      if (tok && PURE_DATA.test(path) && tier(t) === 'change-impact' && !held.has(t) && (data.timingsMs[t] ?? 0) > GRID_LEFT_MS && !transitiveInputs(graph, t, memo).has(path)) {
        if (!gridLeft.has(t)) gridLeft.set(t, `${GRID_LEFT_WHY}: names ${path} as text only (no import) and its recorded time is ${Math.round(data.timingsMs[t] / 1000)} s`);
        continue;
      }
      if (tok) { pick(t, `reads ${tok === path ? path : `${tok}/`} by path`); if (runnable && (tok === path || (path.endsWith('.css') && tok.includes('/')))) hits++; }
    }
    const code = CODE_ROOTS.test(path) && CODE.test(path) && !deleted;
    if (code && hits === 0) {
      const reach = tests.filter(t => !held.has(t) && tier(t) !== 'milestone' && transitiveInputs(graph, t, memo).has(at));
      if (!reach.length && PROBE_STEP.test(path)) notes.push({ code: 'PROBE', path, detail: 'a probe-kit step: covered by the probe kit on Ty\'s Mac, not by a lane test' });
      else if (!reach.length) escalations.push({ code: 'UNCOVERED', path, detail: 'no always-on or change-impact test reaches this file' });
      else if (prePush) { notes.push({ code: 'E2', path, detail: `no direct test; its ${reach.length} transitive tests run on the push` }); for (const t of reach) leave(t, `transitively reaches ${path} (E2)`); }
      else { notes.push({ code: 'E2', path, detail: `no direct test; running ${reach.length} transitive` }); for (const t of reach) pick(t, `transitively reaches ${path} (E2)`); }
    }
    if (code && PROTECTED_MODULES.some(r => r.test(path))) {
      const reach = tests.filter(t => isProtected(t) && transitiveInputs(graph, t, memo).has(path));
      if (prePush) { notes.push({ code: 'E3', path, detail: `protected module; its ${reach.length} protected tests that reach it run on the push (direct importers run now)` }); for (const t of reach) leave(t, `protected test reaching ${path} (E3)`); }
      else {
        notes.push({ code: 'E3', path, detail: `protected module; running ${reach.length} protected tests that reach it` });
        for (const t of reach) pick(t, `protected test reaching ${path} (E3)`);
      }
    }
  }
  /* v6.8.8.11: a Swift file is read by a simulation script, not by the test that starts it, so no single test can be chosen
     from its path. Any change to one runs every Swift test, in any tier except held; no change runs none for that reason.
     Before this a separate sandbox step ran all of them on every push (3 minutes), and the lane then ran some again. */
  const swift = changed.filter(c => SWIFT_INPUT.test(c.path)).map(c => c.path);
  if (swift.length) {
    const all = (suites.REQUIRES_SWIFT_TESTS ?? []).filter(t => tests.includes(t));
    const why = `builds Swift; ${swift.length === 1 ? `${swift[0]} changed` : `${swift.length} Swift files or simulations changed`}`;
    for (const t of all) { if (held.has(t)) deferred.set(t, `held: ${why}`); else if (tier(t) !== 'always-on' && !selected.has(t)) selected.set(t, why); }
    notes.push({ code: 'SWIFT', path: null, detail: `${swift.length} Swift file(s) or simulation(s) changed; all ${all.length} Swift tests run` });
  }
  // Gate 0 (item 2): the tests that name a model the record change adds, edits or removes.
  if (modelIds.length) {
    let named = 0;
    for (const t of tests) {
      const id = modelIds.find(m => namesModelId(graph.text.get(t) ?? '', m));
      if (id) { named++; pick(t, `names ${id}, a model the record change adds or edits`); }
    }
    notes.push({ code: 'MODEL_IDS', path: null, detail: `record change touches ${modelIds.join(', ')}; ${named} test(s) name one of them` });
  }
  // Gate 0 (item 1): a test that failed in the branch's last finished run runs again, whatever this push changed. Like a
  // changed test it runs in any tier except held; a path no longer on disk is named and skipped.
  if (carried.length) {
    const gone = [];
    for (const t of carried) {
      if (!tests.includes(t)) { gone.push(t); continue; }
      if (held.has(t)) deferred.set(t, `held: ${CARRIED_WHY}`);
      else if (tier(t) !== 'always-on' && !selected.has(t)) selected.set(t, CARRIED_WHY);
    }
    notes.push({ code: 'CARRIED', path: null, detail: `${carried.length} test(s) that ${CARRIED_WHY} run again${gone.length ? `; no longer a test file here: ${gone.join(', ')}` : ''}` });
  }
  // Gate H: a test left to the grid that nothing else chose is listed, not run.
  const leftToGrid = [...gridLeft].filter(([t]) => !selected.has(t));
  for (const [t, why] of leftToGrid) deferred.set(t, why);
  if (leftToGrid.length) notes.push({ code: 'GRID_LEFT', path: null, detail: `${leftToGrid.length} slow test(s) name a changed data file as text only; left to the grid: ${leftToGrid.map(([t]) => t).join(', ')}` });
  let run = [...selected.keys()];
  const total = run.reduce((s, t) => s + ms(t), 0);
  if (total > budgetMs) {
    const prot = run.filter(isProtected).sort((a, b) => ms(a) - ms(b));
    const kept = []; let spent = 0;
    for (const t of prot) { if (spent + ms(t) > budgetMs && kept.length) break; kept.push(t); spent += ms(t); }
    if (prePush) {
      // Protected tests first, then the quickest of the rest, while the budget lasts; everything else runs on the push.
      for (const t of run.filter(t => !isProtected(t)).sort((a, b) => ms(a) - ms(b))) { if (spent + ms(t) > budgetMs) break; kept.push(t); spent += ms(t); }
      for (const t of run.filter(t => !kept.includes(t))) { onPush.set(t, `over the ${budgetMs / 1000} s budget: ${selected.get(t)}`); }
      notes.push({ code: 'E4', path: null, detail: `selection ${Math.round(total / 1000)} s > ${budgetMs / 1000} s budget; running ${kept.length} now, ${run.length - kept.length} on the push` });
    } else {
      for (const t of run.filter(t => !kept.includes(t))) deferred.set(t, `over budget (E4): ${selected.get(t)}`);
      escalations.push({ code: 'E4', path: null, detail: `selection ${Math.round(total / 1000)} s > ${budgetMs / 1000} s budget; ran ${kept.length} protected tests, deferred ${run.length - kept.length}` });
    }
    run = kept;
  }
  const alwaysOn = [...suites.ALWAYS_ON_TESTS];
  return {
    alwaysOn,
    changeImpact: run.map(t => ({ file: t, why: selected.get(t), protected: isProtected(t) })),
    deferred: [...deferred].map(([file, why]) => ({ file, why })),
    onPush: [...onPush].map(([file, why]) => ({ file, why })),
    escalations, notes,
    estimateMs: [...alwaysOn, ...run].reduce((s, t) => s + ms(t), 0),
    verdictCap: prePush ? 'PRE_PUSH' : escalations.length ? (escalations.every(e => e.code === 'UNCOVERED') ? 'UNCOVERED' : 'ESCALATED') : 'PASS_ELIGIBLE',
  };
}

// ── inputs from git and the suites module ───────────────────────────────────────────────────────────────────────
export function changedFiles(base, { root = ROOT, includeWorkingTree = true } = {}) {
  const git = args => { const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' }); if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr.trim()}`); return r.stdout; };
  const rows = git(['diff', '--name-status', '--no-renames', `${base}...HEAD`]).split('\n').filter(Boolean).map(l => l.split('\t'));
  const out = new Map(rows.map(([s, p]) => [p, { path: p, deleted: s === 'D' }]));
  if (includeWorkingTree) for (const l of git(['status', '--porcelain', '--no-renames', '--untracked-files=all']).split('\n').filter(Boolean)) { const p = l.slice(3); out.set(p, { path: p, deleted: l.slice(0, 2).includes('D') }); }
  return [...out.values()].sort((a, b) => a.path.localeCompare(b.path));
}

export async function loadSuites(root = ROOT) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(root, 'src/utils/bench/suites.ts')], bundle: true, format: 'esm', platform: 'node', write: false });
  return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
}
export const executableTests = (suites, root = ROOT) => listFiles(root, ['tests']).filter(f => suites.isExecutableTestPath(f));
/** Node test files beside the scripts they test (`node --test`); change-impact like any other test. */
export const scriptTests = (root = ROOT) => listFiles(root, ['scripts']).filter(f => f.endsWith('.test.mjs'));

// ── running files (one lane process) ───────────────────────────────────────────────────────────────────────────
/** One lane process's runner: each file in turn, in its own Node process (run-bundled-test.mjs), output echoed. With
 *  `rerun`, a failing file runs once more and a pass the second time is FLAKY (v6.8.7.1 Gate 0). Returns the rows. */
/** The files a plan runs. */
export const plannedFiles = (plan) => [...plan.alwaysOn, ...plan.changeImpact.map(c => c.file)];
/** v6.9 s3: how large the run of a plan is, counted as the lane itself counts it (`runQueue`'s first line). Pure. */
export function laneSize(plan, { jobs = 1, ms = () => DEFAULT_TEST_MS, requiresSwift = () => false } = {}) {
  const { queue, serial } = laneQueue(plannedFiles(plan), { ms, requiresSwift });
  return { files: queue.length + serial.length, queue: queue.length, serial: serial.length, expectedMs: expectedLaneMs(queue, Math.min(jobs, queue.length), ms) + serial.reduce((s, x) => s + ms(x.file), 0) };
}
async function laneRunner(suites) {
  const { runBundledTestDetailed } = await import('./run-bundled-test.mjs');
  const { NOT_RUN_MACOS, onlySwiftMissing, swiftPresent } = await import('./test-verdict.mjs');
  const swift = swiftPresent(), requiresSwift = suites.requiresSwift ?? (() => false);
  const known = new Map(suites.KNOWN_FAILING.map(k => [k.file, k]));
  // `node --test` inside another `node --test` runs nothing and exits 0, so a script test never inherits that mark.
  // One run: { exitCode, output }. Output is captured (and echoed) so the verdict can name the first assertion.
  const runOnce = async f => {
    if (f.endsWith('.test.mjs')) { const r = spawnSync(process.execPath, ['--test', f], { cwd: ROOT, encoding: 'utf8', timeout: 600_000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, NODE_TEST_CONTEXT: undefined } }); process.stdout.write(`${r.stdout ?? ''}${r.stderr ?? ''}`); return { exitCode: r.status ?? 1, output: `${r.stdout ?? ''}${r.stderr ?? ''}` }; }
    try {
      const r = await runBundledTestDetailed(f, `quick-${f.replace(/\W+/g, '-')}`, [], { capture: true, analyze: false });
      const output = `${r.buildError ? `could not build ${f}: ${r.buildError}\n` : ''}${r.stdout ?? ''}${r.stderr ?? ''}`;
      process.stdout.write(output);
      return { exitCode: r.buildError ? 1 : (r.exitCode ?? 1), output, timedOut: !!r.timedOut };
    } catch (e) { console.error(`  could not build ${f}: ${e?.message ?? e}`); return { exitCode: 1, output: `could not build ${f}: ${e?.message ?? e}` }; }
  };
  const statusOf = (f, r) => r.exitCode === 0 ? 'PASS' : requiresSwift(f) && !swift && onlySwiftMissing(r.output) ? NOT_RUN_MACOS : 'FAILED';
  /** `take(index)` false leaves a file to the lane process that has it; `onRows` gets the rows so far after every file. */
  async function runFiles(files, { rerun = true, onFile = () => {}, take = () => true, onRows = () => {} } = {}) {
    const rows = [];
    for (const [index, f] of files.entries()) {
      if (!take(index)) continue;
      onFile(f);
      console.log(`\n━━ ${f} ━━`);
      const startedMs = Date.now();
      let r = await runOnce(f), status = statusOf(f, r);
      if (rerun && status === 'FAILED' && !known.has(f)) {
        console.log(`  ${f} failed once; rerunning it once`);
        const r2 = await runOnce(f), s2 = statusOf(f, r2);
        if (s2 === 'PASS') status = 'FLAKY'; else { status = s2; r = { exitCode: r2.exitCode, output: r2.output || r.output }; }
      }
      rows.push({ file: f, status: known.has(f) && status === 'FAILED' ? 'KNOWN' : status, message: status === 'FAILED' ? r.output : undefined, exitCode: r.exitCode, timedOut: !!r.timedOut, ms: Date.now() - startedMs });
      onRows(rows);
    }
    return rows;
  }
  return { runFiles, known, requiresSwift };
}

/* ── Every lane process has a deadline, and the wait for it has its own lines in the log (v6.8.8.6 Gate 0, item 5) ─────
   Cause (run 47426986154, attempt 1): a bundled test has no time limit of its own, one ran on, and the lane waited 40
   minutes for its process, printing nothing about the wait, until the run was cancelled. So:
     · each lane process writes the file it is running; while they run, the lane prints every minute which one it waits
       for, the file it is on, for how long, and its deadline;
     · each writes its rows after every file, so a process past its deadline is ended and only the file it was on is FAILED,
       naming the process, the file and the deadline (never a pass). The others go on taking files from the queue. A file
       no process took (they all ended) is FAILED too;
     · the files that run alone, and the reruns alone, each run in one more lane process with the same rules.
   A deadline is never under 10 minutes: three times the expected time, at least 10 minutes. */
export const LANE_DEADLINE_FLOOR_MS = 600_000;
export const laneDeadlineMs = (expectedMs) => Math.max(LANE_DEADLINE_FLOOR_MS, 3 * (Number(expectedMs) || 0));
/** The rows of a lane process that ended or was ended: what it reported, and each missing file as FAILED with the reason. */
export function rowsOfLaneProcess(files, got, { label, code, timedOut = false, deadlineMs = 0, runningFile = null, isKnown = () => false }) {
  return files.map(f => got.find(x => x.file === f) ?? {
    file: f, status: isKnown(f) ? 'KNOWN' : 'FAILED', exitCode: 1, timedOut,
    message: timedOut
      ? `${label} passed its deadline of ${Math.round(deadlineMs / 1000)} s and was ended${runningFile ? ` while running ${runningFile}` : ''}; ${f === runningFile ? 'this file was running then' : 'this file had not reported'}`
      : `the lane process for ${label} ended (exit ${code}) before ${f} reported`,
  });
}

/** What each running lane process is on now, by name (the wait lines read it). */
const LANE_NOW = new Map();
/** One lane process (this script with --run-files) over `files`, with its own temp folder, a deadline and a file naming
 *  what it runs now. With `claims` it shares `files` with the other lane processes and answers only for those it took.
 *  Resolves { code, timedOut, rows, logPath, runningFile, ms }. Never rejects. */
async function laneProcess(files, { dir, name, deadlineMs, rerun = false, label, isKnown, claims = null }) {
  const listPath = join(dir, `${name}.json`), rowsPath = join(dir, `${name}.rows.json`), logPath = join(dir, `${name}.log`), nowPath = join(dir, `${name}.now`), tmp = join(dir, `tmp-${name}`);
  writeFileSync(listPath, JSON.stringify(files)); mkdirSync(tmp, { recursive: true });
  const out = openSync(logPath, 'w'), started = Date.now(), self = fileURLToPath(import.meta.url);
  const now = () => { try { const [file, at] = readFileSync(nowPath, 'utf8').split('\t'); return { file, sinceMs: Date.now() - Number(at) }; } catch { return { file: null, sinceMs: 0 }; } };
  return new Promise(done => {
    let timedOut = false, ended = false;
    const child = spawn(process.execPath, [self, '--run-files', listPath, '--rows-out', rowsPath, '--now-out', nowPath, ...(claims ? ['--claims', claims, '--name', name] : []), ...(rerun ? ['--rerun'] : [])], { cwd: ROOT, stdio: ['ignore', out, out], env: { ...process.env, TMPDIR: tmp }, detached: process.platform !== 'win32' });
    const kill = () => { timedOut = true; try { process.kill(-child.pid, 'SIGKILL'); } catch { try { child.kill('SIGKILL'); } catch { /* gone */ } } };
    const timer = setTimeout(kill, deadlineMs);
    const finish = code => {
      if (ended) return; ended = true; clearTimeout(timer); closeSync(out); LANE_NOW.delete(name);
      let got = []; try { const kept = JSON.parse(readFileSync(rowsPath, 'utf8')); if (Array.isArray(kept)) got = kept; } catch { /* each missing file is reported below */ }
      const mine = claims ? files.filter((_, i) => claimedBy(claims, i) === name) : files;
      const running = timedOut ? now().file : null;
      done({ code, timedOut, logPath, runningFile: running, ms: Date.now() - started, rows: rowsOfLaneProcess(mine, got, { label, code, timedOut, deadlineMs, runningFile: running, isKnown }) });
    };
    child.on('error', () => finish('spawn error'));
    child.on('exit', (code, signal) => finish(code ?? signal));
    LANE_NOW.set(name, { now, started, deadlineMs });
  });
}

/** The queue, run by `jobs` lane processes at once (each with its own temp folder, its output kept in a file and printed
 *  when all have ended), then the files that run alone, then each file that failed beside others once more alone. Returns
 *  the rows. Every part has a deadline (`deadlineOf` its expected time) and its own lines in the log. */
export async function runQueue(list, jobs, { ms, requiresSwift, known, deadlineOf = laneDeadlineMs }) {
  const cores = typeof availableParallelism === 'function' ? availableParallelism() : cpus().length;
  const { queue, serial } = laneQueue(list, { ms, requiresSwift });
  const n = Math.min(jobs, queue.length);
  const dir = mkdtempSync(join(tmpdir(), 'locai-quick-lane-')), claims = join(dir, 'claims');
  mkdirSync(claims);
  const isKnown = f => known.has(f);
  const sum = files => files.reduce((s, f) => s + ms(f), 0);
  const expected = expectedLaneMs(queue, n, ms), deadlineMs = deadlineOf(expected);
  const nameOf = k => `process-${k}`, labelOf = k => `lane process ${k} of ${n}`;
  console.log(`\n━━ quick lane: ${queue.length} files in one queue for ${n} lane processes at once (this machine: ${cores} cores, ${Math.round(totalmem() / 2 ** 30)} GiB; about ${Math.round(expected / 1000)} s expected, deadline ${Math.round(deadlineMs / 1000)} s each), then ${serial.length} alone ━━`);
  for (const s of serial) console.log(`  alone: ${s.file} (${s.why})`);
  const t0 = Date.now(), open = new Set(Array.from({ length: n }, (_, k) => k + 1));
  // While they run: every minute, which lane processes the lane waits for and what each is running (its own line in the log).
  const waitLine = setInterval(() => {
    for (const k of open) {
      const w = LANE_NOW.get(nameOf(k)); if (!w) continue;
      const at = w.now();
      console.log(`━━ quick lane: waiting for ${labelOf(k)} (${Math.round((Date.now() - w.started) / 1000)} s of its ${Math.round(w.deadlineMs / 1000)} s deadline${at.file ? `; running ${at.file} for ${Math.round(at.sinceMs / 1000)} s` : ''}) ━━`);
    }
  }, 60_000);
  const results = await Promise.all([...open].map(k => laneProcess(queue, { dir, name: nameOf(k), deadlineMs, label: labelOf(k), isKnown, claims }).then(r => {
    open.delete(k);
    console.log(`\n━━ quick lane: ${labelOf(k)} ${r.timedOut ? `passed its deadline of ${Math.round(deadlineMs / 1000)} s and was ended${r.runningFile ? ` while running ${r.runningFile}` : ''}` : 'ended'}: ${r.rows.length} files in ${Math.round(r.ms / 1000)} s (exit ${r.code})${open.size ? `; still running: ${[...open].join(', ')}` : '; all have ended'} ━━`);
    return { ...r, k };
  })));
  clearInterval(waitLine);
  const queueMs = Date.now() - t0, rows = [];
  for (const r of results) {
    console.log(`\n━━ quick lane: ${labelOf(r.k)}: its output ━━`);
    try { process.stdout.write(readFileSync(r.logPath, 'utf8')); } catch { console.log('  (no output kept)'); }
    rows.push(...r.rows.map(row => ({ ...row, process: r.k })));
  }
  /* Every file of the queue has a row or it is FAILED, read from the rows and not from the claims: a file no process took
     (they all ended), and one whose claim was cut short (a full disk, a kill), which names no process. Never a pass. */
  const reported = new Set(rows.map(r => r.file));
  rows.push(...rowsOfLaneProcess(queue.filter(f => !reported.has(f)), [], { label: 'the queue', code: 'no lane process reported it', isKnown }));
  // Then the files that run alone, then each file that failed beside others once more alone. One lane process each, with its
  // own deadline; the start and the end each have their own line in the log.
  const after = async (files, { name, label, rerun }) => {
    if (!files.length) return [];
    const deadline = deadlineOf(sum(files) * (rerun ? 2 : 1));
    console.log(`━━ quick lane after the queue: ${label}: ${files.length} file(s), deadline ${Math.round(deadline / 1000)} s ━━`);
    const r = await laneProcess(files, { dir, name, deadlineMs: deadline, rerun, label: `the lane's ${label}`, isKnown });
    try { process.stdout.write(readFileSync(r.logPath, 'utf8')); } catch { /* the rows carry the outcome */ }
    console.log(`━━ quick lane after the queue: ${label} ${r.timedOut ? `passed its deadline and was ended${r.runningFile ? ` while running ${r.runningFile}` : ''}` : 'ended'} in ${Math.round(r.ms / 1000)} s ━━`);
    return r.rows;
  };
  const s0 = Date.now();
  rows.push(...await after(serial.map(s => s.file), { name: 'alone', label: 'files that run alone', rerun: true }));
  const serialMs = Date.now() - s0, a0 = Date.now();
  const besides = rows.filter(x => x.process && x.status === 'FAILED' && !x.timedOut);
  for (const row of besides) console.log(`  ${row.file} failed beside others; running it once more alone`);
  const again = await after(besides.map(r => r.file), { name: 'reruns', label: 'reruns alone', rerun: false });
  for (const row of besides) {
    const a = again.find(x => x.file === row.file); if (!a) continue;
    if (a.status === 'PASS') Object.assign(row, { status: 'FLAKY', besideOthers: true, message: undefined, exitCode: 0 });
    else Object.assign(row, { message: a.message ?? row.message, exitCode: a.exitCode, timedOut: a.timedOut });
  }
  console.log(`\nQuick lane timing: ${queue.length} files on ${n} lane processes ${Math.round(queueMs / 1000)} s · ${serial.length} alone ${Math.round(serialMs / 1000)} s · reruns alone ${Math.round((Date.now() - a0) / 1000)} s · ${cores} cores`);
  rmSync(dir, { recursive: true, force: true });
  return rows;
}

// ── CLI ─────────────────────────────────────────────────────────────────────────────────────────────────────────
async function main(argv = process.argv.slice(2)) {
  const flag = n => { const i = argv.indexOf(`--${n}`); return i === -1 ? undefined : argv[i + 1]; };
  const base = flag('base') ?? 'origin/main';
  const suites = await loadSuites();
  /* A lane process: run the listed files, one at a time (with --claims, only those no other lane process took), and write
     their rows after each one. No plan, no hygiene, no verdict: the lane that planned does those. A failure is not rerun
     here unless asked (it reruns alone later). */
  if (flag('run-files')) {
    const files = JSON.parse(readFileSync(flag('run-files'), 'utf8'));
    const { runFiles } = await laneRunner(suites);
    const rowsOut = flag('rows-out'), nowOut = flag('now-out'), claims = flag('claims'), name = flag('name') ?? '';
    const save = rows => { writeFileSync(`${rowsOut}.part`, JSON.stringify(rows)); renameSync(`${rowsOut}.part`, rowsOut); };   // a process ended mid-write leaves the last whole file
    save([]);
    await runFiles(files, {
      rerun: argv.includes('--rerun'),
      take: index => !claims || claimFile(claims, index, name),
      onFile: f => { if (nowOut) { try { writeFileSync(nowOut, `${f}\t${Date.now()}`); } catch { /* a convenience */ } } },   // for the lane's wait lines
      onRows: save,
    });
    return 0;
  }
  const data = JSON.parse(readFileSync(join(ROOT, 'scripts/quick-lane-data.json'), 'utf8'));
  const tests = [...executableTests(suites), ...scriptTests()];
  const changed = changedFiles(base, { includeWorkingTree: !argv.includes('--committed-only') });
  let suitesRegistered = null;
  if (changed.some(c => c.path === 'src/utils/bench/suites.ts' && !c.deleted)) {
    // The same comparison changedFiles makes: from the merge base, to HEAD (committed only) or to the working tree.
    const mb = spawnSync('git', ['merge-base', base, 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
    const d = spawnSync('git', ['diff', '-U0', ...(argv.includes('--committed-only') ? [`${mb}..HEAD`] : [mb]), '--', 'src/utils/bench/suites.ts'], { cwd: ROOT, encoding: 'utf8' });
    if (d.status === 0) suitesRegistered = suitesRegistrationOnly(d.stdout, readFileSync(join(ROOT, 'src/utils/bench/suites.ts'), 'utf8'));
  }
  const prePush = argv.includes('--pre-push');
  if (prePush && argv.includes('--no-budget')) { console.error('--pre-push and --no-budget cannot be combined.'); return 2; }
  const deletedCode = changed.filter(c => c.deleted && CODE_ROOTS.test(c.path) && CODE.test(c.path) && !c.path.startsWith('tests/')).map(c => c.path);
  const mergeBase = deletedCode.length ? spawnSync('git', ['merge-base', base, 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim() : '';
  const deletedTests = deletedCode.length && mergeBase ? deletedImporters(deletedCode, tests, mergeBase) : null;
  // Gate 0 (items 1 and 2): tests that failed in the branch's last finished sandbox run (`--carry a,b`), and the model ids
  // a record change adds or edits (read from git against the merge base, as changedFiles compares).
  const carried = String(flag('carry') ?? '').split(/[\s,]+/).filter(Boolean);
  const recordBase = changed.some(c => RECORD_FILES.includes(c.path)) ? spawnSync('git', ['merge-base', base, 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim() : '';
  const modelIds = recordBase ? recordIdsChanged(changed, recordBase, { committedOnly: argv.includes('--committed-only') }) : [];
  const plan = planQuickLane({ changed, suites, tests, graph: buildGraph(), data, suitesRegistered, prePush, deletedTests, carried, modelIds, budgetMs: argv.includes('--no-budget') ? Infinity : BUDGET_MS });
  const jobs = Math.max(1, Math.floor(Number(flag('jobs') ?? 1)) || 1);
  if (argv.includes('--json')) console.log(JSON.stringify({ base, changed, ...plan, lane: laneSize(plan, { jobs, ms: f => data.timingsMs[f] ?? DEFAULT_TEST_MS, requiresSwift: suites.requiresSwift }) }, null, 2));
  else {
    console.log(`Quick lane vs ${base}: ${changed.length} changed file(s) · ${plan.alwaysOn.length} always-on · ${plan.changeImpact.length} change-impact · ~${Math.round(plan.estimateMs / 1000)} s`);
    for (const n of plan.notes) console.log(`  ${n.code}${n.path ? ` ${n.path}:` : ''} ${n.detail}`);
    for (const e of plan.escalations) console.log(`  ${e.code} ${e.path ?? ''} ${e.detail}`);
    for (const c of plan.changeImpact) console.log(`  + ${c.file}  (${c.why})`);
    for (const d of plan.deferred) console.log(`  · deferred ${d.file}  (${d.why})`);
    for (const d of plan.onPush) console.log(`  · on the push ${d.file}  (${d.why})`);
  }
  if (argv.includes('--plan-only')) return plan.verdictCap === 'PASS_ELIGIBLE' || plan.verdictCap === 'PRE_PUSH' ? 0 : 3;
  const { NOT_RUN_MACOS, NOT_RUN_MACOS_LABEL, publishVerdict, firstAssertion, lastOutputLine, tracebackLastLine, timedOutWait } = await import('./test-verdict.mjs');
  const { runFiles, known, requiresSwift } = await laneRunner(suites);
  const failed = [], knownFailed = [], nowPassing = [], flaky = [], notRunMac = [], rows = [];
  // v6.8.7.3 D10: repository hygiene first (house rules 8 and 11): a size-and-type check on the tracked tree, < 1 s.
  {
    const HYGIENE = 'scripts/check-no-artifacts.mjs';
    console.log(`\n━━ ${HYGIENE} (repository hygiene) ━━`);
    const h = spawnSync(process.execPath, [HYGIENE], { cwd: ROOT, encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024 });
    const output = `${h.stdout ?? ''}${h.stderr ?? ''}`;
    process.stdout.write(output);
    rows.push({ file: HYGIENE, status: h.status === 0 ? 'PASS' : 'FAILED', message: h.status === 0 ? undefined : output, exitCode: h.status ?? 1, timedOut: false });
    if (h.status !== 0) failed.push(HYGIENE);
  }
  /* v6.8.8 — before a push, the built app opened in a real browser (scripts/boot-check.mjs; its build runs the typecheck). */
  let bootNotRun = false;
  if (prePush) {
    const BOOT = 'scripts/boot-check.mjs';
    console.log(`\n━━ ${BOOT} (the built app in headless Chromium) ━━`);
    const b = spawnSync(process.execPath, [BOOT], { cwd: ROOT, encoding: 'utf8', timeout: 1_200_000, maxBuffer: 64 * 1024 * 1024 });
    const output = `${b.stdout ?? ''}${b.stderr ?? ''}`;
    process.stdout.write(output);
    bootNotRun = b.status === 2;
    rows.push({ file: BOOT, status: b.status === 0 ? 'PASS' : bootNotRun ? 'NOT_RUN' : 'FAILED', message: b.status === 0 ? undefined : output, exitCode: b.status ?? 1, timedOut: !!b.error });
    if (b.status !== 0 && !bootNotRun) failed.push(BOOT);
  }
  const list = plannedFiles(plan);
  const laneStarted = Date.now();
  const laneRows = jobs > 1 && !prePush
    ? await runQueue(list, jobs, { ms: f => data.timingsMs[f] ?? DEFAULT_TEST_MS, requiresSwift, known })
    : await runFiles(list, { rerun: true });
  const laneMs = Date.now() - laneStarted;
  rows.push(...laneRows);
  for (const r of laneRows) {
    if (r.status === NOT_RUN_MACOS) notRunMac.push(r.file);
    else if (r.status === 'FLAKY') flaky.push(r.file);
    else if (r.status === 'KNOWN') knownFailed.push(r.file);
    else if (r.status !== 'PASS') failed.push(r.file);
    else if (known.has(r.file)) nowPassing.push(r.file);
  }
  const verdict = failed.length ? 'FAIL' : prePush ? (bootNotRun ? 'NOT COMPLETE' : 'PRE-PUSH PASS') : plan.verdictCap !== 'PASS_ELIGIBLE' ? 'ESCALATED' : 'PASS';
  const sha = (() => { const r = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : 'unknown'; })();
  publishVerdict({ title: prePush ? 'Quick lane (pre-push)' : 'Quick lane', sha, verdict, rows, held: [...new Set(plan.deferred.filter(d => d.why.startsWith('held')).map(d => d.file))], escalations: plan.escalations.map(e => e.code) });
  const reportPath = flag('report');
  if (reportPath) {
    writeFileSync(reportPath, JSON.stringify({
      schema: 'locai-quick-lane-report/1', sha, base, verdict, verdictCap: plan.verdictCap,
      escalations: plan.escalations.map(e => ({ code: e.code, path: e.path ?? null })),
      deferred: plan.deferred.length, onPush: plan.onPush.length, known: knownFailed, flaky, notRunMac,
      laneMs, jobs, besideOthers: rows.filter(r => r.besideOthers).map(r => r.file), budget: budgetLine(laneMs, rows),
      rows: rows.map(r => ({ file: r.file, status: r.status, exitCode: r.exitCode, timedOut: r.timedOut, ...(Number.isFinite(r.ms) ? { ms: r.ms } : {}), ...(r.process ? { process: r.process } : {}), ...(r.besideOthers ? { besideOthers: true } : {}), ...(r.message ? { firstAssertion: firstAssertion(r.message), lastLine: lastOutputLine(r.message), ...(tracebackLastLine(r.message) ? { traceback: tracebackLastLine(r.message) } : {}), ...(timedOutWait(r.message) ? { waiting: timedOutWait(r.message) } : {}) } : {}) })),
    }, null, 2));
  }
  // v6.8.8.3 corrective G5 (item 4): the 20 slowest files, so the lane's time can be read and trimmed.
  const slowest = slowestRows(rows);
  if (slowest.length) { console.log('\nSlowest files:'); slowest.forEach((r, i) => console.log(`  slow${i + 1} ${r.file}:${r.ms}`)); }
  console.log(`\nBudget: ${budgetLine(laneMs, rows)}${jobs > 1 && !prePush ? ` (${jobs} lane processes)` : ''}`);
  for (const r of rows.filter(x => x.besideOthers)) console.log(`BESIDE OTHERS ${r.file}: failed while other lane processes ran, passed alone. Put it in SERIAL_TESTS with its reason.`);
  for (const f of flaky) console.log(`FLAKY ${f}: failed once, passed on its rerun.`);
  for (const f of notRunMac) console.log(`${NOT_RUN_MACOS_LABEL} ${f}: no Swift toolchain here; neither pass nor fail.`);
  console.log('\n══ Quick lane ══');
  for (const f of knownFailed) console.log(`KNOWN FAIL ${f} (until ${known.get(f).until}): ${known.get(f).reason}`);
  for (const f of nowPassing) console.log(`NOTE ${f} is listed in KNOWN_FAILING but passed; remove it from the list.`);
  if (failed.length) { console.log(`FAIL: ${failed.join(', ')}`); return 1; }
  if (prePush) {
    if (bootNotRun) { console.log('NOT COMPLETE: the boot check could not run here (no Playwright or Chromium). Not a pass.'); return 3; }
    const ran = plan.alwaysOn.length + plan.changeImpact.length - notRunMac.length;
    console.log(`PRE-PUSH PASS: the boot check and ${ran} test files${notRunMac.length ? ` (${notRunMac.length} ${NOT_RUN_MACOS_LABEL})` : ''}${knownFailed.length ? ` (${knownFailed.length} known failure listed above)` : ''}.`);
    if (plan.onPush.length) console.log(`  ${plan.onPush.length} test file(s) left to the push: sandbox-ci runs the full selection with no budget. Read its verdict before Ty pulls.`);
    if (plan.escalations.length) console.log(`  For the milestone run before merge: ${plan.escalations.map(e => `${e.code}${e.path ? ` ${e.path}` : ''}`).join(', ')}.`);
    console.log('  This is the pre-push verdict only: not a quick-lane PASS for the whole change.');
    return 0;
  }
  if (plan.verdictCap !== 'PASS_ELIGIBLE') { console.log(`${plan.verdictCap}: the tests that ran passed, but this change needs a milestone run (${plan.escalations.map(e => e.code).join(', ')}). Not a pass.`); return 3; }
  console.log(`PASS: ${plan.alwaysOn.length + plan.changeImpact.length - notRunMac.length} files${notRunMac.length ? ` (${notRunMac.length} ${NOT_RUN_MACOS_LABEL})` : ''}${knownFailed.length ? ` (${knownFailed.length} known failure listed above)` : ''}${plan.deferred.length ? `; ${plan.deferred.length} milestone, held or left-to-the-grid files touched, run before merge` : ''}.`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(await main());
