// v6.8.8.9 session 6, Gate 0b (Gemma is her own model). Proved at the seams (house rules 19, 20, 22): the real modelConfig over the
// real saved record, the real worker functions (python, loaded as a module, its generate driven with a stand-in runtime `stream`), the real
// page responder over a stand-in launcher, the real Skills table and use rows, the real telemetry store and use log's summing. The local
// models are read from scripts/local-models.json (nothing here names which profile is second except as "the one that is not the default");
// a third profile is a made-up object given to the pure functions. Made-up values, no model, no Mac, no network. $0.
// Proves: 1 (0b.1) two profiles' sections are saved and read apart, changing one's sliders leaves the other's, an old saved `qwen`
//   record is Qwen's while the other keeps its own defaults, the carried legacy default is not his, an invalid section falls back to its
//   defaults and is reported; a made-up third profile gets its own defaults, ranges' basis text and Top-K control with no code change;
//   the fingerprint names the profile; 2 (0b.2) the worker takes top-k from the request or the profile (1 to 200, a whole number) and
//   passes `top_k` to the runtime only when set (none: the call is byte for byte what it was), the page's request body carries `topK`
//   only when set; 3 (0b.4) every tint a profile names is in LOCAL_TINTS and has exactly one colour rule the card, her parameters and
//   Conversation style all match, with no per-surface repeats; 4 (0b.5) deepBrainChangedAt follows the Deep brain setting (the line
//   itself is mounted in v6889-s6-gate-0b-ui.tsx); 5 (0b.6) the seat-facing names follow the seat, the Skills table has a column per
//   local model, the launcher's summary keeps a local run's model, and the use rows are one per local model used today.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localDefaults, localControls, localValuesFor, loadModelConfig, modelConfigValues, resetModelConfigForTests, saveModelSection, configReceipt, configId, controlsFor, sectionProblems, DEFAULT_VALUES, SECTION_LABEL, MODEL_CARDS, modelCardFor } from '../../src/utils/tai/modelConfig';
import { DEEP_BRAIN_KEY, LOCAL_MODEL_KEY, LEGACY_LOCAL_KEY, LOCAL_MODEL_PROFILES, localModelOf, nameOf, seatedLocalModel, seatedName, localLabelOf, type LocalModelProfile } from '../../src/utils/tai/localModels';
import { LOCAL_TINTS, accentOfCard, localAccent } from '../../src/utils/tai/brainAccent';
import { deepBrainChangedAt, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { appleRefusalReply } from '../../src/utils/tai/brains/appleBrain';
import { DEEP_FALLBACK_OPTIONS } from '../../src/utils/tai/brains/deepChoice';
import { TRANSPORT_LABEL } from '../../src/utils/tai/host';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { skillRows, localKeyOfRun } from '../../src/utils/tai/insights/skillsView';
import { brainUseRows, type BrainUse } from '../../src/utils/tai/brains/brainUse';
import { createTelemetryStore } from '../../scripts/tai-store/telemetry.mjs';
import { localUseOf } from '../../scripts/locai-paid-account.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; profiles: Array<LocalModelProfile & { tint: string; measure?: { sampling: unknown[] } }> };
const A = FILE.profiles.find(p => p.key === FILE.default)!, B = FILE.profiles.find(p => p.key !== FILE.default)!;
assert.ok(A && B, 'the file lists a default profile and another');
const RECORD = 'locai.tai.modelConfig.v1';
const seat = (key: string | null) => { if (key) globalThis.localStorage.setItem(DEEP_BRAIN_KEY, key); else globalThis.localStorage.removeItem(DEEP_BRAIN_KEY); globalThis.localStorage.removeItem(LOCAL_MODEL_KEY); };
const record = (values: unknown) => { resetModelConfigForTests(); globalThis.localStorage.setItem(RECORD, JSON.stringify({ schema: 'locai.tai.modelConfig/1', values, savedAt: 1 })); };
const saved = () => JSON.parse(globalThis.localStorage.getItem(RECORD)!);
const reset = () => { seat(null); resetModelConfigForTests(); };
/** A made-up third local model (not in the file): its own sampling and a top-k of its own. */
const MADE: LocalModelProfile = { ...A, key: 'made-up-3', id: 'made-up/made-up-3', label: 'Made Up Third 7B', name: 'Third', sampling: { temperature: 0.7, topP: 0.8, topK: 50 }, tint: 'made-up' } as LocalModelProfile;
const MADE_NO_K: LocalModelProfile = { ...MADE, key: 'made-up-4', label: 'Made Up Fourth', sampling: { temperature: 0.2, topP: 0.9, topK: null } } as LocalModelProfile;

/* ───────────────────────── 1. 0b.1: parameters per profile ───────────────────────── */
proves({ ...C, id: 'v6889s6.0b_1.two_profiles_sections_are_saved_and_read_apart_changing_one_leaves_the_other', sourceRef: 'modelConfig.ts saveModelSection, loadModelConfig, localValuesFor' }, () => {
  reset();
  seat(A.key); assert.deepEqual(modelConfigValues().qwen, localDefaults(A), 'nothing saved: the seated profile\'s own defaults');
  saveModelSection('qwen', { temperature: 0.2, topP: 0.9, topK: null, maxTokens: 256 }, 1);
  seat(B.key); assert.deepEqual(modelConfigValues().qwen, localDefaults(B), `${B.label} keeps her own defaults; ${A.label}'s sliders are not hers`);
  saveModelSection('qwen', { temperature: 0.9, topP: 0.8, topK: 40, maxTokens: 128 }, 2);
  assert.deepEqual(modelConfigValues().qwen, { temperature: 0.9, topP: 0.8, topK: 40, maxTokens: 128 });
  seat(A.key); assert.deepEqual(modelConfigValues().qwen, { temperature: 0.2, topP: 0.9, topK: null, maxTokens: 256 }, `${A.label}'s values are as he left them`);
  assert.deepEqual(localValuesFor(B.key), { temperature: 0.9, topP: 0.8, topK: 40, maxTokens: 128 }, 'one model\'s values read while the other is seated');
  assert.deepEqual(localValuesFor(A.key), modelConfigValues().qwen);
  assert.equal(localValuesFor('not-a-profile'), null);
  // changing B's sliders again leaves A's alone
  seat(B.key); saveModelSection('qwen', { temperature: 0.5, topP: 0.8, topK: 40, maxTokens: 128 }, 3);
  assert.equal(localValuesFor(A.key)!.temperature, 0.2); assert.equal(localValuesFor(B.key)!.temperature, 0.5);
  // the record: one `local` section per profile key, no `qwen`; another section saved later keeps both
  assert.deepEqual(Object.keys(saved().values.local).sort(), [A.key, B.key].sort()); assert.ok(!('qwen' in saved().values), 'the record has no shared `qwen` section any more');
  saveModelSection('apple', { temperature: 0.4, maxTokens: 320, guardrails: 'default' }, 4);
  assert.deepEqual(Object.keys(saved().values.local).sort(), [A.key, B.key].sort(), 'saving Apple keeps both local sections'); assert.equal(localValuesFor(A.key)!.temperature, 0.2);
  // restoring defaults restores the seated model's, not the other's
  seat(A.key); saveModelSection('qwen', { ...localDefaults(A) }, 5); assert.deepEqual(modelConfigValues().qwen, localDefaults(A)); assert.equal(localValuesFor(B.key)!.temperature, 0.5);
  // refused, never clamped: top-k is a whole number 1 to 200 (null is Off)
  for (const bad of [0, 201, 1.5, -3]) assert.throws(() => saveModelSection('qwen', { ...localDefaults(A), topK: bad }), /Not saved/, `topK ${bad}`);
  saveModelSection('qwen', { ...localDefaults(A), topK: 64 }); assert.equal(modelConfigValues().qwen.topK, 64); saveModelSection('qwen', { ...localDefaults(A), topK: null }); assert.equal(modelConfigValues().qwen.topK, null);
  reset();
});

proves({ ...C, id: 'v6889s6.0b_1.an_old_saved_qwen_record_becomes_qwens_while_the_other_model_keeps_her_defaults', sourceRef: 'modelConfig.ts savedLocal (LEGACY_LOCAL_KEY), carriedLegacyQwen' }, () => {
  const qwen = localModelOf(LEGACY_LOCAL_KEY)!; assert.ok(qwen, 'the legacy key names a profile in the file');
  const other = FILE.profiles.find(p => p.key !== qwen.key)!;
  record({ qwen: { temperature: 0.45, topP: 0.9, maxTokens: 384 } });
  seat(qwen.key); assert.deepEqual(modelConfigValues().qwen, { temperature: 0.45, topP: 0.9, topK: qwen.sampling.topK ?? null, maxTokens: 384 }, 'his saved values are Qwen\'s, kept');
  seat(other.key); assert.deepEqual(modelConfigValues().qwen, localDefaults(other), `${other.label} keeps her own defaults: the old record is not hers`);
  assert.deepEqual(loadModelConfig().restored, [], 'nothing is reported as lost'); assert.equal(localValuesFor(qwen.key)!.temperature, 0.45); assert.deepEqual(localValuesFor(other.key), localDefaults(other));
  // saving the other model leaves Qwen's old values; the record is rewritten with a section for each
  saveModelSection('qwen', { ...localDefaults(other), temperature: 0.7 }, 9);
  assert.equal(localValuesFor(qwen.key)!.temperature, 0.45); assert.equal(localValuesFor(other.key)!.temperature, 0.7); assert.deepEqual(Object.keys(saved().values.local).sort(), [qwen.key, other.key].sort());
  // the legacy default he never chose (0.6, 0.95, 512) is not his: Qwen follows its profile
  record({ qwen: { temperature: 0.6, topP: 0.95, maxTokens: 512 } }); seat(qwen.key); assert.deepEqual(modelConfigValues().qwen, localDefaults(qwen), 'the carried default reads as not his');
  // a section that fails validation falls back to its defaults, reported; the other is untouched
  record({ local: { [A.key]: { temperature: 5, topP: 0.95, topK: null, maxTokens: 512 }, [B.key]: { temperature: 0.55, topP: 0.9, topK: 64, maxTokens: 256 } } });
  seat(A.key); assert.deepEqual(modelConfigValues().qwen, localDefaults(A)); assert.deepEqual(loadModelConfig().restored, ['qwen']);
  seat(B.key); assert.deepEqual(modelConfigValues().qwen, { temperature: 0.55, topP: 0.9, topK: 64, maxTokens: 256 }); assert.deepEqual(loadModelConfig().restored, []);
  // a section for a profile that is no longer listed is ignored
  record({ local: { 'gone-model': { temperature: 0.1, topP: 0.9, topK: null, maxTokens: 256 } } }); seat(A.key); assert.deepEqual(modelConfigValues().qwen, localDefaults(A));
  reset();
});

proves({ ...C, id: 'v6889s6.0b_1.a_made_up_third_profile_gets_its_own_defaults_ranges_basis_and_heading_with_no_code_change', sourceRef: 'modelConfig.ts localDefaults, localControls, sectionProblems' }, () => {
  assert.deepEqual(localDefaults(MADE), { temperature: 0.7, topP: 0.8, topK: 50, maxTokens: 512 }); assert.deepEqual(localDefaults(MADE_NO_K), { temperature: 0.2, topP: 0.9, topK: null, maxTokens: 512 });
  const c = localControls(MADE), by = (k: string) => c.find(x => x.key === k) as Extract<(typeof c)[number], { kind: 'number' }>;
  assert.deepEqual(c.map(x => x.key), ['temperature', 'topP', 'topK', 'maxTokens']);
  assert.equal(by('temperature').defaultValue, 0.7); assert.equal(by('topP').defaultValue, 0.8); assert.equal(by('topK').defaultValue, 50); assert.equal(by('maxTokens').defaultValue, 512);
  for (const k of ['temperature', 'topP', 'topK']) assert.ok(by(k).basis.includes(MADE.label), `${k}: the basis text names the profile: ${by(k).basis}`);
  assert.ok(by('temperature').basis.includes('0.7') && by('topP').basis.includes('0.8') && by('topK').basis.includes('50'));
  assert.ok(!c.some(x => /Qwen|Gemma/.test(x.basis)), 'no other model\'s name in a third model\'s texts');
  assert.deepEqual([by('topK').min, by('topK').max, by('topK').step, by('topK').nullLabel, by('topK').binding], [1, 200, 1, 'Off', 'turn']);
  const none = localControls(MADE_NO_K), k = none.find(x => x.key === 'topK') as { defaultValue: number | null; basis: string };
  assert.equal(k.defaultValue, null); assert.match(k.basis, /off/i); assert.ok(k.basis.includes(MADE_NO_K.label));
  // validation is the profile's: a made-up profile's own values pass, an out-of-range top-k does not
  assert.deepEqual(sectionProblems('qwen', { temperature: 0.7, topP: 0.8, topK: 50, maxTokens: 512 }, MADE), []);
  assert.ok(sectionProblems('qwen', { temperature: 0.7, topP: 0.8, topK: 201, maxTokens: 512 }, MADE).some(p => p.includes('topK')));
  assert.ok(sectionProblems('qwen', { temperature: 0.7, topP: 0.8, maxTokens: 512 }, MADE).some(p => p.includes('topK')), 'a section with no top-k at all is not whole');
  // the seated profiles of the file: defaults, basis text and heading come from the seated profile, never from the default model
  for (const p of [A, B]) {
    reset(); seat(p.key);
    assert.deepEqual(DEFAULT_VALUES.qwen, localDefaults(p), `${p.key}: DEFAULT_VALUES.qwen follows the seat`); assert.equal(SECTION_LABEL.qwen, p.label, 'the heading is the seated model\'s');
    const q = controlsFor('qwen'); assert.ok(q.find(x => x.key === 'temperature')!.basis.includes(p.label), `${p.key}: the basis names ${p.label}`);
    assert.ok(!q.some(x => x.basis.includes(FILE.profiles.find(o => o.key !== p.key)!.label)), 'and not the other model');
    const topK = q.find(x => x.key === 'topK')!; assert.equal(topK.kind, 'number'); assert.equal((topK as { nullLabel?: string }).nullLabel, 'Off');
    const card = modelCardFor(MODEL_CARDS.find(x => x.id === 'qwen-apple')!, 'qwen'); assert.equal(card.title, `${nameOf(p)} + Apple`);
  }
  reset();
});

proves({ ...C, id: 'v6889s6.0b_1.the_settings_fingerprint_names_the_profile', sourceRef: 'modelConfig.ts configReceipt, configId' }, () => {
  const v = { temperature: 0.3, topP: 0.95, topK: null, maxTokens: 512 };
  reset(); seat(A.key); const ra = configReceipt('qwen', v); seat(B.key); const rb = configReceipt('qwen', v);
  assert.notEqual(ra.configId, rb.configId, 'the same values under two seats are two fingerprints'); assert.equal(ra.profile, A.key); assert.equal(rb.profile, B.key);
  assert.equal(ra.configId, configId(`qwen:${A.key}`, v)); assert.match(ra.configId, /^tcfg-[0-9a-f]{16}$/); assert.equal(ra.section, 'qwen'); assert.deepEqual(ra.values, v);
  assert.equal(configReceipt('qwen', v).configId, rb.configId, 'stable for one seat'); seat(B.key);
  assert.notEqual(configReceipt('qwen', { ...v, topK: 64 }).configId, rb.configId, 'a changed value is another fingerprint');
  assert.equal(configReceipt('qwen').defaults, true, 'the seat\'s own defaults say so'); assert.equal(configReceipt('qwen', { ...v, temperature: 0.9 }).defaults, false);
  assert.ok(!('profile' in configReceipt('apple')), 'only the local section names a profile'); assert.equal(configReceipt('apple').configId, configId('apple', configReceipt('apple').values));
  reset();
});

/* ───────────────────────── 2. 0b.2: top-k at the worker and the page ───────────────────────── */
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const workerPath = join(process.cwd(), 'scripts/locai-qwen-worker.py');
const load = `import importlib.util, json, threading\nspec=importlib.util.spec_from_file_location('w', ${JSON.stringify(workerPath)}); w=importlib.util.module_from_spec(spec); spec.loader.exec_module(w)\n`;
const py = (script: string, env: Record<string, string> = {}) => { const r = spawnSync(python, ['-c', load + script], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '', ...env } }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout.trim().split('\n').at(-1)!); };
/** A MlxRuntime with a stand-in `stream`: what its generate hands the runtime, for one sampling. */
const RUNTIME = `
seen=[]
class Mx:
    def clear_cache(self): pass
    def get_active_memory(self): return 0
rt=w.MlxRuntime.__new__(w.MlxRuntime)
rt.stream=lambda *a, **k: (seen.append(k), iter(()))[1]
rt.mx=Mx(); rt.model=object(); rt.processor=object(); rt.apc=None; rt.prefill_abort=False; rt.tool_module=None; rt.features={"tools":{}}; rt.special_tokens=[]
rt.prompt=lambda messages, mt, imgtok, keep, tools, audio=False: ("p", 3, {"dropped":0,"retainedIndexes":[0],"keptDropped":False})
rt._arm_warm_abort=lambda *a, **k: None
def runtime_got(s):
    seen.clear(); list(rt.generate([{"role":"user","content":"hi"}], 8, threading.Event(), sampling=s, _abort=False, _apc=False))
    return {k: v for k, v in seen[0].items() if k in ("temperature", "top_p", "top_k")}
`;

proves({ ...C, id: 'v6889s6.0b_2.the_workers_call_carries_top_k_only_when_the_request_or_the_profile_sets_it', sourceRef: 'scripts/locai-qwen-worker.py validate_sampling, top_k_kwargs, MlxRuntime.generate' }, () => {
  assert.ok(python, 'python3 is here');
  const j = py(`print(json.dumps([w.top_k_kwargs({}), w.top_k_kwargs(None), w.top_k_kwargs({"topK": None}), w.top_k_kwargs({"topK": 64}), w.top_k_kwargs({"topK": True}), w.top_k_kwargs({"temperature": 0.3, "topP": 0.95}), w.validate_sampling({}), w.validate_sampling({"topK": 64}), w.validate_sampling({"topK": 1}), w.validate_sampling({"topK": 200}), w.validate_sampling({"topK": None, "temperature": 0.5})]))`);
  assert.deepEqual(j.slice(0, 6), [{}, {}, {}, { top_k: 64 }, {}, {}], 'top_k only for a whole number set');
  const profile = FILE.profiles.find(p => p.key === FILE.default)!.sampling;
  assert.deepEqual(j[6], { temperature: profile.temperature, topP: profile.topP, ...(profile.topK != null ? { topK: profile.topK } : {}) }, 'no top-k sent: the sampling is exactly as before');
  assert.deepEqual(j[7], { ...j[6], topK: 64 }); assert.equal(j[8].topK, 1); assert.equal(j[9].topK, 200); assert.deepEqual(j[10], { ...j[6], temperature: 0.5 }, 'a null top-k is none');
  // refused by the worker itself: 0, 201, 1.5, true, a string, a negative
  const refused = py(`out=[]
for bad in [0, 201, 1.5, True, "5", -1, 64.0]:
    try: w.validate_sampling({"topK": bad}); out.append(None)
    except w.WorkerError as e: out.append([e.code if hasattr(e, "code") else str(e.args[0]), str(e)])
print(json.dumps(out))`);
  const all = refused as Array<[string, string] | null>;
  for (const [i, bad] of [0, 201, 1.5, true, '"5"', -1, 64.0].entries()) assert.ok(all[i], `topK ${bad} is refused`);
  assert.ok(all.slice(0, 6).every(x => x && /sampling/.test(JSON.stringify(x)) && /topK/.test(JSON.stringify(x))), 'the refusal is a sampling error naming topK');
  // the call to the runtime: top_k only when set; with none set the arguments are byte for byte as before
  const calls = py(`${RUNTIME}\nprint(json.dumps([runtime_got(None), runtime_got({"temperature": 0.3, "topP": 0.95}), runtime_got({"temperature": 0.3, "topP": 0.95, "topK": 64}), runtime_got({"temperature": 0, "topP": 0.95, "topK": 1})]))`);
  assert.deepEqual(calls[0], { temperature: profile.temperature, top_p: profile.topP, ...(profile.topK != null ? { top_k: profile.topK } : {}) }, 'no sampling given: the profile\'s');
  assert.deepEqual(calls[1], { temperature: 0.3, top_p: 0.95 }, 'no topK: no top_k key at all'); assert.deepEqual(calls[2], { temperature: 0.3, top_p: 0.95, top_k: 64 }); assert.deepEqual(calls[3], { temperature: 0, top_p: 0.95, top_k: 1 });
  // a profile that sets top-k: the worker's default carries it, a request overrides it, a request of null (Off) is the profile's own again
  const fromProfile = py(`${RUNTIME}\nw.DEFAULT_TOP_K = 40\nprint(json.dumps([w.validate_sampling({}), w.validate_sampling({"topK": 7}), runtime_got(None), runtime_got(w.validate_sampling({}))]))`);
  assert.equal(fromProfile[0].topK, 40); assert.equal(fromProfile[1].topK, 7); assert.equal(fromProfile[2].top_k, 40); assert.equal(fromProfile[3].top_k, 40);
  // each profile of the file: the worker loaded as that profile reads its own top-k (null: none)
  for (const p of FILE.profiles) assert.equal(py('print(json.dumps(w.DEFAULT_TOP_K))', { LOCAI_LOCAL_MODEL: p.key }), p.sampling.topK ?? null, `${p.key}: the worker's default top-k is the profile's`);
});

const IDENTITY = { id: A.id, runtime: A.runtime, runtimeVersion: A.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: A.contextTokens ?? 16384, fixture: false };
function launcherStandIn() {
  const bodies: Array<Record<string, unknown>> = [], raw: string[] = [];
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) return json({ remembered: true, ms: 1 });
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    raw.push(String(init!.body)); const body = JSON.parse(String(init!.body)); bodies.push(body);
    const frames = [{ type: 'started', identity: IDENTITY }, { type: 'text', text: 'Fine.' }, { type: 'metrics', outputTokens: 2, promptTokens: 20 }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { fetchImpl, bodies, raw };
}
await provesAsync({ ...C, id: 'v6889s6.0b_2.the_pages_request_body_carries_top_k_only_when_it_is_set', sourceRef: 'qwenResponder.ts createQwenResponder (body: topK only for a whole number); host.ts sampling' }, async () => {
  const ask = async (sampling: Record<string, unknown> | null) => {
    const L = launcherStandIn();
    const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, ...(sampling ? { getSampling: () => ({ configId: 'tcfg-made-up', ...sampling }) as never } : {}) } as never);
    await q.prepare!(new AbortController().signal); await q.respond('Hello', { turnIndex: 1 } as never);
    return { body: L.bodies.at(-1)!, raw: L.raw.at(-1)! };
  };
  const base = { temperature: 0.3, topP: 0.95, maxTokens: 512 };
  const none = await ask({ ...base, topK: null }), absent = await ask({ ...base }), set = await ask({ ...base, topK: 64 });
  // v6.8.8.10 s1 (0.3), rule 19: his "none" is an explicit null on the wire (the worker reads it as no top-k and not the profile's own); unset still sends no key.
  assert.ok('topK' in none.body && none.body.topK === null, 'a null top-k is sent as an explicit null'); assert.ok(!('topK' in absent.body), 'an unset top-k sends no key');
  const strip = (s: string) => s.replace(/"requestId":"[^"]*",?/, '');
  assert.notEqual(strip(none.raw), strip(absent.raw), 'null and absent are different requests: only the null names "no top-k"'); assert.equal(strip(none.raw).replace(',"topK":null', ''), strip(absent.raw), 'and they differ by that one field');
  assert.equal(set.body.topK, 64); assert.equal(set.body.temperature, 0.3); assert.equal(set.body.topP, 0.95);
  assert.deepEqual(Object.keys(set.body).filter(k => !(k in absent.body)), ['topK'], 'top-k is the only added field');
  assert.ok(!('topK' in (await ask({ ...base, topK: 1.5 })).body), 'a top-k that is not whole is not sent'); assert.ok(!('topK' in (await ask(null)).body), 'no card values: none');
  assert.equal((await ask({ ...base, topK: 200 })).body.topK, 200);
});

/* ───────────────────────── 3. 0b.4: one tint table ───────────────────────── */
const CSS_DIR = 'src/styles';
const css = readdirSync(CSS_DIR).filter(f => f.endsWith('.css')).map(f => ({ f, text: readFileSync(join(CSS_DIR, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') }));
/** The rules (selector, body) at the top level of a stylesheet, with @media blocks removed (the light scheme's table). */
function lightRules(text: string): Array<{ sel: string; body: string }> {
  let out = '', depth = 0, skip = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (!depth && ch === '@' && /^@media/.test(text.slice(i))) skip = true;
    if (!skip) out += ch;
    if (ch === '{') depth++; else if (ch === '}') { depth--; if (!depth && skip) skip = false; }
  }
  return [...out.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1]!.trim().replace(/\s+/g, ' '), body: m[2]! }));
}
proves({ ...C, id: 'v6889s6.0b_4.every_tint_a_profile_names_has_one_colour_rule_the_card_her_parameters_and_conversation_style_all_match', sourceRef: '70-v6852-tai-models.css (one tint table), brainAccent.ts LOCAL_TINTS' }, () => {
  const tints = [...new Set(FILE.profiles.map(p => p.tint))]; assert.ok(tints.length >= 2, 'the file names two or more tints');
  const all = css.flatMap(({ f, text }) => lightRules(text).map(r => ({ ...r, f })));
  const colour = all.filter(r => /--card-accent\s*:\s*#[0-9a-f]{3,8}/i.test(r.body));
  for (const t of tints) {
    assert.ok((LOCAL_TINTS as readonly string[]).includes(t), `${t}: in LOCAL_TINTS`);
    const mine = colour.filter(r => r.sel.split(',').some(s => s.trim() === `[data-provider="${t}"]`));
    assert.equal(mine.length, 1, `${t}: exactly one light colour rule on [data-provider="${t}"] (found ${mine.length})`);
    assert.equal(mine[0]!.f, '70-v6852-tai-models.css', 'in the one table');
    assert.ok(mine[0]!.sel.split(',').some(s => s.trim() === `.app-shell[data-tai-brain="${t}"]`), `${t}: the side rail's shell reads the same rule`);
    // anything carrying data-provider="<t>" matches it: the card, her parameters, Conversation style (none restates it)
    assert.equal(colour.filter(r => new RegExp(`\\.(taui-model-card|taui-model-settings|taui-style-tint)\\[data-provider="${t}"\\]`).test(r.sel)).length, 0, `${t}: no per-surface repeat`);
  }
  // every tint-colour rule in the stylesheets is that table's (the per-surface repeats are gone), and every accent in it is written once
  assert.deepEqual([...new Set(colour.map(r => r.f))], ['70-v6852-tai-models.css'], 'no other stylesheet colours an accent');
  assert.equal(all.filter(r => /\.(taui-model-settings|taui-style-tint|taui-model-card)\[data-provider=/.test(r.sel) && /--card-accent/.test(r.body)).length, 0);
  const selectors = colour.flatMap(r => r.sel.split(',').map(s => s.trim()).filter(s => /^\[data-provider=/.test(s)));
  assert.equal(new Set(selectors).size, selectors.length, 'each accent is written once');
  // the reset has no weight (:where), so a named accent always wins; no weighty reset remains on the three surfaces
  const reset = all.find(r => /--card-accent\s*:\s*var\(--accent\)/.test(r.body) && /taui-model-settings/.test(r.sel));
  assert.ok(reset, 'there is a reset'); assert.match(reset!.sel, /^:where\(/); for (const s of ['taui-model-card', 'taui-model-settings', 'taui-style-tint']) assert.ok(reset!.sel.includes(s), `${s} is reset by it`);
  assert.equal(all.filter(r => /--card-accent\s*:\s*var\(--accent\)/.test(r.body) && !/^:where\(/.test(r.sel) && /taui-(model-card|model-settings|style-tint)/.test(r.sel)).length, 0, 'no other reset to the default accent on these surfaces');
  // the dark scheme's colour is also written once per tint
  const dark = css.find(c => c.f === '70-v6852-tai-models.css')!.text.match(/@media \(prefers-color-scheme: dark\)\{[\s\S]*?\n\}/g)?.join('\n') ?? '';
  for (const t of tints.filter(x => dark.includes(`[data-provider="${x}"]`))) assert.equal(dark.split(`[data-provider="${t}"]`).length - 1, 1, `${t}: one dark colour`);
});

proves({ ...C, id: 'v6889s6.0b_4.the_tint_follows_the_seated_model_on_the_card_and_the_shell', sourceRef: 'brainAccent.ts localAccent, accentOfCard' }, () => {
  for (const p of FILE.profiles) { reset(); seat(p.key); assert.equal(localAccent(), p.tint); assert.equal(accentOfCard('qwen-apple'), p.tint, `${p.key}: the hybrid card wears ${p.tint}`); }
  reset();
});

/* ───────────────────────── 4. 0b.5: the Deep brain change marks the time ───────────────────────── */
proves({ ...C, id: 'v6889s6.0b_5.deepBrainChangedAt_follows_his_deep_brain_choice', sourceRef: 'deepSeat.ts saveDeepBrain, deepBrainChangedAt' }, () => {
  const before = deepBrainChangedAt(); assert.equal(before, 0, 'not changed since LocAI started');
  saveDeepBrain(B.key as never); const first = deepBrainChangedAt(); assert.ok(first > 0, 'choosing a model sets it');
  saveDeepBrain('pcc'); assert.ok(deepBrainChangedAt() >= first, 'and so does choosing the private cloud');
  reset();
});

/* ───────────────────────── 5. 0b.6: names follow the seat, a column and a use row per local model ───────────────────────── */
proves({ ...C, id: 'v6889s6.0b_6.the_seat_facing_names_follow_the_seat', sourceRef: 'appleBrain.ts appleRefusalReply; deepChoice.ts DEEP_FALLBACK_OPTIONS; host.ts TRANSPORT_LABEL' }, () => {
  for (const [p, other] of [[A, B], [B, A]] as const) {
    reset(); seat(p.key); const mine = nameOf(p), theirs = nameOf(other);
    assert.ok(appleRefusalReply().includes(`switch to ${mine}.`) && !appleRefusalReply().includes(theirs), appleRefusalReply());
    assert.equal(DEEP_FALLBACK_OPTIONS.find(o => o.value === 'cloud-pro-qwen')!.label, `Cloud Pro, then ${mine}`);
    assert.equal(TRANSPORT_LABEL['qwen-text'], `Local ${mine} · text only`); assert.equal(TRANSPORT_LABEL['qwen-local'], `${mine} + Apple voice (control)`);
    assert.equal(seatedName(), mine); assert.equal(seatedLocalModel().key, p.key);
  }
  reset();
});

const T = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning (never today)
const run = (id: string, at: number, extra: Record<string, unknown> = {}) => ({ runId: id, at, size: 'quick', engine: 'made-up', judge: null, samples: 4, passed: 3, graded: { good: 3 }, osBuild: null, failures: [], ...extra });
const summaryOf = (runs: unknown[], subject = 'qwen') => ({ generatedAt: T, range: '30d', since: 0, turns: 0, models: {}, skills: [{ skillId: 'typed-output', subject, runs }] }) as never;
const list = { skills: [{ id: 'typed-output', name: 'Typed output', judged: false, quickMs: 0, fullMs: 0, subjects: ['qwen'] }] } as never;
proves({ ...C, id: 'v6889s6.0b_6.the_skills_table_has_a_column_per_local_model_with_runs', sourceRef: 'insights/skillsView.ts skillRows, localKeyOfRun' }, () => {
  const qwen = localModelOf(LEGACY_LOCAL_KEY)!, other = FILE.profiles.find(p => p.key !== qwen.key)!;
  const runs = [run('r-old', T - 3000), run('r-q', T - 2000, { localModel: qwen.key }), run('r-g', T - 1000, { localModel: other.key, passed: 2 })];
  assert.equal(localKeyOfRun(runs[0] as never), LEGACY_LOCAL_KEY, 'a run with no model is Qwen\'s'); assert.equal(localKeyOfRun(runs[2] as never), other.key); assert.equal(localKeyOfRun({ ...runs[0]!, localModel: 'not-a-profile' } as never), LEGACY_LOCAL_KEY);
  // the seat is Qwen: his column holds his runs (the keyless one too), the other model's is its own column with her run only
  reset(); seat(qwen.key);
  const [row] = skillRows(summaryOf(runs), list, 'both', null), cols = row!.columns.filter(c => c.id !== 'keywords' && c.id !== 'apple');
  assert.deepEqual(cols.map(c => c.id), ['qwen', `qwen:${other.key}`]); assert.deepEqual(cols.map(c => c.name), [nameOf(qwen), nameOf(other)]);
  assert.deepEqual(cols.map(c => c.view.trend.length), [2, 1], 'two runs under his, one under hers'); assert.equal(cols[0]!.view.latest!.runId, 'r-q'); assert.equal(cols[1]!.view.latest!.runId, 'r-g'); assert.equal(cols[1]!.view.passRate, 50);
  // the seat is the other model: `qwen` is hers, Qwen's runs move to their own column
  seat(other.key);
  const swapped = skillRows(summaryOf(runs), list, 'both', null)[0]!.columns.filter(c => c.id.startsWith('qwen'));
  assert.deepEqual(swapped.map(c => c.id), ['qwen', `qwen:${qwen.key}`]); assert.deepEqual(swapped.map(c => c.name), [nameOf(other), nameOf(qwen)]);
  assert.equal(swapped[0]!.view.latest!.runId, 'r-g'); assert.equal(swapped[1]!.view.trend.length, 2);
  // only one model has runs: one local column, no empty column for the other
  const ids = () => skillRows(summaryOf([run('r-1', T)]), list, 'both', null)[0]!.columns.filter(c => c.id.startsWith('qwen')).map(c => c.id);
  seat(qwen.key); assert.deepEqual(ids(), ['qwen'], 'his keyless run only: one column, none for the other model');
  seat(other.key); assert.deepEqual(ids(), ['qwen', `qwen:${qwen.key}`], 'the seat\'s column stays (empty, hers) and his run sits in his own');
  // the model filter: Apple only shows no local column
  assert.deepEqual(skillRows(summaryOf(runs), list, 'apple', null)[0]!.columns.filter(c => c.id.startsWith('qwen')), []);
  reset();
});

proves({ ...C, id: 'v6889s6.0b_6.the_launcher_summary_keeps_the_local_model_of_a_local_run', sourceRef: 'scripts/tai-store/telemetry.mjs insightsSummary (skills[].runs[].localModel)' }, () => {
  const tel = createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-s6-0b-')), now: () => T });
  try {
    const put = (id: string, subject: string, at: number, extra: Record<string, unknown> = {}) => tel.putBench({ id: `${id}:typed-output:${subject}`, kind: 'evaluation', suiteId: 'typed-output', at, runId: id, subject, size: 'quick', engine: 'made-up',
      summary: { samples: 3, passed: 3, graded: { good: 3 } }, samples: [], fingerprint: { macOS: { build: '26B123' } }, ...extra });
    put('r1', 'qwen', T - 3000); put('r2', 'qwen', T - 2000, { localModel: B.key }); put('r3', 'qwen', T - 1000, { localModel: 'Not A Key!' }); put('r4', 'apple', T - 500, { localModel: B.key });
    const skills = (tel.insightsSummary({ range: '30d' }) as { skills: Array<{ subject: string; runs: Array<{ runId: string; localModel?: string }> }> }).skills;
    const q = skills.find(s => s.subject === 'qwen')!.runs, a = skills.find(s => s.subject === 'apple')!.runs;
    assert.equal(q.find(r => r.runId === 'r2')!.localModel, B.key, 'a local run keeps its model'); assert.ok(!('localModel' in q.find(r => r.runId === 'r1')!), 'a run with none stays none (Qwen\'s)');
    assert.ok(!('localModel' in q.find(r => r.runId === 'r3')!), 'a malformed key is not kept'); assert.ok(!('localModel' in a[0]!), 'only a local run carries one');
  } finally { tel.close(); }
});

proves({ ...C, id: 'v6889s6.0b_6.the_use_rows_are_one_per_local_model_used_today', sourceRef: 'scripts/locai-paid-account.mjs localUseOf; brains/brainUse.ts brainUseRows' }, () => {
  const at = (h: number) => new Date(2031, 0, 15, h, 0, 0).getTime(), now = new Date(2031, 0, 15, 12, 0, 0).getTime();
  const row = (when: number, model: unknown, extra: Record<string, unknown> = {}) => ({ at: when, ...(model !== undefined ? { model } : {}), promptTokens: 100, cachedPromptTokens: 60, outputTokens: 10, what: 'turn', ...extra });
  const u = localUseOf([row(at(8), A.id), row(at(9), A.id), row(at(10), B.id), row(at(11), B.id, { what: 'probe' }), row(new Date(2031, 0, 2, 9).getTime(), B.id)], now);
  assert.deepEqual(u.today, { turns: 3, promptTokens: 300, cachedPromptTokens: 180, outputTokens: 30, probes: 1 }, 'the totals are unchanged');
  assert.deepEqual(u.todayByModel, [{ model: A.id, turns: 2, promptTokens: 200, cachedPromptTokens: 120, outputTokens: 20 }, { model: B.id, turns: 1, promptTokens: 100, cachedPromptTokens: 60, outputTokens: 10 }], 'one entry per model used today, a probe and another day left out');
  assert.deepEqual(localUseOf([], now).todayByModel, []); assert.equal(localUseOf([row(at(8), undefined)], now).todayByModel[0].model, 'local', 'a row with no model is one `local`');
  // the rows: the seated model first, then each other used today, the paid brain last
  const use = (by: BrainUse['local']['todayByModel']): BrainUse => ({ at: now, paid: { today: { calls: 0, usd: 0, unpriced: 0 }, month: { calls: 0, usd: 0, unpriced: 0 }, todayByModel: [] },
    local: { today: { turns: 3, promptTokens: 300, cachedPromptTokens: 180, outputTokens: 30, probes: 0 }, month: { turns: 3, promptTokens: 300, cachedPromptTokens: 180, outputTokens: 30 }, usd: 0, ...(by ? { todayByModel: by } : {}) }, moved: false });
  const names = (p: LocalModelProfile) => ({ local: nameOf(p), localId: p.id, labelOf: (id: string) => { const l = localModelOf(FILE.profiles.find(x => x.id === id)?.key); return l ? nameOf(l) : localLabelOf(id); } });
  const sum = (t: number) => ({ turns: t, promptTokens: 10 * t, cachedPromptTokens: 0, outputTokens: t });
  for (const [seated, used] of [[B, A], [A, B]] as const) {
    const rows = brainUseRows(null, use([{ model: used.id, ...sum(2) }, { model: seated.id, ...sum(1) }]), names(seated));
    assert.deepEqual(rows.map(r => r.brain), ['pcc', 'cloud-pro', 'local', 'local', 'paid']);
    const local = rows.filter(r => r.brain === 'local'); assert.deepEqual(local.map(r => r.name), [`On this Mac: ${nameOf(seated)}`, `On this Mac: ${nameOf(used)}`], 'the seated model first');
    assert.deepEqual(local.map(r => r.turns), [1, 2]); assert.deepEqual(local.map(r => r.tokensToday), [11, 22]);
    // the seated model not used today: it still has its row (0 turns), the other follows
    const idle = brainUseRows(null, use([{ model: used.id, ...sum(2) }]), names(seated)).filter(r => r.brain === 'local'); assert.deepEqual(idle.map(r => r.turns), [0, 2]); assert.equal(idle[0]!.name, `On this Mac: ${nameOf(seated)}`);
  }
  // an older launcher (no per-model list) or nothing read: the one seated row, as before
  const old = brainUseRows(null, use(undefined), names(B)).filter(r => r.brain === 'local'); assert.equal(old.length, 1); assert.equal(old[0]!.turns, 3); assert.equal(old[0]!.name, `On this Mac: ${nameOf(B)}`);
  const empty = brainUseRows(null, use([]), names(B)).filter(r => r.brain === 'local'); assert.equal(empty.length, 1); assert.equal(empty[0]!.turns, 3);
  const unread = brainUseRows(null, null, names(B)).filter(r => r.brain === 'local'); assert.equal(unread.length, 1); assert.equal(unread[0]!.turns, null, 'not read is not zero');
});

reset();
finishEvidenceSuite('v6.8.8.9 s6 Gate 0b: parameters per profile, top-k at the worker and the page, one tint table, the Deep brain change time, seat-facing names, a Skills column and a use row per local model; no model, no Mac, no network');
