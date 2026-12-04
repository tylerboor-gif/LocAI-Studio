// v6.8.8.5 session 5, X3: a Lessons Learned entry per job, written when the job ends, from its own record, with no model call.
// The fixture tests/hub-execution/fixtures/v6885-s5-neon-lesson.json is Ty's real export of job_mx7mlc44_6mv6 (Integrate gemini-4-neon), trimmed to
// ids, titles, statuses, times, spend, produced file paths, the turn-cap log lines and the failed-task events, plus a hand-written build block
// (the export has none; its _source says where each figure comes from). Proves: lessonOf names the job's kind, each stop and its cause, each red
// CI run by check and test id with what the repair changed, spend against the estimate at Go, the draft and the moved target, and where to
// look; jobEndingOf says which writes end a job; a job with nothing wrong and a job with no recorded estimate read plainly; the telemetry store
// keeps one entry per job, persists it under telemetry:lesson:<jobId> and clearTelemetry removes it; the real engine writes one on `done`; the
// REAL Global Ledger shows the entries on its Lessons view; the diagnostics export carries the estimate at Go and the build record.
// Fixed timestamps only. $0: no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement, Fragment } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { ensureJobsLoaded, setJobs, getJobs, newJob, patchJob, flushJobs, __reloadJobsForTests, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newBuildRecord } from '../../src/utils/hubBuild';
import { jobEndingOf, lessonOf, type JobLesson } from '../../src/utils/hubLessons';
import { recordJobLesson, getTelemetrySnapshot, getJobLessons, clearTelemetry, ensureTelemetryLoaded } from '../../src/utils/telemetry';
import { idbGet, idbKeys } from '../../src/utils/idb';
import { exportHubDiagnostics } from '../../src/utils/hubDiagnostics';
import { BannerSlot } from '../../src/components/TipsSlot';
import { HubGlobalLedger } from '../../src/components/HubGlobalLedger';

globalThis.fetch = (async () => { throw new Error('no provider, no network'); }) as typeof fetch;
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
console.warn = () => {};
const E = 'production-behavior' as const;
const FX = JSON.parse(readFileSync(resolve('tests/hub-execution/fixtures/v6885-s5-neon-lesson.json'), 'utf8')) as any;
const ENDED_AT = 1796399032648; // the export's own "Draft pull request #122 opened" line
const TASK1 = 't_mx7mnjov_1', TITLE1 = 'Add exact Neon contract controls and pricing';

/** Ty's job as the trimmed export holds it, with the hand-written build block. */
function neon(over: Partial<HubJob> = {}): HubJob {
  const j = newJob(FX.job.name, '', 'Integrate gemini-4-neon into LocAI.', { output: 'job', jobCeilingUsd: 7 } as never);
  j.id = FX.job.id; j.status = FX.job.status; j.totalUsd = FX.job.totalUsd;
  j.roles = FX.roles; j.tasks = structuredClone(FX.tasks); j.log = structuredClone(FX.log); j.events = structuredClone(FX.events);
  j.goEstimate = FX.goEstimate; j.codeJob = FX.codeJob;
  j.build = { ...newBuildRecord(null, 'self'), receipts: FX.build.receipts.map((r: any) => ({ scripts: ['sandbox-ci'], checksPassed: 0, checksFailed: 0, changed: 1, ...structuredClone(r) })), pr: structuredClone(FX.build.pr), integrates: FX.build.integrates } as never;
  return { ...j, ...over };
}
const text = (l: JobLesson) => l.lessons.join('\n');

proves({ claim: undefined as never, id: 'v6885.s5.x3.fixture_is_small_and_carries_no_prompts_or_reports', evidence: E, sourceRef: 'tests/hub-execution/fixtures/v6885-s5-neon-lesson.json' }, () => {
  const raw = readFileSync(resolve('tests/hub-execution/fixtures/v6885-s5-neon-lesson.json'), 'utf8');
  assert.ok(raw.length < 64 * 1024, `the fixture is small (${raw.length} bytes; the hygiene limit is 256 KB)`);
  const j = neon();
  assert.deepEqual([j.tasks.length, j.roles.length, j.log.length, j.events.length], [4, 3, 8, 3]);
  for (const t of j.tasks) for (const k of ['detail', 'prompt', 'report', 'output', 'result']) assert.equal((t as any)[k], undefined, `task ${t.id} carries no ${k}`);
  assert.equal(j.totalUsd, 5.52357465);
});

proves({ claim: undefined as never, id: 'v6885.s5.x3.entry_for_the_neon_job_says_what_it_was_what_went_wrong_and_where_to_look', evidence: E, sourceRef: 'hubLessons.lessonOf over job_mx7mlc44_6mv6' }, () => {
  const l = lessonOf(neon(), 'draft-opened', ENDED_AT);
  assert.deepEqual([l.jobId, l.at, l.ended], [FX.job.id, ENDED_AT, 'draft-opened']);
  /* when it applies */
  assert.match(l.applies, /model-integration job/, l.applies);
  assert.match(l.applies, /gemini-4-neon/, l.applies);
  assert.match(l.applies, /checked on the CI Mac/, l.applies);
  /* the turn cap: 4, 6 and 8 turns on the named task, accepted as written, said once */
  const cap = l.lessons.filter(s => /turns per task/.test(s));
  assert.equal(cap.length, 1, `one sentence for the task that hit the cap three times, was: ${cap.join(' | ')}`);
  assert.ok(cap[0].includes(`"${TITLE1}"`), cap[0]);
  assert.match(cap[0], /3 times, after 4, 6 and 8 turns/, cap[0]);
  assert.match(cap[0], /66 tool calls/, cap[0]);
  assert.match(cap[0], /you accepted it as written/, cap[0]);
  /* the red CI run, by check and test id, what the repair changed, and the next run */
  const red = l.lessons.find(s => /47249206037/.test(s))!;
  assert.ok(red, `a sentence names CI run 47249206037: ${text(l)}`);
  assert.match(red, /was red/, red);
  assert.match(red, /ci-quick-lane/, red);
  assert.match(red, /v67\.authority\.matrix_matches_official_table in tests\/exact-models\/gemini-capability-authority\.tsx/, red);
  assert.match(red, /The repair \(task 4\) changed tests\/exact-models\/gemini-capability-authority\.tsx/, red);
  assert.match(red, /The next run, 47250958988, passed/, red);
  assert.ok(l.lessons.indexOf(cap[0]) < l.lessons.indexOf(red), 'in the order it happened: the cap came before the CI run');
  /* spend against the estimate at Go */
  const spend = l.lessons.find(s => /estimated at Go/.test(s))!;
  assert.match(spend, /\$5\.52/, spend); assert.match(spend, /\$1\.92 estimated at Go/, spend); assert.match(spend, /times the estimate/, spend);
  assert.deepEqual(l.spend, { usd: 5.52357465, estimateUsd: 1.91843885 });
  /* the draft and the moved target */
  const draft = l.lessons.find(s => /#122/.test(s))!;
  assert.match(draft, /opened against claude\/trusting-bardeen-2ywdhk/, draft);
  assert.match(draft, /had moved 36 commits ahead/, draft);
  assert.match(draft, /CI had checked the older commit/, draft);
  /* the held-up spend limit is one sentence for its task */
  const held = l.lessons.filter(s => /held by the spend limit/.test(s));
  assert.equal(held.length, 1, `three spend blocks on one task read as one sentence: ${held.join(' | ')}`);
  assert.match(held[0], /\$2\.17/, held[0]);
  assert.match(held[0], /you raised the job's limit to \$7\.00/, held[0]);
  /* where to look */
  const ev = l.evidence.join(' ');
  for (const id of FX.tasks.map((t: any) => t.id)) assert.ok(ev.includes(id), `the evidence lists ${id}: ${ev}`);
  assert.ok(ev.includes('47249206037') && ev.includes('47250958988'), ev);
  assert.ok(ev.includes('https://github.com/tylerboor-gif/LocAI-Studio/pull/122'), ev);
  assert.ok(ev.includes('repair of t_mx7mnjov_2'), 'the repair names the task it repaired');
});

proves({ claim: undefined as never, id: 'v6885.s5.x3.an_entry_holds_references_only_and_is_stable_for_one_record', evidence: E, sourceRef: 'hubLessons.lessonOf' }, () => {
  const a = lessonOf(neon(), 'done', ENDED_AT), b = lessonOf(neon(), 'done', ENDED_AT);
  assert.deepEqual(a, b, 'the same record gives the same entry');
  assert.ok(JSON.stringify(a).length < 8_000, `an entry is short (${JSON.stringify(a).length} chars)`);
  const withBody = neon(); withBody.tasks[1] = { ...withBody.tasks[1], detail: 'SECRET-TASK-DETAIL', report: 'SECRET-REPORT-BODY' } as never;
  assert.doesNotMatch(JSON.stringify(lessonOf(withBody, 'done', ENDED_AT)), /SECRET-/, 'task details and reports never enter the entry');
});

proves({ claim: undefined as never, id: 'v6885.s5.x3.jobEndingOf_names_done_stopped_and_draft_opened_and_nothing_else', evidence: E, sourceRef: 'hubLessons.jobEndingOf' }, () => {
  const base = { status: 'running' as HubJob['status'], ownerStoppedAt: undefined as number | undefined, build: undefined as HubJob['build'] };
  assert.equal(jobEndingOf(base, { ...base, status: 'done' }), 'done');
  assert.equal(jobEndingOf(base, { ...base, ownerStoppedAt: 1796328000000 }), 'stopped', 'ownerStoppedAt newly set');
  const pr = { at: 1, number: 122, url: 'u', draft: true, target: 't', branch: 'b' };
  const withPr = { ...newBuildRecord(null, 'self'), pr } as never;
  assert.equal(jobEndingOf(base, { ...base, build: withPr }), 'draft-opened', 'build.pr newly set');
  /* a job that already ended does not end again */
  assert.equal(jobEndingOf({ ...base, status: 'done' }, { ...base, status: 'done' }), null);
  assert.equal(jobEndingOf({ ...base, ownerStoppedAt: 1 }, { ...base, ownerStoppedAt: 1 }), null);
  assert.equal(jobEndingOf({ ...base, build: withPr }, { ...base, build: withPr }), null);
  /* other changes are not endings */
  assert.equal(jobEndingOf(base, { ...base, status: 'planned' }), null);
  assert.equal(jobEndingOf(base, { ...base, status: 'stopped' }), null, 'stopped by the system is not stopped by the owner');
  assert.equal(jobEndingOf(base, { ...base, build: newBuildRecord(null, 'self') }), null, 'a build record with no draft');
  assert.equal(jobEndingOf(base, base), null);
});

proves({ claim: undefined as never, id: 'v6885.s5.x3.a_clean_job_and_a_job_with_no_recorded_estimate_read_plainly', evidence: E, sourceRef: 'hubLessons.lessonOf' }, () => {
  const clean = newJob('Plain job', '', 'Do a thing.', { output: 'job' } as never); clean.id = 'job_clean'; clean.totalUsd = 0.5;
  clean.goEstimate = { at: 1796328247554, workUsd: 0.4, spentBeforeUsd: 0.05 };
  const l = lessonOf(clean, 'done', ENDED_AT);
  assert.equal(l.lessons[0], 'Nothing stopped it and no CI run was red.');
  assert.match(l.lessons.join(' '), /\$0\.50 against \$0\.45 estimated at Go \(\$0\.40 for the work plus \$0\.05 already spent planning\)/);
  assert.match(l.applies, /no repository/);
  /* a job that stopped on a cap is not told it was clean */
  assert.ok(!lessonOf(neon(), 'done', ENDED_AT).lessons.includes('Nothing stopped it and no CI run was red.'));
  /* a job with no estimate says so, and keeps its spend */
  const old = newJob('Older job', '', 'Do a thing.', { output: 'job' } as never); old.id = 'job_old'; old.totalUsd = 1.25;
  const o = lessonOf(old, 'stopped', ENDED_AT);
  assert.match(o.lessons.join(' '), /It spent \$1\.25\. The estimate at Go was not recorded/);
  assert.equal(o.spend.estimateUsd, null);
  assert.deepEqual(o.spend, { usd: 1.25, estimateUsd: null });
});

await provesAsync({ claim: undefined as never, id: 'v6885.s5.x3.the_store_keeps_one_entry_per_job_in_the_snapshot_and_in_indexeddb', evidence: E, sourceRef: 'telemetry.recordJobLesson / getTelemetrySnapshot / clearTelemetry' }, async () => {
  await clearTelemetry(); await ensureTelemetryLoaded();
  const first = lessonOf(neon(), 'stopped', ENDED_AT);
  recordJobLesson(first);
  assert.deepEqual(getTelemetrySnapshot().lessons.map(l => l.jobId), [FX.job.id]);
  /* a second ending of the same job replaces the first */
  const second = lessonOf(neon(), 'draft-opened', ENDED_AT + 1000);
  recordJobLesson(second);
  assert.equal(getTelemetrySnapshot().lessons.length, 1, 'one entry per job');
  assert.equal(getTelemetrySnapshot().lessons[0].ended, 'draft-opened');
  assert.equal(getJobLessons(), getTelemetrySnapshot().lessons);
  /* another job adds its own */
  const other = newJob('Other', '', 'x', { output: 'job' } as never); other.id = 'job_other';
  recordJobLesson(lessonOf(other, 'done', ENDED_AT + 2000));
  assert.deepEqual(getTelemetrySnapshot().lessons.map(l => l.jobId).sort(), [FX.job.id, 'job_other'].sort());
  await new Promise(r => setTimeout(r, 50));
  const key = `telemetry:lesson:${FX.job.id}`;
  assert.deepEqual((await idbKeys('telemetry:lesson:')).sort(), [key, 'telemetry:lesson:job_other'].sort(), 'one IndexedDB key per job');
  const stored = JSON.parse(String(await idbGet(key))) as JobLesson;
  assert.deepEqual(stored, second, 'what is stored is the later entry, whole');
  /* clearing removes the entries, from memory and from the store */
  await clearTelemetry();
  assert.deepEqual(getTelemetrySnapshot().lessons, []);
  assert.deepEqual(await idbKeys('telemetry:lesson:'), []);
});

await provesAsync({ claim: undefined as never, id: 'v6885.s5.x3.the_real_engine_writes_one_entry_when_a_loaded_job_is_patched_to_done', evidence: E, sourceRef: 'hub.patchJob → hubLessons.jobEndingOf / lessonOf → telemetry.recordJobLesson' }, async () => {
  await clearTelemetry();
  const j = neon({ status: 'planned', build: { ...newBuildRecord(null, 'self'), receipts: [], integrates: FX.build.integrates } as never, tasks: neon().tasks.slice(0, 1), log: [], events: [] });
  setJobs([j]); await flushJobs(); await __reloadJobsForTests();
  assert.equal(getJobs().find(x => x.id === j.id)?.status, 'planned', 'the job is loaded from the store');
  assert.equal(getTelemetrySnapshot().lessons.length, 0, 'nothing written by loading');
  patchJob(j.id, { log: [] }); assert.equal(getTelemetrySnapshot().lessons.length, 0, 'an ordinary write is not an ending');
  patchJob(j.id, { status: 'done' });
  const lessons = getTelemetrySnapshot().lessons;
  assert.equal(lessons.length, 1, 'one entry');
  assert.deepEqual([lessons[0].jobId, lessons[0].ended], [j.id, 'done']);
  assert.match(lessons[0].applies, /gemini-4-neon/);
  /* the same write again is not a second ending */
  patchJob(j.id, { status: 'done' }); patchJob(j.id, { totalUsd: 1 });
  assert.equal(getTelemetrySnapshot().lessons.length, 1, 'still one');
  await new Promise(r => setTimeout(r, 50));
  assert.ok((await idbKeys('telemetry:lesson:')).includes(`telemetry:lesson:${j.id}`), 'and it is stored');
  /* an owner Stop on another loaded job is an ending too */
  const other = newJob('Other running', '', 'x', { output: 'job' } as never); other.id = 'job_other_run'; other.status = 'planned';
  setJobs([...getJobs(), other]);
  patchJob(other.id, { ownerStoppedAt: 1796328000000 });
  assert.deepEqual(getTelemetrySnapshot().lessons.map(l => [l.jobId, l.ended]).sort(), [[j.id, 'done'], ['job_other_run', 'stopped']].sort());
  await clearTelemetry(); setJobs([]);
});

const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
await provesAsync({ claim: undefined as never, id: 'v6885.s5.x3.the_ledgers_lessons_view_shows_one_block_per_entry_with_the_three_headings', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubGlobalLedger LessonsLearned / JobLessonEntry' }, async () => {
  await clearTelemetry(); await ensureTelemetryLoaded();
  setJobs([]);
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(createElement(Fragment, null, createElement(BannerSlot), createElement(HubGlobalLedger))));
    await settle();
    const tab = host.querySelector('[data-ledger-tab="lessons"]') as HTMLButtonElement;
    assert.ok(tab, 'a Lessons Learned tab');
    await act(async () => tab.click()); await settle();
    assert.equal(host.querySelector('[data-job-lessons]'), null, 'no entries, no block');
    await act(async () => { recordJobLesson(lessonOf(neon(), 'draft-opened', ENDED_AT)); const o = newJob('Other', '', 'x', { output: 'job' } as never); o.id = 'job_other'; recordJobLesson(lessonOf(o, 'done', ENDED_AT - 5000)); }); await settle();
    const block = host.querySelector('[data-job-lessons]');
    assert.ok(block, 'the entries block is shown');
    const entries = [...host.querySelectorAll('[data-job-lesson]')];
    assert.deepEqual(entries.map(e => e.getAttribute('data-job-lesson')), [FX.job.id, 'job_other'], 'one per entry, the newest first');
    const neonEntry = entries[0].textContent ?? '';
    for (const h of ['When it applies.', 'What happened, and what fixed it.', 'Where to look.']) assert.ok(neonEntry.includes(h), `the heading "${h}" is shown: ${neonEntry.slice(0, 200)}`);
    assert.match(neonEntry, /47249206037/); assert.match(neonEntry, /pull\/122/); assert.match(neonEntry, /after 4, 6 and 8 turns/);
    assert.match(neonEntry, /draft pull request opened/, 'how it ended');
    assert.match(host.textContent ?? '', /From each job \(2\)/);
  } finally { await act(async () => root.unmount()); host.remove(); await clearTelemetry(); }
});

proves({ claim: undefined as never, id: 'v6885.s5.x3.the_diagnostics_export_carries_the_estimate_at_go_and_the_build_record', evidence: E, sourceRef: 'hubDiagnostics.exportHubDiagnostics' }, () => {
  const j = neon(); setJobs([j]);
  const plain = JSON.parse(exportHubDiagnostics(j.id)) as any;
  assert.deepEqual(plain.job.goEstimate, FX.goEstimate, 'the estimate at Go');
  assert.deepEqual(plain.job.build.integrates, [{ provider: 'gemini', model: 'gemini-4-neon' }]);
  const [red, green] = plain.job.build.receipts;
  assert.deepEqual([red.ci.runId, red.ci.state, red.sha, red.passed], [47249206037, 'red', '836a5967b0', false]);
  assert.deepEqual([green.ci.runId, green.ci.state, green.passed], [47250958988, 'green', true]);
  assert.deepEqual(red.ci.checks.map((c: any) => [c.id, c.result, c.code]), [['ci-quick-lane', 'failed', 'TESTS_FAILED']]);
  assert.equal(red.ci.checks[0].detail, undefined, 'a check\'s test lines are content: not in the plain export');
  assert.equal(plain.job.build.pr.number, 122);
  assert.equal(plain.job.build.pr.url, 'https://github.com/tylerboor-gif/LocAI-Studio/pull/122');
  assert.deepEqual(plain.job.build.pr.targetMoved, FX.build.pr.targetMoved, 'the moved target');
  const full = JSON.parse(exportHubDiagnostics(j.id, { includeContent: true })) as any;
  assert.ok(Object.keys(full.job.build.receipts[0].ci.checks[0].detail).includes('tests/exact-models/gemini-capability-authority.tsx'), 'with content, the check\'s detail is there');
  /* a job with no estimate or build record exports neither, and exports nothing broken */
  const bare = newJob('Bare', '', 'x', { output: 'job' } as never); setJobs([bare]);
  const b = JSON.parse(exportHubDiagnostics(bare.id)) as any;
  assert.equal(b.job.goEstimate, undefined); assert.equal(b.job.build, undefined);
  setJobs([]);
});

finishEvidenceSuite('v6885-s5-lessons');
