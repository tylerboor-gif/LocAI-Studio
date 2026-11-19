// v6.8.7.5 Gate 7 corrective 2 — planning a job on a staged repository copy. $0; the provider is substituted, the Hub's
// planJob, its tool hook, the launcher's workspace tools and the code map are real.
//   1  planning tool calls are recorded: name, argument summary, the size of each result;
//   2  every file-tool result is capped in one place, a cut result says so and how to ask for a range, and a listing of a
//      large tree returns the folder level first;
//   3  the Lead plans from the code map (purpose lines, exports, tests), and a planning read with no range is a range;
//   5  the planning limit: checked before a call is sent; over it, planning stops, says why, and retries nothing;
//   6  the estimate for a repository job comes from what the planning turn carries;
//   7  the one box still starts planning on Start;  9  an older job with no map takes the same path on a retry.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { codeWorkspace, stage, status, approveProfile, tool, diff, planMapFor } from '../../scripts/heal/session.mjs';
import { setHealTransport } from '../../src/utils/healClient';
import { ensureJobsLoaded, newJob, setJobs, getJobs, isJobBusy, planRange, type HubEngineDeps, type HubJob } from '../../src/utils/hub';
import { hubCommands } from '../../src/utils/hubCommands';
import { capToolResult, listingText, shapeToolCall, tokensOf, TOOL_RESULT_CAP_CHARS, PLANNING_READ_LINES, READ_RANGE_MAX_LINES, LISTING_FLAT_MAX } from '../../src/utils/hubToolResult';
import { planningLimit, repoPlanRange, candidatePaths } from '../../src/utils/hubPlanBudget';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { connections, role, until } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]);

const dirs: string[] = [];
const BODY = 'BODY_MARKER_42';
function workspaceFor(jobId: string) {
  const dir = mkdtempSync(join(tmpdir(), 'locai-g7c2-')), source = join(dir, 'source'); dirs.push(dir);
  for (const d of ['src/utils', 'src/many', 'tests']) mkdirSync(join(source, d), { recursive: true });
  writeFileSync(join(source, 'package.json'), JSON.stringify({ name: 'w', version: '1.0.0', scripts: { test: 'node -e 0' } }));
  writeFileSync(join(source, 'src/utils/helper.js'), '// helper.js: formats a status line\nexport const fmt = s => String(s);\n');
  writeFileSync(join(source, 'src/utils/api.js'), `// api.js: the video polling path\nimport { fmt } from './helper.js';\nexport function pollVideo() { return fmt('${BODY}'); }\nexport const stopChecking = () => 1;\n${Array.from({ length: 2996 }, (_, i) => `// line ${i + 5} of the polling path`).join('\n')}\n`);
  writeFileSync(join(source, 'src/utils/wide.js'), `// wide.js: long lines\n${Array.from({ length: 180 }, (_, i) => `export const w${i} = '${'x'.repeat(600)}';`).join('\n')}\n`);
  writeFileSync(join(source, 'tests/api.test.js'), "import { pollVideo } from '../src/utils/api.js';\npollVideo();\n");
  for (let i = 0; i < 300; i++) writeFileSync(join(source, 'src/many', `f${String(i).padStart(3, '0')}.js`), `// f${i}\nexport const v = ${i};\n`);
  const ws = codeWorkspace(dir, jobId)!;
  assert.equal(stage(ws, { kind: 'root', path: source, rootId: 'fixture', label: 'fixture' }).ok, true);
  assert.equal(approveProfile(ws, { required: ['test'], advisory: [], networkPolicy: 'offline' }).ok, true);
  return ws;
}
const PLAN = { tasks: [{ title: 'Change the message', detail: 'Edit src/utils/api.js.', role: 'builder', dependsOn: [] }],
  acceptanceCriteria: [{ id: 'AC-1', statement: 'The message says LocAI stopped checking.', evidenceKind: 'content', verification: 'Read src/utils/api.js.', required: true, mechanism: 'reviewer' }] };
type Turn = Parameters<HubEngineDeps['runTurn']>[0];
const userOf = (a: Turn) => { const c = a.messages?.[0]?.content; return typeof c === 'string' ? c : ''; };

function codeJob(name: string, over: Partial<HubJob['settings']> = {}) {
  const j = newJob(name, '', 'When checking on a video fails, say LocAI stopped checking.\n\nWhere: `src/utils/api.js`, the video polling path.', { output: 'job', jobCeilingUsd: 5, reviewPolicy: 'off', compactAtEnd: false, maxRepairs: 0, ...over } as never);
  j.roles = [role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false, ceilingUsd: 2 }), role('builder', 'gemini', 'gemini-3.5-flash', { ceilingUsd: 2 })];
  const ws = workspaceFor(j.id), st = status(ws);
  j.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'fixture' }, staged: { at: st.source.stagedAt, baseFingerprint: st.source.baseFingerprint, files: st.source.files, label: st.source.label }, profile: st.profile, dependencies: st.dependencies } as never;
  setJobs(prev => [...prev, j]);
  return { j, ws };
}
const workspaces = new Map<string, ReturnType<typeof workspaceFor>>();
setHealTransport(async (path, init) => {
  const p = init?.body ? JSON.parse(String(init.body)) : {};
  const id = p.jobId ?? new URLSearchParams(path.split('?')[1] ?? '').get('jobId') ?? '';
  const ws = workspaces.get(id); if (!ws) return { ok: false, body: { ok: false, error: `no workspace for ${id}` } };
  if (path === 'tool') return { ok: true, body: await tool(ws, p.name, p.args, { canWrite: p.canWrite, taskId: p.taskId, signal: init?.signal }) };
  if (path === 'plan-map') return { ok: true, body: planMapFor(ws, { candidates: p.candidates }) };
  if (path.startsWith('diff?')) return { ok: true, body: diff(ws) };
  if (path.startsWith('status')) return { ok: true, body: status(ws) };
  return { ok: false, body: { ok: false, error: `not in this fixture: ${path}` } };
});

try {
  await provesAsync({ claim: undefined as never, id: 'v6875.gate7c2.tool_results_capped_in_one_place', evidence: 'production-behavior', sourceRef: 'hubToolResult: capToolResult, listingText, shapeToolCall' }, async () => {
    assert.equal(TOOL_RESULT_CAP_CHARS, 24_000, 'the cap');
    const big = Array.from({ length: 4000 }, (_, i) => `line ${i} ${'y'.repeat(40)}`).join('\n');
    const cut = capToolResult('workspace_read', big);
    assert.equal(cut.cut, true); assert.equal(cut.chars, big.length);
    assert.ok(cut.text.length <= TOOL_RESULT_CAP_CHARS + 300, `cut to the cap: ${cut.text.length}`);
    assert.match(cut.text, /\[Cut by LocAI: this result was [\d,]+ characters and the first [\d,]+ are shown\. Ask for a range: call workspace_read again with "from" and "to" line numbers \(at most 400 lines at a time\)\.\]$/);
    assert.ok(!cut.text.split('\n\n[Cut by LocAI')[0].endsWith('y'.repeat(41)), 'cut at a line end');
    assert.match(capToolResult('workspace_list', big).text, /Ask for one folder: call workspace_list again with "dir"\./);
    assert.deepEqual(capToolResult('workspace_read', 'short'), { text: 'short', cut: false, chars: 5 });
    /* A listing of a large tree returns the folder level first, not every file. */
    const files = [...Array.from({ length: 4000 }, (_, i) => ({ path: `src/${i % 8}/f${i}.ts`, bytes: 100 })), { path: 'package.json', bytes: 50 }];
    const listing = listingText(files);
    assert.match(listing, /^4,001 files under the copy\. Folders are shown first, not every file\. To open one, call workspace_list with "dir"\.\nsrc\/ \(4,000 files, \d+ KB\)\npackage\.json \(50 B\)$/);
    assert.ok(listingText(files.slice(0, LISTING_FLAT_MAX)).split('\n').length === LISTING_FLAT_MAX, 'a small listing is every file');
    assert.match(listingText(files.filter(f => f.path.startsWith('src/')), 'src'), /\nsrc\/0\/ \(500 files, /);
    /* A planning read with no range is a range; any range is held to the maximum; a worker's whole-file read is left to the cap. */
    assert.deepEqual(shapeToolCall('workspace_read', { path: 'a' }, true), { path: 'a', from: 1, to: PLANNING_READ_LINES });
    assert.deepEqual(shapeToolCall('workspace_read', { path: 'a' }, false), { path: 'a' });
    assert.deepEqual(shapeToolCall('workspace_read', { path: 'a', from: 10, to: 5000 }, false), { path: 'a', from: 10, to: 10 + READ_RANGE_MAX_LINES - 1 });
    assert.deepEqual(shapeToolCall('workspace_search', { query: 'q' }, true), { query: 'q' });
  });

  await provesAsync({ claim: undefined as never, id: 'v6875.gate7c2.lead_plans_from_the_map_and_calls_are_recorded', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'planJob → ensurePlanMap (launcher plan-map) → the planning prompt; the Hub tool hook → shapeToolCall / capToolResult → job.planToolLog' }, async () => {
    const { j, ws } = codeJob('Planning from the map'); workspaces.set(j.id, ws);
    const J = () => getJobs().find(x => x.id === j.id)!;
    const out: Record<string, string> = {}; const planCalls: Turn[] = [];
    const deps = { onSpend: () => {}, getConnections: () => connections, runTurn: async (a: Turn) => {
      let reply = '{"outcome":"achieved","summary":"ok","defects":[],"checks":[]}';
      if (/Produce a plan as JSON ONLY/.test(userOf(a))) {
        planCalls.push(a);
        out.list = await a.onFileTool!('workspace_list', {});
        out.dir = await a.onFileTool!('workspace_list', { dir: 'src/many' });
        out.read = await a.onFileTool!('workspace_read', { path: 'src/utils/api.js' });
        out.range = await a.onFileTool!('workspace_read', { path: 'src/utils/api.js', from: 10, to: 5000 });
        out.wide = await a.onFileTool!('workspace_read', { path: 'src/utils/wide.js' });
        reply = JSON.stringify(PLAN);
      }
      a.onCost?.(0.001); a.onChunk?.(reply); a.onFinishReason?.('stop');
    } } as unknown as HubEngineDeps;
    const commands = hubCommands(deps);
    /* 9 — a job made before the map existed (no planMap on it): planning reads the map first. */
    assert.equal(J().planMap, undefined);
    const plain = planRange({ ...J(), codeJob: undefined });
    assert.equal(commands.plan(j.id).ok, true);
    await until(() => J().status === 'planned' || !!J().planFailure, 'planning ended', 20000);
    assert.equal(J().status, 'planned', JSON.stringify(J().planFailure?.problems));

    /* 3 — the Lead was given the map entries: purpose line, exports, the tests that reach each file. Not file contents. */
    const prompt = userOf(planCalls[0]);
    assert.match(prompt, /CODE MAP of the staged copy \(\d+ code files\)\. Plan from this map\./);
    assert.match(prompt, /- src\/utils\/api\.js \[named in the brief\]: api\.js: the video polling path Exports: pollVideo, stopChecking\. Tests that import it: tests\/api\.test\.js\. Reached by 1 test\./);
    assert.match(prompt, /- src\/utils\/helper\.js: helper\.js: formats a status line Exports: fmt\./);
    assert.match(prompt, /- tests\/api\.test\.js \[test\]/);
    assert.ok(!prompt.includes(BODY), 'no file contents are in the planning prompt');
    assert.ok(J().planMap!.text.length < 6000, `the map block is small: ${J().planMap!.text.length}`);
    assert.deepEqual(J().planMap!.touches, ['src/utils/api.js']);
    assert.deepEqual(candidatePaths('Where: `src/utils/api.ts`, see (tests/a.test.ts). Also index.js here.'), ['src/utils/api.ts', 'tests/a.test.ts', 'index.js'], 'file-like strings; the launcher keeps only real files');

    /* 2 — what the tools returned to the planning turn. */
    assert.match(out.list, /^\d+ files under the copy\. Folders are shown first, not every file\./);
    assert.match(out.list, /\nsrc\/ \(30[34] files, /); assert.ok(out.list.split('\n').length < 12, 'the root listing is the folder level');
    assert.match(out.dir, /^300 files under src\/many\./); assert.ok(out.dir.length <= TOOL_RESULT_CAP_CHARS + 300);
    assert.match(out.read, /lines 1-200 of \d+/, 'a planning read with no range returns the first 200 lines');
    assert.ok(out.read.length < 12_000);
    assert.match(out.range, /lines 10-409 of /, 'a range is held to 400 lines');
    assert.match(out.wide, /\[Cut by LocAI: this result was [\d,]+ characters/, 'a result over the cap is cut and says so');
    for (const k of Object.keys(out)) assert.ok(out[k].length <= TOOL_RESULT_CAP_CHARS + 300, `${k} is within the cap: ${out[k].length}`);

    /* 1 — the planning tool calls are recorded: name, argument summary, the size of each result. */
    const log = J().planToolLog!;
    assert.deepEqual(log.map(r => r.name), ['workspace_list', 'workspace_list', 'workspace_read', 'workspace_read', 'workspace_read']);
    assert.deepEqual(log.map(r => r.detail), ['', 'dir: src/many', 'path: src/utils/api.js', 'path: src/utils/api.js · from: 10 · to: 5000', 'path: src/utils/wide.js']);
    assert.deepEqual(log.map(r => r.cut), [false, false, false, false, true]);
    assert.ok(log.every(r => r.chars > 0 && r.tokens === tokensOf(Math.min(r.chars, out[['list', 'dir', 'read', 'range', 'wide'][log.indexOf(r)]].length)) && r.stage === 'planning' && r.roleId === 'lead'), JSON.stringify(log));
    assert.ok(Math.max(...log.map(r => r.tokens)) <= tokensOf(TOOL_RESULT_CAP_CHARS + 300), 'no single planning tool result is larger than the cap');
    assert.ok(log[4].chars > 100_000, 'the size recorded is the size the tool returned, before the cut');

    /* 6 — the estimate is the repository figure, from what the turn carries; 5 — the limit rode every planning call. */
    const shown = planRange(J());
    const carried = repoPlanRange({ provider: 'gemini' as never, model: 'gemini-3.5-flash', goalChars: J().goal.length, rosterChars: 0, mapChars: J().planMap!.text.length });
    assert.ok(shown.low >= carried.low && shown.high > carried.high, 'the map, the issue and the fixed part are counted, plus the verifier');
    assert.ok(shown.high > plain.high && shown.low > plain.low, `above the plain-job figure it replaces: ${JSON.stringify(shown)} vs ${JSON.stringify(plain)}`);
    const budget = J().planBudget!;
    assert.ok(Math.abs(budget.limitUsd - Math.min(2 * budget.estimateHighUsd, 0.25 * 5)) < 1e-9);
    const refs = (planCalls[0] as unknown as { trace: { budget: Array<{ id: string; ceilingUsd: number; mode?: string }> } }).trace.budget;
    const ref = refs.find(r => r.id.startsWith(`hub:${j.id}:planning:`));
    assert.ok(ref && ref.mode === 'hard' && Math.abs(ref.ceilingUsd - budget.limitUsd) < 1e-9, 'every planning call is admitted against the planning limit before it is sent');
    assert.equal(planningLimit(0.19, 2), 0.38); assert.equal(planningLimit(0.4, 2), 0.5); assert.equal(planningLimit(0.4, 0), 0.8);
  });

  await provesAsync({ claim: undefined as never, id: 'v6875.gate7c2.planning_limit_stops_before_sending', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'planJob: the first call against the limit; a refused continuation (the planning budget) → PlanningLimitError; nothing retried' }, async () => {
    let calls = 0;
    const mk = (run: (a: Turn) => Promise<void>) => ({ onSpend: () => {}, getConnections: () => connections, runTurn: async (a: Turn) => { if (/Produce a plan as JSON ONLY/.test(userOf(a))) { calls++; await run(a); } a.onChunk?.(JSON.stringify(PLAN)); a.onFinishReason?.('stop'); } }) as unknown as HubEngineDeps;
    /* The first call is over the limit: nothing is sent. */
    const a = codeJob('Tiny ceiling', { jobCeilingUsd: 0.01 }); workspaces.set(a.j.id, a.ws);
    assert.equal(hubCommands(mk(async () => {})).plan(a.j.id).ok, true);
    const A = () => getJobs().find(x => x.id === a.j.id)!;
    await until(() => !!A().planFailure && !isJobBusy(a.j.id), 'planning refused', 20000);
    assert.equal(calls, 0, 'no planning call was sent');
    assert.match(A().planFailure!.problems[0], /^Planning limit: Planning was not sent\. Its first call is estimated at \$[\d.]+, over the planning limit of \$0\.003 \(twice the \$[\d.]+ estimate shown on the button, and never above 25% of this job's \$0\.010 ceiling\)\./);
    assert.equal(A().status, 'draft'); assert.equal(A().tasks.length, 0);
    /* A later call the limit refuses: planning stops, says what it would cost and why, and nothing is retried. */
    const b = codeJob('Refused continuation'); workspaces.set(b.j.id, b.ws);
    const B = () => getJobs().find(x => x.id === b.j.id)!;
    assert.equal(hubCommands(mk(async t => {
      const ref = (t as unknown as { trace: { budget: Array<{ id: string; ceilingUsd: number }> } }).trace.budget.find(r => r.id.includes(':planning:'))!;
      throw Object.assign(new Error('This request is estimated at $1.3698, but only $0.0100 remains under the turn ceiling.'), { budgetId: ref.id, estimatedUsd: 1.3698, remainingUsd: 0.01, ceilingUsd: ref.ceilingUsd });
    })).plan(b.j.id).ok, true);
    await until(() => !!B().planFailure && !isJobBusy(b.j.id), 'planning stopped', 20000);
    assert.match(B().planFailure!.problems[0], /^Planning limit: Planning stopped before sending its next call\. That call is estimated at \$1\.37; with the \$[\d.]+ already spent on this attempt it would pass the planning limit of \$[\d.]+ \(twice the \$[\d.]+ estimate shown on the button, and never above 25% of this job's \$5\.00 ceiling\)\. .*Nothing was retried\.$/);
    assert.equal(calls, 1, 'one call, no silent retry');
  });

  await provesAsync({ claim: undefined as never, id: 'v6875.gate7c2.one_box_still_plans_on_start', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hubCommands.start({ ask }) → planJob at once (a ticket start waits for Plan: tests/hub-execution/v6875-gate7.ts)' }, async () => {
    let planned = 0;
    const deps = { onSpend: () => {}, getConnections: () => connections, runTurn: async (a: Turn) => { if (/Produce a plan as JSON ONLY/.test(userOf(a))) planned++; a.onChunk?.(JSON.stringify({ tasks: [{ title: 'Write it', detail: 'Write the page.', role: 'builder', dependsOn: [] }], acceptanceCriteria: PLAN.acceptanceCriteria })); a.onFinishReason?.('stop'); } } as unknown as HubEngineDeps;
    const r = hubCommands(deps).start({ ask: 'Make a one-page site.', roles: [role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false }), role('builder', 'gemini', 'gemini-3.5-flash')], settings: { jobCeilingUsd: 2, reviewPolicy: 'off' } as never });
    assert.equal(r.ok, true); assert.equal(r.planning, true);
    await until(() => planned === 1, 'the one box plans on Start', 20000);
    await until(() => !isJobBusy(r.jobId!), 'planning settled', 20000);
  });
} finally { setHealTransport(null); for (const d of dirs) rmSync(d, { recursive: true, force: true }); finishEvidenceSuite('v6875-gate7 corrective 2 planning'); }
