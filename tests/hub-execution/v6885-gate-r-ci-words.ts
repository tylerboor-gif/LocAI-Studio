// v6.8.8.5 session 2, Gate R (R1): CI's words reach the repair, the thread and the popover.
// Cause (Ty's Mac, 12-02, job_mx6nj1lw_072l "Integrate gemini-4-neon"): three pushes failed ci-typecheck on one line (TS6133, an unused
// declaration in src/data/exactModelContracts.ts). The job was handed the failing job's last 40 log lines (the upload step after the probe),
// and two repairs never touched the line. The sandbox receipt held the error; the Hub dropped it. Unit level, $0: no provider, no network.
// Proves: ciCheckLines / ciFailures / ciFailureText turn the receipt into text that names the exact line and the checks that did not run;
// ciRepairEvidence / diffByFile give the repair the diff of the files the failure names only (the rest by path), CI's line, no workspace_run_check,
// and the 30,000-character cap; the blocked popover's data (classifyBlocker → BlockerInfo.ciSaid) carries the same text.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, newJob, type HubJob, type HubTask } from '../../src/utils/hub';
import { ciCheckLines, ciFailures, ciFailureText, pathsIn, type CiCheckRow, type CiFailures, type CiRun } from '../../src/utils/hubCiLane';
import { ciRepairEvidence, diffByFile, newCodeChangeRecord, type CodeChangeRecord } from '../../src/utils/hubCodeJob';
import { classifyBlocker } from '../../src/utils/hubJobActions';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { unifiedDiff } from '../../scripts/heal/manifest.mjs';
import { role } from '../support/fixtures';
import { proves, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); setJobs([]);
const claim = undefined as never;
const ID = (s: string) => `v6885.r1.${s}`;

/* The real failure, as the receipt carried it (job_mx6nj1lw_072l, three pushes). */
const TS6133 = "src/data/exactModelContracts.ts(1,1): error TS6133: 'GEMINI_NEON' is declared but its value is never read.";
const SHA = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
/** The 13 checks the sandbox stage did not run because ci-typecheck failed first. */
const STOPPED_IDS = ['kit-self-check', 'ci-build', 'native-apps-build', 'browser-sim-mac', 'evals-package-build', 'ci-swift-tests', 'ci-quick-lane', 'design-lint', 'ci-preflight', 'ci-model-integration', 'ci-probe-unit', 'ci-docs', 'ci-package'];
const typecheck = (over: Partial<CiCheckRow> = {}): CiCheckRow => ({ id: 'ci-typecheck', result: 'failed', code: 'TYPECHECK_FAILED', detail: { error1: TS6133 }, ...over });
const stoppedRows = (): CiCheckRow[] => STOPPED_IDS.map(id => ({ id, result: 'not run', code: 'STAGE_STOPPED', detail: { after: 'ci-typecheck' } }));
const run = (over: Partial<CiRun> = {}): CiRun => ({ state: 'red', sha: SHA, runId: 47001234567, url: 'https://github.com/o/r/actions/runs/47001234567', evidence: 'receipt', checks: [typecheck(), ...stoppedRows()], ...over });
const failuresOf = (r: CiRun = run()): CiFailures => ciFailures(r) ?? assert.fail('ciFailures returned null for a red run whose receipt has a failed check');

proves({ claim, id: ID('check_lines_are_ci_s_own_lines_in_order'), evidence: 'production-behavior', sourceRef: 'hubCiLane.ciCheckLines' }, () => {
  assert.deepEqual(ciCheckLines(typecheck()), [TS6133], 'the typecheck error is the check\'s line, whole');
  const many: Record<string, string> = {}; for (let i = 1; i <= 11; i++) many[`error${i}`] = `src/a${i}.ts(1,1): error TS2322: error number ${i}`;
  assert.deepEqual(ciCheckLines({ detail: many }).map(l => /number (\d+)/.exec(l)![1]), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'], 'error10 and error11 come after error9: sorted by number, not by text');
  assert.deepEqual(ciCheckLines({ detail: { fail1: 'tests/x/a.ts', fail1Assertion: 'expected 2 to equal 3', fail1LastLine: 'AssertionError', fail2: 'tests/x/b.ts', fail2Waiting: 'a promise that never settled', fail2LastLine: '(none)' } }),
    ['tests/x/a.ts: expected 2 to equal 3 · AssertionError', 'tests/x/b.ts: a promise that never settled'], 'a failing test keeps its first assertion and last line; "(none)" is not a line');
  assert.deepEqual(ciCheckLines({ detail: { firstError: 'Error: build failed', lastLine: 'exit 1' } }), ['Error: build failed', 'exit 1'], 'a command keeps its first error and last line');
  assert.deepEqual(ciCheckLines({}), [], 'a check with no detail has no lines (it does not invent one)');
  assert.deepEqual(pathsIn(TS6133), ['src/data/exactModelContracts.ts'], 'the file the line names, from the start of the line');
});

proves({ claim, id: ID('failures_name_the_failed_check_and_what_did_not_run'), evidence: 'production-behavior', sourceRef: 'hubCiLane.ciFailures' }, () => {
  const f = failuresOf();
  assert.equal(f.failed.length, 1); assert.equal(f.failed[0].id, 'ci-typecheck'); assert.equal(f.failed[0].code, 'TYPECHECK_FAILED');
  assert.deepEqual(f.failed[0].lines, [TS6133]); assert.deepEqual(f.failed[0].files, ['src/data/exactModelContracts.ts']);
  assert.deepEqual(f.stopped, STOPPED_IDS, 'all 13 rows that did not run because the stage stopped');
  assert.equal(f.stoppedAfter, 'ci-typecheck'); assert.equal(f.runId, 47001234567); assert.equal(f.sha, SHA);
  assert.equal(ciFailures(run({ checks: [typecheck({ result: 'passed', detail: undefined }), ...stoppedRows()] })), null, 'nothing failed: no failure text');
  assert.equal(ciFailures(run({ evidence: 'missing' })), null, 'with no receipt there are no words of CI\'s to give (the log tail is the fallback)');
  assert.equal(ciFailures(run({ checks: [] })), null);
  const notStopped = ciFailures(run({ checks: [typecheck(), { id: 'ci-build', result: 'not run', code: 'NEEDS_FULL_XCODE' }] }))!;
  assert.deepEqual(notStopped.stopped, [], 'a check that did not run for another reason is not "because ci-typecheck failed first"');
});

proves({ claim, id: ID('failure_text_has_the_exact_line_and_says_what_did_not_run_and_why'), evidence: 'production-behavior', sourceRef: 'hubCiLane.ciFailureText' }, () => {
  const text = ciFailureText(failuresOf());
  assert.ok(text.includes(TS6133), `the text carries CI's line exactly as the receipt had it: ${text}`);
  assert.match(text, /^Failed on your CI Mac \(run 47001234567, commit a1b2c3d4e5\):/, 'where it failed');
  assert.match(text, /- ci-typecheck failed \(TYPECHECK_FAILED\):/);
  const tail = /Did not run, because ci-typecheck failed first: (.*)\.$/m.exec(text);
  assert.ok(tail, `it says which checks did not run, and because of what: ${text}`);
  assert.deepEqual(tail![1].split(', '), STOPPED_IDS, 'all 13 named, in the receipt\'s order');
  assert.ok(!/CI said|log, last/.test(text), 'it is the receipt\'s words, not the log tail');
  /* the cap on one check's lines */
  const errs: Record<string, string> = {}; for (let i = 1; i <= 5; i++) errs[`error${i}`] = `src/f${i}.ts(1,1): error TS6133: unused ${i}`;
  const capped = ciFailureText(failuresOf(run({ checks: [typecheck({ detail: errs })] })), { max: 2 });
  assert.match(capped, /…and 3 more/, 'lines past the cap are counted, not silently dropped'); assert.ok(capped.includes('unused 2') && !capped.includes('unused 3'));
  assert.match(ciFailureText(failuresOf(run({ checks: [typecheck({ detail: {} })] }))), /ci-typecheck failed \(TYPECHECK_FAILED\): the receipt names no line\./, 'a failed check with no detail says so');
  assert.doesNotMatch(ciFailureText(failuresOf(run({ checks: [typecheck()] }))), /Did not run/, 'no "did not run" sentence when nothing was stopped');
});

/* ── the repair prompt ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
const FILE_A = 'src/data/exactModelContracts.ts', FILE_B = 'src/utils/modelCapabilities.ts', FILE_C = 'tests/exact-models/neon.ts';
const BEFORE_A = `import { GEMINI_ARGON } from './geminiArgonContract';\nexport const EXACT = [GEMINI_ARGON];\n`;
const AFTER_A = `import { GEMINI_ARGON, GEMINI_NEON } from './geminiArgonContract';\nexport const EXACT = [GEMINI_ARGON];\n`;
const changeOf = (diffs: string[], files: string[]): CodeChangeRecord => {
  const j = jobOf();
  return { ...newCodeChangeRecord(j, taskOf('writer-1'), role('w', 'gpt', 'gpt-6.1-sol')), files, diffText: diffs.join('\n'), repairs: 2, revision: 3 };
};
function jobOf(over: Partial<HubJob> = {}): HubJob {
  const j = newJob('Integrate gemini-4-neon', '', 'Integrate gemini-4-neon.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', jobCeilingUsd: 5, spendPosture: newDefaultPosture(5) } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead' }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })];
  return { ...j, ...over };
}
const taskOf = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Do it.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
const THREE_FILES = [
  unifiedDiff(FILE_A, BEFORE_A, AFTER_A),
  unifiedDiff(FILE_B, 'export const a = 1;\n', 'export const a = 1;\nexport const OTHER_HUNK_B = 2;\n'),
  unifiedDiff(FILE_C, null, 'export const OTHER_HUNK_C = 3;\n'),
];
const FILES3 = [`~ ${FILE_A}`, `~ ${FILE_B}`, `+ ${FILE_C}`];

proves({ claim, id: ID('diff_by_file_splits_a_unified_diff_per_file'), evidence: 'production-behavior', sourceRef: 'hubCodeJob.diffByFile ← heal manifest unifiedDiff' }, () => {
  const parts = diffByFile(THREE_FILES.join('\n'));
  assert.deepEqual(parts.map(p => p.path), [FILE_A, FILE_B, FILE_C], 'one entry per file, an added file (from /dev/null) included');
  assert.ok(parts[0].text.includes('GEMINI_NEON') && !parts[0].text.includes('OTHER_HUNK'), 'a file\'s block holds its own hunks only');
  assert.ok(parts[2].text.includes('OTHER_HUNK_C'));
  assert.deepEqual(diffByFile(''), [], 'no diff, no files');
});

proves({ claim, id: ID('repair_prompt_has_the_named_files_diff_cis_line_and_no_check_tool'), evidence: 'production-behavior', sourceRef: 'hubCodeJob.ciRepairEvidence' }, () => {
  const rec = changeOf(THREE_FILES, FILES3);
  const prompt = ciRepairEvidence(rec, failuresOf(), ['The model is wired in.'], ciFailureText);
  assert.ok(prompt.includes(TS6133), 'the prompt contains CI\'s line exactly');
  assert.match(prompt, /Did not run, because ci-typecheck failed first/, 'and says what did not run');
  assert.ok(prompt.includes(THREE_FILES[0].split('\n').find(l => l.startsWith('+import'))!), `the named file's own diff is in the prompt: ${prompt.slice(0, 600)}`);
  assert.ok(prompt.includes(`--- a/${FILE_A}`));
  assert.ok(!prompt.includes('OTHER_HUNK_B') && !prompt.includes('OTHER_HUNK_C'), 'the other two files\' hunks are not in the prompt');
  assert.ok(prompt.includes(FILE_B) && prompt.includes(FILE_C), 'the other two are named by path');
  assert.ok(!prompt.includes(`--- a/${FILE_B}`) && !prompt.includes(`+++ b/${FILE_C}`), 'by path only: no diff header of theirs');
  assert.match(prompt, /Other files this change touches[^\n]*src\/utils\/modelCapabilities\.ts, tests\/exact-models\/neon\.ts/, 'the other changed files are listed as such');
  assert.doesNotMatch(prompt, /workspace_run_check/, 'no check tool is offered: no check runs in this copy');
  assert.match(prompt, /No check runs in this copy/); assert.match(prompt, /CI on that push is the check/);
  assert.match(prompt, /TICKET ACCEPTANCE CRITERIA:\n- The model is wired in\./);
});

proves({ claim, id: ID('repair_prompt_for_a_failure_in_an_untouched_file_says_to_read_it'), evidence: 'production-behavior', sourceRef: 'hubCodeJob.ciRepairEvidence' }, () => {
  const rec = changeOf([THREE_FILES[1]], [`~ ${FILE_B}`]);
  const prompt = ciRepairEvidence(rec, failuresOf(), [], ciFailureText);
  assert.ok(prompt.includes(`The failing checks name ${FILE_A}, which this change does not touch. Read them with workspace_read.`), `a failure in a file the change does not touch is said, not hidden: ${prompt}`);
  assert.ok(!prompt.includes('OTHER_HUNK_B'), 'and the unrelated file\'s hunks are still not sent');
});

proves({ claim, id: ID('repair_prompt_diff_is_capped_at_30000_characters'), evidence: 'production-behavior', sourceRef: 'hubCodeJob.ciRepairEvidence (DIFF_CAP)' }, () => {
  const big = (path: string, tag: string) => unifiedDiff(path, '', Array.from({ length: 350 }, (_, i) => `export const ${tag}_${i} = '${'x'.repeat(50)}';`).join('\n') + '\n');
  const A = 'src/data/a.ts', B = 'src/data/b.ts', C = 'src/data/c.ts';
  const diffs = [big(A, 'AAA'), big(B, 'BBB'), big(C, 'CCC')];
  assert.ok(diffs[0].length > 20_000 && diffs[0].length < 30_000, `each fixture diff is 20,000 to 30,000 characters (it is ${diffs[0].length}), so two fit only in part`);
  const f: CiFailures = { sha: SHA, failed: [{ id: 'ci-typecheck', code: 'TYPECHECK_FAILED', lines: [`${A}(1,1): error TS6133: x`, `${B}(1,1): error TS6133: y`, `${C}(1,1): error TS6133: z`], files: [A, B, C] }], stopped: [] };
  const prompt = ciRepairEvidence(changeOf(diffs, [`~ ${A}`, `~ ${B}`, `~ ${C}`]), f, [], ciFailureText);
  const shown = /```diff\n([\s\S]*?)\n```/.exec(prompt)?.[1] ?? assert.fail('the prompt has a diff section');
  const cutNote = '… (cut: read the rest with workspace_read)';
  const notes = shown.split(cutNote).length - 1;
  assert.ok(notes >= 1, 'a cut says it was cut and how to read the rest');
  assert.ok(shown.length <= 30_000 + notes * (cutNote.length + 2), `the diff section is at most 30,000 characters plus its cut notes: ${shown.length}`);
  assert.ok(shown.includes('AAA_349'), 'the first file fits whole');
  assert.ok(!shown.includes('BBB_349') && shown.includes('BBB_0'), 'the second file is cut where the cap falls');
  assert.ok(!shown.includes('CCC_0'), 'nothing of the third once the cap is spent');
  /* a small diff is not cut */
  const small = ciRepairEvidence(changeOf(THREE_FILES, FILES3), failuresOf(), [], ciFailureText);
  assert.ok(!small.includes(cutNote), 'a diff under the cap is not cut');
});

proves({ claim, id: ID('blocked_popover_data_carries_cis_words'), evidence: 'production-behavior', sourceRef: 'hubJobActions.classifyBlocker → BlockerInfo.ciSaid' }, () => {
  const rec = { ...changeOf(THREE_FILES, FILES3), ciFailures: failuresOf() };
  const blocked = taskOf('repair-2', { status: 'blocked', blockerClass: 'verification', blockedReason: 'Repair ceiling reached (2/2)', note: 'Repair ceiling reached (2/2)', repairOfTaskId: 'writer-1' });
  const withFailure = jobOf({ tasks: [blocked], codeJob: { mode: 'fix', lane: 'ci-verified', change: rec } as never });
  const info = classifyBlocker(blocked, withFailure);
  assert.equal(info.blockerClass, 'verification'); assert.equal(info.resolution, 'repair');
  assert.ok(info.ciSaid?.includes(TS6133), `the popover's data carries CI's line: ${info.ciSaid}`);
  assert.equal(info.ciSaid, ciFailureText(failuresOf()), 'it is the same text the repair turn and the thread are given');
  assert.match(info.ciSaid!, /Did not run, because ci-typecheck failed first/);
  const clean = jobOf({ tasks: [blocked], codeJob: { mode: 'fix', lane: 'ci-verified', change: { ...rec, ciFailures: null } } as never });
  assert.equal(classifyBlocker(blocked, clean).ciSaid, undefined, 'a run that did not fail a check leaves nothing to say');
  const other = taskOf('t', { status: 'blocked', blockerClass: 'spend-policy' });
  assert.equal(classifyBlocker(other, withFailure).ciSaid, undefined, 'only a verification blocker carries it');
});

finishEvidenceSuite('v6885-gate-r-ci-words');
