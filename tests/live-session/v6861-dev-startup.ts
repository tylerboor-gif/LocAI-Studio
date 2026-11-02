import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const repo = resolve('.');
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));
async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  await new Promise<void>((r, reject) => server.close(e => e ? reject(e) : r()));
  return port;
}

// Execute the actual npm dev command, launcher, local-service dynamic import,
// native build coordinator, HTTP routes and Vite process. Only the Mac platform,
// import delay and compiler result are supplied by a child-only module hook.
for (const outcome of ['success', 'failed-report', 'rejected-build']) {
  await provesAsync({ claim: ['v6861.tts_host'], id: `v6861.dev_startup.${outcome}`, evidence: 'production-behavior', sourceRef: 'npm run dev → dev-local → createLocalServices → native.build; simulated Mac compiler, real HTTP/Vite' }, async () => {
    const root = mkdtempSync(join(tmpdir(), 'locai-dev-startup-'));
    const port = await freePort();
    writeFileSync(join(root, 'package.json'), JSON.stringify({ private: true, type: 'module', scripts: { dev: `node ${JSON.stringify(join(repo, 'scripts/dev-local.mjs'))}` } }));
    writeFileSync(join(root, 'index.html'), '<!doctype html><title>Launcher regression</title>');
    symlinkSync(join(repo, 'node_modules'), join(root, 'node_modules'), 'dir');
    symlinkSync(join(repo, 'scripts'), join(root, 'scripts'), 'dir');
    const preload = join(root, 'startup-hook.mjs');
    writeFileSync(preload, `
import { registerHooks } from 'node:module';
if (process.argv[1]?.endsWith('/scripts/dev-local.mjs')) {
  Object.defineProperty(process, 'platform', { value: 'darwin' });
  registerHooks({ load(url, context, nextLoad) {
    const result = nextLoad(url, context);
    if (url.endsWith('/scripts/dev-local.mjs')) return { ...result, source: String(result.source).replace('const LAUNCHER_PORT = 8890;', 'const LAUNCHER_PORT = ${port};') };
    if (url.endsWith('/scripts/locai-tai-services.mjs')) return { ...result, source: 'await new Promise(r => setTimeout(r, 450)); console.log("REGRESSION_TAI_IMPORTED");\\n' + String(result.source) };
    if (url.endsWith('/scripts/tai-native/build.mjs')) return { ...result, source: String(result.source).replace('export async function buildNative(', 'async function originalBuildNative(') + ${JSON.stringify(`
export async function buildNative() {
  console.log('REGRESSION_BUILD');
  await new Promise(r => setTimeout(r, 100));
  ${outcome === 'rejected-build' ? "throw new Error('regression compiler rejection');" : outcome === 'failed-report' ? "return { ok: false, apps: { voice: { error: 'regression compiler failure' } } };" : "return { ok: true, apps: { voice: { skipped: true }, senses: { skipped: true } } };"}
}
`)} };
    return result;
  }});
}
`);
    let output = '', exited = false;
    // v6.8.6.2 recovery: phase timeline so a failure names the phase (spawn → TAI import → build → launcher/Vite ready → status request).
    const t0 = Date.now(), marks: Record<string, number> = {};
    const mark = (k: string) => { if (!(k in marks)) marks[k] = Date.now() - t0; };
    const timeline = () => JSON.stringify({ marks, exited });
    const child = spawn('npm', ['run', 'dev'], { cwd: root, detached: true, env: { ...process.env, NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`, AUTOSTART: 'none', LOCAI_TAI_NATIVE_FIXTURE: '0', LOCAI_TAI_SPEECH_FIXTURE: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
    const onData = (b: unknown) => { output += String(b); for (const [k, re] of [['launcher_listening', /\[launcher\] listening/], ['tai_imported', /REGRESSION_TAI_IMPORTED/], ['build_started', /REGRESSION_BUILD/], ['native_done', /Native components ready|Native startup build failed:/], ['vite_ready', /VITE.*ready in/]] as const) if (re.test(output)) mark(k); };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    const closed = new Promise<void>(r => child.on('close', () => { exited = true; r(); }));
    try {
      const deadline = Date.now() + 20000;
      const expected = outcome === 'success' ? 'Native components ready' : 'Native startup build failed:';
      while (!exited && Date.now() < deadline && !(output.includes(expected) && /VITE.*ready in/.test(output))) await pause(40);
      assert.equal(exited, false, output);
      assert.ok(output.includes(expected) && /VITE.*ready in/.test(output), output);
      assert.ok(output.indexOf('REGRESSION_TAI_IMPORTED') < output.indexOf('REGRESSION_BUILD'), output);
      assert.equal(output.match(/REGRESSION_BUILD/g)?.length, 1, 'single coordinated startup build');
      assert.doesNotMatch(output, /Cannot read properties of null|UnhandledPromiseRejection/);
      if (outcome !== 'success') {
        assert.ok(output.includes(outcome === 'failed-report' ? 'regression compiler failure' : 'regression compiler rejection'), output);
        assert.ok(!output.includes('Native components ready'), output);
      }
      // Bounded, condition-based wait for the route itself: each attempt keeps the 5 s request budget; the
      // route may take several attempts only while the launcher event loop is still busy with startup work.
      // A dead/hung route still fails (deadline), and the failure carries the attempt log and phase timeline.
      const attempts: string[] = [];
      let response: Response | undefined;
      const statusDeadline = Date.now() + 20000;
      while (!response && Date.now() < statusDeadline && !exited) {
        const a0 = Date.now();
        try {
          response = await fetch(`http://127.0.0.1:${port}/tai/native/status`, { headers: { 'X-LocAI-Client': 'locai-app' }, signal: AbortSignal.timeout(5000) });
          attempts.push(`ok ${Date.now() - a0} ms`);
        } catch (e) {
          attempts.push(`${(e as Error).name} after ${Date.now() - a0} ms`);
          await pause(250);
        }
      }
      mark('status_response');
      assert.ok(response, `native status request never answered (phase: status HTTP request after readiness). attempts=${attempts.join('; ')} timeline=${timeline()}\n${output}`);
      console.log(`dev-startup[${outcome}] status attempts: ${attempts.join('; ')} · timeline ${timeline()}`);
      assert.equal(response.status, 200);
      const status = await response.json();
      assert.equal(status.lastBuild.ok, outcome === 'success');
      assert.equal(status.building, false);
      if (outcome === 'success') assert.equal(status.lastBuild.apps.voice.skipped, true);
      // An actual Vite server reached its ready state while TAI imported asynchronously.
    } finally {
      try { process.kill(-child.pid!, 'SIGTERM'); } catch { /* exited */ }
      await Promise.race([closed, pause(3000)]);
      try { process.kill(-child.pid!, 'SIGKILL'); } catch { /* gone */ }
      rmSync(root, { recursive: true, force: true });
    }
  });
}
finishEvidenceSuite('v6861-dev-startup');
