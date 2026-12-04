// v6.8.8.4 Gate C (C2, C4, C5, C6, C7) — a repository job driven through hubCommands ALONE: ticket-less start → plan → Go →
// the consent sheet → the CI lane, on the real publisher with its native-dialog seam, the real launcher session code for the
// file tools, and substituted transports (GitHub's Git Data API is a local bare repository; the CI run is a stub). Nothing here
// opens the Hub screen: every step is a command, and the two macOS dialogs are the only owner steps (the publisher's seam).
// $0: nothing leaves the machine.
import { ciReceiptFields } from '../support/sandboxCi';
import '../support/setup';
import { strict as assert } from 'node:assert';
import { rmSync } from 'node:fs';
import { publisherFixture, fixtures } from '../support/publisherFixture';
import { status as healStatusOf, approveProfile, diff, tool, planMapFor, stage } from '../../scripts/heal/session.mjs';
import { remoteLaneOf } from '../../scripts/heal/remote-lane.mjs';
import { setHealTransport } from '../../src/utils/healClient';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';
import { ensureJobsLoaded, getJobs, setJobs, isJobBusy, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { hubCommands } from '../../src/utils/hubCommands';
import { agreeSheet, draftPrOffer, loadSheetFacts, openSheet, sheetLines } from '../../src/utils/hubBuild';
import { buildThreadEntries } from '../../src/utils/hubBuildThread';
import { role, scriptedEngine, until } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
const oldFetch = globalThis.fetch;
const J = (id: string) => getJobs().find(j => j.id === id)!;
const CLOSING = /\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+(?:https?:\/\/\S+\/issues\/)?#?\d+/i;
const PLAN = { tasks: [{ title: 'Change the message', detail: 'Edit index.js so the message says LocAI stopped checking.', role: 'builder', dependsOn: [] }],
  acceptanceCriteria: [{ id: 'AC-1', statement: 'The message says LocAI stopped checking.', evidenceKind: 'content', verification: 'Read the diff.', required: true, mechanism: 'reviewer', covers: [1, 2] }] };
const SETTINGS = { jobCeilingUsd: 5, reviewPolicy: 'off', compactAtEnd: false, maxRepairs: 0, allowUnknownSpend: true } as never;
/* The Lead and the checker's seat are on Google; the writer is on OpenAI: the checker of a repository job is a different provider from the writer. */
const crew = () => [role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false, ceilingUsd: 3 }), role('builder', 'gpt', 'gpt-6-sol', { ceilingUsd: 3 })];

/** The whole drive, ticket-less start to the grant; with `full`, also the run after it. */
async function drive(full: boolean, o: { sameProvider?: boolean } = {}) {
  const natives: string[] = [];
  const f = publisherFixture({ production: true, native: (async (review: { kind?: string }) => { natives.push(String(review?.kind ?? 'grant')); }) as never });
  const authorizeBodies: Record<string, unknown>[] = [], actions: string[] = [], stageBodies: Record<string, unknown>[] = [];
  let ciState: 'green' | 'red' = 'green', pushedSha: string | null = null, jobIdOf = '';
  const swap = (b: Record<string, unknown>) => ({ ...b, ...(b.jobId ? { jobId: f.ws.jobId } : {}) });
  setGitHubTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/session')) return json({ ok: true, value: { capability: 'fixture-capability', expiresAt: Date.now() + 60000 } });
    const b = swap(JSON.parse(String(init?.body))); actions.push(String(b.action));
    if (b.action === 'authorize') authorizeBodies.push(b);
    try {
      if (b.action === 'ci-run') return json({ ok: true, value: { state: ciState, sha: pushedSha, runId: 11, url: 'https://github.com/x/y/actions/runs/11', ...(ciState === 'red' ? { failed: ['typecheck'] } : ciReceiptFields()) } });
      const value = await f.publisher.handle(b) as { sha?: string };
      if (b.action === 'checkpoint') pushedSha = value.sha ?? null;
      return json({ ok: true, value });
    } catch (e: any) { return json({ ok: false, error: String(e?.message ?? e), code: e?.code ?? 'refused', ...(e?.reason ? { reason: e.reason } : {}) }, 400); }
  }) as typeof fetch);
  setHealTransport(async (path, init) => {
    if (path === 'stage') { const body = JSON.parse(String(init?.body)); stageBodies.push(body); const r = stage(f.ws, { kind: 'root', path: f.root, rootId: 'fixture', label: 'fixture' }, { replace: true, repository: body.repository === true }) as { ok: boolean; error?: string }; if (!r.ok) return { ok: true, body: r }; const st = healStatusOf(f.ws); return { ok: true, body: { ok: true, files: st.source.files, baseFingerprint: st.source.baseFingerprint } }; }
    if (path.startsWith('status')) return { ok: true, body: healStatusOf(f.ws) };
    if (path === 'profile') { const p = JSON.parse(String(init?.body)); return { ok: true, body: approveProfile(f.ws, { required: p.required, advisory: p.advisory, networkPolicy: 'offline' }) }; }
    if (path.startsWith('diff?')) return { ok: true, body: diff(f.ws) };
    if (path === 'plan-map') return { ok: true, body: planMapFor(f.ws, { candidates: JSON.parse(String(init?.body)).candidates, text: JSON.parse(String(init?.body)).text }) };
    if (path === 'tool') { const p = JSON.parse(String(init?.body)); return { ok: true, body: await tool(f.ws, p.name, p.args, { canWrite: p.canWrite, taskId: p.taskId, signal: init?.signal }) }; }
    return { ok: false, body: { ok: false, error: `not in this fixture: ${path}` } };
  });
  const entries = [{ path: 'index.js', bytes: 21, hash: 'h1', purpose: null }, { path: 'package.json', bytes: 80, hash: 'h2', purpose: null }, { path: 'docs/notes.md', bytes: 40, hash: 'h3', purpose: null }];
  const packView = { ok: true, choice: null, pack: { schema: 1, kind: 'whole', touches: [], tests: [], entries, files: entries.length, count: entries.length + 4, bytes: 141, cap: { maxEntries: 2000, maxTotalBytes: 50_000_000, maxFileBytes: 5_000_000 },
    folders: [{ path: '', entries: 2, bytes: 101, total: 2, ticked: true, partial: false }, { path: 'docs', entries: 1, bytes: 40, total: 1, ticked: true, partial: false }], excluded: [] } };
  globalThis.fetch = (async (input: RequestInfo | URL) => String(input).startsWith('/launcher/heal/pack') ? json(packView) : (() => { throw new Error(`Network forbidden: ${String(input)}`); })()) as typeof fetch;
  const engine = scriptedEngine({ plan: PLAN, tasks: { 'Change the message': async tool => {
    await tool('workspace_read', { path: 'index.js' });
    const r = await tool('workspace_write', { path: 'index.js', content: 'console.log("LocAI stopped checking");\n' });
    return `Changed the message. ${String(r).slice(0, 40)}`; } } });
  const commands = hubCommands(engine.deps);
  try {
    /* The elsewhere branch: GitHub's main moved on, the job's folder is on `baseline`, and both are at the same commit on GitHub. */
    assert.equal(remoteLaneOf(f.ws.dir), null, 'before the start nothing is latched');
    const started = commands.start({ ask: 'Change the message so it says LocAI stopped checking.', acceptance: ['The message says LocAI stopped checking'], repository: { rootId: 'fixture' }, settings: SETTINGS, roles: crew() });   // v6.8.8.5 Gate A (A6, rule 19): a same-provider crew is refused at Start now (v6885-gate-a-lane.ts); the checker's own block is still proved below, with the Lead moved to the writer's provider after the start
    assert.equal(started.ok, true, started.reason); assert.equal(started.planning, true, 'a repository start plans on the same press, with a Lead');
    const id = jobIdOf = started.jobId!;
    assert.equal(J(id).ticketIds?.length ?? 0, 0, 'no ticket'); assert.equal(J(id).build?.ticket.number, 0); assert.equal(J(id).build?.rootId, 'fixture');
    assert.equal(J(id).codeJob?.mode, 'fix');
    assert.deepEqual(J(id).roles.map(r => r.ceilingUsd), [3, 3]);
    await until(() => J(id).status === 'planned' || !!J(id).planFailure, 'the plan landed on the start press', 20000);
    assert.equal(J(id).status, 'planned', JSON.stringify({ failure: J(id).planFailure, events: J(id).build?.events.map(e => e.text) }));
    assert.deepEqual(stageBodies.map(b => [b.repository, (b.source as { rootId?: string }).rootId]), [[true, 'fixture']], 'staged from the commit: the launcher was told it is a repository job');
    assert.equal(remoteLaneOf(f.ws.dir)?.lane, 'ci-verified', 'the latch is set at staging, before any dialog');
    assert.ok(actions.indexOf('base') >= 0 && engine.calls.some(c => c.kind === 'plan'), 'the base was read, then the Lead planned');
    /* v6.8.8.4 Gate D (rule 19): the base line is its own conversation entry ('base', "What the job builds on"); "Repository copy staged" is the staging line alone. */
    assert.ok(J(id).build!.events.some(e => e.kind === 'base' && e.text.includes(`It builds on commit ${f.baseSHA.slice(0, 7)} of baseline. 0 uncommitted and 1 untracked file in your folder is not part of it.`)), `the commit it builds on, and what the folder leaves out, are in the conversation: ${J(id).build!.events.map(e => e.text).join(' | ')}`);
    assert.ok(J(id).build!.events.filter(e => e.kind === 'staged').every(e => !/It builds on|draft pull request will target/.test(e.text)), 'the staging line says nothing of the base');
    const titles = buildThreadEntries(J(id)).map(e => e.title);
    assert.equal(titles.filter(t => t === 'Repository copy staged').length, 1, 'one entry has the staging heading');
    assert.equal(titles.filter(t => t === 'What the job builds on').length, 1, 'the base line has its own heading');
    assert.equal(J(id).build!.base?.head, f.baseSHA);
    assert.equal(engine.calls.filter(c => c.kind === 'plan').length, 1);
  const planCall = engine.calls.find(c => c.kind === 'plan')!;
  assert.ok(planCall.args.maxTokens! > 0 && planCall.args.maxTokens! <= 16384, `the planning call reserves its class, not the model's whole allowance: ${planCall.args.maxTokens}`);
    assert.ok(J(id).planMap, 'the planning map was read');

    /* Go opens the sheet. Nothing is granted, pushed or latched further by that press. */
    const first = commands.go(id);
    assert.equal(first.ok, false); assert.equal(first.needsBuildConsent, true, first.reason);
    assert.deepEqual([natives.length, f.writes.length, authorizeBodies.length], [0, 0, 0]);
    const inputs = { connections: [{ id: 'openai', connected: true }, { id: 'anthropic', connected: true }], catalogs: { gpt: [{ id: 'gpt-6-sol' }], claude: [{ id: 'claude-sonnet-5' }] } };
    const facts = await loadSheetFacts(id, inputs);
    assert.equal(facts.ok, true, facts.reason);
    assert.deepEqual(facts.lanes.map(l => [l.id, l.enabled]), [['ci-mac', true], ['openai-shell', true], ['anthropic-managed', true], ['gemini-antigravity', false]]);
    assert.equal(facts.sheet!.environmentId, 'ci-mac', 'the CI lane is the default');
    assert.deepEqual(facts.sheet!.checks, [], 'no script is switched on for the CI lane (the CI VM runs its own steps); the scripts are only offered when a provider lane is chosen');
    assert.equal(facts.sheet!.writer.model, 'gpt-6-sol');
    assert.equal(sheetLines(facts.sheet!, facts.pack).provider, "Checked on your CI Mac · gpt-6-sol writes in this job's contained copy");
    assert.equal(facts.base?.ok, true, facts.base?.line);

    /* Approve what is shown: the grant's dialog, on the job's own branch, with no issue and no provider. */
    /* The same-provider case sets the profile itself so it does not depend on the profile blocker the CI lane has (see the report). */
    if (o.sameProvider) { const { patchJob } = await import('../../src/utils/hub'); patchJob(id, j => ({ roles: j.roles.map(r => r.kind === 'lead' ? { ...r, provider: 'gpt' as never, model: 'gpt-6-sol' } : r), codeJob: { ...j.codeJob!, profile: { required: ['sandbox-ci'], advisory: [], networkPolicy: 'offline' } as never } })); }
    const ok = await commands.approveBuild(id, agreeSheet(openSheet(facts.sheet!), J(id)));
    assert.equal(ok.ok, true, ok.reason);
    assert.equal(authorizeBodies.length, 1);
    const a = authorizeBodies[0];
    assert.deepEqual([a.egress, a.issue, a.scripts, a.environmentId], ['github-source-only', null, undefined, undefined], 'nothing is sent to a provider sandbox; no issue exists');
    assert.match(String(a.contract), /^Change the message[\s\S]*\n\nNo ticket\n/);
    assert.equal(J(id).codeJob?.lane, 'ci-verified'); assert.equal(J(id).codeJob?.remote, undefined, 'never enrolled with a provider sandbox');
    assert.equal(J(id).build!.grant!.branch, `locai/job-${f.ws.jobId}`, 'the grant is on locai/job-<id>');
    assert.deepEqual(natives, ['publishing-grant'], 'one macOS dialog so far');
    assert.ok(J(id).build!.events.some(e => e.kind === 'grant' && /Work-in-progress checkpoints for the CI Mac push to locai\/job-/.test(e.text)));
    assert.equal(f.writes.filter(w => w.includes('/git/refs')).length, 0, 'nothing is pushed by the grant itself');

    if (!full) return;
    if (o.sameProvider) {
      /* C5: the Lead and the writer are both on OpenAI, so there is no checker on a different provider: BLOCKED, never a pass, and no review call. */
      await until(() => !isJobBusy(id) && J(id).tasks.some(t => t.checkResults?.some(c => /The checker must be a seat on a different provider from the writer/.test(c.detail ?? ''))), 'the checker is blocked', 30000)
        .catch(e => { throw new Error(`${e.message}: ${JSON.stringify(J(id).tasks.map(t => [t.status, t.checkResults?.map(c => c.detail)]))}`); });
      assert.equal(engine.calls.filter(c => c.kind === 'criterion-review').length, 0, 'no review call was made by a checker on the writer\'s provider');
      assert.ok(J(id).tasks.every(t => t.status !== 'done'), 'the task is not accepted on a blocked check');
      return;
    }
    /* The job runs: the writer edits with the file tools, the candidate is pushed as a work-in-progress checkpoint, and the CI run for that commit is the check. */
    await until(() => !isJobBusy(id) && J(id).build!.receipts.some(r => r.ci), 'the CI run was recorded', 30000).catch(e => { throw new Error(`${e.message}: ${JSON.stringify({ status: J(id).status, tasks: J(id).tasks.map(t => [t.title, t.status, t.checkResults?.map(c => c.detail)]), events: J(id).build!.events.map(e => e.text), log: (J(id).log ?? []).slice(-5).map(l => l.text) })}`); });
    const receipt = J(id).build!.receipts.at(-1)!;
    assert.deepEqual([receipt.ci?.state, receipt.passed, receipt.wip, receipt.publication, receipt.sha], ['green', true, true, 'pushed', pushedSha]);
    assert.deepEqual([receipt.ci?.evidence, receipt.ci?.checks?.length, receipt.checksPassed], ['receipt', 9, 7], 'the receipt keeps what ran (v6.8.8.4 session 5, G2)');
    assert.deepEqual(actions.filter(x => x === 'checkpoint').length >= 1 && actions.includes('ci-run'), true);
    assert.equal(f.git(f.remote, ['rev-parse', `refs/heads/${J(id).build!.grant!.branch}^`]), f.baseSHA, 'the job branch is one commit on top of the commit the copy was made from');
    assert.equal(f.git(f.remote, ['show', `refs/heads/${J(id).build!.grant!.branch}:index.js`]), 'console.log("LocAI stopped checking");', 'the pushed commit holds the writer\'s change');
    assert.ok(!f.writes.some(w => w.includes('/merge') || w.includes('/issues/') || w.includes('ready_for_review')), 'never merges, never touches an issue');
    assert.deepEqual(natives, ['publishing-grant'], 'no second dialog: the draft pull request is not opened by anything here');
    /* C5: the checker of a repository job reads the diff on a different provider from the writer; C7: its turn asks for low effort and a review's reservation. */
    const reviews = engine.calls.filter(c => c.kind === 'criterion-review'), edits = engine.calls.filter(c => c.kind === 'task');
    assert.ok(reviews.length >= 1 && reviews.every(c => c.args.speaker === 'gemini'), `the checker is not the writer's provider: ${reviews.map(c => c.args.speaker)}`);
    assert.ok(reviews.every(c => c.args.effort === 'low' && c.args.maxTokens! > 0 && c.args.maxTokens! <= 8192), `a review asks for low effort and at most 8,192 output tokens: ${reviews.map(c => [c.args.effort, c.args.maxTokens])}`);
    assert.ok(edits.length >= 1 && edits.every(c => c.args.speaker === 'gpt' && c.args.maxTokens! > 0 && c.args.maxTokens! <= 32768), `the code edit reserves the code-edit class: ${edits.map(c => c.args.maxTokens)}`);
    const content = String(reviews[0].args.messages?.[0]?.content ?? '');
    assert.ok(content.includes('LocAI stopped checking') && /diff/.test(content), 'the checker was given the diff');
    assert.equal(draftPrOffer(J(id)).enabled, true, `green for the pushed commit: the draft pull request is offered (${draftPrOffer(J(id)).reason})`);
    for (const e of J(id).build!.events) assert.ok(!CLOSING.test(e.text), `no closing keyword: ${e.text}`);
    assert.equal(jobIdOf, id);
  } finally {
    /* Isolation: a job still running would keep calling the heal transport, which maps to the NEXT proof's fixture. Stop it and wait. */
    if (jobIdOf) { commands.stop(jobIdOf); await until(() => !isJobBusy(jobIdOf), 'the job stopped', 15000).catch(() => undefined); await new Promise(r => setTimeout(r, 100)); }
    setHealTransport(null); setGitHubTransportForTests(null); globalThis.fetch = oldFetch;
  }
}

try {
  await provesAsync({ claim: undefined as never, id: 'v6884.gate_c.ticketless_start_plan_go_and_the_sheet_through_commands_alone_on_the_ci_lane', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'hubCommands.start({repository}) → checkBaseForPlan → planJob → go → loadSheetFacts → approveBuild (ci-mac) → publisher authorize (locai/job-<id>) → work-in-progress checkpoint → ci-run' }, () => drive(false));

  await provesAsync({ claim: undefined as never, id: 'v6884.gate_c.the_ci_lane_job_runs_after_the_grant_pushes_a_wip_checkpoint_and_is_checked_by_the_ci_run', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'hubCommands.start({repository}) → checkBaseForPlan → planJob → go → loadSheetFacts → approveBuild (ci-mac) → publisher authorize (locai/job-<id>) → work-in-progress checkpoint → ci-run' }, () => drive(true));

  await provesAsync({ claim: undefined as never, id: 'v6884.gate_c.a_repository_jobs_checker_must_be_on_a_different_provider_from_its_writer', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hub.ts runTaskChecks reviewBatch (job.build): the role is a seat on another provider, else BLOCKED' }, () => drive(true, { sameProvider: true }));

  await provesAsync({ claim: undefined as never, id: 'v6884.gate_c.plan_on_a_repository_job_refuses_before_any_planning_call_when_the_base_refuses', evidence: ['production-callsite', 'production-behavior'],
    sourceRef: 'hubCommands.start / plan → checkBaseForPlan (baseCheck: not on GitHub, GitHub has more, detached) before planJob' }, async () => {
    const f = publisherFixture({ production: true, native: (async () => {}) as never });
    setGitHubTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/session')) return json({ ok: true, value: { capability: 'c', expiresAt: Date.now() + 60000 } });
      const b = JSON.parse(String(init?.body)); if (b.jobId) b.jobId = f.ws.jobId;
      try { return json({ ok: true, value: await f.publisher.handle(b) }); } catch (e: any) { return json({ ok: false, error: String(e?.message ?? e), code: e?.code ?? 'refused' }, 400); }
    }) as typeof fetch);
    setHealTransport(async (path, init) => {
      if (path === 'stage') { const r = stage(f.ws, { kind: 'root', path: f.root, rootId: 'fixture', label: 'fixture' }, { replace: true, repository: true }) as { ok: boolean }; if (!r.ok) return { ok: true, body: r }; const st = healStatusOf(f.ws); return { ok: true, body: { ok: true, files: st.source.files, baseFingerprint: st.source.baseFingerprint } }; }
      if (path.startsWith('status')) return { ok: true, body: healStatusOf(f.ws) };
      if (path === 'plan-map') return { ok: true, body: planMapFor(f.ws, { candidates: JSON.parse(String(init?.body)).candidates, text: JSON.parse(String(init?.body)).text }) };
      return { ok: false, body: { ok: false, error: `not in this fixture: ${path}` } };
    });
    const engine = scriptedEngine({ plan: PLAN });
    const commands = hubCommands(engine.deps);
    const planningCalls = () => engine.calls.filter(c => c.kind === 'plan').length;
    try {
      /* The job's branch is not on GitHub: the start stages, says so, and sends no planning call. */
      f.git(f.remote, ['update-ref', '-d', 'refs/heads/baseline']);
      const started = commands.start({ ask: 'Change the message.', repository: { rootId: 'fixture' }, settings: SETTINGS, roles: crew() });
      assert.equal(started.ok, true, started.reason);
      const id = started.jobId!;
      await until(() => !!J(id).build?.events.some(e => e.kind === 'problem'), 'the refusal is in the conversation', 15000);
      const problem = J(id).build!.events.find(e => e.kind === 'problem')!;
      assert.match(problem.text, /^Not planned: Push this branch first: baseline is not on GitHub yet/); assert.equal(problem.ok, false);
      await new Promise(r => setTimeout(r, 200));
      assert.equal(planningCalls(), 0, 'no planning call was sent'); assert.equal(J(id).status, 'draft'); assert.equal(J(id).totalUsd, 0); assert.equal(J(id).planBudget, undefined, 'nothing was budgeted');
      /* The Plan button asks the same question and gets the same answer. */
      assert.equal(commands.plan(id).ok, true);
      await until(() => J(id).build!.events.filter(e => e.kind === 'problem').length >= 2, 'the second refusal', 15000);
      assert.equal(planningCalls(), 0, 'Plan refuses too, before any call');
      /* GitHub has more than the copy has: another sentence, still no call. */
      const elsewhere = f.git(f.remote, ['commit-tree', `${f.baseSHA}^{tree}`, '-p', f.baseSHA, '-m', 'main has moved on']);
      f.git(f.remote, ['update-ref', 'refs/heads/baseline', elsewhere]);
      commands.plan(id);
      await until(() => J(id).build!.events.filter(e => e.kind === 'problem').length >= 3, 'the third refusal', 15000);
      assert.match(J(id).build!.events.filter(e => e.kind === 'problem').at(-1)!.text, /^Not planned: Pull first: GitHub has commits on baseline that this job's copy does not/);
      assert.equal(planningCalls(), 0);
      /* Once GitHub matches, Plan plans. */
      f.git(f.remote, ['update-ref', 'refs/heads/baseline', f.baseSHA]);
      assert.equal(commands.plan(id).ok, true);
      await until(() => J(id).status === 'planned' || !!J(id).planFailure, 'the plan', 20000);
      assert.equal(J(id).status, 'planned'); assert.equal(planningCalls(), 1);
      assert.ok(J(id).build!.events.some(e => e.kind === 'base' && /^The draft pull request will target baseline/.test(e.text)), 'and the base line is in the conversation, under its own heading');
    } finally { setHealTransport(null); setGitHubTransportForTests(null); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6884.gate_c.a_roles_limit_is_never_above_the_jobs', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hubCommands.start → roles clamped to settings.jobCeilingUsd' }, async () => {
    const engine = scriptedEngine({ plan: PLAN }); const commands = hubCommands(engine.deps);
    const over = [role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false, ceilingUsd: 3 }), role('builder', 'gpt', 'gpt-6-sol', { ceilingUsd: 3 }), role('scribe', 'kimi', 'kimi-k2.6', { ceilingUsd: 1 }), role('free', 'kimi', 'kimi-k2.6', { ceilingUsd: 0 })];
    const s = commands.start({ ask: 'Write a note.', roles: over, settings: { jobCeilingUsd: 2, reviewPolicy: 'off', compactAtEnd: false, maxRepairs: 0, allowUnknownSpend: true } as never });
    assert.equal(s.ok, true, s.reason);
    assert.deepEqual(J(s.jobId!).roles.map(r => r.ceilingUsd), [2, 2, 1, 0], 'a $3 seat on a $2 job reads $2; a lower or unset limit is left as it was');
    const none = commands.start({ ask: 'Write another note.', roles: over, settings: { jobCeilingUsd: 0, reviewPolicy: 'off', compactAtEnd: false, maxRepairs: 0, allowUnknownSpend: true } as never });
    assert.deepEqual(J(none.jobId!).roles.map(r => r.ceilingUsd), [3, 3, 1, 0], 'a job with no ceiling clamps nothing');
    assert.deepEqual(over.map(r => r.ceilingUsd), [3, 3, 1, 0], 'the caller\'s roles are not changed');
    await until(() => getJobs().every(j => !isJobBusy(j.id)), 'planning settled', 15000).catch(() => undefined);
  });
} finally { for (const dir of fixtures) rmSync(dir, { recursive: true, force: true }); finishEvidenceSuite('v6884-gate-c-drive'); }
void ({} as HubJob);
