// v6.8.5 M10 — speed pass: end-to-end turns per local option through the real session controller, speech adapter,
// launcher speech routes (LocAI Voice twin) and the launcher's benchmark store; cold and warm timings from the
// session's own events; the first complete run per option and macOS build is the baseline; a slower run is flagged;
// the owner can mark a baseline; a failed option is stored as failed. Fixture brains with fixed delays, so the
// timings are the harness's, not a model's. $0, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import { createAppleSpeechAdapter, launcherSpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { PERF_PROMPTS, PERF_METRICS, baselineFor, comparePerf, markPerfBaseline, perfRuns, runPerfMode, type PerfMode } from '../../src/utils/tai/perf/harness';
import type { TaiResponder } from '../../src/utils/tai/responder';
import type { TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { checksForLoop, runCheck } from '../../src/utils/tai/acceptance';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const realFetch = globalThis.fetch;
const env: Record<string, string> = { LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TAI_TELEMETRY_DIR: mkdtempSync(join(tmpdir(), 'locai-perf-telemetry-')) };
const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k] });
const server = createServer(async (req, res) => {
  const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
  if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
});
await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
setNativeTransportForTests(localFetch); setTelemetryTransportForTests(localFetch);

/** A streaming brain that waits `delayMs` before its first words. */
const brain = (delayMs: number): TaiResponder => ({ source: 'qwen-local', label: 'timed fixture', streaming: true, model: { requested: 'fixture', resolved: 'fixture' },
  async respond(text, ctx) { await new Promise(r => setTimeout(r, delayMs)); const a = `Short answer about ${text.split(' ').slice(0, 3).join(' ')}.`; ctx.onText?.(a); return a; } });
const controllerWith = (delayMs: number) => (observe: (e: TaiSessionEvent) => void) => new TaiSessionController({ observe,
  adapters: Object.fromEntries((['qwen-apple', 'apple-intelligence', 'qwen-local'] as PerfMode[]).map(m => [m, () => createAppleSpeechAdapter({ mode: m, allowFixtureSpeech: true, bridge: launcherSpeechBridge(localFetch), responder: brain(delayMs), speechTimeoutMs: 8000 })])) }) as never;

try {
  await provesAsync({ claim: ['v685.perf_harness'], id: 'v685.m10.speed_pass_times_whole_turns_and_stores_them', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'runPerfMode → TaiSessionController.start/say → appleSpeechAdapter → /tai/speech/* → fixture LocAI Voice; observe events → metrics → putBenchRun(kind perf) → telemetry store' }, async () => {
    const run = await runPerfMode('qwen-local', { createController: controllerWith(120), qwenLoaded: async () => true });
    assert.equal(run.status, 'complete', run.error);
    assert.equal(run.result.cases.length, PERF_PROMPTS.length);
    assert.deepEqual(run.result.cases.map(c => c.cold), [true, false, false, false], 'the first turn is cold');
    assert.ok(run.result.cases.every(c => c.ok && c.delivery === 'heard'));
    for (const c of run.result.cases) { assert.ok(c.firstTextMs! >= 110, `waited for the brain (${c.firstTextMs})`); assert.ok(c.firstAudioMs! >= c.firstTextMs! && c.turnMs! >= c.firstAudioMs!, 'text, then audio, then the end'); }
    const m = run.result.metrics;
    for (const k of PERF_METRICS) assert.ok(k in m, k);
    assert.equal(m['cold.turnMs'].n, 1); assert.equal(m['warm.turnMs'].n, 3); assert.ok(m.connectMs.value! >= 0);
    assert.ok(run.result.notes.some(n => /already loaded/.test(n)), 'cold is labelled with whether the model was loaded');
    assert.ok(run.fingerprint?.macOS, 'stored with the environment fingerprint');
    const stored = await perfRuns();
    assert.ok(stored.some(r => r.id === run.id && r.kind === 'perf'), 'the launcher store kept it');
  });

  await provesAsync({ claim: ['v685.perf_harness'], id: 'v685.m10.baseline_and_regression_flags', evidence: ['production-behavior'], sourceRef: 'baselineFor (first complete run per option and macOS build, or the owner-marked one) → comparePerf (25 % and 150 ms slower = regressed)' }, async () => {
    const first = (await perfRuns()).filter(r => r.suiteId === 'perf-qwen-local').sort((a, b) => a.at - b.at)[0];
    const slow = await runPerfMode('qwen-local', { createController: controllerWith(600), qwenLoaded: async () => true });
    let runs = await perfRuns();
    const build = slow.fingerprint?.macOS.build ?? null;
    assert.equal(baselineFor(runs, 'qwen-local', build)?.id, first.id, `the first complete run is the baseline: ${JSON.stringify(runs.map(r => [r.id, r.at, r.status, r.fingerprint?.macOS.build, r.baseline]))} build=${build}`);
    const flags = comparePerf(slow, baselineFor(runs, 'qwen-local', build));
    assert.equal(flags.find(f => f.metric === 'warm.firstTextMs')!.verdict, 'regressed', JSON.stringify(flags));
    assert.equal(flags.find(f => f.metric === 'cold.firstTextMs')!.verdict, 'regressed');
    assert.equal(comparePerf(first, baselineFor(runs, 'qwen-local', build)).every(f => f.verdict === 'not-comparable'), true, 'the baseline is not compared with itself');
    // The owner marks the slow run as the baseline: the first run now reads as faster.
    await markPerfBaseline(slow);
    runs = await perfRuns();
    assert.equal(baselineFor(runs, 'qwen-local', build)?.id, slow.id);
    assert.equal(comparePerf(first, baselineFor(runs, 'qwen-local', build)).find(f => f.metric === 'warm.firstTextMs')!.verdict, 'improved');
    // Another macOS build has no baseline yet.
    assert.equal(baselineFor(runs, 'qwen-local', 'some-other-build'), null);
  });

  await provesAsync({ claim: ['v685.perf_harness'], id: 'v685.m10.failed_option_is_recorded_not_hidden', evidence: ['production-behavior'], sourceRef: 'runPerfMode: start failure → status failed with the reason, stored' }, async () => {
    const run = await runPerfMode('apple-intelligence', { createController: (observe) => new TaiSessionController({ observe, adapters: {} }) as never });
    assert.equal(run.status, 'failed'); assert.match(run.error ?? '', /adapter|connect/i);
    assert.ok((await perfRuns()).some(r => r.id === run.id && r.status === 'failed'));
  });
  await provesAsync({ claim: ['v685.perf_harness', 'v685.acceptance_report'], id: 'v685.m10.final_check_reads_baselines', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'acceptance perf-baselines (Final) → perfRuns → baselineFor/comparePerf; never starts a run' }, async () => {
    const check = checksForLoop('Final').find(c => c.id === 'perf-baselines')!;
    assert.ok(checksForLoop('Final').some(c => c.id === 'handoff-review'));
    let rec = await runCheck(check);
    assert.equal(rec.status, 'needs-owner', rec.detail); assert.match(rec.detail, /no speed baseline .* for qwen-apple, apple-intelligence/);
    for (const m of ['qwen-apple', 'apple-intelligence'] as const) assert.equal((await runPerfMode(m, { createController: controllerWith(120), qwenLoaded: async () => false })).status, 'complete');
    rec = await runCheck(check);
    assert.equal(rec.status, 'pass', rec.detail);
    // The owner's baseline for the control is the fast first run again; its latest (slow) run is now flagged.
    const control = (await perfRuns()).filter(r => r.suiteId === 'perf-qwen-local' && r.status === 'complete').sort((a, b) => a.at - b.at);
    await markPerfBaseline(control[0]);
    await runPerfMode('qwen-local', { createController: controllerWith(600), qwenLoaded: async () => true });
    rec = await runCheck(check);
    assert.equal(rec.status, 'fail', rec.detail); assert.match(rec.detail, /Slower than its baseline: qwen-local \(.*warm\.firstTextMs/);
  });
} finally { setNativeTransportForTests(null); setTelemetryTransportForTests(null); await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r())); }

finishEvidenceSuite('v6.8.5 M10 speed pass: whole turns per option, baselines, regression flags');
