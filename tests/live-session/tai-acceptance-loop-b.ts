// v6.8.5 Loop B — the Acceptance checks the owner runs after M3–M5: Apple model (readiness, typed decision, streamed
// answer, cancel), telemetry (last record has fingerprint and stage timings; export opens), the benchmark baseline
// for this macOS build, and the owner-observed natural barge-in. Real launcher routes, fixture broker; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { createNativeServices } from '../../scripts/tai-native/services.mjs';
import { setNativeTransportForTests, nativeInvoke, nativeStatus } from '../../src/utils/tai/nativeClient';
import { setTelemetryTransportForTests, queueTurnRecord, flushTelemetry } from '../../src/utils/tai/telemetry/client';
import { resetFingerprintCacheForTests } from '../../src/utils/tai/telemetry/fingerprint';
import { checksForLoop, runCheck, buildAcceptanceReport, applyOwnerAnswer, type CheckRecord } from '../../src/utils/tai/acceptance';
import { SUITES, runSuite } from '../../src/utils/tai/bench/runner';
import type { TaiTurnRecord } from '../../src/utils/tai/telemetry/types';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const env = (extra: Record<string, string> = {}) => (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_TELEMETRY_DIR: mkdtempSync(join(tmpdir(), 'locai-loopb-')), ...extra } as Record<string, string>)[k];
async function launcher(fixtureArgs: string[]) {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: env(), platform: 'linux' });
  const native = createNativeServices({ selfRoot: process.cwd(), envValue: env(), platform: 'linux', supervisorOptions: { fixtureArgs } });
  const server = createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    const handled = url.pathname.startsWith('/tai/native/') ? await native.handle(url, req, json, res) : await tai.handle(url, req, json, res);
    if (!handled) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  const f = ((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
  setNativeTransportForTests(f); setTelemetryTransportForTests(f); resetFingerprintCacheForTests();
  return { close: async () => { setNativeTransportForTests(null); setTelemetryTransportForTests(null); await native.shutdown(); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
const check = (id: string) => checksForLoop('B').find(c => c.id === id)!;
const turn = (id: string, at: number, fingerprintId: string | null): TaiTurnRecord => ({ schema: 'locai-tai-turn/1', turnId: id, sessionId: 's', mode: 'qwen-apple', at, fingerprintId, stages: { transcriptFinal: at, routeEnd: at + 120, firstAudioOut: at + 700, turnEnd: at + 1500 }, route: { tier: 'apple-model', intent: 'math' }, answeredBy: 'apple', assists: [], apple: null, qwen: null, outcome: { reaskedWithin30s: false, ownerCorrection: false, ownerRating: null, cancelledByBargeIn: false, delivery: 'heard', endedBy: null }, resources: null, text: { prompt: 'PRIVATE owner words', response: 'PRIVATE reply' } });

await provesAsync({ claim: ['v685.acceptance_report', 'v685.apple_brain', 'v685.telemetry_record', 'v685.benchmarks'], id: 'v685.loop_b.acceptance_checks', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'acceptance.ts Loop B checks → nativeClient/telemetry client → launcher routes → fixture broker (apple-slow) and node:sqlite store' }, async () => {
  assert.deepEqual(checksForLoop('B').map(c => c.id), ['apple-model', 'telemetry', 'benchmark-baseline', 'natural-barge-in']);
  assert.deepEqual(checksForLoop('A').map(c => c.id), ['broker-supervision', 'voice-identity', 'voice-speak', 'voice-interrupt', 'stall-monitor'], 'Loop A checks unchanged');
  const l = await launcher(['--behave', 'apple-slow']);
  const records: CheckRecord[] = [];
  try {
    const apple = await runCheck(check('apple-model')); records.push(apple);
    assert.equal(apple.status, 'pass', apple.detail);
    assert.equal(apple.metrics!.cancelConfirmed, true); assert.equal(apple.metrics!.intent, 'math'); assert.ok(Number(apple.metrics!.chunks) >= 2);
    assert.match(apple.detail, /typed decision "math".*streamed pieces.*cancel confirmed/);

    const none = await runCheck(check('telemetry'));
    // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
    assert.equal(none.status, 'fail'); assert.match(none.detail, /No TIA turn has been recorded yet/);
    queueTurnRecord(turn('no-fp', Date.now(), null)); await flushTelemetry();
    assert.match((await runCheck(check('telemetry'))).detail, /no environment fingerprint/);
    queueTurnRecord(turn('ok', Date.now() + 10, 'fp-1')); await flushTelemetry();
    const tel = await runCheck(check('telemetry')); records.push(tel);
    assert.equal(tel.status, 'pass', tel.detail); assert.equal(tel.metrics!.stages, 4); assert.equal(tel.metrics!.exportRows, 2);

    const noBench = await runCheck(check('benchmark-baseline'));
    assert.equal(noBench.status, 'fail'); assert.match(noBench.detail, /No completed benchmark run for macOS FIXTURE/);
    const run = await runSuite(SUITES.find(s => s.id === 'typed-output')!, {}); assert.equal(run.status, 'complete', run.error);
    const bench = await runCheck(check('benchmark-baseline')); records.push(bench);
    assert.equal(bench.status, 'needs-owner'); assert.match(bench.detail, /1 completed run\(s\) for macOS FIXTURE: typed-output/); assert.match(bench.ownerQuestion!, /Export benchmark record/);

    const voiceDown = await runCheck(check('natural-barge-in'));
    // Gate B: a stopped LocAI Voice is a missing precondition, not a barge-in result, and cannot be answered into a pass.
    assert.equal(voiceDown.status, 'needs-owner'); assert.match(voiceDown.detail, /^Not checked: LocAI Voice is stopped/); assert.equal(voiceDown.ownerQuestion, undefined);
    assert.equal(applyOwnerAnswer(voiceDown, 'yes').status, 'needs-owner');
    await nativeInvoke('voice', 'system', 'ping', {}, { deadlineMs: 15000 });
    const barge = await runCheck(check('natural-barge-in')); records.push(barge);
    assert.equal(barge.status, 'needs-owner'); assert.match(barge.ownerQuestion!, /interrupted when you spoke/);

    const report = buildAcceptanceReport(records, await nativeStatus());
    assert.deepEqual(report.summary, { 'not-run': 0, running: 0, pass: 2, fail: 0, 'needs-owner': 2, 'not-applicable': 0 });
    assert.doesNotMatch(JSON.stringify(report), /PRIVATE/, 'the report holds no transcript text');
  } finally { await l.close(); }

  const off = await launcher(['--behave', 'apple-off']);
  try {
    const r = await runCheck(check('apple-model'));
    assert.equal(r.status, 'fail'); assert.match(r.detail, /not ready: apple-intelligence-off \(Apple Intelligence is turned off/);
  } finally { await off.close(); }
});

finishEvidenceSuite('v6.8.5 Loop B acceptance checks (fixture broker)');
