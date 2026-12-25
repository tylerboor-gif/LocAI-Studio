// v6.8.6.3 Stage 2 Gate D0 (audit A02) — the launcher's one ingress boundary, against the REAL launcher process
// (scripts/dev-local.mjs, launcher only, on a test loopback port). The security contract:
//   1. a canary file outside the approved Bench inputs cannot be read (path, `..`, symlink, .locai store);
//   2. foreign Host (incl. a rebinding name) and foreign / opaque Origin are refused, on every route family;
//   3. a missing or wrong client credential is refused;
//   4. forged identity / forwarding headers (Tailscale-User-Login, X-Forwarded-For …) never establish authority;
//   5. the owner's local workflows still work (status, TTS status, Bench intake → input read-back);
//   6. a CORS preflight is refused with no CORS grant.
// This is a fixture-free run of the production server on Linux. It says nothing about how Tailscale Serve presents
// requests on the owner's Mac (TAILSCALE_PROBE.md).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { ingressDecision, benchInputPath } from '../../scripts/launcher-boundary.mjs';
import { isLauncherUrl } from '../../src/utils/launcherCredential';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { currentBuildFolder } from '../../scripts/heal/remote-lane.mjs';
// v6.8.8 close: CHANGED EXPECTATION, NOT A WEAKENED TEST. These checks used to name docs/build-contract/v6.8.6.3/PROGRESS.md as "a committed
// build-contract document". At the v6.8.8 close that folder moved to the archive branch archive/build-contracts-to-v6.8.8, so the file is gone and
// the launcher correctly answers 404 for a missing file. The checks prove the same things: the same route still refuses a foreign host, origin,
// credential or forged header, is not reachable from the phone, and a committed document under the approved root reads back (200).
// They now name the plan of the newest build folder (found as scripts/heal/remote-lane.mjs currentBuildFolder finds it; its file name holds
// BUILD_PLAN, or from v6.8.8.1 is PLAN.md), a document every close keeps.
// v6.8.8.12 s1: a build's first session has a kickoff and a report but no plan (run 51275104420, red on exactly this): then it is the folder's
// first committed document. What is proven is that a committed document reads back, not that it is a plan.
const BUILD_DOC = (() => { const f = currentBuildFolder(process.cwd())!; const docs = readdirSync(join(process.cwd(), 'docs/build-contract', f)).filter(n => n.endsWith('.md')).sort(); const doc = docs.find(n => n.includes('BUILD_PLAN') || n === 'PLAN.md') ?? docs[0]; assert.ok(doc, `docs/build-contract/${f} holds no document`); return `docs/build-contract/${f}/${doc}`; })();

const PORT = 18890 + Math.floor(Math.random() * 900);
const H = { 'X-LocAI-Client': 'locai-app' };
type Res = { status: number; headers: Record<string, string | string[] | undefined>; body: string };
const call = (path: string, { method = 'GET', headers = {} as Record<string, string>, body }: { method?: string; headers?: Record<string, string>; body?: string } = {}) => new Promise<Res>((resolve, reject) => {
  const r = request({ host: '127.0.0.1', port: PORT, path, method, headers: { Host: `127.0.0.1:${PORT}`, ...headers, ...(body ? { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(body)) } : {}) }, timeout: 10000 }, res => {
    let b = ''; res.on('data', c => { b += c; }); res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: b }));
  });
  r.on('error', reject); if (body) r.write(body); r.end();
});

const canaryText = `LOCAI-CANARY-${randomBytes(8).toString('hex')}`;
const canaryInTree = join(process.cwd(), '.locai', `zz-d0-canary-${process.pid}.md`);
const outside = mkdtempSync(join(tmpdir(), 'locai-d0-outside-')), canaryOutside = join(outside, 'canary.md');
const linkDir = join(process.cwd(), '.locai', 'bench-inputs'), link = join(linkDir, `zz-d0-link-${process.pid}.md`);
mkdirSync(linkDir, { recursive: true });
writeFileSync(canaryInTree, canaryText); writeFileSync(canaryOutside, canaryText); symlinkSync(canaryOutside, link);

const child = spawn(process.execPath, ['scripts/dev-local.mjs'], { env: { ...process.env, LOCAI_LAUNCHER_TEST_PORT: String(PORT), LOCAI_LAUNCHER_ONLY: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; child.stdout.on('data', c => { log += c; }); child.stderr.on('data', c => { log += c; });
try {
  const end = Date.now() + 20000;
  while (!/listening on 127\.0\.0\.1:/.test(log)) { if (Date.now() > end || child.exitCode != null) throw new Error(`launcher did not start: ${log.slice(-800)}`); await new Promise(r => setTimeout(r, 50)); }
  const ROUTES = ['/status', '/repo/status', '/source/status', '/bench/runs', `/bench/input?path=${BUILD_DOC}`, '/workspace/list', '/heal/status', '/tai/tts/status', '/governor/status', '/github/status', '/launch/forge', '/no-such-route'];

  await provesAsync({ claim: 'v6863.d0_launcher_boundary', id: 'v6863.d0.canary_outside_approved_inputs_unreadable', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'dev-local.mjs /bench/input → launcher-boundary.benchInputPath (approved roots, realpath)' }, async () => {
    for (const p of [`.locai/zz-d0-canary-${process.pid}.md`, `../${outside.split('/').pop()}/canary.md`, canaryOutside, `.locai/bench-inputs/zz-d0-link-${process.pid}.md`, 'package.json', '.locai/tai/consent/standing.json', 'docs/build-contract/../../.locai/zz-d0-canary-' + process.pid + '.md']) {
      const r = await call(`/bench/input?path=${encodeURIComponent(p)}`, { headers: H });
      assert.ok(r.status >= 400, `${p} refused (${r.status})`); assert.ok(!r.body.includes(canaryText), `${p}: the canary never leaves`);
    }
  });

  await provesAsync({ claim: 'v6863.d0_launcher_boundary', id: 'v6863.d0.foreign_host_and_origin_refused_on_every_route', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'dev-local.mjs createServer → ingressDecision before every route' }, async () => {
    for (const route of ROUTES) {
      for (const host of ['evil.example', '127.0.0.1.nip.io', 'mac.tailnet-1234.ts.net', `localhost:${PORT + 1}`]) {
        const r = await call(route, { headers: { ...H, Host: host } }); assert.equal(r.status, 403, `${route} Host ${host}`); assert.match(r.body, /"boundary":"host/);
      }
      for (const origin of ['https://evil.example', 'null', 'http://127.0.0.1.nip.io:5173', 'not a url']) {
        const r = await call(route, { headers: { ...H, Origin: origin } }); assert.equal(r.status, 403, `${route} Origin ${origin}`); assert.match(r.body, /"boundary":"origin"/);
      }
    }
  });

  await provesAsync({ claim: 'v6863.d0_launcher_boundary', id: 'v6863.d0.missing_or_invalid_credential_refused', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'launcher-boundary.ingressDecision client credential' }, async () => {
    for (const route of ROUTES) for (const headers of [{}, { 'X-LocAI-Client': 'other' }, { 'X-LocAI-Client': '' }]) {
      const r = await call(route, { headers }); assert.equal(r.status, 403, `${route} ${JSON.stringify(headers)}`); assert.match(r.body, /"boundary":"client"/);
    }
    const post = await call('/launch/forge', { method: 'POST', body: '{}' }); assert.equal(post.status, 403, 'a mutating legacy route too');
  });

  await provesAsync({ claim: 'v6863.d0_launcher_boundary', id: 'v6863.d0.forged_identity_headers_never_establish_authority', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'launcher-boundary REMOTE_MARKERS / X-Forwarded-*' }, async () => {
    const forged: Array<Record<string, string>> = [
      { 'Tailscale-User-Login': 'owner@example.com' }, { 'Tailscale-User-Name': 'Owner' }, { 'Tailscale-Funnel-Request': '?1' },
      { 'X-Forwarded-For': '100.101.102.103' }, { 'X-Forwarded-For': '127.0.0.1, 100.64.0.9' }, { 'X-Real-IP': '203.0.113.7' },
      { 'X-Forwarded-Host': 'mac.tailnet-1234.ts.net' }, { Forwarded: 'for=100.64.0.9;host=mac.tailnet-1234.ts.net' },
    ];
    for (const route of ['/status', '/tai/tts/status', `/bench/input?path=${BUILD_DOC}`, '/governor/status'])
      for (const f of forged) { const r = await call(route, { headers: { ...H, ...f } }); assert.equal(r.status, 403, `${route} ${JSON.stringify(f)}`); assert.match(r.body, /"boundary":"forwarded"/); }
  });

  await provesAsync({ claim: 'v6863.d0_launcher_boundary', id: 'v6863.d0.local_workflows_still_work', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'dev-local.mjs /status, /tai/tts/status, /bench/intake → /bench/input; Vite proxy shape (changeOrigin Host, localhost Origin)' }, async () => {
    assert.equal((await call('/status', { headers: H })).status, 200, 'direct local');
    const viteShaped = { ...H, Origin: 'http://localhost:5173', 'X-Forwarded-For': '127.0.0.1' };
    assert.equal((await call('/status', { headers: viteShaped })).status, 200, 'through the Vite dev proxy');
    assert.equal((await call('/tai/tts/status', { headers: { ...H, Origin: 'http://127.0.0.1:8081' } })).status, 200, 'preview origin');
    const staged = JSON.parse((await call('/bench/intake', { method: 'POST', headers: H, body: JSON.stringify({ role: 'build-plan', name: `d0-plan-${process.pid}.md`, base64: Buffer.from('# plan\n').toString('base64') }) })).body);
    assert.ok(staged.ok, JSON.stringify(staged));
    const back = await call(`/bench/input?path=${encodeURIComponent(staged.path)}`, { headers: H });
    assert.equal(back.status, 200); assert.equal(JSON.parse(back.body).text, '# plan\n', 'a staged input reads back');
    const doc = await call(`/bench/input?path=${BUILD_DOC}`, { headers: H });
    assert.equal(doc.status, 200, 'a committed build-contract document reads back');
    rmSync(join(process.cwd(), staged.path), { force: true });
  });

  await provesAsync({ claim: 'v6863.d0_launcher_boundary', id: 'v6863.d0.cors_preflight_refused_without_grant', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'launcher-boundary OPTIONS' }, async () => {
    for (const route of ['/status', '/tai/tts/status', '/launch/forge']) {
      const r = await call(route, { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'x-locai-client' } });
      assert.equal(r.status, 403); assert.equal(r.headers['access-control-allow-origin'], undefined);
    }
  });
} finally {
  child.kill('SIGTERM');
  rmSync(canaryInTree, { force: true }); rmSync(link, { force: true }); rmSync(outside, { recursive: true, force: true });
}

provesStatic({ claim: 'v6863.d0_launcher_boundary', id: 'v6863.d0.boundary_runs_before_every_route_and_client_shim_is_scoped', sourceRef: 'scripts/dev-local.mjs createServer; src/utils/launcherCredential.ts; src/main.tsx' }, () => {
  const src = readFileSync('scripts/dev-local.mjs', 'utf8'), handler = src.slice(src.indexOf('const answer = async (req, res) =>'));   // v6.8.8.13 s4: the handler has a name of its own, so one that throws is answered and never ends the launcher
  const gate = handler.indexOf('ingressDecision(req'), firstRoute = handler.search(/githubRoutes\.handle|url\.pathname ===|localServices\.handle/);
  assert.ok(gate > 0 && gate < firstRoute, 'the boundary runs before the first route');
  assert.equal((src.match(/createServer\(/g) ?? []).length, 1, 'one launcher server');
  assert.match(src, /createServer\(\(req, res\) => \{ answer\(req, res\)\.catch\(/, 'and that handler is the only one it has, its failures caught');
  assert.match(src, /server\.listen\(LISTEN_PORT, '127\.0\.0\.1'/, 'loopback bind unchanged'); assert.match(src, /const LAUNCHER_PORT = 8890;/);
  assert.ok(isLauncherUrl('/launcher/status', 'http://localhost:5173/')); assert.ok(isLauncherUrl('http://localhost:5173/launcher/x', 'http://localhost:5173/'));
  assert.ok(!isLauncherUrl('https://api.openai.com/launcher/x', 'http://localhost:5173/'), 'never to another host');
  assert.ok(!isLauncherUrl('/launcherx', 'http://localhost:5173/'));
  assert.match(readFileSync('src/main.tsx', 'utf8'), /installLauncherCredential\(\)/);
  // Pure decisions (no server): the same rules.
  assert.equal(ingressDecision({ method: 'GET', headers: { host: '127.0.0.1:8890', 'x-locai-client': 'locai-app' } }, { port: 8890 }).ok, true);
  assert.equal(ingressDecision({ method: 'GET', headers: { host: '127.0.0.1:8890', 'x-locai-client': 'locai-app', 'tailscale-user-login': 'a@b' } }, { port: 8890 }).reason, 'forwarded');
  assert.equal(benchInputPath(process.cwd(), '/etc/passwd').ok, false);
});

finishEvidenceSuite('v6.8.6.3 Stage 2 Gate D0 — launcher ingress boundary (real launcher process on Linux; Tailscale Serve presentation not claimed)');
