// v6.8.8.4 Gate F (F1) — the whole no-ticket path, rehearsed at no model cost: "Integrate with the Hub" → the sheet's Approve on the
// CI Mac lane → the grant → a writer turn that makes a fixture
// model's integration → the push → a CI result read for that commit → the checker's read → the draft → the merge → E3's classifier.
// Everything is a command (hubCommands), on the real publisher with its native-dialog seam, the real launcher session code for the file
// tools, a local bare repository standing in for GitHub (the Git Data API, the pull request and its merge) and a stubbed CI run. Nothing
// opens the Hub screen. $0: no provider, no GitHub, nothing leaves the machine. The path runs on a small repository (12 tracked files: staging
// a 2,000-file repository costs seconds, and the path does not need it); one case holds the repository over the 2,000-entry cap and checks
// the cap's rules there (the CI lane pushes only the change and Approves; a provider lane is refused), and prints how long the staging took.
import { sandboxLog } from '../support/sandboxCi';
import '../support/setup';
import { strict as assert } from 'node:assert';
import { rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { publisherFixture, fixtures } from '../support/publisherFixture';
import { status as healStatusOf, approveProfile, diff, tool, planMapFor, stage } from '../../scripts/heal/session.mjs';
import { classifyRun } from '../../scripts/probe/probes/hub-build-run.mjs';
import { classifyPr } from '../../scripts/probe/probes/hub-build-pr.mjs';
import { setHealTransport } from '../../src/utils/healClient';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';
import { ensureJobsLoaded, getJobs, setJobs, isJobBusy } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { hubCommands } from '../../src/utils/hubCommands';
import { agreeSheet, chooseLane, draftPrOffer, loadSheetFacts, openSheet, sheetApproveBlock, sheetLines } from '../../src/utils/hubBuild';
import { grantTermsDiffer } from '../../src/utils/hubBuild';
import { CI_LANE } from '../../src/utils/hubCiLane';
import { buildRow } from '../../src/utils/hubProbeRows';
import { integrationJob } from '../../src/utils/modelIntake';
import { makeBrief, briefLines } from '../../src/utils/hubBrief';
import { role, scriptedEngine, until } from '../support/fixtures';
import { provesAsync as provesAsyncRaw, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
/** provesAsync that prints the case's time, pass or fail. */
const provesAsync: typeof provesAsyncRaw = (async (meta: { id: string }, fn: () => Promise<unknown>) => {
  const t0 = Date.now();
  try { return await (provesAsyncRaw as any)(meta, fn); }
  finally { console.log(`TIMING v6884-gate-f-path case ${meta.id.replace(/^v6884\.gate_f\./, '').slice(0, 40)}: ${Date.now() - t0} ms`); }
}) as never;
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
const oldFetch = globalThis.fetch;
const J = (id: string) => getJobs().find(j => j.id === id)!;
const SETTINGS = { jobCeilingUsd: 5, reviewPolicy: 'off', compactAtEnd: false, maxRepairs: 0, allowUnknownSpend: true } as never;
/* The Lead and the checker are on Google; the writer is on OpenAI: the checker is on a different provider from the writer. */
const crew = () => [role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false, ceilingUsd: 3 }), role('builder', 'gpt', 'gpt-6-sol', { ceilingUsd: 3 })];
const MODEL = { provider: 'gemini', model: 'gemini-4-unwired-fixture' };
const WIRING = 'src/integrations/gemini-4-unwired-fixture.ts';
const TASK = 'Wire in gemini-4-unwired-fixture';
type CiMode = 'green' | 'red' | 'running';

/** A repository of `files` tiny files per folder in three folders, committed on `baseline` and on the stand-in GitHub: 4 each is small, 670 each is just over the 2,000 cap. */
function growRepository(f: ReturnType<typeof publisherFixture>, files: number) {
  for (const dir of ['src/gen', 'docs/gen', 'data/gen']) { mkdirSync(join(f.root, dir), { recursive: true }); for (let i = 0; i < files; i++) writeFileSync(join(f.root, dir, `f${String(i).padStart(4, '0')}.txt`), `${dir} ${i}\n`); }
  mkdirSync(join(f.root, 'src/integrations'), { recursive: true }); writeFileSync(join(f.root, 'src/integrations/README.md'), 'Integrations live here.\n');
  f.git(f.root, ['add', 'src', 'docs', 'data']); f.git(f.root, ['commit', '-q', '-m', 'the repository at its real size']);
  f.git(f.remote, ['fetch', '-q', f.root, '+refs/heads/baseline:refs/heads/baseline']);
  const tracked = f.git(f.root, ['ls-files']).split('\n').filter(Boolean);
  return { head: f.git(f.root, ['rev-parse', 'HEAD']), tracked };
}

/** Everything but the steps: the fixture, the transports, the scripted engine and the commands. */
function rig(o: { ci: CiMode; size?: 'small' | 'over-cap'; dropReplyTo?: string } = { ci: 'green' }) {
  const overCap = o.size === 'over-cap';
  const timing = { growMs: 0, stageMs: 0, planMs: 0 };
  const heal: Record<string, { n: number; ms: number; ok: number }> = {}, fetches: string[] = [];
  const natives: string[] = [], actions: string[] = [], authorizeBodies: Record<string, unknown>[] = [], ciReads: string[] = [];
  const f = publisherFixture({ production: true, native: (async (review: { kind?: string }) => { natives.push(String(review?.kind ?? 'grant')); }) as never });
  const grown = Date.now();
  const repo = growRepository(f, overCap ? 670 : 4); timing.growMs = Date.now() - grown;
  const state = { ci: o.ci as CiMode, pushedSha: null as string | null }; let dropped = false;
  const swap = (b: Record<string, unknown>) => ({ ...b, ...(b.jobId ? { jobId: f.ws.jobId } : {}) });
  setGitHubTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/session')) return json({ ok: true, value: { capability: 'fixture-capability', expiresAt: Date.now() + 60000 } });
    const b = swap(JSON.parse(String(init?.body))); actions.push(String(b.action));
    if (b.action === 'authorize') authorizeBodies.push(b);
    try {
      /* The CI run: the stand-in GitHub's Actions list holds one run for exactly the pushed commit, in the state under test; the publisher's own ci-run read (and, later, its draft check) reads it. */
      if (b.action === 'ci-run') {
        ciReads.push(state.ci);
        const done = state.ci !== 'running';
        f.actions.runs.length = 0; if (state.pushedSha) f.actions.runs.push({ id: 11, head_sha: state.pushedSha, status: done ? 'completed' : 'in_progress', conclusion: done ? (state.ci === 'green' ? 'success' : 'failure') : null, created_at: '2026-11-30T10:00:00Z' });
        /* v6.8.8.4 session 5 (G2): a finished green run's sandbox-ci job printed its receipt for the pushed commit (7 passed, 2 not run) to its log; a red one has no readable log. */
        f.actions.jobs['11'] = [{ id: 1101, name: 'sandbox-ci', conclusion: state.ci === 'red' ? 'failure' : 'success', steps: [{ name: 'Typecheck', conclusion: state.ci === 'red' ? 'failure' : 'success' }, { name: 'Unit tests', conclusion: state.ci === 'red' ? 'skipped' : 'success' }] }];
        if (state.ci === 'green' && state.pushedSha) f.actions.logs['1101'] = sandboxLog(state.pushedSha); else delete f.actions.logs['1101'];
      }
      const value = await f.publisher.handle(b) as { sha?: string };
      if (b.action === 'checkpoint') state.pushedSha = value.sha ?? null;
      /* G1 (a): the publisher did the work (the grant is on disk, the dialog ran once) and the reply never reached the page: a transport failure, no refusal reason. */
      if (o.dropReplyTo === b.action && !dropped) { dropped = true; return json({ ok: false, error: 'service unavailable', code: 'offline' }, 503); }
      return json({ ok: true, value });
    } catch (e: any) { return json({ ok: false, error: String(e?.message ?? e), code: e?.code ?? 'refused', ...(e?.reason ? { reason: e.reason } : {}) }, 400); }
  }) as typeof fetch);
  const stageBodies: Record<string, unknown>[] = [];
  const healInner = async (path: string, init?: RequestInit) => {
    if (path === 'stage') { const body = JSON.parse(String(init?.body)); stageBodies.push(body); const t0 = Date.now(); const r = stage(f.ws, { kind: 'root', path: f.root, rootId: 'fixture', label: 'fixture' }, { replace: true, repository: body.repository === true }) as { ok: boolean }; timing.stageMs += Date.now() - t0; if (!r.ok) return { ok: true, body: r }; const st = healStatusOf(f.ws); return { ok: true, body: { ok: true, files: st.source.files, baseFingerprint: st.source.baseFingerprint } }; }
    if (path.startsWith('status')) return { ok: true, body: healStatusOf(f.ws) };
    if (path === 'profile') { const p = JSON.parse(String(init?.body)); return { ok: true, body: approveProfile(f.ws, { required: p.required, advisory: p.advisory, networkPolicy: 'offline' }) }; }
    if (path.startsWith('diff?')) return { ok: true, body: diff(f.ws) };
    if (path === 'plan-map') return { ok: true, body: planMapFor(f.ws, { candidates: JSON.parse(String(init?.body)).candidates, text: JSON.parse(String(init?.body)).text }) };
    if (path === 'tool') { const p = JSON.parse(String(init?.body)); return { ok: true, body: await tool(f.ws, p.name, p.args, { canWrite: p.canWrite, taskId: p.taskId, signal: init?.signal }) }; }
    return { ok: false, body: { ok: false, error: `not in this fixture: ${path}` } };
  };
  /* Every heal transport call is recorded: its path's first word, how long it took and whether it returned ok. */
  setHealTransport(async (path, init) => {
    const word = String(path).split(/[?/\s]/)[0] || '(empty)'; const t0 = Date.now(); let ok = false;
    try { const res = await healInner(path, init); ok = !!res.ok; return res; }
    finally { const h = heal[word] ?? (heal[word] = { n: 0, ms: 0, ok: 0 }); h.n++; h.ms += Date.now() - t0; if (ok) h.ok++; }
  });
  /* The pack as the launcher reads it: every tracked file, so it is over the 2,000-entry cap as Ty's 2,086 was when the rig is 'over-cap', and under it when 'small'. */
  const entries = repo.tracked.map((path, i) => ({ path, bytes: 12, hash: `h${i}`, purpose: null }));
  const folders = ['', 'docs', 'src', 'data'].map(p => { const own = entries.filter(e => (p ? e.path.startsWith(p + '/') : !e.path.includes('/'))).length; return { path: p, entries: own, bytes: own * 12, total: own, ticked: true, partial: false }; });
  const pack = { schema: 1, kind: 'whole', touches: [], tests: [], entries, files: entries.length, count: entries.length + 4, bytes: entries.length * 12, cap: { maxEntries: 2000, maxTotalBytes: 50_000_000, maxFileBytes: 5_000_000 }, overCap, whole: { entries: entries.length, bytes: entries.length * 12 }, folders, excluded: [] };
  globalThis.fetch = (async (input: RequestInfo | URL) => { fetches.push(String(input).split('?')[0].slice(0, 60)); return String(input).startsWith('/launcher/heal/pack') ? json({ ok: true, choice: null, pack }) : (() => { throw new Error(`Network forbidden: ${String(input)}`); })(); }) as typeof fetch;
  /* The brief of "Integrate with the Hub", and the plan the Lead's scripted turn returns: one task that makes the integration, covering every acceptance line. */
  const brief = integrationJob(MODEL);
  const plan = { tasks: [{ title: TASK, detail: `Add ${WIRING} naming the model, as the integration brief says.`, role: 'builder', dependsOn: [] }],
    acceptanceCriteria: [{ id: 'AC-1', statement: 'The model is wired in.', evidenceKind: 'content', verification: 'Read the diff.', required: true, mechanism: 'reviewer', covers: briefLines(makeBrief(brief.ask, brief.acceptance)).map((_, i) => i + 1) }] };
  const engine = scriptedEngine({ plan, tasks: { [TASK]: async t => {
    await t('workspace_read', { path: 'src/integrations/README.md' });
    const r = await t('workspace_write', { path: WIRING, content: `// ${MODEL.model}: the fixture's stand-in for the real wiring.\nexport const FIXTURE_MODEL_ID = '${MODEL.model}';\n` });
    return `Wired in the model. ${String(r).slice(0, 40)}`; } } });
  const commands = hubCommands(engine.deps);
  let jobId = '';
  const cleanup = async () => {
    if (jobId) { commands.stop(jobId); await until(() => !isJobBusy(jobId), 'the job stopped', 15000).catch(() => undefined); await new Promise(r => setTimeout(r, 100)); }
    setHealTransport(null); setGitHubTransportForTests(null); globalThis.fetch = oldFetch;
  };
  return { f, repo, overCap, timing, heal, fetches, state, natives, actions, authorizeBodies, ciReads, stageBodies, pack, brief, engine, commands, cleanup, get jobId() { return jobId; }, set jobId(v: string) { jobId = v; } };
}
type Rig = ReturnType<typeof rig>;

/** Steps 1-3: the brief, the start, the plan, the sheet at its real size, Approve on the CI lane, the grant. Returns the job's id. */
async function begin(r: Rig): Promise<string> {
  const { commands, f, brief, pack } = r;
  /* 1. "Integrate with the Hub": the model's brief (ask, acceptance lines from its gaps, the brief file, target, integrates) starts a repository job. */
  assert.equal(brief.target, 'locai'); assert.deepEqual(brief.integrates, MODEL); assert.ok(brief.acceptance.length > 0, 'acceptance lines from the model\'s gaps');
  assert.match(brief.ask, /gemini-4-unwired-fixture/); assert.equal(brief.files?.length, 1, 'the brief file'); assert.equal(brief.files![0].name, 'wire-in-gemini-4-unwired-fixture.md');
  const startedAt = Date.now();
  const started = commands.start({ ask: brief.ask, acceptance: brief.acceptance, repository: { rootId: 'fixture' }, integrates: brief.integrates, files: brief.files as never, settings: SETTINGS, roles: crew() });
  assert.equal(started.ok, true, started.reason); assert.equal(started.planning, true);
  const id = r.jobId = started.jobId!;
  assert.deepEqual(J(id).build?.integrates, MODEL, 'the job records the model it wires in'); assert.equal(J(id).build?.ticket.number, 0, 'no ticket');
  assert.equal(J(id).codeJob?.mode, 'fix');
  const landed = await new Promise<boolean>(res => { const tick = () => { if (J(id).status === 'planned' || !!J(id).planFailure) return res(true); if (Date.now() - startedAt > 30000) return res(false); setTimeout(tick, 25); }; tick(); });
  r.timing.planMs = Date.now() - startedAt;
  if (!landed) {
    const j = J(id), ev = j.build?.events.at(-1)?.text ?? 'none';
    const healS = Object.entries(r.heal).map(([k, h]) => `${k}:${h.ok === h.n ? h.n : `${h.ok}/${h.n}`}/${h.ms}ms`).join(',') || 'none';
    const gh = r.actions.length, fp = [...new Set(r.fetches)].join('|');
    const evText = String(ev), refused = /could not be staged: ([\s\S]*)$/.exec(evText);
    const rest = `status=${j.status}; planFailure=${j.planFailure ? String(j.planFailure).slice(0, 40) : 'none'}; heal=${healS}; fetch=${r.fetches.length}`;
    const head = refused ? `plan not landed in 30 s: stage refused: ${refused[1]}; ${rest}; events=${evText.slice(0, 300)}` : `plan not landed in 30 s: ${rest}; events=${evText.slice(0, 300)}`;
    console.log(`TIMING v6884-gate-f-path plan-wait: ${head}; gh=${gh}; fetchPaths=${fp}`.slice(0, 900));
    throw new Error(head);
  }
  assert.equal(J(id).status, 'planned', JSON.stringify({ failure: J(id).planFailure, events: J(id).build?.events.map(e => e.text) }));
  assert.equal(r.stageBodies[0].repository, true, 'staged from the commit as a repository job');

  /* 2. The repository, small or over the cap. */
  if (r.overCap) assert.ok(r.repo.tracked.length > 2000, `the fixture repository holds more than 2,000 tracked files: ${r.repo.tracked.length}`);
  const go = commands.go(id);
  assert.equal(go.ok, false); assert.equal(go.needsBuildConsent, true, go.reason);
  const inputs = { connections: [{ id: 'openai', connected: true }, { id: 'anthropic', connected: true }], catalogs: { gpt: [{ id: 'gpt-6-sol' }], claude: [{ id: 'claude-sonnet-5' }] } };
  const facts = await loadSheetFacts(id, inputs);
  assert.equal(facts.ok, true, facts.reason);
  if (r.overCap) { assert.equal(facts.pack!.overCap, true, 'the pack reads over the cap'); assert.ok(facts.pack!.count > 2000, `${facts.pack!.count} entries against a cap of ${facts.pack!.cap.maxEntries}`); }
  else assert.equal(facts.pack!.overCap, false, 'the small pack is under the cap');
  assert.equal(facts.sheet!.environmentId, 'ci-mac', 'the CI lane is the default');
  const lines = sheetLines(facts.sheet!, facts.pack);
  assert.match(lines.pack, /^Only the change is pushed: commits to locai\/job-/, 'the sheet on the CI lane shows the push line');
  assert.doesNotMatch(lines.pack, /entries|2,000|over the limit/, 'and not the cap');
  assert.equal(sheetApproveBlock(facts.sheet!, { agreed: true, baseOk: true, overCap: facts.pack!.overCap }), null, 'once agreed, nothing blocks Approve on the CI lane even over the cap');
  assert.match(sheetApproveBlock(facts.sheet!, { agreed: false, baseOk: true, overCap: facts.pack!.overCap })!, /Switch on/, 'before it is agreed, the only block is the agreement, never the cap');
  if (r.overCap) {
    /* A provider lane with the same pack is refused: the cap still holds there, and nothing is authorized. */
    const providerLane = facts.lanes.find(l => l.id === 'openai-shell' && l.enabled)!;
    assert.ok(providerLane, 'a provider lane is offered in the fixture');
    const providerSheet = chooseLane(openSheet(facts.sheet!), providerLane, ['check']);
    assert.equal(sheetApproveBlock(providerSheet.sheet, { agreed: true, baseOk: true, overCap: facts.pack!.overCap }), 'The pack is over the limit. Untick a folder first.', 'a provider lane with the same pack is blocked by the cap');
    const refused = await commands.approveBuild(id, agreeSheet(providerSheet, J(id)));
    assert.equal(refused.ok, false); assert.match(refused.reason ?? '', /over the limit/, 'approveBuild on the provider lane refuses over the cap');
    assert.equal(r.authorizeBodies.length, 0, 'the refusal granted nothing'); assert.deepEqual(r.natives, [], 'and raised no dialog');
  }
  void pack;

  /* Approve on the CI lane: it succeeds at that size (it was refused before Gate E). */
  const ok = await commands.approveBuild(id, agreeSheet(openSheet(facts.sheet!), J(id)));
  assert.equal(ok.ok, true, ok.reason);

  /* 3. The grant through the publisher's dialog seam: branch locai/job-<id>, GitHub source only. */
  assert.equal(r.authorizeBodies.length, 1);
  const a = r.authorizeBodies[0];
  assert.deepEqual([a.egress, a.issue, a.scripts, a.environmentId], ['github-source-only', null, undefined, undefined], 'nothing goes to a provider sandbox; no issue exists');
  assert.equal(J(id).build!.grant!.branch, `locai/job-${f.ws.jobId}`); assert.match(J(id).build!.grant!.branch, /^locai\/job-/);
  assert.equal(J(id).codeJob?.lane, 'ci-verified'); assert.deepEqual(r.natives, ['publishing-grant'], 'one macOS dialog so far');
  assert.equal(f.writes.filter(w => w.includes('/git/refs')).length, 0, 'nothing is pushed by the grant itself');
  return id;
}

/** Steps 4-6: the writer's turn, the push, the CI read for that commit, the checker's read. */
async function run(r: Rig, id: string) {
  const { f } = r;
  await until(() => !isJobBusy(id) && J(id).build!.receipts.some(x => x.ci), 'the CI run was recorded', 40000).catch(e => { throw new Error(`${e.message}: ${JSON.stringify({ status: J(id).status, tasks: J(id).tasks.map(t => [t.title, t.status, t.checkResults?.map(c => c.detail)]), events: J(id).build!.events.map(e => e.text) })}`); });
}

/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** Steps 4-8: the writer, the push, the CI read, the checker, the draft, the merge. Returns what step 9 judges. */
async function path(r: Rig, id: string) {
  const { f, state, commands } = r;

  /* 4. The writer's turn (the scripted engine) writes the fixture model's integration into the contained copy; the push is a wip checkpoint to the bare repository. */
  await run(r, id);
  const receipt = J(id).build!.receipts.at(-1)!;
  assert.ok(state.pushedSha, 'a candidate was pushed');
  assert.deepEqual([receipt.ci?.state, receipt.passed, receipt.wip, receipt.publication, receipt.sha], ['green', true, true, 'pushed', state.pushedSha]);
  const branch = J(id).build!.grant!.branch;
  assert.equal(f.git(f.remote, ['rev-parse', `refs/heads/${branch}`]), state.pushedSha, 'the job branch is at the pushed commit');
  assert.equal(f.git(f.remote, ['rev-parse', `refs/heads/${branch}^`]), r.repo.head, 'one commit on top of the commit the copy was made from');
  assert.match(f.git(f.remote, ['show', `refs/heads/${branch}:${WIRING}`]), /gemini-4-unwired-fixture/, 'the pushed commit holds the writer\'s integration');
  assert.ok(r.engine.calls.some(c => c.kind === 'task' && c.args.speaker === 'gpt'), 'the writer ran on GPT');
  /* 5. A CI result read for exactly that commit. */
  assert.ok(r.actions.indexOf('checkpoint') >= 0 && r.actions.indexOf('ci-run') > r.actions.indexOf('checkpoint'), 'the push comes first, then the run is read');
  assert.equal(receipt.ci?.state, 'green'); assert.equal(receipt.sha, state.pushedSha, 'the CI result is for the pushed commit');
  assert.deepEqual([receipt.ci?.evidence, receipt.ci?.checks?.length, receipt.checksPassed], ['receipt', 9, 7], 'the receipt names what ran, from the run\'s sandbox receipt (v6.8.8.4 session 5, G2)');
  assert.match(J(id).build!.events.filter(e => e.kind === 'receipt').at(-1)!.text, /^Sandbox CI green for [0-9a-f]{10}: 7 passed, 2 not run: evals-package-build \(NEEDS_FULL_XCODE\), ci-quick-lane \(ESCALATED\)\.$/, 'the CI line names the checks');
  /* 6. The checker's read: the scripted engine's review turn, on a different provider from the writer. */
  const reviews = r.engine.calls.filter(c => c.kind === 'criterion-review'), edits = r.engine.calls.filter(c => c.kind === 'task');
  assert.ok(reviews.length >= 1, 'the checker read the diff');
  assert.ok(reviews.every(c => c.args.speaker === 'gemini') && edits.every(c => c.args.speaker === 'gpt'), `the checker is not the writer's provider: ${reviews.map(c => c.args.speaker)} against ${edits.map(c => c.args.speaker)}`);
  assert.ok(String(reviews[0].args.messages?.[0]?.content ?? '').includes('gemini-4-unwired-fixture'), 'the checker was given the diff of the integration');

  /* 7. The draft, through the dialog seam. When the run settles green and pushed, the job's follower opens it (settleBuild asks the publisher, which raises the second dialog); asking again is refused: one draft. */
  await until(() => !!J(id).build!.pr, 'the draft pull request was opened', 20000);
  const again = await commands.openDraftPr(id);
  assert.deepEqual([again.ok, again.reason], [false, 'The draft pull request already exists.'], 'one draft per job');
  assert.equal(r.natives.length, 2, 'the second macOS dialog is the draft pull request'); assert.notEqual(r.natives[1], 'publishing-grant');
  const pr = J(id).build!.pr!;
  assert.ok(pr.number > 0, 'a pull request number'); assert.equal(pr.branch, branch, 'its head is the grant branch'); assert.equal(pr.branch, `locai/job-${f.ws.jobId}`);
  assert.equal(pr.target, J(id).build!.base!.branch, 'it targets the branch the copy was made from'); assert.equal(pr.draft, true);
  assert.equal(pr.sha, state.pushedSha, 'the draft records the commit CI checked');
  assert.ok(!f.writes.some(w => w.includes('/merge') || w.includes('/issues/') || w.includes('ready_for_review')), 'LocAI never merges, never touches an issue');

  /* 8. The merge: the GitHub stand-in marks that pull request merged. */
  await f.service.request('PATCH', `/pulls/${pr.number}`, { body: { merged: true, state: 'closed', draft: false } });
  const merged = await f.service.request('GET', `/pulls/${pr.number}`, { fresh: true }) as { merged: boolean; state: string; head: { ref: string; sha: string }; base: { ref: string } };
  assert.deepEqual([merged.merged, merged.state, merged.head.ref, merged.head.sha, merged.base.ref], [true, 'closed', branch, state.pushedSha, pr.target]);

  return { branch, pr, merged, state };
}

try {
  await provesAsync({ claim: undefined as never, id: 'v6884.gate_f.the_whole_no_ticket_path_from_integrate_with_the_hub_to_the_reconciled_pull_request', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'integrationJob → hubCommands.start → plan → sheet (CI lane, small repository) → approveBuild → authorize → writer turn → wip checkpoint → ci-run → checker → openDraftPr → merge stand-in → buildRow → classifyRun / classifyPr' }, async () => {
    const r = rig({ ci: 'green', size: 'small' });
    try {
      const id = await begin(r);
      const { f } = r;
      const { branch, pr, merged, state } = await path(r, id);
      /* 9. E3's classifier: the page's row, then the probe's two judgments. */
      const row = buildRow(J(id));
      assert.deepEqual([row.repositoryJob, row.ciLane, row.fromTicket, row.prExists, row.prDraft, row.prTargetsBase, row.integratesModel], [true, true, false, true, true, true, true]);
      const ran = classifyRun({ metrics: row });
      assert.deepEqual([ran.status, ran.code], ['pass', 'RESULT_REACHED'], JSON.stringify(ran));
      const lookup = { status: 200, pr: merged };
      const judged = classifyPr({ metrics: row }, lookup);
      /* The fixture stays unwired (its registries are not changed here), so the model still has its integration gaps: the classifier says exactly that.
         A real integration, with its gaps closed and the model proven in Interact after the restart, reaches MERGED_AS_RECORDED_MODEL_PROVEN. */
      assert.deepEqual([judged.status, judged.code], ['fail', 'MODEL_STILL_HAS_GAPS'], JSON.stringify(judged));
      assert.equal(judged.metrics.ghMerged, true); assert.equal(judged.metrics.ghHeadIsJobBranch, true); assert.equal(judged.metrics.ghHeadIsCheckedCommit, true); assert.equal(judged.metrics.ghTargetsBase, true);
      /* The same merge for a job that is not an integration reaches MERGED_AS_RECORDED. */
      const plain = classifyPr({ metrics: { ...row, integratesModel: false, modelGaps: 0, modelProven: false } }, lookup);
      assert.deepEqual([plain.status, plain.code], ['pass', 'MERGED_AS_RECORDED']);
    } finally { await r.cleanup(); }
  });

  /* (cap) The repository over the 2,000-entry cap: the CI lane pushes only the change and Approves; a provider lane is refused. Stops after the grant and prints the staging time. */
  await provesAsync({ claim: undefined as never, id: 'v6884.gate_f.the_sheet_approves_the_ci_lane_with_the_repository_over_the_cap_and_a_provider_lane_refuses', evidence: ['production-callsite', 'production-behavior'],
    sourceRef: 'sheetLines / sheetApproveBlock / hubCommands.approveBuild with a pack over maxEntries 2000' }, async () => {
    const r = rig({ ci: 'green', size: 'over-cap' });
    try {
      await begin(r);
      console.log(`TIMING v6884-gate-f-path: ${r.repo.tracked.length} tracked files; growRepository ${r.timing.growMs} ms; launcher stage ${r.timing.stageMs} ms; plan landed after ${r.timing.planMs} ms`);
    } finally { await r.cleanup(); }
  });

  /* (a) A red CI run for the pushed commit: the check fails, the failing steps are the evidence, the job stops for Ty (maxRepairs 0), and no draft is offered. */
  await provesAsync({ claim: undefined as never, id: 'v6884.gate_f.a_red_ci_run_for_the_pushed_commit_fails_the_check_stops_for_ty_and_offers_no_draft', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'hub.ts runTaskChecks → ciVerifyCodeChange (red) → recordCiRun; draftPrOffer (CI lane: needs a green receipt)' }, async () => {
    const r = rig({ ci: 'red', size: 'small' });
    try {
      const id = await begin(r);
      await run(r, id);
      const receipt = J(id).build!.receipts.at(-1)!;
      assert.deepEqual([receipt.ci?.state, receipt.passed, receipt.wip, receipt.publication, receipt.sha], ['red', false, true, 'pushed', r.state.pushedSha], 'the push happened; CI is red for exactly that commit');
      assert.deepEqual(receipt.ci?.failed, ['Typecheck'], 'the failing step is named');
      const task = J(id).tasks.find(t => t.title === TASK)!;
      assert.notEqual(task.status, 'done', 'the task is not accepted on a red run');
      const failure = (task.checkResults ?? []).find(c => /Sandbox CI failed for/.test(c.detail ?? ''));
      assert.ok(failure && failure.passed === false && !failure.inconclusive, `the failing steps are the check's detail (repair evidence): ${JSON.stringify(task.checkResults)}`);
      assert.match(failure!.detail!, /at: Typecheck\./);
      assert.equal(J(id).tasks.filter(t => t.repairOfTaskId).length, 0, 'maxRepairs 0: no repair task is made, the job stops for Ty'); assert.equal(isJobBusy(id), false);
      const offer = draftPrOffer(J(id));
      assert.deepEqual([offer.enabled, /^Sandbox CI failed for [0-9a-f]{10} at: Typecheck\.$/.test(offer.reason ?? '')], [false, true], offer.reason);
      assert.equal(J(id).build!.pr, undefined, 'no draft was opened'); assert.deepEqual(r.natives, ['publishing-grant'], 'no draft dialog');
      assert.ok(!r.actions.includes('preview-pr'), 'the publisher was never asked to prepare a draft');
      const opened = await r.commands.openDraftPr(id); assert.equal(opened.ok, false); assert.match(opened.reason ?? '', /Sandbox CI failed/);
      assert.ok(!r.f.writes.some(w => w.includes('/pulls')), 'nothing was opened on GitHub');
      const row = buildRow(J(id)); const ran = classifyRun({ metrics: row });
      /* The closing probe judges the stopped job before it looks at the red receipt: STOPPED_BEFORE_A_RESULT, with the one failed check counted (not REMOTE_CHECK_FAILED). */
      assert.deepEqual([ran.status, ran.code, ran.metrics.remoteChecksFailed, ran.metrics.remoteChecksPassed], ['fail', 'STOPPED_BEFORE_A_RESULT', 1, 0], 'the closing probe fails a job stopped on a red run');
    } finally { await r.cleanup(); }
  });

  /* (b) A wrong head: GitHub merges a pull request whose head is not the job's grant branch, or not the commit CI checked. */
  await provesAsync({ claim: undefined as never, id: 'v6884.gate_f.a_merged_pull_request_from_another_head_is_not_the_job_s_and_the_classifier_says_so', evidence: ['production-callsite', 'production-behavior'],
    sourceRef: 'classifyPr: ghHeadIsJobBranch (grantBranchKey) → PR_NOT_FROM_THE_JOB_BRANCH; ghHeadIsCheckedCommit → PR_HEAD_NOT_THE_CHECKED_COMMIT' }, async () => {
    const r = rig({ ci: 'green', size: 'small' });
    try {
      const id = await begin(r);
      const { pr, merged, branch } = await path(r, id);
      const row = buildRow(J(id));
      assert.equal(classifyPr({ metrics: { ...row, integratesModel: false } }, { status: 200, pr: merged }).code, 'MERGED_AS_RECORDED', 'the control: the right head passes');
      /* The stand-in merges the same pull request from a different head ref. */
      await r.f.service.request('PATCH', `/pulls/${pr.number}`, { body: { head: { ...merged.head, ref: 'locai/job-someone-else' } } });
      const wrong = await r.f.service.request('GET', `/pulls/${pr.number}`, { fresh: true }) as typeof merged;
      assert.deepEqual([wrong.merged, wrong.head.ref], [true, 'locai/job-someone-else']); assert.notEqual(wrong.head.ref, branch);
      const out = classifyPr({ metrics: row }, { status: 200, pr: wrong });
      assert.deepEqual([out.status, out.code], ['fail', 'PR_NOT_FROM_THE_JOB_BRANCH'], JSON.stringify(out)); assert.equal(out.metrics.ghHeadIsJobBranch, false);
      /* Right branch, a commit CI never checked. */
      const other = await r.f.service.request('PATCH', `/pulls/${pr.number}`, { body: { head: { ...merged.head, sha: 'd'.repeat(40) } } }) as typeof merged;
      void other;
      assert.equal(classifyPr({ metrics: row }, { status: 200, pr: { ...merged, head: { ...merged.head, sha: 'd'.repeat(40) } } }).code, 'PR_HEAD_NOT_THE_CHECKED_COMMIT', 'merged with a commit CI did not check');
    } finally { await r.cleanup(); }
  });

  /* (c) G1 (a): the reply after the grant is dropped. The publisher handled `authorize` (grant on disk, dialog ran once) but the page got a
         transport failure with no refusal reason. grantFor reads `status` and adopts the matching grant: no second authorize, no refusal. */
  await provesAsync({ claim: undefined as never, id: 'v6884.gate_f.a_reply_lost_after_the_grant_adopts_the_grant_and_the_job_runs_on_with_one_grant_and_one_push', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'hubBuild.grantFor catch → publisherRecord (status) → adoptGrant' }, async () => {
    const r = rig({ ci: 'green', size: 'small', dropReplyTo: 'authorize' });
    try {
      const id = await begin(r); /* approveBuild ok, one authorize, the branch recorded, natives ['publishing-grant'], nothing pushed yet */
      assert.ok(r.actions.includes('status'), 'the page read the publisher\'s status after the lost reply');
      assert.ok(J(id).build!.events.some(e => e.kind === 'grant' && /reply was lost/.test(e.text)), 'a grant event says the reply was lost');
      assert.equal(J(id).build!.events.filter(e => e.kind === 'grant-refused').length, 0, 'not reported as a refusal');
      assert.equal(r.authorizeBodies.length, 1, 'a second authorize was never sent');
      await path(r, id); /* one push, CI green, the checker, the draft */
      assert.equal(r.authorizeBodies.length, 1); assert.equal(r.natives.length, 2, 'one grant dialog and one draft dialog');
      assert.equal(r.f.writes.filter(w => w.includes('/git/refs')).length, 1, 'exactly one push');
      assert.equal(r.engine.calls.filter(c => c.kind === 'task').length, 1, 'the writer\'s turn ran once');
    } finally { await r.cleanup(); }
  });

  /* (d) G1 (b): the page closes after the push and before the first CI result. The copy the reloaded page sees is the jobs as they were stored
         while the page was open (a snapshot taken before the wait is ended), not the copy `commands.stop` writes: stop marks the job owner-stopped
         (status 'stopped', ownerStoppedAt, consentAt cleared, doing tasks back to todo, a disarmed full-send), which a closed page never does,
         so that copy would be a different thing to recover. The in-memory wait is ended with stop (what a close kills), and ownerStoppedAt is
         dropped from the copy as well, in case it was captured. */
  await provesAsync({ claim: undefined as never, id: 'v6884.gate_f.a_page_closed_after_the_push_recovers_the_ci_receipt_and_the_draft_with_one_grant_one_push_and_no_second_writer_call', evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'hubCommands.recover → hubBuild.recoverBuild (status, ci-run, recordCiRun); hubCommands.continueBuild → recheckSavedOutput → settleBuild' }, async () => {
    const r = rig({ ci: 'running', size: 'small' });
    try {
      const id = await begin(r);
      await until(() => r.ciReads.includes('running'), 'the first CI read says running', 30000);
      const sha = r.state.pushedSha!; assert.ok(sha, 'the candidate was pushed before the wait');
      assert.equal(J(id).build!.receipts.length, 0, 'nothing is recorded while the wait is in memory');
      const stored = JSON.parse(JSON.stringify(getJobs())) as Array<Record<string, unknown>>;
      r.commands.stop(id); await until(() => !isJobBusy(id), 'the in-memory wait ended', 15000);
      for (const j of stored) { delete j.ownerStoppedAt; }
      setJobs(stored as never);
      assert.equal(J(id).ownerStoppedAt, undefined); assert.equal(J(id).build!.receipts.length, 0);
      assert.deepEqual(draftPrOffer(J(id)), { enabled: false, reason: 'No sandbox CI run has finished for this job yet.' });
      r.state.ci = 'green';
      const refWrites = r.f.writes.filter(w => w.includes('/git/refs')).length;
      const rec = await r.commands.recover(id);
      assert.equal(rec.ok, true, rec.reason);
      const v = rec.recovery!;
      assert.deepEqual([v.grant, v.pushed, v.next, v.taskId], ['kept', sha, 'recheck', J(id).tasks.find(t => t.title === TASK)!.id], JSON.stringify(v));
      const ci = J(id).build!.receipts.filter(x => x.ci && x.sha === sha).at(-1);
      assert.deepEqual([ci?.ci?.state, ci?.ci?.evidence], ['green', 'receipt'], 'the CI run for the pushed commit is recorded');
      const cont = await r.commands.continueBuild(id); assert.equal(cont.ok, true, cont.reason);
      await until(() => !!J(id).build!.pr, 'the draft pull request was opened', 30000);
      assert.equal(r.natives.length, 2, 'one grant dialog and one draft dialog'); assert.equal(r.authorizeBodies.length, 1);
      assert.equal(r.f.writes.filter(w => w.includes('/git/refs')).length, refWrites, 'nothing was pushed again'); assert.equal(refWrites, 1, 'exactly one push');
      assert.equal(r.engine.calls.filter(c => c.kind === 'task').length, 1, 'the writer\'s turn ran once in total');
      assert.ok(r.engine.calls.some(c => c.kind === 'criterion-review'), 'the checker ran');
      assert.equal(J(id).build!.pr!.sha, sha, 'the draft records the pushed commit');
    } finally { await r.cleanup(); }
  });

  /* (e) grantTermsDiffer names each differing term of a synthetic record. */
  await provesAsync({ claim: undefined as never, id: 'v6884.gate_f.grant_terms_differ_names_each_term_that_is_not_what_was_approved', evidence: ['production-behavior'],
    sourceRef: 'hubBuild.grantTermsDiffer' }, async () => {
    const want = { ci: true, baseHead: 'a'.repeat(40), sheet: { allowedPaths: ['src/'], spendLimitUsd: 2, dependencyChanges: false, environmentId: 'ci-mac' }, contract: 'plan text', issue: null as number | null };
    const rec = { branch: 'locai/job-x', baseSHA: want.baseHead, lane: CI_LANE, issue: null, allowedPaths: ['src/'], spendLimitUSD: 2, dependencyChanges: false, expiresAt: Date.now() + 60000, contract: 'plan text' };
    assert.deepEqual(grantTermsDiffer(rec, want), []);
    const cases: Array<[string, Partial<typeof rec>]> = [['lane', { lane: 'remote-verified' }], ['base commit', { baseSHA: 'b'.repeat(40) }], ['paths', { allowedPaths: ['src/', 'docs/'] }], ['spend limit', { spendLimitUSD: 3 }], ['dependency changes', { dependencyChanges: true }], ['ticket', { issue: 7 }], ['plan', { contract: 'other plan' }], ['expired', { expiresAt: Date.now() - 1 }]];
    for (const [name, change] of cases) assert.deepEqual(grantTermsDiffer({ ...rec, ...change }, want), [name], name);
  });
} finally { for (const dir of fixtures) rmSync(dir, { recursive: true, force: true }); finishEvidenceSuite('v6884-gate-f-path'); }
