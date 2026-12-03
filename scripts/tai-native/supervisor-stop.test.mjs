// v6.8.8.5 session 3 (Gate U): an app stopped while it is still starting. Before, stop() only marked it stopped: the process
// LocAI had started lived on, connected a moment later with its valid token, and shutdown() then waited for that connection
// for ever (the flaky tests/mounted-ui/v6862-capability-surfaces.tsx, about 1 run in 8). Now stop() during launching withdraws
// the launch token (a late hello is refused), ends the process LocAI started, rejects the waiters, and shutdown() resolves. $0, no Mac.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { connect } from 'node:net';
import { readFileSync } from 'node:fs';
import { createNativeSupervisor, encodeFrame, PROTOCOL } from './supervisor.mjs';

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const until = async (pred, label, ms = 3000) => { const t0 = Date.now(); while (!pred()) { if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${label}`); await new Promise((r) => setTimeout(r, 10)); } };

test('stop() while an app is launching ends its process, refuses its late hello, and shutdown() resolves', async () => {
  let child = null, launched = null;
  const sup = createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', platform: 'linux', helloTimeoutMs: 60000,
    launchImpl: async (_app, ctx) => { child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' }); launched = ctx; return { childPid: child.pid }; } });
  try {
    const ensured = sup.ensure('voice').then(() => 'ready', (e) => e.code ?? e.message);
    await until(() => launched && sup.status().apps.voice.state === 'launching' && child, 'voice to be launching with its process started');
    const token = readFileSync(launched.tokenFile, 'utf8');
    const pid = child.pid;
    assert.ok(alive(pid), 'the process LocAI started is running');
    await sup.stop('voice');
    assert.equal(sup.status().apps.voice.state, 'stopped');
    assert.equal(await Promise.race([ensured, new Promise((r) => setTimeout(() => r('still waiting'), 3000))]), 'stopped', 'whoever waited for the app is told it was stopped');
    await until(() => !alive(pid), 'the process LocAI started to end');
    /* The app connects late with the token it was given: it is refused, and the app stays stopped. */
    const sock = connect(launched.socket);
    const closed = new Promise((r) => sock.once('close', r));
    sock.on('error', () => {}); let said = ''; sock.on('data', (d) => { said += String(d); });   // reading lets the refusal's end arrive
    await new Promise((r) => sock.once('connect', r));
    sock.write(encodeFrame({ t: 'hello', app: 'voice', protocol: PROTOCOL, token, pid: 1 }));
    await Promise.race([closed, new Promise((_, rej) => setTimeout(() => rej(new Error('the late hello was not refused (the connection stayed open)')), 3000))]);
    assert.match(said, /"code":"unauthorized"/, 'it is told why');
    assert.equal(sup.status().apps.voice.state, 'stopped', 'a late hello does not bring a stopped app back');
    const done = await Promise.race([sup.shutdown().then(() => 'done'), new Promise((r) => setTimeout(() => r('hung'), 5000))]);
    assert.equal(done, 'done', 'shutdown() resolves');
  } finally { try { if (child) child.kill('SIGKILL'); } catch { /* gone */ } await Promise.race([sup.shutdown(), new Promise((r) => setTimeout(r, 2000))]); }
});
