// v6.8.5 M1 — native broker protocol conformance and supervision, against the fixture broker (no Mac).
// Frame cap, cancel, error codes, version mismatch and bad tokens fail closed, deadlines, heartbeat loss,
// restart with backoff and the restart limit. $0: no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createNativeSupervisor, createFrameReader, encodeFrame, makeSocketDir, MAX_FRAME, SOCKET_PATH_LIMIT, PROTOCOL } from '../../scripts/tai-native/supervisor.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const selfRoot = process.cwd();
const fast = { initialMs: 50, maxMs: 200, resetAfterMs: 60000, maxRestarts: 3, windowMs: 60000 };
const sup = (extra: Record<string, unknown> = {}) => createNativeSupervisor({ selfRoot, mode: 'fixture', backoff: fast, helloTimeoutMs: 4000, ...extra });
const waitFor = async (pred: () => boolean, label: string, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { if (pred()) return; await new Promise(r => setTimeout(r, 20)); } throw new Error(`timed out: ${label}`); };

await provesAsync({ claim: ['v685.broker_protocol'], id: 'v685.m1.frame_reader_caps_and_splits', evidence: 'production-behavior', sourceRef: 'supervisor.mjs createFrameReader/encodeFrame' }, async () => {
  const got: unknown[] = []; let over = 0, bad = 0;
  const read = createFrameReader(64, (f: unknown) => got.push(f), (n: number) => { over = n; }, () => { bad++; });
  read(Buffer.from('{"a":1}\n{"b"')); read(Buffer.from(':2}\nnot json\n\n'));
  assert.deepEqual(got, [{ a: 1 }, { b: 2 }]); assert.equal(bad, 1);
  read(Buffer.from('x'.repeat(80) + '\n')); assert.ok(over > 64, 'an over-cap frame is refused'); read(Buffer.from('{"c":3}\n')); assert.equal(got.length, 2, 'the reader stays closed after overflow');
  assert.throws(() => encodeFrame({ big: 'x'.repeat(MAX_FRAME) }), (e: any) => e.code === 'frame-too-large');
  const dir = makeSocketDir(); assert.ok(join(dir, 'b.sock').length < SOCKET_PATH_LIMIT); assert.equal(statSync(dir).mode & 0o777, 0o700);
});

await provesAsync({ claim: ['v685.broker_protocol'], id: 'v685.m1.handshake_capabilities_and_receipts', evidence: 'production-behavior', sourceRef: 'supervisor ↔ fixture-broker over a real Unix socket: token, hello, welcome, capabilities, invoke → result with receipt' }, async () => {
  const s = sup();
  try {
    const st = await s.ensure('senses');
    assert.equal(st.state, 'ready'); assert.ok(st.pid); assert.equal(st.hello.os.build, 'FIXTURE');
    assert.deepEqual(st.manifest.map((m: any) => m.id), ['system', 'appleModel', 'imageSource', 'vision', 'language', 'calendar', 'spotlight', 'shortcuts', 'volume', 'handPose', 'objectLift', 'contacts', 'privateCloud', 'notify', 'reminders', 'mail', 'apps', 'media', 'hands', 'handsExecutor']);   // v6.8.8.6 V3: notify (probe-only twin); session 2 Gate B: reminders (the fixture serves senses.reminders); v6.8.6.6: volume, handPose (Desk Lab), contacts // M6 senses; v6.8.6 Gate A shortcuts; v6.8.8.8 s9: hands, handsExecutor (v6.8.8.9 s1 0.5)
    assert.deepEqual(readdirSync(s.socketDir()).filter(f => f.endsWith('.token')), [], 'the one-time token file is deleted after the handshake');
    assert.equal(statSync(join(s.socketDir(), 'b.sock')).mode & 0o777, 0o600);
    const r = await s.invoke('senses', 'system', 'ping', {}, { consentRef: 'consent-test-1' });
    assert.equal(r.result.pong, true);
    for (const k of ['callId', 'module', 'op', 'startedAt', 'endedAt', 'ms', 'osBuild', 'resultClass', 'consentRef', 'metering']) assert.ok(k in r.receipt, `receipt has ${k}`);
    assert.equal(r.receipt.consentRef, 'consent-test-1'); assert.equal(r.receipt.metering, 'not-metered'); assert.equal(r.receipt.resultClass, 'ok');
    assert.equal(s.receipts().length, 1);
    const v = await s.ensure('voice'); assert.deepEqual(v.manifest.map((m: any) => m.id).sort(), ['system', 'voice']);
  } finally { await s.shutdown(); }
});

await provesAsync({ claim: ['v685.broker_protocol'], id: 'v685.m1.error_codes_cancel_and_deadline', evidence: 'production-behavior', sourceRef: 'unknown-module/unknown-op/args-too-large/invalid identifiers; AbortSignal cancel reaches the app; deadline cancels in the app with its own receipt' }, async () => {
  const s = sup();
  try {
    await s.ensure('senses');
    await assert.rejects(() => s.invoke('senses', 'camera', 'still'), (e: any) => e.code === 'unknown-module' && e.receipt.resultClass === 'unavailable');
    await assert.rejects(() => s.invoke('senses', 'system', 'format-disk'), (e: any) => e.code === 'unknown-op' && e.receipt.resultClass === 'invalid');
    await assert.rejects(() => s.invoke('senses', 'system', 'echo', { value: 'x'.repeat(300 * 1024) }), (e: any) => e.code === 'args-too-large');
    await assert.rejects(() => s.invoke('senses', '../etc', 'x'), (e: any) => e.code === 'invalid');
    const ac = new AbortController(); const t = Date.now();
    const p = s.invoke('senses', 'system', 'wait', { ms: 3000 }, { signal: ac.signal }); setTimeout(() => ac.abort(), 30);
    await assert.rejects(() => p, (e: any) => e.code === 'cancelled'); assert.ok(Date.now() - t < 1000, 'cancel does not wait for the work');
    await assert.rejects(() => s.invoke('senses', 'system', 'wait', { ms: 3000 }, { deadlineMs: 100 }), (e: any) => e.code === 'deadline' && e.receipt.resultClass === 'deadline' && e.receipt.writtenBy === undefined, 'the app itself cancels at the deadline');
    const ok = await s.invoke('senses', 'system', 'wait', { ms: 20 }); assert.equal(ok.result.waitedMs, 20, 'the app keeps serving after cancels');
    assert.ok(s.receipts().some((r: any) => r.resultClass === 'cancelled'), 'a cancel leaves a receipt');
  } finally { await s.shutdown(); }
});

await provesAsync({ claim: ['v685.broker_protocol', 'v685.broker_supervision'], id: 'v685.m1.version_mismatch_and_bad_token_fail_closed', evidence: 'production-behavior', sourceRef: 'fixture broker --behave old-protocol / bad-token: supervisor refuses, marks failed, never retries silently' }, async () => {
  const old = sup({ fixtureArgs: ['--behave', 'old-protocol'] });
  try {
    await assert.rejects(() => old.ensure('senses'), (e: any) => e.code === 'version-mismatch');
    const st = old.status().apps.senses; assert.equal(st.state, 'failed'); assert.match(st.lastError, /Protocol version mismatch/); assert.equal(st.restarts, 0, 'no silent retry');
    await assert.rejects(() => old.invoke('senses', 'system', 'ping'), 'calls refuse while the app is version-mismatched');
  } finally { await old.shutdown(); }
  const forged = sup({ fixtureArgs: ['--behave', 'bad-token'], helloTimeoutMs: 600, backoff: { ...fast, maxRestarts: 1 } });
  try {
    await assert.rejects(() => forged.ensure('senses'), (e: any) => e.code === 'launch-timeout');
    assert.notEqual(forged.status().apps.senses.state, 'ready', 'an app with the wrong token is never treated as connected');
  } finally { await forged.shutdown(); }
  assert.equal(PROTOCOL, 'locai-broker/1');
});

await provesAsync({ claim: ['v685.broker_supervision'], id: 'v685.m1.crash_restart_backoff_and_limit', evidence: 'production-behavior', sourceRef: 'SIGKILL of the app → in-flight calls fail with receipts → restart with doubling backoff → restart limit marks failed' }, async () => {
  const s = sup();
  try {
    await s.ensure('senses');
    const pid1 = s.status().apps.senses.pid;
    const pending = s.invoke('senses', 'system', 'wait', { ms: 3000 });
    s.killForTest('senses');
    await assert.rejects(() => pending, (e: any) => e.code === 'broker-exited' && e.receipt.writtenBy === 'launcher');
    await waitFor(() => s.status().apps.senses.state === 'ready' && s.status().apps.senses.pid !== pid1, 'restart after crash');
    assert.equal(s.status().apps.senses.restarts, 1); assert.equal(s.status().apps.senses.nextBackoffMs, 100, 'backoff doubles');
    for (let i = 0; i < 3; i++) { const pid = s.status().apps.senses.pid; s.killForTest('senses'); await waitFor(() => (s.status().apps.senses.state === 'ready' && s.status().apps.senses.pid !== pid) || s.status().apps.senses.state === 'failed', `crash ${i}`); }
    assert.equal(s.status().apps.senses.state, 'failed', 'a crash loop stops at the restart limit'); assert.match(s.status().apps.senses.lastError, /Stopped restarting after 3 restarts/);
    await s.ensure('senses'); assert.equal(s.status().apps.senses.state, 'ready', 'an explicit start after failure is allowed and resets the window');
  } finally { await s.shutdown(); }
});

await provesAsync({ claim: ['v685.broker_supervision'], id: 'v685.m1.heartbeat_loss_and_oversize_frame_restart', evidence: 'production-behavior', sourceRef: 'fixture --behave no-pong: missed heartbeats → kill and restart; --behave huge-frame-on-echo: >1 MiB inbound frame closes the connection' }, async () => {
  const silent = sup({ fixtureArgs: ['--behave', 'no-pong'], heartbeatMs: 50, heartbeatTimeoutMs: 250, silenceKillMs: 300 });   // s7 V1: only silenceKillMs ends an app
  try {
    await silent.ensure('senses'); const pid = silent.status().apps.senses.pid;
    await waitFor(() => silent.status().apps.senses.pid !== pid && silent.status().apps.senses.restarts >= 1, 'heartbeat restart', 4000);
    assert.match(String(silent.status().apps.senses.lastError ?? ''), /heartbeat/i);
  } finally { await silent.shutdown(); }
  const huge = sup({ fixtureArgs: ['--behave', 'huge-frame-on-echo'] });
  try {
    await huge.ensure('senses');
    await assert.rejects(() => huge.invoke('senses', 'system', 'echo', { value: 1 }), (e: any) => e.code === 'broker-exited');
    await waitFor(() => huge.status().apps.senses.restarts >= 1, 'restart after oversize frame');
  } finally { await huge.shutdown(); }
});

await provesAsync({ claim: ['v685.broker_protocol'], id: 'v685.m1.bounded_in_flight', evidence: 'production-behavior', sourceRef: 'MAX_IN_FLIGHT 32 per app: the 33rd concurrent call is refused as busy' }, async () => {
  const s = sup();
  try {
    await s.ensure('senses');
    const many = Array.from({ length: 32 }, () => s.invoke('senses', 'system', 'wait', { ms: 300 }));
    await assert.rejects(() => s.invoke('senses', 'system', 'ping'), (e: any) => e.code === 'busy');
    const done = await Promise.all(many); assert.equal(done.length, 32);
  } finally { await s.shutdown(); }
});

finishEvidenceSuite('v6.8.5 M1 native broker protocol and supervision (fixture broker)');
