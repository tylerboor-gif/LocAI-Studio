// v6.8.8.12 session 2B (Gate B): what the launcher's GitHub service may do under /actions, for Test Bench > GitHub Actions. Protects:
// the path allowlist (nothing else under /actions is reachable), what a start and a cancel send, every refusal made before any
// request, the named faults (the token's scope above all), the projections (unknown fields and foreign links dropped), the token
// never leaving, and the log tail that ends where the failed step said why. Real service, stand-in GitHub. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createGitHubService, GitHubFault, API_ROOT, ACTIONS_READ, ACTIONS_WRITE, RUN_STATUSES, projectRun, projectRunJob, REPOSITORY } from '../../scripts/github/service.mjs';
import { BLOCKED_REASON } from '../../scripts/github/workflows.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const TOKEN = 'ghp_fixture_secret_token_123';
const dir = mkdtempSync(join(tmpdir(), 'locai-actions-svc-'));
writeFileSync(join(dir, 'go.yml'), `name: Go (by hand)
on:
  workflow_dispatch:
    inputs:
      sha:
        required: true
        type: string
      runner:
        type: choice
        default: ubuntu-24.04
        options:
          - ubuntu-24.04
          - locai-sandbox
      note:
        required: false
`);
writeFileSync(join(dir, 'auto.yml'), 'name: Auto\non:\n  push:\n');

type Seen = { method: string; path: string; body: string | undefined; headers: Record<string, string> };
type Answer = { status?: number; body?: unknown; headers?: Record<string, string> } | 'throw';
function rig(answer: (s: Seen) => Answer = () => ({ body: {} })) {
  const seen: Seen[] = [], logged: string[] = [];
  const service = createGitHubService({
    workflowsDir: dir, credentialStore: { read: async () => TOKEN },
    fetchImpl: (async (url: string, init: RequestInit) => {
      const s = { method: init.method ?? 'GET', path: url.startsWith(API_ROOT) ? url.slice(API_ROOT.length) : url, body: init.body as string | undefined, headers: (init.headers ?? {}) as Record<string, string> };
      seen.push(s);
      const a = answer(s);
      if (a === 'throw') throw Object.assign(new TypeError(`fetch failed ${TOKEN}`), { cause: Object.assign(new Error(TOKEN), { code: 'ECONNRESET' }) });
      const status = a.status ?? 200;
      return new Response([204, 304].includes(status) ? null : JSON.stringify(a.body ?? {}), { status, headers: a.headers });
    }) as never,
  });
  return { service, seen, logged };
}
const fault = (code: string) => (e: unknown) => { assert.ok(e instanceof GitHubFault, String(e)); assert.equal(e.code, code, e.message); assert.equal(e.message.includes(TOKEN), false); return true; };

const logged: string[] = [];
const real = { log: console.log, error: console.error, warn: console.warn };
const capture = () => { for (const k of ['log', 'error', 'warn'] as const) console[k] = (...a: unknown[]) => { logged.push(a.map(String).join(' ')); }; };
const release = () => Object.assign(console, real);

await provesAsync({ ...C, id: 'v68812.s2b.actions.the_path_allowlist_is_exactly_the_named_reads_and_writes', sourceRef: 'service.mjs ACTIONS_READ / ACTIONS_WRITE, request()' }, async () => {
  const { service, seen } = rig();
  const reads = ['/actions/workflows', '/actions/workflows?per_page=100', '/actions/runs', '/actions/runs?per_page=25', '/actions/runs?per_page=20&branch=claude%2Fx&status=completed',
    `/actions/workflows/sandbox-ci.yml/runs?head_sha=${'a'.repeat(40)}`, '/actions/workflows/milestone-full-grid.yml/runs?per_page=10', '/actions/runs/123/jobs', '/actions/runs/123/jobs?per_page=100',
    '/actions/runs/123/artifacts', '/actions/runs/123/artifacts?per_page=30'];   /* v6.9 s3, rule 19: the list of a run's artifacts, for its plan */
  const writes = ['/actions/workflows/sandbox-ci.yml/dispatches', '/actions/runs/123/cancel'];
  for (const p of reads) { assert.ok(ACTIONS_READ.test(p), p); await service.request('GET', p); }
  for (const p of writes) { assert.ok(ACTIONS_WRITE.test(p), p); await service.request('POST', p); }
  assert.deepEqual(seen.map(s => `${s.method} ${s.path}`), [...reads.map(p => `GET ${p}`), ...writes.map(p => `POST ${p}`)]);
  const before = seen.length;
  const refused: Array<[string, string]> = [
    ['GET', '/actions/secrets'], ['GET', '/actions/variables'], ['GET', '/actions/runners'], ['POST', '/actions/runners/registration-token'], ['GET', '/actions/runs/123'], ['GET', '/actions/runs/123/logs'],
    ['GET', '/actions/artifacts/123/zip'], ['GET', '/actions/runs/123/artifacts/4'], ['GET', '/actions/jobs/123/logs'], ['POST', '/actions/runs/123/rerun'], ['POST', '/actions/runs/123/rerun-failed-jobs'], ['POST', '/actions/runs/123/force-cancel'],
    ['GET', '/actions/workflows/123/runs'], ['POST', '/actions/workflows/123/dispatches'], ['POST', '/actions/workflows/sandbox-ci.yml/disable'], ['GET', '/actions/workflows/sandbox-ci.yml'],
    ['GET', '/actions/runs/../secrets'], ['GET', '/actions/runs/1/jobs/../logs'], ['GET', '/actions/workflows/../secrets/runs'], ['POST', '/actions/workflows/..%2F..%2Fx.yml/dispatches'],
    ['GET', '/actions/runs?per_page=20&actor=someone'], ['GET', '/actions/runs?event=push'], ['GET', '/actions/runs/1/jobs?filter=all'], ['GET', '/actions/runs?branch=a b'], ['GET', '/actions/workflows?page=2'],
    ['POST', '/actions/runs'], ['POST', '/actions/runs/123/jobs'], ['POST', '/actions/workflows'], ['GET', '/actions/runs/123/cancel'], ['GET', '/actions/workflows/sandbox-ci.yml/dispatches'],
    ['DELETE', '/actions/runs/123'], ['PUT', '/actions/workflows/sandbox-ci.yml/enable'], ['PATCH', '/actions/runs/123/cancel'], ['POST', '/actions/runs/123/cancel?x=1'],
  ];
  for (const [m, p] of refused) await assert.rejects(() => service.request(m, p), fault('invalid'), `${m} ${p}`);
  assert.equal(seen.length, before, 'a refused request never reached the network');
});

await provesAsync({ ...C, id: 'v68812.s2b.actions.a_start_and_a_cancel_send_exactly_their_path_and_body', sourceRef: 'service.mjs actionsDispatch / actionsCancel' }, async () => {
  const { service, seen } = rig(s => ({ status: s.path.endsWith('/dispatches') ? 204 : 202 }));
  const started = await service.actionsDispatch({ workflow: 'go.yml', ref: 'claude/work-1', inputs: { sha: 'abc', runner: 'locai-sandbox', note: '  ' } });
  assert.deepEqual([started.started, started.workflow, started.ref], [true, 'go.yml', 'claude/work-1']);
  assert.equal(seen[0].method + ' ' + seen[0].path, 'POST /actions/workflows/go.yml/dispatches');
  assert.deepEqual(JSON.parse(seen[0].body!), { ref: 'claude/work-1', inputs: { sha: 'abc', runner: 'locai-sandbox' } }, 'an empty optional input is not sent');
  assert.equal(seen[0].headers.Authorization, `Bearer ${TOKEN}`);
  assert.deepEqual(await service.actionsCancel('123'), { asked: true, run: '123' });
  assert.equal(seen[1].method + ' ' + seen[1].path, 'POST /actions/runs/123/cancel');
  assert.equal(seen[1].body, undefined);
  assert.equal(seen.length, 2);
});

await provesAsync({ ...C, id: 'v68812.s2b.actions.a_start_that_is_not_the_files_own_is_refused_before_any_request', sourceRef: 'service.mjs actionsDispatch; workflows.mjs checkInputs' }, async () => {
  const { service, seen } = rig();
  const good = { sha: 'abc' };
  const cases: Array<[string, unknown]> = [
    ['a file not in the folder', { workflow: 'other.yml', ref: 'main', inputs: good }], ['no workflow', { ref: 'main' }], ['a path as workflow', { workflow: '../go.yml', ref: 'main', inputs: good }],
    ['no workflow_dispatch', { workflow: 'auto.yml', ref: 'main' }], ['a locai/ branch', { workflow: 'go.yml', ref: 'locai/job-1', inputs: good }], ['a .. branch', { workflow: 'go.yml', ref: 'a/../b', inputs: good }],
    ['a space', { workflow: 'go.yml', ref: 'a b', inputs: good }], ['no ref', { workflow: 'go.yml', inputs: good }], ['a .lock branch', { workflow: 'go.yml', ref: 'x.lock', inputs: good }], ['a number ref', { workflow: 'go.yml', ref: 3, inputs: good }],
    ['an undeclared input', { workflow: 'go.yml', ref: 'main', inputs: { ...good, evil: '1' } }], ['a choice off its list', { workflow: 'go.yml', ref: 'main', inputs: { ...good, runner: 'my-mac' } }],
    ['a missing required input', { workflow: 'go.yml', ref: 'main', inputs: {} }], ['a blank required input', { workflow: 'go.yml', ref: 'main', inputs: { sha: '   ' } }],
    ['control characters', { workflow: 'go.yml', ref: 'main', inputs: { sha: 'a\u0001b' } }], ['a NUL', { workflow: 'go.yml', ref: 'main', inputs: { sha: 'a\u0000' } }], ['a DEL', { workflow: 'go.yml', ref: 'main', inputs: { sha: 'a\u007f' } }],
    ['too long', { workflow: 'go.yml', ref: 'main', inputs: { sha: 'a'.repeat(4001) } }], ['an object value', { workflow: 'go.yml', ref: 'main', inputs: { sha: { x: 1 } } }],
    ['inputs as a list', { workflow: 'go.yml', ref: 'main', inputs: ['a'] }], ['inputs as null', { workflow: 'go.yml', ref: 'main', inputs: null }],
  ];
  for (const [why, body] of cases) await assert.rejects(() => service.actionsDispatch(body as never), fault('invalid'), why);
  for (const id of ['abc', '0', '-1', '1/../2', '', '1'.repeat(21)]) await assert.rejects(() => service.actionsCancel(id), fault('invalid'), `cancel ${id}`);
  for (const q of [{ branch: 'locai/x' }, { workflow: '../x.yml' }, { status: 'weird' }, { perPage: 0 }, { perPage: 51 }, { perPage: 'x' }]) await assert.rejects(() => service.actionsRuns(q as never), fault('invalid'), JSON.stringify(q));
  await assert.rejects(() => service.actionsRunJobs('abc'), fault('invalid'));
  assert.equal(seen.length, 0, 'nothing was asked of GitHub');
});

await provesAsync({ ...C, id: 'v68812.s2b.actions.a_token_that_cannot_start_names_the_scope_and_watching_goes_on', sourceRef: 'service.mjs request() 403 on an actions POST' }, async () => {
  const { service, seen } = rig(s => s.method === 'POST' ? { status: 403, body: { message: TOKEN } } : { body: { workflow_runs: [{ id: 5, status: 'completed', conclusion: 'success' }] } });
  for (const act of [() => service.actionsDispatch({ workflow: 'go.yml', ref: 'main', inputs: { sha: 'abc' } }), () => service.actionsCancel('5')]) {
    await assert.rejects(act, (e: unknown) => { fault('actions_scope')(e); const m = (e as Error).message; assert.match(m, /“workflow” scope/); assert.match(m, /Actions: Read and write/); return true; });
  }
  assert.equal((await service.actionsRuns()).length, 1, 'a following run read still works');
  assert.equal(seen.length, 3);
  const read = rig(() => ({ status: 403 }));
  await assert.rejects(() => read.service.actionsRuns(), fault('forbidden'), 'a read refused is not a scope fault');
});

await provesAsync({ ...C, id: 'v68812.s2b.actions.githubs_refusals_are_named_and_an_uncertain_start_is_never_started', sourceRef: 'service.mjs request() statuses on actions writes' }, async () => {
  const start = (r: ReturnType<typeof rig>) => r.service.actionsDispatch({ workflow: 'go.yml', ref: 'main', inputs: { sha: 'abc' } });
  for (const status of [404, 409, 422]) await assert.rejects(() => start(rig(() => ({ status }))), fault('dispatch_refused'), `dispatch ${status}`);
  for (const status of [409, 422]) await assert.rejects(() => rig(() => ({ status })).service.actionsCancel('5'), fault('run_finished'), `cancel ${status}`);
  await assert.rejects(() => rig(() => ({ status: 404 })).service.actionsCancel('5'), fault('private'));
  for (const limited of [{ status: 429, headers: { 'retry-after': '30' } }, { status: 403, headers: { 'x-ratelimit-remaining': '0' } }, { status: 403, headers: { 'retry-after': '30' } }]) {
    const r = rig(() => limited);
    await assert.rejects(() => start(r), fault('rate_limit'), JSON.stringify(limited));
    await assert.rejects(() => start(r), fault('rate_limit'));
    assert.equal(r.seen.length, 1, 'it waits, and asks no more');
  }
  for (const bad of ['throw', { status: 500 }, { status: 502 }] as const) {
    const r = rig(() => bad);
    await assert.rejects(() => start(r), fault('uncertain'), JSON.stringify(bad));
    await assert.rejects(() => r.service.actionsCancel('5'), fault('uncertain'));
  }
});

await provesAsync({ ...C, id: 'v68812.s2b.actions.what_comes_back_is_projected_and_its_links_held_to_this_repository', sourceRef: 'service.mjs projectRun / projectRunJob' }, async () => {
  const url = `https://github.com/${REPOSITORY}/actions/runs/9`;
  const raw = { id: 9, path: '.github/workflows/go.yml@refs/heads/main', name: 'Go', display_title: 't', head_branch: 'main', head_sha: 'a'.repeat(40), event: 'push', status: 'completed', conclusion: 'success', run_number: 3, run_attempt: 2,
    created_at: '2026-01-02T03:04:05Z', run_started_at: null, updated_at: 'nonsense', html_url: url, secret_field: TOKEN, actor: { login: 'x' }, head_commit: { author: { email: 'a@b.c' } } };
  const run = projectRun(raw);
  assert.deepEqual(Object.keys(run).sort(), ['attempt', 'branch', 'conclusion', 'createdAt', 'event', 'id', 'name', 'number', 'sha', 'startedAt', 'status', 'title', 'updatedAt', 'url', 'workflow']);
  assert.deepEqual([run.id, run.workflow, run.url, run.startedAt, run.updatedAt, run.attempt], ['9', 'go.yml', url, raw.created_at, null, 2]);
  for (const bad of ['https://evil.invalid/x', `https://github.com/someone/else/actions/runs/9`, `https://github.com/${REPOSITORY}.evil.invalid/x`, `http://github.com/${REPOSITORY}/x`, 'javascript:alert(1)']) {
    assert.equal(projectRun({ ...raw, html_url: bad }).url, null, bad);
    assert.equal(projectRunJob({ id: 1, html_url: bad }).url, null, bad);
  }
  assert.equal(projectRun({ ...raw, path: 'dynamic/pages/pages-build' }).workflow, '');
  assert.equal(projectRun({ ...raw, status: 'Completed!', conclusion: 5, head_sha: 'main' }).status, null);
  assert.equal(projectRun({ ...raw, head_sha: 'main' }).sha, '');
  assert.throws(() => projectRun({ ...raw, id: 'x' }), GitHubFault);
  const job = projectRunJob({ id: 4, name: 'j', status: 'in_progress', runner_name: 'mac', secret: TOKEN, html_url: url, steps: [{ number: 1, name: 's', status: 'queued', extra: TOKEN }, ...Array.from({ length: 250 }, (_, i) => ({ number: i + 2, name: 'x' }))] });
  assert.equal(job.steps.length, 200);
  assert.deepEqual(Object.keys(job.steps[0]).sort(), ['completedAt', 'conclusion', 'name', 'number', 'startedAt', 'status']);
  assert.equal(JSON.stringify([run, job]).includes(TOKEN), false);
  const bad = rig(() => ({ body: { jobs: 'no' } }));
  await assert.rejects(() => bad.service.actionsRunJobs('1'), fault('invalid'));
  await assert.rejects(() => rig(() => ({ body: {} })).service.actionsRuns(), fault('invalid'));
  const many = rig(() => ({ body: { workflow_runs: Array.from({ length: 30 }, (_, i) => ({ id: i + 1 })), jobs: Array.from({ length: 130 }, (_, i) => ({ id: i + 1 })) } }));
  assert.equal((await many.service.actionsRuns({ perPage: 5 })).length, 5);
  assert.equal((await many.service.actionsRunJobs('1')).length, 100);
  await many.service.actionsRuns({ branch: 'claude/x', workflow: 'go.yml', status: RUN_STATUSES[0], perPage: 7 });
  assert.equal(many.seen.at(-1)!.path, '/actions/workflows/go.yml/runs?per_page=7&branch=claude%2Fx&status=queued');
});

await provesAsync({ ...C, id: 'v68812.s2b.actions.the_workflows_are_this_checkouts_files_and_the_token_is_in_no_value_or_log', sourceRef: 'service.mjs actionsWorkflows' }, async () => {
  capture();
  try {
    const r = rig(s => s.path.startsWith('/actions/workflows') ? { body: { workflows: [{ path: '.github/workflows/go.yml', state: 'disabled_manually' }, { path: '.github/workflows/auto.yml', state: 'active' }, { path: '.github/workflows/ghost.yml', state: 'disabled' }] } } : { body: { workflow_runs: [] } });
    const list = await r.service.actionsWorkflows();
    assert.deepEqual(list.map(w => [w.file, w.off === true, w.dispatch]), [['auto.yml', false, false], ['go.yml', true, true]]);
    const down = rig(() => 'throw');
    assert.equal((await down.service.actionsWorkflows()).length, 2, 'the files are here either way');
    const errors: unknown[] = [];
    for (const f of [rig(() => 'throw'), rig(() => ({ status: 401, body: { message: TOKEN } })), rig(() => ({ status: 500, body: { message: TOKEN } }))]) {
      await f.service.actionsRuns().catch(e => errors.push(e));
      await f.service.actionsDispatch({ workflow: 'go.yml', ref: 'main', inputs: { sha: 'abc' } }).catch(e => errors.push(e));
      await f.service.actionsCancel('1').catch(e => errors.push(e));
    }
    assert.equal(errors.length, 9);
    for (const e of errors as Array<Error & { detail?: string }>) assert.equal(`${e.message} ${e.detail} ${JSON.stringify(e)} ${e.stack}`.includes(TOKEN), false, e.message);
    assert.equal(JSON.stringify([list]).includes(TOKEN), false);
  } finally { release(); }
  assert.equal(logged.join('\n').includes(TOKEN), false);
});

await provesAsync({ ...C, id: 'v68812.s2b.actions.the_failure_tail_ends_at_the_first_error_line', sourceRef: 'service.mjs jobLogTail({failure:true})' }, async () => {
  const stamp = '2026-01-02T03:04:05.000Z ';
  const log = [...Array.from({ length: 60 }, (_, i) => `${stamp}step line ${i}`), `${stamp}##[error]Process completed with exit code 1.`, `${stamp}Post job cleanup.`, `${stamp}##[error]a second`, `${stamp}Cleaning up orphan processes`].join('\n');
  const tail = (text: string) => createGitHubService({ credentialStore: { read: async () => TOKEN }, fetchImpl: (async (url: string) => url.startsWith(API_ROOT)
    ? new Response(null, { status: 302, headers: { location: 'https://pipelines.actions.githubusercontent.com/signed/1' } }) : new Response(text)) as never });
  const lines = await tail(log).jobLogTail('7', { failure: true, lines: 5 });
  assert.deepEqual(lines, ['step line 56', 'step line 57', 'step line 58', 'step line 59', 'Process completed with exit code 1.']);
  assert.equal((await tail(log).jobLogTail('7', { lines: 3 })).at(-1), 'Cleaning up orphan processes', 'without failure, the end of the log, as before');
  assert.equal((await tail('a\nb\nc').jobLogTail('7', { failure: true, lines: 2 })).join(), 'b,c', 'with no error line, its end');
});

/* v6.8.8.12 s3 (0.3): checked in the service, whatever a page offers. */
writeFileSync(join(dir, 'ship.yml'), 'name: Ship\non:\n  workflow_dispatch:\n    inputs:\n      sha:\n        required: true\njobs:\n  a:\n    steps:\n      - run: |\n          gh release \\\n            create v1\n');
writeFileSync(join(dir, 'historical-archive.yml'), 'name: Archive\non: workflow_dispatch\n');
await provesAsync({ ...C, id: 'v68812.s3.actions.a_release_workflow_is_refused_and_nothing_is_sent', sourceRef: 'service.mjs actionsDispatch (file.blocked)' }, async () => {
  const { service, seen } = rig(() => ({ status: 204 }));
  for (const body of [{ workflow: 'ship.yml', ref: 'main', inputs: { sha: 'abc' } }, { workflow: 'ship.yml', ref: 'a b' }, { workflow: 'historical-archive.yml', ref: 'main' }, { workflow: 'historical-archive.yml', ref: 'main', inputs: {} }]) {
    await assert.rejects(() => service.actionsDispatch(body as never), (e: unknown) => {
      fault('blocked')(e); assert.equal((e as GitHubFault & { status: number }).status, 403); assert.equal((e as Error).message, BLOCKED_REASON); return true;
    }, JSON.stringify(body));
  }
  assert.equal(seen.length, 0, 'GitHub was asked nothing');
  const listed = await service.actionsWorkflows();
  assert.deepEqual(listed.filter(w => w.blocked).map(w => [w.file, w.blockedReason]).sort(), [['historical-archive.yml', BLOCKED_REASON], ['ship.yml', BLOCKED_REASON]]);
});

rmSync(dir, { recursive: true, force: true });
finishEvidenceSuite('v6.8.8.12 s2B · the GitHub Actions service boundary · $0');
