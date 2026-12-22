// v6.8.8.5 session 4, Gate G: image and video models go through the same intake as chat models.
// Cause: the kind of a model was read from its name only, an image or video model had no one record (its facts were in five places and Lite had its own file),
// and the intake asked an image model for a context window, thinking and tools.
// Proves, $0 (no provider, no network, fixed dates):
//   G1 KIND FROM FACTS: modelClassFrom reads a generative record first, then Google's supportedGenerationMethods (predictLongRunning is video; predict is image;
//      generateContent leaves the name to decide; embedding-only is embedding; bidiGenerateContent alone is realtime), Anthropic is chat, others go by name;
//      reconcileRawId and recordRawCatalog store the fact-derived class.
//   G2 THE RECORD: XAI_VIDEO_LITE (now derived from the record) exports exactly what it exported before; its allowed request fields are the record's wire.fields;
//      its price resolves from the record with its unit.
//   G3 ONE PLACE: a made-up video model added once, to a COPY of data/generativeModelContracts.ts (bundled the way scripts/run-bundled-test.mjs bundles a
//      test; the pattern of v6885-s4-gate-m.ts), shows up on the intake: kind, price, its wire fields required, Mark ready reachable, the gaps the record does not
//      cover and no others, its request-shape test in REQUEST_SHAPE_TESTS.
//   G4 THE INTAKE: Lite's essentials are id, price and kind; nothing is missing; it is Wired in with zero gaps. A Veo-style id from Google's list names the
//      fields Veo's request sends as missing.
//   G5 THE BRIEF: names the generative record and its request-shape test, never a chat record.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { modelClassFrom, modelClassOf } from '../../src/data/modelLifecycleRegistry';
import { reconcileRawId, recordRawCatalog, discoveries, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { GENERATIVE_MODEL_CONTRACTS, IMAGINE_VIDEO_LITE, generativeContractFor } from '../../src/data/generativeModelContracts';
import { XAI_VIDEO_LITE, validateLiteBasicBody } from '../../src/data/xaiVideoContracts';
import { exactCreativePrice } from '../../src/utils/exactPricing';
import { essentialsFor, essentialsMissing, readinessMissing, intakeStage, intakeKind, integrationBrief, registriesToTouch, factsChecklist, parameterRows, wiring, markReady, __resetIntakeForTests } from '../../src/utils/modelIntake';
import { integrationReport, REQUEST_SHAPE_TESTS } from '../../src/utils/modelIntegration';
import { proves, finishEvidenceSuite } from '../support/evidence';

const claim = undefined as never;
const ID = (s: string) => `v6885.s4.gate_g.${s}`;
console.warn = () => {};
const NOW = Date.parse('2026-12-02T12:00:00Z');
const GEN = ['generateContent'], LONG = ['predictLongRunning'], PRED = ['predict'];

/* ── G1 · kind from facts ────────────────────────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('g1.gemini_kind_comes_from_supported_generation_methods'), evidence: 'production-behavior', sourceRef: 'modelLifecycleRegistry.modelClassFrom (gemini)' }, () => {
  const from = (id: string, capabilities?: string[]) => modelClassFrom('gemini', id, capabilities ? { capabilities } : undefined);
  /* a name that says nothing */
  assert.equal(modelClassOf('gemini-9-mystery'), 'chat', 'by name alone it is chat');
  assert.equal(from('gemini-9-mystery', LONG), 'video', 'predictLongRunning only: video, though the name says nothing');
  assert.equal(from('gemini-9-mystery', PRED), 'image', 'predict only: image');
  assert.equal(from('gemini-9-mystery', ['generateImages']), 'image', 'generateImages only: image');
  assert.equal(from('gemini-9-mystery', ['predict', 'predictLongRunning']), 'video', 'both predict calls: the long-running (video) call wins');
  assert.equal(from('gemini-9-mystery', GEN), 'chat', 'generateContent with a plain name: chat');
  assert.equal(from('gemini-9-mystery', ['generateContent', 'countTokens']), 'chat');
  assert.equal(from('gemini-9-flash-image', GEN), 'image', 'generateContent with an image-ish name: image (Nano Banana)');
  assert.equal(from('gemini-9-veo-fast', GEN), 'video', 'generateContent with a video-ish name: video');
  assert.equal(from('gemini-9-mystery', ['generateContent', 'predictLongRunning']), 'chat', 'generateContent means the name decides, even beside predictLongRunning');
  assert.equal(from('gemini-omni-9-flash', GEN), modelClassOf('gemini-omni-9-flash'), 'an Omni id with generateContent stays as the name rule says');
  assert.equal(modelClassOf('gemini-omni-9-flash'), 'video', '(and the name rule says video)');
  assert.equal(from('gemini-omni-9-flash', LONG), 'video');
  assert.equal(from('gemini-embedding-9', ['embedContent']), 'embedding');
  assert.equal(from('gemini-9-thing', ['embedContent', 'countTextTokens']), 'embedding', 'only embedding methods (and token counting): embedding, whatever the name');
  assert.equal(from('gemini-9-live', ['bidiGenerateContent']), 'realtime');
  assert.equal(from('gemini-9-mystery', ['bidiGenerateContent']), 'realtime', 'bidiGenerateContent alone: realtime');
  assert.equal(from('gemini-9-mystery', ['bidiGenerateContent', 'generateContent']), 'chat', 'with generateContent the name decides');
  assert.equal(from('gemini-9-mystery', []), 'chat', 'no facts: the name');
  assert.equal(from('gemini-9-mystery'), 'chat', 'no facts object: the name');
  assert.equal(from('gemini-9-mystery', ['somethingNew']), 'chat', 'a method nobody has heard of: the name');
  assert.equal(from('gemini-imagen-9', PRED), 'image');
  assert.equal(from('veo-9.0-generate', GEN), 'video');
});

proves({ claim, id: ID('g1.anthropic_is_chat_and_other_providers_go_by_name'), evidence: 'production-behavior', sourceRef: 'modelLifecycleRegistry.modelClassFrom (anthropic, openai, xai, kimi)' }, () => {
  for (const id of ['claude-9-opus', 'claude-image-9', 'claude-video-9', 'claude-9-mystery']) assert.equal(modelClassFrom('anthropic', id), 'chat', `Anthropic lists Messages models only: ${id}`);
  assert.equal(modelClassFrom('anthropic', 'claude-video-9', { capabilities: LONG }), 'chat', 'and no fact changes that');
  for (const [p, id] of [['openai', 'gpt-image-9'], ['openai', 'gpt-9-mystery'], ['openai', 'sora-9'], ['xai', 'grok-imagine-video-9'], ['xai', 'grok-9-mystery'], ['xai', 'grok-imagine-image-9'], ['kimi', 'kimi-9']] as const) {
    assert.equal(modelClassFrom(p, id), modelClassOf(id), `${p} ${id}: the name rule`);
    /* Google's methods are read only for Google: another provider's capabilities do not move the kind */
    assert.equal(modelClassFrom(p, id, { capabilities: LONG }), modelClassOf(id), `${p} ${id}: Google's methods are not read for ${p}`);
  }
  assert.equal(modelClassFrom('openai', 'gpt-image-9'), 'image'); assert.equal(modelClassFrom('xai', 'grok-imagine-video-9'), 'video'); assert.equal(modelClassFrom('openai', 'gpt-9-mystery'), 'chat');
});

proves({ claim, id: ID('g1.a_generative_records_id_is_its_records_kind'), evidence: 'production-behavior', sourceRef: 'modelLifecycleRegistry.modelClassFrom (record first)' }, () => {
  assert.equal(GENERATIVE_MODEL_CONTRACTS.length >= 1 && GENERATIVE_MODEL_CONTRACTS.every(c => modelClassFrom(c.provider, c.model) === c.kind), true, 'every record: its id is its record\'s kind');
  assert.equal(modelClassFrom('xai', 'grok-imagine-video-1.5-lite'), 'video');
  assert.equal(modelClassFrom('xai', 'grok-imagine-video-1.5-lite', { capabilities: PRED }), 'video', 'the record outranks any fact');
  assert.equal(generativeContractFor('xai', 'grok-imagine-video-1.5-lite'), IMAGINE_VIDEO_LITE);
  assert.equal(generativeContractFor('xai', 'grok-imagine-video-9-nothing'), undefined);
  assert.equal(generativeContractFor('openai', 'grok-imagine-video-1.5-lite'), undefined, 'the provider is part of the key');
  assert.equal(generativeContractFor('gpt', 'gpt-nothing'), undefined);
});

proves({ claim, id: ID('g1.reconcile_and_discovery_store_the_fact_derived_class'), evidence: 'production-behavior', sourceRef: 'modelDiscovery.reconcileRawId, recordRawCatalog with facts' }, () => {
  const known = new Set<string>();
  assert.equal(reconcileRawId('gemini', 'gemini-9-mystery', known).modelClass, 'chat', 'without facts: the name');
  assert.equal(reconcileRawId('gemini', 'gemini-9-mystery', known, { capabilities: LONG }).modelClass, 'video', 'with facts: video');
  assert.equal(reconcileRawId('gemini', 'gemini-9-mystery', known, { capabilities: PRED }).modelClass, 'image');
  assert.equal(reconcileRawId('gemini', 'gemini-9-mystery', known, { capabilities: GEN }).modelClass, 'chat');
  assert.equal(reconcileRawId('gemini', 'gemini-9-mystery', known, { capabilities: LONG }).lifecycle, 'new', 'a video id nobody integrated is New (video is an alerting class)');
  assert.equal(reconcileRawId('gemini', 'gemini-embedding-9', known, { capabilities: ['embedContent'] }).lifecycle, 'ignored', 'an embedding id is ignored');
  __resetDiscoveriesForTests();
  recordRawCatalog('gemini', [{ id: 'gemini-9-clipmaker', capabilities: LONG }, { id: 'gemini-9-chatty', capabilities: GEN }, { id: 'gemini-9-bare' }], { now: NOW });
  const by = (id: string) => discoveries({ includeDismissed: true }).find(d => d.provider === 'gemini' && d.model === id);
  assert.equal(by('gemini-9-clipmaker')?.modelClass, 'video', 'the stored discovery has the fact-derived class');
  assert.equal(by('gemini-9-chatty')?.modelClass, 'chat');
  assert.equal(by('gemini-9-bare')?.modelClass, 'chat', 'a row with no facts is classed by its name');
  /* the intake reads the stored class: a bare provider + id the intake has not been handed facts for is still video */
  assert.equal(intakeKind({ provider: 'gemini', model: 'gemini-9-clipmaker' }), 'video', 'the intake finds it through the stored facts');
  __resetDiscoveriesForTests();
});

/* ── G2 · the record ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('g2.lite_exports_exactly_what_it_exported_before_the_move'), evidence: 'production-behavior', sourceRef: 'xaiVideoContracts.XAI_VIDEO_LITE derived from generativeModelContracts.IMAGINE_VIDEO_LITE' }, () => {
  /* the literal values at HEAD~1 (before the record existed), written out here */
  assert.deepEqual(JSON.parse(JSON.stringify(XAI_VIDEO_LITE)), {
    model: 'grok-imagine-video-1.5-lite', label: 'Imagine Video 1.5 Lite',
    modes: ['text-to-video', 'image-to-video'],
    duration: { min: 1, max: 15 }, resolutions: ['480p', '720p', '1080p'],
    outputPerSecond: { '480p': 0.02, '720p': 0.03, '1080p': 0.14 },
    inputImageUsd: 0.01, verifiedOn: '2026-10-12',
    sources: ['https://docs.x.ai/developers/models/grok-imagine-video-1.5-lite', 'https://docs.x.ai/developers/model-capabilities/video/overview', 'https://docs.x.ai/developers/model-capabilities/video/generation'],
    evidenceCommit: 'ba2e6121b1e9d4c18ccd64433e65483c5780a94f',
    note: 'Basic T2V/I2V only · 1–15s · 1080p upscaled from 720p · native generated audio · $0.01/input image · reviewed 2026-10-12; account entitlement and provider-live billing unverified.',
  });
  assert.deepEqual(Object.keys(XAI_VIDEO_LITE), ['model', 'label', 'modes', 'duration', 'resolutions', 'outputPerSecond', 'inputImageUsd', 'verifiedOn', 'sources', 'evidenceCommit', 'note'], 'the same keys in the same order');
});

proves({ claim, id: ID('g2.lite_allowed_request_fields_are_the_records_wire_fields'), evidence: 'production-behavior', sourceRef: 'xaiVideoContracts.validateLiteBasicBody ← IMAGINE_VIDEO_LITE.wire.fields' }, () => {
  const model = XAI_VIDEO_LITE.model;
  assert.deepEqual([...IMAGINE_VIDEO_LITE.wire.fields], ['duration', 'resolution', 'image']);
  const t2v = { model, prompt: 'a boat', duration: 5, resolution: '720p' };
  const i2v = { ...t2v, image: { url: 'https://example.invalid/a.png' } };
  assert.doesNotThrow(() => validateLiteBasicBody(model, 'text-to-video', t2v));
  assert.doesNotThrow(() => validateLiteBasicBody(model, 'image-to-video', i2v));
  /* every field of the record is accepted where the mode takes it, and nothing the record does not list is */
  for (const f of IMAGINE_VIDEO_LITE.wire.fields) {
    const body = f === 'image' ? i2v : t2v;
    assert.doesNotThrow(() => validateLiteBasicBody(model, f === 'image' ? 'image-to-video' : 'text-to-video', body), `${f} is accepted`);
  }
  assert.throws(() => validateLiteBasicBody(model, 'text-to-video', { ...t2v, image: { url: 'https://example.invalid/a.png' } }), /does not have a verified request contract for: image/, 'image is image-to-video only');
  for (const extra of ['aspect_ratio', 'seed', 'reference_audios', 'negative_prompt', 'n']) assert.throws(() => validateLiteBasicBody(model, 'text-to-video', { ...t2v, [extra]: 1 }), new RegExp(`for: ${extra}`), `${extra} is not on the record, so it is refused`);
  assert.throws(() => validateLiteBasicBody(model, 'text-to-video', { ...t2v, duration: 16 }), /1 to 15 seconds/);
  assert.throws(() => validateLiteBasicBody(model, 'text-to-video', { ...t2v, duration: 0 }), /1 to 15 seconds/);
  assert.throws(() => validateLiteBasicBody(model, 'text-to-video', { ...t2v, resolution: '4k' }), /480p, 720p or upscaled 1080p/);
  assert.throws(() => validateLiteBasicBody(model, 'image-to-video', t2v), /requires one source image/);
  assert.throws(() => validateLiteBasicBody(model, 'video-to-video', t2v), /qualified only for basic/);
  assert.doesNotThrow(() => validateLiteBasicBody('grok-imagine-video', 'text-to-video', { anything: 1 }), 'another model is not this check\'s business');
});

proves({ claim, id: ID('g2.lite_price_resolves_from_the_record_with_its_unit'), evidence: 'production-behavior', sourceRef: 'exactPricing.exactCreativePrice ← pricingRegistry.generativePriceRecord' }, () => {
  const p = exactCreativePrice('xai', 'grok-imagine-video-1.5-lite');
  assert.equal(p.status, 'exact');
  assert.equal(p.unit, 'per second of video');
  assert.deepEqual(p.points, [{ label: '480p', usd: 0.02 }, { label: '720p', usd: 0.03 }, { label: '1080p', usd: 0.14 }]);
  assert.ok(/independent evidence ba2e6121b1e9d4c18ccd64433e65483c5780a94f/.test(p.note ?? '') && /\$0\.01\/input image/.test(p.note ?? ''), `its note carries the record's note and evidence: ${p.note}`);
  assert.equal(exactCreativePrice('xai', 'grok-imagine-video-9-nothing').status === 'exact', false, 'a model with no record and no table row is not priced');
});

/* ── G3 · a made-up model written once, in a copy ────────────────────────────────────────────────────────────────────────────── */
const FAKE = 'grok-imagine-video-9-testium', MISSING_TEST = 'tests/provider-wire/does-not-exist-testium-video.ts';
const FAKE_RECORD = `
/* made-up record (v6885-s4-gate-g): written ONCE; nothing else is edited */
export const TESTIUM_VIDEO: GenerativeModelContract = {
  provider: 'xai', model: '${FAKE}', label: 'Imagine Video 9 Testium', kind: 'video', verifiedOn: '2026-11-20',
  sources: ['https://example.invalid/testium'],
  pricing: { unit: 'second', points: [{ label: '480p', usd: 0.05 }, { label: '720p', usd: 0.07 }], source: 'https://example.invalid/testium-pricing' },
  wire: { builder: 'generateTextToVideo (src/utils/api.ts)', fields: ['duration', 'resolution', 'aspect_ratio'], accepts: { aspect_ratio: '16:9 or 9:16' } },
  limits: { durations: [4, 6, 8], resolutions: ['480p', '720p'] },
  modes: ['text-to-video'],
  requestShapeTest: '${MISSING_TEST}',
  unknowns: ['account entitlement'],
};
`;
const PROBE = `
import './tests/support/setup';
import * as MI from './src/utils/modelIntegration';
import * as MIN from './src/utils/modelIntake';
import * as MD from './src/data/modelLifecycleRegistry';
import * as EP from './src/utils/exactPricing';
import * as PR from './src/utils/modelDiscovery';
import { writeFileSync } from 'node:fs';
const F = '${FAKE}', M = { provider: 'xai' as const, model: F };
const files = (rs: string[]) => rs.map(r => /^\\\`([^\\\`]+)\\\`/.exec(r)?.[1] ?? r);
const rows = () => MIN.parameterRows(M).map(r => ({ field: r.field, state: r.state, value: r.value, sent: r.sent }));
const price = EP.exactCreativePrice('xai', F);
const before = { missing: MIN.readinessMissing(M), stage: MIN.intakeStage(M) };
MIN.markReady(M);
const after = { stage: MIN.intakeStage(M) };
const brief = MIN.integrationBrief(M);
const out = {
  kind: { class: MD.modelClassFrom('xai', F), intake: MIN.intakeKind(M), generative: MIN.generativeKind(M) },
  essentials: { ids: MIN.essentialsFor(M), missing: MIN.essentialsMissing(M) },
  price: { status: price.status, unit: price.unit, points: price.points, authority: PR.pricingAuthorityFor('xai', F).resolved },
  rows: rows(), before, after,
  report: MI.integrationReport('xai', F, ${NOW}),
  requestShape: MI.REQUEST_SHAPE_TESTS.find(t => t.models.includes(F)) ?? null,
  registries: files(MIN.registriesToTouch(M)),
  wiring: (() => { const w = MIN.wiring(M); return { wired: w.wired, resolves: w.resolves, gaps: w.gaps }; })(),
  facts: MIN.factsChecklist(M).map(f => [f.id, f.known, f.detail ?? null]),
  brief,
};
writeFileSync(process.argv[2], JSON.stringify(out));
`;
const RUNNER = `
const [entry, label, jsonPath] = process.argv.slice(1);
const { runBundledTestDetailed } = await import(process.cwd() + '/scripts/run-bundled-test.mjs');
const r = await runBundledTestDetailed(entry, label, [jsonPath], { capture: true });
if (r.buildError || r.exitCode !== 0 || r.timedOut) { console.error('PROBE FAILED', r.buildError ?? '', r.stdout ?? '', r.stderr ?? ''); process.exit(1); }
`;
function probeOnCopy(): { out: any; ms: number } {
  const t0 = Date.now();
  const repo = resolve('.');
  const dir = mkdtempSync(join(tmpdir(), 'locai-gate-g-'));
  try {
    cpSync(join(repo, 'src'), join(dir, 'src'), { recursive: true });
    mkdirSync(join(dir, 'tests'), { recursive: true });
    cpSync(join(repo, 'tests/support'), join(dir, 'tests/support'), { recursive: true });
    symlinkSync(join(repo, 'node_modules'), join(dir, 'node_modules'), 'dir');
    symlinkSync(join(repo, 'scripts'), join(dir, 'scripts'), 'dir');   // v6.8.8.10 s3 Gate A: src reaches scripts/gemini-live-wire.mjs (the Live model list), so the copy sees the real scripts
    // ONE record in the generative record file
    const f = join(dir, 'src/data/generativeModelContracts.ts');
    let s = readFileSync(f, 'utf8');
    const head = 'export const GENERATIVE_MODEL_CONTRACTS: readonly GenerativeModelContract[] = [';
    const at = s.indexOf(head);
    assert.ok(at >= 0 && s.indexOf('];', at) > at, 'the generative record list has the expected shape (the test patches a copy of it; it does not pin which models are in it)');
    const close = s.indexOf('];', at);
    s = `${s.slice(0, at)}${FAKE_RECORD}\n${s.slice(at, close)}, TESTIUM_VIDEO${s.slice(close)}`;
    writeFileSync(f, s);
    writeFileSync(join(dir, 'probe.ts'), PROBE);
    const jsonPath = join(dir, 'probe.json');
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', RUNNER, join(dir, 'probe.ts'), 'gate-g-probe', jsonPath], { cwd: repo, encoding: 'utf8' });
    assert.equal(r.status, 0, `the probe bundled and ran against the copy: ${r.stdout}${r.stderr}`.slice(0, 3000));
    assert.ok(existsSync(jsonPath), 'the probe wrote its answers');
    return { out: JSON.parse(readFileSync(jsonPath, 'utf8')), ms: Date.now() - t0 };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const probed = probeOnCopy();
console.log(`G3 probe on a copy of src/: ${probed.ms} ms`);
const P = probed.out;

proves({ claim, id: ID('g3.a_video_model_written_once_appears_on_the_intake'), evidence: 'production-behavior', sourceRef: 'generativeModelContracts record → modelClassFrom, exactCreativePrice, parameterRows, readinessMissing, intakeStage, integrationReport, REQUEST_SHAPE_TESTS, registriesToTouch (bundled copy)' }, () => {
  assert.deepEqual(P.kind, { class: 'video', intake: 'video', generative: 'video' }, 'its kind is its record\'s');
  assert.deepEqual(P.essentials, { ids: ['id', 'price', 'kind'], missing: [] }, 'id, price and kind, all known from the record (no context window, thinking or tools asked)');
  assert.equal(P.price.status, 'exact'); assert.equal(P.price.unit, 'per second of video'); assert.equal(P.price.authority, true, 'the price resolves');
  assert.deepEqual(P.price.points, [{ label: '480p', usd: 0.05 }, { label: '720p', usd: 0.07 }]);
  const sent = P.rows.filter((r: any) => r.sent.length);
  assert.deepEqual(sent.map((r: any) => r.field).sort(), ['gen.aspectRatio', 'gen.duration', 'gen.resolution'], `its wire fields are the ones its record lists, and are required: ${JSON.stringify(sent)}`);
  assert.ok(sent.every((r: any) => r.state === 'known'), 'each is known from the record');
  assert.equal(sent.find((r: any) => r.field === 'gen.duration').value, '4, 6, 8 seconds');
  assert.equal(sent.find((r: any) => r.field === 'gen.aspectRatio').value, '16:9 or 9:16', 'what a listed field takes, from wire.accepts');
  assert.deepEqual(P.before.missing, [], 'nothing stands between it and Mark ready');
  assert.equal(P.before.stage, 2, 'before Mark ready: facts gathered');
  assert.equal(P.after.stage, 3, 'Mark ready is reachable and moves it to Ready to wire in');
  /* the gaps the record does not cover: Generate must offer it, and its test must be registered; the record itself, price and test entry are covered */
  assert.deepEqual(P.report.gaps, ['not-selectable:generate', 'test-not-registered'], 'only what the record cannot cover');
  assert.ok(!P.report.gaps.includes('no-generative-record') && !P.report.gaps.includes('price-unresolved') && !P.report.gaps.includes('no-request-shape-test'), 'record, price and the test entry are read from the record');
  assert.deepEqual(P.requestShape, { file: MISSING_TEST, provider: 'xai', models: [FAKE] }, 'REQUEST_SHAPE_TESTS has the record\'s test');
  assert.equal(P.registries.length, 4, `registries: ${P.registries}`);
  assert.ok(/VIDEO_MODELS/.test(P.registries[0]), `the Generate video list its surface gap points at: ${P.registries[0]}`);
  assert.deepEqual(P.registries.slice(1), ['src/utils/bench/suites.ts', 'src/utils/bench/planIntent.ts', 'docs/TEST_DISPOSITION.md'], 'then the three places that register its test; the record file is not asked for again');
  assert.equal(P.wiring.wired, false); assert.equal(P.wiring.resolves, true, 'it resolves (record and price)');
});

proves({ claim, id: ID('g3.its_brief_names_the_one_record_file'), evidence: 'production-behavior', sourceRef: 'modelIntake.integrationBrief (bundled copy)' }, () => {
  assert.ok(P.brief.includes('src/data/generativeModelContracts.ts'));
  assert.ok(!/exactModelContracts|geminiArgonContract/.test(P.brief), 'never a chat record');
  const unknown = P.brief.split('\n').filter((l: string) => /^- [^:]+: NOT KNOWN YET/.test(l));
  assert.deepEqual(unknown, ['- Other names: NOT KNOWN YET', '- Retirement date: NOT KNOWN YET'], 'the only facts left to find are the two lifecycle notes, which no request sends and Mark ready does not wait for');
});

/* ── G4 · the intake for real models ─────────────────────────────────────────────────────────────────────────────────────────── */
const LITE = { provider: 'xai' as const, model: 'grok-imagine-video-1.5-lite' };
proves({ claim, id: ID('g4.lite_is_wired_in_with_essentials_id_price_kind'), evidence: 'production-behavior', sourceRef: 'modelIntake essentialsFor, readinessMissing, wiring, intakeStage for Imagine Video 1.5 Lite' }, () => {
  __resetIntakeForTests();
  assert.deepEqual([...essentialsFor(LITE)], ['id', 'price', 'kind'], 'no context, thinking or tools');
  const facts = factsChecklist(LITE);
  assert.deepEqual(facts.map(f => f.id), ['id', 'price', 'kind']);
  assert.ok(facts.every(f => f.known), JSON.stringify(facts));
  assert.match(facts[1].detail!, /^\$0\.02 to \$0\.14 per second of video \(480p \$0\.02, 720p \$0\.03, 1080p \$0\.14\)/);
  assert.match(facts[2].detail!, /^video · its record/);
  assert.deepEqual(essentialsMissing(LITE), []);
  assert.deepEqual(readinessMissing(LITE), [], 'nothing missing: the record knows what its request sends');
  const sent = parameterRows(LITE).filter(r => r.sent.length).map(r => r.field).sort();
  assert.deepEqual(sent, ['gen.duration', 'gen.resolution'], 'it is sent length and resolution; aspect ratio and audio are fields the builder has that the record does not list');
  const notSent = parameterRows(LITE).filter(r => r.value === 'not sent to this model').map(r => r.field).sort();
  assert.deepEqual(notSent, ['gen.aspectRatio', 'gen.audio'], 'those two read "not sent to this model", and are not asked');
  assert.deepEqual(integrationReport('xai', LITE.model, NOW).gaps, [], 'zero gaps');
  const w = wiring(LITE);
  assert.equal(w.wired, true); assert.deepEqual(w.gaps, []); assert.deepEqual(w.surfaces, [{ surface: 'generate', selectable: true }]);
  assert.equal(intakeStage(LITE), 4, 'Wired in (stage 4); Proven needs a real message');
  assert.deepEqual(registriesToTouch(LITE), [], 'nothing to touch');
});

proves({ claim, id: ID('g4.a_veo_style_unknown_id_lists_the_fields_veo_sends_as_missing'), evidence: 'production-behavior', sourceRef: 'modelIntake.readinessMissing for an unknown Google id whose methods are predictLongRunning' }, () => {
  __resetIntakeForTests();
  const veo = { provider: 'gemini' as const, model: 'veo-9.9-testgen-preview', facts: { capabilities: LONG, observedAvailability: 'listed' as const, fetchedAt: NOW } };
  assert.equal(intakeKind(veo), 'video');
  assert.deepEqual(readinessMissing(veo), ['Price', 'Resolution', 'Aspect ratio', 'Length in seconds', 'What to leave out (negative prompt)'], 'Price, then each field Veo\'s request sends');
  assert.deepEqual(essentialsMissing(veo), ['Price'], 'the one essential it lacks');
  assert.ok(!readinessMissing(veo).some(l => /context|thinking|tools|longest/i.test(l)), 'no chat fact is asked of it');
  assert.equal(factsChecklist(veo).find(f => f.id === 'kind')!.detail!.startsWith('video · Google\'s model list says how it is called (predictLongRunning)'), true);
  assert.equal(intakeStage(veo), 1, 'it is only spotted');
  const rep = integrationReport('gemini', veo.model, NOW);
  assert.deepEqual(rep.gaps, ['no-generative-record', 'price-unresolved', 'not-selectable:generate', 'no-request-shape-test']);
  /* the same id with nothing known about its kind reads as chat and is asked for chat facts */
  assert.ok(readinessMissing({ provider: 'gemini', model: 'gemini-9-mystery' }).includes('Context window'), 'the control: a plain id with no facts is a chat model');
});

/* ── G5 · the brief ──────────────────────────────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('g5.an_image_or_video_brief_names_the_generative_record_and_its_test_never_a_chat_record'), evidence: 'production-behavior', sourceRef: 'modelIntake.integrationBrief for an image id and a video id' }, () => {
  __resetIntakeForTests();
  const briefs = [
    integrationBrief({ provider: 'openai', model: 'gpt-image-9', label: 'GPT Image 9' }),
    integrationBrief({ provider: 'gemini', model: 'veo-9.9-testgen-preview', facts: { capabilities: LONG, observedAvailability: 'listed', fetchedAt: NOW } }),
    integrationBrief({ provider: 'xai', model: 'grok-imagine-video-9-x' }),
  ];
  for (const b of briefs) {
    assert.match(b, /Write the model ONCE, as one record in `src\/data\/generativeModelContracts\.ts`/);
    assert.ok(b.includes('IMAGINE_VIDEO_LITE'), 'it says which record to copy the shape of');
    assert.ok(!/exactModelContracts|geminiArgonContract|Squad roster entry wired/.test(b), 'never a chat record, never the Squad line');
    assert.match(b, /Squad and the chat surfaces do not apply\. It must be offered in Generate/);
    assert.match(b, /A deterministic request-shape test that sends the model through its real request builder/);
    const toTouch = b.split('## Registries to touch')[1].split('## Squad')[0];
    assert.ok(toTouch.includes('`src/data/generativeModelContracts.ts`'), 'the registries list the record file');
    assert.ok(toTouch.includes('`tests/provider-wire/`'), 'and the request-shape test path');
    assert.ok(!/Interact, Projects, Roundtable/.test(b), 'no chat surface is asked');
    assert.ok(!/context window|Longest reply|Function calling/i.test(b), 'no chat fact is asked');
  }
  assert.match(briefs[0], /^# Wire in GPT Image 9/);
  assert.match(briefs[0], /an image model/); assert.match(briefs[1], /a video model/);
  assert.match(briefs[1], /Google's model list says how it is called \(predictLongRunning\)/);
  /* a chat id is still pointed at its chat record */
  const chat = integrationBrief({ provider: 'openai', model: 'gpt-9-listed-only' });
  assert.ok(chat.includes('src/data/exactModelContracts.ts') && !chat.includes('generativeModelContracts'), 'a chat model is still pointed at its chat record');
});

proves({ claim, id: ID('g5.the_request_shape_registry_reads_generative_records'), evidence: 'production-behavior', sourceRef: 'modelIntegration.REQUEST_SHAPE_TESTS' }, () => {
  const lite = REQUEST_SHAPE_TESTS.find(t => t.models.includes('grok-imagine-video-1.5-lite'));
  assert.deepEqual(lite, { file: 'tests/provider-wire/v6834-lite-basic.ts', provider: 'xai', models: ['grok-imagine-video-1.5-lite'] });
});

finishEvidenceSuite();
