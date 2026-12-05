// v6.8.8.5 session 4, Gate F1: a target that only moved forward does not cancel the draft.
// The shape is job_mx7mlc44_6mv6: staged from 9b59a30…, CI green on 5d128f07…, branch claude/trusting-bardeen-2ywdhk, the target
// 34 commits ahead of the staged commit. Page side: draftBaseCheck (accepts a descendant tip, refuses the rest; baseCheck stays
// strict), candidateSummary with a moved target. Launcher side: the real publisher over scratch git and a stand-in GitHub:
// `base` reports recordedToTip, previewPR works on a moved target and says so, approvePR names TARGET_MOVED (BRANCH_MOVED stays
// for the job branch), 'pr-state' reads and writes nothing. $0: no provider, no network, no clock.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { role } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { ensureJobsLoaded, setJobs, newJob, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { openDraftPr, newBuildRecord, baseCheck, draftBaseCheck, targetMoveLine, mergeLine, REFUSAL_SENTENCE, type BaseRead } from '../../src/utils/hubBuild';
import { candidateSummary, candidateSummaryText } from '../../src/utils/hubCandidate';
import { GitHubFault, REFUSAL_REASONS } from '../../scripts/github/service.mjs';
import { READ_ACTIONS } from '../../scripts/github/publisher.mjs';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';
import { publisherFixture, fixtures } from '../support/publisherFixture';
import { ciReceiptFields, stageSandboxRun } from '../support/sandboxCi';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
console.warn = () => {};
const E = 'production-behavior' as const;
const STAGED = '9b59a30' + 'a'.repeat(33), CI = '5d128f07' + 'b'.repeat(32), TIP = '1f2e3d4' + 'c'.repeat(33), BRANCH = 'claude/trusting-bardeen-2ywdhk';
const recorded = { at: 1, branch: BRANCH, head: STAGED };
const read = (over: Partial<BaseRead> = {}): BaseRead => ({ branch: BRANCH, detached: false, head: TIP, remoteTip: TIP, relation: 'same', recorded: { sha: STAGED, branch: BRANCH, copyOf: 'commit' }, leftOut: { uncommitted: 0, untracked: 0, ignored: 0 }, recordedToTip: { relation: 'descendant', commits: 34 }, ...over });
const reasonOf = (reason: string) => (e: unknown) => e instanceof GitHubFault && e.reason === reason;

/* ── the page: draftBaseCheck ─────────────────────────────────────────────────────────────────────────────────────── */
proves({ claim: undefined as never, id: 'v6885.s4.f1.a_folder_pulled_to_a_target_that_is_34_commits_ahead_opens_the_draft_and_says_it_moved', evidence: E, sourceRef: 'hubBuild.draftBaseCheck / targetMoveLine' }, () => {
  assert.equal(baseCheck(recorded, read()).ok, false, 'the strict check (planning, Go) refuses this: the folder is not the staged commit');
  const d = draftBaseCheck(recorded, read());
  assert.equal(d.ok, true); assert.equal(d.branch, BRANCH);
  assert.deepEqual(d.moved, { branch: BRANCH, from: STAGED, tip: TIP, commits: 34 });
  assert.match(d.line, /34 commits/); assert.match(d.line, /not on the tip/); assert.match(d.line, /9b59a30/); assert.match(d.line, /1f2e3d4/);
  assert.equal(d.line, targetMoveLine(d.moved!), 'the one sentence is the same everywhere');
  /* the folder has not moved onto the tip but already holds it: GitHub has more than the folder */
  const behind = draftBaseCheck(recorded, read({ head: STAGED, relation: 'github-has-more' }));
  assert.equal(behind.ok, true); assert.equal(behind.moved!.commits, 34);
  /* one commit says "commit", not "commits" */
  assert.match(draftBaseCheck(recorded, read({ recordedToTip: { relation: 'descendant', commits: 1 } })).line, /moved 1 commit since/);
  /* GitHub's tip is still the staged commit: nothing moved, no `moved` */
  const still = draftBaseCheck(recorded, read({ head: STAGED, remoteTip: STAGED, recordedToTip: { relation: 'same', commits: 0 } }));
  assert.equal(still.ok, true); assert.equal(still.moved, undefined);
});
proves({ claim: undefined as never, id: 'v6885.s4.f1.a_different_branch_a_detached_head_a_rewritten_target_and_an_unseen_tip_still_refuse', evidence: E, sourceRef: 'hubBuild.draftBaseCheck refusals' }, () => {
  const strictOf = (now: BaseRead) => baseCheck(recorded, now);
  const other = read({ branch: 'main' });
  assert.deepEqual(draftBaseCheck(recorded, other), strictOf(other), 'a different branch: the strict answer, unchanged'); assert.equal(draftBaseCheck(recorded, other).ok, false);
  const detached = read({ branch: null, detached: true, relation: 'detached', remoteTip: null, recordedToTip: undefined });
  assert.deepEqual(draftBaseCheck(recorded, detached), strictOf(detached)); assert.equal(draftBaseCheck(recorded, detached).ok, false);
  for (const relation of ['unusable', 'not-on-github'] as const) assert.equal(draftBaseCheck(recorded, read({ relation })).ok, false, relation);
  assert.equal(draftBaseCheck(recorded, read({ remoteTip: null })).ok, false, 'no GitHub tip');
  const rewritten = draftBaseCheck(recorded, read({ recordedToTip: { relation: 'not-descendant', commits: null } }));
  assert.equal(rewritten.ok, false); assert.match(rewritten.line, /rewound or rewritten/); assert.match(rewritten.line, /Start a new job/);
  const unknown = draftBaseCheck(recorded, read({ recordedToTip: { relation: 'unknown', commits: null } }));
  assert.equal(unknown.ok, false); assert.match(unknown.line, /^Pull first: /); assert.match(unknown.line, /press Open draft PR again; the draft is not cancelled/);
  /* an old launcher that does not send recordedToTip: the strict answer */
  assert.deepEqual(draftBaseCheck(recorded, read({ recordedToTip: undefined })), strictOf(read({ recordedToTip: undefined })));
  /* the job's record and the staged copy name different commits */
  assert.equal(draftBaseCheck({ ...recorded, head: CI }, read()).ok, false);
  /* a read that failed is the strict answer too */
  assert.equal(draftBaseCheck(recorded, null).ok, false);
});

/* ── the candidate summary ────────────────────────────────────────────────────────────────────────────────────────── */
const grant = { at: 1, branch: BRANCH, expiresAt: 9e12 };
function candidate(): HubJob {
  const j = newJob('Wire in the new model', '', 'Wire it in.', { output: 'job', jobCeilingUsd: 2 } as never);
  j.roles = [role('lead', 'claude', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('builder', 'gpt', 'gpt-6-sol'), role('checker', 'gemini', 'gemini-3.5-flash', { canWrite: false })];
  j.codeJob = { mode: 'fix', lane: 'ci-verified', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 3, label: 'self' } } as never;
  j.tasks = [{ id: 't1', title: 'Wire in the model', roleId: 'builder', status: 'done', attempts: 1, artifactExpectation: 'code-change' } as never];
  j.build = { ...newBuildRecord(null, 'self'), grant, receipts: [{ gate: 'ci-1', at: 1, passed: true, wip: true, applied: true, scripts: ['sandbox-ci'], checksPassed: 0, checksFailed: 0, changed: 1, publication: 'pushed', sha: CI, ci: { state: 'green', runId: 46470632142, ...ciReceiptFields() } }] };
  j.acceptanceContract = { schema: 1, goal: j.goal, generatedBy: { provider: 'gemini', model: 'm', at: 1, artifactSeen: false }, criteria: [{ id: 'AC-1', statement: 'AC-1', evidenceKind: 'structural', verification: 'read the diff', required: true, mechanism: 'reviewer' }] } as never;
  j.acceptanceEvidence = [{ criterionId: 'AC-1', status: 'PASS', detail: 'Wired in.', at: 10, artifactFingerprint: 'x', boundary: 'diff' }] as never;
  return j;
}
proves({ claim: undefined as never, id: 'v6885.s4.f1.a_moved_target_is_never_ready_and_the_summary_says_ci_ran_on_the_older_commit', evidence: E, sourceRef: 'hubCandidate.candidateSummary({moved}) / candidateSummaryText / pr.targetMoved' }, () => {
  const plain = candidateSummary(candidate());
  assert.equal(plain.ready, true, 'green CI and a passing checker, target not moved: ready'); assert.equal(plain.moved, undefined);
  assert.doesNotMatch(candidateSummaryText(plain), /\nTarget: /);
  const moved = { branch: BRANCH, from: STAGED, tip: TIP, commits: 34 };
  const s = candidateSummary(candidate(), { moved });
  assert.equal(s.ready, false); assert.deepEqual([s.ci.verdict, s.review.verdict], ['green', 'passing'], 'CI and the checker are unchanged; only the move differs');
  assert.match(s.headline, /^Offered as a draft, not ready: /); assert.match(s.headline, /moved 34 commits since this job was staged from 9b59a30/); assert.match(s.headline, /CI ran on the job's commit built on that older commit/);
  assert.deepEqual(s.moved, moved);
  const t = candidateSummaryText(s);
  assert.match(t, new RegExp(`\\nTarget: ${BRANCH} at 1f2e3d4ccc, 34 commits past 9b59a30aaa, the commit this job was staged from\\. CI ran on the older commit\\.\\n`));
  assert.match(t, new RegExp(`^Offered as a draft, not ready[^\\n]*\\nHead ${CI}\\.\\n`), 'the head is still the commit CI checked');
  /* an unknown count still says it moved */
  assert.match(candidateSummaryText(candidateSummary(candidate(), { moved: { ...moved, commits: null } })), /Target: .*, moved past 9b59a30aaa/);
  /* the move recorded on the job's draft is read when the caller does not pass one */
  const j = candidate(); j.build!.pr = { at: 1, number: 7, url: 'u', draft: true, target: BRANCH, branch: BRANCH, targetMoved: moved };
  assert.equal(candidateSummary(j).ready, false); assert.match(candidateSummaryText(candidateSummary(j)), /\nTarget: /);
  assert.match(mergeLine(true), /can merge/); assert.match(mergeLine(false), /conflicts/); assert.match(mergeLine(null), /not known yet/);
});
proves({ claim: undefined as never, id: 'v6885.s4.f1.target_moved_is_a_named_refusal_with_its_own_sentence_and_pr_state_is_a_read', evidence: E, sourceRef: 'service.REFUSAL_REASONS; hubBuild.REFUSAL_SENTENCE; publisher.READ_ACTIONS' }, () => {
  assert.ok(REFUSAL_REASONS.includes('TARGET_MOVED')); assert.ok(READ_ACTIONS.includes('pr-state'));
  for (const r of ['TARGET_MOVED', 'BRANCH_MOVED']) assert.ok(typeof REFUSAL_SENTENCE[r] === 'string' && REFUSAL_SENTENCE[r].length > 20, `${r} has a sentence`);
  assert.match(REFUSAL_SENTENCE.TARGET_MOVED, /Press Open draft PR again/); assert.notEqual(REFUSAL_SENTENCE.TARGET_MOVED, REFUSAL_SENTENCE.BRANCH_MOVED);
});


/* ── openDraftPr: a grant that ended is renewed first ─────────────────────────────────────────────────────────────── */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
/** The launcher, substituted: records every action; `renew` answers as `renewal` says. */
function draftLauncher(renewal: 'ok' | 'declined') {
  const actions: string[] = [];
  setGitHubTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/session')) return json({ ok: true, value: { capability: 'c', expiresAt: Date.now() + 60000 } });
    const b = JSON.parse(String(init?.body)); actions.push(b.action);
    if (b.action === 'base') return json({ ok: true, value: read() });
    if (b.action === 'renew') return renewal === 'ok' ? json({ ok: true, value: { branch: BRANCH, expiresAt: b.expiresAt } }) : json({ ok: false, error: 'declined', code: 'forbidden', reason: 'OWNER_DECLINED' }, 403);
    if (b.action === 'preview-pr') return json({ ok: true, value: { previewId: 'p1', title: 't', body: 'b', target: b.target } });
    if (b.action === 'approve-pr') return json({ ok: true, value: { number: 9, url: 'https://github.com/x/y/pull/9', draft: true, mergeable: true } });
    return json({ ok: false, error: `unexpected ${b.action}`, code: 'refused' }, 400);
  }) as typeof fetch);
  return actions;
}
function endedGrantJob(): HubJob {
  const j = candidate(); j.build!.grant = { at: 1, branch: BRANCH, expiresAt: 1 };
  j.build!.base = recorded; j.build!.consent = { target: BRANCH, hours: 8 } as never;
  setJobs([j]); return j;
}
await provesAsync({ claim: undefined as never, id: 'v6885.s4.f1.a_job_whose_grant_ended_is_renewed_before_the_draft_is_prepared_and_a_refused_renewal_opens_nothing', evidence: ['production-behavior', 'wire-request'], sourceRef: 'hubBuild.openDraftPr → renewGrant (publisher renew) before preview-pr / approve-pr' }, async () => {
  try {
    const j = endedGrantJob(), actions = draftLauncher('ok');
    const r = await openDraftPr(j.id);
    assert.equal(r.ok, true, r.reason);
    assert.deepEqual(actions, ['base', 'renew', 'preview-pr', 'approve-pr'], 'the renewal is asked before the draft is previewed');
    /* a grant still in force asks for nothing */
    const live = candidate(); live.build!.grant = { at: 1, branch: BRANCH, expiresAt: Date.now() + 3600_000 }; live.build!.base = recorded; live.build!.consent = { target: BRANCH, hours: 8 } as never; setJobs([live]);
    const a2 = draftLauncher('ok'); assert.equal((await openDraftPr(live.id)).ok, true);
    assert.deepEqual(a2, ['base', 'preview-pr', 'approve-pr'], 'no renew for a live grant');
    /* the owner declines the renewal: nothing is previewed or opened, and the refusal is said */
    const ended = endedGrantJob(), a3 = draftLauncher('declined');
    const d = await openDraftPr(ended.id);
    assert.equal(d.ok, false); assert.match(d.reason ?? '', /^The draft pull request was not prepared: The publishing grant was not renewed/);
    assert.deepEqual(a3, ['base', 'renew'], 'neither preview-pr nor approve-pr was called');
  } finally { setGitHubTransportForTests(null); }
});

/* ── the real publisher ───────────────────────────────────────────────────────────────────────────────────────────── */
type Fx = ReturnType<typeof publisherFixture>;
/** A job with one commit pushed on its branch and a green CI run for it. */
async function pushed() {
  const f = publisherFixture({ repository: true });
  const a = await f.auth({ issue: null }); writeFileSync(join(f.ws.repo, 'index.js'), 'console.log("ci");\n');
  const head = (await f.call({ action: 'checkpoint', gate: 'ci-1', wip: true })).sha as string;
  stageSandboxRun(f, { id: 5, sha: head });
  return { f, a, head };
}
/** The target (`baseline`) moves forward by n commits, made in the owner's folder and pushed to GitHub; the folder is left where it was. */
function moveTarget(f: Fx, n: number, { folderKeeps = true } = {}) {
  for (let i = 1; i <= n; i++) { writeFileSync(join(f.root, `later-${i}.txt`), `later ${i}\n`); f.git(f.root, ['add', `later-${i}.txt`]); f.git(f.root, ['commit', '-m', `later ${i}`]); }
  const tip = f.git(f.root, ['rev-parse', 'HEAD']); f.git(f.remote, ['fetch', f.root, `+HEAD:refs/heads/baseline`]);
  if (!folderKeeps) f.git(f.root, ['reset', '-q', '--hard', f.baseSHA]);
  return tip;
}
try {
  await provesAsync({ claim: undefined as never, id: 'v6885.s4.f1.base_reports_how_the_target_stands_against_the_staged_commit_with_the_count', evidence: E, sourceRef: 'publisher.baseBranch → recordedToTip' }, async () => {
    const { f } = await pushed();
    const none = await f.call({ action: 'base' });
    assert.deepEqual(none.recordedToTip, { relation: 'same', commits: 0 }); assert.equal(none.relation, 'same');
    const tip = moveTarget(f, 3);
    const pulled = await f.call({ action: 'base' });
    assert.equal(pulled.remoteTip, tip); assert.equal(pulled.relation, 'same'); assert.deepEqual(pulled.recordedToTip, { relation: 'descendant', commits: 3 });
    /* the folder holds GitHub's commits but is back on the staged one */
    f.git(f.root, ['reset', '-q', '--hard', f.baseSHA]);
    const behind = await f.call({ action: 'base' });
    assert.equal(behind.relation, 'github-has-more'); assert.deepEqual(behind.recordedToTip, { relation: 'descendant', commits: 3 });
    /* the page's check over the real read: ok, 3 commits */
    const d = draftBaseCheck({ at: 1, branch: 'baseline', head: f.baseSHA }, behind as BaseRead); assert.equal(d.ok, true); assert.equal(d.moved!.commits, 3);
    /* GitHub has commits this folder has never fetched: unknown, never an error */
    const other = join(f.dir, 'other'); f.git(f.dir, ['clone', '-q', f.remote, other]); f.git(other, ['config', 'user.email', 'o@localhost']); f.git(other, ['config', 'user.name', 'O']);
    writeFileSync(join(other, 'elsewhere.txt'), 'x'); f.git(other, ['add', '.']); f.git(other, ['commit', '-m', 'elsewhere']); f.git(other, ['push', '-q', 'origin', 'HEAD:baseline']);
    const unseen = await f.call({ action: 'base' });
    assert.deepEqual(unseen.recordedToTip, { relation: 'unknown', commits: null });
    /* the target is rewritten to a commit that does not contain the staged one */
    f.git(other, ['checkout', '-q', '--orphan', 'rewritten']); writeFileSync(join(other, 'new.txt'), 'n'); f.git(other, ['add', '-A']); f.git(other, ['commit', '-q', '-m', 'rewritten']); f.git(other, ['push', '-q', '-f', 'origin', 'HEAD:baseline']);
    f.git(f.root, ['fetch', '-q', other, 'rewritten']);
    assert.deepEqual((await f.call({ action: 'base' })).recordedToTip, { relation: 'not-descendant', commits: null });
  });

  await provesAsync({ claim: undefined as never, id: 'v6885.s4.f1.preview_works_on_a_moved_target_and_its_body_says_the_target_moved', evidence: ['production-behavior', 'wire-request'], sourceRef: 'publisher.previewPR targetSHA !== baseSHA' }, async () => {
    const { f, head } = await pushed();
    const plain = await f.call({ action: 'preview-pr', target: 'baseline', title: 'AI-authored fixture proposal' });
    assert.doesNotMatch(plain.body, /moved since/, 'a target that did not move says nothing about moving');
    const tip = moveTarget(f, 4);
    const p = await f.call({ action: 'preview-pr', target: 'baseline', title: 'AI-authored fixture proposal' });
    assert.equal(p.head, head); assert.equal(p.targetSHA ?? tip, tip);
    assert.ok(p.body.includes(`Target baseline at ${tip}.`));
    assert.match(p.body, new RegExp(`The target moved since this job was staged from ${f.baseSHA} \\(4 commits\\): CI checked ${head}, which is built on ${f.baseSHA}, not on the target's tip\\.`));
    assert.match(p.body, /Exact candidate merge has no conflicts/, 'with the tip in the folder, the merge is still computed');
    /* the tip is not in this folder: "not computed", not a thrown git error */
    const q = await pushed(); const other = join(q.f.dir, 'other'); q.f.git(q.f.dir, ['clone', '-q', q.f.remote, other]);
    q.f.git(other, ['config', 'user.email', 'o@localhost']); q.f.git(other, ['config', 'user.name', 'O']); writeFileSync(join(other, 'elsewhere.txt'), 'x'); q.f.git(other, ['add', '.']); q.f.git(other, ['commit', '-m', 'elsewhere']); q.f.git(other, ['push', '-q', 'origin', 'HEAD:baseline']);
    const unseen = await q.f.call({ action: 'preview-pr', target: 'baseline', title: 'AI-authored fixture proposal' });
    assert.match(unseen.body, /Exact candidate merge base not known\. Exact candidate merge not computed: this Mac's folder does not have the target's tip yet/);
    assert.match(unseen.body, /The target moved since this job was staged from/); assert.doesNotMatch(unseen.body, /\(\d+ commits?\)/, 'no count when the tip is not here');
    /* the draft opens on the moved target and carries only the job's commit */
    const sent = await f.call({ action: 'approve-pr', previewId: p.previewId, ownerApproved: true });
    assert.equal(sent.status, 'STOP FOR OWNER SMOKE'); assert.ok(f.writes.includes('POST /pulls'));
  });

  await provesAsync({ claim: undefined as never, id: 'v6885.s4.f1.approve_names_target_moved_when_the_target_changes_after_the_preview_and_branch_moved_for_the_job_branch', evidence: E, sourceRef: 'publisher.approvePR TARGET_MOVED / BRANCH_MOVED' }, async () => {
    const t = await pushed();
    const p = await t.f.call({ action: 'preview-pr', target: 'baseline', title: 'AI-authored fixture proposal' });
    moveTarget(t.f, 2);
    await assert.rejects(() => t.f.call({ action: 'approve-pr', previewId: p.previewId, ownerApproved: true }), reasonOf('TARGET_MOVED'));
    assert.equal(t.f.writes.includes('POST /pulls'), false, 'nothing was opened');
    /* pressing again prepares a new preview at the new tip and that opens */
    const p2 = await t.f.call({ action: 'preview-pr', target: 'baseline', title: 'AI-authored fixture proposal' });
    assert.equal((await t.f.call({ action: 'approve-pr', previewId: p2.previewId, ownerApproved: true })).status, 'STOP FOR OWNER SMOKE');
    /* the job's own branch moved: still BRANCH_MOVED, not TARGET_MOVED */
    const b = await pushed();
    const pb = await b.f.call({ action: 'preview-pr', target: 'baseline', title: 'AI-authored fixture proposal' });
    b.f.git(b.f.remote, ['update-ref', `refs/heads/${b.a.branch}`, b.f.baseSHA, b.head]);
    await assert.rejects(() => b.f.call({ action: 'approve-pr', previewId: pb.previewId, ownerApproved: true }), reasonOf('BRANCH_MOVED'));
    assert.equal(b.f.writes.includes('POST /pulls'), false);
  });

  await provesAsync({ claim: undefined as never, id: 'v6885.s4.f1.pr_state_returns_githubs_mergeable_answer_and_does_not_change_the_journal', evidence: E, sourceRef: 'publisher.prState / READ_ACTIONS' }, async () => {
    const { f, head } = await pushed();
    await assert.rejects(() => f.call({ action: 'pr-state' }), reasonOf('NOTHING_PUBLISHED'), 'no draft yet');
    const p = await f.call({ action: 'preview-pr', target: 'baseline', title: 'AI-authored fixture proposal' });
    await f.call({ action: 'approve-pr', previewId: p.previewId, ownerApproved: true });
    const key = `publisher:${f.ws.jobId}`, before = JSON.stringify(f.journal.get(key)), writes = f.writes.length;
    const s = await f.call({ action: 'pr-state' });
    assert.equal(s.mergeable, true); assert.equal(s.mergeableState, 'clean'); assert.equal(s.state, 'open'); assert.equal(s.head, head); assert.equal(s.target, 'baseline');
    assert.equal(JSON.stringify(f.journal.get(key)), before, 'the journal is exactly as it was'); assert.equal(f.writes.length, writes, 'nothing written to GitHub');
  });
} finally { for (const d of fixtures) rmSync(d, { recursive: true, force: true }); }
finishEvidenceSuite('v6.8.8.5 session 4 Gate F1: a target that only moved forward does not cancel the draft');
