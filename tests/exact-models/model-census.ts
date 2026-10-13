import {qualificationArtifactPath} from '../support/qualificationArtifactPath';
// v6.6.6.4 Gate D — FULL HUB MODEL CENSUS over the canonical contract.
// Walks every model LocAI can present as Hub-selectable from source-controlled
// tables (staticHubRoster), seeds profiles through the SAME assembly App uses,
// and reports resolved facts, explicit unknowns, missing coverage and
// contradictions. Writes the census as a JSON artifact. $0 — no provider.
import '../support/fixtures';
import { strict as assert } from 'node:assert';
import { writeFileSync } from 'node:fs';
import { provesStatic } from '../support/evidence';
import { staticHubRoster, modelRoster, registerLiveModels, MODEL_CATALOG_SOURCES, type RosterEntry } from '../../src/utils/hubRoster';
import { readFileSync, readdirSync } from 'node:fs';
import { hubModelContract, MODALITIES, type HubModelContract } from '../../src/utils/hubModelContract';
import { seedIncumbentProfiles, hubIncumbentCatalogs } from '../../src/utils/incumbentProfiles';
import { OPENAI_CHAT_FALLBACK } from '../../src/utils/openai';
import { FALLBACK_CHAT } from '../../src/utils/gemini';
import { FALLBACK_CLAUDE_CHAT } from '../../src/utils/anthropic';
import { FALLBACK_KIMI_CHAT } from '../../src/utils/kimi';
import { temperatureFor, effortFor, thinkingFor } from '../../src/utils/modelCapabilities';
import { proves, finishEvidenceSuite } from '../support/evidence';

import {saveAlibabaProfile} from '../../src/utils/providerConnections';
import {setAlibabaPricingScope} from '../../src/data/alibabaContracts';
saveAlibabaProfile({profileId:'census-tokyo',label:'Frozen Tokyo census',region:'ap-northeast-1',workspaceId:'llm-census',active:true});setAlibabaPricingScope('ap-northeast-1');

seedIncumbentProfiles(hubIncumbentCatalogs({ gpt: OPENAI_CHAT_FALLBACK, kimi: FALLBACK_KIMI_CHAT, gemini: FALLBACK_CHAT, anthropic: FALLBACK_CLAUDE_CHAT }));
const roster = staticHubRoster();
const contracts: HubModelContract[] = roster.map(r => hubModelContract(r.provider, r.model));
/* The FULL roster: every model on every surface (text, code, audio, image, video). */
const everything: RosterEntry[] = modelRoster();
const generationOnly = (e: RosterEntry) => e.kinds.every(k => k === 'image' || k === 'video');
const TRUTHS = new Set(['supported', 'unsupported', 'unknown']);

proves({ claim: 'model.census_complete', id: 'v6664.d.every_model_resolves', evidence: 'production-behavior', sourceRef: 'src/utils/hubModelContract.ts hubModelContract over hubRoster.staticHubRoster' }, () => {
  const providers = new Set(roster.map(r => r.provider));
  for (const p of ['xai', 'openai', 'gemini', 'anthropic', 'kimi', 'deepseek', 'zai', 'alibaba']) assert.ok(providers.has(p as never), `roster covers ${p}`);
  assert.ok(roster.some(r => r.model === 'gpt-audio-1.5'), 'Hub-only models are in the census');
  assert.ok(roster.length >= 35, `census roster is the real roster (${roster.length})`);
  for (const c of contracts) {
    for (const m of MODALITIES) { assert.ok(TRUTHS.has(c.input[m].value), `${c.model} input.${m}`); assert.ok(TRUTHS.has(c.output[m].value)); }
    for (const f of [c.functionCalling, c.workspaceWrite, c.structuredOutput]) assert.ok(TRUTHS.has(f.value), `${c.model} fact`);
    assert.ok(['adjustable', 'fixed', 'rejected', 'unknown'].includes(c.controls.temperature.state));
    assert.ok(['ladder', 'none', 'unknown'].includes(c.controls.effort.state));
    assert.ok(['adaptive', 'budget', 'always-on', 'none', 'unknown'].includes(c.controls.thinking.state));
    assert.equal(c.contradictions.length, 0, `${c.provider}/${c.model}: ${c.contradictions.join('; ')}`);
  }
});

proves({ claim: 'model.unknown_first_class', id: 'v6664.d.fallthrough_is_unknown', evidence: 'production-behavior', sourceRef: 'src/utils/modelCapabilities.ts basis → hubModelContract controls' }, () => {
  // Structural: every fallthrough in the registry surfaces as unknown, never as a control.
  for (const r of roster) {
    const c = hubModelContract(r.provider, r.model);
    if ((temperatureFor(r.provider, r.model).basis ?? 'fallthrough') === 'fallthrough') assert.equal(c.controls.temperature.state, 'unknown', `${r.model} temperature`);
    if ((effortFor(r.provider, r.model).basis ?? 'fallthrough') === 'fallthrough') { assert.equal(c.controls.effort.state, 'unknown'); assert.deepEqual(c.controls.effort.levels, []); }
    if ((thinkingFor(r.provider, r.model).basis ?? 'fallthrough') === 'fallthrough') assert.equal(c.controls.thinking.state, 'unknown');
  }
  // A live catalog can return ids nobody audited. They stay honest.
  for (const [p, m] of [['openai', 'gpt-4.1-2026-01-01'], ['anthropic', 'claude-3-opus'], ['gemini', 'gemini-9-pro'], ['kimi', 'kimi-k9'], ['deepseek', 'deepseek-next'], ['zai', 'glm-9'], ['alibaba', 'qwen-next'], ['xai', 'grok-9']] as const) {
    const c = hubModelContract(p, m);
    assert.equal(c.controls.temperature.state, 'unknown', `${p}/${m} temperature must be unknown, not free`);
    assert.notEqual(c.controls.effort.state, 'ladder', `${p}/${m} must not inherit a family ladder`);
    assert.notEqual(c.workspaceWrite.value, 'supported', `${p}/${m} workspace write is not assumed`);
  }
});

proves({ claim: 'model.census_complete', id: 'v6664.d.representative_truth', evidence: 'production-behavior', sourceRef: 'src/utils/hubModelContract.ts representative models' }, () => {
  const c = (p: never, m: string) => hubModelContract(p, m);
  const audio = c('openai' as never, 'gpt-audio-1.5');
  assert.equal(audio.audioEveryRequest, true); assert.equal(audio.input.audio.value, 'supported');
  assert.equal(audio.workspaceWrite.value, 'unsupported', 'GPT-Audio cannot be the tablature file writer on the Hub route');
  const opus5 = c('anthropic' as never, 'claude-opus-5');
  assert.equal(opus5.controls.temperature.state, 'rejected'); assert.equal(opus5.controls.thinking.state, 'adaptive');
  assert.ok(opus5.exclusions.some(x => /Extra and Max effort require thinking/.test(x)));
  assert.equal(c('anthropic' as never, 'claude-fable-5-1').controls.thinking.state, 'always-on');
  assert.equal(c('kimi' as never, 'kimi-k3').controls.temperature.fixed, 1);
  assert.deepEqual(c('openai' as never, 'gpt-5.6-sol').controls.effort.levels, ['none', 'low', 'medium', 'high', 'extra', 'max']);
  /* v6.7 — the pre-v6.7 "transport fact: LocAI sends no Gemini reasoning control" is retired: Gemini's
     ladder now comes from Google's official per-model thinking matrix (exact ids only). */
  assert.equal(c('gemini' as never, 'gemini-3.8-flash').controls.effort.state, 'ladder');
  assert.deepEqual(c('gemini' as never, 'gemini-3.8-flash').controls.effort.levels, ['low', 'medium', 'high']);
  assert.equal(c('gemini' as never, 'gemini-3.8-flash').controls.effort.basis, 'documented');
  assert.equal(c('gemini' as never, 'gemini-flash-latest').controls.effort.state, 'none', 'a dynamic alias has no known ladder');
  assert.equal(c('gemini' as never, 'gemini-3.8-flash').controls.temperature.state, 'rejected', '3.8 removed sampling parameters');
  assert.equal(c('gemini' as never, 'gemini-3.1-flash-lite').controls.effort.state, 'unknown', 'a model Google does not list gets no inferred control');
  assert.equal(c('gemini' as never, 'gemini-3.8-flash').input.image.value, 'supported', 'curated Gemini profile records image input (Google model page)');
  assert.equal(c('gemini' as never, 'gemini-3.8-flash').input.audio.value, 'supported', 'audio input comes from the SAME profile authority as the audio worker list');
  assert.equal(c('gemini' as never, 'gemini-3.1-flash-lite').input.image.value, 'unknown', 'vision not recorded is Unknown, not No');
  assert.equal(c('xai' as never, 'grok-4.20').controls.effort.state, 'none');
});

// ── Growth guard: a new model list cannot be forgotten ─────────────────────
provesStatic({ claim: 'model.census_complete', id: 'v6664.d.every_list_registered', sourceRef: 'src/**/*.ts exported model lists vs hubRoster MODEL_CATALOG_SOURCES' }, () => {
  const files = ['src/types.ts', ...readdirSync('src/utils').filter(f => f.endsWith('.ts')).map(f => `src/utils/${f}`)];
  const declared = new Set([...MODEL_CATALOG_SOURCES.map(s => s.declaredIn.split(' ').pop()!), 'PLANNED_MODELS']);
  const missing: string[] = [];
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(/export const ([A-Z][A-Z0-9_]*(?:MODELS|FALLBACK[A-Z_]*|ROSTERS))\b\s*(?::[^=]+)?=\s*[\[{]/g)) {
      if (!declared.has(m[1])) missing.push(`${f} ${m[1]}`);
    }
  }
  assert.deepEqual(missing, [], `model lists not registered in MODEL_CATALOG_SOURCES: ${missing.join(', ')}`);
});

proves({ claim: 'model.census_complete', id: 'v6664.d.full_roster', evidence: 'production-behavior', sourceRef: 'src/utils/hubRoster.ts modelRoster → hubModelContract' }, () => {
  // Independent recount straight from every registered source.
  const ids = new Set<string>();
  for (const src of MODEL_CATALOG_SOURCES) for (const m of src.list()) ids.add(`${src.provider}:${m.id}`);
  assert.equal(everything.length, ids.size, 'every registered model has exactly one roster row');
  for (const kind of ['text', 'code', 'audio', 'image', 'video']) assert.ok(everything.some(e => e.kinds.includes(kind as never)), `roster covers ${kind} models`);
  assert.ok(everything.every(e => e.surfaces.length && e.sources.length));
  for (const e of everything) {
    const c = hubModelContract(e.provider, e.model);
    assert.ok(TRUTHS.has(c.input.text.value) && TRUTHS.has(c.output.image.value), `${e.model} resolves`);
  }
});

proves({ claim: 'model.census_complete', id: 'v6664.d.live_and_planned_grow', evidence: 'production-behavior', sourceRef: 'src/utils/hubRoster.ts registerLiveModels' }, () => {
  const before = modelRoster().length;
  registerLiveModels('openai-chat', [{ id: 'gpt-5.9-preview-live', label: 'from /v1/models' }]);
  const row = modelRoster().find(e => e.model === 'gpt-5.9-preview-live');
  assert.ok(row && row.liveOnly && row.surfaces.includes('hub'), 'a live-only id joins the census with its prospective surface');
  assert.equal(row!.status, 'planned', 'unqualified raw IDs are census-only');
  assert.ok(!staticHubRoster().some(m => m.model === 'gpt-5.9-preview-live'));
  assert.equal(modelRoster().length, before + 1);
  assert.equal(hubModelContract('openai', 'gpt-5.9-preview-live').controls.effort.basis, 'family-rule', 'a live id is labelled by its evidence, never promoted to observed');
  assert.throws(() => registerLiveModels('nope', []), /declare it in MODEL_CATALOG_SOURCES/);
  registerLiveModels('openai-chat', []);   // restore
});

// ── The census artifact ────────────────────────────────────────────────────
proves({ claim: 'model.census_complete', id: 'v6664.d.census_artifact', evidence: 'artifact', sourceRef: 'docs/qualification/model-census.json' }, () => {
  const all = modelRoster();
  const rows = all.map(e => {
    const c = hubModelContract(e.provider, e.model);
    const gen = generationOnly(e);
    return {
      provider: e.provider, model: e.model, label: e.label, kinds: e.kinds, surfaces: e.surfaces, status: e.status, sources: e.sources, liveOnly: e.liveOnly,
      hubSelectable: e.surfaces.includes('hub'), profiled: c.profiled, lifecycle: c.lifecycle,
      provenance: c.exact ? `exact · verified ${c.exact.verifiedOn}` : c.profiled ? 'profile' : 'none',
      temperature: gen ? 'n/a' : c.controls.temperature.state + (c.controls.temperature.fixed !== undefined ? ` ${c.controls.temperature.fixed}` : ''),
      temperatureBasis: gen ? 'n/a' : c.controls.temperature.basis,
      effort: gen ? 'n/a' : c.controls.effort.state === 'ladder' ? c.controls.effort.levels.join('/') : c.controls.effort.state,
      effortBasis: gen ? 'n/a' : c.controls.effort.basis,
      thinking: gen ? 'n/a' : c.controls.thinking.state, thinkingBasis: gen ? 'n/a' : c.controls.thinking.basis,
      inputs: MODALITIES.map(m => `${m}:${c.input[m].value[0]}`).join(' '),
      outputs: MODALITIES.map(m => `${m}:${c.output[m].value[0]}`).join(' '),
      audioEveryRequest: c.audioEveryRequest,
      functionCalling: gen ? 'n/a' : c.functionCalling.value, workspaceWrite: gen ? 'n/a' : c.workspaceWrite.value, structuredOutputHub: gen ? 'n/a' : c.structuredOutput.value,
      hostedTools: c.hostedTools.map(t => t.id),
      price: c.pricing.inputPerM !== undefined ? `${c.pricing.inputPerM}/${c.pricing.outputPerM} per M tok (${c.pricing.how})` : gen ? 'see Published Pricing (per-image/second units)' : 'unknown',
      unknowns: gen ? c.unknowns.filter(u => u.startsWith('input.')) : c.unknowns, contradictions: c.contradictions,
    };
  });
  const text = rows.filter(r => r.temperature !== 'n/a');
  const count = (pred: (r: typeof rows[number]) => boolean) => rows.filter(pred).length;
  const summary = {
    models: rows.length,
    hubSelectable: count(r => r.hubSelectable),
    bySurface: Object.fromEntries(['hub', 'squad', 'interact', 'projects', 'roundtable', 'compare', 'code', 'generate'].map(s => [s, count(r => r.surfaces.includes(s as never))])),
    byKind: Object.fromEntries(['text', 'code', 'audio', 'image', 'video'].map(k => [k, count(r => r.kinds.includes(k as never))])),
    byProvider: Object.fromEntries([...new Set(rows.map(r => r.provider))].map(p => [p, count(r => r.provider === p)])),
    planned: rows.filter(r => r.status === 'planned').map(r => r.model),
    liveOnly: rows.filter(r => r.liveOnly).map(r => r.model),
    unknownTemperature: text.filter(r => r.temperature === 'unknown').map(r => r.model),
    unknownEffort: text.filter(r => r.effort === 'unknown').map(r => r.model),
    unknownThinking: text.filter(r => r.thinking === 'unknown').map(r => r.model),
    unknownFunctionCalling: text.filter(r => r.functionCalling === 'unknown').map(r => r.model),
    unprofiled: rows.filter(r => !r.profiled).map(r => r.model),
    contradictions: rows.flatMap(r => r.contradictions.map(x => `${r.model}: ${x}`)),
  };
  writeFileSync(qualificationArtifactPath('model-census.json'), JSON.stringify({ generatedBy: 'tests/exact-models/model-census.ts', grows: 'Register new catalogs in src/utils/hubRoster.ts MODEL_CATALOG_SOURCES; planned models in PLANNED_MODELS; live ids via registerLiveModels.', summary, rows }, null, 2));
  console.log(`CENSUS ${rows.length} models (${summary.hubSelectable} Hub-selectable) · kinds ${JSON.stringify(summary.byKind)} · surfaces ${JSON.stringify(summary.bySurface)} · ${summary.contradictions.length} contradictions`);
  assert.equal(summary.contradictions.length, 0, summary.contradictions.join('; '));
});

finishEvidenceSuite('v6.6.6.4 Gate D — model census');
