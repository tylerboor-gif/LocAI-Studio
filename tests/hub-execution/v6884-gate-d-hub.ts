// v6.8.8.4 Gate D (page side) — the base line has its own heading, the Go button says what its first press does, and the crew
// sentence says who checks a repository job (the CI Mac, and the seat on another provider that reads the diff). Production
// functions, pure. $0: no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { role } from '../support/fixtures';
import { proves, finishEvidenceSuite } from '../support/evidence';
import { ensureJobsLoaded, setJobs, newJob, type HubJob } from '../../src/utils/hub';
import { newBuildRecord, opensSheetFirst, buildConsentNeeded, sheetPlanFingerprint, SHEET_FIRST_LABEL, SHEET_FIRST_TITLE } from '../../src/utils/hubBuild';
import { buildThreadEntries } from '../../src/utils/hubBuildThread';
import { repositoryCrew, diffReviewer } from '../../src/utils/hubCiLane';
import { crewLine } from '../../src/utils/hubBrief';
import { jobPanel } from '../../src/utils/hubNextStep';

await ensureJobsLoaded(); setJobs([]);
console.warn = () => {};

const lead = (p: string, m: string) => role('lead', p, m, { kind: 'lead', canWrite: false });
function repoJob(roles = [lead('anthropic', 'claude-sonnet-5'), role('builder', 'gpt', 'gpt-6-sol'), role('checker', 'gemini', 'gemini-3.5-flash', { canWrite: false })], staged = true): HubJob {
  const j = newJob('Change the message', '', 'Say that LocAI stopped checking.', { output: 'job', jobCeilingUsd: 2 } as never);
  j.roles = roles;
  j.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'self' }, ...(staged ? { staged: { at: 1, baseFingerprint: 'f', files: 3, label: 'self' } } : {}) } as never;
  j.build = newBuildRecord(null, 'self');
  return j;
}

proves({ claim: undefined as never, id: 'v6884.gate_d.the_base_line_has_its_own_heading_and_the_staging_line_keeps_its_own', evidence: 'production-behavior', sourceRef: 'hubBuildThread.buildThreadEntries: kind base → "What the job builds on", staged → "Repository copy staged"' }, () => {
  const j = repoJob();
  const at = Date.now();
  j.build!.events = [
    { at, kind: 'staged', text: 'Staged a fixed copy of the repository (3 files) from branch main. The original is not written.', ok: true },
    { at: at + 1, kind: 'base', text: 'The draft pull request will target main, the branch this job\'s copy was made from. It builds on commit aaaaaaa of main. 0 uncommitted and 0 untracked files in your folder are not part of it.', ok: true },
  ];
  const entries = buildThreadEntries(j);
  assert.deepEqual(entries.map(e => e.title), ['Repository copy staged', 'What the job builds on'], 'two lines, two headings');
  assert.match(entries[0].text, /^Staged a fixed copy/); assert.match(entries[1].text, /^The draft pull request will target main/);
  assert.equal(entries.filter(e => e.title === 'Repository copy staged').length, 1);
  assert.deepEqual(entries.map(e => e.kind), ['build', 'build']);
  /* a refused base is still "Not done", not the base heading */
  j.build!.events.push({ at: at + 2, kind: 'problem', text: 'Not planned: Pull first: GitHub has commits.', ok: false });
  assert.equal(buildThreadEntries(j).at(-1)!.title, 'Not done'); assert.equal(buildThreadEntries(j).at(-1)!.status, 'fail');
});

proves({ claim: undefined as never, id: 'v6884.gate_d.go_opens_the_sheet_first_says_so_until_the_sheet_is_approved', evidence: 'production-behavior', sourceRef: 'hubBuild.opensSheetFirst / SHEET_FIRST_LABEL ← buildConsentNeeded' }, () => {
  assert.equal(SHEET_FIRST_LABEL, 'Open the sheet · nothing is spent yet');
  assert.match(SHEET_FIRST_TITLE, /Nothing is sent, pushed or spent until you approve it there/);
  const j = repoJob();
  assert.ok(buildConsentNeeded(j), 'the sheet is not approved yet');
  assert.equal(opensSheetFirst(j), true, 'a staged repository job with no approval: the first press opens the sheet');
  /* approved for this plan: Go is Go again */
  const approved = { ...j, build: { ...j.build!, consent: { planFingerprint: sheetPlanFingerprint(j), fingerprint: 'x', approvedAt: 1 } as never, grant: { at: 1, branch: 'locai/job-1', expiresAt: Date.now() + 1e6 } } } as HubJob;
  assert.equal(buildConsentNeeded(approved), null);
  assert.equal(opensSheetFirst(approved), false, 'after the approval the button is the ordinary Go');
  /* the plan changed after the approval: the sheet comes back first */
  const changed = { ...approved, build: { ...approved.build!, consent: { ...approved.build!.consent!, planFingerprint: 'another plan' } } } as HubJob;
  assert.equal(opensSheetFirst(changed), true);
  /* not a repository job, or not staged yet (the button is held for another reason): the ordinary label */
  const plain = newJob('Write a note', '', 'Write a note.', { output: 'job' } as never);
  assert.equal(opensSheetFirst(plain), false);
  assert.equal(opensSheetFirst(repoJob(undefined, false)), false, 'a copy still being staged is not "open the sheet"');
});

proves({ claim: undefined as never, id: 'v6884.gate_d.a_repository_crew_is_the_lead_and_the_writers_and_the_diff_reader_is_on_another_provider', evidence: 'production-behavior', sourceRef: 'hubCiLane.repositoryCrew / diffReviewer' }, () => {
  const roles = [lead('anthropic', 'claude-sonnet-5'), role('builder', 'gpt', 'gpt-6-sol'), role('checker', 'gemini', 'gemini-3.5-flash', { canWrite: false })];
  /* v6.8.8.4 Gate G (G4, rule 19): a read-only seat Ty seated to check is kept (it was dropped); see v6884-gate-g-hub.ts */
  assert.deepEqual(repositoryCrew(roles).map(r => r.id), ['lead', 'builder', 'checker'], 'the Lead, the members that write, and the read-only checker Ty seated');
  assert.deepEqual(repositoryCrew([]), []);
  /* the reader is a seat on ANOTHER provider from the writer: a read-only one first, else any */
  assert.equal(diffReviewer(roles, 'gpt')!.id, 'checker', 'G4 (rule 19): a read-only seat that is not the Lead reads before a read-only Lead');
  assert.equal(diffReviewer(roles.slice(1), 'gpt')!.id, 'checker', 'a read-only checker on another provider before any writer');
  assert.equal(diffReviewer([role('w1', 'gpt', 'gpt-6-sol'), role('w2', 'gemini', 'gemini-3.5-flash'), role('c', 'kimi', 'kimi-k2.6', { canWrite: false })], 'gpt')!.id, 'c', 'read-only beats a writer on another provider');
  assert.equal(diffReviewer([role('w1', 'gpt', 'gpt-6-sol'), role('w2', 'gemini', 'gemini-3.5-flash')], 'gpt')!.id, 'w2', 'else any seat on another provider');
  assert.equal(diffReviewer(repositoryCrew(roles), 'gpt')!.id, 'lead', 'the Lead is the first read-only seat on another provider: it reads it');
  assert.equal(diffReviewer(repositoryCrew(roles), 'anthropic')!.id, 'checker', 'the Lead wrote it: the read-only seat on another provider reads it (G4: the seated checker is kept)');
  assert.equal(diffReviewer([role('a', 'gpt', 'gpt-6-sol'), role('b', 'gpt', 'gpt-6-luna', { canWrite: false })], 'gpt'), undefined, 'every seat on the writer\'s provider: nobody');
  assert.equal(diffReviewer([role('a', 'gpt', 'gpt-6-sol'), role('local', 'ollama', 'llama', { resource: 'ollama' } as never)], 'gpt'), undefined, 'a local model is never the reader');
  assert.equal(diffReviewer(roles.slice(1), 'openai')!.id, 'checker', 'the provider key is read through the registry (openai is gpt)');
  assert.equal(diffReviewer([role('a', 'gpt', 'gpt-6-sol'), role('b', 'gpt', 'gpt-6-luna', { canWrite: false })], 'openai'), undefined, 'openai and gpt are one provider');
});

proves({ claim: undefined as never, id: 'v6884.gate_d.the_crew_sentence_of_a_repository_job_says_who_checks_it', evidence: 'production-behavior', sourceRef: 'hubBrief.crewLine({ repository }) / job.build; the draft was the one that was wrong' }, () => {
  const roles = [lead('anthropic', 'claude-sonnet-5'), role('builder', 'gpt', 'gpt-6-sol'), role('checker', 'gemini', 'gemini-3.5-flash', { canWrite: false })];
  /* before: an ordinary job names the three seats; this stays for an ordinary job */
  assert.equal(crewLine({ roles }), 'Claude leads, GPT builds, Gemini checks');
  /* a repository job's own crew (what start seats): CI Mac checks, and the seat on another provider reads the diff */
  const seated = repositoryCrew(roles);
  assert.equal(crewLine({ roles: seated }, { repository: true }), 'Claude leads, GPT builds; your CI Mac checks each change and Gemini reads the diff');
  const j = repoJob(seated);
  assert.equal(crewLine(j), 'Claude leads, GPT builds; your CI Mac checks each change and Gemini reads the diff', 'the job card (job.build present) says the same as the draft');
  assert.match(crewLine(j), /Gemini reads/, 'the seated read-only checker is named (it was dropped)');
  /* the draft with the full picked crew says the same as the started job: one crew, one sentence */
  assert.equal(crewLine({ roles }, { repository: true }), crewLine(j));
  /* the provider sandbox lane */
  const sandbox = { ...j, codeJob: { ...j.codeJob!, lane: 'remote-verified' } } as HubJob;
  assert.equal(crewLine(sandbox), 'Claude leads, GPT builds; the provider sandbox checks each change and Gemini reads the diff');
  /* no seat on another provider: it says so */
  const oneProvider = repoJob([lead('gpt', 'gpt-6-sol'), role('builder', 'gpt', 'gpt-6-luna')]);
  assert.equal(crewLine(oneProvider), 'GPT leads, GPT builds; your CI Mac checks each change, and no seat on another provider reads the diff yet');
  /* a Lead that writes alone */
  assert.equal(crewLine(repoJob([role('solo', 'anthropic', 'claude-sonnet-5', { kind: 'lead' })])), 'Claude plans and builds; your CI Mac checks each change, and no seat on another provider reads the diff yet');
  assert.equal(crewLine({ roles: [] }, { repository: true }), 'No crew yet');
  /* the Job panel's row carries it */
  assert.equal(jobPanel(j, []).crewLine, crewLine(j));
  /* a read-only seat is not seated on a repository job: it is not named as a checker */
  assert.doesNotMatch(jobPanel(repoJob([lead('anthropic', 'claude-sonnet-5'), role('checker', 'gemini', 'gemini-3.5-flash', { canWrite: false })]), []).crewLine, /Gemini checks/);
});

finishEvidenceSuite('v6884-gate-d-hub');
