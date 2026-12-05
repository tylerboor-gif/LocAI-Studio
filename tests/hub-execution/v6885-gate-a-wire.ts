// v6.8.8.5 Gate A (A3) — the REAL engine against a scripted provider, at the wire.
// Cause (Ty's Mac, 12-01): the first real Hub repository job's writer never used a workspace tool. F1 (v6884-gate-f-path.ts) replaces
// deps.runTurn with scriptedEngine, so the prompt, the tool list and the provider request were never assembled by any test. Here the job is
// started the way Ty starts it (the one box, "LocAI's code" on, no ticket, mode 'box'), planned, approved on the CI lane and run with
// deps.runTurn = makeRunRoundtableSpeaker(...) exactly as tests/provider-wire/blind-acceptance-hub.ts builds it. Only the provider's HTTP is
// stubbed (globalThis.fetch, through the shared rig's providerFetch): the Lead and the checker are on Gemini (the Interactions SSE route
// /gemini/v1/interactions), the writer is on OpenAI (gpt: the Responses route /openai/v1/responses, with function_call items). The stub
// routes by URL and by the request's own content, and records every request body. The publisher, the launcher's session code, the contained
// copy, a local bare repository standing in for GitHub and the stubbed CI run are the shared rig's. $0: nothing leaves the machine.
// What these cases do NOT prove: what a real model chooses to do with these tools (the scripted writer is told what to call), the real
// GitHub (a local bare repository and a stubbed Actions API), the real CI VM (a receipt the rig's log carries), the macOS Keychain or
// native dialog (the publisher's dialog seam only), or Gemini's / OpenAI's real SSE framing beyond the shapes the senders already parse.
import './../support/setup';
import { strict as assert } from 'node:assert';
import { rmSync } from 'node:fs';
import { fixtures } from '../support/publisherFixture';
import { diff as copyDiff } from '../../scripts/heal/session.mjs';
import { getJobs, isJobBusy, type HubEngineDeps } from '../../src/utils/hub';
import { ensureJobsLoaded, setJobs } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { agreeSheet, loadSheetFacts, openSheet } from '../../src/utils/hubBuild';
import { CI_NO_CHANGE } from '../../src/utils/hubCiLane';
import { verificationDecision } from '../../src/utils/hubNextStep';
import { githubPublisherAction } from '../../src/utils/githubClient';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { connections, until } from '../support/fixtures';
import { RUN_46470632142 } from '../support/sandboxCi';
import { repositoryJobRig, startRepositoryJob, J, BOX_FILE, TYPO_COMMENT, type RigContext } from '../support/repositoryJobRig';
import { provesAsync as provesAsyncRaw, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
const provesAsync: typeof provesAsyncRaw = (async (meta: { id: string }, fn: () => Promise<unknown>) => {
  const t0 = Date.now();
  try { return await (provesAsyncRaw as any)(meta, fn); }
  finally { console.log(`TIMING v6885-gate-a-wire case ${meta.id.replace(/^v6885\.a3\./, '').slice(0, 50)}: ${Date.now() - t0} ms`); }
}) as never;
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const FIXED_COMMENT = TYPO_COMMENT.replace('milion', 'million');
/** The receipt the green run carries: run 46470632142's nine checks plus ci-preflight, so the three checks the grant requires passed. */
const CI_RESULTS = [...RUN_46470632142, { id: 'ci-preflight', status: 'pass' as const, code: 'OK', durationMs: 1, metrics: {} }];

type Wire = { seq: number; kind: 'plan' | 'writer' | 'checker' | 'lead-review' | 'other'; provider: 'openai' | 'gemini' | 'unknown'; url: string; body: any; text: string };
type Call = { name: string; args: Record<string, unknown> };
/** What the scripted writer answers to its n-th request (0-based): tool calls, or its final message. `outputs` are the tool results the request carries back. */
type WriterStep = (n: number, outputs: Array<{ call_id: string; output: string }>) => { calls?: Call[]; text?: string };

const sseResponse = (events: unknown[]) => new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
/** A Gemini Interactions SSE reply holding a model_output text, as blind-acceptance-hub.ts frames it. */
const geminiText = (n: number, text: string) => sseResponse([
  { event_type: 'interaction.created', interaction: { id: `a3-${n}`, status: 'in_progress', model: 'gemini-3.5-flash' } },
  { event_type: 'step.start', index: 0, step: { type: 'model_output' } }, { event_type: 'step.delta', index: 0, delta: { type: 'text', text } }, { event_type: 'step.stop', index: 0 },
  { event_type: 'interaction.completed', interaction: { id: `a3-${n}`, status: 'completed', usage: { total_input_tokens: 100, total_output_tokens: 50 } } },
]);
/** An OpenAI Responses SSE reply: function_call items, or a text. */
const openaiReply = (id: string, step: { calls?: Call[]; text?: string }) => sseResponse([
  { type: 'response.created', response: { id } },
  ...(step.calls ?? []).map((c, i) => ({ type: 'response.output_item.done', item: { type: 'function_call', id: `fc_${id}_${i}`, call_id: `call_${id}_${i}`, name: c.name, arguments: JSON.stringify(c.args) } })),
  ...(step.text ? [{ type: 'response.output_text.delta', delta: step.text }] : []),
  { type: 'response.completed', response: { id, status: 'completed', usage: { input_tokens: 500, output_tokens: 40 } } },
]);
const toolNames = (body: any): string[] => (Array.isArray(body?.tools) ? body.tools : []).map((t: any) => t?.name ?? t?.function?.name).filter(Boolean);
const PASS = (ids: string[]) => JSON.stringify({ verdicts: Object.fromEntries(ids.map(i => [i, 'PASS'])), details: Object.fromEntries(ids.map(i => [i, 'The comment now reads "million"; only that word changed.'])) });
const VERDICT = (ids: string[], status: string) => JSON.stringify({ verdicts: Object.fromEntries(ids.map(i => [i, status])), details: Object.fromEntries(ids.map(i => [i, `Reviewer says ${status}: the change does not meet the criterion.`])) });

/** The scripted provider: every request is recorded and routed by its URL (which provider) and its content (which seat). */
function provider(ctx: { plan: any; writer: WriterStep; checker?: (ids: string[]) => string; onWriterReply?: (n: number) => Promise<void> }) {
  const wires: Wire[] = []; let writerN = 0, gem = 0;
  const handler = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input).split('?')[0], body = JSON.parse(String(init?.body ?? '{}')), text = JSON.stringify(body);
    const ids = ((ctx.plan.acceptanceCriteria ?? []) as Array<{ id: string }>).map(c => c.id);
    if (/\/openai\/v1\/responses$/.test(url)) {
      const outputs = (Array.isArray(body.input) ? body.input : []).filter((i: any) => i?.type === 'function_call_output').map((i: any) => ({ call_id: String(i.call_id), output: String(i.output) }));
      wires.push({ seq: wires.length, kind: 'writer', provider: 'openai', url, body, text });
      const n = writerN++, step = ctx.writer(n, outputs);
      if (!step.calls?.length && ctx.onWriterReply) await ctx.onWriterReply(n);
      return openaiReply(`resp_a3_${n}`, step);
    }
    if (/\/gemini\/v1\/interactions$/.test(url)) {
      gem++;
      if (/Produce a plan as JSON ONLY/.test(text)) { wires.push({ seq: wires.length, kind: 'plan', provider: 'gemini', url, body, text }); return geminiText(gem, JSON.stringify(ctx.plan)); }
      if (/independent artifact content\/quality reviewer/.test(text)) { wires.push({ seq: wires.length, kind: 'checker', provider: 'gemini', url, body, text }); return geminiText(gem, (ctx.checker ?? PASS)(ids)); }
      if (/The crew finished/.test(text)) { wires.push({ seq: wires.length, kind: 'lead-review', provider: 'gemini', url, body, text }); return geminiText(gem, JSON.stringify({ outcome: 'achieved', summary: 'ok', defects: [], checks: [] })); }
      wires.push({ seq: wires.length, kind: 'other', provider: 'gemini', url, body, text }); return geminiText(gem, 'ok');
    }
    wires.push({ seq: wires.length, kind: 'other', provider: 'unknown', url, body, text });
    throw new Error(`the scripted provider has no route for ${url}`);
  };
  return { wires, handler, of: (k: Wire['kind']) => wires.filter(w => w.kind === k) };
}

/** The shared rig on the box, its engine the REAL speaker (makeRunRoundtableSpeaker), its provider the scripted one. */
function rig(o: { writer: WriterStep; checker?: (ids: string[]) => string; onWriterReply?: (n: number) => Promise<void> }) {
  let prov: ReturnType<typeof provider>;
  const r = repositoryJobRig({
    ci: 'green', size: 'small', mode: 'box', ciResults: CI_RESULTS,
    engine: (ctx: RigContext) => {
      prov = provider({ plan: ctx.plan, ...o });
      const runTurn = makeRunRoundtableSpeaker({ openaiKey: 'fixture', geminiKey: 'fixture', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never);
      return { deps: { runTurn, getConnections: () => connections, onSpend: () => {} } as unknown as HubEngineDeps };
    },
    providerFetch: (input, init) => prov.handler(input, init),
  });
  return Object.assign(r, { get prov() { return prov!; } });
}
type Rig = ReturnType<typeof rig>;

/** The brief, the start, the plan, the sheet's Approve on the CI lane and the grant (F1's `begin`, on the box). */
async function begin(r: Rig): Promise<string> {
  const { commands, f } = r;
  const id = await startRepositoryJob(r);
  assert.equal(J(id).build?.ticket.number, 0, 'no ticket'); assert.equal(J(id).codeJob?.mode, 'fix');
  assert.deepEqual(r.prov.of('plan').length, 1, 'the Lead planned once, on Gemini'); assert.equal(r.prov.of('plan')[0].provider, 'gemini');
  const go = commands.go(id); assert.equal(go.ok, false); assert.equal(go.needsBuildConsent, true, go.reason);
  const inputs = { connections: [{ id: 'openai', connected: true }, { id: 'anthropic', connected: true }], catalogs: { gpt: [{ id: 'gpt-6-sol' }], claude: [{ id: 'claude-sonnet-5' }] } };
  const facts = await loadSheetFacts(id, inputs); assert.equal(facts.ok, true, facts.reason);
  assert.equal(facts.sheet!.environmentId, 'ci-mac', 'the CI lane is the default');
  const ok = await commands.approveBuild(id, agreeSheet(openSheet(facts.sheet!), J(id))); assert.equal(ok.ok, true, ok.reason);
  assert.equal(r.authorizeBodies.length, 1); assert.equal(J(id).build!.grant!.branch, `locai/job-${f.ws.jobId}`);
  assert.deepEqual(r.natives, ['publishing-grant'], 'one macOS dialog so far');
  return id;
}
const settled = (r: Rig, id: string, what: string, extra: () => boolean = () => true) => until(() => !isJobBusy(id) && extra(), what, 40000).catch(e => { throw new Error(`${e.message}: ${JSON.stringify({ status: J(id).status, tasks: J(id).tasks.map(t => [t.title, t.status, t.checkResults?.map(c => c.detail)]), events: J(id).build!.events.map(e => e.text), log: J(id).log.slice(-6).map(l => l.text), wires: r.prov.wires.map(w => `${w.kind}:${w.provider}`), actions: r.actions })}`); });
const WRITER_TOOLS = ['workspace_read', 'workspace_search', 'workspace_edit', 'workspace_write'];
/** The writer's script for the fix: search, read, edit, then a final message. */
const fixing: WriterStep = (n) => n === 0 ? { calls: [{ name: 'workspace_search', args: { query: 'milion' } }] }
  : n === 1 ? { calls: [{ name: 'workspace_read', args: { path: BOX_FILE } }] }
  : n === 2 ? { calls: [{ name: 'workspace_edit', args: { path: BOX_FILE, old_text: 'milion', new_text: 'million' } }] }
  : { text: 'Fixed the typo "milion" to "million" in the comment at the top of src/utils/hubCost.ts.' };
const writerRequests = (r: Rig) => r.prov.of('writer');
const gitChanged = (r: Rig, branch: string) => r.f.git(r.f.remote, ['diff', '--name-only', r.repo.head, `refs/heads/${branch}`]).split('\n').filter(Boolean);
const changedInCopy = (r: Rig) => (copyDiff(r.f.ws) as { changes?: Array<{ path: string }> }).changes?.map(x => x.path).sort() ?? [];
const branchExists = (r: Rig, branch: string) => { try { r.f.git(r.f.remote, ['rev-parse', '--verify', '-q', `refs/heads/${branch}`]); return true; } catch { return false; } };

try {
  /* 1. The writer fixes the typo through the real engine; the change reaches the candidate, the push, the CI read, the checker and the draft. */
  await provesAsync({ claim: undefined as never, id: 'v6885.a3.writer_changes_one_file_through_the_real_engine_to_the_push_ci_checker_and_draft', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'hubCommands.start (box) → planJob (Gemini wire) → approveBuild → runTask → makeRunRoundtableSpeaker → /openai/v1/responses workspace_* calls → contained copy → ciVerifyCodeChange (checkpoint, ci-run) → Gemini checker (no tools) → draft' }, async () => {
    const r = rig({ writer: fixing });
    try {
      const id = await begin(r);
      await settled(r, id, 'the CI run was recorded', () => J(id).build!.receipts.some(x => x.ci));
      const branch = J(id).build!.grant!.branch;
      /* the writer's request: the tools it was sent and what it was told */
      const w = writerRequests(r);
      assert.equal(w.length, 4, `four writer requests: search, read, edit, final: ${w.length}`);
      const sent = toolNames(w[0].body); for (const n of WRITER_TOOLS) assert.ok(sent.includes(n), `${n} is among the writer's tools: ${sent}`);
      assert.ok(!sent.includes('search_sources'), 'no search_sources'); assert.ok(!sent.includes('workspace_run_check'), 'no workspace_run_check on the CI lane');
      assert.doesNotMatch(w[0].text, /no (project )?files are in scope/i, 'the writer is never told no files are in scope');
      assert.match(w[0].text, /workspace_search/, 'its text names the tool it should find files with');
      /* the tool results the provider received back: the copy's real answers */
      const out = (n: number) => w[n].body.input.filter((i: any) => i?.type === 'function_call_output').map((i: any) => String(i.output)).join('\n');
      assert.match(out(1), /hubCost/, 'the search found the file'); assert.match(out(2), /milion/, 'the read returned the file as it is'); assert.doesNotMatch(out(3), /Refused|not offered|unknown tool/i, `the edit was accepted: ${out(3)}`);
      /* the copy's diff afterwards shows exactly the one file */
      assert.deepEqual(changedInCopy(r), [BOX_FILE], 'the contained copy changed exactly src/utils/hubCost.ts');
      assert.equal(r.f.git(r.f.root, ['diff', '--name-only']), '', 'the original repository was never written');
      /* the writer's turn record */
      const task = J(id).tasks.find(t => t.title === r.taskTitle)!; const rec = task.writerTurns?.at(-1);
      assert.ok(rec, 'the task carries a writer turn record');
      assert.ok(rec!.tools.includes('workspace_edit'), `tools: ${rec!.tools}`); assert.equal(rec!.grant, branch, 'grant = the job branch');
      assert.ok(rec!.stagedCommit, 'a staged commit is recorded'); assert.equal(rec!.changedFiles, 1);
      /* the candidate and the push */
      const receipt = J(id).build!.receipts.at(-1)!;
      assert.ok(r.state.pushedSha, 'a candidate was pushed'); assert.equal(f_ref(r, branch), r.state.pushedSha, 'the stand-in GitHub has a commit on locai/job-…');
      assert.deepEqual(gitChanged(r, branch), [BOX_FILE], 'the pushed commit changes exactly the one file');
      assert.match(r.f.git(r.f.remote, ['show', `refs/heads/${branch}:${BOX_FILE}`]), new RegExp(FIXED_COMMENT.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')), 'the pushed file has the fixed comment');
      /* the CI read for that commit: green with the required checks */
      assert.ok(r.actions.indexOf('ci-run') > r.actions.indexOf('checkpoint'), 'the push comes first, then the run is read');
      assert.deepEqual([receipt.ci?.state, receipt.passed, receipt.sha, receipt.ci?.evidence], ['green', true, r.state.pushedSha, 'receipt'], JSON.stringify(receipt.ci));
      assert.deepEqual((r.authorizeBodies[0] as any).requiredChecks, ['ci-typecheck', 'ci-build', 'ci-preflight'], 'the grant carries the required checks');
      /* the checker: the other provider, the diff, no tools */
      const c = r.prov.of('checker'); assert.ok(c.length >= 1, 'the checker read the diff');
      assert.ok(c.every(x => x.provider === 'gemini') && w.every(x => x.provider === 'openai'), 'the checker is not on the writer\'s provider');
      assert.match(c[0].text, /million/, 'the checker was given the diff'); assert.match(c[0].text, /hubCost\.ts/);
      assert.equal(toolNames(c[0].body).length, 0, 'the checker was sent no tools'); assert.ok(!c[0].body.tools?.length, 'no tools field at all');
      assert.ok(c[0].seq > w.at(-1)!.seq, 'the checker was asked after the writer\'s turn');
      /* the draft */
      await until(() => !!J(id).build!.pr, 'the draft pull request was opened', 20000);
      const pr = J(id).build!.pr!; assert.deepEqual([pr.branch, pr.draft, pr.sha], [branch, true, r.state.pushedSha]);
      assert.equal(r.natives.length, 2, 'the second dialog is the draft');
    } finally { await r.cleanup(); }
  });

  /* 2. The writer only reads and says "No change needed.": nothing is pushed, the check says so, and no paid checker turn is sent. */
  await provesAsync({ claim: undefined as never, id: 'v6885.a3.a_writer_that_changes_nothing_is_not_pushed_not_checked_and_the_job_says_so', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'runTaskChecks (code-profile, CI lane): snapshotDiff empty → CI_NO_CHANGE; hubNextStep.verificationDecision' }, async () => {
    const SAID = 'No change needed.';
    const r = rig({ writer: n => n === 0 ? { calls: [{ name: 'workspace_search', args: { query: 'milion' } }] } : n === 1 ? { calls: [{ name: 'workspace_read', args: { path: BOX_FILE } }] } : { text: SAID } });
    try {
      const id = await begin(r);
      await settled(r, id, 'the no-change check was recorded', () => J(id).tasks.some(t => t.checkResults?.some(c => c.target === CI_NO_CHANGE)));
      const w = writerRequests(r); assert.equal(w.length, 3, 'search, read, final');
      assert.ok(!r.actions.includes('checkpoint'), `no checkpoint reached the publisher: ${r.actions}`); assert.ok(!r.actions.includes('ci-run'), 'no CI read');
      assert.equal(r.state.pushedSha, null); assert.equal(r.f.writes.filter(x => x.includes('/git/refs')).length, 0, 'nothing reached the stand-in GitHub');
      assert.deepEqual(changedInCopy(r), [], 'the copy is unchanged');
      const task = J(id).tasks.find(t => t.title === r.taskTitle)!;
      const check = task.checkResults!.find(c => c.target === CI_NO_CHANGE)!;
      assert.ok(check && check.passed === false, JSON.stringify(task.checkResults)); assert.match(check.detail!, /The writer made no change to the copy, so nothing was pushed/); assert.ok(check.detail!.includes(SAID), `it quotes the writer's last message: ${check.detail}`);
      assert.ok(J(id).log.some(l => /The writer made no change to the copy/.test(l.text) && l.text.includes(SAID)), 'the thread says the writer made no change');
      const rec = task.writerTurns?.at(-1); assert.equal(rec?.changedFiles, 0); assert.ok(rec!.tools.includes('workspace_edit'));
      const d = verificationDecision(J(id))!; assert.ok(d, 'the job has a verification decision');
      assert.match(d.sentence, /^The writer made no change/, d.sentence); assert.equal(d.recheck, undefined, 'no recheck is offered');
      assert.equal(r.prov.of('checker').length, 0, 'no paid checker turn was sent'); assert.ok(!r.prov.wires.some(x => x.seq > w.at(-1)!.seq && x.provider === 'gemini' && x.kind === 'checker'));
      assert.equal(J(id).build!.pr, undefined, 'no draft'); assert.deepEqual(r.natives, ['publishing-grant']);
    } finally { await r.cleanup(); }
  });

  /* 3. A tool the writer is not offered: the engine refuses it in the result the provider receives next, and the copy is unchanged. */
  await provesAsync({ claim: undefined as never, id: 'v6885.a3.a_tool_the_writer_is_not_offered_is_refused_in_the_result_the_provider_receives', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'hub.ts fileToolFor (contained code job: repo_* / write_file / edit_file refused) via the sender\'s onClientTool loop' }, async () => {
    const r = rig({ writer: n => n === 0 ? { calls: [{ name: 'repo_write', args: { path: BOX_FILE, content: 'x' } }, { name: 'write_file', args: { name: BOX_FILE, content: 'y' } }] } : { text: 'No change needed.' } });
    try {
      const id = await begin(r);
      await settled(r, id, 'the no-change check was recorded', () => J(id).tasks.some(t => t.checkResults?.some(c => c.target === CI_NO_CHANGE)));
      const w = writerRequests(r); const offered = toolNames(w[0].body);
      assert.ok(!offered.includes('repo_write') && !offered.includes('write_file'), `neither tool was offered: ${offered}`);
      assert.ok(w.length >= 2, 'the provider was sent the results');
      const results = w[1].body.input.filter((i: any) => i?.type === 'function_call_output').map((i: any) => String(i.output));
      assert.equal(results.length, 2, `a result for each call: ${JSON.stringify(results)}`);
      for (const t of results) assert.match(t, /Refused|not available|not offered|unavailable/i, `refused in the tool result: ${t}`);
      assert.deepEqual(changedInCopy(r), [], 'the copy is unchanged'); assert.equal(r.f.git(r.f.root, ['diff', '--name-only']), '');
      assert.ok(!r.actions.includes('checkpoint'), 'nothing was pushed');
    } finally { await r.cleanup(); }
  });

  /* 4. A revoked grant: the writer's change is made, the grant is revoked before the push, the push is refused and nothing reaches the branch. */
  await provesAsync({ claim: undefined as never, id: 'v6885.a3.a_revoked_grant_refuses_the_push_and_nothing_reaches_the_branch', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'publisher action revoke (through githubPublisherAction) → ciVerifyCodeChange checkpoint → NO_GRANT → check target ci:push' }, async () => {
    const r = rig({ writer: fixing, onWriterReply: async () => { await githubPublisherAction({ action: 'revoke', jobId: 'x' }); } });
    try {
      const id = await begin(r);
      await settled(r, id, 'the push was refused', () => J(id).tasks.some(t => t.checkResults?.some(c => c.target === 'ci:push')));
      const branch = J(id).build!.grant!.branch;
      assert.ok(r.actions.includes('revoke'), 'the grant was revoked through the same transport'); assert.ok(r.actions.indexOf('revoke') < r.actions.indexOf('checkpoint'), 'revoked before the push');
      assert.deepEqual(changedInCopy(r), [BOX_FILE], 'the writer did change the copy');
      const check = J(id).tasks.find(t => t.title === r.taskTitle)!.checkResults!.find(c => c.target === 'ci:push')!;
      assert.equal(check.passed, false); assert.match(check.detail!, /could not be pushed/); assert.match(check.detail!, /NO_GRANT/, check.detail);
      assert.equal(r.state.pushedSha, null, 'the publisher returned no commit'); assert.equal(r.f.writes.filter(x => x.includes('/git/refs')).length, 0, 'no ref was written on the stand-in GitHub');
      assert.equal(branchExists(r, branch), false, 'the job branch does not exist on the stand-in GitHub');
      assert.ok(!r.actions.includes('ci-run'), 'no CI read for a push that never happened');
      assert.equal(J(id).build!.pr, undefined, 'no draft');
    } finally { await r.cleanup(); }
  });

  /* 5. The checker blocks (FAIL, BLOCKED): the task is not accepted and the draft that is offered says so (it is not "ready"). The brief expected no draft at all; the product offers a labelled draft by design (hubCandidate.ts). */
  for (const status of ['FAIL', 'BLOCKED']) {
    await provesAsync({ claim: undefined as never, id: `v6885.a3.a_checker_that_says_${status.toLowerCase()}_leaves_the_task_unaccepted_and_the_draft_not_ready`, evidence: ['production-callsite', 'wire-request', 'production-behavior'],
      sourceRef: 'reviewCriteria → parseReviewerReply (verdicts first) → task check; draftPrOffer' }, async () => {
      const r = rig({ writer: fixing, checker: ids => VERDICT(ids, status) });
      try {
        const id = await begin(r);
        await settled(r, id, 'the checker answered and the job stopped', () => r.prov.of('checker').length > 0 && J(id).tasks.some(t => t.checkResults?.some(c => c.kind === 'acceptance')));
        assert.ok(r.state.pushedSha, 'the candidate was pushed and CI read before the checker'); assert.equal(J(id).build!.receipts.at(-1)?.ci?.state, 'green');
        const task = J(id).tasks.find(t => t.title === r.taskTitle)!; const acc = task.checkResults!.filter(c => c.kind === 'acceptance');
        assert.ok(acc.length >= 1 && acc.every(c => !c.passed), JSON.stringify(acc)); assert.match(acc[0].detail!, new RegExp(`AC-1 ${status}`));
        assert.notEqual(task.status, 'done', 'the task is not accepted');
        /* The product's design (hubCandidate.ts, G5): a checker's FAIL or BLOCKED does not hide the draft, it names the problem on it: "Offered as a draft, not ready". It is a draft, never marked ready, never merged. */
        await until(() => !!J(id).build!.pr, 'the draft pull request was opened', 20000);
                const review = J(id).build!.events.filter(e => e.kind === 'review').at(-1)!.text;
        assert.match(review, /^Offered as a draft, not ready: /, review); assert.match(review, status === 'FAIL' ? /the checker found a blocking problem \(AC-1\)/ : /the checker's read is missing for AC-1/);
        assert.doesNotMatch(review, /^Ready for your review/);
        assert.equal(J(id).build!.pr!.draft, true); assert.ok(!r.f.writes.some(x => x.includes('/merge') || x.includes('ready_for_review')), 'never merged, never marked ready');
      } finally { await r.cleanup(); }
    });
  }
} finally { for (const dir of fixtures) rmSync(dir, { recursive: true, force: true }); finishEvidenceSuite('v6885-gate-a-wire'); }

function f_ref(r: Rig, branch: string): string { return r.f.git(r.f.remote, ['rev-parse', `refs/heads/${branch}`]); }
void getJobs;
