// ── scripts/test-verdict.mjs (v6.8.7.1 Gate 0) — Swift-only NOT RUN, rerun-once, and the plain verdict ──
//
// Shared by the milestone grid (run-suites.mjs) and the quick lane (quick-lane.mjs):
//   • A file flagged `requiresSwift` in suites.ts, run where no Swift toolchain exists, whose only failures are
//     "NOT RUN: Swift toolchain missing" lines, is reported NOT RUN (needs macOS): neither pass nor fail. Any other
//     failure in that file still fails it, and where Swift is present a toolchain error is an ordinary error.
//   • A failing file is rerun once in the same job. Pass the second time → FLAKY (named, does not fail the run).
//     Fails twice → it fails.
//   • renderVerdict() writes one plain verdict for the top of the GitHub run page ($GITHUB_STEP_SUMMARY).
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

export const NOT_RUN_MACOS = 'NOT_RUN_MACOS';
export const NOT_RUN_MACOS_LABEL = 'NOT RUN (needs macOS)';

/** True when a working swiftc (LOCAI_SWIFTC or PATH) answers `--version`. */
export function swiftPresent(env = process.env) {
  for (const c of [env.LOCAI_SWIFTC, 'swiftc'].filter(Boolean)) {
    const r = spawnSync(c, ['--version'], { encoding: 'utf8' });
    if (r.status === 0) return true;
  }
  return false;
}

const FAIL_LINE = /^\s*(FAIL\b|✗|×|AssertionError|Error:|not ok\b)/;
const SWIFT_MISSING = /NOT RUN: Swift toolchain missing/;

/** Every failure line of a run whose only failures are the missing Swift toolchain. */
export function onlySwiftMissing(output) {
  const fails = String(output ?? '').split('\n').filter(l => /^\s*FAIL\b/.test(l));
  return fails.length > 0 && fails.every(l => SWIFT_MISSING.test(l));
}

/**
 * Classify one file's run. `requiresSwift` and `swift` (toolchain present) decide whether a Swift-only NOT RUN is
 * excused. Returns 'PASS' | 'FAILED' | NOT_RUN_MACOS.
 */
export function classifyRun({ exitCode, output, requiresSwift = false, swift = true }) {
  if (exitCode === 0) return 'PASS';
  if (requiresSwift && !swift && onlySwiftMissing(output)) return NOT_RUN_MACOS;
  return 'FAILED';
}

/** First assertion message in a failing run's output (plain text, one line, at most 200 characters). */
export function firstAssertion(output) {
  const line = String(output ?? '').split('\n').find(l => FAIL_LINE.test(l)) ?? String(output ?? '').split('\n').find(l => /assert|expected|fail/i.test(l)) ?? '';
  return line.trim().replace(/\|/g, '\\|').slice(0, 200) || '(no assertion message captured)';
}

/**
 * v6.8.7.2 Gate 0: what a timed-out wait waited for and where the session stood ("timed out: TAI speaking (state …;
 * last events: …)"), taken from the FULL output, not the capped assertion line (whose 200-character cap cut apple-bridge's
 * to "timed out: TAI" on Ty's ci receipt). Plain text, at most 400 characters, or null.
 */
export function timedOutWait(output) {
  const m = /timed out: [^\n]*/i.exec(String(output ?? ''));
  return m ? m[0].trim().replace(/\|/g, '\\|').slice(0, 400) : null;
}

/**
 * v6.8.7.1.2: the last line of the last Python traceback a run printed (the exception and its message, for example
 * "ModuleNotFoundError: No module named 'PIL'"), or null when there is none. Any prefix a test put before the worker's
 * lines is kept. Plain text, at most 200 characters.
 */
export function tracebackLastLine(output) {
  const lines = String(output ?? '').split('\n');
  const start = lines.map(l => /Traceback \(most recent call last\):/.test(l)).lastIndexOf(true);
  if (start < 0) return null;
  const exc = /(?:^|[\s\]:>|])((?:[A-Za-z_][\w]*\.)*[A-Za-z_]\w*(?:Error|Exception|Exit|Interrupt|Warning)\b(?::.*)?)$/;
  for (let i = start + 1; i < lines.length; i++) {
    const t = lines[i].trimEnd();
    if (!t.trim() || /^\s*(File "|\^|~)/.test(t.trim()) || /^\s{2,}/.test(t)) continue;
    const m = exc.exec(t.trim());
    if (m) return m[1].trim().slice(0, 200);
  }
  return null;
}

/** The last non-empty line a run printed (for a timeout: the last thing it did). Plain text, at most 200 characters. */
export function lastOutputLine(output) {
  return (String(output ?? '').split('\n').map(l => l.trim()).filter(Boolean).pop() ?? '').slice(0, 200) || '(no output)';
}

/**
 * Run a file, and if it fails, run it once more. `runOnce()` returns { exitCode, output }.
 * Result: { status: 'PASS'|'FAILED'|'FLAKY'|NOT_RUN_MACOS, first, second?, output }.
 */
export async function runWithRerun(runOnce, { requiresSwift = false, swift = true } = {}) {
  const first = await runOnce();
  const s1 = classifyRun({ ...first, requiresSwift, swift });
  if (s1 !== 'FAILED') return { status: s1, first, output: first.output };
  const second = await runOnce();
  const s2 = classifyRun({ ...second, requiresSwift, swift });
  if (s2 === 'PASS') return { status: 'FLAKY', first, second, output: first.output };
  return { status: s2 === NOT_RUN_MACOS ? NOT_RUN_MACOS : 'FAILED', first, second, output: second.output || first.output };
}

const suiteOf = file => String(file).split('/')[1] ?? '';

/**
 * The plain verdict. rows: [{ file, suite?, status, message? }] with status PASS | FAILED | FLAKY | NOT_RUN_MACOS | HELD
 * | UNKNOWN. verdict: 'PASS' | 'FAIL' | 'ESCALATED'. Returns markdown.
 */
export function renderVerdict({ title, sha, time = new Date().toISOString(), verdict, rows = [], held = [], escalations = [] }) {
  const failing = rows.filter(r => r.status === 'FAILED' || r.status === 'UNKNOWN');
  const flaky = rows.filter(r => r.status === 'FLAKY');
  const notRun = rows.filter(r => r.status === NOT_RUN_MACOS);
  const passed = rows.filter(r => r.status === 'PASS' || r.status === 'FLAKY').length;
  const counts = `${passed} passed, ${failing.length} failed, ${flaky.length} flaky, ${notRun.length} not run (needs macOS)`;
  const word = verdict === 'FAIL' ? `FAIL (${counts})` : verdict === 'ESCALATED' ? `ESCALATED (${counts}; ${escalations.join(', ') || 'milestone run required'})` : `PASS (${counts})`;
  const out = [`## ${title}: **${word}** · \`${sha}\` · ${time}`, ''];
  if (failing.length) {
    out.push('| Failing file | Suite | First assertion message |', '| --- | --- | --- |');
    for (const r of failing) out.push(`| \`${r.file}\` | ${r.suite ?? suiteOf(r.file)} | ${r.message ? firstAssertion(r.message) : '(no message)'} |`);
    out.push('');
  }
  if (held.length) out.push(`**Held:** ${held.map(f => `\`${f}\``).join(', ')}`, '');
  if (flaky.length) out.push(`**Flaky (failed once, passed on rerun):** ${flaky.map(r => `\`${r.file}\``).join(', ')}`, '');
  if (notRun.length) out.push(`**${NOT_RUN_MACOS_LABEL}:** ${notRun.map(r => `\`${r.file}\``).join(', ')}`, '');
  return `${out.join('\n')}\n`;
}

/** Append the verdict to the GitHub run page when running in Actions; always returns the markdown. */
export function publishVerdict(args, env = process.env) {
  const md = renderVerdict(args);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, md);
  return md;
}
