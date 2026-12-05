// v6.8.8.5 session 4, Gate F2 (design A): "Carry onto the new tip". PR #122's shape: an "Integrate gemini-4-neon..." repository job,
// build.pr #122 on claude/trusting-bardeen-2ywdhk, the target 36 commits past the staged commit 9b59a30, GitHub says it cannot merge,
// a ~42,000-character diff over 16 files, 7 required acceptance criteria. Proofs: carryOffer (enabled and each refusal with its
// sentence), carryBrief, hubCommands.carryOntoNewTip (a new repository job, same crew and ceiling, the diff attached, both records,
// a second press refused), candidateSummaryText, the thread's last 'pr' event action. The new job's copy is staged by the launcher on
// the owner's Mac; here staging finds no launcher and the job stays as started. $0: no provider, no network, no clock.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { role, heldEngine } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { ensureJobsLoaded, setJobs, getJobs, newJob, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newBuildRecord } from '../../src/utils/hubBuild';
import { buildThreadEntries } from '../../src/utils/hubBuildThread';
import { candidateSummary, candidateSummaryText } from '../../src/utils/hubCandidate';
import { carryOffer, carryBrief, carriedLine, carrierLive, CARRY_DIFF_MAX, CARRY_FILE } from '../../src/utils/hubCarryOnto';
import { hubCommands } from '../../src/utils/hubCommands';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
/** The launcher, substituted: 'pr-state' answers as given (or throws when `answer` is null); every action is recorded. */
function launcher(answer: { state?: string; mergeable?: boolean | null } | null) {
  const actions: string[] = [];
  setGitHubTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/session')) return json({ ok: true, value: { capability: 'c', expiresAt: Date.now() + 60000 } });
    const b = JSON.parse(String(init?.body)); actions.push(b.action);
    if (b.action === 'pr-state' && answer) return json({ ok: true, value: answer });
    return json({ ok: false, error: `unexpected ${b.action}`, code: 'refused' }, 400);
  }) as typeof fetch);
  return actions;
}

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
console.warn = () => {};
const E = ['production-behavior', 'production-callsite'] as ['production-behavior', 'production-callsite'];
const STAGED = '9b59a307d647a535121df81756040617d48be624', TIP = '1f2e3d4' + 'c'.repeat(33), BRANCH = 'claude/trusting-bardeen-2ywdhk', HASH = 'a1b2c3d4e5f6';
const ROOT = 'locai-studio-root';
const STATEMENTS = ['The Hub lists gemini-4-neon in the model picker.', 'The price table carries its rates.', 'The provider request is built with its wire name.', 'The lifecycle registry names it current.', 'The model-discovery catalog includes it.', 'The tests cover its request shape.', 'The change adds no other model.'];

/** A unified diff of `files` files padded (with one non-ASCII line) to exactly `size` characters. */
function diffOf(files: number, size: number): string {
  const blocks = Array.from({ length: files }, (_, i) => `--- a/src/f${i}.ts\n+++ b/src/f${i}.ts\n@@ -1,2 +1,3 @@\n context ${i}\n+added in f${i} é\n`);
  const text = blocks.join('');
  return text + '+'.padEnd(Math.max(0, size - text.length - 1), 'x') + '\n';
}
const DIFF = diffOf(16, 42_000);
const criteria = STATEMENTS.map((statement, i) => ({ id: `AC-${i + 1}`, statement, evidenceKind: 'structural', verification: 'read the diff', required: true, mechanism: 'reviewer' }));

function pr122(over: Partial<HubJob> = {}): HubJob {
  const j = newJob('Integrate gemini-4-neon into the Hub', '', 'Integrate gemini-4-neon.', { output: 'job', jobCeilingUsd: 3 } as never);
  j.roles = [role('lead', 'claude', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('builder', 'gpt', 'gpt-6-sol'), role('checker', 'gemini', 'gemini-3.5-flash', { canWrite: false })];
  j.codeJob = { mode: 'fix', lane: 'ci-verified', source: { kind: 'root', rootId: ROOT }, staged: { at: 1, baseFingerprint: 'f', files: 3, label: 'self' },
    change: { id: 'c', kind: 'code-change', jobId: j.id, title: 't', revision: 1, files: Array.from({ length: 16 }, (_, i) => `~ src/f${i}.ts`), diffText: DIFF, diffHash: HASH, checks: [], failingScripts: [], repairs: 0, ticketIds: [], createdAt: 1, updatedAt: 1 } } as never;
  j.build = { ...newBuildRecord(null, ROOT), base: { at: 1, branch: BRANCH, head: STAGED },
    events: [{ at: 5, kind: 'pr', text: 'Draft pull request #122 is open.', url: 'https://github.com/x/y/pull/122' }],
    pr: { at: 5, number: 122, url: 'https://github.com/x/y/pull/122', draft: true, target: BRANCH, branch: 'locai/job-x', sha: 'c'.repeat(40), targetMoved: { branch: BRANCH, from: STAGED, tip: TIP, commits: 36 }, mergeable: false } };
  j.acceptanceContract = { schema: 1, goal: j.goal, generatedBy: { provider: 'gemini', model: 'm', at: 1, artifactSeen: false }, criteria: [...criteria, { ...criteria[0], id: 'AC-8', statement: 'An optional nicety.', required: false }] } as never;
  return { ...j, ...over };
}
/** The same job with its build record changed. */
const withBuild = (j: HubJob, over: Partial<NonNullable<HubJob['build']>>): HubJob => ({ ...j, build: { ...j.build!, ...over } });
const withChange = (j: HubJob, diffText: string | undefined): HubJob => ({ ...j, codeJob: { ...j.codeJob!, change: { ...j.codeJob!.change!, diffText } } });

proves({ claim: undefined as never, id: 'v6885.s4.f2.fixture_is_pr_122s_shape', evidence: E, sourceRef: 'test fixture' }, () => {
  assert.ok(DIFF.length >= 42_000 && DIFF.length < 42_100, `diff is about 42,000 characters, was ${DIFF.length}`);
  assert.notEqual(new TextEncoder().encode(DIFF).length, DIFF.length, 'the diff has non-ASCII text, so bytes differ from characters');
  assert.equal(DIFF.split('\n--- a/').length, 16);
});

proves({ claim: undefined as never, id: 'v6885.s4.f2.the_offer_is_enabled_for_pr_122_and_each_refusal_says_why', evidence: E, sourceRef: 'hubCarryOnto.carryOffer' }, () => {
  assert.deepEqual(carryOffer(pr122()), { enabled: true });
  const no = (j: HubJob | undefined, re: RegExp) => { const o = carryOffer(j); assert.equal(o.enabled, false); assert.match(o.reason ?? '', re); };
  no(undefined, /Only a repository job/);
  no(newJob('Plain', '', 'x', {} as never), /Only a repository job/);
  no({ ...pr122(), build: undefined }, /Only a repository job/);                                  // no build
  no({ ...pr122(), codeJob: undefined }, /Only a repository job/);
  no(withChange(pr122(), undefined), /no change to carry/);                                       // no diff
  no(withChange(pr122(), '  \n'), /no change to carry/);
  const at79999 = diffOf(16, CARRY_DIFF_MAX - 1); assert.equal(at79999.length, CARRY_DIFF_MAX - 1);
  assert.equal(carryOffer(withChange(pr122(), at79999)).enabled, true, 'one under the cap is carried');
  const atCap = diffOf(16, CARRY_DIFF_MAX); assert.equal(atCap.length, CARRY_DIFF_MAX);
  no(withChange(pr122(), atCap), /larger than LocAI keeps whole \(80,000 characters of diff\).*by hand/);   // the diff is cut at 80,000 when recorded
  const zip = pr122(); zip.codeJob = { ...zip.codeJob!, source: { kind: 'zip', name: 'a.zip' } as never };
  no(zip, /not staged from a registered folder/);
  /* the target has not moved: no targetMoved, mergeable true or null, no 'moved' base event */
  for (const mergeable of [true, null, undefined]) {
    const j = pr122(); j.build = { ...j.build!, pr: { ...j.build!.pr!, targetMoved: undefined, mergeable } };
    no(j, /target has not moved/);
  }
  /* any one of the three signs is enough */
  const onlyMoved = pr122(); onlyMoved.build!.pr = { ...onlyMoved.build!.pr!, mergeable: true }; assert.equal(carryOffer(onlyMoved).enabled, true, 'targetMoved alone');
  const onlyConflict = pr122(); onlyConflict.build!.pr = { ...onlyConflict.build!.pr!, targetMoved: undefined }; assert.equal(carryOffer(onlyConflict).enabled, true, 'mergeable false alone');
  const onlyEvent = pr122(); onlyEvent.build = { ...onlyEvent.build!, pr: { ...onlyEvent.build!.pr!, targetMoved: undefined, mergeable: null }, events: [...onlyEvent.build!.events, { at: 6, kind: 'base', text: 'claude/x has moved 36 commits since this job was staged.' }] };
  assert.equal(carryOffer(onlyEvent).enabled, true, 'the base event alone');
  const noPr = pr122(); noPr.build = { ...noPr.build!, pr: undefined, events: [] }; no(noPr, /target has not moved/);
  assert.match(carryOffer(withBuild(pr122(), { events: [{ at: 6, kind: 'info' as never, text: 'has moved 3 commits since this job was staged' }], pr: { ...pr122().build!.pr!, targetMoved: undefined, mergeable: null } })).reason ?? '', /not moved/, 'only a base event counts');
});

await provesAsync({ claim: undefined as never, id: 'v6885.s4.f2.an_offer_for_a_job_already_carried_is_withdrawn_by_the_command_and_the_thread', evidence: E, sourceRef: 'hubCommands.carryOntoNewTip / hubBuildThread action' }, async () => {
  /* carryOffer itself is about the change; "already carried" is decided where it is pressed and where the thread offers it (see the proofs below). */
  launcher(null);
  const carried = pr122({ carriedTo: { jobId: 'job_live', name: 'Carry onto x: y', at: 9 } });
  assert.equal(carryOffer(carried).enabled, true, 'carryOffer does not read carriedTo');
  setJobs([carried, { ...pr122(), id: 'job_live', name: 'Carry onto x: y' } as HubJob].map((j, i) => i === 0 ? { ...j, id: 'job_old' } : j));
  const r = await hubCommands(heldEngine().deps).carryOntoNewTip('job_old');
  assert.equal(r.ok, false); assert.match(r.reason ?? '', /already being carried by the job "Carry onto x: y"/);
  assert.equal(getJobs().length, 2, 'nothing was started');
  /* the carrying job is gone (deleted): the change may be carried again */
  setJobs([{ ...carried, id: 'job_old' } as HubJob]);
  const again = await hubCommands(heldEngine().deps).carryOntoNewTip('job_old');
  assert.equal(again.ok, true, again.reason);
  setJobs([]); setGitHubTransportForTests(null);
});

proves({ claim: undefined as never, id: 'v6885.s4.f2.the_brief_names_the_change_where_it_was_written_and_the_rule_for_the_new_code', evidence: E, sourceRef: 'hubCarryOnto.carryBrief' }, () => {
  const job = pr122(), b = carryBrief(job);
  assert.equal(b.name, `Carry onto ${BRANCH}: ${job.name}`);
  for (const must of ['pull request #122', BRANCH, '9b59a30', CARRY_FILE, 'GitHub reports the two conflict', '16 files', "keep the newer code's shape", 'add no new facts', 'never restore what the newer code removed or moved'])
    assert.ok(b.ask.includes(must), `the ask says: ${must}`);
  assert.ok(!b.ask.includes(STAGED), 'the short sha, not the whole one');
  assert.deepEqual(b.acceptance, [...STATEMENTS, `The same change, on the current tip of ${BRANCH}, passes the CI Mac's checks.`], 'the 7 required statements (not the optional one), then the CI line');
  assert.equal(b.acceptance.length, 8);
  assert.equal(b.file.name, 'previous-change.txt'); assert.equal(b.file.text, DIFF);
  assert.equal(b.file.bytes, new TextEncoder().encode(DIFF).length); assert.ok(b.file.bytes > DIFF.length);
  /* one file reads "1 file"; a long name is cut at 120; no moved-sign wording when GitHub did not say conflict */
  const one = pr122(); one.codeJob!.change!.files = ['~ a']; assert.match(carryBrief(one).ask, /\(a unified diff, 1 file\)/);
  const long = pr122({ name: 'n'.repeat(200) }); assert.equal(carryBrief(long).name.length, 120);
  const quiet = pr122(); quiet.build!.pr = { ...quiet.build!.pr!, mergeable: null }; assert.doesNotMatch(carryBrief(quiet).ask, /conflict/);
});

await provesAsync({ claim: undefined as never, id: 'v6885.s4.f2.pressing_it_starts_a_new_repository_job_on_the_same_folder_and_crew_with_the_diff_attached', evidence: E, sourceRef: 'hubCommands.carryOntoNewTip → start()' }, async () => {
  const actions = launcher({ state: 'open', mergeable: false });
  const old = pr122(); old.build!.integrates = [{ provider: 'gemini', model: 'gemini-4-neon' }];
  setJobs([old]);
  const commands = hubCommands(heldEngine().deps);
  const r = await commands.carryOntoNewTip(old.id);
  assert.equal(r.ok, true, r.reason); assert.ok(r.jobId && r.jobId !== old.id);
  assert.equal(getJobs().length, 2);
  const made = getJobs().find(j => j.id === r.jobId)!, was = getJobs().find(j => j.id === old.id)!;
  assert.equal(made.name, `Carry onto ${BRANCH}: ${old.name}`);
  assert.deepEqual([made.codeJob?.mode, made.codeJob?.source], ['fix', { kind: 'root', rootId: ROOT }], 'a repository job on the same folder');
  assert.equal(made.build?.rootId, ROOT); assert.ok(made.build, 'a build record of its own'); assert.notEqual(made.build, old.build);
  assert.equal(made.build?.pr, undefined, 'its own draft, not the old one'); assert.equal(made.build?.grant, undefined);
  assert.deepEqual(made.build?.integrates, [{ provider: 'gemini', model: 'gemini-4-neon' }], 'the integration targets come along');
  assert.deepEqual(made.roles, old.roles, 'the same crew: members, models, ceilings, in the same order');
  assert.equal(made.settings.jobCeilingUsd, old.settings.jobCeilingUsd); assert.equal(made.settings.jobCeilingUsd, 3);
  assert.equal(made.attachments?.length, 1); assert.equal(made.attachments![0].name, 'previous-change.txt');
  assert.equal(made.attachments![0].bytes, new TextEncoder().encode(DIFF).length);
  assert.match(made.goal, /pull request #122/); assert.match(made.goal, /previous-change\.txt/);
  assert.deepEqual(made.carriedFrom, { jobId: old.id, name: old.name, pr: { number: 122, url: 'https://github.com/x/y/pull/122' }, diffHash: HASH });
  assert.equal(was.carriedTo?.jobId, made.id); assert.equal(was.carriedTo?.name, made.name); assert.equal(typeof was.carriedTo?.at, 'number');
  assert.ok((was.log ?? []).some(l => /Carried onto the current tip as the job/.test(l.text) && l.text.includes(made.name) && /stays as it is/.test(l.text)), 'a line on the old job');
  assert.equal(was.build?.pr?.number, 122, 'the old draft is untouched'); assert.equal(was.codeJob?.change?.diffText, DIFF);
  assert.ok(actions.includes('pr-state'), 'the press read the draft\'s state first'); assert.deepEqual(actions.filter(a => a !== 'pr-state'), [], 'and asked the launcher nothing else');
  /* a second press is refused, and starts nothing */
  const again = await commands.carryOntoNewTip(old.id);
  assert.equal(again.ok, false); assert.match(again.reason ?? '', /already being carried by the job/);
  assert.equal(getJobs().length, 2);
  /* a job that is not found */
  assert.equal((await commands.carryOntoNewTip('job_missing')).ok, false);
  /* the offer's refusals reach the press unchanged, and start nothing */
  const zip = pr122(); zip.codeJob = { ...zip.codeJob!, source: { kind: 'zip', name: 'a.zip' } as never }; setJobs([zip]);
  const z = await commands.carryOntoNewTip(zip.id); assert.equal(z.ok, false); assert.match(z.reason ?? '', /registered folder/); assert.equal(getJobs().length, 1);
  setJobs([]);
});

proves({ claim: undefined as never, id: 'v6885.s4.f2.a_job_that_carries_says_so_right_after_the_headline', evidence: E, sourceRef: 'hubCandidate.candidateSummary({carried}) / candidateSummaryText' }, () => {
  const j = pr122({ carriedFrom: { jobId: 'job_old', name: 'Integrate gemini-4-neon into the Hub', pr: { number: 122, url: 'u' }, diffHash: HASH } });
  const s = candidateSummary(j), lines = candidateSummaryText(s).split('\n');
  const line = 'Carries the change of job "Integrate gemini-4-neon into the Hub" (pull request #122) onto the current tip (its diff a1b2c3d4).';
  assert.equal(s.carried, line); assert.equal(carriedLine(j.carriedFrom!), line);
  assert.equal(lines[0], s.headline); assert.equal(lines[1], line, 'the line is second, right after the headline');
  assert.match(lines[2], /^Head /);
  const plain = candidateSummary(pr122()); assert.equal(plain.carried, undefined); assert.doesNotMatch(candidateSummaryText(plain), /Carries the change/);
  assert.equal(carriedLine({ jobId: 'a', name: 'B' }), 'Carries the change of job "B" onto the current tip.', 'no pull request, no hash');
});

proves({ claim: undefined as never, id: 'v6885.s4.f2.the_last_pr_line_of_the_thread_carries_the_action_only_while_the_offer_is_open', evidence: E, sourceRef: 'hubBuildThread.buildThreadEntries action carry-onto-new-tip' }, () => {
  const actions = (j: HubJob) => buildThreadEntries(j).filter(e => e.action === 'carry-onto-new-tip');
  assert.equal(actions(pr122()).length, 1); assert.equal(actions(pr122())[0].link?.label, 'Open the draft pull request in GitHub');
  /* two 'pr' events (the draft was opened twice): only the last carries it */
  const two = pr122(); two.build!.events = [{ at: 4, kind: 'pr', text: 'Draft pull request #121 is open.', url: 'https://github.com/x/y/pull/121' }, { at: 4.5, kind: 'receipt', text: 'ci' }, ...two.build!.events, { at: 6, kind: 'review', text: 'r' }];
  const ids = buildThreadEntries(two).filter(e => e.action === 'carry-onto-new-tip');
  assert.equal(ids.length, 1); assert.match(ids[0].text, /#122/);
  assert.equal(buildThreadEntries(two).filter(e => /#121/.test(e.text))[0].action, undefined);
  /* not offered: target not moved, no diff, zip, over the cap, already carried */
  const still = pr122(); still.build!.pr = { ...still.build!.pr!, targetMoved: undefined, mergeable: true }; assert.equal(actions(still).length, 0);
  assert.equal(actions(withChange(pr122(), undefined)).length, 0);
  assert.equal(actions(withChange(pr122(), diffOf(16, CARRY_DIFF_MAX))).length, 0);
  assert.equal(actions(pr122({ carriedTo: { jobId: 'j', name: 'n', at: 1 } })).length, 0);
  const noPr = pr122(); noPr.build!.events = []; assert.equal(actions(noPr).length, 0, 'no pr event, no action');
  /* no other line of the thread carries it */
  assert.ok(buildThreadEntries(pr122()).every(e => e.kind !== 'build' || e.action === undefined || e.action === 'carry-onto-new-tip'));
});

const stateOf = (state: 'open' | 'merged' | 'closed', over: Partial<HubJob> = {}): HubJob => { const j = pr122(over); j.build!.pr = { ...j.build!.pr!, state }; return j; };
proves({ claim: undefined as never, id: 'v6885.s4.f2.a_merged_or_closed_draft_has_nothing_to_carry_in_the_offer_and_the_thread', evidence: E, sourceRef: 'hubCarryOnto.carryOffer(pr.state) / hubBuildThread' }, () => {
  const merged = carryOffer(stateOf('merged')); assert.equal(merged.enabled, false); assert.equal(merged.reason, 'Pull request #122 is already merged; there is nothing to carry.');
  const closed = carryOffer(stateOf('closed')); assert.equal(closed.enabled, false); assert.match(closed.reason ?? '', /#122/); assert.match(closed.reason ?? '', /closed/);
  assert.equal(carryOffer(stateOf('open')).enabled, true);
  assert.equal(buildThreadEntries(stateOf('merged')).filter(e => e.action === 'carry-onto-new-tip').length, 0);
  assert.equal(buildThreadEntries(stateOf('closed')).filter(e => e.action === 'carry-onto-new-tip').length, 0);
  assert.equal(buildThreadEntries(stateOf('open')).filter(e => e.action === 'carry-onto-new-tip').length, 1);
});

await provesAsync({ claim: undefined as never, id: 'v6885.s4.f2.the_press_reads_the_drafts_state_first_and_a_merged_or_closed_draft_starts_nothing', evidence: E, sourceRef: 'hubCommands.carryOntoNewTip → hubBuild.readDraftPrState (pr-state)' }, async () => {
  for (const state of ['merged', 'closed'] as const) {
    const actions = launcher({ state, mergeable: false });
    const old = pr122(); setJobs([old]);   // the page's record still says nothing about the state: the launcher says it
    const r = await hubCommands(heldEngine().deps).carryOntoNewTip(old.id);
    assert.equal(r.ok, false, state); assert.match(r.reason ?? '', new RegExp(`already ${state}|is ${state}|${state}`)); assert.match(r.reason ?? '', /#122/);
    assert.ok(actions.includes('pr-state')); assert.equal(getJobs().length, 1, 'nothing was started'); assert.equal(getJobs()[0].carriedTo, undefined);
    assert.equal(getJobs()[0].build?.pr?.state, state, 'the state is kept on the draft');
  }
  /* the launcher cannot be reached: the press goes on with what the page has */
  launcher(null); const old = pr122(); setJobs([old]);
  assert.equal((await hubCommands(heldEngine().deps).carryOntoNewTip(old.id)).ok, true);
  setJobs([]); setGitHubTransportForTests(null);
});

await provesAsync({ claim: undefined as never, id: 'v6885.s4.f2.a_carrier_that_stopped_without_a_draft_or_was_archived_does_not_block_a_second_carry', evidence: E, sourceRef: 'hubCarryOnto.carrierLive / hubCommands.carryOntoNewTip' }, async () => {
  const carrier = (over: Partial<HubJob>): HubJob => ({ ...pr122(), id: 'job_carrier', name: 'Carry onto x: y', ...over, build: over.build ?? newBuildRecord(null, ROOT) } as HubJob);
  assert.equal(carrierLive(undefined), false);
  assert.equal(carrierLive(carrier({})), true, 'a carrier on its way');
  assert.equal(carrierLive(carrier({ archivedAt: 5 } as never)), false, 'archived');
  assert.equal(carrierLive(carrier({ status: 'stopped' } as never)), false, 'stopped, no draft');
  assert.equal(carrierLive(carrier({ status: 'stopped', build: { ...newBuildRecord(null, ROOT), pr: pr122().build!.pr } } as never)), true, 'stopped but it has a draft');
  const cases: Array<[string, Partial<HubJob>, boolean]> = [['a live carrier', {}, false], ['an archived carrier', { archivedAt: 5 } as never, true], ['a carrier stopped with no draft', { status: 'stopped' } as never, true]];
  for (const [label, over, allowed] of cases) {
    launcher(null);
    const old = { ...pr122({ carriedTo: { jobId: 'job_carrier', name: 'Carry onto x: y', at: 9 } }), id: 'job_old' } as HubJob;
    setJobs([old, carrier(over)]);
    const r = await hubCommands(heldEngine().deps).carryOntoNewTip('job_old');
    assert.equal(r.ok, allowed, `${label}: ${r.reason}`); assert.equal(getJobs().length, allowed ? 3 : 2, label);
    if (allowed) assert.notEqual(getJobs().find(j => j.id === 'job_old')?.carriedTo?.jobId, 'job_carrier', 'the old job now names the new carrier');
    else assert.match(r.reason ?? '', /already being carried/);
  }
  setJobs([]); setGitHubTransportForTests(null);
});

finishEvidenceSuite('v6885-s4-gate-f2');
