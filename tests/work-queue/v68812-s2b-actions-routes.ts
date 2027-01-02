// v6.8.8.12 session 2B (Gate B): the launcher's /github/actions/* routes. Protects: the six reads (two added in v6.9 s3) need the client header and a
// loopback host; a start and a cancel go through only as a POST from the app's own origin with a live capability, and a refused one
// reaches GitHub with nothing; and githubClient's wrappers ask exactly these routes. Real routes, service and client; stand-in
// GitHub. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import { createGitHubService, API_ROOT } from '../../scripts/github/service.mjs';
import { createGitHubRoutes } from '../../scripts/github/routes.mjs';
import { createBenchmarks } from '../../scripts/github/benchmarks.mjs';
import { setGitHubTransportForTests, listActionsWorkflows, listActionsRuns, readActionsJobs, readActionsLogTail, startActionsWorkflow, cancelActionsRun, readActionsBenchmarks, readActionsPlan, GitHubClientError } from '../../src/utils/githubClient';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const dir = mkdtempSync(join(tmpdir(), 'locai-actions-routes-'));
writeFileSync(join(dir, 'go.yml'), 'name: Go\non:\n  workflow_dispatch:\n    inputs:\n      sha:\n        required: true\n');

function rig() {
  const gh: string[] = [], asked: string[] = [];
  let clock = Date.now(), deny = false;
  const service = createGitHubService({
    workflowsDir: dir, credentialStore: { read: async () => 'fixture-token' },
    fetchImpl: (async (url: string, init: RequestInit) => {
      const path = url.startsWith(API_ROOT) ? url.slice(API_ROOT.length) : url, method = init.method ?? 'GET';
      gh.push(`${method} ${path}`);
      if (path.endsWith('/logs')) return new Response(null, { status: 302, headers: { location: 'https://pipelines.actions.githubusercontent.com/signed/1' } });
      if (url.startsWith('https://pipelines.')) return new Response('one\n##[error]broke\nafter\n');
      if (method === 'POST') return new Response(deny ? '{}' : null, { status: deny ? 403 : 204 });
      if (path.startsWith('/actions/workflows?')) return new Response('{"workflows":[]}');
      if (path.includes('/artifacts')) return new Response('{"artifacts":[]}');
      if (path.includes('/jobs')) return new Response(JSON.stringify({ jobs: [{ id: 7, name: 'j', steps: [] }] }));
      return new Response(JSON.stringify({ workflow_runs: [{ id: 5, path: '.github/workflows/go.yml', status: 'queued' }] }));
    }) as never,
  });
  const routes = createGitHubRoutes({ service, credentialStore: {}, now: () => clock, benchmarks: createBenchmarks({ service, file: join(dir, 'kept', 'actions-benchmarks.json') }) } as never);
  const send = async (method: string, path: string, headers: Record<string, string | undefined>, body?: string) => {
    const req = Readable.from(body === undefined ? [] : [Buffer.from(body)]) as never as { headers: unknown; method: string };
    req.headers = Object.fromEntries(Object.entries(headers).filter(([, v]) => v !== undefined)); req.method = method;
    let reply: { code: number; body: any } | undefined;
    assert.equal(await routes.handle(new URL(`http://localhost/github/${path}`), req as never, (code: number, b: unknown) => { reply = { code, body: b }; }), true);
    return reply!;
  };
  const transport = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = { ...Object.fromEntries(new Headers(init?.headers).entries()), host: '127.0.0.1:8890', origin: 'http://localhost:5173' };
    const path = String(input).replace('/launcher/github/', ''); asked.push(`${init?.method} ${path}`);
    const r = await send(init?.method ?? 'GET', path, headers, init?.body as string | undefined);
    return new Response(JSON.stringify(r.body), { status: r.code });
  }) as typeof fetch;
  return { gh, asked, send, transport, tick: (ms: number) => { clock += ms; }, deny: () => { deny = true; } };
}
const GOOD = { host: '127.0.0.1:8890', 'x-locai-client': 'locai-app', origin: 'http://localhost:5173' };
const READS = ['actions/workflows', 'actions/runs?per_page=5', 'actions/runs/5/jobs', 'actions/jobs/7/tail', 'actions/benchmarks?workflow=go.yml', 'actions/runs/5/plan'];   // the last two: v6.9 s3

await provesAsync({ ...C, id: 'v68812.s2b.actions_routes.reads_need_the_client_header_and_a_loopback_host', sourceRef: 'routes.mjs githubGuard on GET actions/*' }, async () => {
  const r = rig();
  for (const path of READS) {
    for (const [why, patch] of [['a foreign host', { host: 'evil.invalid' }], ['no client header', { 'x-locai-client': undefined }], ['another client', { 'x-locai-client': 'web' }], ['a foreign origin', { origin: 'https://evil.invalid' }]] as const) {
      const reply = await r.send('GET', path, { ...GOOD, ...patch });
      assert.equal(reply.code, 403, `${path}: ${why}`); assert.equal(reply.body.ok, false);
    }
  }
  assert.equal(r.gh.length, 0, 'nothing reached GitHub');
  for (const path of READS) { const reply = await r.send('GET', path, { ...GOOD, origin: undefined }); assert.equal(reply.code, 200, path); assert.equal(reply.body.ok, true); }
  assert.ok(r.gh.includes('GET /actions/runs?per_page=5') && r.gh.includes('GET /actions/runs/5/jobs?per_page=100'));
  assert.deepEqual((await r.send('GET', 'actions/jobs/7/tail', GOOD)).body.value, { lines: ['one', 'broke'] }, 'the route asks for the failure tail');
});

await provesAsync({ ...C, id: 'v68812.s2b.actions_routes.a_start_and_a_cancel_need_a_live_capability_from_the_app', sourceRef: 'routes.mjs githubGuard(mutating) on POST actions/*' }, async () => {
  const r = rig();
  const cap = (await r.send('GET', 'session', GOOD)).body.value.capability as string;
  const writes: Array<[string, string]> = [['actions/dispatch', JSON.stringify({ workflow: 'go.yml', ref: 'main', inputs: { sha: 'abc' } })], ['actions/runs/5/cancel', '{}']];
  const refusals: Array<[string, string, Record<string, string | undefined>]> = [
    ['no capability', 'POST', GOOD], ['a wrong one', 'POST', { ...GOOD, 'x-locai-capability': 'a'.repeat(64) }], ['a short one', 'POST', { ...GOOD, 'x-locai-capability': cap.slice(1) }],
    ['a foreign origin', 'POST', { ...GOOD, 'x-locai-capability': cap, origin: 'https://evil.invalid' }], ['no origin', 'POST', { ...GOOD, 'x-locai-capability': cap, origin: undefined }],
    ['a foreign host', 'POST', { ...GOOD, 'x-locai-capability': cap, host: 'evil.invalid' }], ['no client header', 'POST', { ...GOOD, 'x-locai-capability': cap, 'x-locai-client': undefined }],
    ['by PUT', 'PUT', { ...GOOD, 'x-locai-capability': cap }], ['by DELETE', 'DELETE', { ...GOOD, 'x-locai-capability': cap }],
  ];
  for (const [path, body] of writes) {
    for (const [why, method, headers] of refusals) assert.notEqual((await r.send(method, path, headers, body)).code, 200, `${path}: ${why}`);
    const get = await r.send('GET', path, { ...GOOD, 'x-locai-capability': cap });
    assert.notEqual(get.code, 200, `${path} by GET`);
  }
  assert.equal(r.gh.length, 0, 'a refused one reached GitHub with nothing');
  r.tick(15 * 60_000 + 1);
  for (const [path, body] of writes) assert.equal((await r.send('POST', path, { ...GOOD, 'x-locai-capability': cap }, body)).code, 403, `${path}: expired`);
  assert.equal(r.gh.length, 0);
  const fresh = (await r.send('GET', 'session', GOOD)).body.value.capability as string;
  for (const [path, body] of writes) assert.equal((await r.send('POST', path, { ...GOOD, 'x-locai-capability': fresh }, body)).code, 200, path);
  assert.deepEqual(r.gh, ['POST /actions/workflows/go.yml/dispatches', 'POST /actions/runs/5/cancel']);
  assert.equal((await r.send('POST', 'actions/dispatch', { ...GOOD, 'x-locai-capability': fresh }, 'not json')).code, 400);
  assert.equal(r.gh.length, 2);
});

await provesAsync({ ...C, id: 'v68812.s2b.actions_routes.the_clients_wrappers_ask_these_routes_and_nothing_else', sourceRef: 'utils/githubClient.ts listActions* / startActionsWorkflow / cancelActionsRun' }, async () => {
  const r = rig();
  setGitHubTransportForTests(r.transport);
  try {
    assert.deepEqual((await listActionsWorkflows()).map(w => w.file), ['go.yml']);
    assert.equal((await listActionsRuns({ perPage: 25, branch: 'claude/x', workflow: 'go.yml' }))[0].id, '5');
    assert.equal((await readActionsJobs('5'))[0].id, '7');
    assert.deepEqual((await readActionsLogTail('7')).lines, ['one', 'broke']);
    assert.deepEqual(await readActionsBenchmarks('go.yml'), { runs: [], pending: 0 });
    assert.equal((await readActionsPlan('5')).files, null);
    assert.equal((await startActionsWorkflow({ workflow: 'go.yml', ref: 'main', inputs: { sha: 'abc' } })).started, true);
    assert.deepEqual(await cancelActionsRun('5'), { asked: true, run: '5' });
    assert.deepEqual(r.asked, ['GET actions/workflows', 'GET actions/runs?per_page=25&branch=claude%2Fx&workflow=go.yml', 'GET actions/runs/5/jobs', 'GET actions/jobs/7/tail', 'GET actions/benchmarks?workflow=go.yml', 'GET actions/runs/5/plan', 'GET session', 'POST actions/dispatch', 'POST actions/runs/5/cancel']);
    assert.ok(r.gh.includes('GET /actions/workflows/go.yml/runs?per_page=25&branch=claude%2Fx'));
    r.deny();
    await assert.rejects(() => startActionsWorkflow({ workflow: 'go.yml', ref: 'main', inputs: { sha: 'abc' } }), (e: unknown) => e instanceof GitHubClientError && e.code === 'actions_scope' && /“workflow” scope/.test(e.message));
  } finally { setGitHubTransportForTests(null); }
});

rmSync(dir, { recursive: true, force: true });
finishEvidenceSuite('v6.8.8.12 s2B · the GitHub Actions routes and the client · $0');
