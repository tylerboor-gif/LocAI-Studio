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
import { ensureJobsLoaded, newJob, setJobs, getJobs, isJobBusy, planRange, repoPlanFigure, type HubEngineDeps, type HubJob } from '../../src/utils/hub';
import { ensurePlanMap } from '../../src/utils/hubPlanMap';
import { hubCommands } from '../../src/utils/hubCommands';
import { capToolResult, listingText, shapeToolCall, tokensOf, TOOL_RESULT_CAP_CHARS, PLANNING_READ_LINES, READ_RANGE_MAX_LINES, LISTING_FLAT_MAX } from '../../src/utils/hubToolResult';
import { planningLimit, planCallFigure, planOutputCap, candidatePaths } from '../../src/utils/hubPlanBudget';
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
  if (path === 'plan-map') return { ok: true, body: planMapFor(ws, { candidates: p.candidates, text: p.text }) };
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

  /* Corrective 3. Cause of Ty's failed run: planning was a tool loop, and its second call's RESERVATION (input plus the
     model's whole output allowance) was compared with a limit made from the button's EXPECTATION (300 output tokens for
     that call). Planning a repository job is now ONE call with NO tools; LocAI assembles the context itself. */
  await provesAsync({ claim: undefined as never, id: 'v6875.gate7c3.repo_planning_is_one_request_with_no_tool_schemas', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'planJob → ensurePlanMap (launcher plan-map with the issue text) → planRequestFor → runHubWorkerTurn({ noTools, maxOutputTokens }) → deps.runTurn' }, async () => {
    const { j, ws } = codeJob('One call, no tools'); workspaces.set(j.id, ws);
    const J = () => getJobs().find(x => x.id === j.id)!;
    const planCalls: Turn[] = [];
    const deps = { onSpend: () => {}, getConnections: () => connections, runTurn: async (a: Turn) => {
      let reply = '{"outcome":"achieved","summary":"ok","defects":[],"checks":[]}';
      if (/Produce a plan as JSON ONLY/.test(userOf(a))) { planCalls.push(a); reply = JSON.stringify({ ...PLAN, questions: ['Which exact words should the message use?'] }); }
      a.onCost?.(0.001); a.onChunk?.(reply); a.onFinishReason?.('stop');
    } } as unknown as HubEngineDeps;
    /* A job made before the map existed (no planMap on it): planning reads the map and the lines first. */
    assert.equal(J().planMap, undefined);
    assert.equal(hubCommands(deps).plan(j.id).ok, true);
    await until(() => J().status === 'planned' || !!J().planFailure, 'planning ended', 20000);
    assert.equal(J().status, 'planned', JSON.stringify(J().planFailure?.problems));

    /* Exactly one planning request, and it carries no tool schema: no file tools, no ask_owner, no hosted tools. */
    assert.equal(planCalls.length, 1, 'exactly one planning request');
    const call = planCalls[0] as unknown as { fileTools?: unknown[]; tools?: Record<string, unknown>; maxTokens?: number; system: string; trace: { budget: Array<{ id: string }> } };
    assert.equal(call.fileTools, undefined, 'no file-tool schemas');
    assert.deepEqual(call.tools, {}, 'no hosted tools');
    assert.equal(call.maxTokens, planOutputCap('gemini' as never, 'gemini-3.5-flash'), 'sent with the output cap the figure was priced with');
    assert.ok(!call.trace.budget.some(r => r.id.includes(':planning:')), 'the per-call planning budget is gone');
    assert.equal(J().planToolLog, undefined, 'a planning turn makes no tool call');

    /* What LocAI assembled: the map entries, then the lines around what the issue names and quotes. */
    const prompt = userOf(planCalls[0]);
    assert.match(prompt, /CODE MAP of the staged copy \(\d+ code files\)\. Plan from this map\./);
    assert.match(prompt, /- src\/utils\/api\.js \[named in the brief\]: api\.js: the video polling path Exports: pollVideo, stopChecking\. Tests that import it: tests\/api\.test\.js\. Reached by 1 test\./);
    assert.match(prompt, /- src\/utils\/helper\.js: helper\.js: formats a status line Exports: fmt\./);
    assert.match(prompt, /LINES FROM THE COPY, found by LocAI with a plain search for what the brief names and quotes \(the first 40 lines of each named file; 12 lines before and after each of the first 2 places a quoted string appears; 16,000 characters at most\)\./);
    assert.match(prompt, /--- src\/utils\/api\.js · lines 1-40 of \d+ · named in the issue\n\/\/ api\.js: the video polling path/);
    assert.ok(prompt.includes(BODY), 'the first lines of the named file are in the request');
    assert.ok(!prompt.includes('line 60 of the polling path'), 'and only those lines, not the file');
    assert.match(prompt, /You have NO tools in this turn/);
    assert.ok(J().planMap!.excerpts === 1 && J().planMap!.excerptChars! <= 16_000 && J().planMap!.text.length < 22_000, JSON.stringify({ e: J().planMap!.excerpts, c: J().planMap!.excerptChars, t: J().planMap!.text.length }));
    assert.deepEqual(J().planMap!.touches, ['src/utils/api.js']);
    assert.deepEqual(candidatePaths('Where: `src/utils/api.ts`, see (tests/a.test.ts). Also index.js here.'), ['src/utils/api.ts', 'tests/a.test.ts', 'index.js'], 'file-like strings; the launcher keeps only real files');
    /* A quoted string is found by a plain search; one that is not in the copy is said to be missing. The total is capped. */
    const quoted = planMapFor(ws, { candidates: [], text: 'It prints "line 900 of the polling path" and `nowhere_in_this_copy` and ' + Array.from({ length: 8 }, (_, i) => '`export const w' + i + ' =`').join(' ') });
    assert.deepEqual(quoted.context.found[0], 'line 900 of the polling path'); assert.deepEqual(quoted.context.missing, ['nowhere_in_this_copy']);
    assert.deepEqual([quoted.context.excerpts[0].path, quoted.context.excerpts[0].from, quoted.context.excerpts[0].to], ['src/utils/api.js', 888, 912], '12 lines before and after the hit');
    assert.ok(quoted.context.chars <= 16_000, 'everything together stays under the cap');
    /* What the Lead was not given comes back as a question inside the plan, and is shown. */
    assert.ok((J().log ?? []).some(l => /planned without something it wanted to know\. Question 1: Which exact words should the message use\?/.test(l.text)), 'the question in the plan is shown to the owner');
  });

  await provesAsync({ claim: undefined as never, id: 'v6875.gate7c3.shown_estimate_is_the_checked_figure', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'planRange → repoPlanFigure → planCallFigure (the button) and planJob (the one pre-send check); PlanningLimitError' }, async () => {
    let calls = 0; const sent: Turn[] = [];
    const mk = (reply: () => string, cost = 0.001) => ({ onSpend: () => {}, getConnections: () => connections, runTurn: async (a: Turn) => { if (/Produce a plan as JSON ONLY/.test(userOf(a))) { calls++; sent.push(a); a.onCost?.(cost); a.onChunk?.(reply()); } else a.onChunk?.('{"outcome":"achieved","summary":"ok","defects":[],"checks":[]}'); a.onFinishReason?.('stop'); } }) as unknown as HubEngineDeps;
    /* The figure on the button, read before Plan is pressed, is the figure planJob checks and records. */
    const c = codeJob('Same figure'); workspaces.set(c.j.id, c.ws);
    const C = () => getJobs().find(x => x.id === c.j.id)!;
    await ensurePlanMap(c.j.id);
    const shown = planRange(C()), lead = C().roles[0], fig = repoPlanFigure(C(), lead);
    assert.equal(hubCommands(mk(() => JSON.stringify(PLAN))).plan(c.j.id).ok, true);
    await until(() => C().status === 'planned' || !!C().planFailure, 'planned', 20000);
    assert.equal(C().status, 'planned', JSON.stringify(C().planFailure?.problems));
    assert.equal(C().planBudget!.checkedUsd, shown.high, 'checked figure = shown figure');
    assert.equal(C().planBudget!.estimateHighUsd, shown.high);
    /* And that figure prices the request that was actually sent: its characters as input, the output cap as output. */
    const one = sent[0] as unknown as { system: string; maxTokens: number };
    assert.equal(one.system.length + userOf(sent[0]).length, fig.requestChars, 'the request priced is the request sent, character for character');
    const priced = planCallFigure({ provider: lead.provider, model: lead.model, requestChars: fig.requestChars });
    assert.equal(priced.outputCap, one.maxTokens); assert.equal(priced.inputTokens, tokensOf(fig.requestChars));
    assert.ok(Math.abs(shown.high - (priced.high + fig.verifierUsd)) < 1e-12 && fig.verifierUsd > 0, 'the planning call at its output cap, plus the verifier call');
    assert.ok(Math.abs(C().planBudget!.limitUsd - Math.min(2 * shown.high, 0.25 * 5)) < 1e-9);
    assert.equal(planningLimit(0.19, 2), 0.38); assert.equal(planningLimit(0.4, 2), 0.5); assert.equal(planningLimit(0.4, 0), 0.8);

    /* Over the limit: nothing is sent. The limit is checked once, before the call. */
    calls = 0;
    const a = codeJob('Tiny ceiling', { jobCeilingUsd: 0.01 }); workspaces.set(a.j.id, a.ws);
    assert.equal(hubCommands(mk(() => JSON.stringify(PLAN))).plan(a.j.id).ok, true);
    const A = () => getJobs().find(x => x.id === a.j.id)!;
    await until(() => !!A().planFailure && !isJobBusy(a.j.id), 'planning refused', 20000);
    assert.equal(calls, 0, 'no planning call was sent');
    assert.match(A().planFailure!.problems[0], /^Planning limit: Planning was not sent\. It is estimated at \$[\d.]+, over the planning limit of \$0\.003 \(twice the \$[\d.]+ estimate shown on the button, and never above 25% of this job's \$0\.010 ceiling\)\./);
    assert.equal(A().status, 'draft'); assert.equal(A().tasks.length, 0);
    assert.equal(A().planBudget!.checkedUsd, planRange(A()).high);

    /* A reply that is not a plan gets one repair call only if that call, priced the same way, fits what is left. */
    const b = codeJob('Repair does not fit', { jobCeilingUsd: shown.high * 4.4 }); workspaces.set(b.j.id, b.ws);   // limit = 1.1 × the figure
    const B = () => getJobs().find(x => x.id === b.j.id)!;
    assert.equal(hubCommands(mk(() => 'I could not decide.', shown.high * 0.5)).plan(b.j.id).ok, true);
    await until(() => !!B().planFailure && !isJobBusy(b.j.id), 'planning stopped', 20000);
    assert.equal(calls, 1, 'one call; the repair was not sent');
    assert.match(B().planFailure!.problems[0], /^Planning limit: The Lead's reply was not a usable plan, and the one repair call was not sent: it is estimated at \$[\d.]+, and with the \$[\d.]+ already spent it would pass the planning limit of /);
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
