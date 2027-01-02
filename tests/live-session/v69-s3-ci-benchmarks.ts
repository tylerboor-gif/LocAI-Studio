// v6.9 session 3 (B1-B3): Test Bench › GitHub Actions says how long a run takes. Protects: the size of a sandbox run is read from the
// lane's own first line (or a focus run's named files) and nothing after it; a wait for a machine is never counted as work; a finished
// run is read from GitHub once ever, only times and counts are kept, and a cancelled one is never read; a running run's plan artifact is
// read only from GitHub's storage, without the token, at most 256 KiB, and anything odd is "not known"; the CI step that writes that
// plan can never fail the run; and the estimate is made from runs like it (event, focus, size) on real measured runs, its bar never
// reaching 100%. The launcher is its real routes, service and benchmarks over a stand-in GitHub (house rule 22). $0, no network, no
// dependence on today's date.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { createGitHubService, API_ROOT, ACTIONS_READ, REPOSITORY } from '../../scripts/github/service.mjs';
import { createGitHubRoutes } from '../../scripts/github/routes.mjs';
import { createBenchmarks, sizeOfLine, workedMs, readZipEntry, LANE_LINE, KEEP, MAX_NEW, PLAN_ZIP_LIMIT } from '../../scripts/github/benchmarks.mjs';
import { activeJobMs, estimateRunDuration, leftWords, liveBarProgress, queuedWaitMs, typicalWords, type RunEstimate } from '../../src/utils/actionsRuns';
import type { ActionsJob, RunBenchmark } from '../../src/utils/githubClient';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

/* The lane's own modules are loaded as they are, not bundled: quick-lane.mjs builds with esbuild, which cannot be bundled into a test. */
const load = <T,>(path: string) => import(pathToFileURL(join(process.cwd(), path)).href) as Promise<T>;
const { planSize } = await load<typeof import('../../scripts/ci-plan-size.mjs')>('scripts/ci-plan-size.mjs');
const { laneQueue, laneSize, plannedFiles, SERIAL_TESTS } = await load<typeof import('../../scripts/quick-lane.mjs')>('scripts/quick-lane.mjs');
const { laneArgs } = await load<typeof import('../../scripts/probe/probes/ci-quick-lane.mjs')>('scripts/probe/probes/ci-quick-lane.mjs');
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const S = { claim: undefined as never, evidence: 'source-static' as const };
const dir = mkdtempSync(join(tmpdir(), 'locai-ci-bench-'));
const sha = 'a'.repeat(40), TOKEN = 'ghp_fixture_token_bench';

/* ── a log as GitHub hands it out: a timestamp before every line, colour codes in the echoed script ── */
let stamp = 0;
const at = (line: string) => `2026-03-01T10:${String(Math.floor(stamp / 60) % 60).padStart(2, '0')}:${String(stamp++ % 60).padStart(2, '0')}.1234567Z ${line}`;
const cyan = (line: string) => `\u001b[36;1m${line}\u001b[0m`;
const HEAD_LINES = (focus: string) => [
  '##[group]Run set -uo pipefail', cyan('stage=sandbox-ci'), cyan('if [ -n "$LOCAI_FOCUS_FILES" ]; then'), cyan('  stage=sandbox-focus'), cyan('fi'), 'shell: /bin/bash', 'env:',
  '  LOCAI_QUICK_BASE: 4441390a', `  LOCAI_FOCUS_FILES: ${focus}`, '##[endgroup]', 'quick lane: planned from the last green run 4441390a', 'quick lane: 3 lane process(es) at once on 4 cores',
];
const FIRST = '━━ quick lane: 994 files in one queue for 3 lane processes at once (this machine: 4 cores, 8 GiB; about 1438 s expected, deadline 4313 s each), then 18 alone ━━';
const AFTER = ['  still working: tests/a.ts (60 s)', '  still working: tests/a.ts (120 s)', 'Quick lane timing: 994 files on 3 lane processes 900 s · 18 alone 60 s · reruns alone 0 s · 4 cores',
  '6 files on 2 lane processes', 'quick lane: 6 files in one queue for 2 lane processes at once, then 1 alone'];
const pushLog = () => [...HEAD_LINES(''), FIRST, ...AFTER].map(at).join('\r\n') + '\r\n';
const focusLog = () => [...HEAD_LINES('tests/a.ts tests/b.ts'), 'focus run: 2 file(s)'].map(at).join('\n') + '\n';

/* ── the stand-in GitHub and the launcher over it ── */
type Call = { url: string; path: string; init: RequestInit };
const iso = (min: number) => new Date(Date.parse('2026-03-01T00:00:00Z') + min * 60_000).toISOString();
const rawRun = (id: number, extra: Record<string, unknown> = {}) => ({ id, path: '.github/workflows/sandbox-ci.yml', name: 'x', display_title: `SECRET TITLE ${id}`, head_branch: 'claude/secret-branch', head_sha: sha, event: 'push',
  status: 'completed', conclusion: 'success', run_attempt: 1, created_at: iso(id), run_started_at: iso(id), updated_at: iso(id + 20), html_url: `https://github.com/${REPOSITORY}/actions/runs/${id}`, ...extra });
const rawStep = (number: number, name: string, from: number, to: number) => ({ number, name, status: 'completed', conclusion: 'success', started_at: iso(from), completed_at: iso(to) });
const rawJob = (id: number, from = 0, to = 4) => ({ id: id * 10, name: 'sandbox-ci', status: 'completed', conclusion: 'success', started_at: iso(id + from), completed_at: iso(id + to),
  steps: [rawStep(1, 'Set up job', id + from, id + from + 1), rawStep(2, 'Probe stage sandbox-ci (no post)', id + 1, id + 3)] });
const gh = {
  calls: [] as Call[], runs: [] as ReturnType<typeof rawRun>[], offline: false, limitAfter: Infinity, jobAsks: 0,
  log: new Map<number, () => Response>(), redirect: 'https://pipelines.actions.githubusercontent.com/s/1', artifacts: new Map<number, unknown[]>(), zips: new Map<number, () => Response>(), pendingZip: 0,
};
const fetchImpl = async (url: string, init: RequestInit) => {
  const path = url.startsWith(API_ROOT) ? url.slice(API_ROOT.length) : url;
  gh.calls.push({ url, path, init });
  if (gh.offline) throw new TypeError('fetch failed');
  if (!url.startsWith(API_ROOT)) { const log = /\/log\/(\d+)$/.exec(url); return log ? gh.log.get(Number(log[1]))?.() ?? new Response(pushLog()) : gh.zips.get(gh.pendingZip)!(); }   // a log's signed address names its job: several are read at once
  const logs = /^\/actions\/jobs\/(\d+)\/logs$/.exec(path);
  if (logs) {
    if (gh.log.get(Number(logs[1])) === GONE) return new Response('{}', { status: 404 });
    return new Response(null, { status: 302, headers: { location: `https://pipelines.actions.githubusercontent.com/log/${logs[1]}` } });
  }
  const zip = /^\/actions\/artifacts\/(\d+)\/zip$/.exec(path);
  if (zip) { gh.pendingZip = Number(zip[1]); return new Response(null, { status: 302, headers: { location: gh.redirect } }); }
  const arts = /^\/actions\/runs\/(\d+)\/artifacts\?per_page=30$/.exec(path);
  if (arts) return new Response(JSON.stringify({ artifacts: gh.artifacts.get(Number(arts[1])) ?? [] }));
  const jobs = /^\/actions\/runs\/(\d+)\/jobs/.exec(path);
  if (jobs) {
    if (++gh.jobAsks > gh.limitAfter) return new Response('{}', { status: 429, headers: { 'retry-after': '60' } });
    if (jobs[1] === '360') return new Response('{}', { status: 404 });   // a run GitHub no longer has
    return new Response(JSON.stringify({ jobs: [rawJob(Number(jobs[1]))] }));
  }
  if (/\/runs\?/.test(path)) return new Response(JSON.stringify({ workflow_runs: gh.runs }));
  return new Response('{}', { status: 404 });
};
const GONE = () => new Response('');
const reset = () => { gh.calls.length = 0; gh.runs = []; gh.offline = false; gh.limitAfter = Infinity; gh.jobAsks = 0; gh.log.clear(); gh.artifacts.clear(); gh.zips.clear(); gh.pendingZip = 0; gh.redirect = 'https://pipelines.actions.githubusercontent.com/s/1'; };
const newService = () => createGitHubService({ credentialStore: { read: async () => TOKEN }, fetchImpl: fetchImpl as never });
let files = 0;
const newFile = () => join(dir, `cache-${++files}`, 'github', 'actions-benchmarks.json');
/** The launcher as dev-local builds it: its routes over its service and its benchmarks. */
function launcher(file = newFile()) {
  const service = newService(), benchmarks = createBenchmarks({ service, file });
  const routes = createGitHubRoutes({ service, credentialStore: {}, benchmarks } as never);
  const get = async (path: string, headers: Record<string, string> = { host: '127.0.0.1:8890', 'x-locai-client': 'locai-app', origin: 'http://localhost:5173' }) => {
    const req = Readable.from([]) as never as { headers: unknown; method: string }; req.headers = headers; req.method = 'GET';
    let reply: { code: number; body: any } | undefined;
    assert.equal(await routes.handle(new URL(`http://localhost/github/${path}`), req as never, (code: number, b: unknown) => { reply = { code, body: b }; }), true);
    return reply!;
  };
  return { service, benchmarks, file, get };
}
const history = async (l: ReturnType<typeof launcher>) => { const r = await l.get('actions/benchmarks?workflow=sandbox-ci.yml'); assert.equal(r.code, 200, JSON.stringify(r.body)); return r.body.value as { runs: RunBenchmark[]; pending: number }; };
const asked = (re: RegExp) => gh.calls.filter(c => re.test(c.path)).length;

/* ── 1. the size ── */
await provesAsync({ ...C, id: 'v69.s3.bench.size_is_the_lanes_first_line_or_a_focus_runs_files', sourceRef: 'benchmarks.mjs sizeOfLine, LANE_LINE over service.mjs readJobLog' }, async () => {
  const read = async (text: () => Response) => {
    reset(); gh.log.set(10, text);
    let found: { files: number; focus: boolean } | null = null; const seen: string[] = [];
    await newService().readJobLog(10, (l: string) => { seen.push(l); found = sizeOfLine(l); return !!found; });
    return { found: found as { files: number; focus: boolean } | null, seen };
  };
  /* the body records what is asked of it and fails the test if read past the first match */
  let pulled = 0, cancelled = false;
  const chunks = [[...HEAD_LINES(''), FIRST].map(at).join('\n') + '\n', AFTER.map(at).join('\n') + '\n'];
  const stopping = () => new Response(new ReadableStream({ pull(c) { pulled++; if (pulled > 1) c.enqueue(new TextEncoder().encode(chunks[1])); else c.enqueue(new TextEncoder().encode(chunks[0])); }, cancel() { cancelled = true; } }, { highWaterMark: 0 }));
  const first = await read(stopping);
  assert.deepEqual(first.found, { files: 1012, focus: false });
  assert.equal(pulled, 1, 'no more is read once the lane has said its size'); assert.equal(cancelled, true);
  assert.equal(first.seen.at(-1), FIRST, 'timestamps are removed');
  assert.ok(first.seen.includes('stage=sandbox-ci'), 'colour codes are removed');
  assert.deepEqual((await read(() => new Response(pushLog()))).found, { files: 1012, focus: false }, 'the whole log, repeats and inner lines included');
  for (const line of AFTER.slice(0, 4)) assert.equal(sizeOfLine(line), null, line);
  assert.equal((await read(() => new Response([...HEAD_LINES(''), ...AFTER.slice(0, 4)].map(at).join('\n')))).found, null, 'no lane line, no size');
  assert.ok(LANE_LINE.test(FIRST));
  assert.deepEqual((await read(() => new Response(focusLog()))).found, { files: 2, focus: true });
  assert.equal(sizeOfLine('  LOCAI_FOCUS_FILES: '), null, 'a push sets it empty');
  for (const line of ['if [ -n "$LOCAI_FOCUS_FILES" ]; then', 'LOCAI_FOCUS_FILES: tests/a.ts', '  echo "$LOCAI_FOCUS_FILES"']) assert.equal(sizeOfLine(line), null, line);
});

proves({ ...S, id: 'v69.s3.bench.the_lanes_own_first_line_is_the_one_read', sourceRef: 'quick-lane.mjs runQueue console.log; ci-quick-lane.mjs LOGGED' }, () => {
  const source = readFileSync('scripts/quick-lane.mjs', 'utf8');
  const printed = /console\.log\(`\\n(━━ quick lane: [^`]*)`\)/.exec(source)?.[1];
  assert.ok(printed, 'the lane prints its first line');
  const filled = printed.replace('${queue.length}', '7').replace('${serial.length}', '2').replace(/\$\{[^}]*\}/g, '3');
  assert.deepEqual(sizeOfLine(filled), { files: 9, focus: false }, filled);
});

/* ── 2. time worked ── */
proves({ ...C, id: 'v69.s3.bench.a_wait_for_a_machine_is_never_counted_as_work', sourceRef: 'benchmarks.mjs workedMs' }, () => {
  const job = (a: string, b: string | null, conclusion = 'success', status = 'completed') => ({ status, conclusion, startedAt: a, completedAt: b });
  assert.equal(workedMs([job('2026-12-26T20:23:34Z', '2026-12-26T20:27:12Z')]), 218_000, 'created 19:26:42, taken 20:23:34: the hour waiting is not there');
  assert.equal(workedMs([job(iso(0), iso(4)), job(iso(2), iso(6))]), 360_000, 'two at once count once');
  assert.equal(workedMs([job(iso(0), iso(4)), job(iso(1), iso(2))]), 240_000, 'one inside another');
  assert.equal(workedMs([job(iso(0), iso(1)), job(iso(10), iso(12))]), 180_000, 'a gap is not work');
  assert.equal(workedMs([job(iso(0), iso(1)), job(iso(0), iso(30), 'skipped')]), 60_000);
  assert.equal(workedMs([job(iso(0), null, 'success', 'in_progress')]), null);
  assert.equal(workedMs([]), null);
});

/* ── 3. the history, through the launcher's routes ── */
await provesAsync({ ...C, id: 'v69.s3.bench.finished_runs_are_read_once_a_few_at_a_time_and_only_times_and_counts_are_kept', sourceRef: 'routes.mjs GET actions/benchmarks → benchmarks.mjs createBenchmarks.read' }, async () => {
  reset();
  const l = launcher();
  assert.equal((await l.get('actions/benchmarks?workflow=sandbox-ci.yml', { host: '127.0.0.1:8890' })).code, 403, 'the client header, as every read');
  assert.equal(gh.calls.length, 0);
  gh.runs = [rawRun(101), rawRun(102, { conclusion: 'failure' }), rawRun(103, { conclusion: 'cancelled' }), rawRun(104, { conclusion: 'skipped' }), rawRun(105, { conclusion: 'stale' }), rawRun(106, { status: 'in_progress', conclusion: null }),
    rawRun(107, { event: 'workflow_dispatch' }), ...Array.from({ length: 8 }, (_, i) => rawRun(108 + i))];
  gh.log.set(1070, () => new Response(focusLog()));
  const first = await history(l);
  assert.equal(MAX_NEW, 8); assert.equal(first.runs.length, 8); assert.equal(first.pending, 3, '11 finished by themselves, 8 read');
  const second = await history(l);
  assert.equal(second.runs.length, 11); assert.equal(second.pending, 0);
  assert.deepEqual(second.runs.map(r => Number(r.id)), [115, 114, 113, 112, 111, 110, 109, 108, 107, 102, 101], 'newest first; cancelled, skipped, stale and going ones never');
  for (const id of [103, 104, 105, 106]) assert.equal(asked(new RegExp(`^/actions/runs/${id}/jobs`)) + asked(new RegExp(`^/actions/jobs/${id}0/logs`)), 0, `run ${id} is never read`);
  const r102 = second.runs.find(r => r.id === '102')!;
  assert.deepEqual(r102, { id: '102', workflow: 'sandbox-ci.yml', event: 'push', attempt: 1, conclusion: 'failure', createdAt: iso(102), jobMs: 240_000, probeMs: 120_000, files: 1012, focus: false });
  const focus = second.runs.find(r => r.id === '107')!;
  assert.deepEqual([focus.event, focus.files, focus.focus], ['workflow_dispatch', 2, true]);
  const third = await history(l), again = await history(launcher(l.file));
  assert.deepEqual(third, second); assert.deepEqual(again, second, 'a launcher started again reads the file');
  for (const r of second.runs) { assert.equal(asked(new RegExp(`^/actions/runs/${r.id}/jobs`)), 1, `jobs of ${r.id} once ever`); assert.equal(asked(new RegExp(`^/actions/jobs/${r.id}0/logs`)), 1, `log of ${r.id} once ever`); }
  const kept = readFileSync(l.file, 'utf8');
  assert.deepEqual(readdirSync(join(l.file, '..')), ['actions-benchmarks.json'], 'no .part left');
  for (const no of ['SECRET TITLE', 'secret-branch', sha, 'quick lane', 'still working', TOKEN, 'https://']) assert.ok(!kept.includes(no), no);
  gh.runs = [rawRun(101, { run_attempt: 2, conclusion: 'success' })];
  const tried = await history(l);
  assert.equal(asked(/^\/actions\/runs\/101\/jobs/), 2, 'a run tried again is read again');
  assert.equal(tried.runs.find(r => r.id === '101')!.attempt, 2); assert.equal(tried.runs.length, 11);
});

await provesAsync({ ...C, id: 'v69.s3.bench.it_holds_up_to_a_corrupt_file_no_network_a_lost_log_a_rate_limit_and_two_askers', sourceRef: 'benchmarks.mjs refresh, save, read' }, async () => {
  reset();
  const l = launcher(); mkdirSync(join(l.file, '..'), { recursive: true }); writeFileSync(l.file, '{not json');
  gh.runs = [rawRun(201)];
  assert.equal((await history(l)).runs.length, 1, 'a corrupt file is read again from GitHub');
  gh.offline = true; gh.runs = [rawRun(202), rawRun(201)];
  const offline = await history(launcher(l.file));
  assert.deepEqual(offline.runs.map(r => r.id), ['201']); assert.equal(offline.pending, 0);
  gh.offline = false; gh.log.set(2020, GONE);
  const lost = (await history(l)).runs.find(r => r.id === '202')!;
  assert.deepEqual([lost.jobMs, lost.files, lost.focus], [240_000, null, false], 'a log GitHub has thrown away leaves the time');

  reset(); const limited = launcher(); gh.runs = Array.from({ length: 8 }, (_, i) => rawRun(301 + i)); gh.limitAfter = 3;
  const part = await history(limited);
  assert.equal(part.runs.length, 3); assert.equal(part.pending, 5);
  assert.ok(gh.jobAsks <= 4, 'it stops at the limit');
  assert.equal((await history(launcher(limited.file))).runs.length >= 3, true, 'what was read is in the file');

  reset(); const two = launcher(); gh.runs = [rawRun(401), rawRun(402)];
  const [a, b] = await Promise.all([history(two), history(two)]);
  assert.deepEqual(a, b);
  assert.equal(asked(/\/runs\?/), 1); assert.equal(asked(/\/jobs\?/), 2); assert.equal(asked(/\/logs$/), 2);

  for (const bad of ['', 'x', '..%2Fx.yml', 'a%2Fb.yml', 'x.txt']) assert.equal((await two.get(`actions/benchmarks?workflow=${bad}`)).code, 400, bad);
  assert.equal((await two.get('actions/benchmarks')).code, 400);
});

await provesAsync({ ...C, id: 'v69.s3.bench.a_run_that_cannot_be_read_holds_up_no_other', sourceRef: 'benchmarks.mjs refresh (unreadable)' }, async () => {
  reset(); const l = launcher(); gh.runs = Array.from({ length: 12 }, (_, i) => rawRun(360 - i));   // the newest, so the first to be read
  const first = await history(l), second = await history(l), third = await history(l);
  assert.deepEqual([first.runs.length, first.pending], [7, 4]); assert.deepEqual([second.runs.length, second.pending], [11, 0]); assert.equal(third.pending, 0);
  assert.equal(asked(/^\/actions\/runs\/360\/jobs/), 1, 'and it is not asked for again');
});

await provesAsync({ ...C, id: 'v69.s3.bench.the_file_keeps_the_200_newest', sourceRef: 'benchmarks.mjs save (KEEP)' }, async () => {
  reset(); const l = launcher(); mkdirSync(join(l.file, '..'), { recursive: true });
  writeFileSync(l.file, JSON.stringify({ schema: 'locai-actions-benchmarks/1', runs: Array.from({ length: 205 }, (_, i) => ({ id: String(1000 + i), workflow: 'sandbox-ci.yml', event: 'push', attempt: 1, conclusion: 'success', createdAt: iso(1000 + i), jobMs: 1000, probeMs: null, files: 1, focus: false })) }));
  gh.runs = [rawRun(2000)];
  await history(l);
  const kept = JSON.parse(readFileSync(l.file, 'utf8')).runs as RunBenchmark[];
  assert.equal(KEEP, 200); assert.equal(kept.length, 200);
  assert.equal(kept[0]!.id, '2000'); assert.equal(kept.at(-1)!.id, '1006', 'the oldest six go');
});

/* ── 4. the plan of a running run ── */
function zipOf(entries: Array<{ name: string; data: Buffer; method?: 0 | 8; size?: number }>): Buffer {
  const locals: Buffer[] = [], central: Buffer[] = []; let off = 0;
  for (const e of entries) {
    const method = e.method ?? 0, body = method === 8 ? deflateRawSync(e.data) : e.data, name = Buffer.from(e.name), size = e.size ?? e.data.length;
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(method, 8); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(size, 22); lh.writeUInt16LE(name.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(method, 10); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(size, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, name, body); central.push(ch, name); off += 30 + name.length + body.length;
  }
  const dirBytes = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(dirBytes.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, dirBytes, end]);
}
const PLAN = { files: 520, queue: 511, serial: 9, expectedMs: 512345.6, focus: false, base: sha };
const WANT = { files: 520, queue: 511, serial: 9, expectedMs: 512346, focus: false };
const NONE = { files: null, queue: null, serial: null, expectedMs: null, focus: null };
const json = (v: unknown) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v));
const good = (method: 0 | 8 = 8) => zipOf([{ name: 'plan-size.json', data: json(PLAN), method }]);
const artifact = (run: number, zip: () => Response, size = 400) => { gh.artifacts.set(run, [{ id: 90, name: 'locai-sandbox-x', size_in_bytes: 10 }, { id: run + 5, name: `locai-plan-${run}`, size_in_bytes: size }]); gh.zips.set(run + 5, zip); };
const planAt = async (l: ReturnType<typeof launcher>, run: number) => { const r = await l.get(`actions/runs/${run}/plan`); assert.equal(r.code, 200, JSON.stringify(r.body)); return r.body.value; };

await provesAsync({ ...C, id: 'v69.s3.bench.a_running_runs_plan_is_read_once_from_githubs_storage_without_the_token', sourceRef: 'routes.mjs GET actions/runs/:id/plan → benchmarks.mjs plan → service.mjs artifactZip, signedDownload' }, async () => {
  reset(); const l = launcher();
  assert.deepEqual(await planAt(l, 500), NONE, 'not there yet');
  assert.deepEqual(await planAt(l, 500), NONE); assert.equal(asked(/\/runs\/500\/artifacts/), 2, 'asked again next time');
  for (const [run, method, host] of [[500, 8, 'https://pipelines.actions.githubusercontent.com/s/a'], [501, 0, 'https://productionresultssa1.blob.core.windows.net/s/b']] as const) {
    gh.redirect = host; artifact(run, () => new Response(new Uint8Array(good(method))));
    gh.calls.length = 0;
    assert.deepEqual(await planAt(l, run), WANT, host);
    const storage = gh.calls.filter(c => c.url === host);
    assert.equal(storage.length, 1);
    assert.equal(JSON.stringify(storage[0]!.init.headers ?? {}).includes(TOKEN), false); assert.equal(new Headers(storage[0]!.init.headers).get('authorization'), null, 'the token stays with GitHub’s API');
    assert.equal(storage[0]!.init.redirect, 'error');
    const n = gh.calls.length; assert.deepEqual(await planAt(l, run), WANT); assert.equal(gh.calls.length, n, 'found: not asked again');
  }
  for (const bad of ['0', '007']) assert.equal((await l.get(`actions/runs/${bad}/plan`)).code, 400, bad);
});

await provesAsync({ ...C, id: 'v69.s3.bench.a_redirect_elsewhere_an_oversize_or_an_odd_file_is_not_known', sourceRef: 'service.mjs signedDownload hosts, artifactZip limit; benchmarks.mjs readZipEntry, planOf' }, async () => {
  const body = (b: Buffer | Uint8Array, headers?: Record<string, string>) => () => new Response(new Uint8Array(b), { headers });
  let run = 600;
  const refused = async (why: string, zip: () => Response, size?: number) => { reset(); const id = ++run * 10; artifact(id, zip, size); assert.deepEqual(await planAt(launcher(), id), NONE, why); };
  for (const location of ['https://evil.invalid/x', 'https://blob.core.windows.net.evil.invalid/x', 'https://evilblob.core.windows.net.invalid/x', 'https://xactions.githubusercontent.com/x', 'https://evilblob-core.windows.net/x',
    'http://pipelines.actions.githubusercontent.com/x', 'http://a.blob.core.windows.net/x', 'https://a.blob.core.windows.net@evil.invalid/x', 'file:///etc/passwd', 'not a url', '']) {
    reset(); artifact(590, body(good())); gh.redirect = location;
    assert.deepEqual(await planAt(launcher(), 590), NONE, location);
    assert.deepEqual(gh.calls.filter(c => !c.url.startsWith(API_ROOT)).map(c => c.url), [], `no second fetch for ${location}`);
  }
  assert.equal(PLAN_ZIP_LIMIT, 256 * 1024);
  const big = zipOf([{ name: 'plan-size.json', data: json(PLAN) }, { name: 'pad', data: Buffer.alloc(PLAN_ZIP_LIMIT) }]);
  assert.ok(readZipEntry(big, 'plan-size.json'), 'it would be read, were it let through');
  await refused('by its own word', body(good()), PLAN_ZIP_LIMIT + 1);
  assert.equal(asked(/\/zip$/), 0, 'not even asked for');
  await refused('by content-length', body(good(), { 'content-length': String(PLAN_ZIP_LIMIT + 1) }));
  await refused('only while streaming', () => new Response(new ReadableStream({ start(c) { for (let i = 0; i < big.length; i += 65536) c.enqueue(new Uint8Array(big.subarray(i, i + 65536))); c.close(); } })));
  const bomb = Buffer.alloc(20 * 1024 * 1024, 32);
  await refused('a bomb that says its size', body(zipOf([{ name: 'plan-size.json', data: bomb, method: 8 }])));
  await refused('a bomb that lies about its size', body(zipOf([{ name: 'plan-size.json', data: bomb, method: 8, size: 100 }])));
  for (const name of ['../plan-size.json', 'sub/plan-size.json', 'other.json']) await refused(name, body(zipOf([{ name, data: json(PLAN) }])));
  await refused('no ZIP at all', body(Buffer.from('not a zip, only words long enough to be looked through')));
  for (const [why, data] of [['junk', 'junk{'], ['null', 'null'], ['negative', { ...PLAN, files: -1 }], ['huge', { ...PLAN, files: 100_001 }], ['a fraction', { ...PLAN, files: 1.5 }], ['words', { ...PLAN, files: '12' }]] as const) await refused(why, body(zipOf([{ name: 'plan-size.json', data: json(data) }])));
  reset(); artifact(700, body(good())); gh.artifacts.set(700, [{ id: 705, name: 'locai-plan-701', size_in_bytes: 400 }]);
  assert.deepEqual(await planAt(launcher(), 700), NONE, 'another run’s name'); assert.equal(asked(/\/zip$/), 0);
  gh.artifacts.set(700, [{ id: 705, name: 'locai-plan-700', size_in_bytes: 400, expired: true }]);
  assert.deepEqual(await planAt(launcher(), 700), NONE, 'expired');
  reset(); gh.offline = true; assert.deepEqual(await planAt(launcher(), 700), NONE, 'GitHub does not answer');
});

proves({ ...C, id: 'v69.s3.bench.the_launcher_may_list_artifacts_and_nothing_wider', sourceRef: 'service.mjs ACTIONS_READ' }, () => {
  for (const p of ['/actions/runs/1/artifacts', '/actions/runs/1/artifacts?per_page=30']) assert.ok(ACTIONS_READ.test(p), p);
  for (const p of ['/actions/artifacts/1/zip', '/actions/artifacts', '/actions/runs/1/artifacts/2', '/actions/runs/1/artifacts/../logs', '/actions/runs/../artifacts', '/actions/runs/1/artifacts?per_page=30&name=x', '/actions/runs/x/artifacts']) assert.ok(!ACTIONS_READ.test(p), p);
});

/* ── 5. the CI step that says the size ── */
proves({ ...C, id: 'v69.s3.bench.the_planned_size_is_counted_as_the_lane_counts_and_a_focus_run_names_its_files', sourceRef: 'quick-lane.mjs laneSize; ci-plan-size.mjs planSize; ci-quick-lane.mjs laneArgs' }, () => {
  const serial = Object.keys(SERIAL_TESTS)[0]!;
  const plan = { alwaysOn: ['tests/a.ts', serial], changeImpact: [{ file: 'tests/b.ts' }, { file: 'tests/swift.ts' }] };
  const requiresSwift = (f: string) => f === 'tests/swift.ts', counted = laneQueue(plannedFiles(plan), { requiresSwift });
  const size = laneSize(plan, { jobs: 3, ms: () => 1000, requiresSwift });
  assert.deepEqual(size, { files: 4, queue: counted.queue.length, serial: counted.serial.length, expectedMs: 1000 + 2000 });
  assert.equal(counted.serial.length, 2); assert.equal(counted.queue.length, 2);
  assert.deepEqual(laneArgs({ base: { sha }, carry: ['tests/a.ts', 'tests/b.ts'], jobs: 3 }), ['scripts/quick-lane.mjs', '--base', sha, '--carry', 'tests/a.ts,tests/b.ts', '--no-budget', '--jobs', '3']);
  assert.deepEqual(laneArgs({ base: null, carry: [], jobs: 1 }), ['scripts/quick-lane.mjs', '--no-budget', '--jobs', '1']);

  const root = join(dir, 'focus-root'), bin = join(dir, 'fake-bin'), mark = join(dir, 'git-was-started');
  mkdirSync(join(root, 'tests'), { recursive: true }); mkdirSync(bin, { recursive: true });
  for (const f of ['tests/a.ts', 'tests/b.ts']) writeFileSync(join(root, f), '');
  writeFileSync(join(bin, 'git'), `#!/bin/sh\n: > '${mark}'\nexit 1\n`); chmodSync(join(bin, 'git'), 0o755);
  const was = process.env.PATH; process.env.PATH = `${bin}${delimiter}${was}`;
  try {
    assert.deepEqual(planSize({ LOCAI_FOCUS_FILES: 'tests/a.ts, tests/b.ts tests/a.ts tests/gone.ts src/x.ts' }, root), { files: 2, queue: 0, serial: 2, expectedMs: null, focus: true, base: null });
    assert.equal(existsSync(mark), false, 'no git for a focus run');
  } finally { process.env.PATH = was; }
});

proves({ ...S, id: 'v69.s3.bench.the_ci_step_stands_before_the_probe_and_cannot_fail_the_run', sourceRef: '.github/workflows/sandbox-ci.yml; ci-plan-size.mjs; ci-quick-lane.mjs; ci-last-failed.mjs' }, () => {
  for (const f of ['scripts/ci-plan-size.mjs', 'scripts/probe/probes/ci-quick-lane.mjs']) assert.match(readFileSync(f, 'utf8'), /laneArgs\(\{ base, carry(: carriedFiles\(env\))?, jobs(: laneJobs\(env\)\.jobs)? \}\)/, f);
  const yml = readFileSync('.github/workflows/sandbox-ci.yml', 'utf8');
  const steps = yml.slice(yml.indexOf('\n    steps:')).split(/\n      - /).slice(1);
  const nameOf = (s: string) => /(?:^|\n\s+)name: (.*)/.exec(s)?.[1] ?? '';
  const idx = (re: RegExp) => { const i = steps.findIndex(s => re.test(nameOf(s))); assert.ok(i >= 0, String(re)); return i; };
  const last = idx(/^The branch's last sandbox runs/), plan = idx(/^Plan quick lane \(size for live progress\)/), probe = idx(/^Probe stage sandbox-ci \(no post\)/);
  const upload = steps.findIndex(s => /name: locai-plan-\$\{\{ github\.run_id \}\}/.test(s));
  assert.deepEqual([plan, upload, probe], [last + 1, last + 2, last + 3], 'after the last runs, before the probe stage');
  for (const s of [steps[plan]!, steps[upload]!]) assert.match(s, /\n\s+continue-on-error: true/);
  assert.match(steps[plan]!, /run: node scripts\/ci-plan-size\.mjs "\$OUT\/plan-size\.json"/);
  assert.match(steps[upload]!, /retention-days: 1\b/); assert.match(steps[upload]!, /if-no-files-found: ignore/);
  assert.match(steps[upload]!, /path: \$\{\{ env\.OUT \}\}\/plan-size\.json/);
  const pins = [...yml.matchAll(/actions\/upload-artifact@([a-f0-9]{40})/g)].map(m => m[1]);
  assert.equal(pins.length, 2); assert.equal(pins[0], pins[1]);
  const receipt = /name: (locai-sandbox-\S.*)/.exec(steps.at(-1)!)?.[1];
  assert.ok(receipt, 'the receipt keeps its name');
  assert.match(readFileSync('scripts/ci-last-failed.mjs', 'utf8'), /startsWith\('locai-sandbox-'\)/);
  assert.ok(!'locai-plan-1'.startsWith('locai-sandbox-'));
});

/* ── 6. the estimate, on real measured runs ── */
const bench = (id: string, c: 's' | 'f', n: number | null, seconds: number, createdAt: string, extra: Partial<RunBenchmark> = {}): RunBenchmark =>
  ({ id, workflow: 'sandbox-ci.yml', event: 'push', attempt: 1, conclusion: c === 's' ? 'success' : 'failure', createdAt, jobMs: seconds * 1000, probeMs: null, files: n, focus: false, ...extra });
const PUSH = ([
  ['52047515635', 's', 59, 182, '2026-12-27T02:58:10Z'], ['52045649339', 'f', 1012, 941, '2026-12-27T02:39:38Z'], ['52028801433', 's', 158, 257, '2026-12-27T00:03:06Z'], ['52027003970', 'f', 562, 831, '2026-12-26T23:46:40Z'],
  ['51996937955', 's', 80, 218, '2026-12-26T19:26:42Z'], ['51843464791', 's', 629, 710, '2026-12-25T20:27:22Z'], ['51835018577', 's', 46, 117, '2026-12-25T19:15:54Z'], ['51833536553', 'f', 469, 557, '2026-12-25T19:03:45Z'],
  ['51816025590', 's', 207, 351, '2026-12-25T16:40:01Z'], ['51802383079', 's', 234, 383, '2026-12-25T14:50:04Z'], ['51711081401', 's', 652, 504, '2026-12-25T02:40:33Z'], ['51703629585', 'f', 914, 775, '2026-12-25T01:42:06Z'],
  ['51676463817', 's', 39, 91, '2026-12-24T22:14:10Z'], ['51674316628', 'f', 639, 553, '2026-12-24T21:59:00Z'], ['51663689270', 's', 50, 144, '2026-12-24T20:42:45Z'],
] as const).map(([id, c, n, s, when]) => bench(id, c, n, s, when));
const FOCUS = bench('51845579649', 's', 1, 75, '2026-12-25T20:45:25Z', { event: 'workflow_dispatch', focus: true });
const grid = (id: string, c: 's' | 'f', s: number, when: string) => bench(id, c, null, s, when, { workflow: 'milestone-full-grid.yml', event: 'workflow_dispatch' });
const GRID = [grid('g1', 's', 2241, '2026-12-26T20:56:56Z'), grid('g2', 'f', 2219, '2026-12-14T14:56:26Z'), grid('g3', 's', 2315, '2026-12-07T23:39:06Z'), grid('g4', 's', 1769, '2026-12-05T16:09:12Z'), grid('g5', 's', 1764, '2026-12-02T03:03:35Z')];
const ALL = [...PUSH, FOCUS, ...GRID];
const live = { id: '99', workflow: 'sandbox-ci.yml', event: 'push' as string | null };
const estimate = (n: number | null, focus: boolean | null = false, run = live, b: readonly RunBenchmark[] = ALL) => estimateRunDuration(run, b, n, focus);
const secs = (e: RunEstimate) => [e.lowMs / 1000, e.midMs / 1000, e.highMs / 1000, e.sampleCount];

proves({ ...C, id: 'v69.s3.bench.the_nearest_by_size_on_real_runs', sourceRef: 'utils/actionsRuns estimateRunDuration (size-matched)' }, () => {
  const e = estimate(520)!;
  assert.equal(e.basis, 'size-matched'); assert.deepEqual(e.fileRange, [469, 652]); assert.deepEqual(secs(e), [504, 557, 831, 5]);
  assert.equal(typicalWords(e), 'Typical 8–14 min · 5 similar runs (469–652 files)');
  const small = estimate(60)!;
  assert.deepEqual(small.fileRange, [39, 80]); assert.deepEqual(secs(small), [91, 144, 218, 5]);
  const mid = estimate(200)!;
  assert.deepEqual(mid.fileRange, [158, 234], 'only those within 40%'); assert.equal(mid.sampleCount, 3);
  /* at most six, the closest first; and 40% is the edge */
  const many = Array.from({ length: 10 }, (_, i) => bench(`m${i}`, 's', 100 + i, 100 + i, '2026-01-01T00:00:00Z'));
  assert.deepEqual(estimate(100, false, live, many)!.fileRange, [100, 105]);
  const edge = [bench('e1', 's', 60, 60, '2026-01-01T00:00:00Z'), bench('e2', 's', 140, 140, '2026-01-01T00:00:00Z'), bench('e3', 's', 141, 500, '2026-01-01T00:00:00Z'), bench('e4', 's', 59, 500, '2026-01-01T00:00:00Z')];
  assert.deepEqual(estimate(100, false, live, edge)!.fileRange, [60, 140]);
});

proves({ ...C, id: 'v69.s3.bench.with_none_of_its_size_the_closest_are_moved_by_size_within_half_and_double', sourceRef: 'utils/actionsRuns estimateRunDuration (fallback)' }, () => {
  for (const [n, range, times] of [[3000, [629, 1012], [941, 775, 504, 553, 710]], [1, [39, 80], [91, 117, 144, 182, 218]]] as const) {
    const e = estimate(n)!;
    assert.equal(e.basis, 'size-matched'); assert.equal(e.sampleCount, 5); assert.deepEqual(e.fileRange, [...range]);
    assert.ok(e.lowMs >= Math.min(...times) * 500 && e.highMs <= Math.max(...times) * 2000, `${n}: ${secs(e).join(' ')}`);
    const own = [...times].sort((a, b) => a - b)[2]! * 1000;
    assert.ok(n > 1000 ? e.midMs > own : e.midMs < own, `${n}: moved towards its size`);
  }
  const steep = [bench('a', 's', 10, 10, '2026-01-01T00:00:00Z'), bench('b', 's', 20, 1000, '2026-01-01T00:00:00Z')];
  assert.deepEqual([estimate(100_000, false, live, steep)!.lowMs, estimate(100_000, false, live, steep)!.highMs], [20_000, 2_000_000], 'never past double');
  assert.deepEqual([estimate(1, false, live, steep)!.lowMs, estimate(1, false, live, steep)!.highMs], [5_000, 500_000], 'never under half');
});

proves({ ...C, id: 'v69.s3.bench.with_no_size_the_latest_and_never_across_event_or_focus', sourceRef: 'utils/actionsRuns estimateRunDuration (workflow basis)' }, () => {
  const e = estimate(null)!;
  assert.equal(e.basis, 'workflow'); assert.equal(e.fileRange, undefined); assert.deepEqual(secs(e), [182, 257, 941, 5], 'the latest five');
  const g = estimate(null, null, { id: '98', workflow: 'milestone-full-grid.yml', event: 'workflow_dispatch' })!;
  assert.equal(typicalWords(g), 'Typical 29–39 min · 5 runs'); assert.equal(g.basis, 'workflow');
  const early = grid('g0', 'f', 90, '2026-12-27T01:00:00Z');
  assert.deepEqual(estimate(null, null, { id: '98', workflow: 'milestone-full-grid.yml', event: 'workflow_dispatch' }, [...ALL, early]), g, 'a red run that ended early is not how long it takes');
  const own = estimate(59, false, { id: '52047515635', workflow: 'sandbox-ci.yml', event: 'push' })!;
  assert.ok(!(own.fileRange![0] <= 59 && own.lowMs === 182_000), 'the run itself is never its own evidence');
  assert.equal(estimate(1012, false, { id: '52045649339', workflow: 'sandbox-ci.yml', event: 'push' })!.fileRange![1], 914);
  /* a push never goes by runs started by hand */
  const byHand = [FOCUS, { ...FOCUS, id: 'h2' }];
  assert.equal(estimate(1, true, live, byHand), null); assert.equal(estimate(null, null, live, byHand), null);
  const dispatch = { id: '97', workflow: 'sandbox-ci.yml', event: 'workflow_dispatch' };
  const both = [...byHand, bench('h3', 's', 900, 800, '2026-01-01T00:00:00Z', { event: 'workflow_dispatch' }), bench('h4', 's', 950, 820, '2026-01-02T00:00:00Z', { event: 'workflow_dispatch' })];
  assert.equal(estimate(null, null, dispatch, both), null, 'which kind this is comes with its plan');
  assert.equal(estimate(1, true, dispatch, both)!.highMs, 75_000);
  assert.equal(estimate(900, false, dispatch, both)!.lowMs, 800_000);
  assert.equal(estimate(null, null, dispatch, byHand)!.highMs, 75_000, 'only one kind: it goes by it');
  assert.equal(estimate(520, false, live, [PUSH[0]!]), null); assert.equal(estimate(null, false, live, []), null);
});

proves({ ...C, id: 'v69.s3.bench.the_bar_stays_between_2_and_95_and_the_words_never_go_below_nothing', sourceRef: 'utils/actionsRuns liveBarProgress, leftWords, typicalWords' }, () => {
  const e: RunEstimate = { lowMs: 360_000, midMs: 450_000, highMs: 540_000, sampleCount: 3, basis: 'workflow' };
  assert.deepEqual(liveBarProgress(0, e), { percent: 2, over: false });
  assert.deepEqual(liveBarProgress(225_000, e), { percent: 50, over: false });
  assert.deepEqual(liveBarProgress(450_000, e), { percent: 95, over: false });
  assert.deepEqual(liveBarProgress(540_000, e), { percent: 95, over: false });
  assert.deepEqual(liveBarProgress(540_001, e), { percent: 95, over: true });
  assert.deepEqual(liveBarProgress(86_400_000, e), { percent: 95, over: true });
  assert.equal(leftWords(660_000, e), 'Taking longer than usual (+2m past 9m)');
  assert.equal(leftWords(0, e), 'About 6–9 min left');
  assert.equal(leftWords(540_000, e), 'Less than a minute left');
  for (let ms = 0; ms <= 900_000; ms += 1_000) assert.doesNotMatch(leftWords(ms, e), /-\d|NaN|About 0/, String(ms));
  assert.equal(leftWords(120_000, { ...e, lowMs: 540_000, midMs: 540_000 }), 'About 7 min left');
  assert.equal(typicalWords(e), 'Typical 6–9 min · 3 runs');
  assert.equal(typicalWords({ ...e, lowMs: 1000, highMs: 2000 }), 'Typical under a minute · 3 runs');
  assert.equal(typicalWords({ ...e, lowMs: 20_000, highMs: 180_000 }), 'Typical up to 3 min · 3 runs');
  assert.equal(typicalWords({ ...e, lowMs: 180_000, highMs: 180_000, basis: 'size-matched', fileRange: [46, 46] }), 'Typical 3 min · 3 similar runs (46 files)');
});

const job = (from: number | null, to: number | null, status = 'completed', conclusion: string | null = 'success'): ActionsJob =>
  ({ id: '1', name: 'j', status, conclusion: status === 'completed' ? conclusion : null, startedAt: from === null ? null : iso(from), completedAt: to === null ? null : iso(to), url: null, runner: '', steps: [] });
proves({ ...C, id: 'v69.s3.bench.working_time_and_waiting_time_are_told_apart', sourceRef: 'utils/actionsRuns activeJobMs, queuedWaitMs' }, () => {
  const now = Date.parse(iso(100));
  assert.equal(activeJobMs([job(0, null, 'queued')], now), null, 'GitHub gives a queued job a start time too');
  assert.equal(activeJobMs([job(0, null, 'waiting')], now), null);
  assert.equal(activeJobMs([job(0, 50, 'completed', 'skipped')], now), null);
  assert.equal(activeJobMs([job(90, null, 'in_progress')], now), 600_000);
  assert.equal(activeJobMs([job(90, null, 'in_progress'), job(0, null, 'queued')], now), 600_000);
  for (const shape of [[job(0, 4), job(2, 6)], [job(0, 4), job(1, 2)], [job(0, 1), job(10, 12)], [job(0, 1), job(0, 30, 'completed', 'skipped')], [job(5, 9), job(0, 3), job(2, 6), job(20, 21, 'completed', 'failure')]]) {
    assert.equal(activeJobMs(shape, now), workedMs(shape), JSON.stringify(shape.map(j => [j.startedAt, j.completedAt])));
  }
  const run = (extra: Record<string, unknown> = {}) => ({ status: 'completed', conclusion: 'success', createdAt: iso(0), startedAt: iso(0), attempt: 1, ...extra }) as never;
  const after = (s: number) => [{ ...job(0, 70), startedAt: new Date(Date.parse(iso(0)) + s * 1000).toISOString() }];
  assert.equal(queuedWaitMs(run(), after(10), now), null);
  assert.equal(queuedWaitMs(run(), after(11), now), 11_000);
  assert.equal(queuedWaitMs(run(), [job(57, 61)], now), 57 * 60_000);
  assert.equal(queuedWaitMs(run({ attempt: 2, startedAt: iso(50) }), [job(57, 61)], now), 7 * 60_000, 'a second try counts from its own start');
  assert.equal(queuedWaitMs(run({ status: 'queued', conclusion: null }), [], now), 100 * 60_000, 'still waiting');
  assert.equal(queuedWaitMs(run({ status: 'queued', conclusion: null }), [job(0, null, 'queued')], now), 100 * 60_000);
  assert.equal(queuedWaitMs(run(), [], now), null, 'ended with no job: not known');
});

rmSync(dir, { recursive: true, force: true });
finishEvidenceSuite('v6.9 s3 · how long a CI run takes: the launcher’s history, the plan, the estimate · $0');
