// v6.8.8.5 session 5 close: the Lessons Learned entry (hubLessons.lessonOf) read against Ty's second real job, the GPT-6.2 Sol and Astra job
// (job_mx9fic89_l0dw, draft pull request #123). The fixture tests/hub-execution/fixtures/v6885-s5-sol-astra-lesson.json is Ty's real full export
// trimmed to ids, titles, statuses, times, spend, estimates, produced file paths, repair links and the spend, plan and CI-verdict log lines cut short,
// plus a hand-written build block from the four public CI runs on the job branch and pull request #123 (its `_source` says where each figure
// comes from). Proves: lessonOf names the job as a model integration of both models checked on the CI Mac; each red run by its failing check ids
// and test ids; each repair that followed a red run, the files it changed and its cost, and the next run's verdict; $5.22 against the estimate at
// Go; the evidence lists every task, the four run ids and #123; a job with no turn cap and no spend hold says neither; the entry holds references
// only. It does not claim what lessonOf leaves out (the checker's price-log refusal after the green run 47425541068, the repair that changed
// nothing, the refused push): see GATE_Z in CLOSEOUT's carried list. Fixed timestamps only. $0: no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { proves, finishEvidenceSuite } from '../support/evidence';
import { ensureJobsLoaded, setJobs, newJob, type HubJob } from '../../src/utils/hub';
import { newBuildRecord } from '../../src/utils/hubBuild';
import { lessonOf, type JobLesson } from '../../src/utils/hubLessons';

globalThis.fetch = (async () => { throw new Error('no provider, no network'); }) as typeof fetch;
await ensureJobsLoaded(); setJobs([]);
console.warn = () => {};
const E = 'production-behavior' as const;
const PATH = 'tests/hub-execution/fixtures/v6885-s5-sol-astra-lesson.json';
const FX = JSON.parse(readFileSync(resolve(PATH), 'utf8')) as any;
const ENDED_AT = 1796428168000; // after the draft's creation (2026-12-04T23:49:28Z), a fixed moment

function solAstra(over: Partial<HubJob> = {}): HubJob {
  const j = newJob(FX.job.name, '', 'Integrate gpt-6.2-sol and gpt-6.2-astra into LocAI.', { output: 'job', jobCeilingUsd: 8 } as never);
  j.id = FX.job.id; j.status = FX.job.status; j.totalUsd = FX.job.totalUsd;
  j.roles = FX.roles; j.tasks = structuredClone(FX.tasks); j.log = structuredClone(FX.log); j.events = structuredClone(FX.events);
  j.goEstimate = FX.goEstimate; j.codeJob = FX.codeJob;
  j.build = { ...newBuildRecord(null, 'self'), receipts: FX.build.receipts.map((r: any) => ({ scripts: ['sandbox-ci'], checksPassed: 0, checksFailed: 0, changed: 1, ...structuredClone(r) })), pr: structuredClone(FX.build.pr), integrates: FX.build.integrates } as never;
  return { ...j, ...over };
}
const text = (l: JobLesson) => l.lessons.join('\n');

proves({ claim: undefined as never, id: 'v6885.s5.z.sol_astra_fixture_is_small_and_carries_no_prompts_or_reports', evidence: E, sourceRef: PATH }, () => {
  const raw = readFileSync(resolve(PATH), 'utf8');
  assert.ok(raw.length < 64 * 1024, `the fixture is small (${raw.length} bytes; the hygiene limit is 256 KB)`);
  assert.match(FX._source, /hand|written by hand/i, 'the fixture says its build block is hand-written');
  const j = solAstra();
  assert.deepEqual([j.tasks.length, j.roles.length, j.build!.receipts.length], [6, 3, 4]);
  for (const t of j.tasks) for (const k of ['detail', 'prompt', 'report', 'result', 'toolLog', 'turnTools', 'writerTurns', 'laterNotes', 'observedWork', 'note']) assert.equal((t as any)[k], undefined, `task ${t.id} carries no ${k}`);
  assert.equal(j.totalUsd, 5.2199177500000005);
});

proves({ claim: undefined as never, id: 'v6885.s5.z.sol_astra_entry_names_the_job_both_models_and_where_it_was_checked', evidence: E, sourceRef: 'hubLessons.lessonOf over job_mx9fic89_l0dw' }, () => {
  const l = lessonOf(solAstra(), 'draft-opened', ENDED_AT);
  assert.deepEqual([l.jobId, l.at, l.ended], [FX.job.id, ENDED_AT, 'draft-opened']);
  assert.match(l.applies, /model-integration job/, l.applies);
  assert.match(l.applies, /gpt-6\.2-sol and gpt-6\.2-astra/, l.applies);
  assert.match(l.applies, /checked on the CI Mac/, l.applies);
  assert.match(l.applies, /2 planned tasks/, 'the two work tasks; the four repairs are not planned tasks');
  assert.match(l.applies, /writer claude-opus-5-5/, l.applies);
});

proves({ claim: undefined as never, id: 'v6885.s5.z.sol_astra_each_red_run_is_named_by_its_failing_checks_and_tests', evidence: E, sourceRef: 'hubLessons.lessonOf (CI runs 47421832717, 47426986154)' }, () => {
  const l = lessonOf(solAstra(), 'draft-opened', ENDED_AT);
  const first = l.lessons.find(s => /47421832717/.test(s))!;
  assert.ok(first, `a sentence names run 47421832717: ${text(l)}`);
  assert.match(first, /on commit 9b7229ae was red/, first);
  /* both failing checks, each by its id */
  assert.match(first, /ci-model-integration \(v6886\.gpt62sol\.request_shape in tests\/provider-wire\/v6886-gpt-6-2-sol\.ts; v6886\.gpt62astra\.request_shape in tests\/provider-wire\/v6886-gpt-6-2-astra\.ts\)/, first);
  assert.match(first, /ci-quick-lane \(/, first);
  for (const id of ['v688.a.packet_every_field_sourced_or_unknown', 'v6881.b7.a_named_detected_model_starts_the_facts_run_not_a_web_search', 'v67.closure.admission_is_not_listing', 'v6665.b.roster_and_provenance', 'v688.a.new_models_card_packet']) assert.ok(first.includes(id), `the quick lane's ${id} is named`);
  const second = l.lessons.find(s => /47426986154/.test(s))!;
  assert.ok(second, `a sentence names run 47426986154: ${text(l)}`);
  assert.match(second, /on commit 4170ec00 was red on ci-quick-lane \(v6665\.b\.roster_and_provenance in tests\/exact-models\/frontier-contracts\.ts\)\./, second);
  /* the green runs are not red sentences */
  assert.ok(!l.lessons.some(s => /^CI run (47425541068|47444777502)/.test(s)), 'a green run has no sentence of its own, and is never called red');
  assert.ok(l.lessons.indexOf(first) < l.lessons.indexOf(second), 'in the order it happened');
});

proves({ claim: undefined as never, id: 'v6885.s5.z.sol_astra_each_repair_after_a_red_run_says_what_it_changed_and_the_next_run', evidence: E, sourceRef: 'hubLessons.lessonOf (repairs 1 and 4)' }, () => {
  const l = lessonOf(solAstra(), 'draft-opened', ENDED_AT);
  const first = l.lessons.find(s => /47421832717/.test(s))!;
  assert.match(first, /The repair \(task 3\) changed src\/utils\/api\.ts, tests\/provider-wire\/v6886-gpt-6-2-astra\.ts, tests\/provider-wire\/v6886-gpt-6-2-sol\.ts for \$0\.69\./, first);
  assert.match(first, /The next run, 47425541068, passed\./, first);
  const second = l.lessons.find(s => /47426986154/.test(s))!;
  assert.match(second, /The repair \(task 6\) changed tests\/exact-models\/frontier-contracts\.ts for \$0\.34\./, second);
  assert.match(second, /The next run, 47444777502, passed\./, second);
  assert.ok(!l.lessons.some(s => /No repair followed it/.test(s)), 'both red runs were followed by a repair');
  /* the four repairs are four tasks, each a repair of the one before or of the Astra task, and the evidence says so */
  const ev = l.evidence.join(' ');
  assert.ok(ev.includes('t_repair_mx9h02y4_ius (repair of t_mx9foxvo_1)'), ev);
  assert.ok(ev.includes('t_repair_mx9he6hq_wu3 (repair of t_repair_mx9h02y4_ius)'), ev);
  assert.ok(ev.includes('t_repair_mx9l96me_zin (repair of t_mx9foxvo_1)'), ev);
  assert.ok(ev.includes('t_repair_mx9ljf2c_zpm (repair of t_repair_mx9l96me_zin)'), ev);
});

proves({ claim: undefined as never, id: 'v6885.s5.z.sol_astra_spend_is_5_22_against_the_estimate_at_go_and_the_draft_is_123', evidence: E, sourceRef: 'hubLessons.lessonOf spend and draft' }, () => {
  const l = lessonOf(solAstra(), 'draft-opened', ENDED_AT);
  const spend = l.lessons.find(s => /estimated at Go/.test(s))!;
  assert.match(spend, /It spent \$5\.22 against \$6\.42 estimated at Go \(\$6\.40 for the work plus \$0\.02 already spent planning\)/, spend);
  assert.match(spend, /close to the estimate/, spend);
  assert.equal(l.spend.usd, 5.2199177500000005);
  assert.ok(Math.abs((l.spend.estimateUsd ?? 0) - 6.419231250000001) < 1e-9, `the estimate at Go: ${l.spend.estimateUsd}`);
  const draft = l.lessons.find(s => /#123/.test(s))!;
  assert.match(draft, /Its draft pull request #123 opened against claude\/trusting-bardeen-2ywdhk\./, draft);
  assert.doesNotMatch(draft, /had moved/, 'no moved target is recorded for #123');
});

proves({ claim: undefined as never, id: 'v6885.s5.z.sol_astra_evidence_lists_every_task_all_four_runs_and_the_pull_request', evidence: E, sourceRef: 'hubLessons.lessonOf evidence' }, () => {
  const l = lessonOf(solAstra(), 'draft-opened', ENDED_AT);
  const ev = l.evidence.join(' ');
  assert.ok(ev.includes('Job job_mx9fic89_l0dw.'), ev);
  for (const t of FX.tasks) assert.ok(ev.includes(t.id), `the evidence lists ${t.id}`);
  assert.match(ev, /47421832717 \(red, commit 9b7229ae\), 47425541068 \(green, commit f137d7c8\), 47426986154 \(red, commit 4170ec00\), 47444777502 \(green, commit 5df3d8d6\)/, ev);
  assert.ok(ev.includes('https://github.com/tylerboor-gif/LocAI-Studio/pull/123 (opened at commit 5df3d8d6)'), ev);
});

proves({ claim: undefined as never, id: 'v6885.s5.z.sol_astra_job_with_no_turn_cap_and_no_spend_hold_says_neither_and_holds_no_bodies', evidence: E, sourceRef: 'hubLessons.lessonOf' }, () => {
  const l = lessonOf(solAstra(), 'draft-opened', ENDED_AT);
  assert.ok(!/turns per task/.test(text(l)), 'no turn cap was reached on this job');
  assert.ok(!/held by the spend limit/.test(text(l)), 'no request was held by the limit');
  assert.ok(!l.lessons.includes('Nothing stopped it and no CI run was red.'), 'two red runs: it is not called clean');
  const again = lessonOf(solAstra(), 'draft-opened', ENDED_AT);
  assert.deepEqual(l, again, 'the same record gives the same entry');
  assert.ok(JSON.stringify(l).length < 8_000, `an entry is short (${JSON.stringify(l).length} chars)`);
  const withBody = solAstra(); withBody.tasks[1] = { ...withBody.tasks[1], detail: 'SECRET-TASK-DETAIL', result: 'SECRET-REPORT-BODY' } as never;
  assert.doesNotMatch(JSON.stringify(lessonOf(withBody, 'draft-opened', ENDED_AT)), /SECRET-/, 'task details and reports never enter the entry');
});

finishEvidenceSuite('v6885-s5-sol-astra-lesson');
