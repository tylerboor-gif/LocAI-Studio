// v6.8.6.3 Gate S (Stage 1) — DRY RUN of every smoke check against the fixture launcher (§0.3 lesson 2), before the owner
// runs them on the Mac. The full stack: the real TaiSessionController → the real speech adapter (fixture LocAI Voice) → the
// real hybrid brain (the real Apple brain on the fixture appleModel, the real Qwen responder on the production Qwen worker
// with the chunked-prefill fixture) → the real dispatcher, Activity Ledger, consent ledger, Qwen3-TTS fixture. Each check
// must give its honest status here: Pass only on complete data, Blocked when a prerequisite is missing, never Pass on
// partial data. Also: the panel's export contract and the restored machinery (one at a time, dependency blocking). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createAppleSpeechAdapter, launcherSpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createTypedRouter } from '../../src/utils/tai/router/router';
import { createSenseContext } from '../../src/utils/tai/senses/senseContext';
import { withMicChoice } from '../../src/utils/tai/micIntent';
import { withCloudLanes } from '../../src/utils/tai/brains/cloudLane';
import { installCapabilityPhase2 } from '../../src/utils/tai/capabilities/phase2';
import { nativeConsentArm } from '../../src/utils/tai/nativeClient';
import { requestCalendarAccess } from '../../src/utils/tai/senses/calendar';
import { saveVoicePrefs } from '../../src/utils/tai/voicePrefs';
import '../../src/utils/tai/capabilities/bindings';
import { runSmokeCheck, smokeRecord, smokeState, resetSmokeStateForTests, smokeReport, smokeReportProblems, SMOKE_CHECKS, SMOKE_SECTIONS, type SmokeHost, type SmokeResult } from '../../src/utils/tai/v6863Smoke';
import { checkTaiReadiness } from '../../src/utils/tai/taiReadiness';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6863.smoke_panel' };
const root = process.cwd();
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const dir = mkdtempSync(join(tmpdir(), 'locai-v6863-smoke-'));
mkdirSync(join(dir, 'model'));
writeFileSync(join(dir, 'model/config.json'), JSON.stringify({ model_type: 'qwen3_5', text_config: { num_hidden_layers: 32, hidden_size: 2560 }, quantization: { bits: 4, group_size: 64 } }));
const env: Record<string, string> = { LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TTS_FIXTURE: '1', LOCAI_TTS_FIXTURE_BEHAVE: 'all-downloaded',
  LOCAI_TAI_VOICES_DIR: join(dir, 'voices'), LOCAI_QWEN_PYTHON: python, LOCAI_QWEN_MODEL_PATH: join(dir, 'model') };
const children: ReturnType<typeof spawn>[] = [];
const services = createLocalServices({ selfRoot: root, envValue: (k: string) => env[k],
  spawnImpl: (_e: string, _a: string[], o: Parameters<typeof spawn>[2]) => { const c = spawn(python, [join(root, 'tests/support/qwen-worker-prefill-fixture.py')], { ...o, env: { ...(o?.env ?? {}), LOCAI_TEST_PRODUCTION_SHAPED_IDENTITY: '1' } }); children.push(c); return c; } } as never);
const server = createServer(async (req, res) => { const json = (code: number, body: unknown) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); }; if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const realFetch = globalThis.fetch;
const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, base), init)) as typeof fetch;
globalThis.fetch = localFetch;   // every client module (native, activity, TTS readiness, Qwen status) reaches the fixture launcher
const until = async (f: () => boolean | Promise<boolean>, label: string, ms = 30000) => { const end = Date.now() + ms; while (!(await f())) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 50)); } };

const uninstall = installCapabilityPhase2();
const qwen = createQwenResponder({ fetchImpl: localFetch, pollMs: 50 });
const hybrid = createHybridBrain({ qwen, apple: createAppleBrain({ refusalAsReply: false, tools: true }), route: createTypedRouter(), senses: createSenseContext() });
const controller = new TaiSessionController({ adapters: { 'qwen-apple': () => createAppleSpeechAdapter({ mode: 'qwen-apple', allowFixtureSpeech: true, bridge: launcherSpeechBridge(localFetch),
  responder: withMicChoice(withCloudLanes(hybrid, { voice: true })), speechTimeoutMs: 30000 }) } });
controller.subscribe(() => { const s = controller.getSnapshot(); if (s.state === 'error') console.error('fixture-session-error', JSON.stringify(s.error)); });
const host: SmokeHost = { say: t => controller.say(t), session: () => controller.getSnapshot(), holdSpokenInput: on => controller.holdSpokenInput(on), interrupt: () => controller.interrupt('stop-control'),
  readiness: () => checkTaiReadiness({ mode: 'qwen-apple', voiceId: 'qwen:preset:Ryan' }) };   // round 2: the host's one Check Readiness (production launcher calls)
const results: Record<string, SmokeResult> = {};
let lastSeen = '';
const run = async (id: string) => { const r = await runSmokeCheck(id, host); results[id] = r; return r; };

try {
  resetSmokeStateForTests();
  await provesAsync({ ...C, id: 'v6863.smoke.blocked_without_a_session_and_dependencies', evidence: 'production-behavior', sourceRef: 'v6863Smoke.ts modeProblem / dependencyProblem / runSmokeCheck' }, async () => {
    for (const id of ['A.1', 'A.3', 'A2.3', 'A2.4', 'A3.1', 'A4.1', 'B.3', 'B.4', 'B.5', 'R.3']) assert.equal((await run(id)).status, 'Blocked', `${id}: no session → Blocked, never Pass`);
    assert.equal((await run('B.2')).status, 'Blocked', 'B.2 waits for B.1'); assert.match(String(results['B.2'].facts.blocked), /Run B\.1 first/);
    assert.equal((await run('A.2')).status, 'Blocked', 'no Qwen voice chosen');
  });

  // Round 2 (CORR-02): Check Readiness with no session: it prepares, reports per part, and starts nothing conversational.
  await provesAsync({ ...C, id: 'v6863.smoke.r2_readiness_dry_run', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'check R.1 → taiReadiness against the fixture launcher (native apps, Qwen, Apple, TTS readiness, consent)' }, async () => {
    const before = controller.getSnapshot();
    const r1 = await run('R.1');
    assert.ok(['Pass', 'Needs owner look'].includes(r1.status), `${r1.status}: ${JSON.stringify(r1.facts).slice(0, 600)}`);
    assert.equal(r1.facts.sessionUntouched, true); assert.equal(r1.facts.microphoneOnAfter, false);
    assert.equal(controller.getSnapshot(), before, 'no session, no turn, no state change');
    assert.ok((r1.facts.items as Array<{ id: string }>).some(i => i.id === 'microphone'));
    assert.equal((await run('R.2')).status, 'Needs owner look', 'the typed composer is the owner’s check');
  });
  await controller.start('qwen-apple', { voiceId: 'qwen:preset:Ryan', behavior: { version: 1, text: 'Be brief.', hash: 'b' } });
  await until(async () => { const st = await (await localFetch('/launcher/tai/local/status', { headers: { 'X-LocAI-Client': 'locai-app' } })).json(); const snap = controller.getSnapshot(); if (snap.error || st.state === 'failed') throw new Error(`session ${snap.state}: ${snap.error?.reason ?? ''} · qwen ${st.state} ${JSON.stringify(st.lastError)}`); lastSeen = `session ${snap.state} · qwen ${st.state}`; return st.state === 'ready' && ['listening', 'idle'].includes(snap.state) ; }, 'Qwen ready', 60000).catch(e => { throw new Error(`${(e as Error).message} (${lastSeen})`); });

  await provesAsync({ ...C, id: 'v6863.smoke.section_A_dry_run', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'checks A.1–A.3 against the fixture launcher (real controller, adapter, hybrid, Qwen worker)' }, async () => {
    const a1 = await run('A.1');
    assert.equal(a1.status, 'Pass', JSON.stringify(a1.facts).slice(0, 600)); assert.equal(a1.facts.pidBefore, a1.facts.pidAfter); assert.ok((a1.facts.cancelsRecorded as number) > 0);
    saveVoicePrefs({ 'apple-local': 'qwen:preset:Ryan', 'qwen-local': 'qwen:preset:Ryan', 'qwen-apple': 'qwen:preset:Ryan', 'apple-intelligence': 'qwen:preset:Ryan', macgpt: 'qwen:preset:Ryan' });
    const a2 = await run('A.2'); assert.ok(['Needs owner look', 'Fail'].includes(a2.status), a2.status); assert.ok(a2.facts.ownerQuestion);
    const a3 = await run('A.3'); assert.equal(a3.status, 'Pass', JSON.stringify(a3.facts).slice(0, 600));
  });

  await provesAsync({ ...C, id: 'v6863.smoke.section_A2_dry_run', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'checks A2.1–A2.4 (dispatcher queue, Activity recovery, damaged cloud settings, Zero-egress)' }, async () => {
    assert.equal((await run('A2.1')).status, 'Pass');
    const a22 = await run('A2.2'); assert.equal(a22.status, 'Pass', JSON.stringify(a22.facts));
    const before = localStorage.getItem('locai:tai:cloud-lanes:v1');
    const a23 = await run('A2.3'); assert.equal(a23.status, 'Pass', JSON.stringify(a23.facts).slice(0, 600));
    assert.equal(localStorage.getItem('locai:tai:cloud-lanes:v1'), before, 'the owner’s exact cloud settings are untouched (round 2: never written at all)');
    assert.equal(a23.facts.ownerSettingsUntouched, true); assert.deepEqual(a23.facts.cloudTransportAttempts, [], 'no cloud request was even attempted');
    assert.ok((a23.facts.prefsDuring as { unreadable: string | null }).unreadable, 'the damaged record failed closed (in memory)');
    const a24 = await run('A2.4'); assert.equal(a24.status, 'Pass', JSON.stringify(a24.facts).slice(0, 600));
    assert.equal(localStorage.getItem('locai:tai:cloud-lanes:v1'), before); assert.deepEqual(a24.facts.cloudTransportAttempts, []);
  });

  await provesAsync({ ...C, id: 'v6863.smoke.sections_A3_A4_dry_run', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'checks A3.1, A4.1–A4.3 with fixture speech and the fixture Qwen3-TTS voice' }, async () => {
    const a3 = await run('A3.1');
    assert.ok(['Pass', 'Fail'].includes(a3.status), `complete data gives a verdict, not Unknown (${a3.status}: ${JSON.stringify(a3.facts).slice(0, 400)})`);
    assert.ok((a3.facts.judged as Array<{ firstAudioMs: number | null }>).every(j => typeof j.firstAudioMs === 'number'), 'first audio measured on every judged turn');
    // Round 2 (CORR-04): every sample was answered by the brain it measures (small talk and math by Apple's rule, with math
    // offered no tools; the two pinned turns by Qwen), so the timings are valid samples; failures carry a cause category.
    const judged = a3.facts.judged as Array<{ kind: string; valid: boolean; met: boolean; cause: string | null; answeredBy: string }>;
    assert.ok(judged.every(j => j.valid), JSON.stringify(judged));
    assert.ok(judged.every(j => j.met || !!j.cause), 'a missed target names its cause');
    assert.deepEqual(a3.facts.cloudTransportAttempts, []);
    const a41 = await run('A4.1'); assert.equal(a41.status, 'Pass', JSON.stringify({ status: a41.status, speech: a41.facts.speech, fallbacks: a41.facts.appleFallbacks, outcome: (a41.facts.turn as { outcome: string }).outcome }));
    const a42 = await run('A4.2'); assert.ok(['Pass', 'Fail'].includes(a42.status), JSON.stringify(a42.facts).slice(0, 400)); assert.equal(typeof (a42.facts.speech as { maxGapMs?: number }).maxGapMs, 'number');
    const a43 = await run('A4.3'); assert.equal(a43.status, 'Needs owner look', JSON.stringify(a43.facts).slice(0, 400)); assert.equal(a43.facts.restoredSpeed, true);
    // R-26 corrective: R.3 explicitly prepares cold; fast cold speech is distinct from exercising held recovery. Previously
    // passes if a hold did happen. Never Pass without a held, terminated reply and a recovered next turn.
    const r3 = await run('R.3'); assert.ok(['Pass', 'Needs owner look'].includes(r3.status), `${r3.status}: ${JSON.stringify(r3.facts).slice(0, 500)}`);
    assert.equal((r3.facts.coldPrepared as { state: string }).state, 'cold'); if (r3.status === 'Needs owner look') assert.match(String(r3.facts.heldRecoveryResult), /Not exercised/); assert.equal(r3.facts.restoredWait, true);
  });

  await provesAsync({ ...C, id: 'v6863.smoke.section_B_dry_run', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'checks B.1–B.5 with the fixture consent ledger and fixture calendar' }, async () => {
    assert.equal((await run('B.1')).status, 'Blocked', 'calendar reading off');
    const blockedB3 = await run('B.3'); assert.equal(blockedB3.status, 'Blocked'); assert.match(String(blockedB3.facts.blocked), /\S/, 'Blocked names what is missing');
    await requestCalendarAccess();   // the owner's one-time macOS prompt (fixture twin)
    await nativeConsentArm('calendar-read', { standing: true });
    const b1 = await run('B.1'); assert.equal(b1.status, 'Needs owner look', 'armed after this launcher started: the restart must be confirmed'); assert.equal(b1.facts.standing, true);
    assert.equal((await run('B.2')).status, 'Blocked', 'still waits for B.1’s pass');
    smokeRecord({ ...smokeState.results['B.1'], facts: { ...smokeState.results['B.1'].facts, ownerAnswer: 'Pass' } });
    const b2 = await run('B.2'); assert.equal(b2.status, 'Pass', JSON.stringify(b2.facts)); assert.equal(b2.facts.restoredStanding, true);
    const b3 = await run('B.3');
    assert.ok(['Needs owner look', 'Fail'].includes(b3.status), JSON.stringify(b3.facts).slice(0, 600));
    const rows = b3.facts.rows as Array<{ replyText: string; read: string | null; dateGuard: unknown }>;
    assert.equal(rows.length, 3); assert.ok(rows.every(r => typeof r.replyText === 'string' && r.replyText.length > 0), 'TAI’s words are captured for every calendar question');
    assert.ok(rows.every(r => r.read === 'host-first'), JSON.stringify(rows.map(r => r.read)));
    // Round 2 (CORR-05): the comparison and the model-tool check pass only on a governed tool receipt, never on words.
    const b4 = await run('B.4'); assert.ok(['Pass', 'Fail', 'Unknown'].includes(b4.status), `${b4.status}: ${JSON.stringify(b4.facts).slice(0, 400)}`);
    if (b4.status === 'Pass') assert.equal(b4.facts.modelToolProven, true); else if (b4.status === 'Unknown') assert.ok(b4.facts.modelToolCause, 'why there was no comparison');
    const b5 = await run('B.5'); assert.ok(['Pass', 'Fail'].includes(b5.status), `${b5.status}: a completed turn gets a verdict: ${JSON.stringify(b5.facts)}`);
    assert.equal((b5.facts.turn as { intent: string | null }).intent, 'calendar', 'LocAI’s rule recognized the phrasing (round 1: unknown)');
    if (b5.status === 'Pass') assert.equal(b5.facts.modelToolProven, true); else assert.ok(b5.facts.cause, 'a failure names its cause category');
  });

  await provesAsync({ ...C, id: 'v6863.smoke.export_contract_and_one_at_a_time', evidence: 'production-behavior', sourceRef: 'v6863Smoke.ts smokeReport / smokeReportProblems / runSmokeCheck' }, async () => {
    const report = JSON.parse(smokeReport());
    assert.deepEqual(report.sections.map((s: { id: string }) => s.id), SMOKE_SECTIONS.map(s => s.id), 'grouped by section');
    assert.deepEqual(report.exportProblems, [], 'no forbidden fields; reply text only in section B');
    assert.equal(SMOKE_CHECKS.filter(c => !(c.id in smokeState.results)).length, 0, 'every check was dry-run');
    assert.ok(smokeReportProblems([{ id: 'A.3', status: 'Pass', at: 1, facts: { replyText: 'x' } }]).length, 'reply text outside section B is refused');
    assert.ok(smokeReportProblems([{ id: 'A.3', status: 'Pass', at: 1, facts: { transcript: 'x' } }]).length);
    const first = runSmokeCheck('A2.1', host); const second = await runSmokeCheck('A2.1', host);
    assert.match(String(second.facts.reason), /still running; checks run one at a time/); await first;
  });
  console.log(`dry-run statuses: ${JSON.stringify(Object.fromEntries(SMOKE_CHECKS.map(c => [c.id, smokeState.results[c.id]?.status ?? 'not run'])))}`);
  const f = (id: string) => smokeState.results[id]?.facts ?? {};
  console.log(`dry-run causes: ${JSON.stringify({ 'R.1': { overall: f('R.1').overall, notReady: (f('R.1').items as Array<{ id: string; state: string; reason: string | null }> | undefined)?.filter(i => i.state !== 'ready' && i.state !== 'not-needed') }, 'B.4': f('B.4').modelToolCause ?? null, 'B.5': f('B.5').cause ?? null })}`);
} finally {
  await controller.stop().catch(() => undefined);
  uninstall();
  globalThis.fetch = realFetch;
  await services.qwen?.stop?.().catch?.(() => undefined);
  services.shutdown();
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  await new Promise<void>(r => { server.closeAllConnections(); server.close(() => r()); });
  rmSync(dir, { recursive: true, force: true });
}

finishEvidenceSuite('v6.8.6.3 Gate S Stage 1 — smoke panel dry run against the fixture launcher');
