// v6.8.5 M8 — Apple's on-device model as a Governor candidate (fixture LocAI Senses through the real launcher routes),
// Governor preferences for the first pass, owner-gated promotion, the live conductor's shadow and first pass, and the
// Native capabilities micro-benches and compose test. Qwen's wire is mocked; nothing is inferred. $0, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { governorContext } from '../support/governorFixtures';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setTelemetryTransportForTests, benchRuns } from '../../src/utils/tai/telemetry/client';
import { APPLE, QWEN, questionsFor, firstPassCandidate, governorFirstPass, type QuestionSet } from '../../src/utils/governor/protocol';
import { adapterFor } from '../../src/utils/governor/adapter';
import { appleAnswerable, applePreview, parseAppleDecision, appleRunNeedsRegrade, appleBuildOf, APPLE_PROMPT_BUDGET_CHARS, currentAppleBuild } from '../../src/utils/governor/apple';
import { materializeEvidence, seedCases } from '../../src/utils/governor/evidence';
import { projectEvidenceForCandidate } from '../../src/utils/governor/projection';
import { previewAudition, runAudition } from '../../src/utils/governor/audition';
import { resetLabProjectionForTests, loadLab, getLabState, updateLab, setApplePromotion, applePromotionOf, syncAppleCandidate } from '../../src/utils/governor/store';
import { createQwenConductor } from '../../src/utils/tai/qwenConductor';
import { getPendingApprovals, settleApproval } from '../../src/utils/toolApproval';
import { MICRO_BENCHES, composeVisionQuestion } from '../../src/utils/tai/senses/microbench';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
const realFetch = globalThis.fetch;
const toLauncher = ((input: string, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
setNativeTransportForTests(toLauncher); setTelemetryTransportForTests(toLauncher);

// Mocked local Qwen (the Governor contract): answers every supported question with its first value.
const identity = { id: QWEN.model, runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
let qwenCalls = 0;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (!url.startsWith('/launcher/tai/local/')) return toLauncher(url, init);
  if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
  if (!url.endsWith('/generate')) return Response.json({ ok: true });
  qwenCalls++;
  const body = JSON.parse(String(init?.body));
  let data: { questions: Array<{ id: string; kind: string; choices?: unknown[] }>; referenceIds: string[] };
  try { data = JSON.parse(body.messages.at(-1).content); }
  catch { return new Response([{ type: 'started', identity }, { type: 'text', text: 'TAI: these are the eligible options.' }, { type: 'completed', metrics: {} }].map(p => JSON.stringify({ ...p, requestId: body.requestId })).join('\n') + '\n'); }
  const answers = data.questions.map(q => ({ questionId: q.id, value: q.kind === 'boolean' ? false : q.kind === 'categorical' ? q.choices![0] : 0 }));
  const text = JSON.stringify({ answers, explanation: 'Qwen: use the offered worker; evidence is thin.', evidenceRefs: [data.referenceIds[0]] });
  return new Response([{ type: 'started', identity }, { type: 'text', text }, { type: 'completed', metrics: {} }].map(p => JSON.stringify({ ...p, requestId: body.requestId })).join('\n') + '\n');
}) as typeof fetch;

const snapshot = materializeEvidence(seedCases()[0], governorContext);
const projection = projectEvidenceForCandidate(snapshot, APPLE, { scope: 'standard', includeCostLatency: true, includeOutcomes: true });
const questions = questionsFor(snapshot);

try {
  proves({ claim: ['v685.apple_governor'], id: 'v685.m8.apple_candidate_record_and_typed_answers', evidence: 'production-behavior', sourceRef: 'protocol.APPLE / adapterFor / apple.applePreview + parseAppleDecision + appleAnswerable' }, () => {
    assert.equal(APPLE.id, 'local-apple-foundation-models'); assert.equal(APPLE.provider, 'local-apple'); assert.equal(APPLE.location, 'local'); assert.equal(APPLE.adapter, 'apple-fm-typed');
    assert.match(APPLE.model, /^apple-foundation-models@/, 'the model field names the macOS build');
    assert.equal(APPLE.capabilities.nativeConfidence, false); assert.equal(APPLE.capabilities.nativeProbabilities, false);
    const a = adapterFor(APPLE); assert.equal(a.requiresApiKey, false); assert.equal(a.forecast(projection, questions).usd, 0);
    assert.throws(() => adapterFor({ ...APPLE, adapterVersion: '2' }), /version-matched/);
    // The runtime schema offers exactly the choices, plus "unknown": no fractional ordinal or invented choice is possible.
    const body = applePreview(projection, questions);
    const ord = questions.questions.find(q => q.kind === 'ordinal')! as Extract<QuestionSet['questions'][number], { kind: 'ordinal' }>;
    const f = body.schema.fields.find(x => x.name === `q_${ord.id}`)!;
    assert.deepEqual(f.choices, [...ord.levels, 'unknown']);
    assert.ok(body.schema.fields.every(x => x.kind === 'enum' || x.name === 'reason'));
    const supported = questions.questions.filter(q => q.kind !== 'unsupported');
    const values = Object.fromEntries(supported.map(q => [`q_${q.id}`, q.kind === 'boolean' ? 'yes' : q.kind === 'categorical' ? String(q.choices[0]) : (q as { levels: string[] }).levels[1] ?? (q as { levels: string[] }).levels[0]]));
    values[`q_${supported[0].id}`] = 'unknown';
    const answers = parseAppleDecision(values, questions, supported.map(q => q.id));
    assert.equal(answers[0].refused, true); assert.match(String(answers[0].basis), /Typed abstention/);
    const o = answers.find(x => x.questionId === ord.id)!; assert.ok(Number.isInteger(o.value));
    assert.ok(answers.every(x => x.confidence === undefined && x.distribution === undefined), 'no invented confidence');
    assert.throws(() => parseAppleDecision({ ...values, [`q_${ord.id}`]: '2.5' }, questions, supported.map(q => q.id)), /outside the schema/);
    // answerable(): measured against the character budget; oversize questions are unsupported with the measurement.
    assert.equal(appleAnswerable(projection, questions).answerable.length, supported.length, 'the seed case fits');
    const big = { ...projection, payload: { ...projection.payload, padding: 'x'.repeat(APPLE_PROMPT_BUDGET_CHARS) } };
    const r = appleAnswerable(big, questions);
    assert.equal(r.answerable.length, 0);
    assert.ok(supported.every(q => /Over Apple's on-device context budget: about \d+ characters needed/.test(r.unsupported[q.id])), 'each oversize question says how far over it is');
  });

  await provesAsync({ claim: ['v685.apple_governor'], id: 'v685.m8.apple_audition_records_and_os_build', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'previewAudition(APPLE) → runAudition → adapterFor → sendApple → nativeInvoke appleModel.decide (fixture) → lab store; syncAppleCandidate; appleRunNeedsRegrade' }, async () => {
    resetLabProjectionForTests(); await loadLab(true);
    assert.ok(getLabState().candidates.some(c => c.id === APPLE.id), 'registered in every lab');
    const build = await currentAppleBuild(); assert.equal(build, 'FIXTURE');
    await syncAppleCandidate(build);
    const reg = getLabState().candidates.find(c => c.id === APPLE.id)!; assert.equal(appleBuildOf(reg), 'FIXTURE');
    const run = await runAudition(previewAudition([seedCases()[0]], governorContext, APPLE.id), {});
    const r = run.results[0];
    assert.equal(r.status, 'completed', r.error); assert.ok(r.answers.length > 0); assert.equal(r.usage?.usd, 0); assert.equal(r.local?.revision ?? r.local?.model.revision, 'FIXTURE');
    assert.ok(r.answers.every(a => typeof a.basis === 'string' && a.confidence === undefined));
    assert.equal(r.evidenceRefs?.[0], r.snapshot.id, 'evidence it received, not invented citations');
    // A macOS update: the registry follows the new build; the old run is marked for a regrade; an old preview is not sent.
    const stale = previewAudition([seedCases()[0]], governorContext, APPLE.id);
    await updateLab(s => { s.candidates.find(c => c.id === APPLE.id)!.model = 'apple-foundation-models@25Z99'; });
    assert.equal(appleRunNeedsRegrade(run, getLabState().candidates.find(c => c.id === APPLE.id)), true);
    const refused = await runAudition({ ...stale, candidate: { ...stale.candidate, model: 'apple-foundation-models@25Z99' } }, {});
    assert.match(String(refused.results[0].error), /macOS changed since this preview was made/);
    await syncAppleCandidate('FIXTURE');
    assert.equal(appleRunNeedsRegrade(run, getLabState().candidates.find(c => c.id === APPLE.id)), false);
    // A guardrail refusal is recorded as such, never as a policy abstention.
    const guard = await runAudition(previewAudition([{ ...seedCases()[0], summary: `${seedCases()[0].summary} GUARDRAIL` }], governorContext, APPLE.id), {});
    assert.ok(guard.results[0].answers.length && guard.results[0].answers.every(a => a.refused && a.basis === 'Apple guardrail'), JSON.stringify(guard.results[0]));
  });

  await provesAsync({ claim: ['v685.apple_governor', 'v685.governor_preferences'], id: 'v685.m8.promotion_needs_owner_acceptance', evidence: 'production-behavior', sourceRef: 'store.setApplePromotion / applePromotionOf; protocol.firstPassCandidate / governorFirstPass' }, async () => {
    resetLabProjectionForTests(); await loadLab(true);
    assert.equal(applePromotionOf().stage, 'advisory');
    await assert.rejects(setApplePromotion('shadow', { ownerAccepted: false }), /explicit acceptance/);
    await assert.rejects(setApplePromotion('default-first-pass', { ownerAccepted: true }), /one step at a time/);
    // Defaults are stated and Apple cannot be first pass before promotion, whatever the stored preference says.
    assert.deepEqual(governorFirstPass({}), { firstPass: 'qwen', whenUnsure: 'ask', freshInformationSource: 'existing-tools', appleDataAccess: { calendar: false, screen: false, files: false } });
    assert.equal(firstPassCandidate({ firstPass: 'apple-on-device' }, 'advisory'), QWEN.id);
    assert.equal(firstPassCandidate({ firstPass: 'apple-on-device' }, 'shadow'), QWEN.id);
    assert.equal(firstPassCandidate({ firstPass: 'apple-on-device' }, 'default-first-pass'), APPLE.id);
    assert.equal(firstPassCandidate({ firstPass: 'rules-only' }, 'default-first-pass'), 'rules-only');
    await setApplePromotion('shadow', { ownerAccepted: true, note: 'trial' });
    await setApplePromotion('default-first-pass', { ownerAccepted: true });
    assert.deepEqual(applePromotionOf().history.map(h => `${h.from}>${h.to}`), ['advisory>shadow', 'shadow>default-first-pass']);
    await setApplePromotion('advisory', { ownerAccepted: true });   // stepping back is always allowed
    assert.equal(applePromotionOf().stage, 'advisory');
  });

  await provesAsync({ claim: ['v685.apple_governor', 'v685.governor_preferences'], id: 'v685.m8.conductor_shadow_and_first_pass', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'qwenConductor governor branch → firstPassCandidate → previewAudition/runAudition (Qwen mocked wire, Apple fixture) → role first-pass | escalation | shadow' }, async () => {
    resetLabProjectionForTests(); await loadLab(true);
    const ask = async (text: string) => {
      const c = createQwenConductor({ getEvidenceContext: () => governorContext }); await c.prepare!(new AbortController().signal);
      const reply = c.respond(text, { turnIndex: 1, currentTurnId: 't' });
      for (let i = 0; i < 100; i++) { const p = getPendingApprovals().find(x => x.name === 'tai_governor_advice'); if (p) { settleApproval(p.id, { approved: true, args: p.args }); } await new Promise(r => setTimeout(r, 10)); if (!getPendingApprovals().some(x => x.name === 'tai_governor_advice') && (await Promise.race([reply.then(() => true), new Promise(r => setTimeout(() => r(false), 5))]))) break; }
      const out = await reply; await c.close!(); return out;
    };
    const runs = () => getLabState().runs;
    // Advisory (default): exactly as before — Qwen only, no Apple run.
    const n0 = runs().length, q0 = qwenCalls;
    assert.match(await ask('Which model should I use for a quick code build?'), /Qwen: use the offered worker/);
    assert.equal(qwenCalls, q0 + 1); assert.equal(runs().length, n0 + 1); assert.ok(!runs().slice(n0).some(r => r.candidate.id === APPLE.id), 'no Apple run while advisory');
    // Shadow: Apple decides the same case beside Qwen; recorded, acting on nothing.
    await setApplePromotion('shadow', { ownerAccepted: true });
    const answer = await ask('Which model should I use for a quick code build?');
    assert.match(answer, /Qwen: use the offered worker/, 'the answer is still Qwen\'s');
    for (let i = 0; i < 100 && !runs().some(r => r.role === 'shadow' && r.status !== 'running'); i++) await new Promise(r => setTimeout(r, 20));
    const shadow = runs().find(r => r.role === 'shadow')!;
    assert.equal(shadow.candidate.id, APPLE.id); assert.ok(shadow.shadowOf); assert.equal(shadow.results[0].status, 'completed');
    // Default first pass + Apple chosen: Apple answers first; when it abstains, "ask" (the default) holds for the owner.
    await setApplePromotion('default-first-pass', { ownerAccepted: true });
    await updateLab(s => { s.preferences.policy = { ...s.preferences.policy, firstPass: 'apple-on-device' }; });
    const q1 = qwenCalls;
    const first = await ask('Which model should I use for a quick code build?');
    const fp = runs().filter(r => r.role === 'first-pass').at(-1)!;
    assert.equal(fp.candidate.id, APPLE.id);
    if (fp.results[0].answers.some(a => a.refused)) { assert.match(first, /Apple Intelligence \(first pass\) was not sure/); assert.equal(qwenCalls, q1, 'no silent switch to Qwen'); }
    else assert.equal(qwenCalls, q1, 'Apple answered; Qwen was not asked');
    // "Escalate to Qwen": after Apple abstains, Qwen decides (after its own approval), recorded as an escalation.
    await updateLab(s => { s.preferences.policy = { ...s.preferences.policy, whenUnsure: 'escalate-qwen' }; });
    const esc = await ask('Which model should I use for a GUARDRAIL build?');   // the fixture's guardrail marker makes Apple decline
    assert.match(esc, /Qwen: use the offered worker/);
    const er = runs().find(r => r.role === 'escalation')!; assert.equal(er.candidate.id, QWEN.id); assert.ok(er.shadowOf);
    // Rules only: no model judges.
    await updateLab(s => { s.preferences.policy = { ...s.preferences.policy, firstPass: 'rules-only' }; });
    const before = runs().length; await ask('Which model should I use for a quick code build?');
    assert.equal(runs().length, before, 'rules only: no audition run');
  });

  await provesAsync({ claim: ['v685.native_capabilities_lab'], id: 'v685.m8.micro_benches_and_compose_test', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'microbench.MICRO_BENCHES / composeVisionQuestion → nativeInvoke (fixture twins) → putBenchRun (micro-bench) in the telemetry store' }, async () => {
    await (await import('../../src/utils/tai/nativeClient')).nativeConsentArm('calendar-read', { minutes: 5 });
    await (await import('../../src/utils/tai/senses/calendar')).requestCalendarAccess();
    for (const id of Object.keys(MICRO_BENCHES)) {
      const r = await MICRO_BENCHES[id].run();
      assert.ok(Object.values(r.metrics).every(m => Number.isFinite(m.value) && m.n > 0), id);
    }
    const c = await composeVisionQuestion('Does this show an error?');
    assert.ok(['yes', 'no', 'unknown'].includes(c.answer)); assert.ok(c.lines > 0 && c.visionMs >= 0 && c.appleMs >= 0);
    const stored = (await benchRuns()).runs.filter(r => r.kind === 'micro-bench');
    assert.deepEqual([...new Set(stored.map(r => r.suiteId))].sort(), ['native-appleModel', 'native-calendar', 'native-compose', 'native-language', 'native-spotlight', 'native-vision']);
    assert.ok(stored.every(r => r.fingerprintId), 'each micro-bench carries the environment fingerprint');
  });
} finally { globalThis.fetch = realFetch; setNativeTransportForTests(null); setTelemetryTransportForTests(null); await tai.native.shutdown(); tai.shutdown(); await new Promise<void>(r => server.close(() => r())); }

finishEvidenceSuite('v6.8.5 M8 Apple Governor candidate, preferences and promotion, conductor shadow/first pass, micro-benches');
