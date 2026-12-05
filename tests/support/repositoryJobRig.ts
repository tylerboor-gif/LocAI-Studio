// A support module (not a test): starts a repository job on the publisher fixture and waits until it is planned, in either of the two
// ways Ty starts one, with the engine the caller gives it. Extracted from v6884-gate-f-path.ts (F1) in v6.8.8.5 Gate A (A2) so the
// prompt-contract test (and A3, with a real engine and a provider stubbed at globalThis.fetch) rig the same job.
//   'box'       the Hub's one box with "LocAI's code" on: commands.start({ ask, acceptance, repository: { rootId }, settings, roles }), the
//               start HubWorkspace.startFromBrief makes for target 'locai' (the fixture's root stands in for LocAI's own).
//   'integrate' Hub > Squad > New models > "Integrate with the Hub": integrationJob(MODEL), started with its files and `integrates`.
// Everything is a command (hubCommands) on the real publisher with its native-dialog seam and the real launcher session code for the
// file tools, a local bare repository standing in for GitHub and a stubbed CI run. $0: nothing leaves the machine.
import { sandboxLogOf, RUN_46470632142, type ProbeResult } from './sandboxCi';
import { buildReceipt } from '../../scripts/probe/receipt.mjs';
/** A receipt row as the rig prints it: a probe result, with the scrubbed detail the probe kit keeps for a detail probe. */
export type RigResult = ProbeResult & { detail?: Record<string, string | number | boolean> };
/** v6.8.8.5 session 2 (Gate B, B2): the ci-model-integration row as the real probe now returns it: `model1`..`modelN` (id) and `modelNResult`, then the failing files; metrics count the files. */
export function integrationRow(models: ReadonlyArray<{ model: string; result: 'passed' | 'failed' | 'missing' }>, failing?: { file: string; assertion: string; lastLine?: string }): RigResult {
  const detail: Record<string, string | number | boolean> = {};
  models.forEach((m, i) => { detail[`model${i + 1}`] = m.model; });
  models.forEach((m, i) => { detail[`model${i + 1}Result`] = m.result; });
  if (failing) { detail.file1 = failing.file; detail.file1Assertion = failing.assertion; detail.file1LastLine = failing.lastLine ?? failing.assertion; }
  const bad = models.filter(m => m.result !== 'passed').length;
  return { id: 'ci-model-integration', status: bad ? 'fail' : 'pass', code: bad ? (models.some(m => m.result === 'missing') ? 'INTEGRATION_TEST_MISSING' : 'INTEGRATION_TESTS_FAILED') : 'OK', durationMs: 5000,
    metrics: { files: 1 + models.length, passed: 1 + models.length - bad, failed: bad, missing: models.filter(m => m.result === 'missing').length }, detail };
}
/** v6.8.8.5 Gate A (A7), B2: every change requires ci-preflight, and a model integration its ci-model-integration row, which now names each model's own result (requiredChecksFor). A green receipt has them. */
export const greenWithIntegration = (models: readonly string[]): RigResult[] => [...RUN_46470632142, { id: 'ci-preflight', status: 'pass', code: 'OK', durationMs: 4000, metrics: { tests: 2000 } }, integrationRow(models.map(model => ({ model, result: 'passed' as const })))];
/** A sandbox-ci job log for `sha` whose receipt keeps the ci-model-integration row's detail (sandboxLog drops every detail, as the probe kit does for a probe without detailOnPass). */
export function rigLog(sha: string, results: RigResult[]): string {
  return sandboxLogOf(JSON.stringify(buildReceipt({ identity: { commit: sha, expectedCommit: sha, tree: 'd'.repeat(40), dirty: false, head: sha }, stage: 'sandbox-ci', probeListSha256: '5'.repeat(64),
    mac: { macos: '27.2', build: '26B123', chip: 'unknown', locaiVersion: '6.8.8.3', platform: 'darwin' }, results, startedAt: '2026-11-30T17:12:37.185Z', finishedAt: '2026-11-30T17:34:33.035Z', detailFor: id => (id === 'ci-model-integration' ? 'always' : false) })));
}
import './setup';
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { publisherFixture } from './publisherFixture';
import { status as healStatusOf, approveProfile, diff, tool, planMapFor, stage } from '../../scripts/heal/session.mjs';
import { setHealTransport } from '../../src/utils/healClient';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';
import { getJobs, isJobBusy, type HubEngineDeps } from '../../src/utils/hub';
import { hubCommands } from '../../src/utils/hubCommands';
import { integrationJob } from '../../src/utils/modelIntake';
import { makeBrief, briefLines } from '../../src/utils/hubBrief';
import { role, until } from './fixtures';

export type CiMode = 'green' | 'red' | 'running';
export type StartMode = 'box' | 'integrate';
/** What a provider stub at globalThis.fetch is given for every URL that is not the launcher's pack. */
export type ProviderFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
export const J = (id: string) => getJobs().find(j => j.id === id)!;
export const SETTINGS = { jobCeilingUsd: 5, reviewPolicy: 'off', compactAtEnd: false, maxRepairs: 0, allowUnknownSpend: true } as never;
/** The Lead and the checker are on Google; the writer is on OpenAI: the checker is on a different provider from the writer. */
export const crew = () => [role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false, ceilingUsd: 3 }), role('builder', 'gpt', 'gpt-6-sol', { ceilingUsd: 3 })];

/** "Integrate with the Hub": the model, the file its writer adds and the task the scripted Lead plans. */
export const MODEL = { provider: 'gemini', model: 'gemini-4-unwired-fixture' };
/** The rig's default green receipt: the Integrate job's own model passed its request-shape test. */
export const GREEN_WITH_INTEGRATION: RigResult[] = greenWithIntegration([MODEL.model]);
export const WIRING = 'src/integrations/gemini-4-unwired-fixture.ts';
export const TASK = 'Wire in gemini-4-unwired-fixture';
/** The box: the owner's words, the one acceptance line, the file with the typo and the task the scripted Lead plans. */
export const BOX_FILE = 'src/utils/hubCost.ts';
export const BOX_ASK = `Fix a typo in a code comment in ${BOX_FILE}`;
export const BOX_ACCEPTANCE = [`The typo in the comment in ${BOX_FILE} is fixed and nothing else changes.`];
export const BOX_TASK = `Fix the typo in ${BOX_FILE}`;
export const TYPO_COMMENT = '// Cost of a turn: tokens times the price per milion tokens.';

/** A repository of `files` tiny files per folder in three folders, committed on `baseline` and on the stand-in GitHub: 4 each is small, 670 each is just over the 2,000 cap. */
export function growRepository(f: ReturnType<typeof publisherFixture>, files: number) {
  for (const dir of ['src/gen', 'docs/gen', 'data/gen']) { mkdirSync(join(f.root, dir), { recursive: true }); for (let i = 0; i < files; i++) writeFileSync(join(f.root, dir, `f${String(i).padStart(4, '0')}.txt`), `${dir} ${i}\n`); }
  mkdirSync(join(f.root, 'src/integrations'), { recursive: true }); writeFileSync(join(f.root, 'src/integrations/README.md'), 'Integrations live here.\n');
  mkdirSync(join(f.root, 'src/utils'), { recursive: true }); writeFileSync(join(f.root, BOX_FILE), `${TYPO_COMMENT}\nexport const costOf = (tokens: number, perMillion: number) => (tokens * perMillion) / 1_000_000;\n`);
  f.git(f.root, ['add', 'src', 'docs', 'data']); f.git(f.root, ['commit', '-q', '-m', 'the repository at its real size']);
  f.git(f.remote, ['fetch', '-q', f.root, '+refs/heads/baseline:refs/heads/baseline']);
  const tracked = f.git(f.root, ['ls-files']).split('\n').filter(Boolean);
  return { head: f.git(f.root, ['rev-parse', 'HEAD']), tracked };
}

/** What the engine factory is given: the brief the job starts from and the plan the Lead's scripted turn returns (one task that covers every acceptance line). */
export interface RigContext { mode: StartMode; brief: ReturnType<typeof integrationJob> | { ask: string; acceptance: string[]; target: 'locai' }; plan: unknown; taskTitle: string; file: string }

export interface RigOptions<E extends { deps: HubEngineDeps }> {
  ci?: CiMode; size?: 'small' | 'over-cap'; dropReplyTo?: string; mode?: StartMode;
  /** The engine's deps: a scriptedEngine, or a real makeRunRoundtableSpeaker engine with a provider stubbed through `providerFetch`. */
  engine: (ctx: RigContext) => E;
  /** Every URL at globalThis.fetch other than the launcher's pack goes here; with none, it throws as the Bench fixtures do. */
  providerFetch?: ProviderFetch;
  /** The results the green run's sandbox receipt carries (default: run 46470632142's nine, which has no ci-preflight; a job's grant requires ci-typecheck, ci-build and ci-preflight). */
  ciResults?: RigResult[];
}

/** Everything but the steps: the fixture, the transports, the engine and the commands. */
export function repositoryJobRig<E extends { deps: HubEngineDeps }>(o: RigOptions<E>) {
  const mode: StartMode = o.mode ?? 'integrate';
  const overCap = o.size === 'over-cap';
  const timing = { growMs: 0, stageMs: 0, planMs: 0 };
  const heal: Record<string, { n: number; ms: number; ok: number }> = {}, fetches: string[] = [];
  const natives: string[] = [], actions: string[] = [], authorizeBodies: Record<string, unknown>[] = [], ciReads: string[] = [];
  const oldFetch = globalThis.fetch;
  const f = publisherFixture({ production: true, native: (async (review: { kind?: string }) => { natives.push(String(review?.kind ?? 'grant')); }) as never });
  const grown = Date.now();
  const repo = growRepository(f, overCap ? 670 : 4); timing.growMs = Date.now() - grown;
  const state = { ci: (o.ci ?? 'green') as CiMode, pushedSha: null as string | null }; let dropped = false;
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
        if (state.ci === 'green' && state.pushedSha) f.actions.logs['1101'] = rigLog(state.pushedSha, o.ciResults ?? GREEN_WITH_INTEGRATION); else delete f.actions.logs['1101'];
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
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    fetches.push(String(input).split('?')[0].slice(0, 60));
    if (String(input).startsWith('/launcher/heal/pack')) return json({ ok: true, choice: null, pack });
    if (o.providerFetch) return o.providerFetch(input, init);
    throw new Error(`Network forbidden: ${String(input)}`);
  }) as typeof fetch;
  /* The brief the job starts from, and the plan the Lead's scripted turn returns: one task that covers every acceptance line. */
  const brief = mode === 'integrate' ? integrationJob(MODEL) : { ask: BOX_ASK, acceptance: BOX_ACCEPTANCE, target: 'locai' as const };
  const taskTitle = mode === 'integrate' ? TASK : BOX_TASK, file = mode === 'integrate' ? WIRING : BOX_FILE;
  const detail = mode === 'integrate' ? `Add ${WIRING} naming the model, as the integration brief says.` : `Correct the misspelt word in the comment at the top of ${BOX_FILE}; change nothing else.`;
  const plan = { tasks: [{ title: taskTitle, detail, role: 'builder', dependsOn: [] }],
    acceptanceCriteria: [{ id: 'AC-1', statement: mode === 'integrate' ? 'The model is wired in.' : `The comment in ${BOX_FILE} is spelled correctly.`, evidenceKind: 'content', verification: 'Read the diff.', required: true, mechanism: 'reviewer', covers: briefLines(makeBrief(brief.ask, brief.acceptance)).map((_, i) => i + 1) }] };
  const engine = o.engine({ mode, brief, plan, taskTitle, file });
  const commands = hubCommands(engine.deps);
  let jobId = '';
  const cleanup = async () => {
    if (jobId) { commands.stop(jobId); await until(() => !isJobBusy(jobId), 'the job stopped', 15000).catch(() => undefined); await new Promise(r => setTimeout(r, 100)); }
    setHealTransport(null); setGitHubTransportForTests(null); globalThis.fetch = oldFetch;
  };
  const rig = { f, repo, overCap, mode, timing, heal, fetches, state, natives, actions, authorizeBodies, ciReads, stageBodies, pack, brief, taskTitle, file, plan, engine, commands, cleanup, get jobId() { return jobId; }, set jobId(v: string) { jobId = v; } };
  return rig;
}
export type RepositoryJobRig<E extends { deps: HubEngineDeps } = { deps: HubEngineDeps }> = ReturnType<typeof repositoryJobRig<E>>;

/** Start the job the way `r.mode` says and wait until it is planned (or its planning failed, which is thrown with what the rig saw). Returns the job's id. */
export async function startRepositoryJob(r: RepositoryJobRig<any>): Promise<string> {
  const { commands, brief } = r;
  const startedAt = Date.now();
  const started = r.mode === 'integrate'
    ? commands.start({ ask: brief.ask, acceptance: brief.acceptance, repository: { rootId: 'fixture' }, integrates: (brief as ReturnType<typeof integrationJob>).integrates, files: (brief as ReturnType<typeof integrationJob>).files as never, settings: SETTINGS, roles: crew() })
    : commands.start({ ask: brief.ask, acceptance: brief.acceptance, repository: { rootId: 'fixture' }, settings: SETTINGS, roles: crew() });
  assert.equal(started.ok, true, started.reason); assert.equal(started.planning, true);
  const id = r.jobId = started.jobId!;
  const landed = await new Promise<boolean>(res => { const tick = () => { if (J(id).status === 'planned' || !!J(id).planFailure) return res(true); if (Date.now() - startedAt > 30000) return res(false); setTimeout(tick, 25); }; tick(); });
  r.timing.planMs = Date.now() - startedAt;
  if (!landed) {
    const j = J(id), ev = j.build?.events.at(-1)?.text ?? 'none';
    const healS = Object.entries(r.heal).map(([k, h]) => `${k}:${h.ok === h.n ? h.n : `${h.ok}/${h.n}`}/${h.ms}ms`).join(',') || 'none';
    const gh = r.actions.length, fp = [...new Set(r.fetches)].join('|');
    const evText = String(ev), refused = /could not be staged: ([\s\S]*)$/.exec(evText);
    const rest = `status=${j.status}; planFailure=${j.planFailure ? String(j.planFailure).slice(0, 40) : 'none'}; heal=${healS}; fetch=${r.fetches.length}`;
    const head = refused ? `plan not landed in 30 s: stage refused: ${refused[1]}; ${rest}; events=${evText.slice(0, 300)}` : `plan not landed in 30 s: ${rest}; events=${evText.slice(0, 300)}`;
    console.log(`TIMING repositoryJobRig plan-wait: ${head}; gh=${gh}; fetchPaths=${fp}`.slice(0, 900));
    throw new Error(head);
  }
  assert.equal(J(id).status, 'planned', JSON.stringify({ failure: J(id).planFailure, events: J(id).build?.events.map(e => e.text) }));
  assert.equal(r.stageBodies[0].repository, true, 'staged from the commit as a repository job');
  return id;
}
